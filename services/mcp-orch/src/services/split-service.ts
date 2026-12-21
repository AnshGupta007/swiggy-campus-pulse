import { randomUUID } from "node:crypto";
import {
  PRICING_RULES,
  SquadSplitItemSchema,
  SquadSplitSessionSchema,
  type SquadSplitSession,
} from "@campus-pulse/contracts";
import { z } from "zod";
import type { WaveEngineClient } from "../clients/wave-engine.js";
import { OrchError, assertNoRawVpa } from "../errors.js";
import type { SwiggyMcpAdapter } from "../mcp/adapter.js";
import type {
  ConfirmOrderResult,
  PaymentOption,
  PaymentStatusResult,
  PlaceFoodOrderResult,
} from "../mcp/types.js";
import { fromPaise, roundInr, toPaise } from "../money.js";
import type { CartSyncLockManager } from "./cart-lock.js";
import type { AgenticIntentRouter } from "./intent-router.js";

export const CreateSplitRequestSchema = z.object({
  splitId: z.string().min(1).optional(),
  waveId: z.string().min(1),
  totalAmountInr: z.number().nonnegative(),
  members: z
    .array(
      z.object({
        userId: z.string().min(1),
        name: z.string().min(1),
        items: z.array(SquadSplitItemSchema),
        shareInr: z.number().nonnegative(),
      })
    )
    .min(1),
  dineCashEarned: z.number().nonnegative().optional(),
  foodCartId: z.string().min(1).optional(),
  imCartId: z.string().min(1).optional(),
  existingLockId: z.string().min(1).optional(),
  addressId: z.string().min(1).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  appliedMessSkipCreditIds: z.array(z.string().min(1)).optional(),
});
export type CreateSplitRequest = z.infer<typeof CreateSplitRequestSchema>;

export const PaySplitRequestSchema = z.object({
  userId: z.string().min(1),
  method: z.enum(["UPI_INTENT", "UPI_QR"]).default("UPI_INTENT"),
  intentApp: z.string().min(1).optional(),
  npciRef: z.string().min(1).optional(),
  idempotencyKey: z.string().min(1).optional(),
});
export type PaySplitRequest = z.infer<typeof PaySplitRequestSchema>;

export const FinalizeSplitRequestSchema = z.object({
  paymentMethod: z.enum(["UPI_INTENT", "UPI_QR"]).default("UPI_INTENT"),
  intentApp: z.string().min(1).optional(),
  idempotencyKey: z.string().min(1).optional(),
  simulatePendingPayment: z.boolean().optional(),
});
export type FinalizeSplitRequest = z.infer<typeof FinalizeSplitRequestSchema>;

export interface MemberPaymentReceipt {
  userId: string;
  shareInr: number;
  method: "UPI_INTENT" | "UPI_QR";
  intentApp?: string;
  npciRef: string;
  paasShareId: string;
  paidAt: string;
}

export interface SplitSessionRecord extends SquadSplitSession {
  foodCartId?: string;
  imCartId?: string;
  cartLockId?: string;
  addressId: string;
  lat: number;
  lng: number;
  appliedMessSkipCreditIds: string[];
  paymentState: "AWAITING_SQUAD" | "READY_TO_ORDER" | "PENDING_PAYMENT" | "CONFIRMED";
  memberReceipts: Record<string, MemberPaymentReceipt>;
  paymentOptions?: PaymentOption[];
  foodOrder?: PlaceFoodOrderResult;
  paymentStatus?: PaymentStatusResult;
  confirmedOrder?: ConfirmOrderResult;
  createdAt: string;
  updatedAt: string;
}

/**
 * Squad UPI Split & NPCI Settlement Middleware.
 * - Blocks raw VPA / UPI Collect everywhere.
 * - Collects all item-wise shares BEFORE calling place_food_order.
 * - Enforces PENDING_PAYMENT gate before calling confirm_order.
 * - Guarantees idempotent confirm_order on retries / duplicate finalize calls.
 * - Holds an Instamart Cart Sync Lock until order confirmation.
 */
export class SquadSplitService {
  private readonly splits = new Map<string, SplitSessionRecord>();
  private readonly inFlightFinalizations = new Set<string>();
  private readonly paymentIdempotency = new Map<string, MemberPaymentReceipt>();
  private readonly mcp: SwiggyMcpAdapter;
  private readonly cartLocks: CartSyncLockManager;
  private readonly waveEngine: WaveEngineClient;
  private readonly intentRouter: AgenticIntentRouter;

  constructor(
    mcp: SwiggyMcpAdapter,
    cartLocks: CartSyncLockManager,
    waveEngine: WaveEngineClient,
    intentRouter: AgenticIntentRouter
  ) {
    this.mcp = mcp;
    this.cartLocks = cartLocks;
    this.waveEngine = waveEngine;
    this.intentRouter = intentRouter;
  }

  createSplit(rawInput: unknown): {
    split: SplitSessionRecord;
    summary: ReturnType<SquadSplitService["buildSummary"]>;
  } {
    assertNoRawVpa(rawInput);
    const input = CreateSplitRequestSchema.parse(rawInput);

    const totalPaise = toPaise(input.totalAmountInr);
    const memberSumPaise = input.members.reduce((sum, m) => sum + toPaise(m.shareInr), 0);
    if (memberSumPaise !== totalPaise) {
      throw new OrchError(
        400,
        "SPLIT_SUM_MISMATCH",
        `Sum of member shares (Rs ${fromPaise(memberSumPaise).toFixed(2)}) does not equal totalAmountInr (Rs ${fromPaise(totalPaise).toFixed(2)}).`,
        {
          totalAmountInr: fromPaise(totalPaise),
          memberSumInr: fromPaise(memberSumPaise),
        }
      );
    }

    const memberIds = new Set<string>();
    for (const member of input.members) {
      if (memberIds.has(member.userId)) {
        throw new OrchError(
          400,
          "DUPLICATE_SPLIT_MEMBER",
          `Duplicate member userId '${member.userId}' in split session.`
        );
      }
      memberIds.add(member.userId);
    }

    const splitId = input.splitId ?? `SPLIT-${randomUUID().slice(0, 8).toUpperCase()}`;
    if (this.splits.has(splitId)) {
      throw new OrchError(
        409,
        "SPLIT_ALREADY_EXISTS",
        `Squad split session '${splitId}' already exists.`
      );
    }
    const dineCashEarned =
      input.dineCashEarned ?? roundInr(PRICING_RULES.dineCashEarnedPerOrderInr * input.members.length);

    // Validate strict conformance to frozen SquadSplitSessionSchema.
    const frozenSession = SquadSplitSessionSchema.parse({
      splitId,
      waveId: input.waveId,
      totalAmountInr: roundInr(input.totalAmountInr),
      members: input.members.map((m) => ({
        userId: m.userId,
        name: m.name,
        items: m.items,
        shareInr: roundInr(m.shareInr),
        upiStatus: "PENDING" as const,
      })),
      dineCashEarned,
    });

    // Acquire or transfer server-side Cart Sync Lock for Instamart cart.
    let cartLockId: string | undefined;
    if (input.imCartId) {
      const lock = this.cartLocks.acquire(input.imCartId, splitId, input.existingLockId);
      cartLockId = lock.lockId;
    }

    const now = new Date().toISOString();
    const record: SplitSessionRecord = {
      ...frozenSession,
      foodCartId: input.foodCartId,
      imCartId: input.imCartId,
      cartLockId,
      addressId: input.addressId ?? "ADDR-RACK-B-01",
      lat: input.lat ?? 12.9716,
      lng: input.lng ?? 77.5946,
      appliedMessSkipCreditIds: input.appliedMessSkipCreditIds ?? [],
      paymentState: "AWAITING_SQUAD",
      memberReceipts: {},
      createdAt: now,
      updatedAt: now,
    };

    this.splits.set(splitId, record);
    return { split: structuredClone(record), summary: this.buildSummary(record) };
  }

  getSplit(splitId: string): {
    split: SplitSessionRecord;
    summary: ReturnType<SquadSplitService["buildSummary"]>;
    cartLock: ReturnType<CartSyncLockManager["getLock"]>;
  } {
    const rec = this.splits.get(splitId);
    if (!rec) {
      throw new OrchError(404, "SPLIT_NOT_FOUND", `Squad split session '${splitId}' not found.`);
    }
    return {
      split: structuredClone(rec),
      summary: this.buildSummary(rec),
      cartLock: rec.imCartId ? this.cartLocks.getLock(rec.imCartId) : null,
    };
  }

  recordPayment(
    splitId: string,
    rawInput: unknown
  ): {
    alreadyPaid: boolean;
    receipt: MemberPaymentReceipt;
    split: SplitSessionRecord;
    summary: ReturnType<SquadSplitService["buildSummary"]>;
  } {
    assertNoRawVpa(rawInput);
    const input = PaySplitRequestSchema.parse(rawInput);

    const rec = this.splits.get(splitId);
    if (!rec) {
      throw new OrchError(404, "SPLIT_NOT_FOUND", `Squad split session '${splitId}' not found.`);
    }

    const member = rec.members.find((m) => m.userId === input.userId);
    if (!member) {
      throw new OrchError(
        404,
        "SPLIT_MEMBER_NOT_FOUND",
        `Member '${input.userId}' is not part of split '${splitId}'.`
      );
    }

    // Idempotent duplicate payment handling (by idempotencyKey or existing paid status).
    if (input.idempotencyKey) {
      const cached = this.paymentIdempotency.get(`${splitId}:${input.idempotencyKey}`);
      if (cached) {
        return {
          alreadyPaid: true,
          receipt: { ...cached },
          split: structuredClone(rec),
          summary: this.buildSummary(rec),
        };
      }
    }
    const existingReceipt = rec.memberReceipts[member.userId];
    if (member.upiStatus === "PAID" && existingReceipt) {
      return {
        alreadyPaid: true,
        receipt: { ...existingReceipt },
        split: structuredClone(rec),
        summary: this.buildSummary(rec),
      };
    }

    // Never trust client-supplied npciRef; always generate server-side settlement reference.
    const receipt: MemberPaymentReceipt = {
      userId: member.userId,
      shareInr: member.shareInr,
      method: input.method,
      intentApp: input.intentApp ?? (input.method === "UPI_INTENT" ? "gpay" : undefined),
      npciRef: `NPCI${Date.now().toString().slice(-8)}${randomUUID().slice(0, 4).toUpperCase()}`,
      paasShareId: `PAAS-SHR-${randomUUID().slice(0, 8).toUpperCase()}`,
      paidAt: new Date().toISOString(),
    };

    member.upiStatus = "PAID";
    rec.memberReceipts[member.userId] = receipt;
    if (input.idempotencyKey) {
      this.paymentIdempotency.set(`${splitId}:${input.idempotencyKey}`, receipt);
    }
    rec.updatedAt = receipt.paidAt;

    if (rec.members.every((m) => m.upiStatus === "PAID") && rec.paymentState === "AWAITING_SQUAD") {
      rec.paymentState = "READY_TO_ORDER";
    }

    return {
      alreadyPaid: false,
      receipt: { ...receipt },
      split: structuredClone(rec),
      summary: this.buildSummary(rec),
    };
  }

  async finalizeSplit(
    splitId: string,
    rawInput: unknown = {}
  ): Promise<{
    httpStatus: 200 | 202;
    idempotentReplay: boolean;
    paymentState: SplitSessionRecord["paymentState"];
    split: SplitSessionRecord;
    summary: ReturnType<SquadSplitService["buildSummary"]>;
    foodOrder?: PlaceFoodOrderResult;
    paymentStatus?: PaymentStatusResult;
    confirmedOrder?: ConfirmOrderResult;
    message: string;
  }> {
    assertNoRawVpa(rawInput);
    const input = FinalizeSplitRequestSchema.parse(rawInput ?? {});

    const rec = this.splits.get(splitId);
    if (!rec) {
      throw new OrchError(404, "SPLIT_NOT_FOUND", `Squad split session '${splitId}' not found.`);
    }

    // Fast path: idempotent replay if already confirmed.
    if (rec.paymentState === "CONFIRMED" && rec.confirmedOrder) {
      const replayed = await this.mcp.food.confirm_order({
        orderId: rec.confirmedOrder.orderId,
        addressId: rec.addressId,
        lat: rec.lat,
        lng: rec.lng,
      });
      return {
        httpStatus: 200,
        idempotentReplay: true,
        paymentState: "CONFIRMED",
        split: structuredClone(rec),
        summary: this.buildSummary(rec),
        foodOrder: rec.foodOrder,
        paymentStatus: rec.paymentStatus,
        confirmedOrder: replayed,
        message: "Order already confirmed; idempotent confirm_order replay returned.",
      };
    }

    if (this.inFlightFinalizations.has(splitId)) {
      throw new OrchError(
        409,
        "FINALIZATION_IN_PROGRESS",
        `Finalization for split '${splitId}' is already in progress.`
      );
    }

    this.inFlightFinalizations.add(splitId);
    try {
      // GATE 1: Hard block if ANY squad member has not settled UPI share.
      const pendingMembers = rec.members.filter((m) => m.upiStatus !== "PAID");
      if (pendingMembers.length > 0) {
        const remainingPaise = pendingMembers.reduce((sum, m) => sum + toPaise(m.shareInr), 0);
        throw new OrchError(
          409,
          "SQUAD_PAYMENT_INCOMPLETE",
          `Cannot call place_food_order while ${pendingMembers.length} squad member(s) have PENDING UPI shares.`,
          {
            placeOrderBlocked: true,
            pendingMembers: pendingMembers.map((m) => ({
              userId: m.userId,
              name: m.name,
              shareInr: m.shareInr,
              upiStatus: m.upiStatus,
            })),
            remainingInr: fromPaise(remainingPaise),
          }
        );
      }

      // GATE 2: Re-verify Instamart cart min cart (>= Rs 99), unserviceableItems & Cart Sync Lock.
      if (rec.imCartId) {
        if (rec.cartLockId) {
          this.cartLocks.assertCanMutate(rec.imCartId, rec.cartLockId, "MCP_ORCH");
        }
        const imCart = await this.mcp.im.get_cart({ cartId: rec.imCartId });
        if (!imCart.minCartSatisfied) {
          throw new OrchError(
            400,
            "INSTAMART_MIN_CART_NOT_MET",
            `Instamart cart Rs ${imCart.subtotalInr} is below minimum Rs ${imCart.minCartThresholdInr}.`
          );
        }
        if (imCart.unserviceableItems.length > 0) {
          throw new OrchError(
            400,
            "INSTAMART_UNSERVICEABLE_ITEMS",
            "Cannot finalize with unserviceable Instamart items.",
            { unserviceableItems: imCart.unserviceableItems }
          );
        }
      }

      // GATE 3: Fetch payment options & call place_food_order once (enters PENDING_PAYMENT).
      if (!rec.foodOrder) {
        rec.paymentOptions = await this.mcp.food.get_payment_options({ cartId: rec.foodCartId });
        rec.foodOrder = await this.mcp.food.place_food_order({
          cartId: rec.foodCartId ?? `FOOD-${rec.splitId}`,
          addressId: rec.addressId,
          amountInr: rec.totalAmountInr,
          paymentMethod: input.paymentMethod,
          intentApp: input.intentApp,
          simulatePendingPayment: input.simulatePendingPayment,
        });
        rec.paymentState = "PENDING_PAYMENT";
        rec.updatedAt = new Date().toISOString();
      }

      // GATE 4: Poll check_payment_status — NEVER call confirm_order while PENDING_PAYMENT.
      const status = await this.mcp.food.check_payment_status({ paasId: rec.foodOrder.paasId });
      rec.paymentStatus = status;
      rec.updatedAt = status.checkedAt;

      if (status.status !== "SUCCESS") {
        return {
          httpStatus: 202,
          idempotentReplay: false,
          paymentState: "PENDING_PAYMENT",
          split: structuredClone(rec),
          summary: this.buildSummary(rec),
          foodOrder: rec.foodOrder,
          paymentStatus: status,
          message: "Order placed in PENDING_PAYMENT; confirm_order gated until check_payment_status reports SUCCESS.",
        };
      }

      // Redeem applied Mess-Skip credits BEFORE marking CONFIRMED so failures abort cleanly.
      for (const creditId of rec.appliedMessSkipCreditIds) {
        const redeemed = await this.waveEngine.redeemMessCredit(creditId, {
          waveId: rec.waveId,
          orderId: rec.foodOrder.orderId,
        });
        if (!redeemed) {
          throw new OrchError(
            502,
            "MESS_CREDIT_REDEEM_FAILED",
            `Failed to redeem Mess-Skip credit '${creditId}' before order confirmation.`
          );
        }
      }

      // Terminal payment SUCCESS -> call idempotent confirm_order.
      const confirmed = await this.mcp.food.confirm_order({
        orderId: rec.foodOrder.orderId,
        addressId: rec.addressId,
        lat: rec.lat,
        lng: rec.lng,
      });
      rec.confirmedOrder = confirmed;
      rec.paymentState = "CONFIRMED";
      rec.updatedAt = confirmed.confirmedAt;

      // Release Instamart Cart Sync Lock post-confirmation.
      if (rec.imCartId && rec.cartLockId) {
        try {
          this.cartLocks.release(rec.imCartId, rec.cartLockId);
        } catch {
          // Lock already released or expired.
        }
      }

      this.intentRouter.creditDineCash(rec.members, PRICING_RULES.dineCashEarnedPerOrderInr);

      return {
        httpStatus: 200,
        idempotentReplay: confirmed.idempotentReplay,
        paymentState: "CONFIRMED",
        split: structuredClone(rec),
        summary: this.buildSummary(rec),
        foodOrder: rec.foodOrder,
        paymentStatus: status,
        confirmedOrder: confirmed,
        message: "Squad UPI split settled, payment verified, and Swiggy order confirmed.",
      };
    } finally {
      this.inFlightFinalizations.delete(splitId);
    }
  }

  private buildSummary(rec: SplitSessionRecord) {
    const paidMembers = rec.members.filter((m) => m.upiStatus === "PAID");
    const pendingMembers = rec.members.filter((m) => m.upiStatus !== "PAID");
    const paidPaise = paidMembers.reduce((sum, m) => sum + toPaise(m.shareInr), 0);
    const remainingPaise = pendingMembers.reduce((sum, m) => sum + toPaise(m.shareInr), 0);
    return {
      splitId: rec.splitId,
      totalAmountInr: rec.totalAmountInr,
      paidCount: paidMembers.length,
      pendingCount: pendingMembers.length,
      paidInr: fromPaise(paidPaise),
      remainingInr: fromPaise(remainingPaise),
      allPaid: pendingMembers.length === 0,
      dineCashEarned: rec.dineCashEarned,
    };
  }
}

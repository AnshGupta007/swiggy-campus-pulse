import { randomUUID } from "node:crypto";
import { fromPaise, toPaise, type DineCashOffer, type RedeemedVoucher } from "./contracts";
import { DEMO_STUDENT } from "./fixtures";

interface LedgerState {
  balancesPaise: Map<string, number>;
  redeemedOfferIds: Map<string, Set<string>>;
  idempotencyCache: Map<string, RedeemedVoucher>;
}

const g = globalThis as unknown as { __campusPulseDineCashLedger?: LedgerState };

function getLedger(): LedgerState {
  if (!g.__campusPulseDineCashLedger) {
    g.__campusPulseDineCashLedger = {
      balancesPaise: new Map([[DEMO_STUDENT.studentId, toPaise(DEMO_STUDENT.dineCashBalanceInr)]]),
      redeemedOfferIds: new Map(),
      idempotencyCache: new Map(),
    };
  }
  return g.__campusPulseDineCashLedger;
}

export function getServerDineCashBalance(studentId: string): number {
  const ledger = getLedger();
  return fromPaise(ledger.balancesPaise.get(studentId) ?? 0);
}

export function creditServerDineCash(studentId: string, amountInr: number): number {
  const ledger = getLedger();
  const next = (ledger.balancesPaise.get(studentId) ?? 0) + Math.max(0, toPaise(amountInr));
  ledger.balancesPaise.set(studentId, next);
  return fromPaise(next);
}

export function redeemOfferServerSide(params: {
  studentId: string;
  offer: DineCashOffer;
  idempotencyKey?: string;
}):
  | { ok: true; voucher: RedeemedVoucher; balanceInr: number; idempotentReplay: boolean }
  | { ok: false; status: number; message: string } {
  const ledger = getLedger();

  if (params.idempotencyKey) {
    const cacheKey = `${params.studentId}:${params.idempotencyKey}`;
    const existing = ledger.idempotencyCache.get(cacheKey);
    if (existing) {
      return {
        ok: true,
        voucher: existing,
        balanceInr: getServerDineCashBalance(params.studentId),
        idempotentReplay: true,
      };
    }
  }

  const redeemedSet = ledger.redeemedOfferIds.get(params.studentId) ?? new Set<string>();
  if (redeemedSet.has(params.offer.offerId)) {
    return {
      ok: false,
      status: 409,
      message: "You have already redeemed this weekend offer.",
    };
  }

  const balancePaise = ledger.balancesPaise.get(params.studentId) ?? 0;
  const costPaise = toPaise(params.offer.costInr);
  if (balancePaise < costPaise) {
    return {
      ok: false,
      status: 409,
      message: `Insufficient DineCash balance (₹${fromPaise(balancePaise)} available, ₹${params.offer.costInr} required).`,
    };
  }

  const nextBalancePaise = balancePaise - costPaise;
  ledger.balancesPaise.set(params.studentId, nextBalancePaise);
  redeemedSet.add(params.offer.offerId);
  ledger.redeemedOfferIds.set(params.studentId, redeemedSet);

  const uniqueSuffix = randomUUID().slice(0, 8).toUpperCase();
  const prefix = params.offer.server === "dineout" ? "SWDO" : "SWSC";
  const voucher: RedeemedVoucher = {
    voucherId: `VCH-${params.offer.offerId}-${uniqueSuffix}`,
    offerId: params.offer.offerId,
    server: params.offer.server,
    title: params.offer.title,
    venue: params.offer.venue,
    code: `${prefix}-${params.offer.offerId.slice(-2)}-${uniqueSuffix}`,
    costInr: params.offer.costInr,
    redeemedAt: new Date().toISOString(),
  };

  if (params.idempotencyKey) {
    ledger.idempotencyCache.set(`${params.studentId}:${params.idempotencyKey}`, voucher);
  }

  return {
    ok: true,
    voucher,
    balanceInr: fromPaise(nextBalancePaise),
    idempotentReplay: false,
  };
}

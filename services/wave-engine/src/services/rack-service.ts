import { randomUUID } from "node:crypto";
import {
  WAVE_RULES,
  toIstIsoString,
  type RackAssignRequest,
  type RackCubbyRecord,
  type RackUnlockRequest,
  type WaveEvent,
} from "@campus-pulse/contracts";
import { AppError } from "../errors.js";
import type { WaveEngineRepository } from "../store/repository.js";
import type { SwiggyMcpBridge } from "./mcp-adapter.js";
import {
  buildQrUnlockPayload,
  generateSealToken,
  generateUnlockOtp,
  verifySealToken,
  verifyUnlockOtp,
} from "./seal-crypto.js";

export interface RackAssignmentResult {
  rackId: string;
  waveId: string | null;
  assigned: RackCubbyRecord[];
  cubbyAssignments: Record<string, string>;
  waveStatus: string | null;
}

export interface RackUnlockResult {
  rackId: string;
  cubbyId: string;
  orderId: string | null;
  waveId: string | null;
  studentId: string | null;
  status: "UNLOCKED";
  tamperVerified: boolean;
  verificationMethod: "OTP" | "QR_SEAL_TOKEN" | "OTP_AND_QR_SEAL_TOKEN";
  unlockedAt: string;
  pickupLatencySeconds: number | null;
}

export class RackService {
  private readonly failedOtpAttempts = new Map<string, number>();

  constructor(
    private readonly repo: WaveEngineRepository,
    private readonly sealSecret: string,
    private readonly mcpBridge: SwiggyMcpBridge
  ) {}

  getRackOverview(rackId: string) {
    const site = this.repo.getSiteByRackId(rackId);
    if (!site) {
      throw new AppError(404, "RACK_NOT_FOUND", `Thermal drop-rack '${rackId}' was not found`);
    }
    const cubbies = this.repo.listCubbiesByRack(rackId);
    const counts = {
      total: cubbies.length,
      available: 0,
      assigned: 0,
      dropped: 0,
      unlocked: 0,
      expired: 0,
    };
    for (const c of cubbies) {
      if (c.status === "AVAILABLE") counts.available += 1;
      else if (c.status === "ASSIGNED") counts.assigned += 1;
      else if (c.status === "DROPPED") counts.dropped += 1;
      else if (c.status === "UNLOCKED") counts.unlocked += 1;
      else if (c.status === "EXPIRED") counts.expired += 1;
    }
    return {
      rackId,
      site,
      capacity: counts,
      pickupWindowMinutes: WAVE_RULES.rackPickupWindowMinutes,
      cubbies,
    };
  }

  async assignRackCubbies(rackId: string, input: RackAssignRequest): Promise<RackAssignmentResult> {
    const site = this.repo.getSiteByRackId(rackId);
    if (!site) {
      throw new AppError(404, "RACK_NOT_FOUND", `Thermal drop-rack '${rackId}' was not found`);
    }

    const waveRecord = input.waveId ? this.repo.getWaveById(input.waveId) : undefined;
    if (input.waveId) {
      if (!waveRecord) {
        throw new AppError(404, "WAVE_NOT_FOUND", `Wave '${input.waveId}' was not found`);
      }
      if (waveRecord.wave.siteId !== site.siteId) {
        throw new AppError(
          400,
          "RACK_SITE_MISMATCH",
          `Wave '${input.waveId}' belongs to site '${waveRecord.wave.siteId}', not rack '${rackId}' (${site.siteId})`
        );
      }
      if (
        waveRecord.wave.status !== "LOCKED" &&
        waveRecord.wave.status !== "DISPATCHED" &&
        waveRecord.wave.status !== "RACK_DROPPED"
      ) {
        throw new AppError(
          409,
          "WAVE_NOT_LOCKED_FOR_RACK",
          `Cannot assign rack cubbies for wave '${input.waveId}' in status '${waveRecord.wave.status}'`
        );
      }
    }

    const targetOrders = this.resolveTargetOrderIds(input, waveRecord?.wave.waveId);
    if (targetOrders.length === 0) {
      throw new AppError(
        400,
        "NO_ORDERS_TO_ASSIGN",
        "Provide waveId (with LOCKED orders), orderId, or non-empty orderIds to assign cubbies"
      );
    }

    const nowIso = input.assignedAt ?? toIstIsoString(new Date());
    const hasDropPhoto = Boolean(input.dropPhotoUrl);
    const droppedAtIso = hasDropPhoto ? (input.droppedAt ?? nowIso) : null;
    const pickupDeadlineIso = droppedAtIso
      ? toIstIsoString(
          new Date(Date.parse(droppedAtIso) + WAVE_RULES.rackPickupWindowMinutes * 60 * 1000)
        )
      : null;

    // Validate order existence, wave membership, and cross-rack conflicts BEFORE mutating any cubby.
    const allCubbies = this.repo.listCubbiesByRack(rackId);
    const freePool = [
      ...allCubbies.filter((c) => c.status === "AVAILABLE"),
      ...allCubbies.filter((c) => c.status === "UNLOCKED"),
    ];
    let neededNewSlots = 0;

    for (const orderId of targetOrders) {
      const existingOrder = this.repo.getOrderById(orderId);
      if (waveRecord) {
        if (!existingOrder || existingOrder.waveId !== waveRecord.wave.waveId) {
          throw new AppError(
            400,
            "ORDER_NOT_IN_WAVE",
            `Order '${orderId}' does not belong to wave '${waveRecord.wave.waveId}'`
          );
        }
      }
      const existingCubby = this.repo.findCubbyByOrderId(orderId);
      if (existingCubby && existingCubby.rackId !== rackId && existingCubby.status !== "UNLOCKED") {
        throw new AppError(
          409,
          "CROSS_RACK_CONFLICT",
          `Order '${orderId}' is already assigned to rack '${existingCubby.rackId}'`
        );
      }
      if (!existingCubby || existingCubby.status === "UNLOCKED") {
        neededNewSlots += 1;
      }
    }

    if (neededNewSlots > freePool.length) {
      throw new AppError(
        409,
        "RACK_CAPACITY_EXCEEDED",
        `Thermal drop-rack '${rackId}' does not have enough available cubbies (${freePool.length} free, ${neededNewSlots} needed)`,
        { rackId, totalCubbies: site.totalCubbies, requestedOrders: targetOrders.length }
      );
    }

    const usedCubbyIds = new Set<string>();
    const assignedRecords: RackCubbyRecord[] = [];
    const newMappings: Array<{ orderId: string; cubbyId: string; studentId: string | null }> = [];

    for (const orderId of targetOrders) {
      const existingOrder = this.repo.getOrderById(orderId);
      const studentId = existingOrder?.studentId ?? input.studentId ?? null;
      const existingCubby = this.repo.findCubbyByOrderId(orderId);

      if (existingCubby && existingCubby.rackId === rackId && existingCubby.status !== "UNLOCKED") {
        usedCubbyIds.add(existingCubby.cubbyId);
        const sealToken =
          existingCubby.qrSealToken ??
          generateSealToken(
            {
              rackId,
              cubbyId: existingCubby.cubbyId,
              orderId,
              waveId: waveRecord?.wave.waveId ?? existingCubby.waveId,
            },
            this.sealSecret
          );
        const otp = existingCubby.otp ?? generateUnlockOtp();
        const updated: RackCubbyRecord = {
          ...existingCubby,
          studentId: existingCubby.studentId ?? studentId,
          waveId: waveRecord?.wave.waveId ?? existingCubby.waveId,
          qrSealToken: sealToken,
          qrUnlockPayload:
            existingCubby.qrUnlockPayload ??
            buildQrUnlockPayload(rackId, existingCubby.cubbyId, sealToken),
          otp,
          riderId: input.riderId ?? existingCubby.riderId,
          dropPhotoUrl: input.dropPhotoUrl ?? existingCubby.dropPhotoUrl,
          tamperSealVerified: hasDropPhoto
            ? (input.tamperSealVerified ?? false)
            : existingCubby.tamperSealVerified,
          status: hasDropPhoto ? "DROPPED" : existingCubby.status,
          droppedAt: existingCubby.droppedAt ?? droppedAtIso,
          pickupDeadlineAt: existingCubby.pickupDeadlineAt ?? pickupDeadlineIso,
        };
        this.repo.saveCubby(updated);
        assignedRecords.push(updated);
        newMappings.push({ orderId, cubbyId: updated.cubbyId, studentId: updated.studentId });
        continue;
      }

      const nextSlot = freePool.find((c) => !usedCubbyIds.has(c.cubbyId))!;
      usedCubbyIds.add(nextSlot.cubbyId);
      const sealToken = generateSealToken(
        {
          rackId,
          cubbyId: nextSlot.cubbyId,
          orderId,
          waveId: waveRecord?.wave.waveId ?? null,
        },
        this.sealSecret
      );
      const otp = generateUnlockOtp();

      const updated: RackCubbyRecord = {
        rackId,
        cubbyId: nextSlot.cubbyId,
        status: hasDropPhoto ? "DROPPED" : "ASSIGNED",
        waveId: waveRecord?.wave.waveId ?? null,
        orderId,
        studentId,
        qrSealToken: sealToken,
        qrUnlockPayload: buildQrUnlockPayload(rackId, nextSlot.cubbyId, sealToken),
        otp,
        riderId: input.riderId ?? null,
        dropPhotoUrl: input.dropPhotoUrl ?? null,
        tamperSealVerified: hasDropPhoto ? (input.tamperSealVerified ?? false) : false,
        assignedAt: nowIso,
        droppedAt: droppedAtIso,
        pickupDeadlineAt: pickupDeadlineIso,
        unlockedAt: null,
      };
      this.repo.saveCubby(updated);
      assignedRecords.push(updated);
      newMappings.push({ orderId, cubbyId: updated.cubbyId, studentId: updated.studentId });
    }

    const cubbyAssignments: Record<string, string> = waveRecord
      ? { ...waveRecord.wave.cubbyAssignments }
      : {};

    for (const mapping of newMappings) {
      cubbyAssignments[mapping.orderId] = mapping.cubbyId;
      const order = this.repo.getOrderById(mapping.orderId);
      if (order) {
        this.repo.saveOrder({ ...order, cubbyId: mapping.cubbyId });
      }
    }

    let finalWaveStatus: string | null = null;
    if (waveRecord) {
      const waveOrders = this.repo
        .listOrdersByWave(waveRecord.wave.waveId)
        .filter((o) => o.routing === "WAVE");
      const allWaveOrdersDropped =
        waveOrders.length > 0 &&
        waveOrders.every((o) => {
          const cubby = this.repo.findCubbyByOrderId(o.orderId);
          return cubby?.status === "DROPPED" || cubby?.status === "UNLOCKED";
        });

      const nextStatus = allWaveOrdersDropped ? "RACK_DROPPED" : waveRecord.wave.status;
      const updatedWave = {
        ...waveRecord,
        updatedAt: droppedAtIso ?? nowIso,
        riderId: input.riderId ?? waveRecord.riderId,
        wave: {
          ...waveRecord.wave,
          status: nextStatus,
          cubbyAssignments,
        },
      };
      this.repo.saveWave(updatedWave);
      finalWaveStatus = nextStatus;

      const eventType = hasDropPhoto ? "RACK_DROPPED" : "CUBBIES_RESERVED";
      const event: WaveEvent = {
        eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        waveId: waveRecord.wave.waveId,
        type: eventType,
        message: hasDropPhoto
          ? `Rider dropped ${assignedRecords.length} tamper-sealed bags into rack ${rackId}. Pickup window: ${WAVE_RULES.rackPickupWindowMinutes} min.`
          : `Reserved ${assignedRecords.length} unique QR cubbies on rack ${rackId}.`,
        payload: {
          rackId,
          cubbyAssignments,
          riderId: input.riderId ?? null,
          dropPhotoUrl: input.dropPhotoUrl ?? null,
          pickupDeadlineAt: pickupDeadlineIso,
        },
        emittedAt: droppedAtIso ?? nowIso,
      };
      this.repo.appendEvent(event);
      await this.mcpBridge.publishWaveEvent(event);
    }

    return {
      rackId,
      waveId: waveRecord?.wave.waveId ?? null,
      assigned: assignedRecords,
      cubbyAssignments,
      waveStatus: finalWaveStatus,
    };
  }

  async unlockCubby(rackId: string, input: RackUnlockRequest): Promise<RackUnlockResult> {
    const site = this.repo.getSiteByRackId(rackId);
    if (!site) {
      throw new AppError(404, "RACK_NOT_FOUND", `Thermal drop-rack '${rackId}' was not found`);
    }

    const cubby = this.repo.getCubby(rackId, input.cubbyId);
    if (!cubby) {
      throw new AppError(
        404,
        "CUBBY_NOT_FOUND",
        `Cubby '${input.cubbyId}' does not exist on rack '${rackId}'`
      );
    }

    if (cubby.status === "AVAILABLE") {
      throw new AppError(409, "CUBBY_EMPTY", `Cubby '${input.cubbyId}' has no assigned order`);
    }
    if (cubby.status === "UNLOCKED") {
      throw new AppError(409, "ALREADY_UNLOCKED", `Cubby '${input.cubbyId}' was already unlocked`);
    }
    if (cubby.status === "EXPIRED") {
      throw new AppError(410, "PICKUP_WINDOW_EXPIRED", `Pickup window for cubby '${input.cubbyId}' has expired`);
    }

    if (cubby.status === "ASSIGNED") {
      throw new AppError(409, "NOT_YET_DROPPED", `Cubby '${input.cubbyId}' has not been dropped yet`);
    }

    if (input.orderId && cubby.orderId !== input.orderId) {
      throw new AppError(
        403,
        "ORDER_MISMATCH",
        `Order '${input.orderId}' does not match cubby '${input.cubbyId}'`
      );
    }
    if (cubby.studentId && (!input.studentId || cubby.studentId !== input.studentId)) {
      throw new AppError(
        403,
        "STUDENT_MISMATCH",
        `Student identity mismatch for cubby '${input.cubbyId}'`
      );
    }

    const attemptKey = `${rackId}:${input.cubbyId}`;
    const attempts = this.failedOtpAttempts.get(attemptKey) ?? 0;
    if (input.otp && attempts >= 5) {
      throw new AppError(429, "OTP_LOCKED", `Too many invalid OTP attempts for cubby '${input.cubbyId}'`);
    }

    const unlockedAtDate = new Date();
    const unlockedAtIso = toIstIsoString(unlockedAtDate);

    // Verify tamper-evident QR seal token and/or OTP before revealing expiry state or unlocking.
    let verifiedSeal = false;
    let verifiedOtp = false;

    if (input.qrSealToken) {
      if (!cubby.qrSealToken) {
        throw new AppError(403, "TAMPERED_SEAL_TOKEN", "No seal token is bound to this cubby");
      }
      const check = verifySealToken(input.qrSealToken, cubby.qrSealToken, this.sealSecret);
      if (!check.valid) {
        throw new AppError(
          403,
          "TAMPERED_SEAL_TOKEN",
          `Tamper-evident QR seal verification failed (${check.reason})`
        );
      }
      verifiedSeal = true;
    }

    if (input.otp) {
      if (!cubby.otp || !verifyUnlockOtp(input.otp, cubby.otp)) {
        this.failedOtpAttempts.set(attemptKey, attempts + 1);
        throw new AppError(403, "INVALID_OTP", "Invalid 6-digit unlock OTP");
      }
      this.failedOtpAttempts.delete(attemptKey);
      verifiedOtp = true;
    }

    if (!verifiedSeal && !verifiedOtp) {
      throw new AppError(403, "INVALID_CREDENTIALS", "Valid OTP or QR seal token required");
    }

    if (cubby.pickupDeadlineAt && unlockedAtDate.getTime() >= Date.parse(cubby.pickupDeadlineAt)) {
      this.repo.saveCubby({ ...cubby, status: "EXPIRED" });
      throw new AppError(
        410,
        "PICKUP_WINDOW_EXPIRED",
        `Pickup window of ${WAVE_RULES.rackPickupWindowMinutes} minutes has expired for cubby '${input.cubbyId}'`,
        { pickupDeadlineAt: cubby.pickupDeadlineAt, unlockedAt: unlockedAtIso }
      );
    }

    const updated: RackCubbyRecord = {
      ...cubby,
      status: "UNLOCKED",
      tamperSealVerified: cubby.tamperSealVerified || verifiedSeal,
      unlockedAt: unlockedAtIso,
    };
    this.repo.saveCubby(updated);

    const pickupLatencySeconds = cubby.droppedAt
      ? Math.max(0, Math.round((unlockedAtDate.getTime() - Date.parse(cubby.droppedAt)) / 1000))
      : null;

    if (cubby.waveId) {
      const event: WaveEvent = {
        eventId: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        waveId: cubby.waveId,
        type: "CUBBY_UNLOCKED",
        message: `Cubby ${cubby.cubbyId} unlocked for order ${cubby.orderId}.`,
        payload: {
          rackId,
          cubbyId: cubby.cubbyId,
          orderId: cubby.orderId,
          studentId: cubby.studentId,
          pickupLatencySeconds,
        },
        emittedAt: unlockedAtIso,
      };
      this.repo.appendEvent(event);
      await this.mcpBridge.publishWaveEvent(event);
    }

    const verificationMethod =
      verifiedOtp && verifiedSeal
        ? "OTP_AND_QR_SEAL_TOKEN"
        : verifiedSeal
          ? "QR_SEAL_TOKEN"
          : "OTP";

    return {
      rackId,
      cubbyId: cubby.cubbyId,
      orderId: cubby.orderId,
      waveId: cubby.waveId,
      studentId: cubby.studentId,
      status: "UNLOCKED",
      tamperVerified: updated.tamperSealVerified,
      verificationMethod,
      unlockedAt: unlockedAtIso,
      pickupLatencySeconds,
    };
  }

  private resolveTargetOrderIds(input: RackAssignRequest, waveId?: string): string[] {
    const ids: string[] = [];
    if (input.orderId) ids.push(input.orderId);
    if (input.orderIds) ids.push(...input.orderIds);

    if (ids.length === 0 && waveId) {
      const orders = this.repo.listOrdersByWave(waveId).filter((o) => o.routing === "WAVE");
      ids.push(...orders.map((o) => o.orderId));
    }
    return Array.from(new Set(ids));
  }
}

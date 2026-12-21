import { randomUUID } from "node:crypto";
import { OrchError } from "../errors.js";

export interface CartLockRecord {
  cartId: string;
  lockId: string;
  ownerSplitId: string;
  ownerSource: "MCP_ORCH";
  lockedAt: string;
  expiresAt: string;
  expiresAtMs: number;
  status: "LOCKED" | "RELEASED";
  releasedAt?: string;
}

/**
 * Server-side Instamart Cart Sync Lock.
 * Prevents concurrent mobile app sessions from overwriting active MCP Instamart carts
 * while a squad UPI split session is collecting shares and settling checkout.
 */
export class CartSyncLockManager {
  private readonly locks = new Map<string, CartLockRecord>();
  private readonly ttlMs: number;

  constructor(ttlMs = 15 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  private getActiveLock(cartId: string): CartLockRecord | null {
    const rec = this.locks.get(cartId);
    if (!rec) return null;
    if (rec.status === "RELEASED") return null;
    if (Date.now() >= rec.expiresAtMs) {
      rec.status = "RELEASED";
      rec.releasedAt = new Date().toISOString();
      return null;
    }
    return rec;
  }

  acquire(cartId: string, ownerSplitId: string, existingLockId?: string): CartLockRecord {
    const active = this.getActiveLock(cartId);
    if (active) {
      if (active.ownerSplitId === ownerSplitId || (existingLockId && active.lockId === existingLockId)) {
        active.ownerSplitId = ownerSplitId;
        active.expiresAtMs = Date.now() + this.ttlMs;
        active.expiresAt = new Date(active.expiresAtMs).toISOString();
        return { ...active };
      }
      throw new OrchError(
        423,
        "CART_SYNC_LOCKED",
        `Instamart cart '${cartId}' is already locked by active MCP split '${active.ownerSplitId}'.`,
        {
          cartId,
          lockedBySplitId: active.ownerSplitId,
          expiresAt: active.expiresAt,
        }
      );
    }

    const now = Date.now();
    const record: CartLockRecord = {
      cartId,
      lockId: `LOCK-${randomUUID().slice(0, 10).toUpperCase()}`,
      ownerSplitId,
      ownerSource: "MCP_ORCH",
      lockedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.ttlMs).toISOString(),
      expiresAtMs: now + this.ttlMs,
      status: "LOCKED",
    };
    this.locks.set(cartId, record);
    return { ...record };
  }

  assertCanMutate(cartId: string, suppliedLockId?: string, clientSource?: string): void {
    const active = this.getActiveLock(cartId);
    if (!active) return;

    if (clientSource === "MOBILE_APP" || !suppliedLockId || suppliedLockId !== active.lockId) {
      throw new OrchError(
        423,
        "CART_SYNC_LOCKED",
        `Instamart cart '${cartId}' is locked by active MCP split '${active.ownerSplitId}'. External/mobile app writes are blocked until settlement completes or expires.`,
        {
          cartId,
          ownerSplitId: active.ownerSplitId,
          clientSource: clientSource ?? "UNKNOWN",
          expiresAt: active.expiresAt,
          action: "Complete or cancel the squad split before editing the cart in the mobile app.",
        }
      );
    }
  }

  getLock(cartId: string): CartLockRecord | null {
    const active = this.getActiveLock(cartId);
    return active ? { ...active } : null;
  }

  release(cartId: string, lockId: string): CartLockRecord {
    const active = this.getActiveLock(cartId);
    if (!active) {
      const existing = this.locks.get(cartId);
      if (existing && existing.lockId === lockId) {
        return { ...existing };
      }
      throw new OrchError(404, "CART_LOCK_NOT_FOUND", `No active lock found for cart '${cartId}'.`);
    }
    if (active.lockId !== lockId) {
      throw new OrchError(
        403,
        "CART_LOCK_MISMATCH",
        "Only the owning MCP split session can release this Instamart cart lock."
      );
    }
    active.status = "RELEASED";
    active.releasedAt = new Date().toISOString();
    return { ...active };
  }
}

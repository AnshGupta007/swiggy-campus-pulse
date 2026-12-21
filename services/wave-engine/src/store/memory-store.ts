import {
  CAMPUS_SITES,
  INSTAMART_NIGHT_DROP_SKUS,
  WAVE_PARTNER_RESTAURANTS,
  generateRackCubbyIds,
  type CampusSite,
  type InstamartSku,
  type MessSkipLedgerEntry,
  type RackCubbyRecord,
  type WaveEvent,
  type WaveParticipantOrder,
  type WavePartnerRestaurant,
} from "@campus-pulse/contracts";
import type { WaveEngineRepository, WaveRecord } from "./repository.js";

function clone<T>(value: T): T {
  return structuredClone(value);
}

export class InMemoryWaveEngineStore implements WaveEngineRepository {
  public readonly kind = "memory" as const;

  private readonly sites = new Map<string, CampusSite>();
  private readonly sitesByRack = new Map<string, CampusSite>();
  private readonly restaurants = new Map<string, WavePartnerRestaurant>();
  private readonly skus = new Map<string, InstamartSku>();
  private readonly waves = new Map<string, WaveRecord>();
  private readonly orders = new Map<string, WaveParticipantOrder>();
  private readonly events = new Map<string, WaveEvent[]>();
  private readonly cubbies = new Map<string, RackCubbyRecord>();
  private readonly messCredits = new Map<string, MessSkipLedgerEntry>();

  constructor(
    seedSites: CampusSite[] = CAMPUS_SITES,
    seedRestaurants: WavePartnerRestaurant[] = WAVE_PARTNER_RESTAURANTS,
    seedSkus: InstamartSku[] = INSTAMART_NIGHT_DROP_SKUS
  ) {
    for (const site of seedSites) {
      const copy = clone(site);
      this.sites.set(copy.siteId, copy);
      this.sitesByRack.set(copy.gateRackId, copy);
      for (const cubbyId of generateRackCubbyIds(copy.totalCubbies)) {
        const key = `${copy.gateRackId}:${cubbyId}`;
        this.cubbies.set(key, {
          rackId: copy.gateRackId,
          cubbyId,
          status: "AVAILABLE",
          waveId: null,
          orderId: null,
          studentId: null,
          qrSealToken: null,
          qrUnlockPayload: null,
          otp: null,
          riderId: null,
          dropPhotoUrl: null,
          tamperSealVerified: false,
          assignedAt: null,
          droppedAt: null,
          pickupDeadlineAt: null,
          unlockedAt: null,
        });
      }
    }

    for (const rest of seedRestaurants) {
      this.restaurants.set(rest.restaurantId, clone(rest));
    }

    for (const sku of seedSkus) {
      this.skus.set(sku.skuId, clone(sku));
    }
  }

  listSites(): CampusSite[] {
    return Array.from(this.sites.values()).map(clone);
  }

  getSiteById(siteId: string): CampusSite | undefined {
    const found = this.sites.get(siteId);
    return found ? clone(found) : undefined;
  }

  getSiteByRackId(rackId: string): CampusSite | undefined {
    const found = this.sitesByRack.get(rackId);
    return found ? clone(found) : undefined;
  }

  listRestaurants(): WavePartnerRestaurant[] {
    return Array.from(this.restaurants.values()).map(clone);
  }

  getRestaurantById(restaurantId: string): WavePartnerRestaurant | undefined {
    const found = this.restaurants.get(restaurantId);
    return found ? clone(found) : undefined;
  }

  listInstamartSkus(): InstamartSku[] {
    return Array.from(this.skus.values()).map(clone);
  }

  getInstamartSkuById(skuId: string): InstamartSku | undefined {
    const found = this.skus.get(skuId);
    return found ? clone(found) : undefined;
  }

  getWaveById(waveId: string): WaveRecord | undefined {
    const found = this.waves.get(waveId);
    return found ? clone(found) : undefined;
  }

  findWaveBySiteWindow(siteId: string, windowDate: string, windowTime: string): WaveRecord | undefined {
    for (const record of this.waves.values()) {
      if (
        record.wave.siteId === siteId &&
        record.windowDate === windowDate &&
        record.wave.windowTime === windowTime
      ) {
        return clone(record);
      }
    }
    return undefined;
  }

  listWavesBySite(siteId: string): WaveRecord[] {
    return Array.from(this.waves.values())
      .filter((record) => record.wave.siteId === siteId)
      .sort((a, b) => a.closeTimeIso.localeCompare(b.closeTimeIso))
      .map(clone);
  }

  saveWave(record: WaveRecord): void {
    this.waves.set(record.wave.waveId, clone(record));
  }

  listOrdersByWave(waveId: string): WaveParticipantOrder[] {
    return Array.from(this.orders.values())
      .filter((o) => o.waveId === waveId)
      .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
      .map(clone);
  }

  getOrderById(orderId: string): WaveParticipantOrder | undefined {
    const found = this.orders.get(orderId);
    return found ? clone(found) : undefined;
  }

  saveOrder(order: WaveParticipantOrder): void {
    this.orders.set(order.orderId, clone(order));
  }

  listEventsByWave(waveId: string): WaveEvent[] {
    return (this.events.get(waveId) ?? []).map(clone);
  }

  appendEvent(event: WaveEvent): void {
    const list = this.events.get(event.waveId) ?? [];
    list.push(clone(event));
    this.events.set(event.waveId, list);
  }

  listCubbiesByRack(rackId: string): RackCubbyRecord[] {
    return Array.from(this.cubbies.values())
      .filter((c) => c.rackId === rackId)
      .map(clone);
  }

  getCubby(rackId: string, cubbyId: string): RackCubbyRecord | undefined {
    const found = this.cubbies.get(`${rackId}:${cubbyId}`);
    return found ? clone(found) : undefined;
  }

  findCubbyByOrderId(orderId: string): RackCubbyRecord | undefined {
    for (const cubby of this.cubbies.values()) {
      if (cubby.orderId === orderId) return clone(cubby);
    }
    return undefined;
  }

  saveCubby(cubby: RackCubbyRecord): void {
    this.cubbies.set(`${cubby.rackId}:${cubby.cubbyId}`, clone(cubby));
  }

  listMessSkipCreditsByStudent(studentId: string): MessSkipLedgerEntry[] {
    return Array.from(this.messCredits.values())
      .filter((entry) => entry.studentId === studentId)
      .sort((a, b) => b.skippedAt.localeCompare(a.skippedAt))
      .map(clone);
  }

  getMessSkipCreditById(creditId: string): MessSkipLedgerEntry | undefined {
    const found = this.messCredits.get(creditId);
    return found ? clone(found) : undefined;
  }

  findMessSkipDuplicate(
    studentId: string,
    hostelId: string,
    mealSlot: string,
    mealDate: string
  ): MessSkipLedgerEntry | undefined {
    for (const entry of this.messCredits.values()) {
      if (
        entry.studentId === studentId &&
        entry.hostelId === hostelId &&
        entry.mealSlot === mealSlot &&
        entry.mealDate === mealDate
      ) {
        return clone(entry);
      }
    }
    return undefined;
  }

  countMessSkipsForMonth(studentId: string, monthKey: string): number {
    let count = 0;
    for (const entry of this.messCredits.values()) {
      if (entry.studentId === studentId && entry.monthKey === monthKey) {
        count += 1;
      }
    }
    return count;
  }

  saveMessSkipCredit(entry: MessSkipLedgerEntry): void {
    this.messCredits.set(entry.creditId, clone(entry));
  }

  close(): void {
    // Nothing to release for in-memory store.
  }
}

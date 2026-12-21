import type {
  CampusSite,
  InstamartSku,
  MessSkipLedgerEntry,
  RackCubbyRecord,
  WaveEvent,
  WaveOrder,
  WaveParticipantOrder,
  WavePartnerRestaurant,
} from "@campus-pulse/contracts";

export interface WaveRecord {
  wave: WaveOrder;
  windowDate: string;
  closeTimeIso: string;
  createdAt: string;
  updatedAt: string;
  lockedAt: string | null;
  dispatchedAt: string | null;
  riderId: string | null;
  fallbackReason: string | null;
  clusterDistanceKm: number | null;
}

export interface WaveEngineRepository {
  readonly kind: "sqlite" | "memory";

  // Catalog & sites
  listSites(): CampusSite[];
  getSiteById(siteId: string): CampusSite | undefined;
  getSiteByRackId(rackId: string): CampusSite | undefined;
  listRestaurants(): WavePartnerRestaurant[];
  getRestaurantById(restaurantId: string): WavePartnerRestaurant | undefined;
  listInstamartSkus(): InstamartSku[];
  getInstamartSkuById(skuId: string): InstamartSku | undefined;

  // Waves & participant orders
  getWaveById(waveId: string): WaveRecord | undefined;
  findWaveBySiteWindow(siteId: string, windowDate: string, windowTime: string): WaveRecord | undefined;
  listWavesBySite(siteId: string): WaveRecord[];
  saveWave(record: WaveRecord): void;

  listOrdersByWave(waveId: string): WaveParticipantOrder[];
  getOrderById(orderId: string): WaveParticipantOrder | undefined;
  saveOrder(order: WaveParticipantOrder): void;

  listEventsByWave(waveId: string): WaveEvent[];
  appendEvent(event: WaveEvent): void;

  // Thermal rack cubbies
  listCubbiesByRack(rackId: string): RackCubbyRecord[];
  getCubby(rackId: string, cubbyId: string): RackCubbyRecord | undefined;
  findCubbyByOrderId(orderId: string): RackCubbyRecord | undefined;
  saveCubby(cubby: RackCubbyRecord): void;

  // Mess-skip ledger
  listMessSkipCreditsByStudent(studentId: string): MessSkipLedgerEntry[];
  getMessSkipCreditById(creditId: string): MessSkipLedgerEntry | undefined;
  findMessSkipDuplicate(
    studentId: string,
    hostelId: string,
    mealSlot: string,
    mealDate: string
  ): MessSkipLedgerEntry | undefined;
  countMessSkipsForMonth(studentId: string, monthKey: string): number;
  saveMessSkipCredit(entry: MessSkipLedgerEntry): void;

  close(): void;
}

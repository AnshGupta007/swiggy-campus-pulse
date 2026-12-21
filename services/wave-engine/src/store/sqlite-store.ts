import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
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

interface SqlStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

interface SqlDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqlStatement;
  close(): void;
}

/**
 * ACID SQLite repository backed by Node's built-in `node:sqlite` DatabaseSync.
 * Dynamically imported so Node 20 runtimes without `node:sqlite` can cleanly fall back to memory.
 */
export class SqliteWaveEngineStore implements WaveEngineRepository {
  public readonly kind = "sqlite" as const;

  private readonly sites = new Map<string, CampusSite>();
  private readonly sitesByRack = new Map<string, CampusSite>();
  private readonly restaurants = new Map<string, WavePartnerRestaurant>();
  private readonly skus = new Map<string, InstamartSku>();
  private readonly db: SqlDatabase;

  private constructor(db: SqlDatabase) {
    this.db = db;
    this.initSchema();
    this.seedCatalogAndRacks();
  }

  static async open(dbPath: string): Promise<SqliteWaveEngineStore> {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    const moduleName = "node:sqlite";
    const sqliteModule = (await import(moduleName)) as {
      DatabaseSync: new (path: string) => SqlDatabase;
    };
    const db = new sqliteModule.DatabaseSync(dbPath);
    return new SqliteWaveEngineStore(db);
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS waves (
        wave_id TEXT PRIMARY KEY,
        site_id TEXT NOT NULL,
        window_date TEXT NOT NULL,
        window_time TEXT NOT NULL,
        close_time_iso TEXT NOT NULL,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        UNIQUE(site_id, window_date, window_time)
      );
      CREATE INDEX IF NOT EXISTS idx_waves_site ON waves(site_id, close_time_iso);

      CREATE TABLE IF NOT EXISTS wave_orders (
        order_id TEXT PRIMARY KEY,
        wave_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        joined_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wave_orders_wave ON wave_orders(wave_id, joined_at);

      CREATE TABLE IF NOT EXISTS wave_events (
        event_id TEXT PRIMARY KEY,
        wave_id TEXT NOT NULL,
        emitted_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_wave_events_wave ON wave_events(wave_id, emitted_at);

      CREATE TABLE IF NOT EXISTS rack_cubbies (
        rack_id TEXT NOT NULL,
        cubby_id TEXT NOT NULL,
        seq INTEGER NOT NULL,
        order_id TEXT,
        status TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        PRIMARY KEY(rack_id, cubby_id)
      );
      CREATE INDEX IF NOT EXISTS idx_rack_cubbies_order ON rack_cubbies(order_id);

      CREATE TABLE IF NOT EXISTS mess_skip_credits (
        credit_id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        hostel_id TEXT NOT NULL,
        meal_slot TEXT NOT NULL,
        meal_date TEXT NOT NULL,
        month_key TEXT NOT NULL,
        skipped_at TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        UNIQUE(student_id, hostel_id, meal_slot, meal_date)
      );
      CREATE INDEX IF NOT EXISTS idx_mess_credits_student ON mess_skip_credits(student_id, skipped_at);
      CREATE INDEX IF NOT EXISTS idx_mess_credits_month ON mess_skip_credits(student_id, month_key);
    `);
  }

  private seedCatalogAndRacks(): void {
    const insertCubby = this.db.prepare(`
      INSERT OR IGNORE INTO rack_cubbies (rack_id, cubby_id, seq, order_id, status, payload_json)
      VALUES (?, ?, ?, NULL, ?, ?)
    `);

    for (const site of CAMPUS_SITES) {
      const copy = structuredClone(site);
      this.sites.set(copy.siteId, copy);
      this.sitesByRack.set(copy.gateRackId, copy);

      const cubbyIds = generateRackCubbyIds(copy.totalCubbies);
      cubbyIds.forEach((cubbyId, idx) => {
        const record: RackCubbyRecord = {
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
        };
        insertCubby.run(copy.gateRackId, cubbyId, idx, record.status, JSON.stringify(record));
      });
    }

    for (const rest of WAVE_PARTNER_RESTAURANTS) {
      this.restaurants.set(rest.restaurantId, structuredClone(rest));
    }

    for (const sku of INSTAMART_NIGHT_DROP_SKUS) {
      this.skus.set(sku.skuId, structuredClone(sku));
    }
  }

  listSites(): CampusSite[] {
    return Array.from(this.sites.values()).map((s) => structuredClone(s));
  }

  getSiteById(siteId: string): CampusSite | undefined {
    const s = this.sites.get(siteId);
    return s ? structuredClone(s) : undefined;
  }

  getSiteByRackId(rackId: string): CampusSite | undefined {
    const s = this.sitesByRack.get(rackId);
    return s ? structuredClone(s) : undefined;
  }

  listRestaurants(): WavePartnerRestaurant[] {
    return Array.from(this.restaurants.values()).map((r) => structuredClone(r));
  }

  getRestaurantById(restaurantId: string): WavePartnerRestaurant | undefined {
    const r = this.restaurants.get(restaurantId);
    return r ? structuredClone(r) : undefined;
  }

  listInstamartSkus(): InstamartSku[] {
    return Array.from(this.skus.values()).map((sku) => structuredClone(sku));
  }

  getInstamartSkuById(skuId: string): InstamartSku | undefined {
    const sku = this.skus.get(skuId);
    return sku ? structuredClone(sku) : undefined;
  }

  getWaveById(waveId: string): WaveRecord | undefined {
    const row = this.db
      .prepare("SELECT payload_json FROM waves WHERE wave_id = ?")
      .get(waveId);
    return row ? (JSON.parse(String(row.payload_json)) as WaveRecord) : undefined;
  }

  findWaveBySiteWindow(siteId: string, windowDate: string, windowTime: string): WaveRecord | undefined {
    const row = this.db
      .prepare(
        "SELECT payload_json FROM waves WHERE site_id = ? AND window_date = ? AND window_time = ?"
      )
      .get(siteId, windowDate, windowTime);
    return row ? (JSON.parse(String(row.payload_json)) as WaveRecord) : undefined;
  }

  listWavesBySite(siteId: string): WaveRecord[] {
    const rows = this.db
      .prepare("SELECT payload_json FROM waves WHERE site_id = ? ORDER BY close_time_iso ASC")
      .all(siteId);
    return rows.map((r) => JSON.parse(String(r.payload_json)) as WaveRecord);
  }

  saveWave(record: WaveRecord): void {
    this.db
      .prepare(
        `INSERT INTO waves (wave_id, site_id, window_date, window_time, close_time_iso, status, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(wave_id) DO UPDATE SET
           status = excluded.status,
           close_time_iso = excluded.close_time_iso,
           payload_json = excluded.payload_json`
      )
      .run(
        record.wave.waveId,
        record.wave.siteId,
        record.windowDate,
        record.wave.windowTime,
        record.closeTimeIso,
        record.wave.status,
        JSON.stringify(record)
      );
  }

  listOrdersByWave(waveId: string): WaveParticipantOrder[] {
    const rows = this.db
      .prepare("SELECT payload_json FROM wave_orders WHERE wave_id = ? ORDER BY joined_at ASC")
      .all(waveId);
    return rows.map((r) => JSON.parse(String(r.payload_json)) as WaveParticipantOrder);
  }

  getOrderById(orderId: string): WaveParticipantOrder | undefined {
    const row = this.db
      .prepare("SELECT payload_json FROM wave_orders WHERE order_id = ?")
      .get(orderId);
    return row ? (JSON.parse(String(row.payload_json)) as WaveParticipantOrder) : undefined;
  }

  saveOrder(order: WaveParticipantOrder): void {
    this.db
      .prepare(
        `INSERT INTO wave_orders (order_id, wave_id, student_id, joined_at, payload_json)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(order_id) DO UPDATE SET payload_json = excluded.payload_json`
      )
      .run(order.orderId, order.waveId, order.studentId, order.joinedAt, JSON.stringify(order));
  }

  listEventsByWave(waveId: string): WaveEvent[] {
    const rows = this.db
      .prepare("SELECT payload_json FROM wave_events WHERE wave_id = ? ORDER BY emitted_at ASC, rowid ASC")
      .all(waveId);
    return rows.map((r) => JSON.parse(String(r.payload_json)) as WaveEvent);
  }

  appendEvent(event: WaveEvent): void {
    this.db
      .prepare(
        "INSERT OR REPLACE INTO wave_events (event_id, wave_id, emitted_at, payload_json) VALUES (?, ?, ?, ?)"
      )
      .run(event.eventId, event.waveId, event.emittedAt, JSON.stringify(event));
  }

  listCubbiesByRack(rackId: string): RackCubbyRecord[] {
    const rows = this.db
      .prepare("SELECT payload_json FROM rack_cubbies WHERE rack_id = ? ORDER BY seq ASC")
      .all(rackId);
    return rows.map((r) => JSON.parse(String(r.payload_json)) as RackCubbyRecord);
  }

  getCubby(rackId: string, cubbyId: string): RackCubbyRecord | undefined {
    const row = this.db
      .prepare("SELECT payload_json FROM rack_cubbies WHERE rack_id = ? AND cubby_id = ?")
      .get(rackId, cubbyId);
    return row ? (JSON.parse(String(row.payload_json)) as RackCubbyRecord) : undefined;
  }

  findCubbyByOrderId(orderId: string): RackCubbyRecord | undefined {
    const row = this.db
      .prepare("SELECT payload_json FROM rack_cubbies WHERE order_id = ? LIMIT 1")
      .get(orderId);
    return row ? (JSON.parse(String(row.payload_json)) as RackCubbyRecord) : undefined;
  }

  saveCubby(cubby: RackCubbyRecord): void {
    this.db
      .prepare(
        `UPDATE rack_cubbies
         SET order_id = ?, status = ?, payload_json = ?
         WHERE rack_id = ? AND cubby_id = ?`
      )
      .run(cubby.orderId, cubby.status, JSON.stringify(cubby), cubby.rackId, cubby.cubbyId);
  }

  listMessSkipCreditsByStudent(studentId: string): MessSkipLedgerEntry[] {
    const rows = this.db
      .prepare(
        "SELECT payload_json FROM mess_skip_credits WHERE student_id = ? ORDER BY skipped_at DESC, rowid DESC"
      )
      .all(studentId);
    return rows.map((r) => JSON.parse(String(r.payload_json)) as MessSkipLedgerEntry);
  }

  getMessSkipCreditById(creditId: string): MessSkipLedgerEntry | undefined {
    const row = this.db
      .prepare("SELECT payload_json FROM mess_skip_credits WHERE credit_id = ?")
      .get(creditId);
    return row ? (JSON.parse(String(row.payload_json)) as MessSkipLedgerEntry) : undefined;
  }

  findMessSkipDuplicate(
    studentId: string,
    hostelId: string,
    mealSlot: string,
    mealDate: string
  ): MessSkipLedgerEntry | undefined {
    const row = this.db
      .prepare(
        `SELECT payload_json FROM mess_skip_credits
         WHERE student_id = ? AND hostel_id = ? AND meal_slot = ? AND meal_date = ?`
      )
      .get(studentId, hostelId, mealSlot, mealDate);
    return row ? (JSON.parse(String(row.payload_json)) as MessSkipLedgerEntry) : undefined;
  }

  countMessSkipsForMonth(studentId: string, monthKey: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) as total FROM mess_skip_credits WHERE student_id = ? AND month_key = ?")
      .get(studentId, monthKey);
    return Number(row?.total ?? 0);
  }

  saveMessSkipCredit(entry: MessSkipLedgerEntry): void {
    this.db
      .prepare(
        `INSERT INTO mess_skip_credits
         (credit_id, student_id, hostel_id, meal_slot, meal_date, month_key, skipped_at, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(credit_id) DO UPDATE SET payload_json = excluded.payload_json`
      )
      .run(
        entry.creditId,
        entry.studentId,
        entry.hostelId,
        entry.mealSlot,
        entry.mealDate,
        entry.monthKey,
        entry.skippedAt,
        JSON.stringify(entry)
      );
  }

  close(): void {
    this.db.close();
  }
}

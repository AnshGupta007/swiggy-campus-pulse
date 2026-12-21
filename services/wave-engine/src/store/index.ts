import type { StorePreference } from "../config.js";
import { InMemoryWaveEngineStore } from "./memory-store.js";
import type { WaveEngineRepository } from "./repository.js";
import { SqliteWaveEngineStore } from "./sqlite-store.js";

export type { WaveEngineRepository, WaveRecord } from "./repository.js";
export { InMemoryWaveEngineStore } from "./memory-store.js";
export { SqliteWaveEngineStore } from "./sqlite-store.js";

export async function createWaveEngineStore(
  preference: StorePreference,
  dbPath: string
): Promise<WaveEngineRepository> {
  if (preference === "memory") {
    return new InMemoryWaveEngineStore();
  }

  try {
    return await SqliteWaveEngineStore.open(dbPath);
  } catch (err) {
    if (preference === "sqlite") {
      throw err;
    }
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(`[wave-engine] node:sqlite unavailable (${reason}); falling back to in-memory store.`);
    return new InMemoryWaveEngineStore();
  }
}

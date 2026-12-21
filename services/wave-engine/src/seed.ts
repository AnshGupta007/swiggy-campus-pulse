import { toIstDateString } from "@campus-pulse/contracts";
import type { MessSkipService } from "./services/mess-skip-service.js";
import type { WaveService } from "./services/wave-service.js";
import type { WaveEngineRepository } from "./store/repository.js";

/**
 * Seeds a small, realistic demo state on fresh startups (only when WAVE_ENGINE_SEED_DEMO=true).
 * Idempotent: skips seeding if Block B already has waves or STU-101 already has credits.
 */
export async function seedDemoData(
  repo: WaveEngineRepository,
  waveService: WaveService,
  messSkipService: MessSkipService
): Promise<void> {
  const existingWaves = repo.listWavesBySite("SITE-HOSTEL-B");
  if (existingWaves.length === 0) {
    const todayIst = toIstDateString(new Date());
    await waveService.joinWave({
      siteId: "SITE-HOSTEL-B",
      windowTime: "20:30",
      windowDate: todayIst,
      studentId: "STU-101",
      studentName: "Aarav Mehta",
      roomNumber: "B-314",
      restaurantId: "REST-EATRIGHT-01",
      items: [
        {
          itemId: "ITEM-ER-01",
          name: "Paneer Tikka Millet Bowl",
          quantity: 1,
          unitPriceInr: 149,
        },
      ],
      instamartItems: [],
      applyMessCreditInr: 0,
      joinedAt: `${todayIst}T20:16:00.000+05:30`,
    });

    await waveService.joinWave({
      siteId: "SITE-HOSTEL-B",
      windowTime: "20:30",
      windowDate: todayIst,
      studentId: "STU-102",
      studentName: "Priya Nair",
      roomNumber: "B-316",
      restaurantId: "REST-99STORE-01",
      items: [
        {
          itemId: "ITEM-99-01",
          name: "Dal Tadka + 3 Phulka Combo",
          quantity: 1,
          unitPriceInr: 99,
        },
      ],
      instamartItems: [],
      applyMessCreditInr: 0,
      joinedAt: `${todayIst}T20:19:00.000+05:30`,
    });
  }

  const existingCredits = repo.listMessSkipCreditsByStudent("STU-101");
  if (existingCredits.length === 0) {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const tomorrowIst = toIstDateString(tomorrow);
    messSkipService.skipMeal({
      studentId: "STU-101",
      hostelId: "SITE-HOSTEL-B",
      mealSlot: "DINNER",
      mealDate: tomorrowIst,
      mealStartsAt: `${tomorrowIst}T20:00:00.000+05:30`,
      skippedAt: `${tomorrowIst}T15:30:00.000+05:30`,
    });
  }
}

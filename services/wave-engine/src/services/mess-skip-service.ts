import { randomUUID } from "node:crypto";
import {
  MESS_SKIP_RULES,
  resolveMealStartTime,
  round2,
  toIstDateString,
  toIstIsoString,
  toIstMonthKey,
  type MessSkipEffectiveStatus,
  type MessSkipLedgerEntry,
  type MessSkipRequest,
  type RedeemMessCreditRequest,
} from "@campus-pulse/contracts";
import { AppError } from "../errors.js";
import type { WaveEngineRepository } from "../store/repository.js";

const TWO_HOURS_MS = MESS_SKIP_RULES.cutoffHoursBeforeMeal * 60 * 60 * 1000;
const FOURTEEN_DAYS_MS = MESS_SKIP_RULES.creditExpiryDays * 24 * 60 * 60 * 1000;

export class MessSkipService {
  constructor(private readonly repo: WaveEngineRepository) {}

  skipMeal(input: MessSkipRequest) {
    const site = this.repo.getSiteById(input.hostelId);
    if (!site) {
      throw new AppError(404, "HOSTEL_NOT_FOUND", `Hostel site '${input.hostelId}' was not found`);
    }
    if (site.type !== "HOSTEL") {
      throw new AppError(
        400,
        "MESS_SKIP_HOSTELS_ONLY",
        `Mess-Skip Credit Booster is only available for residential HOSTEL sites, not '${site.type}'`
      );
    }

    const skippedAtDate = input.skippedAt ? new Date(input.skippedAt) : new Date();
    const mealStartsAtDate = input.mealStartsAt
      ? new Date(input.mealStartsAt)
      : resolveMealStartTime(input.mealSlot, skippedAtDate, input.mealDate);

    const msBeforeMeal = mealStartsAtDate.getTime() - skippedAtDate.getTime();
    if (msBeforeMeal < TWO_HOURS_MS) {
      const minutesRemaining = Math.round(msBeforeMeal / 60_000);
      throw new AppError(
        422,
        "MESS_SKIP_CUTOFF_PASSED",
        `Mess-Skip requires at least ${MESS_SKIP_RULES.cutoffHoursBeforeMeal} hours notice before ${input.mealSlot} (got ${minutesRemaining} min before mealtime)`,
        {
          mealSlot: input.mealSlot,
          mealStartsAt: toIstIsoString(mealStartsAtDate),
          skippedAt: toIstIsoString(skippedAtDate),
          minutesBeforeMeal: minutesRemaining,
          requiredMinutes: MESS_SKIP_RULES.cutoffHoursBeforeMeal * 60,
        }
      );
    }

    const mealDate = input.mealDate ?? toIstDateString(mealStartsAtDate);
    const monthKey = toIstMonthKey(mealStartsAtDate);

    const duplicate = this.repo.findMessSkipDuplicate(
      input.studentId,
      input.hostelId,
      input.mealSlot,
      mealDate
    );
    if (duplicate) {
      throw new AppError(
        409,
        "MEAL_ALREADY_SKIPPED",
        `Student '${input.studentId}' already skipped ${input.mealSlot} on ${mealDate} at ${input.hostelId}`,
        { existingCreditId: duplicate.creditId }
      );
    }

    const skipsUsed = this.repo.countMessSkipsForMonth(input.studentId, monthKey);
    if (skipsUsed >= MESS_SKIP_RULES.maxSkipsPerMonth) {
      throw new AppError(
        422,
        "MONTHLY_SKIP_CAP_REACHED",
        `Monthly Mess-Skip limit of ${MESS_SKIP_RULES.maxSkipsPerMonth} reached for ${monthKey}`,
        { monthKey, skipsUsed, maxSkipsPerMonth: MESS_SKIP_RULES.maxSkipsPerMonth }
      );
    }

    const skippedAtIso = toIstIsoString(skippedAtDate);
    const expiresAtIso = toIstIsoString(new Date(skippedAtDate.getTime() + FOURTEEN_DAYS_MS));

    const entry: MessSkipLedgerEntry = {
      creditId: `MSC-${randomUUID().slice(0, 8).toUpperCase()}`,
      studentId: input.studentId,
      hostelId: input.hostelId,
      mealSlot: input.mealSlot,
      mealDate,
      mealStartsAt: toIstIsoString(mealStartsAtDate),
      monthKey,
      skippedAt: skippedAtIso,
      messSavedInr: MESS_SKIP_RULES.messSavedInr,
      contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
      messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
      brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
      studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
      expiresAt: expiresAtIso,
      redeemedAt: null,
      status: "CREDITED",
    };
    this.repo.saveMessSkipCredit(entry);

    const wallet = this.getStudentCredits(input.studentId, {
      monthKey,
      nowIso: skippedAtIso,
    });

    return {
      credit: { ...entry, effectiveStatus: "CREDITED" as MessSkipEffectiveStatus },
      economicsBreakdown: {
        messRawCostSavedInr: MESS_SKIP_RULES.messSavedInr,
        contractorNetGainInr: MESS_SKIP_RULES.contractorGainInr,
        messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
        brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
        liquidCampusCreditInr: MESS_SKIP_RULES.studentCreditInr,
        expiryDays: MESS_SKIP_RULES.creditExpiryDays,
      },
      wallet: {
        availableBalanceInr: wallet.availableBalanceInr,
        skipsUsedThisMonth: wallet.skipsUsedThisMonth,
        skipsRemainingThisMonth: wallet.skipsRemainingThisMonth,
      },
    };
  }

  getStudentCredits(
    studentId: string,
    opts: { monthKey?: string; nowIso?: string } = {}
  ) {
    const nowDate = opts.nowIso ? new Date(opts.nowIso) : new Date();
    const nowMs = nowDate.getTime();
    if (Number.isNaN(nowMs)) {
      throw new AppError(400, "INVALID_TIMESTAMP", "Invalid 'now' timestamp provided");
    }
    const targetMonth = opts.monthKey ?? toIstMonthKey(nowDate);

    const rawEntries = this.repo
      .listMessSkipCreditsByStudent(studentId)
      .filter((entry) => (opts.monthKey ? entry.monthKey === opts.monthKey : true));
    let availableBalanceInr = 0;
    let redeemedBalanceInr = 0;
    let expiredBalanceInr = 0;

    const credits = rawEntries.map((entry) => {
      const isExpired =
        entry.status === "CREDITED" && nowMs >= Date.parse(entry.expiresAt);
      const effectiveStatus: MessSkipEffectiveStatus =
        entry.status === "REDEEMED"
          ? "REDEEMED"
          : isExpired
            ? "EXPIRED"
            : "CREDITED";

      if (effectiveStatus === "CREDITED") availableBalanceInr += entry.studentCreditInr;
      else if (effectiveStatus === "REDEEMED") redeemedBalanceInr += entry.studentCreditInr;
      else expiredBalanceInr += entry.studentCreditInr;

      return { ...entry, effectiveStatus };
    });

    const skipsUsedThisMonth = this.repo.countMessSkipsForMonth(studentId, targetMonth);

    return {
      studentId,
      monthKey: targetMonth,
      availableBalanceInr: round2(availableBalanceInr),
      redeemedBalanceInr: round2(redeemedBalanceInr),
      expiredBalanceInr: round2(expiredBalanceInr),
      skipsUsedThisMonth,
      skipsRemainingThisMonth: Math.max(0, MESS_SKIP_RULES.maxSkipsPerMonth - skipsUsedThisMonth),
      maxSkipsPerMonth: MESS_SKIP_RULES.maxSkipsPerMonth,
      economicsPerSkip: {
        messSavedInr: MESS_SKIP_RULES.messSavedInr,
        contractorGainInr: MESS_SKIP_RULES.contractorGainInr,
        messFundContributionInr: MESS_SKIP_RULES.messFundContributionInr,
        brandCoFundInr: MESS_SKIP_RULES.brandCoFundInr,
        studentCreditInr: MESS_SKIP_RULES.studentCreditInr,
        creditExpiryDays: MESS_SKIP_RULES.creditExpiryDays,
      },
      credits,
    };
  }

  redeemCredit(creditId: string, input: RedeemMessCreditRequest) {
    const entry = this.repo.getMessSkipCreditById(creditId);
    if (!entry) {
      throw new AppError(404, "CREDIT_NOT_FOUND", `Mess-Skip credit '${creditId}' was not found`);
    }
    if (input.studentId && input.studentId !== entry.studentId) {
      throw new AppError(
        403,
        "CREDIT_OWNER_MISMATCH",
        `Student '${input.studentId}' does not own credit '${creditId}'`
      );
    }
    if (input.waveId) {
      const wave = this.repo.getWaveById(input.waveId);
      if (!wave) {
        throw new AppError(404, "WAVE_NOT_FOUND", `Wave '${input.waveId}' was not found`);
      }
      if (wave.wave.siteId !== entry.hostelId) {
        throw new AppError(
          403,
          "CREDIT_SITE_MISMATCH",
          `Credit '${creditId}' belongs to hostel '${entry.hostelId}', not wave site '${wave.wave.siteId}'`
        );
      }
    }
    if (input.orderId) {
      const order = this.repo.getOrderById(input.orderId);
      if (!order) {
        throw new AppError(404, "ORDER_NOT_FOUND", `Order '${input.orderId}' was not found`);
      }
      if (order.studentId !== entry.studentId) {
        throw new AppError(
          403,
          "CREDIT_ORDER_MISMATCH",
          `Order '${input.orderId}' does not belong to student '${entry.studentId}'`
        );
      }
      if (input.waveId && order.waveId !== input.waveId) {
        throw new AppError(
          400,
          "WAVE_ORDER_MISMATCH",
          `Order '${input.orderId}' does not belong to wave '${input.waveId}'`
        );
      }
    }
    if (entry.status === "REDEEMED") {
      throw new AppError(409, "CREDIT_ALREADY_REDEEMED", `Credit '${creditId}' was already redeemed`);
    }

    // Always use server time so callers cannot backdate redemption to bypass expiry.
    const redeemedAtDate = new Date();
    if (redeemedAtDate.getTime() >= Date.parse(entry.expiresAt)) {
      throw new AppError(
        410,
        "CREDIT_EXPIRED",
        `Credit '${creditId}' expired on ${entry.expiresAt} (${MESS_SKIP_RULES.creditExpiryDays}-day validity)`
      );
    }

    const updated: MessSkipLedgerEntry = {
      ...entry,
      status: "REDEEMED",
      redeemedAt: toIstIsoString(redeemedAtDate),
    };
    this.repo.saveMessSkipCredit(updated);

    return {
      credit: { ...updated, effectiveStatus: "REDEEMED" as MessSkipEffectiveStatus },
    };
  }
}

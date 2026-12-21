/** Exact integer paise arithmetic to avoid floating-point drift on INR splits and taxes. */

export function toPaise(inr: number): number {
  return Math.round((inr + Number.EPSILON) * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function roundInr(inr: number): number {
  return fromPaise(toPaise(inr));
}

export function splitPaiseEvenly(totalPaise: number, count: number): number[] {
  if (!Number.isInteger(count) || count <= 0) {
    throw new Error("count must be a positive integer");
  }
  const base = Math.floor(totalPaise / count);
  const remainder = totalPaise - base * count;
  return Array.from({ length: count }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

export function percentOfPaise(basePaise: number, rate: number): number {
  return Math.round(basePaise * rate);
}

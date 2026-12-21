export function safeNumber(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

export function formatInr(value: number | null | undefined): string {
  const num = safeNumber(value, 0);
  return `Rs ${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: Number.isInteger(num) ? 0 : 2,
  }).format(num)}`;
}

export function formatInt(value: number | null | undefined): string {
  const num = Math.round(safeNumber(value, 0));
  return new Intl.NumberFormat("en-IN").format(num);
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  const num = safeNumber(value, 0);
  return num.toFixed(digits);
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  const num = safeNumber(value, 0);
  const formatted = digits > 0 ? num.toFixed(digits) : String(Math.round(num));
  return `${formatted}%`;
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(parsed);
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

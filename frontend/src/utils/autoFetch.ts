/**
 * Parses a configured auto-fetch interval string (e.g. "5m", "10m", "30m")
 * into milliseconds, or returns null when auto-fetch is disabled/invalid.
 */
export function parseAutoFetchIntervalMs(interval: string): number | null {
  const trimmed = interval.trim().toLowerCase();
  if (!trimmed || trimmed === "disabled" || trimmed === "off") return null;
  const match = /^(\d+)([ms])$/.exec(trimmed);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unitMs = match[2] === "m" ? 60_000 : 1_000;
  return amount * unitMs;
}

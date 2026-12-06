/**
 * Parses a backend ISO timestamp (treating timezone-naive LocalDateTime strings as UTC)
 * and converts it into a Date in the runtime's timezone.
 */
export function parseServerTimestamp(raw?: string | null): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let normalized =
    trimmed.includes(' ') && !trimmed.includes('T')
      ? trimmed.replace(' ', 'T')
      : trimmed;

  // Clamp sub-millisecond digits (e.g. Postgres 6-digit microseconds) for strict JS engines.
  normalized = normalized.replace(/(\.\d{3})\d+/, '$1');

  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  if (!hasTimezone && /^\d{4}-\d{2}-\d{2}T/.test(normalized)) {
    normalized += 'Z';
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formats a server UTC timestamp using the user's device local timezone.
 */
export function formatDeviceDateTime(
  raw?: string | null,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  },
  fallback = 'Never'
): string {
  const date = parseServerTimestamp(raw);
  if (!date) return fallback;
  return date.toLocaleString('en-US', options);
}

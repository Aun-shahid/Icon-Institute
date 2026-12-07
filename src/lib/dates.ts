/**
 * European date display (DD/MM/YYYY) for job adverts.
 *
 * Display only: stored values and API formats stay ISO (YYYY-MM-DD, or a full
 * ISO timestamp for application times).
 */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A calendar date, `2026-03-05` → `05/03/2026`. Rearranged as text, never
 * parsed into a Date, so no timezone can shift the day. Anything that is not a
 * YYYY-MM-DD date is returned unchanged.
 */
export function formatEuropeanDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = ISO_DAY.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/**
 * A moment in time (e.g. when an application arrived), in the viewer's local
 * time like before: `05/03/2026, 14:07`.
 */
export function formatEuropeanDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return String(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

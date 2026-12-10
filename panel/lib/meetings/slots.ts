// Horarios para las reuniones que se agendan desde la web publica. La web
// tiene su copia de esta lista (lib/site o components/BookingRequest); si se
// cambia una, cambiar la otra.

export const MEETING_TIMES = ["09:30", "10:30", "11:30", "12:30", "16:00", "17:00", "18:00"] as const;

/** Feriados fijos (MM-DD) sin reuniones. */
export const CLOSED_DAYS = new Set(["01-01", "05-01", "05-25", "06-20", "07-09", "12-08", "12-24", "12-25", "12-31"]);

const DAY_MS = 86_400_000;
export const MAX_DAYS_AHEAD = 60;
/** Anticipacion minima para pedir un horario. */
export const MIN_LEAD_MS = 2 * 60 * 60 * 1000;

/** Clave "yyyy-MM-ddTHH:mm" en hora argentina (UTC-3 fijo). */
export function slotKey(d: Date): string {
  return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

/**
 * Valida un horario pedido ("2026-12-18" + "10:30", hora argentina) y lo
 * devuelve como Date. null si no es un dia habil, no es un horario de la
 * lista, ya paso o esta demasiado lejos.
 */
export function parseSlot(date: string, time: string, now: Date = new Date()): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!(MEETING_TIMES as readonly string[]).includes(time)) return null;
  const d = new Date(`${date}T${time}:00-03:00`);
  if (Number.isNaN(d.getTime()) || slotKey(d) !== `${date}T${time}`) return null;
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) return null;
  if (CLOSED_DAYS.has(date.slice(5))) return null;
  if (d.getTime() < now.getTime() + MIN_LEAD_MS) return null;
  if (d.getTime() > now.getTime() + MAX_DAYS_AHEAD * DAY_MS) return null;
  return d;
}

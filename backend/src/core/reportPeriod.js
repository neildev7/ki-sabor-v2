import { fail } from './errors.js';

function parseDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) fail('INVALID_INPUT', 400);
  const date = new Date(`${day}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day) fail('INVALID_INPUT', 400);
  return date;
}
function asDay(date) { return date.toISOString().slice(0, 10); }
function addDays(date, delta) { return new Date(date.getTime() + delta * 86400_000); }

// Calendar day boundaries, independent of the Node process timezone.
// 'today' is supplied by the database, which also timestamps orders.
export function reportPeriod({ period = 'today', from, to } = {}, today) {
  const current = parseDay(today);
  let start, end;
  switch (period) {
    case 'today': start = current; end = current; break;
    case 'yesterday': start = end = addDays(current, -1); break;
    case 'week': {
      const weekDay = (current.getUTCDay() + 6) % 7;
      start = addDays(current, -weekDay); end = current; break;
    }
    case 'month': start = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), 1)); end = current; break;
    case 'custom': start = parseDay(from); end = parseDay(to); break;
    default: fail('INVALID_INPUT', 400);
  }
  const span = Math.round((end - start) / 86400_000) + 1;
  if (span < 1 || span > 90) fail('INVALID_INPUT', 400);
  return {
    period, from: asDay(start), to: asDay(end),
    previousFrom: asDay(addDays(start, -span)),
    previousTo: asDay(addDays(start, -1)),
  };
}

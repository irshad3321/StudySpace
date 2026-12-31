export function isDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const utcDateKey = () => new Date().toISOString().slice(0, 10);

export function advanceDate(value, frequency, monthDay) {
  const date = new Date(value + 'T00:00:00Z');
  if (frequency === 'monthly') {
    const nextMonth = date.getUTCMonth() + 1;
    const year = date.getUTCFullYear();
    const lastDay = new Date(Date.UTC(year, nextMonth + 1, 0)).getUTCDate();
    date.setUTCMonth(nextMonth, Math.min(monthDay || date.getUTCDate(), lastDay));
  } else {
    date.setUTCDate(date.getUTCDate() + (frequency === 'weekly' ? 7 : 1));
  }
  return date.toISOString().slice(0, 10);
}

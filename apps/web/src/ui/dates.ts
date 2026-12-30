// How a date is written for the reader: as on the privacy page.

export const writtenDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** A day given as "YYYY-MM-DD", the same day in every time zone. */
export function writtenDay(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return writtenDate(new Date(year, month - 1, date));
}

/** Today by the reader's own calendar, as "YYYY-MM-DD". */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

import { textKey } from '#lib/utils/text/textKey.ts';

/**
 * The notations of an official list made comparable: dates and names.
 */

/** The words of a name, sorted, so that their order does not matter. */
export function nameWords(name: string): Array<string> {
  return textKey(name).split(' ').filter(Boolean).sort();
}

type DayMonthYear = { day: number; month: number; year: number };

/**
 * A column of dates as `YYYY-MM-DD`, undefined for a text that is no date.
 *
 * Day before month, unless a value of the column can only be read the other way. A year of two digits is the latest that makes nobody under ten.
 * @param texts - The column's cells.
 * @param thisYear - The year now.
 */
export function normalizeDates(
  texts: ReadonlyArray<string>,
  thisYear = new Date().getFullYear()
): Array<string | undefined> {
  const [dayFirst, monthFirst] = [false, true].map((first) => texts.map((text) => readDate(text, first, thisYear)));
  if (!dayFirst.some((date, index) => date === undefined && texts[index].trim())) return dayFirst;
  return monthFirst.filter(Boolean).length > dayFirst.filter(Boolean).length ? monthFirst : dayFirst;
}

function readDate(text: string, monthFirst: boolean, thisYear: number): string | undefined {
  const parts = text
    .trim()
    .replace(/[T ]\d{2}:\d{2}.*$/, '')
    .match(/\d+/g);
  if (!parts || /\p{L}/u.test(text.replace(/T\d{2}:\d{2}.*$/, ''))) return undefined;
  function order([first, second, year]: Array<number>): DayMonthYear {
    return monthFirst ? { month: first, day: second, year } : { day: first, month: second, year };
  }
  if (parts.length === 3) {
    const numbers = parts.map(Number);
    if (parts[0].length === 4) return isoDate({ year: numbers[0], month: numbers[1], day: numbers[2] });
    if (parts[2].length !== 4 && parts[2].length !== 2) return undefined;
    return isoDate(order([numbers[0], numbers[1], fullYear(parts[2], thisYear)]));
  }
  if (parts.length !== 1) return undefined;
  // A spreadsheet drops the leading zero of a date typed as one number.
  const digits = parts[0].length % 2 ? `0${parts[0]}` : parts[0];
  if (digits.length === 8) {
    const [year, month, day] = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6)].map(Number);
    return (
      (year >= 1900 && isoDate({ year, month, day })) ||
      isoDate(order([digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].map(Number)))
    );
  }
  if (digits.length !== 6) return undefined;
  return isoDate(order([Number(digits.slice(0, 2)), Number(digits.slice(2, 4)), fullYear(digits.slice(4), thisYear)]));
}

function fullYear(year: string, thisYear: number): number {
  const number = Number(year);
  if (year.length === 4) return number;
  const century = Math.floor(thisYear / 100) * 100;
  return century + number > thisYear - 10 ? century - 100 + number : century + number;
}

function isoDate({ day, month, year }: DayMonthYear): string | undefined {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1800 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return date.toISOString().slice(0, 10);
}

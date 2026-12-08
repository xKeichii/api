export const REPORT_TIME_ZONE = 'Europe/Warsaw';

interface DateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getDateTimeParts(timestamp: number, timeZone: string): DateTimeParts {
  if (!Number.isFinite(timestamp)) {
    throw new Error('Timestamp must be a finite number.');
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(timestamp));
  const values = new Map(parts.map(({ type, value }) => [type, Number(value)]));
  const getPart = (name: keyof DateTimeParts): number => {
    const value = values.get(name);
    if (value === undefined) {
      throw new Error(`Could not resolve a calendar date in time zone "${timeZone}".`);
    }
    return value;
  };

  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
    hour: getPart('hour'),
    minute: getPart('minute'),
    second: getPart('second'),
  };
}

function getUtcOffset(timestamp: number, timeZone: string): number {
  const parts = getDateTimeParts(timestamp, timeZone);
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  ) - timestamp;
}

function getUtcMidnight(date: string, timeZone: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Report date must use YYYY-MM-DD format.');
  }

  const [year, month, day] = date.split('-').map(Number);
  const localMidnight = Date.UTC(year, month - 1, day);
  if (new Date(localMidnight).toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid calendar date "${date}".`);
  }

  let utcTimestamp = localMidnight;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    utcTimestamp = localMidnight - getUtcOffset(utcTimestamp, timeZone);
  }
  return new Date(utcTimestamp);
}

export function getPreviousLocalDate(timestamp: number, timeZone = REPORT_TIME_ZONE): string {
  const { year, month, day } = getDateTimeParts(timestamp, timeZone);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

export function getUtcDateRange(date: string, timeZone = REPORT_TIME_ZONE): { start: Date; end: Date } {
  const start = getUtcMidnight(date, timeZone);
  const nextDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(nextDate.getTime()) || nextDate.toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid calendar date "${date}".`);
  }
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const end = getUtcMidnight(nextDate.toISOString().slice(0, 10), timeZone);
  return { start, end };
}

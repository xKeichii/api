import assert from 'node:assert/strict';
import test from 'node:test';
import { getPreviousLocalDate, getUtcDateRange } from './report-date.js';

test('uses the previous Warsaw calendar date for the scheduled job timestamp', () => {
  const scheduledAt = new Date('2026-03-29T00:05:00+01:00').getTime();
  assert.equal(getPreviousLocalDate(scheduledAt), '2026-03-28');
});

test('converts a Warsaw calendar day to UTC boundaries across daylight saving time', () => {
  const range = getUtcDateRange('2026-03-29');
  assert.equal(range.start.toISOString(), '2026-03-28T23:00:00.000Z');
  assert.equal(range.end.toISOString(), '2026-03-29T22:00:00.000Z');
});

test('converts a Warsaw calendar day to UTC boundaries when daylight saving time ends', () => {
  const range = getUtcDateRange('2026-10-25');
  assert.equal(range.start.toISOString(), '2026-10-24T22:00:00.000Z');
  assert.equal(range.end.toISOString(), '2026-10-25T23:00:00.000Z');
});

test('rejects invalid report dates', () => {
  assert.throws(() => getUtcDateRange('2026-02-30'), /Invalid calendar date/);
});

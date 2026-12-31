import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agendaEntries, dashboardTaskCounts, localDate, onDay, shiftDate } from './dates.js';
import { publicHolidaysOn } from './publicHolidays.js';

test('calendar combines meetings, events and task deadlines without changing their source dates', () => {
  const items = agendaEntries({
    events: [{ id: 'event', date: '2028-01-20', endDate: '2028-01-22' }],
    meetings: [{ id: 'meeting', date: '2028-01-22', startTime: '11:00' }]
  }, [
    { id: 'task', date: '2028-01-17', deadline: '2028-01-22' },
    { id: 'no-deadline', date: '2028-01-22' }
  ]);
  assert.deepEqual(items.map(({ id, kind }) => [id, kind]), [['event', 'event'], ['task', 'task'], ['meeting', 'meeting']]);
  assert.equal(items[1].date, '2028-01-22');
  assert.equal(items.filter((item) => onDay(item, '2028-01-22')).length, 3);
  assert.equal(localDate(new Date(2028, 1, 29, 23, 59)), '2028-02-29');
  assert.equal(shiftDate('2028-02-29', 1), '2028-03-01');
});

test('dashboard excludes future tasks and counts a deadline due today once', () => {
  const { pending, overdue, finished } = dashboardTaskCounts([
    { id: 'future', date: '2028-03-04' },
    { id: 'overdue', date: '2028-02-28' },
    { id: 'both', date: '2028-03-01', deadline: '2028-03-01' },
    { id: 'deadline', date: '2028-03-04', deadline: '2028-03-01' },
    { id: 'caught-up', date: '2028-02-28', learnedDate: '2028-03-01', completed: true }
  ], '2028-03-01');
  assert.deepEqual(pending.map((task) => task.id), ['both', 'deadline']);
  assert.deepEqual(overdue.map((task) => task.id), ['overdue']);
  assert.deepEqual(finished.map((task) => task.id), ['caught-up']);
});

test('public holidays use the published dates for each year', () => {
  assert.deepEqual(publicHolidaysOn('2026-11-08'), ['Diwali']);
  assert.deepEqual(publicHolidaysOn('2027-10-29'), ['Diwali']);
  assert.deepEqual(publicHolidaysOn('2027-11-08'), []);
});

test('public holidays include shared dates and repeat national holidays across years', () => {
  assert.deepEqual(publicHolidaysOn('2027-08-15'), ['Independence Day', 'Eid-e-Milad']);
  assert.deepEqual(publicHolidaysOn('2028-01-26'), ['Republic Day']);
  assert.deepEqual(publicHolidaysOn('2028-03-23'), []);
});

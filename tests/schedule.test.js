// Run with: node --test tests/
process.env.TZ = 'America/New_York'; // a zone with daylight saving, so date maths is exercised

const test = require('node:test');
const assert = require('node:assert/strict');
const Schedule = require('../js/schedule.js');

const range = (n) => Array.from({ length: n }, (_, i) => i);
const makeWords = (n) => range(n).map((i) => `w${i}`);

// ---------- splitIntoGroups ----------

test('splitIntoGroups keeps list order and makes equal consecutive groups', () => {
  const groups = Schedule.splitIntoGroups(makeWords(225), 5);
  assert.equal(groups.length, 5);
  assert.deepEqual(groups.map((g) => g.length), [45, 45, 45, 45, 45]);
  assert.deepEqual(groups.flat(), makeWords(225));
});

test('splitIntoGroups spreads a remainder so sizes differ by at most one', () => {
  const groups = Schedule.splitIntoGroups(makeWords(23), 5);
  const sizes = groups.map((g) => g.length);
  assert.equal(Math.max(...sizes) - Math.min(...sizes), 1);
  assert.deepEqual(groups.flat(), makeWords(23));
});

// ---------- createSchedule ----------

const make = (overrides = {}) =>
  Schedule.createSchedule({ words: makeWords(225), groupCount: 5, perGroup: 4, seed: 'test-seed', ...overrides });
const groupOf = (word) => Math.floor(Number(word.slice(1)) / 45);

test('a day has perGroup words from every group, listed in group order', () => {
  const day = make().wordsForDay(0);
  assert.equal(day.length, 20);
  assert.deepEqual(day.map(groupOf), [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4]);
});

test('perGroup sets the daily count: 3 gives 15 words, 5 gives 25', () => {
  assert.equal(make({ perGroup: 3 }).wordsForDay(7).length, 15);
  assert.equal(make({ perGroup: 5 }).wordsForDay(7).length, 25);
});

test('the same seed always gives the same day, whatever order days are asked for', () => {
  const a = make();
  const b = make();
  const jumpedStraightTo30 = a.wordsForDay(30);
  range(31).forEach((d) => b.wordsForDay(d));
  assert.deepEqual(b.wordsForDay(30), jumpedStraightTo30);
  assert.deepEqual(a.wordsForDay(0), b.wordsForDay(0));
});

test('a different seed gives a different order', () => {
  assert.notDeepEqual(make({ seed: 'other-seed' }).wordsForDay(0), make().wordsForDay(0));
});

test('the order is shuffled, not just the list order', () => {
  assert.notDeepEqual(make().wordsForDay(0).slice(0, 4), ['w0', 'w1', 'w2', 'w3']);
});

test('no word repeats until its group is used up (first 11 days are all different words)', () => {
  const s = make();
  const seen = range(11).flatMap((d) => s.wordsForDay(d)); // 11 days x 4 = 44 of each group's 45
  assert.equal(new Set(seen).size, 220);
});

test('every word in the list has come up by day 12', () => {
  const s = make();
  const seen = new Set(range(12).flatMap((d) => s.wordsForDay(d)));
  assert.equal(seen.size, 225);
});

test('each pass through a group uses every word once, in a new order each pass', () => {
  const s = make();
  const stream = range(34).flatMap((d) => s.wordsForDay(d).slice(0, 4)); // group 0 only: 136 words = 3 passes
  const passes = [stream.slice(0, 45), stream.slice(45, 90), stream.slice(90, 135)];
  const group0 = makeWords(45);
  for (const pass of passes) assert.deepEqual([...pass].sort(), [...group0].sort());
  assert.notDeepEqual(passes[0], passes[1]);
  assert.notDeepEqual(passes[1], passes[2]);
});

for (const perGroup of [3, 4, 5]) {
  test(`with ${perGroup} per group, no word shows up twice on one day or on back-to-back days`, () => {
    const s = make({ perGroup });
    for (let d = 0; d < 400; d++) {
      const pair = [...s.wordsForDay(d), ...s.wordsForDay(d + 1)];
      assert.equal(new Set(pair).size, pair.length, `repeat around day ${d}`);
    }
  });
}

test('works when the list does not divide evenly into groups', () => {
  const s = Schedule.createSchedule({ words: makeWords(224), groupCount: 5, perGroup: 4, seed: 'x' });
  const seen = new Set(range(12).flatMap((d) => s.wordsForDay(d)));
  assert.equal(s.wordsForDay(3).length, 20);
  assert.equal(seen.size, 224);
});

// ---------- day numbers and dates ----------
// dayIndex 0 is Day 1 (the start date). Dates are the device's local calendar dates.

test('the start date is day index 0 from just after midnight to just before the next', () => {
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2026, 10, 30, 0, 0, 1)), 0);
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2026, 10, 30, 23, 59, 59)), 0);
});

test('the day index goes up by one at each local midnight', () => {
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2026, 11, 1, 0, 0, 1)), 1);
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2026, 11, 19, 12, 0)), 19);
});

test('day counting is not thrown off by a daylight saving change', () => {
  // US clocks go forward on 14 March 2027; 105 calendar days after 30 Nov 2026 is 15 March.
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2027, 2, 15, 0, 30)), 105);
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2027, 2, 15, 23, 30)), 105);
});

test('dates before the start give a negative index', () => {
  assert.equal(Schedule.dayIndexForDate('2026-11-30', new Date(2026, 10, 29, 18, 0)), -1);
});

test('dateForDayIndex gives the local calendar date of a day', () => {
  const day20 = Schedule.dateForDayIndex('2026-11-30', 19);
  assert.deepEqual([day20.getFullYear(), day20.getMonth(), day20.getDate()], [2026, 11, 19]);
  const afterClockChange = Schedule.dateForDayIndex('2026-11-30', 105);
  assert.deepEqual([afterClockChange.getMonth(), afterClockChange.getDate()], [2, 15]);
});

test('dateForDayIndex and dayIndexForDate agree with each other', () => {
  for (const d of [0, 1, 19, 104, 105, 106, 400]) {
    assert.equal(Schedule.dayIndexForDate('2026-11-30', Schedule.dateForDayIndex('2026-11-30', d)), d);
  }
});

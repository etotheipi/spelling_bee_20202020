// Decides which words belong to which day. Pure logic, no page access, so it
// runs the same in the browser and in the tests (node --test).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Schedule = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Cut the list, in order, into groupCount consecutive groups of near-equal size.
  function splitIntoGroups(items, groupCount) {
    const groups = [];
    for (let g = 0; g < groupCount; g++) {
      const start = Math.floor((g * items.length) / groupCount);
      const end = Math.floor(((g + 1) * items.length) / groupCount);
      groups.push(items.slice(start, end));
    }
    return groups;
  }

  // Turn a string into a 32-bit number. Same string, same number, in every browser.
  function hashString(text) {
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  // Small seeded random number generator (mulberry32): returns numbers in [0, 1).
  function seededRandom(seed) {
    let a = seed;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(items, random) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Each group is dealt out like a deck of cards: shuffle it, hand out perGroup
  // words a day until the deck runs out, then reshuffle into a new order (a new
  // "pass") and carry on. So nothing repeats until the whole group has been seen.
  function createSchedule({ words, groupCount, perGroup, seed }) {
    const groups = splitIntoGroups(words, groupCount);
    const passes = groups.map(() => []); // passes[g][p] = order of group g on its p-th pass

    function passOrder(g, p) {
      const known = passes[g];
      while (known.length <= p) {
        const random = seededRandom(hashString(`${seed}|group ${g}|pass ${known.length}`));
        const order = shuffled(groups[g], random);
        if (known.length > 0) keepApart(order, known[known.length - 1]);
        known.push(order);
      }
      return known[p];
    }

    // Where one pass ends and the next begins, a word could land on the same day
    // or on back-to-back days. Stop that by keeping the words that ended the last
    // pass out of the start of this one (two days' worth on each side).
    function keepApart(order, previousOrder) {
      const guard = Math.min(2 * perGroup, Math.floor(order.length / 2));
      const justUsed = new Set(previousOrder.slice(previousOrder.length - guard));
      let swapFrom = guard;
      for (let i = 0; i < guard; i++) {
        if (!justUsed.has(order[i])) continue;
        while (justUsed.has(order[swapFrom])) swapFrom++;
        [order[i], order[swapFrom]] = [order[swapFrom], order[i]];
        swapFrom++;
      }
    }

    function wordsForDay(dayIndex) {
      const day = [];
      groups.forEach((group, g) => {
        for (let k = 0; k < perGroup; k++) {
          const position = dayIndex * perGroup + k;
          const pass = Math.floor(position / group.length);
          day.push(passOrder(g, pass)[position % group.length]);
        }
      });
      return day;
    }

    return { wordsForDay };
  }

  const MS_PER_DAY = 86400000;

  function parseISODate(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, month, day };
  }

  // How many calendar days `date` (in the device's own time zone) is after the
  // start date. The start date itself is 0. Counting in UTC keeps every day
  // exactly 24 hours long, so daylight saving changes cannot shift the count.
  function dayIndexForDate(startISO, date) {
    const start = parseISODate(startISO);
    const startDay = Date.UTC(start.year, start.month - 1, start.day);
    const thisDay = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.round((thisDay - startDay) / MS_PER_DAY);
  }

  // The local calendar date (at noon) of a given day index.
  function dateForDayIndex(startISO, dayIndex) {
    const start = parseISODate(startISO);
    return new Date(start.year, start.month - 1, start.day + dayIndex, 12);
  }

  return { splitIntoGroups, createSchedule, dayIndexForDate, dateForDayIndex };
});

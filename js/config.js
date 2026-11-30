// Settings for the daily word list. Edit, commit and push: the site updates itself.
//
// Changing groupCount, wordsPerGroup or seed reshuffles every day's list, so
// change them between rounds rather than in the middle of one.
const CONFIG = {
  // The calendar date of Day 1, as YYYY-MM-DD.
  startDate: '2026-11-30',

  // How many days make one round ("... 20 days"). Only used for the "Day 3 of 20" label.
  programDays: 20,

  // The word list is cut, in order, into this many groups...
  groupCount: 5,

  // ...and each day takes this many words from every group.
  // 5 groups x 4 = 20 words a day. Use 3 for 15 a day, or 5 for 25 a day.
  wordsPerGroup: 4,

  // A permanent random string. It fixes the shuffle, so every device shows the same words on the same day.
  seed: 'q7Lr2-vK9xw-20x20x20x20',
};

if (typeof module === 'object' && module.exports) module.exports = CONFIG;

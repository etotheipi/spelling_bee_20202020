// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORDS = require('../js/words.js');
const CONFIG = require('../js/config.js');
const Schedule = require('../js/schedule.js');

// The original study list. It is kept out of the public repo (see .gitignore),
// so the checks against it are skipped when the file is not there.
const yamlPath = path.join(__dirname, '..', 'spelling_bee_words.yaml');
const hasYaml = fs.existsSync(yamlPath);

// The YAML is simple enough to read line by line: "- word" or "- word: word",
// with an optional "alternative_spelling: ..." line underneath.
function readStudyList() {
  const entries = [];
  for (const line of fs.readFileSync(yamlPath, 'utf8').split('\n')) {
    let m;
    if ((m = line.match(/^\s+- (?:word: )?(.+?)\s*$/))) entries.push({ word: m[1] });
    else if ((m = line.match(/^\s+alternative_spelling: (.+?)\s*$/))) entries[entries.length - 1].alt = m[1];
  }
  return entries;
}

test('the words are the last half of the study list, in list order', { skip: !hasYaml }, () => {
  const all = readStudyList();
  assert.equal(all.length, 450);
  const lastHalf = all.slice(Math.floor(all.length / 2));
  assert.deepEqual(WORDS.map((w) => w.word), lastHalf.map((w) => w.word));
});

test('alternative spellings from the study list are carried over', { skip: !hasYaml }, () => {
  const lastHalf = readStudyList().slice(225);
  const expected = lastHalf.filter((w) => w.alt).map((w) => [w.word, w.alt]);
  const actual = WORDS.filter((w) => w.alt).map((w) => [w.word, w.alt.spelling]);
  assert.equal(expected.length, 6);
  assert.deepEqual(actual, expected);
});

test('there are 225 different words', () => {
  assert.equal(WORDS.length, 225);
  assert.equal(new Set(WORDS.map((w) => w.word)).size, 225);
});

test('every word has a definition and a sample sentence', () => {
  for (const w of WORDS) {
    assert.ok(typeof w.def === 'string' && w.def.length >= 15, `definition missing or too short: ${w.word}`);
    assert.ok(typeof w.sentence === 'string' && w.sentence.length >= 15, `sentence missing or too short: ${w.word}`);
    assert.match(w.def, /[.!?]$/, `definition should end with punctuation: ${w.word}`);
    assert.match(w.sentence, /[.!?”]$/, `sentence should end with punctuation: ${w.word}`);
  }
});

test('every sample sentence uses the word exactly as it is spelled on the list', () => {
  for (const w of WORDS) {
    assert.ok(w.sentence.toLowerCase().includes(w.word.toLowerCase()), `sentence does not contain "${w.word}"`);
  }
});

test('no definition explains a word by using the word itself', () => {
  for (const w of WORDS) {
    assert.ok(!w.def.toLowerCase().includes(w.word.toLowerCase()), `definition of "${w.word}" uses the word`);
  }
});

test('the settings leave room for the no-repeat promise', () => {
  const groups = Schedule.splitIntoGroups(WORDS, CONFIG.groupCount);
  const smallest = Math.min(...groups.map((g) => g.length));
  assert.ok(Number.isInteger(CONFIG.groupCount) && CONFIG.groupCount > 0);
  assert.ok(Number.isInteger(CONFIG.wordsPerGroup) && CONFIG.wordsPerGroup > 0);
  // Keeping a word off back-to-back days needs each group to hold at least four days' worth.
  assert.ok(CONFIG.wordsPerGroup * 4 <= smallest, `wordsPerGroup is too big for groups of ${smallest}`);
  assert.match(CONFIG.startDate, /^\d{4}-\d{2}-\d{2}$/);
});

test('with the real words and settings, a day has no repeats and neither do back-to-back days', () => {
  const schedule = Schedule.createSchedule({
    words: WORDS,
    groupCount: CONFIG.groupCount,
    perGroup: CONFIG.wordsPerGroup,
    seed: CONFIG.seed,
  });
  const perDay = CONFIG.groupCount * CONFIG.wordsPerGroup;
  for (let d = 0; d < 60; d++) {
    const today = schedule.wordsForDay(d);
    const pair = [...today, ...schedule.wordsForDay(d + 1)].map((w) => w.word);
    assert.equal(today.length, perDay);
    assert.equal(new Set(pair).size, pair.length, `repeat around day ${d + 1}`);
  }
});

// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORDS = require('../js/words.js');
const WordAudio = require('../js/audio.js');

const root = path.join(__dirname, '..');

test('a plain word maps to audio/<word>.mp3', () => {
  assert.equal(WordAudio.fileFor('cemetery'), 'audio/cemetery.mp3');
});

test('capitals, accents, spaces and hyphens become a plain lower-case file name', () => {
  assert.equal(WordAudio.fileFor('Oregon'), 'audio/oregon.mp3');
  assert.equal(WordAudio.fileFor('piñata'), 'audio/pinata.mp3');
  assert.equal(WordAudio.fileFor('éclair'), 'audio/eclair.mp3');
  assert.equal(WordAudio.fileFor('a cappella'), 'audio/a-cappella.mp3');
  assert.equal(WordAudio.fileFor('Addis Ababa'), 'audio/addis-ababa.mp3');
  assert.equal(WordAudio.fileFor('self-sufficient'), 'audio/self-sufficient.mp3');
  assert.equal(WordAudio.fileFor('cul-de-sac'), 'audio/cul-de-sac.mp3');
});

test('no two words share an audio file', () => {
  const files = WORDS.map((w) => WordAudio.fileFor(w.word));
  assert.equal(new Set(files).size, WORDS.length);
});

test('every word has a recording that is a real MP3', () => {
  for (const w of WORDS) {
    const file = path.join(root, WordAudio.fileFor(w.word));
    assert.ok(fs.existsSync(file), `no recording for "${w.word}" (run tools/make_audio.py)`);
    const bytes = fs.readFileSync(file);
    assert.ok(bytes.length > 2000, `recording for "${w.word}" is suspiciously small (${bytes.length} bytes)`);
    const isMp3 = bytes.subarray(0, 3).toString('latin1') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
    assert.ok(isMp3, `recording for "${w.word}" is not an MP3`);
  }
});

test('there are no leftover recordings for words that are not on the list', () => {
  const expected = new Set(WORDS.map((w) => path.basename(WordAudio.fileFor(w.word))));
  const audioDir = path.join(root, 'audio');
  const actual = fs.existsSync(audioDir) ? fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3')) : [];
  assert.deepEqual(actual.filter((f) => !expected.has(f)), []);
});

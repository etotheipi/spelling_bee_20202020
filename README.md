# 20 words, 20 times, 20 minutes, 20 days

A one-page site that shows 20 spelling words a day for handwriting practice.
Each word has a definition, a sample sentence and a button that plays a
recording of it.

It is a plain static site (no build step), served by GitHub Pages from the
`main` branch.

## How the daily words are chosen

- The word list (`js/words.js`, 225 words) is the last half of the 2026–2027
  School Spelling Bee Study List, kept in list order.
- The list is cut, in order, into 5 groups of 45, so each group covers one
  stretch of the list.
- Each group is shuffled with a fixed seed. Every day takes the next 4 words
  from each group: 5 × 4 = 20 words, spread across the whole list.
- A group is reshuffled into a new order only when all 45 of its words have
  been used, which takes a little over 11 days. So every word is seen once
  before any word repeats, and a word never appears twice on the same day or
  on back-to-back days.
- The shuffle depends only on the seed and the day number, so every device
  shows the same words on the same day.

The page opens on today's day, counted from the start date. The buttons step
to other days, for catching up on a missed day or working ahead.

## Settings

Everything adjustable is in [`js/config.js`](js/config.js):

| Setting | What it does |
| --- | --- |
| `startDate` | The calendar date of Day 1 |
| `programDays` | Length of a round, used for the "Day 3 of 20" label |
| `groupCount` | How many groups the list is cut into |
| `wordsPerGroup` | Words taken from each group per day: 3 gives 15 a day, 5 gives 25 |
| `seed` | The permanent random string behind the shuffle |

Changing `groupCount`, `wordsPerGroup` or `seed` reshuffles every day's list,
so change them between rounds rather than in the middle of one.

## Editing words

Each entry in `js/words.js` has the word, a definition and a sentence, plus an
optional `alt` for an accepted alternative spelling.

## Recordings

Every word has a recording in `audio/`, named after the word
(`audio/addis-ababa.mp3`). They were made with the
[Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) voice model by
`tools/make_audio.py`. After adding or changing a word, run:

```
uv run tools/make_audio.py                     # records any word that has no file yet
uv run tools/make_audio.py --only Krio duende  # records these words again
uv run tools/make_audio.py --dry-run           # only prints how each word will be said
```

It needs [uv](https://docs.astral.sh/uv/), `node` and `ffmpeg`. The first run
downloads the model (about 330 MB) from Hugging Face; pass
`--model-dir /path/to/Kokoro-82M` to use a copy already on disk. `--voice` and
`--speed` change the voice and pace.

The model works out the pronunciation from the spelling, which is right for
most words. When it is wrong, give the word a `say` in `js/words.js` and
record it again. `say` is either a respelling to read out as written
(`say: "shar pay"`) or exact Kokoro phonemes between slashes
(`say: "/ʃˌɑɹpˈA/"`); the dry run shows the phonemes of every word, which is
the easiest way to learn the notation.

## Tests

```
node --test
```

The tests cover the scheduling rules above and check that every word has a
definition, a sentence that uses it, and a recording. Two of them compare `js/words.js`
with the original study list, `spelling_bee_words.yaml`. That file is listed
in `.gitignore` so the full list stays out of the public repo, and those two
tests are skipped when it is absent.

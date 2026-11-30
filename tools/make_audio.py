# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = [
#   "kokoro>=0.9.4",
#   "soundfile",
#   "numpy",
#   "torch",
#   "en-core-web-sm @ https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl",
# ]
#
# [tool.uv.sources]
# torch = { index = "pytorch-cpu" }
#
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
# ///
"""Record every word in js/words.js as audio/<word>.mp3, using the Kokoro voice model.

    uv run tools/make_audio.py                      # record the words that have no file yet
    uv run tools/make_audio.py --force              # record everything again
    uv run tools/make_audio.py --only Krio duende   # just these words
    uv run tools/make_audio.py --dry-run            # only print how each word will be pronounced

Needs `node` (to read the word list) and `ffmpeg` (to write MP3s) on the PATH.
The model is fetched from Hugging Face the first time, or pass --model-dir to
use a copy of hexgrad/Kokoro-82M that is already on disk.

A word is pronounced from its spelling unless js/words.js gives it a `say`:
    say: "shar pay"     a respelling, read out as written
    say: "/kɹˈiO/"      exact Kokoro phonemes, between slashes
"""

import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SAMPLE_RATE = 24000  # what Kokoro produces

LIST_WORDS_JS = """
const words = require('./js/words.js');
const audio = require('./js/audio.js');
console.log(JSON.stringify(words.map((w) => ({ word: w.word, say: w.say || null, file: audio.fileFor(w.word) }))));
"""


def load_words():
    out = subprocess.run(["node", "-e", LIST_WORDS_JS], cwd=ROOT, check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def load_pipeline(model_dir, voice):
    from kokoro import KModel, KPipeline

    repo = "hexgrad/Kokoro-82M"
    if model_dir:
        model_dir = Path(model_dir)
        model = KModel(repo_id=repo, config=str(model_dir / "config.json"), model=str(model_dir / "kokoro-v1_0.pth"))
        voice = str(model_dir / "voices" / f"{voice}.pt")
    else:
        model = KModel(repo_id=repo)
    pipeline = KPipeline(lang_code="a", repo_id=repo, model=model.eval())  # "a" = American English
    return pipeline, voice


# The model starts a word harshly, and can swallow its first sound, when the
# word is all it is given. So each word is spoken at the end of this short
# sentence and then cut out at the pause that follows the colon.
CARRIER = "The word is: {}."


def synthesize(pipeline, voice, speed, entry):
    """Return (phonemes of the word, samples of the word alone)."""
    import numpy as np

    say = entry["say"]
    if say and say.startswith("/") and say.endswith("/"):
        phonemes = say.strip("/")
        unknown = sorted(set(phonemes) - set(pipeline.model.vocab))
        if unknown:
            sys.exit(f"{entry['word']}: the voice model has no symbol for {' '.join(unknown)} in {say}")
        spoken = f"[{entry['word']}](/{phonemes}/)"  # the model's markup for "say this with these phonemes"
    else:
        spoken = say or entry["word"]

    results = list(pipeline(CARRIER.format(spoken), voice=voice, speed=speed))
    phonemes = " ".join(r.phonemes for r in results).split(": ", 1)[-1]
    samples = np.concatenate([r.audio.numpy() for r in results])
    tokens = [t for r in results for t in (r.tokens or [])]
    colon_at = next((t.start_ts for t in tokens if t.text == ":" and t.start_ts is not None), 0.5)
    return phonemes, cut_out_word(samples, colon_at, entry["word"])


def cut_out_word(samples, colon_at, word):
    """Drop the carrier sentence, keeping the word with a short, soft lead-in and tail."""
    import numpy as np

    loud = np.flatnonzero(np.abs(samples) > 0.01 * np.abs(samples).max())
    # Pauses: stretches of at least 80 ms with nothing loud in them. The one we
    # want is the first that ends after the colon was reached.
    pauses = [(a, b) for a, b in zip(loud[:-1], loud[1:]) if b - a > 0.08 * SAMPLE_RATE and b > colon_at * SAMPLE_RATE]
    if not pauses:
        sys.exit(f"{word}: could not find the pause before the word, so it was not recorded")
    quiet_from, word_from = pauses[0]

    # Start up to 100 ms before the first loud sample, to keep a soft opening
    # sound such as "f" or "s", but never so early that the carrier is included.
    start = max(word_from - int(0.10 * SAMPLE_RATE), quiet_from + int(0.03 * SAMPLE_RATE))
    end = min(loud[-1] + int(0.15 * SAMPLE_RATE), len(samples))
    clip = samples[start:end].copy()
    fade_in, fade_out = int(0.01 * SAMPLE_RATE), int(0.03 * SAMPLE_RATE)
    clip[:fade_in] *= np.linspace(0.0, 1.0, fade_in)
    clip[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)
    if not 0.3 < len(clip) / SAMPLE_RATE < 4:
        sys.exit(f"{word}: the recording came out {len(clip) / SAMPLE_RATE:.2f}s long, which cannot be right")
    return clip


def write_mp3(samples, path):
    import soundfile as sf

    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, samples, SAMPLE_RATE, subtype="PCM_16")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav.name,
             "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "64k", "-map_metadata", "-1", str(path)],
            check=True,
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model-dir", help="folder holding config.json, kokoro-v1_0.pth and voices/")
    parser.add_argument("--voice", default="af_heart", help="Kokoro voice name (default: af_heart)")
    parser.add_argument("--speed", type=float, default=0.9, help="1.0 is normal talking speed (default: 0.9)")
    parser.add_argument("--only", nargs="+", metavar="WORD", help="record just these words")
    parser.add_argument("--force", action="store_true", help="record again even if the file exists")
    parser.add_argument("--dry-run", action="store_true", help="print the pronunciations, write nothing")
    args = parser.parse_args()

    entries = load_words()
    if args.only:
        wanted = set(args.only)
        unknown = wanted - {e["word"] for e in entries}
        if unknown:
            sys.exit(f"Not in js/words.js: {', '.join(sorted(unknown))}")
        entries = [e for e in entries if e["word"] in wanted]
    elif not (args.force or args.dry_run):
        entries = [e for e in entries if not (ROOT / e["file"]).exists()]

    if not entries:
        print("Every word already has a recording. Use --force to record them again.")
        return

    pipeline, voice = load_pipeline(args.model_dir, args.voice)
    for entry in entries:
        phonemes, clip = synthesize(pipeline, voice, args.speed, entry)
        if args.dry_run:
            print(f"{entry['word']}\t{phonemes}")
            continue
        write_mp3(clip, ROOT / entry["file"])
        print(f"{entry['word']}\t{phonemes}\t{len(clip) / SAMPLE_RATE:.2f}s\t{entry['file']}")


if __name__ == "__main__":
    main()

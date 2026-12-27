# Word-by-word edition: pairs and recordings

This folder holds everything needed to make the word-by-word (逐字) recordings again (#935). Each chapter reads a verse
of the Chinese Union Version (CUV), then all its words one at a time with their English, then the verse in English from the
Berean Standard Bible (BSB). The design is in
[docs/feature_designs/word_by_word_english.md](../../docs/feature_designs/word_by_word_english.md).

The recordings are 677 hours and 14.6 GB, so they aren't in this repository.

## What's here

| File | What it is |
|---|---|
| `pairs/<book>.json` | Every verse as `[Chinese word, English]` pairs, in the app's Traditional text. A word joined with a supporting character, such as 神的 "God's", has the two apart as a third item. `readings` settles characters with two readings, such as 長 |
| `sounds/en-names.json`, `en-words.json` | How to say Bible names and other words the English voice gets wrong. `en-words.json` wins |
| `sounds/en-clearest.json` | The clearest sound for an English word or phrase that was heard as something else, picked with speech recognition |
| `sounds/en-pair-words.json` | English words with two sounds, such as "record", settled by their Chinese word. 所念的 takes the entry of 所念 or 念 if it has none of its own |
| `sounds/en-verse-words.json` | Words of the English verses whose sound depends on the verse, such as "live" and "lead" |
| `sounds/zh-readings.json` | Mandarin readings that correct the app's pinyin |
| `sounds/zh-verse-ways.json` | Mandarin verses with a syllable that was harder to make out than in a human reading, and the way they are said instead: that character slower or with other phonemes, its clause by itself, or the voice's delivery for another length of text |
| `sounds/zh-tones.json` | What each Mandarin tone sounds like in this voice. `tones.py` learned it from the voice itself and uses it to check every word |
| `readings.py`, `voices.py` | How each character is read, and the two voices |
| `words.py`, `tones.py`, `syllables.py`, `listener.py` | Say every Chinese word for the whole Bible, check its tones, sounds and length, have speech recognition write it down, and keep the best clip |
| `make_book.py`, `make_bible.py` | Make a chapter, and the whole Bible |
| `check_audio.py`, `make_zips.py` | Check the recordings, and pack them for sharing |
| `make_app_pinyin.py` | Gives the app's pinyin the same Mandarin readings (`services/BiblePinyinFixes.json`) |
| [`TO_CHECK.md`](TO_CHECK.md) | What the checks couldn't settle, with its verse: undecided readings, splits and English words |
| [`to-check-words.tsv`](to-check-words.tsv), [`to-check-verses.tsv`](to-check-verses.tsv) | The single words, and the syllables of the verses, that a program wasn't sure of |
| [`RULES.md`](RULES.md), `key-terms.json`, `bsb-peoples.txt` | The rules the pairs follow |

The verses themselves come from the app's own files in `assets/bible`.

## Make the recordings again

You need Python 3.12, Node.js 22 (22.13 or later), and an NVIDIA graphics card. It also runs without a graphics card, but much
more slowly.

```sh
npm ci                                    # the pinyin library
python3.12 -m venv ~/venvs/word-by-word
source ~/venvs/word-by-word/bin/activate
cd scripts/word-by-word
pip install -r requirements.txt
pip uninstall -y spacy-curated-transformers curated-transformers curated-tokenizers  # misaki adds them; they break this PyTorch
python -m spacy download en_core_web_sm-3.8.0 --direct

python make_book.py jhn 3                 # one chapter, a minute or two
python make_bible.py                      # every Chinese word, then the whole Bible: most of a day (see WORKERS below)
python check_audio.py                     # should say "No problems."
python make_zips.py                       # the zip files for sharing
```

- **The voices** download the first time, about 650 MB, from fixed versions on Hugging Face (`voices.py`). If those ever
  disappear, any other copy of the same two Kokoro models will do.
- **The files** go to `build/word-by-word`, or to `OUT_DIR` if you set it.
- **You can stop and start again.** Chapters already made are skipped.
- **With an 8 GB card,** `WORKERS=2` makes two books at once and is about 1.5 times as fast: the whole Bible took 6.5 hours
  on an RTX 4060 Ti. Three fill the card and crawl.
- **Every Chinese word is checked.** The Bible has about 23,900 different ones. `words.py` says each 3 to 24 times, checks the tone
  and the sound of every syllable and that it isn't too short to catch, and has speech recognition (`listener.py`) write it
  down. The best clip is kept in `words/`, and every chapter uses it. Words that still aren't right are listed at the end of its output and in [TO_CHECK.md](TO_CHECK.md).
- **One of the checks may not be used commercially.** `syllables.py` listens with Meta's MMS model (CC BY-NC 4.0). It only
  chooses between clips, and nothing of it is in the recordings.
- **To get the same clips again,** unpack `cuv-word-by-word-words.zip`, which is shared with the recordings, into `OUT_DIR`
  first. It holds the chosen clip of every Chinese word. About 2,300 of them came from more tries than `words.py` makes, so
  without the zip a few words come out less clear.
- **Remade audio sounds the same,** but the files aren't guaranteed to be identical byte for byte.

## Correct a mistake

1. Fix it where it lives:
   - a wrong English word, or a word split in the wrong place: `pairs/`, following [RULES.md](RULES.md);
   - a wrong English sound: `sounds/en-words.json`, in
     [Kokoro's phonemes](https://github.com/hexgrad/misaki/blob/main/EN_PHONES.md);
   - a wrong Mandarin reading: `sounds/zh-readings.json` when the word or its meaning settles it (`readings.py` explains
     the parts), or the verse's `readings` in `pairs/` when only that verse is wrong;
   - a typo in the Chinese: `scripts/cuv-1919-corrections.json`, then rebuild the text with
     `scripts/build-cuv-1919.mjs`, and change the pairs to match.
2. Run `npx jest test/word-by-word-pairs.test.ts`. It fails if the pairs and the app's text differ. For a Mandarin
   reading or the Chinese text, also run `python3 make_app_pinyin.py` (about a minute), so the app's pinyin says the same.
   Then run `node scripts/build-word-by-word-edition.mjs` from the repository's root, which puts the corrected words in the
   app. After recording a chapter again, give it the folder with the new timings too.
3. Run `make_bible.py` again, with the old recordings still in place. It remakes only the chapters the fix touches.
   Changing `make_book.py` or `voices.py` remakes every chapter. If the change is to how a Chinese word is said, move the
   `words` folder away first, so those are said again too.
4. Run `check_audio.py`, listen to the change, and replace the changed files wherever the recordings are hosted.

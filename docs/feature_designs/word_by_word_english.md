# Word-by-Word English (逐字英文): Design

Last reviewed: 2026-12-20

Status: **Proposed; not built.** Tracks #935. The next step is a pilot on John 3, with no app code;
see [Plan](#plan).

## Purpose

Some Chinese-speaking members want to learn English, and many of them read the Bible every day. These
editions turn that habit into vocabulary practice. Under each word of the Chinese Union Version (CUV) the
reader sees its English, and they can listen to each verse as Chinese–English word pairs.

- **Vocabulary only, not grammar.** The aim is words that help members get by in daily life. There are no
  grammar notes, no tenses and no plural endings: verbs and nouns appear in dictionary form ("love", not
  "loved").
- **Not a Bible translation.** The Bible text is the CUV, a human translation. The English under each word
  is machine-made study help. The editions sit in their own section of the Bible picker, and every chapter
  says so (see [What readers see](#what-readers-see)). This answers the issue's question about whether
  this is acceptable.
- **An honest limit.** Bible English gives a solid core of everyday words (go, eat, bread, water, house,
  work, money, buy) and church words. It doesn't teach daily-life words such as rent or bus. The labels
  promise "learning English", not a full course.

## What readers see

### Bible picker

There's a new section below the main list of translations:

| | Traditional UI | Simplified UI | English UI | Spanish UI |
|---|---|---|---|---|
| Section heading | 機器翻譯（僅供學習英文） | 机器翻译（仅供学习英文） | Machine translated (for learning English only) | Traducción automática (solo para aprender inglés) |
| Traditional edition | CUV (繁體・逐字英文) | CUV (繁体・逐字英文) | CUV (English word by word) | CUV (inglés palabra por palabra) |
| Simplified edition | CUVS (簡體・逐字英文) | CUVS (简体・逐字英文) | CUVS (English word by word) | CUVS (inglés palabra por palabra) |

- **The heading** says how the text is made and what it's for. The word "only" keeps it from being read
  as a Bible.
- **The entries** follow the picker's existing `NAME (description)` labels (`getTranslationLabel` in
  `app/(tabs)/bible/index.tsx`). They name the script in words, 繁體/簡體, because older members know those
  better than the codes.
- **Later editions** for other language pairs go under the same heading, named `<code> (<script>・逐字<language>)`.

### Reader

- **Words:** each CUV word shows its English underneath, wrapped in lines as the pinyin lines are
  (`getBiblePinyinLines` in `services/BiblePinyinService.ts`).
- **Grammar markers** (的, 了, 著, and 將 when it only marks the object) show a faint dot underneath, so the
  line doesn't look broken. Tapping one opens a one-line note in the app's language, for example:
  - 的: "A Chinese grammar word with no English word of its own. It links words, like 's or 'of'."
  - 了: "A Chinese grammar word. It shows something has happened; English changes the verb instead."

  The notes come from a fixed list of about 10–15 markers, written once and approved by the maintainer.
  They appear only when tapped, never in the audio.
- **Pinyin:** the pinyin toggle still works, which also helps English-speaking young people learn Chinese.
- **Chapter note:** the top of each chapter carries one line:
  - Traditional: 電腦為每個詞配上英文，僅供學習英文，不是聖經譯本。
  - Simplified: 电脑为每个词配上英文，仅供学习英文，不是圣经译本。
  - English: "The computer adds English to each word. For learning English only; not a Bible translation."
- **Large text:** the layout must still work at 150% text (`npm run check:text-scale`). Word blocks wrap
  as pinyin does.

### Listening

Each chapter is **one audio file**, like the app's other recordings, and each verse in it has three parts:

1. **The CUV verse in Mandarin,** read by the Chinese voice.
2. **Word pairs:** each Chinese word that has English, said once, then its English, said once (起初 …
   "in the beginning").
   - A pair already heard earlier in the same chapter is skipped, so 神 — God isn't repeated in every
     verse.
   - Grammar markers are skipped too. There's no pause where they stand: the pairs go straight from one
     word with English to the next, so the audio stays all vocabulary.
3. **The same verse in English (BSB),** read by the English voice. It isn't a grammar lesson: it lets the
   listener hear many of the new words in a real sentence. It's read slowly by the same English voice. The
   pilot tries John 3:16 with and without this sentence on one or two members who are learning English,
   and keeps it unless they find it confusing.

It plays in the app's existing chapter player, so the lock screen, progress bar, verse highlighting and
offline downloads work as they do for other narrators. Controls are play/pause, previous verse, next verse
and repeat verse, with no settings. Spoken Chinese is
the same in both scripts, so the two editions share all their audio.

## Data

### Rules for each verse

- **Split descriptive compounds; keep whole words whole.**
  - **Descriptive compounds are split** so each part teaches its own word: 世人 becomes 世 "world" + 人
    "people", 永生 becomes 永 "eternal" + 生 "life", and 獨生子 becomes 獨生 "only" + 子 "son".
  - **Words of their own stay whole,** with their English word: 鼻孔 "nostril" (not "nose hole"), 東西
    "thing" (not "east west"), 滅亡 "perish", 起初 "beginning".
  - **Never split a part that would lose its meaning:** 獨生 stays together, because 獨 "alone" + 生
    "born" would mislead.
- **Every character is covered.** The Chinese of a verse's units, joined, must equal the CUV verse
  without its punctuation.
- **Literal first.** The English is what the Chinese word itself means in this verse, in dictionary form,
  because the point is to teach vocabulary. For example, 一切 is "all", not "everyone", and 得 is
  "receive", not "have".
  - The BSB is only a tie-breaker, when two English words mean the same.
  - The English verse at the end shows how a translator put the whole sentence.
- **Names** are spelled as in the BSB. 耶和華 is "the LORD".
- **Connecting words get the English that fits the verse.** English has words for these, and learners
  need them: 甚至 (here "so much that"), 反 "instead", 因為 "because", 叫 (as "so that") "so that".
- **Pure grammar markers get no English:** 的, 了, 著, 之, and 將 or 把 when they only mark the object. Any
  English for these would be grammar ("-'s", "already") or wrong.
- **The verse's meaning wins over today's.** Some 1919 words have shifted: here 叫 means "so that", not
  "call", and 將 marks the object rather than meaning "will". The pair gives the meaning in this verse, or
  nothing.
- **Key terms are fixed** by a reviewed list, about 100–250 entries: divine names and doctrinal words such
  as soul, spirit, Sabbath, law, grace and the Lord's day. They're checked in every verse.

Example, John 3:16 (CUV: 神愛世人、甚至將他的獨生子賜給他們、叫一切信他的、不至滅亡、反得永生。):

| 神 | 愛 | 世 | 人 | 甚至 | 將 | 他的 | 獨生 | 子 | 賜給 | 他們 | 叫 | 一切 | 信 | 他 | 的 | 不至 | 滅亡 | 反 | 得 | 永 | 生 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| God | love | world | people | so much that | – | his | only | son | give | them | so that | all | believe | him | – | will not | perish | instead | receive | eternal | life |

### Format and the two scripts

- **One JSON file per book.** Verse keys map to ordered `[chinese, english]` pairs, with `null` for
  grammar markers:

  ```json
  { "3:16": [["神", "God"], ["愛", "love"], ["世", "world"], ["人", "people"], ["甚至", "so much that"], ["將", null]] }
  ```

- **Only the Traditional data is made.** The Simplified edition's Chinese comes from the app's converter
  (`traditionalToSimplified` and `BibleSimplifiedFixes.json`), the same way CUVS is made. Word
  boundaries and English stay identical.
- **Bundled with the app,** like the Bible texts, so the words work offline from the start. The text
  data is a few MB for the whole Bible (estimate; the pilot measures it). Only the audio downloads.

### How it's made

- **Claude makes the pairs** chapter by chapter, from the CUV verse, the BSB verse and the key-term list.
  A test on 2026-12-20 with a 9B local model (`qwen3.5:9b`) handled Genesis 1:1 but failed John 3:16: it
  split words into single characters, skipped words and dropped characters.
- **A word splitter** such as [jieba](https://github.com/fxsjy/jieba) (MIT) may split the verse first, so
  a smaller model only has to translate given words. The pilot can test this.
- **Simplified** is generated from the Traditional data, as above.

## Audio

### Making it

- **All of it is machine-spoken,** both verses and the pairs, on the maintainer's GPU by
  [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) (1.7B CustomVoice,
  Apache-2.0). So every second of audio is this project's, and it needs no one's permission.
  - Each unique pair is generated once and reused wherever it's needed.
  - The same voices read everything, so the edition sounds consistent.
  - **Voices:** two of its built-in voices: Serena ("warm, gentle", Mandarin) for the Chinese, and Aiden
    (American English) for the English, since members are learning the English they hear in America.
    Both are told to speak slowly and clearly, in a calm, even tone.
  - **Pace and evenness:** in the first sample (2026-12-20) the English sounded good but sometimes a bit
    fast, and some single words came out too emphatic. So after generation:
    - English clips are slowed by about 10–15% without changing pitch;
    - every clip is evened out to the same loudness.
  - **Fallbacks:** if the pilot finds it too slow or too poor, use its 0.6B version, then
    [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0).
  - **Mandarin pronunciation** comes from the app's pinyin of the whole verse, so characters with two
    readings (長, 行, 重) are read correctly.
  - **English words whose sound depends on meaning** (read, live, lead, close, present) store a
    pronunciation hint.
  - **A pronunciation check:** each Chinese clip is run through speech recognition, and its pinyin is
    compared with the app's pinyin. Mismatches are made again or reviewed.
- **Each chapter is assembled** from its verses, pairs and English verses into one file. The file has no
  metadata tags.
- **Verse timings are written while assembling,** so they're exact and need no aligner.
  - They use the same format as `assets/bible/audio-timings/`: one file per book, with each verse's start
    time in seconds.
  - Each verse also carries the start time of each pair, so the reader can highlight the word being said.
  - The timings are bundled with the app, like the others.
- **Names and old words:** Bible names (Nicodemus, Melchizedek) and old CUV words are checked by ear in
  the pilot. Fixes go into a pronunciation list.
- **Size and time (estimates; the pilot measures both):**
  - about 30 seconds per verse, so about 20 minutes for John 3;
  - the whole Bible is about 260 hours of speech: 4–6 GB at speech bitrates, and about 100–160 MB for
    John alone;
  - it's made book by book over nights on the GPU.

### Hosting

- **HelloAO first, if they accept it.** HelloAO already hosts the church's CUV recordings and verse times
  ([HelloAO issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592)), and
  the app plays HelloAO first.
  - After the pilot, ask whether they'd host the chapter files and timings, and the word pairs as a
    dataset, with John 3 as the example.
  - Asking is the maintainer's call.
- **nyccsda.org as the church's copy:** the first host until HelloAO says yes, and the fallback after.
  - The maintainer uploads the files.
  - Each batch is prepared in the maintainer's research folder, one folder per book.
  - The files never go in this repository; only their timings do.
- **The app downloads by book,** with progress and a cache, like the offline Bible audio
  (`components/OfflineBibleAudio.tsx`), using the shared `services/FileDownloads.ts`.

## Sources and licences

| Use | Source | Terms |
|---|---|---|
| Chinese text | CUV 1919, already in the app | Public domain; see [LEGAL.md](../LEGAL.md#chinese-union-version-text-1919) |
| The English verse read at the end, a tie-breaker for pairs, and names | BSB, already in the app | Public domain; ["All uses are freely permitted"](https://berean.bible/terms.htm) |
| The pairs and their audio | This project | The repository's licence |
| All the audio (verses and pairs) | Generated with [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) on the maintainer's GPU | Apache-2.0; the app ships only the audio, not the model |

No outside data is used to make or check the pairs.
[LEGAL.md](../LEGAL.md) gets a short entry when the editions ship: the pairs are this project's work, made
from the CUV and the BSB, and the voices were generated with Qwen3-TTS.

## Checks and review

**Automatic, on every verse:**

1. Coverage (as above), Chinese characters only on the Chinese side, and no Chinese on the English side.
2. The key-term list holds everywhere.
3. Names match the BSB.
4. Consistency: each Chinese word's English is listed across the book, and rare outliers go to review.
5. Reverse check: a second model sees only the verse and each pair's English, and names the Chinese word
   it belongs to. If it points to a different word, the pair goes to a review queue.

**The review list (judgment calls):**

Throughout the process, every call the generator isn't sure of goes on a review list. It errs on the side
of asking.

- **What goes on it:**
  - whether to split a compound or keep it whole;
  - two plausible English words;
  - a 1919 meaning against today's;
  - whether a word is a connector or a grammar marker;
  - the first use of each key term;
  - names;
  - any Chinese clip whose pronunciation check failed;
  - anything that fails a check above.
- **Each entry** gives the verse, the word, the options, the default chosen, and why it's unsure.
- **The default is used meanwhile,** so the text and audio are complete while the list waits.
- **Review is one entry at a time.** Each answer goes into a decisions file that the generator applies
  first, so a rerun never undoes a human decision.
- **Regenerating:** a changed answer remakes only the verses it touches. Their clips are made again, the
  chapter is reassembled and its timings rewritten, and the changed chapter files are uploaded again.
  - Each chapter file is listed with a hash in a per-book manifest, so phones download again only the
    chapters that changed.
- **Doctrinal entries** also go on the pastor's key-term list.

**People:**

- **A bilingual member** reviews a random sample of verses plus the review queue. With no errors in 300
  random verses, the true error rate is under about 1% at 95% confidence (the rule of three, 3/300).
- **The pastor** approves only the faith wording: the chapter note and the key-term list.
- **The maintainer** approves the picker labels and other UI wording.

## Plan

1. **Pilot, John 3, with no app code:**
   - the pairs, the checks and the draft key-term list;
   - the Simplified data;
   - word-pair clips for John 3 and one assembled verse to listen to;
   - a review sheet for the bilingual reader;
   - the review list of judgment calls, gone through one by one, with the affected verses regenerated.
   - **Exit:** the maintainer has listened to it, the pastor has approved the note and the key terms, and
     the reviewer's error rate is acceptable.
2. **John in the app, for testers:**
   - the picker section, the reader layout, the player and downloads;
   - key-screen shots and text checks.
   - **Exit:** testers use it, and the release PR's checks pass.
3. **The rest of the Bible,** book by book. Pairs and audio are made in batches, and each book passes the
   checks before it ships.

## Out of scope

- **Grammar teaching.**
- **An edition built on the English text** (BSB with Chinese under it). It was considered on 2026-12-20,
  but the CUV base keeps the Bible text human-made.
- **The Greek and Hebrew interlinear** (#859).
- **Other language pairs:** later, under the same heading. The code takes the language pair as a
  parameter, so a Korean or Spanish edition needs only data and labels.

## Decisions

- **2026-12-21 (maintainer):**
  - the text data is bundled;
  - each pair is said once in each language;
  - the TTS model is an open, free one of the designer's choosing, so Qwen3-TTS, with the fallbacks
    above.

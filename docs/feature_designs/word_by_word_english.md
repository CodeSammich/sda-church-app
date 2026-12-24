# Word-by-Word English (逐字英文): Design

Last reviewed: 2026-12-23

Status: **Approved; the word pairs and recordings are made, and the app part isn't built.** Tracks #935. The
pairs for all 66 books, and the scripts that record them, are in
[`scripts/word-by-word/`](../../scripts/word-by-word/README.md). Next come the bilingual review and the app; see
[Plan](#plan).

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
- **Grammar words** (的, 了, 著) are shown joined to the word before them when English has one word for both
  (神的 "God's", 殺了 "killed"), and with their own English when it doesn't. So every character has English.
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
2. **Word pairs:** every Chinese word of the verse, then its English (起初 … "beginning").
   - The Chinese word is spoken by itself, a little slower than in the verse, with its own tone.
   - Every verse says all its words, even those heard a verse earlier, so each verse can be studied by
     itself.
3. **The same verse in English (BSB),** read by the English voice. It isn't a grammar lesson: it lets the
   listener hear many of the new words in a real sentence. It's read slowly by the same English voice. The
   pilot tries John 3:16 with and without this sentence on one or two members who are learning English,
   and keeps it unless they find it confusing.

It plays in the app's existing chapter player, so the lock screen, progress bar, verse highlighting and
offline downloads work as they do for other narrators. While the Chinese verse is read, a highlight moves
across its characters. During the pairs, the word being said is highlighted. Controls are play/pause,
previous verse, next verse and repeat verse, with no settings. Spoken Chinese is the same in both
scripts, so the two editions share all their audio.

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
  - Notes in brackets inside the verse (（拉比翻出來、就是夫子）) are part of it: they get pairs and are
    read aloud, as the BSB's are. Footnotes stored apart from the verse text are neither.
- **Literal first.** The English is what the Chinese word itself means in this verse, in dictionary form,
  because the point is to teach vocabulary. For example, 一切 is "all", not "everyone", and 得 is
  "receive", not "have".
  - The BSB is only a tie-breaker, when two English words mean the same.
  - The English verse at the end shows how a translator put the whole sentence.
  - **Pronouns fit their place in the sentence:** 他們 is "they" when they act and "them" after a verb or a
    preposition (賜給他們 is "give" + "them"). The same goes for 我 "I"/"me", 他 "he"/"him" and 我們
    "we"/"us".
  - **One exception the maintainer chose:** 生 in the genealogies (亞伯拉罕生以撒) is "fathered".
- **Names** are spelled as in the BSB. God's names are literal: 耶和華 is "Jehovah", and 主 is "Lord".
- **Connecting words get the English that fits the verse.** English has words for these, and learners
  need them: 甚至 (here "so much that"), 反 "instead", 因為 "because", 叫 (as "so that") "so that".
- **Grammar words join the word before them** where English has one word for both. Where it doesn't, they get
  their closest English. [Rule 7](../../scripts/word-by-word/RULES.md) has every case; these are the main ones:
  - 的 and 之 after a noun are 's (神的 "God's"). After an adjective they add nothing (聖潔的 "holy"). After a
    verb they are "that" before a noun and "one" when none follows (信他的 "believe him one").
  - 了, 著 and 過 change the verb: 殺了 "killed", 站著 "standing", 見過 "seen".
  - The rest have a word of their own: 麼 "is it?", 呢 "then?", 阿 "oh", 罷 "now", 把 "take", 所 "which".
- **Direction words after a verb get English when English has a word for them:** 出 "out", 進 "in", 上
  "up", 回 "back" (walk out, go in). 來 is "come" and 去 is "go".
- **The verse's meaning wins over today's.** Some 1919 words have shifted: here 叫 means "so that", not
  "call", and 將 is "take", not "will". The pair gives the meaning in this verse.
  - The 1919 text writes 他 for "she" and "it" too (the app's copy has 她 once and 它 never), so 他 is
    "she" or "it" where that is what it means.
- **Key terms are fixed** by a reviewed list, about 100–250 entries: divine names and doctrinal words such
  as soul, spirit, Sabbath, law, grace and the Lord's day. They're checked in every verse.

Example, John 3:16 (CUV: 神愛世人、甚至將他的獨生子賜給他們、叫一切信他的、不至滅亡、反得永生。):

| 神 | 愛 | 世 | 人 | 甚至 | 將 | 他的 | 獨生 | 子 | 賜給 | 他們 | 叫 | 一切 | 信 | 他 | 的 | 不至 | 滅亡 | 反 | 得 | 永 | 生 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| God | love | world | people | so much that | take | his | only | Son | give | them | so that | all | believe | him | one | will not | perish | instead | receive | eternal | life |

### Format and the two scripts

- **One JSON file per book,** in [`scripts/word-by-word/pairs/`](../../scripts/word-by-word/pairs/). Verse keys map to ordered `[chinese, english]` pairs. A word
  joined with a grammar word also keeps the two apart, because the pinyin and the verse reading go by the
  separate words:

  ```json
  { "1:29": [["看哪", "look"], ["神的", "God's", [["神", "God"], ["的", null]]], ["羔羊", "lamb"]] }
  ```

- **Only the Traditional data is made.** The Simplified edition's Chinese comes from the app's converter
  (`traditionalToSimplified` and `BibleSimplifiedFixes.json`), the same way CUVS is made. Word
  boundaries and English stay identical.
- **Bundled with the app,** like the Bible texts, so the words work offline from the start. The text
  data is 13 MB for the whole Bible before compression. Only the audio downloads.

### How it's made

- **Claude makes the pairs** chapter by chapter, from the CUV verse, the BSB verse and the key-term list.
  A test on 2026-12-20 with a 9B local model (`qwen3.5:9b`) handled Genesis 1:1 but failed John 3:16: it
  split words into single characters, skipped words and dropped characters.
- **A word splitter** such as [jieba](https://github.com/fxsjy/jieba) (MIT) may split the verse first, so
  a smaller model only has to translate given words. The pilot can test this.
- **Simplified** is generated from the Traditional data, as above.

## Audio

### Making it

- **All of it is machine-spoken,** both verses and the pairs, on the maintainer's GPU by Kokoro
  (Apache-2.0). So every second of audio is this project's, and it needs no one's permission.
  - **Chinese:** [Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh), voice
    `zm_098`, a man's, at speed 0.67 for the whole verse and 0.55 for the words. A man's voice for the
    Chinese and a woman's for the English tell the listener at once which language is being spoken. The verse
    then takes about 0.38 seconds a character, close to the 0.37 of the app's other Mandarin recording.
  - **English:** [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), voice `af_bella` (American
    English, the English members hear around them), at speed 0.75 for the pairs and 0.70 for the whole
    verse. Clear English matters most, because members are learning it.
  - **Little words get full stress when they stand alone.** Read as they are inside a sentence, "they" and
    "I" lasted under 0.2 seconds and sounded cut off.
  - **Words that sounded like another word** when said alone have their own sound in
    [`en-alone.json`](../../scripts/word-by-word/sounds/en-alone.json). Speech recognition heard "be" as "bay", "we"
    as "way" and "judge" as "job". Holding one sound a little longer fixed most of them. Each new sound was
    picked by testing the word among other words. The 300 commonest words, by how often they're said, went
    from 93% heard right to 99%.
  - The maintainer chose the English voice by ear on 2026-12-21 and the Chinese one on 2026-12-23 (a woman's,
    `zf_003`, before that), over Qwen3-TTS's Serena and Aiden voices. Serena's
    English had an accent, and Qwen3-TTS's Chinese words sounded odd read one at a time.
  - **Slowed inside the model,** never stretched afterwards: stretched or padded audio sounded bad. Kokoro
    slows every sound, including the silent markers at the start and end of a reading. Slowed, the start
    marker made a stray sound before the first word, so the generator keeps those two markers at normal
    speed.
- **A verse is read in one go,** with the pairs' words deciding how Kokoro groups the characters, so the
  reading pauses where the pairs split the verse. On the test set this sounded better than Kokoro's own
  word splitting.
- **The Chinese words in the pairs are read as a list,** one long list for all the chapter's different words, with
  a pause after each. The generator then cuts the list apart in the pauses. Three simpler ways failed:
  - **Cut from the verse,** a word is slurred into its neighbors, and some last under 0.2 seconds.
  - **Read alone,** a word falls in pitch like the end of a sentence, whatever its tone, and at a slow speed
    one syllable lasted 1.5 seconds.
  - **Listed with full stops,** one word in four ran into the next. Commas, slowed further than the words,
    give a pause to cut in.
  - Checked by program on 325 words of Romans 8 and Psalm 23, 93% of single syllables moved in pitch as
    their tone should, every syllable read by itself lasted 0.24 to 0.55 seconds, and 1% of the words had
    sound right up to a cut.
  - 一 and 不 at the end of a word get their dictionary tone (yī, bù).
  - A word that comes back later in the chapter is the same clip again.
  - Little words such as 的 and 了 are read slower still, at 0.38, or they last only 0.2 seconds.
- **English pairs are read word by word,** with a short pause between the words of a phrase ("so much
  that"), as a reader would.
- **The English verse** is the BSB, read as printed, except that LORD is said "Lord" rather than spelled
  out.
- **Mandarin pronunciation** comes from the app's pinyin of the whole verse
  ([pinyin-pro](https://github.com/zh-lx/pinyin-pro), as in `services/BiblePinyinService.ts`).
  - The generator turns that pinyin into Kokoro's phonemes itself, instead of letting Kokoro guess. Left to
    guess, Kokoro read 得 and 子 in John 3:16 wrongly.
  - A hand-checked readings list fixes the few words where the app's pinyin is wrong for the 1919 text,
    such as 甚麼 "shénme" and the place name 本都 "Běndū".
- **Each chapter is assembled** from its verses, pairs and English verses into one file, with set gaps:
  1 s after the Chinese verse, 0.5 s inside a pair, 0.9 s after a pair, 0.4 s before the English verse,
  and 1.6 s between verses. The file has no metadata tags.
- **Every clip is equally loud,** in both languages: -22.5 LUFS, the broadcast measure of how loud a sound
  seems ([ITU-R BS.1770](https://www.itu.int/rec/R-REC-BS.1770)). A whole chapter then measures about -23.5,
  like the app's other Mandarin recording: seven chapters of HelloAO's measured -22.5 to -24.0.
- **Timings are written while assembling,** so they're exact and need no aligner.
  - Verse start times use the same format as `assets/bible/audio-timings/`: one file per book, with each
    verse's start time in seconds.
  - Each verse also carries the start time of each pair, and the start and end of each character in the
    verse reading, for the moving highlight.
  - Character times come from Kokoro's own predicted length of each sound, moved 0.06 s earlier,
    because the sound starts slightly before Kokoro's boundary. That shift was measured against a speech
    aligner over the 13 test verses; after it, the two agree within about 0.08 s.
  - That aligner, Meta's MMS (torchaudio's
    [MMS_FA](https://docs.pytorch.org/audio/2.8.0/generated/torchaudio.pipelines.MMS_FA.html)), is
    licensed CC-BY-NC 4.0, for non-commercial use only. So it was used only for that one-off check, and
    none of its output ships.
  - The timings are bundled with the app, like the others.
- **Size and time (measured on the 13-verse test set, 2026-12-21; the John run measures again):**
  - the test set is 11.7 minutes, about 54 seconds a verse. Almost every pair was said, because the verses
    come from different chapters. Real chapters repeat many words, so they come out shorter per verse.
  - It took 76 seconds on the maintainer's GPU with nothing else running on it, model loading included.
    So John (879 verses) takes about an hour or two, and the whole Bible about two days.
  - The bitrate is chosen by ear in the pilot, from 48–96 kbps mono. At 64 kbps an hour of audio is about
    29 MB.

### Pronunciation checks

The maintainer's rule: every word must be pronounced correctly in both languages before a book is
recorded, because one obvious mistake spoils the recording for learners. So before each run:

- **English:** every word of the BSB and every English pair goes through Kokoro's pronunciation
  dictionary ([misaki](https://github.com/hexgrad/misaki)).
  - Every word it has to guess goes on a list to check.
  - So do words whose sound depends on meaning (live, read, lead, close, wind, tear, blessed). Pairs are
    dictionary forms, so they take the verb's sound ("live" as in "to live").
- **Names and other words the dictionary lacks** get a hand-made pronunciation.
  - Without one, Kokoro falls back to [espeak](https://github.com/espeak-ng/espeak-ng)'s guess. In John,
    about 20 of the 35 words it lacked needed a fix, such as Pilate read as "PILL-ate".
  - Every word of the book is checked, so no name is missed. Hebrew "ch" is "k" (Elimelech, Malchus).
- **Stress comes from American dictionaries, not from a rule.** No rule fits every name: Pilate and
  Lazarus stress the first syllable, Judea and Capernaum the second.
  - Every name of two or more syllables, including those Kokoro's dictionary knows, is compared with
    [CMUdict](http://www.speech.cs.cmu.edu/cgi-bin/cmudict), an American English pronouncing dictionary.
  - Where CMUdict lacks a name or differs, [Dictionary.com](https://www.dictionary.com) (Random House)
    decides. CMUdict's names often follow modern given names, such as Nathanael.
  - Names in neither dictionary are checked by ear.
  - In John this moved the stress of Magdalene (MAG-duh-leen) and Siloam (sih-LOH-um).
- **Chinese:**
  - Each character with more than one reading is read by two sources, the app's pinyin and
    [pypinyin](https://github.com/mozillazg/python-pinyin), and every disagreement is checked.
  - Names and places, and old 1919 words, are checked by hand. The 1919 text often writes 那 for 哪, so
    那里 can mean "where?" (nǎlǐ), and both sources read today's nàlǐ. In John that's 37 places, judged
    verse by verse.
  - In John the check fixed 213 readings where the app's pinyin is wrong for this text, such as 甚麼
    (shén), 找着 (zháo), 只是 (zhǐ) and 倒 (dào).
  - The app's pinyin display had the same errors, about 1.5% of the Bible's characters. It now shows the
    recordings' readings: `scripts/word-by-word/make_app_pinyin.py` finds the words around a character that
    settle its reading and writes them to `services/BiblePinyinFixes.json`, and
    `test/cuv-1919-text.test.ts` checks every verse in both scripts.
- **After recording:** each Chinese verse goes through speech recognition, and its pinyin is compared
  with the app's.
- Everything flagged goes on the review list (see [Checks and review](#checks-and-review)). Its fixes go
  into the pronunciation tables, which every later run uses.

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
  - The files never go in this repository; only their timings do. The pairs, the pronunciation tables and
    the scripts that make the files are in [`scripts/word-by-word/`](../../scripts/word-by-word/README.md),
    so they can be made again.
- **The app downloads by book,** with progress and a cache, like the offline Bible audio
  (`components/OfflineBibleAudio.tsx`), using the shared `services/FileDownloads.ts`.

## Sources and licences

| Use | Source | Terms |
|---|---|---|
| Chinese text | CUV 1919, already in the app | Public domain; see [LEGAL.md](../LEGAL.md#chinese-union-version-text-1919) |
| The English verse read at the end, a tie-breaker for pairs, and names | BSB, already in the app | Public domain; ["All uses are freely permitted"](https://berean.bible/terms.htm) |
| The pairs and their audio | This project | The repository's licence |
| All the audio (verses and pairs) | Generated with Kokoro ([Chinese](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh), [English](https://huggingface.co/hexgrad/Kokoro-82M)) on the maintainer's GPU | Apache-2.0; the app ships only the audio, not the model |
| Character timings | Kokoro's own predicted sound lengths, from the same runs | As above |

No outside data is used to make or check the pairs.
[LEGAL.md](../LEGAL.md) gets a short entry when the editions ship: the pairs are this project's work, made
from the CUV and the BSB, and the voices were generated with Kokoro.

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
  - whether a word is a connector or a grammar word;
  - the first use of each key term;
  - names;
  - any word flagged by the [pronunciation checks](#pronunciation-checks);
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

1. **Pilot, the Gospel of John, with no app code:**
   - the pairs for all 21 chapters, made by Claude, with the checks and the draft key-term list;
   - the Simplified data;
   - the pronunciation checks, then the audio and timings for all of John, made in one unattended run;
   - a review sheet for the bilingual reader;
   - the review list of judgment calls, gone through one by one, with the affected verses regenerated.
   - **Exit:** the maintainer has listened to it, the pastor has approved the note and the key terms, and
     the reviewer's error rate is acceptable. The rest of the Bible waits for this.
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
  - the TTS model is an open, free one of the designer's choosing (first Qwen3-TTS; replaced by Kokoro
    below).
- **2026-12-21, after listening tests (maintainer):**
  - Kokoro reads everything: `zf_003` at 0.65 for Chinese, `af_bella` at 0.75 for English;
  - the Chinese words in the pairs are cut from the verse reading, grouped by the pairs' words. Words too
    short to hear that way are read alone;
  - the English is literal for vocabulary: 耶和華 "Jehovah", pronouns in their basic form, and 生 in the
    genealogies "fathered";
  - direction words after a verb get English when English has a word for them;
  - every word's pronunciation is checked in both languages before recording;
  - the pilot is all of John, and the rest of the Bible waits for its review.
- **2026-12-23, after listening to the first recording of the whole Bible (maintainer):**
  - a man's voice reads the Chinese: `zm_098`. The English keeps its voice. The first choice, `zm_080`,
    sounded whispery;
  - the Chinese verse is read faster than the single words, 0.67 and 0.55. At one slow speed the verse
    dragged;
  - the words are read as a list. Cut from the verse, as decided on 2026-12-21, they sounded drunk;
  - every clip is as loud as the app's other Mandarin recording;
  - every verse says all its words. The recordings before this said each pair once a chapter, a misreading of
    the 2026-12-21 decision, which was only that a pair isn't said twice in a row;
  - grammar words get English too, joined to the word before them where they can be (神的 "God's", 殺了
    "killed"). A Chinese grammar parser sorted out which 的 is 's and which is "that";
  - the English verse is a little slower, at 0.70; the pairs stay at 0.75;
  - pronouns after a verb or preposition are "me", "him", "her", "us" and "them", replacing the basic-form
    rule of 2026-12-21;
  - Joab is said "JOE-AB", with both parts strong;
  - copying mistakes found in the CUV text are corrected in the app too (#979), and the translators' note in
    John 20:27 is removed.

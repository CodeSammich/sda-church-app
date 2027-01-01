# Word-by-Word English (逐字英文): Design

Last reviewed: 2026-12-27

Status: **Approved; the word pairs, the recordings and the app's reader are made.** Tracks #935. The pairs for
all 66 books, and the scripts that record them, are in
[`scripts/word-by-word/`](../../scripts/word-by-word/README.md). The recordings play in the app from the church's library (see
[Hosting](#hosting)). The bilingual review is still to come; see [Plan](#plan).

## Purpose

Some Chinese-speaking members want to learn English, and many of them read the Bible every day. These
editions turn that habit into vocabulary practice. Under each word of the Chinese Union Version (CUV) the
reader sees its English, and they can listen to each verse as Chinese–English word pairs.

- **Vocabulary only, not grammar.** The aim is words that help members get by in daily life. There are no
  grammar notes and no plural endings: nouns and verbs appear in dictionary form ("love", not "loved"). A verb
  changes only where a Chinese character marks it (see [Tense](#tense)).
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
| Section heading | 逐字機器翻譯 | 逐字机器翻译 | Machine-Translated Words | Palabras traducidas automáticamente |
| Traditional edition | CUV/BSB (繁體・英文學習版) | CUV/BSB (繁体・英文学习版) | CUV/BSB (Learn English) | CUV/BSB (aprender inglés) |
| Simplified edition | CUVS/BSB (簡體・英文學習版) | CUVS/BSB (简体・英文学习版) | CUVS/BSB (Learn English) | CUVS/BSB (aprender inglés) |

- **The heading** says how the words' English is made (the maintainer's wording, 2026-12-30). It says "words" because the
  CUV and the BSB themselves were translated by people: the note on every chapter says a computer matched the English to
  each word.
- **The entries** name both Bibles on the page, then what the edition is for. They follow the picker's existing `NAME (description)` labels (`getTranslationLabel` in
  `app/(tabs)/bible/index.tsx`). They name the script in words, 繁體/簡體, because older members know those
  better than the codes.
- **Later editions** for other language pairs go under the same heading, named `<code>/<code> (<script>・<language>學習版)`.

### Reader

- **Words:** each CUV word shows its English underneath, wrapped in lines as the pinyin lines are
  (`getBiblePinyinLines` in `services/BiblePinyinService.ts`).
- **The English verse (BSB)** is always under the words, because the recording reads it too. The reader's
  dual-language setting isn't changed: it goes on working for the other Bibles, and in the settings it shows here as on,
  with a line that says why. The maintainer asked for this on 2026-12-27.
- **The header** says "CUV逐字 + EN". The name is long, so the BSB's own name is left to the picker, or neither would
  fit in large text.
- **Each word's English is centred under its characters,** not under the punctuation after them.
- **Grammar words** (的, 了, 著) are shown joined to the word before them when English has one word for both
  (神的 "God's", 殺了 "killed"), and with their own English when it doesn't. So every character has English.
- **Pinyin:** the pinyin toggle still works, which also helps English-speaking young people learn Chinese.
- **Chapter note:** the top of each chapter carries a note, broken into two centred lines after its first clause:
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
offline downloads work as they do for other narrators. Spoken Chinese is the same in both scripts, so the two
editions share all their audio.

- **The word being said is marked,** three times in each verse: as the Chinese verse is read, as each word is said with its
  English, and then the whole English verse while it's read. The mark moves word by word, not character by character:
  the words are what the reader sees, and single characters go by in a third of a second.
- **The page follows the word** when a verse is taller than the screen.
- **The player reports its place only about once a second,** too seldom for words, so between reports the app counts on by
  itself (`hooks/useWordBeingRead.ts`). Only the verse being read is redrawn.
- **"Read the Chinese verse first"** (先讀中文經文), in the audio settings, is on at first. Turned off, each verse starts
  with its words, which saves about a sixth of the time.
  - **On at first,** because it tells a person who only listens what the verse says, before a minute of single words.
  - **The app skips it; the recording doesn't change.** It jumps from the 1.7 seconds of silence before the verse into the
    silence before its first word, never while something is being said (`getChineseVerseSkip` in
    `services/BibleWordByWord.ts`). A report from the player always falls in that silence, so it works with the screen
    locked too.
  - **A chapter's first verse is always read:** nothing is silent before it.
- **Turned down (2026-12-27):** saying only words new to the chapter, because repetition is how words are learned; and
  saying only the English of each word, because loose English words in Chinese order teach neither the words nor the
  sentence.
- **Not built:** previous verse, next verse and repeat verse buttons.
- **Only this recording plays here.** The audio settings offer no other narrator, only the credit for its computer voices.
  The CUV's Mandarin and Cantonese recordings don't say the words or their English, so they stay with the CUV and CUVS.
  Until 2.1.1 the audio settings listed them too (#1012).

## Data

### How the words are split

Written Chinese has no spaces, so the edition has to decide where each word ends. The aim is that every
piece teaches a useful English word. When a split could go either way, the meaning in that verse decides.

| Rule | Example |
|---|---|
| A word of its own stays whole, even if its characters mean something else apart | 東西 "thing", not 東 "east" + 西 "west"; 鼻孔 "nostril", not "nose hole" |
| A descriptive compound is split, so each part teaches a word | 世人 → 世 "world" + 人 "people"; 永生 → 永 "eternal" + 生 "life" |
| It isn't split if a part would mislead | 獨生 "only", not 獨 "alone" + 生 "born" |
| Names, and faith terms with one set meaning, stay whole | 彼得 "Peter"; 人子 "Son of Man" |
| A verb stays with its result | 找著 "find"; 看不見 "cannot see" |
| **A supporting character joins the word it leans on** | 神的 "God's"; 殺了 "killed"; 所行 "done"; 一個 "one" |

An AI model (Claude) does the splitting from these rules, the maintainer settles the cases it's unsure
about, and a test checks that the pieces of every verse join back into the exact CUV text. The full list is
in [RULES.md](../../scripts/word-by-word/RULES.md).

#### Supporting characters

Some characters only help another word, such as 的, 了, 所 and 把. Alone they have no steady English: 的 can be
"'s", "of", "that", "who", "the one", or nothing. So each joins the word it leans on, and the English is for
the two together. They are never joined across a punctuation mark.

| Character | Joins | English of the joined word |
|---|---|---|
| 的, 之 | the word before | Whoever owns, made, said or did what follows, or has it as a part, takes 's or "my", "your", "their": 神的 "God's", 城的門 "city's" + "gate". Otherwise nothing is added: 聖潔的 "holy", 金的 "gold", 東邊的 "east", 信他的 "him" |
| 了, 著, 過 | the verb before | The verb changes: 殺了 "killed", 站著 "standing", 見過 "seen". After "will", "must" or "not", or anything but a verb, nothing is added: 必死了 "die", 滿了 "full" |
| 得 before a result | the word before | Nothing is added: 病得 "sick". The result joins them: 站立得穩 "stand firm" |
| 麼, 嗎, 呢 | the word before | A question mark, and a rising voice: 平安麼 "peace?" |
| 罷, 啦, 哪, 阿 | the word before | Nothing is added, and 了罷 is a command, not the past: 住了罷 "stop". A name called on is "O" when the BSB says it: 神阿 "O God" |
| 來, 去 after a direction or a verb | the word before | 出來 "come out", or "out" after a verb; 出去了 "went out"; 拿來 "bring" |
| Measure words, and 句 | the number, 這 or 那 | 五個 "five", 這條 "this"; 一句話 "one saying". A word for a group, a container or a part gives its meaning too: 一捆 "one bundle" |
| 們, 者 | the word before | 門徒們 "disciples"; 聖者 "Holy One" |
| 所 | the verb **after** | The verb changes: 所愛的 "loved", 所行 "done" |
| 被 | the verb **after** | 被殺 "be killed". Before the doer it is a word of its own: 被 "by" + 人 "people" |
| 把, and 將 used like it | the object **after** | Nothing is added: 將他的 "his" |

Words that do have an English word of their own keep it: 就 "then", 也 "also", 都 "all", 在 "in", 從 "from", 和
"and", 不 "not", 上 "on".

**This is a teaching choice, not a rule from a standard.** The standards were compared on 2026-12-24:

- **They count 的 as a word by itself.** China's pinyin spelling standard writes it apart, and allows joining only
  after a one-syllable word ([GB/T 16159-2012](https://pinyin.info/rules/GBT16159-2012.html), 6.1.9.1). Taiwan's
  splits it from both neighbors, because it belongs to the whole phrase before it
  ([CNS word standard](http://sighan.cs.uchicago.edu/bakeoff2005/data/as_spec.pdf), 3.1.3). Those rules serve
  spelling and computer search, not learners.
- **Which way each one leans is well supported.** 的, 得, 了, 著, 過 and the closing words (麼, 呢, 罷) "always have to
  lean on the preceding word" ([Třísková, pp.
  94–96](https://orient.cas.cz/export/sites/orientalni-ustav/.content/files/Is_the_Glass_Half-Full_or_Half-Empty_The_Alternative_Concept_of_Stress_in_Mandarin_Chinese.pdf)).
  所 goes with the verb after it ([Ting
  2003](https://web.ntnu.edu.tw/~ting/publications/Ting_(2003)_Suo.pdf)). 把 and 被 are prepositions in China's
  [grammar list for teaching Chinese](http://www.moe.gov.cn/jyb_xwfb/gzdt_gzdt/s5987/202103/W020210329527301787356.pdf)
  (GF 0025-2021), so they go with what follows.
- **Joining them in a word list is normal practice.** The [Leipzig Glossing
  Rules](https://www.eva.mpg.de/lingua/pdf/Glossing-Rules.pdf), the linguists' standard for word-by-word
  translation, join such words to their host (rule 2) and let a word stay unsplit (rule 4C). [Universal
  Dependencies](https://universaldependencies.org/u/overview/syntax.html) attaches function words to the
  content word they support.
- **One Chinese word should have one English word per meaning.** Learners remembered words with two translations
  less well after one and three weeks ([Degani and others,
  2014](https://cambridge.org/core/journals/bilingualism-language-and-cognition/article/together-or-apart-learning-of-translationambiguous-words/79884A58BB4302DD5397550055DFB733)).
  So 永 is "eternal" or "forever", never "ever".
- **No study was found that tests this on learners,** so members' reactions decide whether it stays.

Behind each joined word, the data keeps the separate words, so a later edition can split them again.

#### Tense

Verbs are in dictionary form, "love" rather than "loves" or "loved", unless 了, 著, 過, 被 or 所 marks the verb. In
John 3:16, 愛 doesn't say when: the BSB has "loved". A tense there would teach that 愛 means "loved". The English
verse at the end gives the tense in a real sentence. No study was found that settles this either way.

是 is the exception: it is "is", "am" or "are", as its sentence needs. The dictionary form "be" is the one form a learner
seldom hears, and "I be the good shepherd" teaches wrong English. The same goes for 就是, 不是, and for 在 and 為 where
they are the sentence's own verb. "be" stays where English says it, as in 被殺 "be killed". The maintainer decided this on
2026-12-24.

#### One form for each word

A learner should meet the same Chinese word with the same English form, so the forms are fixed too:

- **Nouns are singular, also after a number:** 三日 is "three" + "day". They are plural only when the Chinese word
  means many (兒女 "children", 列祖 "ancestors") or English has no singular ("wages").
- **States have no "be":** 謹慎 "careful". Passives keep it: 被殺 "be killed".
- **A feeling is told from the side of the one who feels it:** 驚惶 is "dismayed", not "dismay".
- **Two negatives in a row become one:** 決不 is "never", not "never" + "not".
- **One split:** a word is divided the same way in every verse. 棕樹 is always "palm" + "tree", and 公牛 always "bull".
- **One English word:** where English has several words for the same thing, one is used throughout. 高興 is always "glad",
  not "happy" in one book and "delighted" in another. The English changes only when the meaning or the grammar does: 地 is
  "land", "earth" or "ground". The reviewed key terms win over this rule.
- **來 is "come" and 去 is "go":** 進來 "come in", 進去 "go in"; 回來 "come back", 回去 "go back".

The full list is in [RULES.md](../../scripts/word-by-word/RULES.md), rules 1, 2, 3, 5, 6 and 36.

### Rules for each verse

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
- **Supporting characters join the word they lean on;** see [Supporting characters](#supporting-characters).
- **Direction words after a verb get English when English has a word for them:** 出 "out", 進 "in", 上
  "up", 回 "back" (walk out, go in). 來 is "come" and 去 is "go" as verbs of their own.
- **The verse's meaning wins over today's.** Some 1919 words have shifted: here 叫 means "so that", not
  "call". The pair gives the meaning in this verse.
  - The 1919 text writes 他 for "she" and "it" too (the app's copy has 她 once and 它 never), so 他 is
    "she" or "it" where that is what it means.
- **Key terms are fixed** by a reviewed list, about 100–250 entries: divine names and doctrinal words such
  as soul, spirit, Sabbath, law, grace and the Lord's day. They're checked in every verse.

Example, John 3:16 (CUV: 神愛世人、甚至將他的獨生子賜給他們、叫一切信他的、不至滅亡、反得永生。):

| 神 | 愛 | 世 | 人 | 甚至 | 將他的 | 獨生 | 子 | 賜給 | 他們 | 叫 | 一切 | 信 | 他的 | 不至 | 滅亡 | 反 | 得 | 永 | 生 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| God | love | world | people | so much that | his | only | Son | give | them | so that | all | believe | him | will not | perish | instead | receive | eternal | life |

### Format and the two scripts

- **One JSON file per book,** in [`scripts/word-by-word/pairs/`](../../scripts/word-by-word/pairs/). Verse keys map to ordered `[chinese, english]` pairs. A word
  joined with a supporting character also keeps the two apart, because the pinyin and the verse reading go by the
  separate words:

  ```json
  { "1:29": [["看哪", "look"], ["神的", "God's", [["神", "God"], ["的", null]]], ["羔羊", "lamb"]] }
  ```

- **Only the Traditional data is made.** The Simplified edition's Chinese comes from the app's converter
  (`traditionalToSimplified` and `BibleSimplifiedFixes.json`), the same way CUVS is made. Word
  boundaries and English stay identical.
- **Bundled with the app,** like the Bible texts, so the words work offline from the start. Only the audio downloads.
  - `scripts/build-word-by-word-edition.mjs` packs the pairs into `assets/bible/word-by-word/`: 4 MB for the
    whole Bible, 1.2 MB compressed. A word is its English and how many characters it has, such as `2so much that`, so one file
    serves both scripts. Run it again after changing the pairs.
  - The app lays the words over the Bible text it already has (`services/BibleWordByWord.ts`). If they ever didn't fit a
    verse, it would show the verse without them, never English under the wrong characters.
    `test/bible-word-by-word.test.ts` checks that they fit every verse, in both scripts.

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
    English, the English members hear around them), at speed 0.78 for the pairs and 0.70 for the whole
    verse. Clear English matters most, because members are learning it.
  - **Each pair's English is said at the end of a sentence and cut out of it:** "The word is, shepherd." The listener
    hears only "shepherd".
    - Said by itself, every word sounded like the start of a sentence: it began high and dropped 2.5 semitones, and "be"
      began like "bay". At the end of a sentence it is lower and level. The maintainer chose this by ear on 2026-12-24,
      over three other sentences and three other voices.
    - The comma is read slowly, for a silence to cut in. Without that, "is" ran into words that start with s or sh, and
      "see" lost its beginning.
    - A phrase ("Son of Man") is never cut inside. The spaces between its words are read slowly instead, which gives short
      pauses.
  - **Little words get full stress when they stand alone.** Read as they are inside a sentence, "they" and
    "I" lasted under 0.2 seconds and sounded cut off.
  - **Every English word and phrase was listened to by program.** Speech recognition heard each of the 13,660 (a word
    with its sound) twice, among other words. Those it misheard were said in up to 14 ways, slower or with one sound held
    longer, and the way heard right most often is in
    [`en-clearest.json`](../../scripts/word-by-word/sounds/en-clearest.json).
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
  - **Listed with full stops,** one word in four ran into the next. With commas, slowed further than the words,
    there's a pause to cut in, but the voice pulls some words down: 平安 sounded as if it fell.
  - **So a question mark and a comma go between the words.** On 450 words, single syllables with the right tone went
    from 95% to 99.5%, and words ending in a high tone from 69% to 90%.
- **Every Chinese word is recorded once for the whole Bible, and checked.** The Bible has about 23,900 different
  words (a word with its reading). Each is said at least three times, up to 24, and the best clip is used in every
  chapter. So checking those clips checks every single word of the recording
  ([`words.py`](../../scripts/word-by-word/words.py)).
  - **The tone of every syllable is checked,** not only the last. [Praat](https://www.fon.hum.uva.nl/praat/) (through
    [parselmouth](https://parselmouth.readthedocs.io/)) measures the pitch, and a small network
    ([`tones.py`](../../scripts/word-by-word/tones.py)) names the tone. It learned from this voice's own words, and names
    97.0% of the syllables it never saw as the pinyin does.
  - **So is its sound.** The voice swallowed the end of some syllables: 像 xiàng came out like xiào.
    [`syllables.py`](../../scripts/word-by-word/syllables.py) compares each syllable with every near one, using Meta's MMS
    speech model, and says how much better the best near one fits.
    - A person sets the standard: HelloAO's reader scores over 3 on 4.4% of syllables. This voice scored so on 5.7%, and on
      far more of the falling syllables that end in -n or -ng.
    - Slower speech made it worse. Saying the word again with another mark after it, or a little faster, fixed most of it, so
      the later tries take turns at that.
  - **The length is checked too.** A word of one syllable sounds for at least 0.36 seconds, and a longer one for 0.28
    seconds a syllable. Shorter ones sounded cut off, and are said again more slowly.
  - **A clip that runs into the next word** loses to one that stands clear.
  - **Then speech recognition writes the word down.** [`listener.py`](../../scripts/word-by-word/listener.py) plays the words
    in rows to [Whisper](https://github.com/openai/whisper) large-v3-turbo (MIT) and compares the pinyin of what it wrote.
    It catches what the other checks can't: a clip whose sounds and tones each pass but that a listener takes for another
    word. Such a word is said again.
  - Words still not right after 24 tries are listed for a person to check, in
    [TO_CHECK.md](../../scripts/word-by-word/TO_CHECK.md).
  - 一 and 不 at the end of a word get their dictionary tone (yī, bù).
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
    licensed CC-BY-NC 4.0, for non-commercial use only. So it only checks: this one-off test, the
    [readings](#pronunciation-checks) and the single words. None of its output ships.
  - The timings are bundled with the app, like the others. The same script packs them, to a tenth of a second: 3 MB,
    1.1 MB compressed. The character times aren't needed: the app marks whole words.
- **Size and time (measured on the whole Bible, 2026-12-26):**
  - The 1,189 chapters are 677 hours and 14.6 GB, at 48 kbps mono. A middling chapter is 32 minutes; Psalm 119,
    the longest, is 2 hours 28 minutes.
  - It took 6.5 hours on the maintainer's 8 GB graphics card, making two books at a time.

### Pronunciation checks

The maintainer's rule: every word must be pronounced correctly in both languages before a book is
recorded, because one obvious mistake spoils the recording for learners. So before each run:

- **English:** every different word of the BSB and of the pairs is checked, names included, not only the ones that
  look risky.
  - Its sound in Kokoro's pronunciation dictionary ([misaki](https://github.com/hexgrad/misaki)) is compared with
    [CMUdict](http://www.speech.cs.cmu.edu/cgi-bin/cmudict), an American English pronouncing dictionary.
    [Dictionary.com](https://www.dictionary.com) (Random House) decides where the two differ.
  - A word misaki lacks is guessed by [espeak](https://github.com/espeak-ng/espeak-ng), and the guesses are often wrong:
    "foreknew" came out as "fork new", and Pilate as "PILL-ate". So every guessed word gets a sound set by hand.
  - **A name's last vowel needs light stress,** or the voice swallows it when the word stands alone: Sinai came out as
    "sign", and Attai as "at". All 300 or so names that end in -i, -ite or -ites have it.
  - Words whose sound depends on meaning (live, read, lead, close, wind, tear, blessed, record) are settled use by use.
    In the pairs, the Chinese word settles them.
- **Names:** no rule gives the stress of every name. Pilate and Lazarus stress the first syllable, Judea and Capernaum
  the second. So each is looked up: CMUdict, then Dictionary.com, then the International Standard Bible Encyclopedia of
  1915 ([CrossWire's copy](https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/ISBE.zip)), which marks the
  stress of nearly every Bible name.
  - CMUdict's names often follow modern given names, such as Nathanael, so they don't win over the other two.
  - The maintainer chose some by ear: Siloam (sigh-LOH-um), Aenon (AY-non), and "eye" for the -i that ends a name, except
    in Naomi (nay-OH-mee) and Vashti (VASH-tee).
- **Chinese:** the app's pinyin is right for most characters, but the 1919 text has names, old words and characters with
  two readings that it misses. All 921,000 characters were checked, in two ways:
  - **Against a dictionary.** Every different word's reading was compared with
    [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), and every difference judged. This fixed 407
    readings, such as 旋風 (xuàn fēng, whirlwind) and 蔓子 (wàn zi, vine).
  - **Against a human reader.** HelloAO's recording of the whole CUV was lined up with the text, character by character.
    A small network, trained on that reader's own characters that have only one reading, named the tone of every
    syllable. It was right on 93.7% of those in chapters it never saw. A speech model compared the sounds where a
    character's readings differ in more than tone (行 xíng/háng).
    - Every word and every single verse where the reader differs was judged with the dictionary and the meaning. This
      found what no list of words shows: 膏 is gāo in "oil" but gào in "anoint", and 當日 is dāng rì "back then" but
      dàng rì "that same day".
    - The dictionary, or a choice of the maintainer, sometimes stays against the reader: 誰 is shéi and 血 is xuè.
      Those places are in [TO_CHECK.md](../../scripts/word-by-word/TO_CHECK.md).
  - **一 and 不** change with the next syllable, so every one was checked against that rule and the reader.
  - **The app's pinyin** had the same errors, in about 2% of the Bible's characters. It now shows the recordings'
    readings: `scripts/word-by-word/make_app_pinyin.py` finds the words around a character that settle its reading and
    writes them to `services/BiblePinyinFixes.json`, and `test/cuv-1919-text.test.ts` checks every verse in both scripts.
- **The sound of every Mandarin syllable,** in the verses and in the single words (2026-12-25):
  - Meta's MMS tells which near syllable each one could be mistaken for. It has habits of its own, and doubts 二 and 三 in
    the human recording just as often. So a doubt counts when a second check agrees: is the syllable closer to this voice's
    own clear examples of the right sound, or of the wrong one?
  - Neither check notices a sound the voice always gets wrong. So 73,000 syllables were compared with the human reader's
    in the same verses. Kokoro was the clearer of the two (2.4% doubted, against 4.0%), but it alone said 呢 like "na", 塵 like
    "cheng", 算 like "sun", 仍 like "ren" and sometimes 內 like "nai".
  - Those sounds now have phonemes of their own (`voices.py`), and a verse that was still unclear is said another way
    ([`zh-verse-ways.json`](../../scripts/word-by-word/sounds/zh-verse-ways.json)).
  - In the finished recording, both checks still doubt 9 of the 921,269 syllables of the verses, eight of them barely. They
    are in [`to-check-verses.tsv`](../../scripts/word-by-word/to-check-verses.tsv).
- Everything flagged goes on the review list (see [Checks and review](#checks-and-review)). Its fixes go
  into the pronunciation tables, which every later run uses.

### Hosting

- **HelloAO first, if they accept it.** HelloAO already hosts the church's CUV recordings and verse times
  ([HelloAO issue #112](https://github.com/HelloAOLab/bible-api/issues/112#issuecomment-6858082592)), and
  the app plays HelloAO first.
  - The maintainer asked on 2026-12-27 ([HelloAO issue #201](https://github.com/HelloAOLab/bible-api/issues/201)).
- **The church's library on Adventist Connect:** the first host until HelloAO says yes, and the fallback after. All
  1,189 chapters are there; see [Adventist Connect media hosting](../operations/adventist-connect-media.md).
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

The outside dictionaries and the human recording under [Pronunciation checks](#pronunciation-checks) only check this
work. Nothing from them ships.

[LEGAL.md](../LEGAL.md) gets a short entry when the editions ship: the pairs are this project's work, made
from the CUV and the BSB, and the voices were generated with Kokoro.

## Checks and review

**Done on every word of the Bible (2026-12-24):**

- **Reading in context:** the whole Bible was read twice, verse by verse, by Claude, with the CUV, the pairs and the BSB side by
  side. The lists below look at words, so they can't see a right word in the wrong place: 你們手 as "you" + "hand", or a
  sparrow that "sells".
  - Each reading was tested with mistakes planted on purpose. The first found 30 of 35 and the second 29 of 35, so about one
    in six of such mistakes gets past a single reading. That's why there were two.
  - They led to about 7,000 and 7,400 corrections. Each kind of mistake was then searched for in the whole Bible, which
    corrected about 3,400 more.
  - Rules that a program can check are now in the pairs test, such as "your" before a hand, and 's only from 的 or 之.
- **The same phrase in two verses:** a program found every run of three or more Chinese words that had different English in
  different verses. Each was either given a reason (another meaning, or the grammar) or corrected: about 5,700 corrections.
  Neither reading had caught these, because each verse looked right on its own. John 3:14 had 怎樣…照樣 as "how", and other
  verses had "just as".
- **Meaning:** every pair was looked up in [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) and in
  its own verse of the BSB. The 5,659 different pairs that neither one backs up were read one by one, the doubtful
  ones in their verses.
- **Form:** every Chinese word whose English came in more than one form ("dismay" and "dismayed") was listed, and
  brought to one form unless the meaning differs.
- **Splits:** every word that was whole in one verse and divided in another was brought to one split, unless the meaning
  differs. A second list, of words that a split cuts in two, was read too.
- **One English word:** every Chinese word with more than one English word was read, and true synonyms were brought to
  one.
- **Spelling:** every English word was looked up in CMUdict, and the 440 or so it lacks were read one by one. This caught
  words that don't exist, such as "arounds".
- **Sound:** see [Pronunciation checks](#pronunciation-checks).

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
- **Doctrinal entries** also go on the key-term list.

**People:**

- **A bilingual member** reviews a random sample of verses plus the review queue. With no errors in 300
  random verses, the true error rate is under about 1% at 95% confidence (the rule of three, 3/300).
- **The maintainer** approved the key-term list (2026-12-22), and approves the chapter note, the picker labels and other
  UI wording. The note says how the page is made, not what the church believes, so it doesn't need the pastor
  (2026-12-27).

## Plan

1. **Pilot, the Gospel of John, with no app code:**
   - the pairs for all 21 chapters, made by Claude, with the checks and the draft key-term list;
   - the Simplified data;
   - the pronunciation checks, then the audio and timings for all of John, made in one unattended run;
   - a review sheet for the bilingual reader;
   - the review list of judgment calls, gone through one by one, with the affected verses regenerated.
   - **Exit:** the maintainer has listened to it and approved the note and the key terms, and the
     reviewer's error rate is acceptable. The rest of the Bible waits for this.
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
    "killed");
  - the English verse is a little slower, at 0.70; the pairs stay at 0.75;
  - pronouns after a verb or preposition are "me", "him", "her", "us" and "them", replacing the basic-form
    rule of 2026-12-21;
  - Joab is said "JOE-AB", with both parts strong;
  - copying mistakes found in the CUV text are corrected in the app too (#979), and the translators' note in
    John 20:27 is removed. On 2026-12-30 the maintainer chose strictly the 1919 words for Genesis 40:7 and 47:19 and
    2 Chronicles 1:17, and made that note a footnote. The recording still says the later words in those three verses
    (see [What the checks couldn't settle](../../scripts/word-by-word/TO_CHECK.md#three-verses-to-record-again)).
- **2026-12-24, after listening to Romans 13 and 16 in the second recording (maintainer):**
  - 的 always joins the word before it, and the other supporting characters join the word they lean on. "That" for
    的, "which" for 所, "take" for 把 and "is it?" for 麼 are gone. Chinese and English standards were compared first
    (see [Supporting characters](#supporting-characters));
  - 永 is "eternal", and 一句話 in Romans 13:9 is "one saying";
  - verbs stay in dictionary form ([Tense](#tense));
  - every word is checked, not only those a listener reports. The checks are listed under
    [Checks and review](#checks-and-review);
  - the order of work is research, this document, the recording, the automatic checks, then the maintainer's
    listening and the upload. What the checks can't settle is listed in
    [TO_CHECK.md](../../scripts/word-by-word/TO_CHECK.md).
- **2026-12-31 (maintainer):** the word-by-word editions play only their own recording. Their audio settings no longer
  offer the CUV's Mandarin and Cantonese ([#1012](https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/issues/1012)).

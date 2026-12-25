# Rules for the word pairs

The rules the pairs in [pairs/](pairs/) were made by (#935). Follow them when you correct a pair, so the same Chinese
word keeps the same English across the Bible. Fixed English for faith terms, and the list of grammar words, is in
[key-terms.json](key-terms.json). `null` in these rules marks a grammar word, which rule 7 then joins or translates. "The BSB" is the Berean Standard Bible, the edition's English verse. "Review entry" marks a choice worth a second opinion: when you change a pair by hand, say so
in the pull request.

1. **Vocabulary, literal first.** The English is what the Chinese word itself means in this verse, in **dictionary
   form**. 一切 is "all", not "everyone"; 得 is "receive", not "have". Use the BSB only to break ties between two
   equally literal words.
   - **Verbs are bare:** "love", not "loved" or "loves".
   - **Nouns are singular, also after a number:** 三日 is "three" + "day", 七次 is "seven" + "time". They are plural
     only when the Chinese word itself means many (words ending in 們, 列祖 "ancestors", 兒女 "children", 父母 "parents",
     婦女 "women", 世世代代 "all generations", 年日 "days", 歲月 "years"), or when English has only the plural in that
     sense: "wages", "scales" (天平), "possessions", "firstfruits", "aloes".
   - **States have no "be":** 謹慎 "careful", 堅固 "strong", 平靜 "calm". A passive keeps it: 被殺 "be killed". So
     does 得以 "be able to".
   - **A feeling is told from the side of the one who feels it:** 驚惶 "dismayed", 驚奇 "astonished", 飽足 "satisfied", not
     "dismay" or "satisfy". The same goes for a verb with no object: 應驗 "be fulfilled", 敗 "be defeated", 熄滅
     "go out". With an object it is "fulfill", "defeat", "extinguish".
2. **Split descriptive compounds; keep real words whole.**
   - Split: 世人 → 世 "world" + 人 "people"; 永生 → 永 "eternal" + 生 "life"; 獨生子 → 獨生 "only" + 子 "son".
   - Keep whole: words of their own, such as 鼻孔 "nostril" (not "nose hole"), 東西 "thing", 滅亡 "perish",
     起初 "beginning", 門徒 "disciple".
   - Never split off a part that would lose its meaning: 獨生 stays together, because 獨 "alone" + 生 "born"
     would mislead.
   - **A word is split the same way in every verse,** unless its meaning changes. These were settled over the whole
     Bible (2026-12-24):
     - **Split:** trees and woods (棕 "palm" + 樹 "tree", 香柏 "cedar" + 木 "wood"; but 葡萄樹 "vine", 樹木 "tree"); young
       animals (公牛 "bull" + 犢 "calf", 山羊 "goat" + 羔 "young"); 眾 "all" + 人 "people"; 城 "city" + 牆 "wall"; 列 or 諸
       "all" + 王 "king"; a verb + 給, 與 or 於 "to".
     - **Whole:** 公 or 母 + an animal when English has one word (公牛 "bull", 母獅 "lioness"); 賜給 and 送給 "give", 交給 "hand
       over", 供給 "supply"; fractions (十分之一 "one tenth"); words with "un-" (不義 "unrighteousness", 不潔淨 "unclean");
       不 + 能, 可, 得, 敢, 肯, 許, 容 or 再 (不能 "cannot", 不可 "must not", 不再 "no longer"), also after 永, 斷, 決, 萬, 總 or 並.
3. **One word, one English where possible.**
   - Pronouns take the English form their place in the sentence needs (maintainer, 2026-12-23): 我 "I"/"me", 他 "he"/"him" (or she/her),
     我們 "we"/"us", 他們 "they"/"them"; 你 and 你們 "you". After a verb or preposition it is me/him/her/us/them.
   - **The same word keeps the same English in every verse.** Of several words that mean the same, use the one the pairs
     already use most: 高興 is always "glad", never "happy" in one book and "delighted" in another. A key term (rule 9) wins
     over this.
   - **The English changes only where the meaning or the grammar does:** 地 "land"/"earth"/"ground"; 聽 "hear"/"listen";
     披 "put on" but 披著 "wearing"; 撒 "sow" seed, "scatter" people and "cast" a net; 廢 "abolish" a law and "depose" a
     king; 論 "about" before what is discussed, "speak about" as the verb. The same goes for a noun and its verb: 恐嚇
     "threat"/"threaten". Add a review entry the first time.
   - The reading can depend on the English (撒 "cast" a net is sā, otherwise sǎ), so check the pinyin of a verse whose
     English you change.
   - **人 goes by number:** "person" when it means one person (有一個人 → 人 "person"), "people" when it means many
     (世人 → 世 "world" + 人 "people", 眾人). 人子 stays whole: "Son of Man".
4. **1919 usage.** The verse's meaning wins over today's meaning.
   - 他 also means "she" or "it" in 1919; use "she"/"it" when that is the meaning. Wisdom spoken of as a woman (Proverbs 1–9) is "she", as in the BSB.
   - 叫 often means "so that", and 將 often only marks the object (null).
   - 那 is often 哪 ("where?/which?"), and the English follows the meaning ("where").
5. **Connecting words get English** that fits the verse: 甚至 "so much that", 反 "instead", 因為 "because",
   叫 (as "so that") "so that", 就 "then", 也 "also", 卻 "but", 並 "and", 都 "all".
   **Never two negatives in a row:**
   - 斷, 決, 總, 永 or 萬 with a lone 不 is one unit, "never": 決不 "never".
   - Before a longer negative (不可, 不能, 沒有) the first word is its own unit: "absolutely" (斷, 決, 萬, 絕, 斷乎),
     "at all" (總), "forever" (永).
   - 並 with 不, 沒有, 非 or 不是 is one unit, "not at all", when the negative only means "not". Otherwise 並 is "at all".
6. **Direction words after a verb get English when English has a word for them:** 出 "out", 進 "in", 上 "up",
   下 "down", 回 "back" (走出 → 走 "walk" + 出 "out"). 來 is "come" and 去 is "go". 那裡 is "there" and 這裡 "here",
   also after a person (耶穌那裡 → 耶穌 "Jesus" + 那裡 "there").
   - **As the clause's own verb** they are verbs: 上 "go up", 下 "go down", 出 "go out", 進 "enter", 回 "return", 過 "cross".
     With 來 or 去 the English says which way: 進來 "come in" and 進去 "go in", 回來 "come back" and 回去 "go back".
     出 before a place is "leave" (出埃及).
   - 下車, 下驢 and 下船 are "get off".
   - **向 and 往** are "to", for people and for places. They are "toward" only before a direction (前, 上, 東, …), or for a face,
     eye or hand turned that way. 向 is "against" for sin, anger or war, and "from" after asking or taking. 往 with no other
     verb is "go to".
7. **Supporting characters** (`grammar_words` in key-terms.json) join the word they lean on, and the English is for the
   two together (maintainer, 2026-12-24). Never join across a punctuation mark. Nothing is left without English.
   - **Join the word before:**
     - 的 and 之. An owner takes 's or "my", "your", "his", "their" (神的 "God's", 你們的 "your", 列國的 "nations'"), also
       at the end of a longer phrase: 永生神的命 → 神的 "God's". An owner is a person, group, country or
       thing that has, made, said or did what follows, is related to it, or has it as a part (城的門 "city's"). Otherwise 的
       adds nothing: describing words (聖潔的 "holy", 一切的 "all"), materials (金的 "gold"), directions and times (東邊的
       "east"), and the object of a verb (敬畏神的人 → 神的 "God", 信他的 → 他的 "him"). If unsure, add nothing.
     - 了 makes the verb past: 殺了 "killed", 去了 "went". The verb stays as it is after "will", "must", "can" or "not"
       (必死了 → 死了 "die"). After any other word it adds nothing: 滿了 "full", 罪了 "sin".
     - 著 makes the verb "-ing": 站著 "standing"; but 寫著 "written", 拴著 "tied" for a state left behind.
     - 過 makes the verb "seen", "eaten": 見過 "seen".
     - 地, and 的 used like it, add nothing: 暗暗地 "secretly".
     - 得 before a result adds nothing: 病得 "sick". 得住 and 得穩 after 站 are one word, "firm". 不得 is "cannot".
     - 麼 and 嗎 add a question mark: 平安麼 "peace?". So does 呢 at the end of a question; elsewhere it adds nothing.
     - 罷 and 啦 add nothing, and 了罷 is a command, not the past: 住了罷 "stop". 阿 and 哪 add nothing either, but a name called on is "O" when the BSB says it: 神阿 "O God".
     - 來 and 去 after a direction: alone, the two are "come out", "go up", "come back"; after a verb, only the direction
       (領出來 → 出來 "out"). With 了 they are past: 出去了 "went out". After a verb they join it: 拿來 "bring", 拿去 "take away", 擄去 "capture". 前來 is "come forward". So does the 來 of
       出…來 (伸出手來 → 手來 "hand"). As verbs of their own they are "come" and "go".
     - 者 after one describing word: 聖者 "Holy One", 惡者 "evil one", 死者 "dead person". After a longer phrase, "one".
   - **Join the word after:**
     - 所 and its verb are the verb's past participle: 所愛的 "loved", 所行 "done". Before another word 所 adds nothing:
       所要 "will", 所有 "have".
     - 被 and its verb are "be …": 被殺 "be killed". Before the one who does it, 被 is "by": 被 "by" + 人 "people".
     - 把, and 將 used like it, add nothing to their object: 將他的 "his". 將 before a verb is "will".
   - Words with an English word of their own stay apart: 就 "then", 也 "also", 在 "in", 從 "from", 和 "and", 不 "not".
   - A joined word keeps the separate words as a third item: `["神的", "God's", [["神", "God"], ["的", null]]]`. The pinyin
     and the reading of the whole verse go by those.
8. **Names** are spelled as in the BSB and kept as one unit: 彼得 "Peter", 拿撒勒 "Nazareth", 亞伯拉罕 "Abraham".
   - When the BSB spells a person or place differently, or the CUV and the BSB list names in a different order,
     match the names by meaning and position.
   - If you can't match a name, use the BSB-style spelling of the Chinese sound and add a review entry.
   - When the BSB has a different name altogether (it followed another ancient text: 比但 is Bedan where the BSB
     says Barak; 巴力比利土 is Baal-berith where it says El-berith), use the name the Chinese has, in its usual
     English spelling, with a review entry. Never pair a Chinese name with another person's or place's name.
9. **Key terms** in key-terms.json are fixed: use exactly that English, choosing among the listed options by meaning.
   耶和華 is always "Jehovah", never "LORD". 主耶和華 = 主 "Lord" + 耶和華 "Jehovah".
10. **Numbers** are words, one unit per number: 三十八 "thirty-eight", 四萬六千五百 "forty-six thousand five
    hundred"; 第三 "third".
11. **Idioms and set phrases** that mean something different from their parts stay whole with their real meaning,
    for example 不至 "will not" in John 3:16. If unsure, split them and add a review entry.
12. **Measure words** (人 is not one: 三百一十八人 = 三百一十八 "three hundred eighteen" + 人 "people"): a number or demonstrative plus its measure word is one unit: 一個 "one", 兩個 "two",
    六口 "six", 這個 "this", 那條 "that". 個 with no number before it joins the word before it: 是個 "be a". A measure word
    with a meaning of its own stays apart: 七 "seven" + 日 "day". 幾 is "a few" ("few" after 這), and 一點 is "a little",
    or "at all" with a negative. 句 never stands alone: 一句話 "one word", or "one saying"
    where a whole saying is meant (Romans 13:9); 這句話 "this saying"; 一句 "one word". A measure word for a group, a container
    or a part gives its meaning too: 一捆 "one bundle", 三群 "three flocks", 這瓶 "this flask"; one that only counts
    doesn't: 一把 before a sword is "one".
13. **Possessives by meaning:**
    - With no 的: 我父 → 我 "my".
    - Before a noun: 我的/你的/他的 are "my"/"your"/"his".
    - Standing alone: "mine"/"yours"/"his".
    - Closing a phrase that acts on the person: "me"/"you"/"him" (愛我的人 → 我的 "me").
    - The same goes for every pronoun (我們的 "our"/"ours").
14. **Faith words that English says in one word stay whole with that word:** 釘十字架 "crucify", 成聖 and 分別為聖
    "sanctify", 得救 "be saved", 受洗 "be baptized", 作見證 "testify" (見證 alone is "testimony" as a noun and
    "testify" as a verb), 常在 "remain", 受割禮 "be circumcised" (割禮 alone "circumcision").
    When a word sits inside one of these (受了洗, 領了洗, 作了見證, 受過割禮, 釘他十字架), split it into its
    parts: 受 "receive" + 了 null + 洗 "baptism"; 作 "give" + 了 null + 見證 "testimony"; 受 "receive" + 過 null +
    割禮 "circumcision".
    蒙 before a verb makes one passive English verb, kept whole: 蒙赦免 "be forgiven", 蒙悅納 "be accepted";
    蒙 before a noun is "receive" (蒙/receive 恩/grace).
15. **A verb plus its result ending stays whole as one English verb:** 找著 "find", 找不著 "cannot find",
    看不見 "cannot see", 得不著 "cannot receive", 得著 "receive" (like 聽見 "hear" and 看見 "see").
    **Doubled words are one unit:** 看看 "look", 搖一搖 "wave", 察看察看 "examine", 一個一個 "one by one",
    兩個兩個 "two by two", 天天 "daily". A phrase called out twice isn't doubled: 去罷去罷 is "go", "go".
16. **就是 by meaning, kept plain:** "be" when it links (從肉身生的、就是肉身), "that is" when it explains, "even" when
    it means even. Never "be exactly".
17. **Clock times** are the Chinese clock time, not the BSB's count of hours: 申正 "four o'clock", 午正 "noon",
    未時 "one o'clock".
18. **Units take the nearest English word,** keeping the CUV's number, and the number and the unit are two pairs
    (a unit is a measure word with a meaning of its own, rule 12): 六 "six" + 里 "mile", 三十 "thirty" + 兩 "ounce",
    一 "one" + 肘 "cubit"; 斤 "pound". Bible units that English has its own Bible word for use that word: 肘 "cubit", 舍客勒 "shekel",
    他連得 "talent", 伊法 "ephah", 欣 "hin", 俄梅珥 "omer", 賀梅珥 "homer", 細亞 "seah", 季納 "drachma",
    得拿利 "denarius". Each unit's first use in the book gets a review entry.
    Ages work the same way: 一 "one" + 歲 "year old", 五十 "fifty" + 歲 "years old". For the
    length of a whole life 歲 is "year" (共活了九百三十歲).
    These words always stay apart from a number: 人, 日, 年, 歲, 處, 次, 倍, 代, 家, 族 (三百一十八 "three hundred eighteen" +
   人 "people").
   Counts of times too: 七 "seven" + 次 "time", 第二 "second" + 次 "time" (never merged into "twice").
    Dates are ordinal, lengths of time cardinal: 二月 "second month", 十四 "fourteenth" + 日 "day", 二十年 (the 20th
    year of a reign) "twentieth" + 年 "year", 正月 "first month", 初一 "first"; but 三日 is "three" + "day" and 一月
    "one" + "month" when they measure how long.
19. **神蹟 is "miracle"**, not the BSB's "sign".
20. **主** is "Lord" for God and Jesus. For a human: "master" when the person really is the speaker's lord, king
    or owner, whether spoken to or about (我主我王 to the king, a servant to David, 你們的主掃羅; 主人 is "master"
    whole); "sir" when the speaker is only being polite to someone who isn't their lord (Hannah to Eli; John 4:11,
    5:7, 9:36); "ruler" for the lord of a land. Add a review entry only when it isn't clear which one fits.
21. **罪** is "sin", except "crime" where it is a court charge (Pilate in John 18:38). Each "crime" gets a review
    entry.
22. **門 by meaning:** "gate" for sheepfolds, courtyards and city gates; "door" for house and room doors.
23. **Place names made of meaning words are split:** 髑髏 skull + 地 place, 橄欖 olive + 山 mountain,
    加利利 Galilee + 海 sea, 汲淪 Kidron + 溪 brook, 約但 Jordan + 河 river. Names spelled out in sound stay whole.
24. **Name + 人** is one unit when English has a word for the people, which includes every Old Testament people the
    BSB names with -ite/-ian/-ean (maintainer, 2026-12-22): 猶太人 "Jew", 以色列人 "Israelite", 撒瑪利亞人 "Samaritan",
    埃及人 "Egyptian", 利未人 "Levite", 非利士人 "Philistine", 迦南人 "Canaanite", 耶布斯人 "Jebusite",
    亞摩利人 "Amorite", 米甸人 "Midianite", 羅馬人 "Roman". Use the singular of the BSB's word. Split it when the
    BSB has no such word (伯賽大 Bethsaida + 人 person/people), and when one person is marked by home town
    (波斯拉人 = 波斯拉 Bozrah + 人 person, BSB "from Bozrah"). A name + 族 (clan) works the same way: 亞書利族
    "Asshurite" when the BSB has such a word.
    **The test is** [bsb-peoples.txt](bsb-peoples.txt): every -ite/-ian/-ean/-ine word the BSB uses anywhere, in the
    singular. If the word is on that list (or is Jew, Samaritan, Roman, Greek), the name + 人/族 is one unit with it,
    in every verse, even where this verse's BSB says "men of Ephraim" or "the Bethlehemite" is a home town.
    If it isn't on the list, split it. Never decide this verse by verse.
    One exception: 猶大人 is "Jew" wherever the BSB verse says Jew/Jews (Ezra, Nehemiah, Esther, the later
    prophets), and "Judahite" for the tribe and kingdom of Judah before the exile.
25. **By meaning, not one fixed word:**
    - 天: "heaven"/"sky"/"day"/"weather".
    - 榮耀: "glory" (noun) / "glorify" (verb).
    - 復活: "resurrection" / "rise" / "raise".
    - 叫: "so that"/"make"/"call"/"tell".
    - 生: "born"/"give birth"/"life", and in a genealogy (甲生乙) "fathered"; "give birth" when the mother is meant.
    - 要: "will"/"must"/"want", and "let" in a command like 要有光 "let there be light".
26. **Offerings are whole church terms:** 燔祭 "burnt offering", 素祭 "grain offering", 平安祭 "peace offering",
    贖罪祭 "sin offering", 贖愆祭 "guilt offering", 搖祭 "wave offering", 舉祭 "heave offering", 奠祭 "drink
    offering", 感謝祭 "thanks offering", 承接聖職的祭 = 承接聖職 "ordination" + 的 null + 祭 "offering".
    祭 alone is "offering"/"sacrifice"; an offering name + 牲 is the offering + 牲 "animal"; 贖罪 alone is
    "atone"; 贖 alone is "redeem" (or "atone" in the sacrifice laws).
27. **Tabernacle words:**
    - 會幕 = 會 "meeting" + 幕 "tent".
    - 帳幕 is "tabernacle" when it is God's dwelling (with a review entry) and "tent" otherwise.
    - 約櫃 = 約 "covenant" + 櫃 "ark".
    - 施恩座 "mercy seat" stays whole.
    - 聖所 = 聖 "holy" + 所 "place"; 至聖所 = 至 "most" + 聖 "holy" + 所 "place".
28. **外邦人 is "Gentile"** (one unit, like 猶太人); 外邦 alone is "nation", and "foreign" before a noun (外邦 foreign +
    神 god, 外邦 foreign + 女子 woman).
29. **萬軍之耶和華** = 萬軍 "armies" + 之 (null) + 耶和華 "Jehovah".
30. **慈愛** = 慈 "kind" + 愛 "love".
31. **陰間** is "Sheol" in the Old Testament and "Hades" in the New.
32. **Officers stay whole:** 百夫長 "centurion", 千夫長 "commander", 五十夫長 "captain of fifty".
33. **酵 is "yeast"** (無酵餅 = 無 no + 酵 yeast + 餅 bread). Feast names stay whole (除酵節 "Feast of Unleavened
    Bread").
34. **Idol-worship words are literal:** 邱壇 = 邱 hill + 壇 altar; 木偶 = 木 wood + 偶 idol; 柱像 = 柱 pillar +
    像 image.
35. **Psalm titles** are headings in the data, not verse text: they get no pairs. 細拉 is "Selah".
36. **Place frames, as in John:** 在 is "in"/"on"/"at" by meaning, and the place word after the noun gets its own
    English (在/in 黑暗/darkness 裡/inside; 在/on 地/earth 上/on). Before a person: 在/at … 面前/before
    (在/at 耶和華/Jehovah 面前/before).
    - **上** is "on" (書上, 頭上, 其上), but "above" in 天上 and 在上.
    - **下** is "under" (天下, 山下), but "below" in 地下.
    - **中, 裡, 內 and 之中** are "among" after people, animals or a group, and "inside" after anything else. "Middle" is only
      for a real center. After a length of time 內 is "within".
    - **外** is "outside", and 之外 is "besides" unless it names a place. 後 for a family's later members is "offspring".
    - A place word that is a unit of its own never takes 's.
37. **Words built on 罪 are words of their own,** with their own English (key terms): 罪孽 "iniquity", 過犯
    "transgression", 罪過 "offense"; 罪 alone is "sin".
38. **見上節** ("see the verse above": the CUV merged this verse into the one before) is always exactly
    [["見","see"],["上","above"],["節","verse"]], with no review entry. The audio reads only its English.

## Checks after a change

- `npx jest test/word-by-word-pairs.test.ts` checks that the pairs of every verse join back into the CUV text, and that
  every word has usable English. It doesn't check the key terms or these rules.
- Look up each new English word in a dictionary. Endings added by a script made "arounds" and "rebuilded" (2026-12-24).
- Look for a word of the CUV that the split cuts in two. 乏倦 "weary" was once 乏 "weary" + 倦 "tired".

## Characters with two readings

The recordings follow the app's pinyin, corrected by [sounds/zh-readings.json](sounds/zh-readings.json). The pair often
settles the reading: 為 is wéi when its English is "as" and wèi when it's "for" (`by_meaning`), and a word such as 行為
has one reading everywhere (`by_word`). [readings.py](readings.py) lists the steps, in order. Where the table can't
tell, the verse has an entry under `readings` in its book's file: `i` is the character's place among the verse's Chinese
characters, counting from 0. How the readings were checked is in the
[design](../../docs/feature_designs/word_by_word_english.md#pronunciation-checks). The common ones:

| Character | First reading | Second reading |
|---|---|---|
| 長 | zhǎng: chief, elder, grow | cháng: long, length, forever |
| 為 | wèi: for, because of, why (為何) | wéi: be, become, act as, regard as (以為, 成為, 作為, 為人 "conduct") |
| 行 | háng: row, line | xíng: walk, do, act |
| 當 | dāng: should, when, face, be equal to | dàng: treat as, regard as (當作), pledge (當頭) |
| 倒 | dǎo: fall, collapse (傾倒 = collapse) | dào: pour out (傾倒 = pour), upside down, instead |
| 將 | jiāng: object marker, will, about to | jiàng: general, commander |
| 都 | dōu: all | dū: capital city (京都, 王都 "royal city") |
| 了 | liǎo: end, finish (末了, 算不了) | le: everywhere else |
| 好 | hǎo: good | hào: like, love to (好管閒事) |
| 種 | zhǒng: seed, kind | zhòng: plant (verb) |
| 中 | zhōng: middle, among | zhòng: hit, be struck (中箭) |
| 重 | zhòng: heavy, important | chóng: again, a layer (重生 "born again") |
| 處 | chù: place | chǔ: dwell, treat, deal with |
| 曲 | qū: crooked, bend | qǔ: song, tune |
| 把 | bǎ: object marker, handful | bà: handle, hilt (刀把) |
| 膏 | gāo: oil, ointment (膏油, 受膏) | gào: anoint, as a verb |
| 難 | nán: hard | nàn: trouble, disaster, and labor (產難) |
| 累 | lěi: burden, weigh down | lèi: tired |
| 結實 | jiē shí: bear fruit | jiē shi: strong |
| 釘 | dīng: a nail | dìng: to nail |
| 哪 | nǎ: which, where (哪裡) | na: calling out or closing a sentence (看哪, 主哪) |
| 當 + 日/夜/天/年 | dāng: back then (我當日傳給你們的, 1 Corinthians 11:23) | dàng: that same day, night or year, which the story has just told of |
| 子 | zǐ: son, child, person (女子) | zi: a noun's ending (鞍子) |
| 著 | zhe: an action going on (站著), a state (寫著) | zháo: the action worked or touched (找著, 摸著, 點著 "kindle"); zhuó in 附著 |

Some syllables are light: 個 after a number (一個 yí ge), 不 inside a "can't" word (看不見 kàn bu jiàn),
and the second syllable of everyday words such as 朋友 péng you and 明白 míng bai. In a name every syllable keeps its
tone: 亞們 Yà mén. 一 stays yī in counting and ordering words: 第一, 十一, 三分之一.

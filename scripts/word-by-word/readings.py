"""How each Chinese character of a verse is read (#935): the app's pinyin, corrected by sounds/zh-readings.json.

The app's pinyin library works from the text alone, so it misreads some characters with two readings. The pairs know
each word and its meaning in the verse, which settles nearly all of them. Later steps win over earlier ones:
1. app: pinyin-pro, as the app uses it;
2. words: phrases it gets wrong, where the characters are whole words of the verse or lie inside one;
3. by_traditional: characters whose Traditional form settles the reading (隻/只);
4. by_word: a whole pair word (行為 xíng wéi); "-" keeps the reading so far;
5. by_meaning: a pair word with this English (為 "as" is wéi, 為 "for" is wèi);
6. places: one place in one verse;
7. the verse's own readings in its pairs file.
Then 不 and 一 take the tone that the next character's reading calls for.
"""
import json
import os
import re
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
with open(os.path.join(HERE, "sounds", "zh-readings.json"), encoding="utf-8") as f:
    ZH = json.load(f)
BY_FIRST = {}  # the phrases by first character, longest first
for _w in sorted(ZH["words"], key=len, reverse=True):
    BY_FIRST.setdefault(_w[0], []).append(_w)
MEANINGS = {(word, en): reading for word, by in ZH["by_meaning"].items() for reading, ens in by.items() for en in ens}


def is_han(c):
    return "\u4e00" <= c <= "\u9fff" or "\u3400" <= c <= "\u4dbf"  # Extension A too: 䍁


def app_pinyin(texts):
    """The app's pinyin (pinyin-pro, from this repository's node_modules), a syllable per Han character."""
    js = ("const {pinyin,customPinyin}=require('pinyin-pro');customPinyin({参孙:'shēn sūn'});"  # as BiblePinyinService.ts
          "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{"
          "const t=JSON.parse(d);console.log(JSON.stringify(t.map(x=>pinyin(x,{toneType:'num',type:'array'}))))})")
    # pinyin-pro doesn't know 䍁, the Simplified form of 繸.
    out = subprocess.run(["node", "-e", js], input=json.dumps([t.replace("䍁", "繸") for t in texts]),
                         capture_output=True, text=True, cwd=REPO, check=True).stdout
    return [[e for e in verse if re.fullmatch(r"[a-zü]+[0-5]", e)] for verse in json.loads(out)]


def _breaks(text):
    """The places, counted in Han characters, where the verse has a punctuation mark."""
    out, n = set(), 0
    for c in text:
        if is_han(c):
            n += 1
        elif not c.isspace():
            out.add(n)
    return out


def _put(out, i, reading):
    for j, syllable in enumerate(reading.split()):
        if syllable != "-":
            out[i + j] = syllable


def _apply_words(han, out, ends, breaks):
    """ends: where each pair word ends. A phrase must not cross a mark, or take part of a word and its neighbour."""
    i, by_word = 0, set()
    while i < len(han):
        for w in BY_FIRST.get(han[i], ()):
            j = i + len(w)
            if not han.startswith(w, i) or any(i < b < j for b in breaks):
                continue
            if not any(i < b < j for b in ends) or (i in ends and j in ends):
                _put(out, i, ZH["words"][w])
                by_word.update(range(i, j))
                i = j
                break
        else:
            i += 1
    suffix = ZH["neutral_suffix"]
    for i in range(1, len(han)):  # 金子 jīnzi: the noun ending is neutral
        if (han[i] == suffix["char"] and han[i - 1] in suffix["after"] and i not in by_word and i not in breaks
                and (i + 1 >= len(han) or han[i + 1] not in suffix["not_before"])):
            out[i] = out[i][:-1] + "0"


def _tone_of_bu_and_yi(han, app, out, breaks):
    """不 is bú and 一 is yí before a fourth tone. The app has done this; redo it where the next reading changed."""
    for i in range(len(han) - 1):
        if han[i] in "不一" and i + 1 not in breaks and out[i][-1] in "24":
            was, now = (r[i + 1][-1] == "4" for r in (app, out))
            if was != now and out[i + 1][-1] in "1234":
                out[i] = out[i][:-1] + ("2" if now else "4")


def verse_readings(book, ref, text, pairs, app, chosen=()):
    """A verse's syllables. text: Simplified; pairs: [(Traditional word, English or None)]; app: its app_pinyin;
    chosen: the verse's own readings, [{"i", "pinyin", …}]."""
    han = "".join(filter(is_han, text))
    traditional = "".join(zh for zh, _ in pairs)
    assert len(app) == len(han) == len(traditional), (book, ref, len(app), len(han), len(traditional))
    out, breaks, ends = list(app), _breaks(text), {0}
    at = 0
    for zh, _ in pairs:
        at += len(zh)
        ends.add(at)
    _apply_words(han, out, ends, breaks)
    for i, c in enumerate(traditional):
        r = ZH["by_traditional"].get(c)
        if r and not (out[i][:-1] == r[:-1] and out[i][-1] in "05"):  # a neutral tone already chosen stays
            out[i] = r
    at = 0
    for zh, en in pairs:
        for r in (ZH["by_word"].get(zh), MEANINGS.get((zh, en))):
            if r:
                _put(out, at, r)
        at += len(zh)
    for where, word, nth, reading in ZH["places"].get(book, []):
        if where == ref:
            i = -1
            for _ in range(nth):
                i = han.find(word, i + 1)
            assert i >= 0, (book, ref, word, nth)
            _put(out, i, reading)
    for c in chosen:
        out[c["i"]] = c["pinyin"]
    out = [re.sub("5$", "0", r) for r in out]  # the neutral tone is 0 here
    _tone_of_bu_and_yi(han, app, out, breaks)
    return out

"""Give the app's pinyin the readings of the word-by-word recordings (#935).

    python3 make_app_pinyin.py    # about a minute; needs only Python 3 and `npm ci`

The app's pinyin library works from the text alone, so it misreads some characters with two readings (為 as wèi in
行為). The recordings settle them with each word's meaning (readings.py). For every character the library misreads
somewhere in the Chinese Union Version, this writes:
- services/BiblePinyinFixes.json, the shortest contexts that settle its reading. "行_" is the character after 行, "|"
  is a punctuation mark or the end of a line, and "_" alone is everywhere else. BiblePinyinService.ts applies them;
- test/fixtures/bible-pinyin.json, a hash of each book's readings. test/cuv-1919-text.test.ts checks that the app
  shows exactly these, in both scripts.
Run it again after changing pairs/, sounds/zh-readings.json or the Bible text.
"""
import collections
import hashlib
import heapq
import json
import os
import subprocess

from readings import HERE, REPO, app_pinyin, is_han, verse_readings

BEFORE, AFTER = 5, 5  # how many characters a context may reach, as in BiblePinyinService.ts
# The library's pinyin, line by line as BiblePinyinService.ts shows it: [[character or "|", syllable or ""], …].
SHOWN = r"""
const { customPinyin, pinyin } = require('pinyin-pro');
const { Converter } = require('opencc-js/t2cn');
const { phrases } = require('./services/BibleSimplifiedFixes.json');
customPinyin({ 参孙: 'shēn sūn', '𫈟': 'chén', '䍁': 'suì' });
const convert = Converter({ from: 'tw', to: 'cn' });
const simplified = (text) => phrases.reduce((t, [from, to]) => t.split(from).join(to), convert(text));
const line = (text) =>
  pinyin(simplified(text), { toneType: 'symbol', nonZh: 'spaced', type: 'all' }).flatMap((c) =>
    c.isZh ? [[c.origin, c.result]] : /\p{P}/u.test(c.origin) ? [['|', '']] : []);
let input = '';
process.stdin.on('data', (d) => (input += d)).on('end', () =>
  process.stdout.write(JSON.stringify(JSON.parse(input).map((parts) => parts.flatMap((p) => p.split('\n').map(line))))));
"""


def tone_marks(syllable):
    """wei2 as wéi."""
    s, tone = syllable[:-1], int(syllable[-1])
    if tone == 0:
        return s
    at = next((s.index(v) for v in "ae" if v in s), s.index("o") if "ou" in s else max(map(s.rfind, "iouü")))
    return s[:at] + dict(zip("aeiouü", ("āáǎà", "ēéěè", "īíǐì", "ōóǒò", "ūúǔù", "ǖǘǚǜ")))[s[at]][tone - 1] + s[at + 1:]


def bible(script):
    """[(book, verse, its text parts)]"""
    folder, out = os.path.join(REPO, "assets", "bible", "cuv1919", script), []
    for book in json.load(open(os.path.join(folder, "books.biblejson"), encoding="utf-8")):
        name = book["id"].lower()
        contents = json.load(open(os.path.join(folder, f"{name}.biblejson"), encoding="utf-8"))["contents"]
        out += [(name, f"{c}:{v}", [p for p in parts if isinstance(p, str)])
                for c, chapter in enumerate(contents) for v, parts in enumerate(chapter) if parts]
    return out


def recorded(verses):
    """Each verse's syllables in the recordings."""
    pairs, out = {}, []
    texts = ["".join(parts).replace("\u3000", "") for _, _, parts in verses]
    for (book, ref, _), text, app in zip(verses, texts, app_pinyin(texts)):
        if book not in pairs:
            pairs[book] = json.load(open(os.path.join(HERE, "pairs", f"{book}.json"), encoding="utf-8"))
        # A joined word (神的) is read as its separate words (神, 的).
        words = [w for pair in pairs[book]["verses"][ref] for w in (pair[2] if len(pair) > 2 else [pair])]
        out.append([tone_marks(s) for s in verse_readings(book, ref, text, words, app,
                                                          pairs[book]["readings"].get(ref, ()))])
    return out


def contexts(line, at):
    """The contexts around a character of the line, itself written "_"."""
    return {line[at - b:at] + "_" + line[at + 1:at + a + 1]
            for b in range(min(BEFORE, at) + 1) for a in range(min(AFTER, len(line) - at - 1) + 1) if a + b}


def settle(places, usual):
    """The fewest short contexts that give every place its reading. places: [(contexts, the library's, the right one)];
    usual: the reading where no context fits, or None for the library's."""
    wrong = {i for i, (_, shown, right) in enumerate(places) if (usual or shown) != right}
    fits = collections.defaultdict(set)
    for i in wrong:
        for context in places[i][0]:
            fits[context].add(i)
    readings = collections.defaultdict(set)
    for around, _, right in places:
        for context in around & fits.keys():
            readings[context].add(right)
    # Take the context that settles the most places left, the shortest first; it must be right wherever it occurs.
    heap = [(-len(fits[c]), len(c), c) for c in fits if len(readings[c]) == 1]
    heapq.heapify(heap)
    chosen = {"_": usual} if usual else {}
    while wrong and heap:
        n, size, context = heapq.heappop(heap)
        now = len(fits[context] & wrong)
        if now == -n:
            chosen[context] = next(iter(readings[context]))
            wrong -= fits[context]
        elif now:
            heapq.heappush(heap, (-now, size, context))
    return chosen, wrong


def main():
    verses = {script: bible(script) for script in ("hant", "hans")}
    right = recorded(verses["hans"])
    places, hashes = collections.defaultdict(list), collections.defaultdict(hashlib.sha256)
    for (book, _, _), syllables in zip(verses["hans"], right):
        hashes[book].update((" ".join(syllables) + "\n").encode())
    for script in verses:
        shown = json.loads(subprocess.run(["node", "-e", SHOWN], input=json.dumps([p for _, _, p in verses[script]]),
                                          capture_output=True, text=True, cwd=REPO, check=True).stdout)
        for (book, ref, _), lines, syllables in zip(verses[script], shown, right):
            left = iter(syllables)
            for characters in lines:
                line = "|" + "".join(c for c, _ in characters) + "|"
                while "||" in line:
                    line = line.replace("||", "|")
                library = iter(s for _, s in characters if s)
                for at, c in enumerate(line):
                    if c != "|":
                        places[c].append((line, at, next(library), next(left), f"{script} {book} {ref}"))
            assert next(left, None) is None, (script, book, ref)
    fixes, unsettled, misread, total = {}, [], 0, 0
    for c, found in sorted(places.items()):
        total += len(found)
        misread += sum(shown != want for _, _, shown, want, _ in found)
        if all(shown == want for _, _, shown, want, _ in found):
            continue
        around = [(contexts(line, at), shown, want) for line, at, shown, want, _ in found]
        usual = [r for r, _ in collections.Counter(want for *_, want in around).most_common(2)]
        chosen, wrong = min((settle(around, u) for u in [None, *usual]), key=lambda s: (len(s[1]), len(s[0])))
        unsettled += [(found[i][4], c, found[i][0], found[i][3]) for i in wrong]
        by_reading = collections.defaultdict(list)
        for context, reading in sorted(chosen.items(), key=lambda x: (len(x[0]), x[0])):
            by_reading[reading].append(context)
        fixes[c] = {reading: " ".join(found) for reading, found in by_reading.items()}
    assert not unsettled, unsettled
    dump = lambda x: json.dumps(x, ensure_ascii=False)
    with open(os.path.join(REPO, "services", "BiblePinyinFixes.json"), "w", encoding="utf-8") as f:
        f.write('{\n  "$comment": ' + dump("Readings that correct pinyin-pro in the Chinese Union Version, made by "
                "scripts/word-by-word/make_app_pinyin.py, which explains them. Don't edit by hand.")
                + ',\n  "characters": {\n' + ",\n".join(f"    {dump(c)}: {dump(r)}" for c, r in fixes.items()) + "\n  }\n}\n")
    with open(os.path.join(REPO, "test", "fixtures", "bible-pinyin.json"), "w", encoding="utf-8") as f:
        f.write(json.dumps({book: h.hexdigest()[:16] for book, h in hashes.items()}, indent=2) + "\n")
    print(len(fixes), "characters,", sum(len(x.split()) for r in fixes.values() for x in r.values()),
          f"contexts, which correct {misread:,} of the {total:,} readings in the two scripts")


if __name__ == "__main__":
    main()

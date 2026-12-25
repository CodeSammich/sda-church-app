"""Hear the Chinese word clips as a listener would (#935). words.py uses it for a second opinion on every clip.

Whisper writes down a row of words, and each word's part of the text is compared with the word by its pinyin: 平安 written
as 平庵 is right, as 冰安 it isn't. A word it knows helps it guess, so a clip is heard twice, among other words each time.
The characters it chooses also tell the tone it heard: 起 qi3 written as 齐 qi2, twice, was said with the wrong tone.
"""
import itertools
import random
import re

import cn2an
import numpy as np
import torch
import torchaudio
from pypinyin import Style, pinyin
from transformers import WhisperForConditionalGeneration, WhisperProcessor

MODEL = "openai/whisper-large-v3-turbo"
RATE, GAP, ROW = 16000, 0.4, 20.0  # samples; seconds between two words, and of a row
RIGHT = 0.12  # the most a word may differ, for each of its syllables
INITIALS = ["zh", "ch", "sh", *"bpmfdtnlgkhjqxrzcsyw", ""]
CLOSE = [set(x.split()) for x in ("zh z", "ch c", "sh s", "n l", "j q", "zh j", "ch q", "sh x", "b p", "d t", "g k", "z c",
                                  "zh ch", "f h", "r l")]
SKIP = 0.9  # what a missing or an extra syllable costs


def _plain(syllable):
    return re.sub("[^a-zü]", "", syllable.replace("v", "ü"))


def _split(s):
    first = next(i for i in INITIALS if s.startswith(i))
    return first, s[len(first):]


def _apart(a, b):
    if a == b:
        return 0
    (i, f), (j, g) = _split(a), _split(b)
    first = 0 if i == j else 0.25 if any(i in c and j in c for c in CLOSE) else 0.5
    return first + (0 if f == g else 0.2 if f.rstrip("g") == g.rstrip("g") else 0.5)


def _number(digits):
    said = cn2an.an2cn(digits)
    return said[1:] if said.startswith("一十") else said


class Text:
    """What was written down, as Chinese characters with their readings."""
    known = {}
    # 二 and 两 are both written 2, and 不 and 一 change their tone before some words
    also = {**dict.fromkeys("二两兩", {("liang", 3), ("er", 4)}), "不": {("bu", 2)}, "一": {("yi", 2), ("yi", 4)}}

    def __init__(self, text):
        text = re.sub(r"(?<=\d)[,，](?=\d{3})", "", text)
        text = re.sub(r"\d{1,8}", lambda m: _number(m[0]), text)
        self.chars = [c for c in text if "\u3400" <= c <= "\u9fff"]

    @classmethod
    def readings(cls, c):
        """{(syllable, tone)}, with 0 for a light one"""
        if c not in cls.known:
            said = {re.fullmatch(r"(\D+)(\d?)", p).groups() for p in pinyin(c, style=Style.TONE3, heteronym=True)[0]
                    if re.fullmatch(r"\D+\d?", p)}
            said = {(_plain(s), int(t or 0) % 5) for s, t in said}
            cls.known[c] = said | cls.also.get(c, set())
        return cls.known[c]


def compare(words, text):
    """words: the pinyin of each word of the row. For each: (how far off it was heard, are the tones right, its part of the
    text)."""
    want = [(_plain(p[:-1]), i) for i, w in enumerate(words) for p in w]
    got = Text(text).chars
    cost = [[0.0] * (len(got) + 1) for _ in range(len(want) + 1)]
    step = [[0] * (len(got) + 1) for _ in range(len(want) + 1)]
    for i in range(len(want) + 1):
        for j in range(len(got) + 1):
            ways = []
            if i and j:
                off = min((_apart(want[i - 1][0], s) for s, _ in Text.readings(got[j - 1])), default=1)
                ways.append((cost[i - 1][j - 1] + off, 0))
            if i:
                ways.append((cost[i - 1][j] + SKIP, 1))
            if j:
                ways.append((cost[i][j - 1] + SKIP, 2))
            if ways:
                cost[i][j], step[i][j] = min(ways)
    off, part, i, j, last = [0.0] * len(words), [[] for _ in words], len(want), len(got), len(words) - 1
    while i or j:
        way = step[i][j]
        if way != 2:
            last = want[i - 1][1]
        before = (i - (way != 2), j - (way != 1))
        off[last] += cost[i][j] - cost[before[0]][before[1]]
        if way != 1:
            part[last].append(got[j - 1])
        i, j = before
    return [(o / len(w), _tones_right(w, h), "".join(reversed(h))) for w, o, h in zip(words, off, part)]


def _tones_right(word, heard):
    """False when a character has only readings in another tone. A light syllable can have any."""
    if len(heard) != len(word):
        return True  # compare says so already
    tones = [int(p[-1]) % 5 for p in word]
    for n, (p, c) in enumerate(zip(word, reversed(heard))):
        ok = {tones[n], 0} | ({2} if tones[n] == 3 and tones[n + 1:n + 2] == [3] else set())
        had = {t for s, t in Text.readings(c) if s == _plain(p[:-1])}
        if tones[n] and had and not had & ok:
            return False
    return True


class Listener:
    def __init__(self):
        torch.cuda.empty_cache()  # the voice keeps memory it no longer uses
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.type = torch.float16 if self.device == "cuda" else torch.float32
        self.reader = WhisperProcessor.from_pretrained(MODEL)
        self.model = WhisperForConditionalGeneration.from_pretrained(MODEL, dtype=self.type).to(self.device).eval()

    def write(self, waves, rate, batch=8):
        """The text of each wave, up to 30 seconds long. waves may be a generator, so that they aren't all in memory at once."""
        for some in itertools.batched(waves, batch):
            some = [torchaudio.functional.resample(torch.from_numpy(w), rate, RATE).numpy() for w in some]
            x = self.reader(some, sampling_rate=RATE, return_tensors="pt").input_features.to(self.device, self.type)
            with torch.inference_mode():
                out = self.model.generate(x, language="zh", task="transcribe", max_new_tokens=200, num_beams=1)
            yield from self.reader.batch_decode(out, skip_special_tokens=True)

    def __call__(self, items, fill, rate, times=2, seed=0):
        """items and fill: [(sound, pinyin)]; fill are clear words to put between them. For each item, what was heard each
        time: [(how far off, are the tones right, the text)]."""
        rng, gap = random.Random(seed), np.zeros(int(GAP * rate), np.float32)
        order = [i for _ in range(times) for i in rng.sample(range(len(items)), len(items))]
        rows, out = [], [[] for _ in items]
        while order:
            row, long = [(None, rng.choice(fill))], 0.0
            while order and long < ROW:
                i = order.pop()
                row.append((i, items[i]))
                long += len(items[i][0]) / rate + GAP
                if rng.random() < 0.25:
                    row.append((None, rng.choice(fill)))
                    long += len(row[-1][1][0]) / rate + GAP
            rows.append([*row, (None, rng.choice(fill))])
        even = lambda w: w / max(0.02, float(np.sqrt((w ** 2).mean()))) * 0.08
        texts = self.write((np.concatenate([gap, *(q for _, (w, _) in row for q in (even(w), gap))]).astype(np.float32)
                            for row in rows), rate)
        for row, text in zip(rows, texts):
            for (i, _), heard in zip(row, compare([p for _, (_, p) in row], text)):
                if i is not None:
                    out[i].append((round(heard[0], 2), *heard[1:]))
        return out

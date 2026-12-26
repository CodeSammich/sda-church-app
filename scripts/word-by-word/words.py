"""Say every different Chinese word of the Bible, and keep the best clip of each (#935).

    python words.py            # every word; make_bible.py runs this first
    python words.py jhn rut    # only these books' words

The Bible has about 24,000 different words. Each is said at least TAKES times, among other words. A clip is good when
every syllable has the tone it should have (tones.py), none sounds like another syllable (syllables.py), a light e at its
end hasn't opened to an a, it isn't too short to catch, and it doesn't run into the next word. A word without a good clip
is said again in other ways, up to MOST times. Then a listener that knows Chinese writes the best clip of every word down,
twice (listener.py). A word it writes down wrong is said again up to AGAIN times, and the clip it hears best is kept. The
same clip is used in every chapter, so checking these clips checks every word of the recording.

It writes to OUT_DIR/words:
- words.i16, the clips one after another, 24 kHz;
- words.json, {"平安 ping2 an1": [where its clip starts, its length, doubt]} in samples. A doubt over 0 is worth a listen,
  and what the checks heard comes after it: the tones, how sure, and the syllable it may sound like;
- tones.npz, what tones.py learns from.
"""
import concurrent.futures
import fcntl
import itertools
import json
import os
import random
import sys

import numpy as np

import tones
from listener import RIGHT, Listener
from syllables import Ear
from voices import SR, TRIM_PAD, ZH_MARK, own_tones

HERE = os.path.dirname(os.path.abspath(__file__))
WORDS_DIR = os.path.join(os.environ.get("OUT_DIR", os.path.join(HERE, "..", "..", "build", "word-by-word")), "words")
TAKES, MOST, AGAIN = 3, 24, 8
SURE = 0.6  # a syllable's tone is right when tones.py finds it at least this likely
# A near syllable may fit this much better (syllables.py), and a light one's vowel is weak in any voice: le, la. At LOST
# or more over that, the clip is no good.
NEAR, NEAR_LIGHT, LOST = 2.0, 4.0, 6.0
# After TAKES, the ways to say a word take turns: the mark after it, and how much faster. Each helps some words.
WAYS = [(ZH_MARK, 1), (".,", 1), (ZH_MARK, 1.35), ("…", 1), ("?.", 1), (ZH_MARK, 1.15), (".", 1), (")", 1)]
SHORTEST = {1: 0.36}  # seconds a word of one syllable has to sound; longer words, this much for each syllable:
EACH = 0.28


# The voice opens the vowel of a light word at the end: 呢 becomes "na". A human reader's is at 460 to 690 Hz.
LIGHT_E, OPEN, OPENED = {"ne0", "me0", "le0", "de0", "zhe0", "ge0"}, 640, 250


def word_key(word, pinyin):
    return f"{word} {' '.join(own_tones(word, pinyin))}"


def _hear(job):
    clip, starts, said, pinyin = job
    return tones.features(tones.pitch(clip, SR), len(clip) / SR, starts, said, pinyin)


def shortfall(key, clip):
    """How much of its least length a clip has: 1 or more is enough."""
    pinyin = key.split()[1:]
    least = SHORTEST.get(len(pinyin), EACH * len(pinyin)) * (0.85 if pinyin[-1][-1] == "0" else 1)
    return (len(clip) / SR - 2 * TRIM_PAD) / least


def clearness(pinyin, fits):
    """1 when every syllable sounds like itself, near 0 when one is lost."""
    over = max(fit - (NEAR_LIGHT if p[-1] == "0" else NEAR) for p, (fit, _) in zip(pinyin, fits))
    return min(1.0, max(0.05, 1 - over / LOST))


def closed(pinyin, clip):
    """1 unless a light e at the end has opened towards an a."""
    if pinyin[-1] not in LIGHT_E:
        return 1.0
    return min(1.0, max(0.05, 1 - ((tones.openness(clip, SR, len(clip) / SR - 0.35) or 0) - OPEN) / OPENED))


def heard_right(times):
    """1 when the listener wrote the word down with its own sounds and tones every time, 0 when never."""
    return sum((off <= RIGHT) * (1 if tone else 0.5) for off, tone, _ in times) / len(times)


class Sayer:
    """Says words and scores each clip by its tones, its sounds, its length and whether it stands clear."""

    def __init__(self, reader, keys):
        self.reader, self.judge, self.ear = reader, tones.Judge(), Ear()
        self.pool = concurrent.futures.ProcessPoolExecutor(3)
        self.others = [(k.split()[0], k.split()[1:], 1.0) for k in keys[:4000]]
        self.slower = {}  # {key: speed} of words that came out too short

    def __call__(self, keys, mark, faster, rng):
        """For each key: (score, clip, how sure the tones are, [the tones heard, how sure, the near syllable, its fit],
        what tones.py measured, the tones it should have)."""
        items = [(k.split()[0], k.split()[1:], self.slower.get(k, 1.0) * faster) for k in keys]
        said = self.reader.chinese_words(items, rng.sample(self.others, min(40, len(self.others))), mark)
        near = self.ear([(clip, pinyin) for (clip, *_), (_, pinyin, _) in zip(said, items)], SR)
        want = [self.reader.tones_of(w, p) for w, p, _ in items]
        rows = list(self.pool.map(_hear, [(c, s, t, p) for (c, s, _), t, (_, p, _) in zip(said, want, items)], chunksize=64))
        out = []
        for k, (clip, _, alone), t, r, fits in zip(keys, said, want, rows, near):
            likely = self.judge(r)
            sure = float(min(likely[range(len(t)), [int(x) - 1 for x in t]]))
            enough = shortfall(k, clip)
            score = min(1.0, sure / SURE) * min(1.0, enough) * clearness(k.split()[1:], fits) * (1 if alone else 0.3)
            score *= closed(k.split()[1:], clip)
            notes = ["".join(str(x + 1) for x in likely.argmax(axis=1)), round(sure, 2), max(fits)[1], round(max(fits)[0], 1)]
            out.append((score, (clip.clip(-1, 1) * 32767).astype(np.int16), sure, notes, r, t))
            if enough < 1:
                self.slower[k] = max(0.6, self.slower.get(k, 1.0) * max(0.8, enough))
        return out


class Library:
    def __init__(self, folder=WORDS_DIR):
        self.folder, self.index, self.heard, self.sound = folder, {}, {}, None
        self._read()

    def _read(self):
        for name in ("index", "heard"):
            path = os.path.join(self.folder, {"index": "words.json", "heard": "heard.json"}[name])
            if os.path.exists(path):
                with open(path, encoding="utf-8") as f:
                    setattr(self, name, json.load(f))
        if self.index:
            self.sound = np.memmap(os.path.join(self.folder, "words.i16"), np.int16, "r")

    def _clip(self, key):
        start, length = self.index[key][:2]
        return self.sound[start:start + length].astype(np.float32) / 32767

    def clip(self, word, pinyin):
        return self._clip(word_key(word, pinyin))

    def doubt(self, word, pinyin):
        """Over 0 when the listener ever wrote the word down wrong."""
        return 1 - self.heard[word_key(word, pinyin)][0]

    def add(self, reader, words, log=lambda text: None):
        """Say the words, [(word, pinyin)], that aren't here yet, and listen to every clip nobody has heard."""
        keys = sorted({word_key(w, p) for w, p in words} - set(self.index))
        if not keys and set(self.index) <= set(self.heard):
            return
        say = Sayer(reader, [*self.index, *keys])
        if keys:
            self._say(say, keys, log)
        self._listen(say, log)

    def _say(self, say, keys, log):
        best, learn, numbers = {}, [], {k: n for n, k in enumerate(keys)}
        for take in range(MOST):
            left = [k for k in keys if take < TAKES or best[k][0] < 1]
            if not left:
                break
            rng = random.Random(take)
            rng.shuffle(left)
            mark, faster = WAYS[(take - TAKES) % len(WAYS)] if take >= TAKES else (ZH_MARK, 1)
            for k, (score, clip, sure, notes, r, t) in zip(left, say(left, mark, faster, rng)):
                if k not in best or score > best[k][0] or (score == best[k][0] == 1 and sure > best[k][2]):
                    best[k] = score, clip, sure, notes
                if take < TAKES:  # tones.py learns from the usual way of saying them
                    learn.append((r, t, numbers[k]))
            log(f"take {take + 1}: said {len(left)} words; {sum(b[0] < 1 for b in best.values())} not right yet")
        self._write(best, {})
        if len(keys) > 5000:
            np.savez(os.path.join(self.folder, "tones.npz"), rows=np.concatenate([r for r, _, _ in learn]),
                     tones=np.array([int(x) for _, t, _ in learn for x in t]),
                     word=np.array([n for _, t, n in learn for _ in t]))

    def _listen(self, say, log):
        keys = sorted(set(self.index) - set(self.heard))
        listener, clear = Listener(), [k for k, v in self.index.items() if v[2] == 0 and len(k.split()) in (3, 4)]
        fill = [(self._clip(k), k.split()[1:]) for k in random.Random(0).sample(clear, min(2000, len(clear)))]
        first = listener([(self._clip(k), k.split()[1:]) for k in keys], fill, SR)
        heard = {k: [heard_right(times), *(text for *_, text in times)] for k, times in zip(keys, first)}
        best, new = {k: 2 * heard[k][0] + 1 - self.index[k][2] for k in keys}, {}
        log(f"listened to {len(keys)} words; {sum(h[0] < 1 for h in heard.values())} not heard right")
        for more in range(AGAIN):
            left = [k for k in keys if heard[k][0] < 1]
            if not left:
                break
            rng = random.Random(100 + more)
            rng.shuffle(left)
            clips = say(left, *WAYS[more % len(WAYS)], rng)
            again = listener([(c[1].astype(np.float32) / 32767, k.split()[1:]) for k, c in zip(left, clips)], fill, SR,
                             seed=more + 1)
            for k, (score, clip, sure, notes, *_), times in zip(left, clips, again):
                if 2 * heard_right(times) + score > best[k]:
                    best[k], new[k] = 2 * heard_right(times) + score, (score, clip, sure, notes)
                    heard[k] = [heard_right(times), *(text for *_, text in times)]
            log(f"said {len(left)} words again; {sum(h[0] < 1 for h in heard.values())} not heard right")
        self._write(new, heard)

    def _write(self, best, heard):
        os.makedirs(self.folder, exist_ok=True)
        with open(os.path.join(self.folder, "lock"), "w") as lock:  # two books can be made at once
            fcntl.flock(lock, fcntl.LOCK_EX)
            self._read()
            with open(os.path.join(self.folder, "words.i16"), "ab") as f:
                for k, (score, clip, _, notes) in best.items():
                    self.index[k] = [f.tell() // 2, len(clip), round(1 - score, 2), *(notes if score < 1 else [])]
                    f.write(clip.tobytes())
            self.heard.update(heard)
            for name, table in (("words.json", self.index), ("heard.json", self.heard)):
                path = os.path.join(self.folder, name)
                with open(path + ".new", "w", encoding="utf-8") as f:
                    f.write("{\n" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}"
                                               for k, v in table.items()) + "\n}\n")
                os.replace(path + ".new", path)
            self._read()


def chapter_words(verses):
    """[(Simplified word, pinyin)] for every word a chapter says, in order."""
    for x in verses:
        for (a, b) in itertools.pairwise(itertools.accumulate([len(z) for z in x["zh"]], initial=0)):
            yield x["han"][a:b], x["pinyin"][a:b]


def main():
    from make_book import MERGED, all_verses
    from voices import Reader
    books = sys.argv[1:] or sorted(f[:-5] for f in os.listdir(os.path.join(HERE, "pairs")))
    with concurrent.futures.ThreadPoolExecutor(4) as pool:  # each chapter waits for the app's pinyin
        words = [w for chapters in pool.map(lambda book: list(all_verses(book)), books) for _, verses in chapters
                 for w in chapter_words([x for x in verses if x["han"] != MERGED])]
    library = Library()
    library.add(Reader(), words, lambda text: print(text, flush=True))
    doubts = sorted((v[0], k, v[1:]) for k, v in library.heard.items() if v[0] < 1)
    print(f"{len(library.index)} words, {len(doubts)} worth a listen:")
    for right, k, wrote in doubts:
        print(f"  {k}: written down as {', '.join(wrote)}")


if __name__ == "__main__":
    main()

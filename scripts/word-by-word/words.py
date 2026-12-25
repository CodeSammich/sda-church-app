"""Say every different Chinese word of the Bible, and keep the best clip of each (#935).

    python words.py            # every word; make_bible.py runs this first
    python words.py jhn rut    # only these books' words

The Bible has about 24,500 different words. Each is said at least TAKES times, among other words. A clip is good when
every syllable sounds like the tone it should have (tones.py) and it isn't too short to catch. A word without a good
clip is said again, more slowly if it was too short, up to MOST times. The best clip is then used in every chapter, so
checking these clips checks every word of the recording.

It writes to OUT_DIR/words:
- words.i16, the clips one after another, 24 kHz;
- words.json, {"平安 ping2 an1": [where its clip starts, its length, doubt]} in samples. A doubt over 0 is worth a listen;
- heard.npz, what tones.py learns from.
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
from voices import SR, TRIM_PAD, own_tones

HERE = os.path.dirname(os.path.abspath(__file__))
WORDS_DIR = os.path.join(os.environ.get("OUT_DIR", os.path.join(HERE, "..", "..", "build", "word-by-word")), "words")
TAKES, MOST = 3, 16
SURE = 0.6  # a syllable's tone is right when tones.py finds it at least this likely
SHORTEST = {1: 0.36}  # seconds a word of one syllable has to sound; longer words, this much for each syllable:
EACH = 0.28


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


class Library:
    def __init__(self, folder=WORDS_DIR):
        self.folder, self.index, self.sound = folder, {}, None
        self._read()

    def _read(self):
        path = os.path.join(self.folder, "words.json")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.index = json.load(f)
            self.sound = np.memmap(os.path.join(self.folder, "words.i16"), np.int16, "r")

    def clip(self, word, pinyin):
        start, length, _ = self.index[word_key(word, pinyin)]
        return self.sound[start:start + length].astype(np.float32) / 32767

    def doubt(self, word, pinyin):
        return self.index[word_key(word, pinyin)][2]

    def add(self, reader, words, log=lambda text: None):
        """Say the words, [(word, pinyin)], that aren't here yet."""
        keys = sorted({word_key(w, p) for w, p in words} - set(self.index))
        if not keys:
            return
        judge, best, slower, heard = tones.Judge(), {}, dict.fromkeys(keys, 1.0), []
        others = [(k.split()[0], k.split()[1:], 1.0) for k in [*self.index, *keys][:4000]]
        numbers = {k: n for n, k in enumerate(keys)}
        with concurrent.futures.ProcessPoolExecutor(3) as pool:
            for take in range(MOST):
                left = [k for k in keys if take < TAKES or best[k][0] < 1]
                if not left:
                    break
                rng = random.Random(take)
                rng.shuffle(left)
                items = [(k.split()[0], k.split()[1:], slower[k]) for k in left]
                said = reader.chinese_words(items, rng.sample(others, min(40, len(others))))
                want = [reader.tones_of(w, p) for w, p, _ in items]
                rows = list(pool.map(_hear, [(c, s, t, p) for (c, s), t, (_, p, _) in zip(said, want, items)], chunksize=64))
                for k, (clip, _), t, r in zip(left, said, want, rows):
                    sure = float(min(judge(r)[range(len(t)), [int(x) - 1 for x in t]]))
                    enough = shortfall(k, clip)
                    score = min(1.0, sure / SURE) * min(1.0, enough)
                    if k not in best or score > best[k][0] or (score == best[k][0] == 1 and sure > best[k][2]):
                        best[k] = score, (clip.clip(-1, 1) * 32767).astype(np.int16), sure
                    if enough < 1:
                        slower[k] = max(0.6, slower[k] * max(0.8, enough))
                    heard.append((r, t, numbers[k]))
                log(f"take {take + 1}: said {len(left)} words; {sum(b[0] < 1 for b in best.values())} not right yet")
        self._write(keys, best)
        if len(keys) > 5000:
            np.savez(os.path.join(self.folder, "heard.npz"), rows=np.concatenate([r for r, _, _ in heard]),
                     tones=np.array([int(x) for _, t, _ in heard for x in t]),
                     word=np.array([n for _, t, n in heard for _ in t]))

    def _write(self, keys, best):
        os.makedirs(self.folder, exist_ok=True)
        with open(os.path.join(self.folder, "lock"), "w") as lock:  # two books can be made at once
            fcntl.flock(lock, fcntl.LOCK_EX)
            self._read()
            with open(os.path.join(self.folder, "words.i16"), "ab") as f:
                for k in keys:
                    score, clip, _ = best[k]
                    self.index[k] = [f.tell() // 2, len(clip), round(1 - score, 2)]
                    f.write(clip.tobytes())
            path = os.path.join(self.folder, "words.json")
            with open(path + ".new", "w", encoding="utf-8") as f:
                f.write("{\n" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v)}"
                                           for k, v in self.index.items()) + "\n}\n")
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
    doubts = sorted(((v[2], k) for k, v in library.index.items() if v[2] > 0), reverse=True)
    print(f"{len(library.index)} words, {len(doubts)} worth a listen: {', '.join(k for _, k in doubts[:200]) or 'none'}")


if __name__ == "__main__":
    main()

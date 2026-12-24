"""The two Kokoro voices behind the word-by-word edition (#935), and how each word is pronounced.

make_book.py uses this module; it has no command of its own. The Mandarin readings come from readings.py. The English
sound tables are in sounds/:
- en-names.json: Bible names Kokoro's dictionary lacks;
- en-words.json: names and words fixed by hand, which win over en-names.json;
- en-alone.json: the clearest sound for a word said by itself, found by testing;
- en-pair-words.json: an English word whose sound depends on the Chinese it stands for (tear, live, record).
"""
import json
import os
import re

import numpy as np
import torch
from kokoro import KPipeline
from misaki.zh import ZHG2P
from misaki.zh_frontend import ZH_MAP
from pypinyin.contrib.tone_convert import to_finals_tone3, to_initials

from readings import is_han

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 24000
FRAME = 600  # samples in one of Kokoro's duration frames (25 ms)

# The voices and speeds the maintainer chose by ear (docs/feature_designs/word_by_word_english.md, Decisions).
ZH_MODEL, ZH_REVISION = "hexgrad/Kokoro-82M-v1.1-zh", "01e7505bd6a7a2ac4975463114c3a7650a9f7218"
EN_MODEL, EN_REVISION = "hexgrad/Kokoro-82M", "f3ff3571791e39611d31c381e3a41a3af07b4987"
ZH_VOICE, ZH_VERSE_SPEED, ZH_WORD_SPEED = "zm_098", 0.67, 0.55
EN_VOICE, EN_VERSE_SPEED, EN_PAIR_SPEED = "af_bella", 0.70, 0.75
EN_WORD_GAP = 0.12  # seconds between the words of a phrase in a pair ("so that")

TRIM_PAD, TRIM_LEVEL, FADE = 0.12, 0.005, 0.015
# Every clip is this loud (LUFS, ITU-R BS.1770), like the app's other Chinese recording: seven chapters of HelloAO's
# "mandarin" measured -22.5 to -24.0. A whole chapter measures about 1 lower than its clips.
LOUDNESS, PEAK = -22.5, 0.9
# A word's sound starts this much before Kokoro's boundary for it (the median against a speech aligner).
KOKORO_LEAD = 0.06
MAX_PHONEMES = 480  # Kokoro refuses more than 510 at once; longer verses are split at punctuation
# A list of words read one by one: its length, the speed of its commas (slow, so the pauses are long enough to cut), and
# the speed of a little word like 的 or 了, which would last a fifth of a second.
LIST_PHONEMES, ZH_COMMA_SPEED, ZH_LITTLE_SPEED = 300, 0.25, 0.38

# "Blessed is/are …" is said bless-id; every other "blessed" is blest.
BLESS_ID, BLEST = "blˈɛsᵻd", "blˈɛst"


def _table(name):
    return json.load(open(os.path.join(HERE, "sounds", name), encoding="utf-8"))


EN_SOUNDS = {w: v[0] for f in ("en-names.json", "en-words.json") for w, v in _table(f)["words"].items()}
PAIR_WORDS = {"live": "lˈɪv", "use": "jˈuz"}  # pairs are dictionary-form verbs: to live, to use
PAIR_SOUNDS = _table("en-pair-words.json")["pairs"]
ALONE = _table("en-alone.json")["words"]  # {word: [phonemes, speed]}


# ---------------------------------------------------------------- Mandarin sounds


def _syllable(p):
    p = p[:-1] if p.endswith("0") else p
    ini = to_initials(p, strict=True)
    fin = to_finals_tone3(p, strict=True, neutral_tone_with_five=True)
    if re.match(r"i\d", fin):  # Kokoro tells zi/ci/si and zhi/chi/shi/ri apart
        fin = ("ii" if ini in ("z", "c", "s") else "iii" if ini in ("zh", "ch", "sh", "r") else "i") + fin[1:]
    return ini, fin


def _zh_phonemes(ini, fin):
    phones = "_".join(p for pair in zip(ini, fin) for p in pair if p).replace("_eR", "_er").replace("R", "_R")
    return "".join(ZH_MAP.get(p, "❓") for p in re.sub(r"(?=\d)", "_", phones).split("_"))


# ---------------------------------------------------------------- sound


def trim(wav):
    """The sound without its silent ends, and where it started."""
    loud = np.where(np.abs(wav) > TRIM_LEVEL)[0]
    if not len(loud):
        return wav, 0
    a, b = max(0, loud[0] - int(TRIM_PAD * SR)), min(len(wav), loud[-1] + int(TRIM_PAD * SR))
    return wav[a:b].astype(np.float32).copy(), a


def _hearing(n):
    """BS.1770's two filters, a high shelf and a high pass, for the frequencies of an n-sample sound."""
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    k, q = np.tan(np.pi * 1681.974450955533 / SR), 0.7071752369554196
    high = 10 ** (3.999843853973347 / 20)
    mid = high ** 0.4996667741545416
    shelf = ((high + mid * k / q + k * k) + 2 * (k * k - high) * z + (high - mid * k / q + k * k) * z ** 2) / (
        (1 + k / q + k * k) + 2 * (k * k - 1) * z + (1 - k / q + k * k) * z ** 2)
    k, q = np.tan(np.pi * 38.13547087602444 / SR), 0.5003270373238773
    return shelf * (1 - z) ** 2 / (1 + (2 * (k * k - 1) * z + (1 - k / q + k * k) * z ** 2) / (1 + k / q + k * k))


def loudness(wav):
    """How loud a sound seems, in LUFS: its 0.4 s stretches, without the silent and the much quieter ones."""
    block = int(0.4 * SR)
    wav = np.pad(np.asarray(wav, np.float64), (0, max(0, block - len(wav))))
    n = len(wav) + SR  # room for the filters to die away
    heard = np.fft.irfft(np.fft.rfft(wav, n) * _hearing(n), n)[:len(wav)]
    total, at = np.concatenate([[0], np.cumsum(heard ** 2)]), np.arange(0, len(wav) - block + 1, block // 4)
    power = (total[at + block] - total[at]) / block
    lufs = lambda p: -0.691 + 10 * np.log10(np.maximum(p, 1e-12))
    power = power[lufs(power) > -70]
    return float(lufs(power[lufs(power) > lufs(power.mean()) - 10].mean())) if len(power) else None


def finish(wav):
    """Soft edges and even loudness."""
    wav = np.asarray(wav, np.float32).copy()
    n = int(FADE * SR)
    if len(wav) > 2 * n:
        r = np.linspace(0, 1, n, dtype=np.float32)
        wav[:n] *= r
        wav[-n:] *= r[::-1]
    now = loudness(wav)
    if now is None:
        return wav
    gain = min(10 ** ((LOUDNESS - now) / 20), PEAK / float(np.max(np.abs(wav))))
    return (wav * gain).astype(np.float32)


def own_tones(word, pinyin):
    """A word's pinyin when it's said by itself: 一 yī and 不 bù at its end, not the tone the next word gives them."""
    return [*pinyin[:-1], {"一": "yi1", "不": "bu4"}.get(word[-1], pinyin[-1])]


def _keep_pads(model):
    """Slow every sound except Kokoro's silent start and end markers (slowed, they become a stray sound)."""
    orig = model.forward_with_tokens

    def patched(input_ids, ref_s, speed=1):
        if isinstance(speed, (int, float)) and speed != 1:
            speeds = torch.full(input_ids.shape, float(speed), device=input_ids.device)
            speeds[:, 0] = speeds[:, -1] = 1.0
            speed = speeds
        return orig(input_ids, ref_s, speed)

    model.forward_with_tokens = patched


def _finder(table):
    """Finds every word of the table in one pass, longest first (Beth-shemesh before Beth), and leaves a word that
    already has its phonemes, [word](/…/), alone."""
    words = sorted(table, key=len, reverse=True)
    return table, re.compile(r"(?<![\[/])\b(" + "|".join(map(re.escape, words)) + r")\b(?![\]/])")


def _possessive(m):
    """Ahab’s ends in z, Lot’s in s, Achish’s in "iz"."""
    ph = m.group(2)
    end = "ᵻz" if ph[-1] in "szʃʒʧʤ" else "s" if ph[-1] in "ptkfθ" else "z"
    return f"[{m.group(1)}s](/{ph}{end}/)"


VERSE_FINDER = _finder(EN_SOUNDS)
PAIR_FINDER = _finder({**PAIR_WORDS, **EN_SOUNDS})


def _pipeline(lang, model, revision, voice):
    """Kokoro with its weights and voice at a fixed revision, so a remade chapter sounds the same."""
    from huggingface_hub import hf_hub_download
    from kokoro import KModel
    get = lambda f: hf_hub_download(repo_id=model, filename=f, revision=revision)
    weights = KModel(repo_id=model, config=get("config.json"), model=get(KModel.MODEL_NAMES[model]))
    weights = weights.to("cuda" if torch.cuda.is_available() else "cpu").eval()
    _keep_pads(weights)
    pipe = KPipeline(lang_code=lang, repo_id=model, model=weights)
    return pipe, get(f"voices/{voice}.pt")


class Reader:
    def __init__(self):
        self.zh, self.zh_voice = _pipeline("z", ZH_MODEL, ZH_REVISION, ZH_VOICE)
        self.en, self.en_voice = _pipeline("a", EN_MODEL, EN_REVISION, EN_VOICE)
        self.tones = self.zh.g2p.frontend.tone_modifier
        self.vocab = self.zh.model.vocab
        self.said = {}

    # ------------------------------------------------------------ Mandarin

    def _word(self, word, pinyin):
        ini, fin = zip(*[_syllable(p) for p in pinyin])
        fin = self.tones._three_sandhi(word, list(fin))
        whole = _zh_phonemes(ini, fin)
        per = [_zh_phonemes([a], [b]) for a, b in zip(ini, fin)]
        if "".join(per) != whole:  # never seen; share the word's sounds out evenly
            m = len(whole)
            per = [whole[m * j // len(word):m * (j + 1) // len(word)] for j in range(len(word))]
        return whole, per

    def _verse_phonemes(self, text, words, pinyin):
        """The verse's phonemes, grouped by our words; each character's span in them; and where the string may be
        split: right after a punctuation mark."""
        out, k, i, spans, cuts = "", 0, 0, [], []
        words = iter(words)
        while i < len(text):
            c = text[i]
            if is_han(c):
                w, n, got = next(words), 0, ""
                while len(got) < len(w) and i + n < len(text):  # a mark inside a word (伯．伊甸) isn't a pause
                    got += text[i + n] if is_han(text[i + n]) else ""
                    n += 1
                assert got == w, (text[i:i + n], w)
                _, per = self._word(w, pinyin[k:k + len(w)])
                if out and not out.endswith((" ", "(")):
                    out += "/"
                for ch, ph in zip(w, per):
                    spans.append((ch, len(out), len(out) + len(ph)))
                    out += ph
                k += len(w)
                i += n
            else:
                mark = ZHG2P.map_punctuation(c)
                if c in "（〔":
                    out = out.rstrip("/ ") + " ("
                elif mark:
                    out = out.rstrip("/") + mark + " "
                    cuts.append(len(out))
                i += 1
        lead = len(out) - len(out.lstrip())
        out = out.rstrip()
        return out[lead:], [(c, a - lead, b - lead) for c, a, b in spans], [x - lead for x in cuts if lead < x < len(out)]

    @staticmethod
    def _pieces(ps, cuts):
        pieces, start = [], 0
        while len(ps) - start > MAX_PHONEMES:
            ok = [x for x in cuts if start < x <= start + MAX_PHONEMES]
            end = ok[-1] if ok else ps.rfind("/", start, start + MAX_PHONEMES)
            assert end > start, "no place to split a long verse"
            pieces.append((start, end))
            start = end
        return pieces + [(start, len(ps))]

    def chinese(self, text, words, pinyin, speed):
        """Read a verse: (sound, [(character, start, end)] in seconds)."""
        ps, spans, cuts = self._verse_phonemes(text, words, pinyin)
        wavs, times, offset = [], [], 0
        for a, b in self._pieces(ps, cuts):
            piece = ps[a:b]
            lead = len(piece) - len(piece.lstrip())
            piece = piece.strip()
            (res,) = self.zh.generate_from_tokens(piece, voice=self.zh_voice, speed=speed)
            wav = np.asarray(res.audio, np.float32)
            frames = res.pred_dur.tolist()
            assert abs(sum(frames) * FRAME - len(wav)) < FRAME, (sum(frames), len(wav))
            token, n = {}, 1  # token 0 is the silent start marker
            for j, ch in enumerate(piece):
                if ch in self.vocab:
                    token[j] = n
                    n += 1
            assert len(frames) == n + 1, (len(frames), n + 1)
            at = np.concatenate([[0], np.cumsum(frames)])
            for c, s, e in spans:
                if a <= s < b:
                    ks = [token[j - a - lead] for j in range(s, e) if (j - a - lead) in token]
                    times.append((c, offset + at[ks[0]] * FRAME, offset + at[ks[-1] + 1] * FRAME))
            wavs.append(wav)
            offset += len(wav)
        wav, a0 = trim(np.concatenate(wavs))
        end = len(wav) / SR  # the last character's time also holds the full stop's pause, which is cut off
        return wav, [(c, max(0.0, (s - a0) / SR - KOKORO_LEAD), min(end, max(0.0, (e - a0) / SR - KOKORO_LEAD)))
                     for c, s, e in times]

    def chinese_words(self, items):
        """Read [(word, pinyin)] as a list with a comma after each word, and cut the words out: [sound]. Kokoro reads
        a word by itself with a falling pitch, whatever its tone, and a word cut from a sentence is slurred. After
        a full stop, one word in four ran into the next; after a slowed comma, almost none does."""
        units = [(self._word(word, own_tones(word, pinyin))[0],
                  ZH_LITTLE_SPEED if len(word) == 1 and pinyin[0][-1] in "05" else ZH_WORD_SPEED) for word, pinyin in items]
        clips = []
        while len(clips) < len(units):
            # The first and last words of a list sound like a sentence's, so a spare word goes at each end. Every list
            # is about as long, since Kokoro's style depends on the length; spare words fill up a short one.
            i = len(clips)
            group, end = [units[i - 1]], i
            while sum(len(u) + 2 for u, _ in group) < LIST_PHONEMES:
                group.append(units[end % len(units)])
                end += 1
            clips += self._listed(group)[1:min(end, len(units) + 1) - i]
        return clips

    def _listed(self, group):
        ps, spans, speeds = "", [], []
        for unit, speed in group:
            spans.append((len(ps), len(ps) + len(unit) - 1))
            ps += unit + ", "
            speeds += [speed] * sum(ch in self.vocab for ch in unit) + [ZH_COMMA_SPEED, ZH_WORD_SPEED]
        ps = ps.rstrip()
        speeds = torch.tensor([[1.0, *speeds[:-1], 1.0]], device=self.zh.model.device)
        (res,) = self.zh.generate_from_tokens(ps, voice=self.zh_voice, speed=speeds)
        wav, frames = np.asarray(res.audio, np.float32), res.pred_dur.tolist()
        token, n = [], 1
        for ch in ps:
            token.append(n)
            n += ch in self.vocab
        assert len(frames) == n + 1, (len(frames), n + 1)
        at = np.concatenate([[0], np.cumsum(frames)]) * FRAME / SR - KOKORO_LEAD
        times = [(at[token[a]], at[token[b] + 1]) for a, b in spans]
        # Cut in the middle of the quietest stretch around the pause between two words.
        power = np.convolve(wav.astype(np.float64) ** 2, np.ones(480) / 480, "same")
        loud, edges = np.percentile(power, 95), [0]
        for (_, end), (start, _) in zip(times, times[1:]):
            a = int((end - 0.04) * SR)
            pause = power[a:int((start + 0.04) * SR)]
            quiet = np.where(pause <= max(pause.min() * 1.5, loud * 0.0004))[0]
            edges.append(a + int(quiet[len(quiet) // 2]))
        return [trim(wav[a:b])[0] for a, b in zip(edges, [*edges[1:], len(wav)])]

    # ------------------------------------------------------------ English

    def _say(self, text, speed):
        """[(sound, [(word, start, end)])] for each piece Kokoro makes."""
        out = []
        for r in self.en(text, voice=self.en_voice, speed=speed):
            words = [(t.text, t.start_ts, t.end_ts) for t in (r.tokens or [])
                     if t.start_ts is not None and any(ch.isalnum() for ch in t.text)]
            out.append((np.asarray(r.audio, np.float32), words))
        return out

    @staticmethod
    def _pin(text, finder):
        table, rx = finder
        text = text.replace("LORD", "Lord")  # said as the word; the screen keeps LORD
        text = re.sub(r"(?<=[a-z]s)’(?= [a-z])", "", text)  # Moses’ rod: a silent mark, not a closing quote
        # "I." at the end is taken for an initial, and its sound is cut off: set the full stop apart.
        text = re.sub(r"\bI(?=[.?!])", "[I](/ˈI/) ", text)
        text = rx.sub(lambda m: f"[{m.group(1)}](/{table[m.group(1)]}/)", text)
        return re.sub(r"\[([^\]]+)\]\(/([^/]+)/\)[’']s\b", _possessive, text)

    def english_verse(self, text):
        """Read a verse: (sound, [(word, start, end)] in seconds)."""
        text = re.sub(r"\b([Bb]lessed)\b(?= (?:is|are)\b)", rf"[\1](/{BLESS_ID}/)", text)
        text = re.sub(r"(?<!\[)\b([Bb]lessed)\b(?!\]\()", rf"[\1](/{BLEST}/)", text)
        wavs, times, offset = [], [], 0.0
        for wav, words in self._say(self._pin(text, VERSE_FINDER), EN_VERSE_SPEED):
            times += [(w, offset + a, offset + b) for w, a, b in words]
            wavs.append(wav)
            offset += len(wav) / SR
        wav, a0 = trim(np.concatenate(wavs))
        end = len(wav) / SR
        return wav, [(w, max(0.0, a - a0 / SR), min(end, b - a0 / SR)) for w, a, b in times]

    def _strong(self, word):
        """A little word standing alone gets full stress. Read as it is inside a sentence, "they" lasts a blink."""
        ps = self.en.g2p(word)[0]
        if "ˈ" not in ps:
            ps = ps.replace("ˌ", "ˈ", 1) if "ˌ" in ps else re.sub(r"(?=[AIOWYaiuæɑɔəɛɜɪʊʌᵊᵻ])", "ˈ", ps, count=1)
        return f"[{word}](/{ps}/)" + (" ." if len(word) == 1 else ".")

    def english_word(self, text, zh, bless_id=False):
        """Read a pair's English, with a short pause between the words of a phrase. zh: the pair's Chinese
        (Traditional), which settles words with two sounds; bless_id: the verse says "blessed is/are"."""
        key = (text, zh if f"{zh}|{text}" in PAIR_SOUNDS else None, bless_id)
        if key in self.said:
            return self.said[key]
        pinned = PAIR_SOUNDS.get(f"{zh}|{text}")
        if text in ALONE and not pinned:
            sounds, speed = ALONE[text]
            (res,) = self.en.generate_from_tokens(sounds, voice=self.en_voice, speed=speed)
            self.said[key] = trim(np.asarray(res.audio, np.float32))[0]
            return self.said[key]
        if pinned:  # word by word, so a phrase keeps the times of its words
            words, sounds = text.split(), pinned.split()
            assert len(words) == len(sounds), (text, pinned)
            said = " ".join(f"[{w}](/{p}/)" for w, p in zip(words, sounds)) + "."
        else:
            said = text.rstrip("'") + ("" if text.endswith("?") else ".")  # Moses' sounds like Moses
            said = re.sub(r"\b([Bb]lessed)\b", rf"[\1](/{BLESS_ID if bless_id else BLEST}/)", said)
            said = self._pin(said, PAIR_FINDER)
            if said == text + "." and re.fullmatch(r"[A-Za-z]+", text):
                said = self._strong(text)
        pieces = []
        for wav, words in self._say(said, EN_PAIR_SPEED):
            bounds = [0] + [int(a * SR) for _, a, _ in words[1:]] + [len(wav)]
            for j in range(len(bounds) - 1):
                pieces.append(wav[bounds[j]:bounds[j + 1]])
                if j < len(bounds) - 2:
                    pieces.append(np.zeros(int(EN_WORD_GAP * SR), np.float32))
        self.said[key] = trim(np.concatenate(pieces))[0]
        return self.said[key]


def used_sounds(en_text, pairs):
    """The entries of the sound tables a chapter uses, so correcting one name remakes only its chapters."""
    words = set(re.findall(r"[^\W\d_]+(?:['’-][^\W\d_]+)*", en_text))
    words |= {part for w in words for part in re.split(r"['’-]", w)}
    return json.dumps([{w: s for w, s in EN_SOUNDS.items() if w in words or w in en_text},
                       {k: PAIR_SOUNDS[k] for k in {f"{z}|{e}" for z, e in pairs} if k in PAIR_SOUNDS},
                       {e: ALONE[e] for _, e in pairs if e in ALONE}],
                      ensure_ascii=False, sort_keys=True)

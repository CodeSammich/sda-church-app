"""The two Kokoro voices behind the word-by-word edition (#935), and how each word is pronounced.

make_book.py uses this module; it has no command of its own. The Mandarin readings come from readings.py. The English
sound tables are in sounds/:
- en-names.json: Bible names Kokoro's dictionary lacks;
- en-words.json: names and words fixed by hand, which win over en-names.json;
- en-clearest.json: the clearest sound for a pair's English that was heard as something else, found by testing;
- en-pair-words.json: an English word whose sound depends on the Chinese it stands for (tear, live, record);
- en-verse-words.json: such a word where a BSB verse needs its other sound. make_book.py passes these in.
"""
import itertools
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
EN_VOICE, EN_VERSE_SPEED, EN_PAIR_SPEED = "af_bella", 0.70, 0.78
# A pair's English is said at the end of this sentence and cut out of it. Said by itself, a word sounds like the start of
# a sentence: its pitch starts high and drops, and "be" starts out as "bay". The comma is slow, for a silence to cut in:
# without it, "is" ran into every word that starts with s or sh.
EN_LEAD, EN_COMMA_SPEED = "The word is, ", 0.25
# The speed of the spaces inside a phrase ("Son of Man"), for a short pause between its words. Slower, the voice fills
# them with a hiss: "go up" was heard as "go us up". Cutting the words apart instead broke them.
EN_GAP_SPEED = 0.4

TRIM_PAD, TRIM_LEVEL, FADE = 0.12, 0.005, 0.015
# Every clip is this loud (LUFS, ITU-R BS.1770), like the app's other Chinese recording: seven chapters of HelloAO's
# "mandarin" measured -22.5 to -24.0. A whole chapter measures about 1 lower than its clips.
LOUDNESS, PEAK = -22.5, 0.9
# A word's sound starts this much before Kokoro's boundary for it (the median against a speech aligner).
KOKORO_LEAD = 0.06
MAX_PHONEMES = 480  # Kokoro refuses more than 510 at once; longer verses are split at punctuation
# A list of words read one by one: its length, the mark between two words and its speed (slow, so the pauses are long
# enough to cut), and the speed of a little word like 的 or 了, which would last a fifth of a second.
LIST_PHONEMES, ZH_MARK, ZH_MARK_SPEED, ZH_LITTLE_SPEED = 300, "?,", 0.25, 0.38

# "Blessed is/are …" is said bless-id; every other "blessed" is blest. "Cursed is/are/be …" is said curse-id.
BLESS_ID, BLEST = "blˈɛsᵻd", "blˈɛst"
CURSE_ID = "kˈɜɹsᵻd"


def _table(name):
    return json.load(open(os.path.join(HERE, "sounds", name), encoding="utf-8"))


EN_SOUNDS = {w: v[0] for f in ("en-names.json", "en-words.json") for w, v in _table(f)["words"].items()}
PAIR_WORDS = {"live": "lˈɪv", "use": "jˈuz"}  # pairs are dictionary-form verbs: to live, to use
PAIR_SOUNDS = _table("en-pair-words.json")["pairs"]
CLEAREST = _table("en-clearest.json")["words"]  # {word: [phonemes, speed]}
# Kokoro often says 塵 as "cheng", 算 as "sun" and 仍 as "ren", where a human reader is clear. It says these right.
ZH_CLEARER = {"ㄔㄣ": "ㄔㄣɲ", "ㄙ万": "ㄙwㄢ", "ㄖㄥ": "ㄖㄜŋ"}
# At the end of a clause, Kokoro opens a light e to an a: 呢 came out as "na" and 甚麼 as "shen-ma". With these phonemes
# at this speed, the vowel is where a human reader's is.
ZH_LIGHT_END = {"ㄋㄜ5": "ㄋㄜəə5", "ㄇㄜ5": "ㄇㄜə5"}
ZH_LIGHT_END_SPEED = 1.0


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
    phonemes = "".join(ZH_MAP.get(p, "❓") for p in re.sub(r"(?=\d)", "_", phones).split("_"))
    return re.sub("|".join(ZH_CLEARER), lambda m: ZH_CLEARER[m[0]], phonemes)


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


def _owner(sounds):
    """Ahab’s ends in z, Lot’s in s, Achish’s in "iz"."""
    return sounds + ("ᵻz" if sounds[-1] in "szʃʒʧʤ" else "s" if sounds[-1] in "ptkfθ" else "z")


def _possessive(m):
    return f"[{m.group(1)}s](/{_owner(m.group(2))}/)"


def pair_sounds(forms, text):
    """What en-pair-words.json says for a pair, or None. forms: its Chinese as make_book.forms gives it, so 念過麼 takes
    the sound of 念過, and 所念的 of 所念; text: its English, without a question mark."""
    for zh in forms:
        if f"{zh}|{text}" in PAIR_SOUNDS:
            return PAIR_SOUNDS[f"{zh}|{text}"]
        if text.endswith("'s") and f"{zh}|{text[:-2]}" in PAIR_SOUNDS:
            return _owner(PAIR_SOUNDS[f"{zh}|{text[:-2]}"])
    return None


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

    def chinese(self, text, words, pinyin, speed, slower=None, length=None, alone=(), sounds=None):
        """Read a verse: (sound, [(character, start, end)] in seconds). slower: {character's number: its own speed}.
        length: read it as Kokoro reads a text of this many sounds. Its voice has a slightly different delivery for each.
        alone: the clauses with these characters are read one at a time, not in one go with the rest.
        sounds: {character's number: its phonemes, instead of the usual ones}."""
        voice = self.zh_voice
        if length:
            pack = self.zh.load_voice(voice)
            voice = pack[length - 1:length].expand_as(pack)
        ps, spans, cuts = self._verse_phonemes(text, words, pinyin)
        light = {i: ZH_LIGHT_END[ps[a:b]] for i, (_, a, b) in enumerate(spans)
                 if ps[a:b] in ZH_LIGHT_END and not re.match(r"[/\w]", ps[b:])}
        slower = {**dict.fromkeys(light, ZH_LIGHT_END_SPEED), **(slower or {})}
        for i, own_sound in {**light, **(sounds or {})}.items():
            _, a, b = spans[i]
            more = len(own_sound) - (b - a)
            move = lambda x: x + more if x >= b else x
            ps = ps[:a] + own_sound + ps[b:]
            spans = [(c, move(x), move(y)) for c, x, y in spans]
            cuts = [move(x) for x in cuts]
        wavs, times, offset = [], [], 0
        ends = {0, len(ps)}
        for i in alone:
            at = spans[i][1]
            ends |= {max([x for x in cuts if x <= at], default=0), min([x for x in cuts if x > at], default=len(ps))}
        pieces = [(x + a, x + b) for x, y in itertools.pairwise(sorted(ends))
                  for a, b in self._pieces(ps[x:y], [c - x for c in cuts if x < c < y])]
        for a, b in pieces:
            piece = ps[a:b]
            lead = len(piece) - len(piece.lstrip())
            piece = piece.strip()
            token, n = {}, 1  # token 0 is the silent start marker
            for j, ch in enumerate(piece):
                if ch in self.vocab:
                    token[j] = n
                    n += 1
            own = {token[j - a - lead]: slower[i] for i, (_, s, e) in enumerate(spans) if slower and i in slower and a <= s < b
                   for j in range(s, e) if (j - a - lead) in token}
            speeds = speed
            if own:
                speeds = torch.tensor([[1.0, *(own.get(k, speed) for k in range(1, n)), 1.0]], device=self.zh.model.device)
            (res,) = self.zh.generate_from_tokens(piece, voice=voice, speed=speeds)
            wav = np.asarray(res.audio, np.float32)
            frames = res.pred_dur.tolist()
            assert abs(sum(frames) * FRAME - len(wav)) < FRAME, (sum(frames), len(wav))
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

    def tones_of(self, word, pinyin):
        """The tone each syllable of a word is said with, 5 for a light one: 可以 is 23, not 33."""
        return "".join(f[-1] for f in self.tones._three_sandhi(word, [_syllable(p)[1] for p in pinyin]))

    def chinese_words(self, items, others=(), mark=ZH_MARK):
        """Read [(word, pinyin, slower)] as lists with a question mark and a comma after each word, and cut the words out:
        [(sound, the seconds where its syllables start and the last one ends, whether it stands clear of its neighbors)].
        slower multiplies the usual speed. Kokoro reads a word by itself with a falling pitch, whatever its tone, and a word
        cut from a sentence is slurred.
        After a comma alone, a high last syllable often fell (安 in 平安) and a rising one stayed low (人); after a question
        mark alone, one word in five ran into the next. others: words to fill up a short list; mark: what to put after each
        word instead, for another way of saying it."""
        units = []
        for word, pinyin, slower in [*items, *others]:
            whole, per = self._word(word, pinyin)
            if re.fullmatch("[ㄋㄇㄌㄉ]ㄜ5", per[-1]):  # a word is cut from a list, where this is enough
                per = [*per[:-1], per[-1].replace("ㄜ", "ㄜə")]
                whole = "".join(per)
            little = len(word) == 1 and pinyin[0][-1] in "05"
            units.append((whole, (ZH_LITTLE_SPEED if little else ZH_WORD_SPEED) * slower, [len(p) for p in per]))
        units, spare = units[:len(items)], itertools.cycle(units[::-1])
        said = []
        while len(said) < len(units):
            # The first and last words of a list sound like a sentence's, so a spare word goes at each end. Every list
            # is about as long, since Kokoro's style depends on the length; spare words fill up a short one.
            group, n = [next(spare)], 0
            while sum(len(u[0]) + 3 for u in group) < LIST_PHONEMES:
                if len(said) + n < len(units):
                    group.append(units[len(said) + n])
                    n += 1
                else:
                    group.append(next(spare))
            said += self._listed([*group, next(spare)], mark)[1:n + 1]
        return said

    def _listed(self, group, mark):
        ps, spans, speeds = "", [], []
        for unit, speed, per in group:
            spans.append([len(ps) + n for n in itertools.accumulate([0, *per])])
            ps += unit + mark + " "
            speeds += [speed] * sum(ch in self.vocab for ch in unit) + [ZH_MARK_SPEED] * len(mark) + [ZH_WORD_SPEED]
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
        times = [[at[token[i]] for i in span] for span in spans]
        # Cut in the middle of the quietest stretch around the pause between two words.
        power = np.convolve(wav.astype(np.float64) ** 2, np.ones(480) / 480, "same")
        loud, edges, clear = np.percentile(power, 95), [0], [True]
        for (*_, end), (start, *_) in zip(times, times[1:]):
            a = int((end - 0.04) * SR)
            pause = power[a:int((start + 0.04) * SR)]
            quiet = np.where(pause <= max(pause.min() * 1.5, loud * 0.0004))[0]
            edges.append(a + int(quiet[len(quiet) // 2]))
            clear.append(bool(pause.min() <= loud * 0.0004))
        out = []
        for n, (a, b, span) in enumerate(zip(edges, [*edges[1:], len(wav)], times)):
            clip, start = trim(wav[a:b])
            out.append((clip, [round(float(x) - (a + start) / SR, 3) for x in span], all(clear[n:n + 2])))
        return out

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
        text = text.replace("LORDS", "Lords").replace("LORD", "Lord")  # said as the word; the screen keeps LORD
        text = re.sub(r"(?<=[a-z]s)’(?= [a-z])", "", text)  # Moses’ rod: a silent mark, not a closing quote
        # "I." at the end is taken for an initial, and its sound is cut off: set the full stop apart.
        text = re.sub(r"\bI(?=[.?!])", "[I](/ˈI/) ", text)
        text = rx.sub(lambda m: f"[{m.group(1)}](/{table[m.group(1)]}/)", text)
        return re.sub(r"\[([^\]]+)\]\(/([^/]+)/\)[’']s\b", _possessive, text)

    def english_verse(self, text, sounds=None):
        """Read a verse: (sound, [(word, start, end)] in seconds). sounds: the verse's part of en-verse-words.json."""
        text = re.sub(r" ?— ?", " — ", text)  # "families—20,200" would be read digit by digit
        for word, said in (sounds or {}).items():
            each = iter(said if isinstance(said, list) else itertools.repeat(said))
            text = re.sub(rf"\b{word}\b", lambda m: f"[{word}](/{next(each)}/)", text)
        text = re.sub(r"\b([Cc]ursed)\b(?= (?:is|are|be)\b)", rf"[\1](/{CURSE_ID}/)", text)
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

    def _strong(self, text):
        """Little words standing alone get full stress: read as it is inside a sentence, "they" lasts a blink. In a
        phrase of them ("go up", "is not") it falls on the last, but not on a closing to, it or a."""
        said = [(t.text, t.phonemes) for t in self.en.g2p(text)[1]]
        if any("ˈ" in ps for _, ps in said):
            return None
        at = max([i for i, (w, _) in enumerate(said) if w not in ("to", "it", "a", "an")] or [len(said) - 1])
        ps = said[at][1]
        ps = ps.replace("ˌ", "ˈ", 1) if "ˌ" in ps else re.sub(r"(?=[AIOWYaiuæɑɔəɛɜɪʊʌᵊᵻ])", "ˈ", ps, count=1)
        said[at] = said[at][0], ps
        return " ".join(f"[{w}](/{ps}/)" for w, ps in said)

    def _pair_text(self, text, end, pinned, bless_id):
        """A pair's English as the voice is given it, with the sounds of the words the tables settle."""
        if pinned:  # word by word, so a phrase keeps the times of its words
            words, sounds = text.split(), pinned.split()
            assert len(words) == len(sounds), (text, pinned)
            return " ".join(f"[{w}](/{p}/)" for w, p in zip(words, sounds)) + end
        said = text.rstrip("'") + end  # Moses' sounds like Moses
        said = re.sub(r"\b([Bb]lessed)\b", rf"[\1](/{BLESS_ID if bless_id else BLEST}/)", said)
        said = self._pin(said, PAIR_FINDER)
        if said != text + end:
            return said
        strong = self._strong(text)
        return strong + (" " if len(text) == 1 else "") + end if strong else said

    def english_word(self, text, forms, bless_id=False):
        """Read a pair's English, with short pauses between the words of a phrase. forms: the pair's Chinese
        (Traditional), which settles words with two sounds; bless_id: the verse says "blessed is/are"."""
        word = text.rstrip("?")
        pinned = pair_sounds(forms, word)
        key = (text, pinned, bless_id)
        if key not in self.said:
            sounds, speed = (None if pinned else CLEAREST.get(text) or CLEAREST.get(word)) or (None, EN_PAIR_SPEED)
            if not sounds:
                sounds = self._sounds(self._pair_text(word, ".", pinned, bless_id))
            self.said[key] = self._cut_from_sentence(sounds.rstrip(" .") + ("." if word == text else "?"), speed)
        return self.said[key]

    def _sounds(self, text):
        return "".join(ps for _, ps, _ in self.en.en_tokenize(self.en.g2p(text)[1]))

    def _cut_from_sentence(self, sounds, speed):
        """Say EN_LEAD and then these phonemes, and cut out what comes after EN_LEAD."""
        lead = self._sounds(EN_LEAD.strip()) + " "
        ps, vocab = lead + sounds, self.en.model.vocab
        speeds = [{",": EN_COMMA_SPEED}.get(ch, EN_PAIR_SPEED) for ch in lead if ch in vocab]
        speeds += [EN_GAP_SPEED if ch == " " else speed for ch in sounds if ch in vocab]
        speeds = torch.tensor([[1.0, *speeds, 1.0]], device=self.en.model.device)
        (res,) = self.en.generate_from_tokens(ps, voice=self.en_voice, speed=speeds)
        wav, frames = np.asarray(res.audio, np.float32), res.pred_dur.tolist()
        assert len(frames) == speeds.shape[1], (len(frames), ps)
        # Cut at the quietest hundredth of a second from the comma to where the word starts, and no later: the "t" of
        # "still" has a silence in it too, and cutting there leaves "till".
        start = 1 + sum(ch in vocab for ch in lead)
        a, b = (int((sum(frames[:n]) * FRAME / SR + d) * SR) for n, d in ((start - 2, -0.02), (start, 0.02)))
        cut = min(range(a, b - 240, 24), key=lambda n: float((wav[n:n + 240] ** 2).sum())) + 120
        return trim(wav[cut:])[0]


def used_sounds(en_text, pairs):
    """The entries of the sound tables a chapter uses, so correcting one name remakes only its chapters. pairs:
    [(forms of the Chinese, English)]."""
    words = set(re.findall(r"[^\W\d_]+(?:['’-][^\W\d_]+)*", en_text))
    words |= {part for w in words for part in re.split(r"['’-]", w)}
    clearest = {t: CLEAREST[t] for _, e in pairs for t in (e, e.rstrip("?")) if t in CLEAREST}
    pairs = {(forms, e.rstrip("?")) for forms, e in pairs}
    pinned = {f"{forms[0]}|{e}": pair_sounds(forms, e) for forms, e in pairs}
    return json.dumps([{w: s for w, s in EN_SOUNDS.items() if w in words or w in en_text},
                       {k: s for k, s in pinned.items() if s},
                       clearest],
                      ensure_ascii=False, sort_keys=True)

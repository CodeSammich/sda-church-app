"""Hear whether each syllable of a Chinese word sounds like itself and not like a near one (#935). words.py uses it to
choose between clips: Kokoro sometimes swallows the end of 像 xiàng, so it sounds like xiào.

The ear is Meta's MMS aligner (torchaudio's MMS_FA), a speech model that knows letters, not tones. For every syllable it
compares the spelling that was meant with each one that differs in its first consonant or in the rest, and says how much
better the best of those fits. A human reader of the same text scores over 1 for 12% of syllables and over 3 for 4%.

Meta licenses the model for non-commercial use (CC BY-NC 4.0). It only chooses between clips: nothing of it is in the
recordings.
"""
import re

import numpy as np
import torch
import torchaudio
from pypinyin.constants import PINYIN_DICT
from pypinyin.contrib.tone_convert import to_normal

INITIALS = ["zh", "ch", "sh", *"bpmfdtnlgkhjqxrzcsyw", ""]
FINALS = ("a ai an ang ao e ei en eng er i ia ian iang iao ie in ing iong iu o ong ou u ua uai uan uang ue ui un uo v ve"
          ).split()
RATE, PAD = 16000, 0.1  # samples and silent seconds the model gets
STEP = 50  # its readings in a second


def plain(syllable):
    """xiang4 -> xiang; the model has no ü."""
    return re.sub("[^a-z]", "", syllable.replace("ü", "u").replace("v", "u"))


def _split(s):
    first = next(i for i in INITIALS if s.startswith(i))
    return first, s[len(first):]


def _near():
    """{syllable: the ones that share its first consonant or the rest}"""
    every = {to_normal(p) for said in PINYIN_DICT.values() for p in said.split(",")}
    every = {plain(s) for s in every if s.isascii() and _split(s)[1] in FINALS}
    parts = {s: _split(s) for s in every}
    return {s: [z for z, q in parts.items() if z != s and (q[0] == p[0] or q[1] == p[1])] for s, p in parts.items()}


class Ear:
    def __init__(self):
        bundle = torchaudio.pipelines.MMS_FA
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.type = torch.float16 if self.device == "cuda" else torch.float32
        self.model = bundle.get_model(with_star=False).to(self.device, self.type).eval()
        self.letters, self.near = bundle.get_dict(), _near()

    def _fit(self, heard, lengths, spellings):
        """How well each spelling fits its row of heard (a log chance)."""
        codes = [[self.letters[c] for c in s] for s in spellings]
        longest = max(map(len, codes))
        targets = torch.tensor([c + [0] * (longest - len(c)) for c in codes], device=self.device)
        return -torch.nn.functional.ctc_loss(heard.transpose(0, 1), targets, lengths,
                                             torch.tensor([len(c) for c in codes], device=self.device), reduction="none")

    def __call__(self, items, rate, batch=64):
        """For each (sound, pinyin): [(how much better a near syllable fits, that syllable)], one for each syllable."""
        out, order = [None] * len(items), sorted(range(len(items)), key=lambda i: len(items[i][0]))
        for a in range(0, len(order), batch):
            some = order[a:a + batch]
            waves, pad = [items[i][0] for i in some], int(PAD * rate)
            x = np.zeros((len(some), max(map(len, waves)) + 2 * pad), np.float32)
            for row, w in zip(x, waves):
                row[pad:pad + len(w)] = w / max(0.05, float(np.abs(w).max())) / 2
            with torch.inference_mode():
                x = torchaudio.functional.resample(torch.tensor(x, device=self.device), rate, RATE)
                heard = torch.log_softmax(self.model(x.to(self.type))[0].float(), -1)
                lengths = torch.tensor([min(heard.shape[1], int((len(w) + 2 * pad) / rate * STEP)) for w in waves],
                                       device=self.device)
                meant = [[plain(p) for p in items[i][1]] for i in some]
                tries = [(row, j, z, "".join([*m[:j], z, *m[j + 1:]]))
                         for row, m in enumerate(meant) for j, s in enumerate(m) for z in self.near[s]]
                own = self._fit(heard, lengths, ["".join(m) for m in meant]).tolist()
                best = {}
                for b in range(0, len(tries), 3000):
                    part = tries[b:b + 3000]
                    rows = torch.tensor([t[0] for t in part], device=self.device)
                    for (row, j, z, _), fit in zip(part, self._fit(heard[rows], lengths[rows], [t[3] for t in part]).tolist()):
                        best[row, j] = max(best.get((row, j), (-99.0, "")), (fit - own[row], z))
            for row, i in enumerate(some):
                out[i] = [best[row, j] for j in range(len(meant[row]))]
        return out

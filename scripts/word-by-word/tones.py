"""Hear whether a Chinese word was said with the right tones (#935). words.py uses it to choose between clips.

Each syllable is judged by a small network, sounds/zh-tones.json. It gets ten points of the syllable's pitch, the pitch
just before and after it, how long it lasts, its first consonant and the tones its neighbors should have, and it says how
likely each of the five tones is. It learned them from this voice's own words, which are nearly all right:

    python tones.py    # learn again, from every clip words.py has said (OUT_DIR/words/tones.npz)
"""
import json
import os
import sys

import numpy as np
import parselmouth

HERE = os.path.dirname(os.path.abspath(__file__))
WEIGHTS = os.path.join(HERE, "sounds", "zh-tones.json")
POINTS = np.linspace(0.08, 0.92, 10)  # where in the syllable its pitch is read
STEP = 0.005  # seconds between two pitch readings
FIRST = {c: n for n, group in enumerate(("bdgjz", "ptkqc", "mnlr", "fhsx"), 1) for c in group}  # consonants bend the pitch


def pitch(wav, sr):
    """A clip's pitch in semitones from 110 Hz every STEP seconds from its start, with nan where there is none."""
    track = parselmouth.Sound(np.pad(np.asarray(wav, np.float64), sr // 20), sr).to_pitch_ac(
        time_step=STEP, pitch_floor=60, pitch_ceiling=320, voicing_threshold=0.35, silence_threshold=0.02,
        octave_jump_cost=0.6)
    hz, at = track.selected_array["frequency"], np.arange(0, len(wav) / sr, STEP)
    line = np.full(len(at), np.nan)
    if (hz > 0).any():
        near = np.clip(np.round((at + 0.05 - track.xs()[0]) / STEP).astype(int), 0, len(hz) - 1)
        line = np.where(hz[near] > 0, 12 * np.log2(np.maximum(hz[near], 1) / 110), np.nan)
    return line


def openness(wav, sr, start=0.0, end=None):
    """How open the vowel is that a syllable ends with, in Hz (its first formant): about 460 for e, 800 for a. None when
    there is too little of it. start and end: the syllable's seconds in the sound."""
    end = len(wav) / sr if end is None else end
    sound = parselmouth.Sound(np.asarray(wav[int(max(0, start - 0.03) * sr):int((end + 0.03) * sr)], np.float64), sr)
    if sound.duration < 0.09:
        return None
    track = sound.to_pitch(STEP, 60, 350)
    voiced = track.xs()[track.selected_array["frequency"] > 0]
    if len(voiced) < 8:
        return None
    formants = sound.to_formant_burg(STEP, 5, 5000, 0.025)
    return float(np.nanmedian([formants.get_value_at_time(1, t) for t in voiced[len(voiced) // 2:-2]]))


def features(line, seconds, starts, tones, pinyin):
    """One row for each syllable. starts: the seconds where the syllables start and the last one ends."""
    voiced, at = ~np.isnan(line), np.arange(len(line)) * STEP
    smooth = np.interp(at, at[voiced], line[voiced]) if voiced.sum() > 3 else np.full(len(line), -20.0)
    rows, shapes = [], []
    for a, b in zip(starts, starts[1:]):
        b = max(min(b, seconds - 0.08), a + 0.06)  # Kokoro counts the pause as part of the last sound
        inside = voiced[(at >= a) & (at <= b)]
        shapes.append((np.interp(a + (b - a) * POINTS, at, smooth), b - a, inside.mean() if len(inside) else 0))
    one = lambda n, size: np.eye(size)[n]
    for i, (shape, long, share) in enumerate(shapes):
        before = shapes[i - 1][0][-3:] if i else np.zeros(3)
        after = shapes[i + 1][0][:3] if i + 1 < len(shapes) else np.zeros(3)
        rows.append(np.concatenate([
            shape / 4, [shape.mean() / 4], np.diff(shape) / 2, before / 4, after / 4,
            [long * 3, share, i == 0, i + 1 == len(shapes), len(shapes) / 4],
            one(int(tones[i - 1]) if i else 0, 6), one(int(tones[i + 1]) if i + 1 < len(shapes) else 0, 6),
            one(FIRST.get(pinyin[i][0], 0), 5)]))
    return np.clip(np.array(rows, np.float32), -6, 6)


class Judge:
    def __init__(self, path=WEIGHTS):
        with open(path, encoding="utf-8") as f:
            self.layers = [(np.array(w, np.float32), np.array(b, np.float32)) for w, b in json.load(f)["layers"]]

    def __call__(self, rows):
        """How likely each tone (1 to 4, then light) is, for each row."""
        x = rows
        for w, b in self.layers[:-1]:
            x = np.maximum(x @ w + b, 0)
        w, b = self.layers[-1]
        x = x @ w + b
        x = np.exp(x - x.max(axis=1, keepdims=True))
        return x / x.sum(axis=1, keepdims=True)


def learn(rows, tones, seed=0, steps=9000, size=64):
    """Train the network. rows: features; tones: 1 to 5."""
    import torch
    torch.manual_seed(seed)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    x, y = torch.tensor(rows, device=device), torch.tensor(tones.astype(np.int64) - 1, device=device)
    relu, drop = torch.nn.ReLU, lambda: torch.nn.Dropout(0.1)
    net = torch.nn.Sequential(torch.nn.Linear(x.shape[1], size), relu(), drop(), torch.nn.Linear(size, size), relu(),
                              drop(), torch.nn.Linear(size, 5)).to(device)
    best = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-2)
    plan = torch.optim.lr_scheduler.OneCycleLR(best, 4e-3, total_steps=steps + 1)
    for _ in range(steps):
        some = torch.randint(len(x), (1024,), device=device)
        best.zero_grad()
        torch.nn.functional.cross_entropy(net(x[some]), y[some], label_smoothing=0.02).backward()
        best.step()
        plan.step()
    return [[layer.weight.detach().T.cpu().numpy(), layer.bias.detach().cpu().numpy()]
            for layer in net if isinstance(layer, torch.nn.Linear)]


def save(layers, path=WEIGHTS):
    text = [[np.round(part.astype(float), 3).tolist() for part in layer] for layer in layers]
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"about": "The network that hears this voice's tones, made by tones.py: each layer's weights and offsets.",
                   "layers": text}, f, separators=(",", ":"))
        f.write("\n")


def main():
    from words import WORDS_DIR
    heard = np.load(sys.argv[1] if len(sys.argv) > 1 else os.path.join(WORDS_DIR, "tones.npz"))
    rows, tones, word = heard["rows"], heard["tones"], heard["word"]
    test = word % 5 == 0  # words it doesn't learn from, to see how well it does
    path = WEIGHTS + ".test"
    save(learn(rows[~test], tones[~test]), path)
    said = Judge(path)(rows[test]).argmax(axis=1) + 1
    os.remove(path)
    print(f"right on {np.mean(said == tones[test]):.1%} of {test.sum()} syllables it hadn't heard")
    save(learn(rows, tones))


if __name__ == "__main__":
    main()

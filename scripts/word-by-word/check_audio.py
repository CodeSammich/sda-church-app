"""Check finished recordings against the pairs (#935): python check_audio.py [book …]

For every chapter in OUT_DIR: the files are the ones recorded, every verse and character is there, the times run in
order and stay inside the file, every spoken word has sound where its time says, and nothing is clipped or silent for
long. It prints each problem it finds and exits with 1 if there are any.
"""
import concurrent.futures
import hashlib
import json
import os
import subprocess
import sys

import imageio_ffmpeg
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("OUT_DIR", os.path.join(HERE, "..", "..", "build", "word-by-word"))
RATE = 8000


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def simplified(book):
    """{"3:16": the verse's Chinese characters}, from the app's Simplified text, which the voice reads."""
    contents = load(os.path.join(HERE, "..", "..", "assets", "bible", "cuv1919", "hans", f"{book}.biblejson"))["contents"]
    return {f"{c}:{v}": "".join(ch for p in parts if isinstance(p, str) for ch in p if "\u3400" <= ch <= "\u9fff")
            for c, verses in enumerate(contents) for v, parts in enumerate(verses)}


def check(chapter, recorded, pairs, text):
    base, bad = os.path.join(OUT_DIR, chapter[:3], chapter), []
    for name, want in recorded["outputs"].items():
        with open(os.path.join(OUT_DIR, chapter[:3], name), "rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != want:
                bad.append(f"{name} isn't the recorded file")
    verses = load(base + ".timings.json")["verses"]
    pcm = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-i", base + ".mp3", "-ac", "1", "-ar", str(RATE),
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    wav = np.frombuffer(pcm, np.int16).astype(np.float32)
    loud = lambda at: at * RATE < len(wav) and np.sqrt(np.mean(wav[int(at * RATE):int((at + 0.4) * RATE)] ** 2)) > 60
    if [v["ref"] for v in verses] != list(pairs):
        bad.append("the verses aren't the pairs' verses")
    last = 0.0
    for v in verses:
        ref, want = v["ref"], pairs.get(v["ref"], [])
        if not v.get("see_above") and "".join(c for c, _, _ in v["chars"]) != text.get(ref):
            bad.append(f"{ref}: the characters read aren't the app's text")
        if [p["en"] for p in v["pairs"]] != [e for _, e in want if e is not None or v.get("see_above")]:
            bad.append(f"{ref}: the English isn't the pairs' English")
        times = [t for _, a, b in v.get("chars", []) for t in (a, b)]
        spoken = [p[k] for p in v["pairs"] for k in ("zh_start", "en_start") if k in p]
        english = [t for _, a, b in v.get("en_words", []) for t in (a, b)]
        order = [v["start"], *times, *spoken, *english, v["end"]]
        if any(b < a - 0.02 for a, b in zip([last] + order, order)):
            bad.append(f"{ref}: its times aren't in order")
        silent = [t for t in spoken + ([v["en_start"]] if "en_start" in v else []) if not loud(t)]
        if silent:
            bad.append(f"{ref}: no sound at {silent}")
        last = v["end"]
    seconds = len(wav) / RATE
    if last > seconds or abs(seconds / 60 - recorded["minutes"]) > 0.1:
        bad.append(f"the times end at {last:.1f} s and the sound at {seconds:.1f} s")
    if np.mean(np.abs(wav) >= 32700) > 0.0001:
        bad.append("the sound is clipped")
    tenth = np.sqrt(np.mean(wav[:len(wav) // 800 * 800].reshape(-1, 800) ** 2, axis=1)) < 30
    edges = np.flatnonzero(np.diff(np.concatenate([[0], tenth, [0]])))
    if len(edges) and np.max(edges[1::2] - edges[::2]) > 40:
        bad.append("more than 4 seconds of silence")
    return chapter, seconds, bad


def main():
    manifest, pairs, text = load(os.path.join(OUT_DIR, "manifest.json")), {}, {}
    for book in sys.argv[1:] or sorted(f[:-5] for f in os.listdir(os.path.join(HERE, "pairs"))):
        text[book] = simplified(book)
        for ref, verse in load(os.path.join(HERE, "pairs", f"{book}.json"))["verses"].items():
            pairs.setdefault(f"{book}-{int(ref.split(':')[0]):02d}", {})[ref] = verse
    problems = [f"{c}: not recorded" for c in pairs if c not in manifest]
    made = [c for c in pairs if c in manifest]
    with concurrent.futures.ProcessPoolExecutor(max(1, (os.cpu_count() or 2) - 1)) as pool:
        results = list(pool.map(check, made, [manifest[c] for c in made], [pairs[c] for c in made],
                                [text[c[:3]] for c in made], chunksize=4))
    problems += [f"{c}: {b}" for c, _, bad in results for b in bad]
    print("\n".join(problems) or "No problems.")
    print(f"{len(made)} of {len(pairs)} chapters, {sum(s for _, s, _ in results) / 3600:.1f} hours, {len(problems)} problems")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()

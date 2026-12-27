"""Make the word-by-word audio (#935) for a book, one mp3 per chapter.

    python make_book.py jhn            # every chapter
    python make_book.py jhn 3 4        # just these chapters
    FORCE=1 python make_book.py jhn 3  # remake even if nothing changed

Each verse is the CUV verse, then every word of it (the Chinese, then its English), then the BSB verse. The single
Chinese words come from words.py, which says each of the Bible's words once and checks it.

It reads pairs/<book>.json, sounds/ and the app's Bible texts, and writes to OUT_DIR (build/word-by-word unless set):
- <book>/<book>-NN.mp3, 48 kbps mono;
- <book>/<book>-NN.timings.json, the times in seconds of each verse, character, pair and English word;
- <book>/<book>-NN.report.md, anything worth a listen;
- manifest.json, a hash of what went into each chapter and what came out. A chapter is skipped while what goes into
  it is unchanged, so a corrected pair or name remakes only the chapters that use it.
"""
import fcntl
import hashlib
import itertools
import json
import os
import re
import subprocess
import sys
import tempfile
import time

import imageio_ffmpeg
import numpy as np
import soundfile as sf

import voices
import words
from readings import REPO, app_pinyin, is_han, verse_readings
from voices import SR, finish

HERE = os.path.dirname(os.path.abspath(__file__))
BIBLE = os.path.join(REPO, "assets", "bible")
OUT_DIR = os.environ.get("OUT_DIR", os.path.join(REPO, "build", "word-by-word"))
BITRATE = "48k"  # 48, 64 and 96 sounded the same
GAP = dict(after_zh_verse=1.0, zh_en=0.5, after_pair=0.9, before_en_verse=0.4, between_verses=1.6)  # seconds
VERSE_SOUNDS = json.load(open(os.path.join(HERE, "sounds", "en-verse-words.json"), encoding="utf-8"))["verses"]
ZH_WAYS = json.load(open(os.path.join(HERE, "sounds", "zh-verse-ways.json"), encoding="utf-8"))["verses"]
MERGED = "见上节"  # "see the verse above": the CUV put this verse's words in the one before


def cuv(book, script):
    """{chapter: {verse: text}}, without the notes, headings and full-width spaces."""
    contents = json.load(open(os.path.join(BIBLE, "cuv1919", script, f"{book}.biblejson"), encoding="utf-8"))["contents"]
    return {c: {v: "".join(p for p in parts if isinstance(p, str)).replace("\u3000", "")
                for v, parts in enumerate(verses) if parts}
            for c, verses in enumerate(contents) if verses}


def bsb(book):
    """{chapter: {verse: text}}"""
    out = {}
    for ch in json.load(open(os.path.join(BIBLE, "bsb", f"{book}.biblejson"), encoding="utf-8"))["chapters"]:
        for item in ch["chapter"]["content"] if ch else []:
            if item.get("type") == "verse":
                text = " ".join(p if isinstance(p, str) else p.get("text", "") for p in item["content"])
                text = re.sub(r"\s+([,.;:!?’”)\]])", r"\1", re.sub(r"\s+", " ", text))
                out.setdefault(ch["chapter"]["number"], {})[item["number"]] = re.sub(r"([“‘(\[])\s+", r"\1", text).strip()
    return out


def load_pairs(book):
    """{chapter: {"verses": {verse: [[Chinese, English]]}, "readings": {ref: […]}}}. A word joined with the grammar word
    after it also has the two apart: ["神的", "God's", [["神", "God"], ["的", None]]]."""
    data, out = json.load(open(os.path.join(HERE, "pairs", f"{book}.json"), encoding="utf-8")), {}
    for ref, pairs in data["verses"].items():
        c, v = map(int, ref.split(":"))
        out.setdefault(c, {"verses": {}, "readings": {}})["verses"][v] = pairs
    for ref, chosen in data["readings"].items():
        out[int(ref.split(":")[0])]["readings"][ref] = chosen
    return out


def forms(zh, _, apart=()):
    """A word, then it with fewer and fewer of the grammar words joined to it: 所念的, 所念, 念的, 念."""
    main = [bool(e) for _, e in apart]
    runs = [(a, b) for n in range(len(apart), 0, -1) for a in range(len(apart) - n + 1) for b in [a + n]
            if sum(main[a:b]) == sum(main)]
    return tuple("".join(z for z, _ in apart[a:b]) for a, b in runs) or (zh,)


def chapter_verses(book, c, chapter, hant, hans, en):
    """What each verse says, with the pairs in Simplified characters (the voice's) by position."""
    missing = set(hant[c]) ^ set(chapter["verses"])
    assert not missing, f"{book} {c}: pairs and text have different verses: {sorted(missing)}"
    verses = []
    for v, pairs in sorted(chapter["verses"].items()):
        han_t, han_s = ("".join(ch for ch in text[c][v] if is_han(ch)) for text in (hant, hans))
        assert "".join(z for z, *_ in pairs) == han_t, f"{book} {c}:{v}: the pairs don't cover the verse"
        assert len(han_t) == len(han_s), f"{book} {c}:{v}: Traditional and Simplified differ in length"
        apart = [part for pair in pairs for part in (pair[2] if len(pair) > 2 else [pair])]
        assert "".join(z for z, _ in apart) == han_t, f"{book} {c}:{v}: a joined word isn't the sum of its parts"
        ends = lambda words: [0, *itertools.accumulate(len(w[0]) for w in words)]
        simplified, split = ([han_s[a:b] for a, b in itertools.pairwise(ends(words))] for words in (pairs, apart))
        verses.append({"ref": f"{c}:{v}", "text": hans[c][v], "han": han_s, "han_t": han_t, "zh": simplified,
                       "forms": [forms(*pair) for pair in pairs],
                       "en": [e for _, e, *_ in pairs], "split": split, "apart": apart,
                       "bsb": en.get(c, {}).get(v), "en_sounds": VERSE_SOUNDS.get(f"{book} {c}:{v}"),
                       "way": ZH_WAYS.get(f"{book} {c}:{v}")})
    for x, app in zip(verses, app_pinyin([x["text"] for x in verses])):
        x["pinyin"] = verse_readings(book, x["ref"], x["text"], x.pop("apart"), app,
                                     chapter["readings"].get(x["ref"], ()))
    return verses


def all_verses(book, want=()):
    """Every chapter of a book, or those wanted: (its number, chapter_verses)."""
    hant, hans, en, pairs = cuv(book, "hant"), cuv(book, "hans"), bsb(book), load_pairs(book)
    for c in want or sorted(pairs):
        yield c, chapter_verses(book, c, pairs[c], hant, hans, en)


def make_chapter(reader, library, name, verses, out_dir):
    started = time.time()
    parts, timings, report = [], [], []
    length = 0

    def put(wav):
        nonlocal length
        at = length / SR
        parts.append(wav)
        length += len(wav)
        return at

    def silence(seconds):
        put(np.zeros(int(seconds * SR), np.float32))

    def english_verse(x, entry):
        wav, times = reader.english_verse(x["bsb"], x["en_sounds"])
        at = put(finish(wav))
        entry["en_start"] = round(at, 2)
        entry["en_words"] = [[w, round(at + a, 2), round(at + b, 2)] for w, a, b in times]

    clips = {}
    for word, pinyin in (w for x in verses if x["han"] != MERGED for w in words.chapter_words([x])):
        key = words.word_key(word, pinyin)
        if key not in clips:
            clips[key] = finish(library.clip(word, pinyin))
            if library.doubt(word, pinyin) > 0:
                report.append(f"- word to check: {key}")

    for x in verses:
        if x["han"] == MERGED:
            entry = {"ref": x["ref"], "start": round(length / SR, 2), "see_above": True,
                     "pairs": [{"zh": z, "en": e, "said": False} for z, e in zip(x["zh"], x["en"])]}
            if x["bsb"]:
                english_verse(x, entry)
            report.append(f"- {x['ref']}: 見上節 (merged into the verse before): English only")
        else:
            way = x["way"] or {}
            slower, sounds = ({int(i): value for i, value in way.get(k, {}).items()} for k in ("slower", "sounds"))
            wav, times = reader.chinese(x["text"], x["split"], x["pinyin"], voices.ZH_VERSE_SPEED, slower, way.get("length"),
                                        way.get("alone", ()), sounds)
            start = put(finish(wav))
            silence(GAP["after_zh_verse"])
            blessed_is = bool(x["bsb"] and re.search(r"\bblessed (?:is|are)\b", x["bsb"], re.I))
            pairs = []
            for (word, pinyin), z, zh_forms, e in zip(words.chapter_words([x]), x["zh"], x["forms"], x["en"]):
                zh_start = put(clips[words.word_key(word, pinyin)])
                silence(GAP["zh_en"])
                en_start = put(finish(reader.english_word(e, zh_forms, blessed_is and not e.startswith("be "))))
                silence(GAP["after_pair"])
                pairs.append({"zh": z, "en": e, "zh_start": round(zh_start, 2), "en_start": round(en_start, 2)})
            entry = {"ref": x["ref"], "start": round(start, 2), "zh_start": round(start, 2),
                     "chars": [[ch, round(start + a, 2), round(start + b, 2)] for ch, a, b in times], "pairs": pairs}
            odd = [f"{ch} {b - a:.2f}s" for ch, a, b in times if not 0.04 <= b - a <= 1.3]  # ~1 s before a pause is normal
            if odd:
                report.append(f"- {x['ref']}: character times to check: {', '.join(odd)}")
            if x["bsb"]:
                silence(GAP["before_en_verse"])
                english_verse(x, entry)
            else:
                report.append(f"- {x['ref']}: no BSB verse; Chinese and pairs only")
        entry["end"] = round(length / SR, 2)
        silence(GAP["between_verses"])
        timings.append(entry)

    audio = np.concatenate(parts)
    base = os.path.join(out_dir, name)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        sf.write(tmp.name, audio, SR)
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-i", tmp.name, "-ac", "1",
                        "-b:a", BITRATE, "-map_metadata", "-1", base + ".mp3"], check=True)
    with open(base + ".timings.json", "w", encoding="utf-8") as f:
        json.dump({"chapter": name, "verses": timings}, f, ensure_ascii=False, separators=(",", ":"))
    total = sum("zh_start" in p for t in timings for p in t["pairs"])
    with open(base + ".report.md", "w", encoding="utf-8") as f:
        f.write(f"# {name}\n\n{len(verses)} verses, {length / SR / 60:.1f} min, {total} words said, {len(clips)} of them "
                f"different; made in {time.time() - started:.0f}s.\n\n"
                + ("\n".join(report) or "Nothing to note.") + "\n")
    return length / SR


def sha(*parts):
    h = hashlib.sha256()
    for p in parts:
        h.update(p if isinstance(p, bytes) else p.encode())
    return h.hexdigest()


def file_sha(path):
    return sha(open(path, "rb").read())


def main():
    book, want = sys.argv[1], [int(a) for a in sys.argv[2:]]
    out_dir, manifest_path = os.path.join(OUT_DIR, book), os.path.join(OUT_DIR, "manifest.json")
    os.makedirs(out_dir, exist_ok=True)
    code = [file_sha(os.path.join(HERE, f)) for f in ("make_book.py", "voices.py")]
    library = words.Library()
    read_manifest = lambda: json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}
    manifest, reader = read_manifest(), None
    for c, verses in all_verses(book, want):
        name = f"{book}-{c:02d}"
        said = list(words.chapter_words([x for x in verses if x["han"] != MERGED]))
        if any(words.word_key(*w) not in library.index for w in said):
            reader = reader or voices.Reader()
            library.add(reader, said)
        clips = {k: library.index[k] for k in sorted({words.word_key(*w) for w in said})}
        sounds = voices.used_sounds(" ".join([x["bsb"] or "" for x in verses] + [e for x in verses for e in x["en"]]),
                                    [p for x in verses for p in zip(x["forms"], x["en"])])
        inputs = sha(*code, json.dumps(verses, ensure_ascii=False, sort_keys=True), sounds, json.dumps(clips))
        outputs = [os.path.join(out_dir, name + end) for end in (".mp3", ".timings.json")]
        if manifest.get(name, {}).get("inputs") == inputs and all(map(os.path.exists, outputs)) and not os.environ.get("FORCE"):
            print(f"{name}: unchanged, skipped", flush=True)
            continue
        reader = reader or voices.Reader()
        seconds = make_chapter(reader, library, name, verses, out_dir)
        with open(manifest_path + ".lock", "w") as lock:  # two books can be made at once
            fcntl.flock(lock, fcntl.LOCK_EX)
            manifest = read_manifest()
            manifest[name] = {"inputs": inputs, "minutes": round(seconds / 60, 1),
                              "outputs": {os.path.basename(p): file_sha(p) for p in outputs}}
            with open(manifest_path + ".new", "w") as f:
                json.dump(manifest, f, indent=1, sort_keys=True)
            os.replace(manifest_path + ".new", manifest_path)
        print(f"{name}: {seconds / 60:.1f} min", flush=True)


if __name__ == "__main__":
    main()

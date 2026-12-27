"""Pack the finished recordings for sharing (#935).

    python make_zips.py            # reads OUT_DIR, writes ZIP_DIR (OUT_DIR/zips unless set)

It writes:
- cuv-word-by-word-audio.zip: every chapter's mp3, in one file;
- cuv-word-by-word-audio-1-gen-….zip and so on: the same mp3s in Bible order, in parts small enough for a GitHub
  release (2 GiB a file);
- cuv-word-by-word-timings.zip: the times of every verse, character, pair and English word;
- cuv-word-by-word-words.zip: the chosen clip of every Chinese word (words.py), to make the recordings again with;
- SHA256SUMS.txt.

It stops if a chapter is missing or a file isn't the one that was recorded. The mp3s are stored as they are, because
zipping doesn't make them smaller.
"""
import concurrent.futures
import hashlib
import json
import os
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("OUT_DIR", os.path.join(HERE, "..", "..", "build", "word-by-word"))
ZIP_DIR = os.environ.get("ZIP_DIR", os.path.join(OUT_DIR, "zips"))
PART_BYTES = int(1.9 * 1024 ** 3)
BOOKS = ("gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan "
         "hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti "
         "2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev").split()
README = """Chinese Union Version, word by word (for learning English)

One recording for each chapter of the Bible. Each verse is read in Mandarin (Chinese Union Version, 1919), then its
words one at a time with their English, then the whole verse in English (Berean Standard Bible).

The word-by-word English is machine translated, for learning English only. It is not a Bible translation. The voices
are computer voices (Kokoro).

Files are named by book and chapter: jhn/jhn-03.mp3 is John 3. The books, in order:
{books}

Both Bible texts are in the public domain. The recordings, the word pairs and the scripts that made them are free to
use under the Apache License 2.0:
https://github.com/New-York-Chinese-Seventh-day-Adventist/sda-church-app/tree/main/scripts/word-by-word
"""


def sha(path):
    with open(path, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def pack(name, files, how):
    path = os.path.join(ZIP_DIR, name)
    with zipfile.ZipFile(path + ".new", "w", how) as z:
        z.writestr("README.txt", README.format(books=" ".join(BOOKS)))
        for f in files:
            z.write(os.path.join(OUT_DIR, f), f)
    with zipfile.ZipFile(path + ".new") as z:
        assert z.testzip() is None and len(z.namelist()) == len(files) + 1, name
    os.replace(path + ".new", path)
    return name, len(files), os.path.getsize(path), sha(path)


def pack_words(name):
    """words.py adds a better clip at the end of words.i16 and leaves the old one in. Only the ones in use are packed."""
    folder, path, index, at = os.path.join(OUT_DIR, "words"), os.path.join(ZIP_DIR, name), {}, 0
    with open(os.path.join(folder, "words.json"), encoding="utf-8") as f:
        words = json.load(f)
    with (zipfile.ZipFile(path + ".new", "w", zipfile.ZIP_DEFLATED) as z,
          open(os.path.join(folder, "words.i16"), "rb") as sound):
        with z.open("words/words.i16", "w") as out:
            for word, (start, length, *rest) in words.items():
                sound.seek(start * 2)
                index[word] = [at, length, *rest]
                at += out.write(sound.read(length * 2)) // 2
        z.writestr("words/words.json", json.dumps(index, ensure_ascii=False))
        z.write(os.path.join(folder, "heard.json"), "words/heard.json")
    with zipfile.ZipFile(path + ".new") as z:
        assert z.testzip() is None and z.getinfo("words/words.i16").file_size == 2 * at, name
    os.replace(path + ".new", path)
    return name, 3, os.path.getsize(path), sha(path)


def main():
    with open(os.path.join(OUT_DIR, "manifest.json")) as f:
        manifest = json.load(f)
    chapters = []
    for book in BOOKS:
        with open(os.path.join(HERE, "pairs", f"{book}.json"), encoding="utf-8") as f:
            count = {int(ref.split(":")[0]) for ref in json.load(f)["verses"]}
        chapters += [f"{book}-{c:02d}" for c in sorted(count)]
    missing = [c for c in chapters if c not in manifest]
    assert not missing, f"not recorded yet: {missing}"
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        recorded = [(os.path.join(OUT_DIR, c[:3], f), h) for c in chapters for f, h in manifest[c]["outputs"].items()]
        wrong = [p for (p, h), got in zip(recorded, pool.map(sha, [p for p, _ in recorded])) if got != h]
    assert not wrong, f"not the recorded files: {wrong}"

    mp3s = [f"{c[:3]}/{c}.mp3" for c in chapters]
    parts, size = [[]], 0
    for book in BOOKS:  # a book is never split between parts
        files = [f for f in mp3s if f.startswith(book + "/")]
        book_size = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in files)
        if parts[-1] and size + book_size > PART_BYTES:
            parts.append([])
            size = 0
        parts[-1] += files
        size += book_size
    os.makedirs(ZIP_DIR, exist_ok=True)
    jobs = [("cuv-word-by-word-audio.zip", mp3s, zipfile.ZIP_STORED)]
    jobs += [(f"cuv-word-by-word-audio-{i}-{'-to-'.join(dict.fromkeys([p[0][:3], p[-1][:3]]))}.zip", p, zipfile.ZIP_STORED)
             for i, p in enumerate(parts, 1)]
    jobs += [("cuv-word-by-word-timings.zip", [f[:-4] + ".timings.json" for f in mp3s], zipfile.ZIP_DEFLATED)]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        words = pool.submit(pack_words, "cuv-word-by-word-words.zip")
        done = [*pool.map(lambda j: pack(*j), jobs), words.result()]
    with open(os.path.join(ZIP_DIR, "SHA256SUMS.txt"), "w") as f:
        f.writelines(f"{h}  {name}\n" for name, _, _, h in done)
    for name, n, size, _ in done:
        print(f"{name}: {n} files, {size / 1024 ** 3:.2f} GiB")


if __name__ == "__main__":
    main()

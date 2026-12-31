"""Make the whole Bible's word-by-word audio (#935), a book at a time. It's safe to stop and start again.

    nohup python make_bible.py > bible.log 2>&1 &

It runs words.py for the single words, then make_book.py for John, then the rest of the New Testament, then the Old, and skips the chapters already made.
When a chapter fails, it goes on with the next and lists the failure in OUT_DIR/failed.txt; ten failures stop it.
WORKERS=2 makes two books at once, for an 8 GB graphics card. Each is held to its share of the card's memory: when they
overfill it, everything slows to a crawl.
"""
import concurrent.futures
import os
import re
import subprocess
import sys
import threading

from make_book import HERE, OUT_DIR, load_pairs

OT = ("gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos "
      "jol amo oba jon mic nam hab zep hag zec mal").split()
NT = ("mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud "
      "rev").split()
failed, lock = [], threading.Lock()


def run(book):
    left = sorted(load_pairs(book))
    while left and len(failed) < 10:
        p = subprocess.Popen([sys.executable, "-W", "ignore", "make_book.py", book, *map(str, left)], cwd=HERE,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        tail = []
        for line in p.stdout:
            done = re.match(rf"{book}-(\d+): ", line)
            if done:
                left.remove(int(done.group(1)))
                print(line, end="", flush=True)
            tail = (tail + [line])[-15:]
        if p.wait() == 0:
            break
        if left:  # the first chapter not made is the one that failed
            name = f"{book}-{left.pop(0):02d}"
            with lock:
                failed.append(name)
                print(f"FAILED {name}\n" + "".join(tail), flush=True)


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    subprocess.run([sys.executable, "-W", "ignore", "words.py"], cwd=HERE, check=True)
    workers = int(os.environ.get("WORKERS", 1))
    if workers > 1:
        os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF",
                              f"per_process_memory_fraction:{0.66 / workers:.2f},garbage_collection_threshold:0.8")
    with concurrent.futures.ThreadPoolExecutor(workers) as pool:
        list(pool.map(run, ["jhn"] + [b for b in NT if b != "jhn"] + OT))
    with open(os.path.join(OUT_DIR, "failed.txt"), "w") as f:
        f.writelines(name + "\n" for name in failed)
    print("STOPPED: 10 chapters failed" if len(failed) >= 10 else "ALL DONE", "; failed:", failed or "none", flush=True)

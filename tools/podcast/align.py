# /// script
# requires-python = "==3.12.*"
# dependencies = ["torch==2.8.0", "torchaudio==2.8.0", "numpy", "num2words"]
# ///
"""Forced alignment of transcript turns to audio, for podcast.py: when each turn starts, in seconds.

Reads [{"audio": path, "texts": [turn text, ...]}, ...] on stdin and prints one JSON line per job:
{"audio": path, "starts": [s | null per turn] | null, "reason": why starts is null, "stats": {...}}.

torchaudio's MMS_FA (wav2vec2, CTC) runs locally. Long episodes are aligned in blocks of about a minute of text
against a window of audio from where the previous block ended, a star token at the window's end soaking up
the audio past the block, so memory stays small however long the episode.
"""

import json
import re
import subprocess
import sys
import unicodedata
import warnings

import torch
import torchaudio.functional as F
from num2words import num2words
from torchaudio.pipelines import MMS_FA

warnings.filterwarnings("ignore", message=".*forced_align has been deprecated")
SR, HOP = 16000, 320  # one emission frame per 20 ms
dev = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
model = MMS_FA.get_model(with_star=True, dl_kwargs={"progress": False}).to(dev)
DICT = MMS_FA.get_dict(star="*")


def words(text: str) -> list[str]:
    """The text as the aligner's lowercase a-z' words, numbers spelled out, everything else dropped."""
    t = unicodedata.normalize("NFKD", text.replace("’", "'").replace("%", " percent")).lower()
    t = re.sub(r"\d+", lambda m: " " + num2words(int(m.group()), to="year" if 1100 <= int(m.group()) <= 2099 and len(m.group()) == 4 else "cardinal") + " ", t)
    return [w for w in (re.sub(r"[^a-z']", "", x).strip("'") for x in re.split(r"[\s\-–—/]+", t)) if w]


def emission(path: str) -> torch.Tensor:
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    x = torch.frombuffer(bytearray(pcm), dtype=torch.float32)
    n, ctx, out = 30 * SR, SR, []  # 30 s chunks, with a second of context either side
    with torch.inference_mode():
        for s in range(0, len(x), n):
            a, b = max(0, s - ctx), min(len(x), s + n + ctx)
            e, _ = model(x[a:b].unsqueeze(0).to(dev))
            k = (s - a) // HOP
            out.append(e[0, k : k + (min(s + n, len(x)) - s) // HOP].cpu())
    return torch.cat(out)


def align(path: str, texts: list[str]) -> dict:
    em = emission(path)
    T, dur = len(em), len(em) * HOP / SR
    ws = [(i, w) for i, t in enumerate(texts) for w in words(t)]
    spc = dur / max(1, sum(len(w) for _, w in ws))  # seconds per character, for sizing windows
    onset, score, end, cur, i = [], [], [], 0, 0
    while i < len(ws):
        j, n = i, 0
        while j < len(ws) and (n < 1000 or j == i):
            n += len(ws[j][1])
            j += 1
        hi = cur + int((n * spc * 1.6 + 30) * SR / HOP)
        if hi >= T:  # the window reaches the end: the rest of the text goes in, no star
            hi, j = T, len(ws)
        block = [w for _, w in ws[i:j]]
        tok = [DICT[c] for w in block for c in w] + ([DICT["*"]] if hi < T else [])
        if hi - cur < len(tok) * 2:
            return {"starts": None, "reason": f"ran out of audio at word {i} of {len(ws)}"}
        al, sc = F.forced_align(em[cur:hi].unsqueeze(0), torch.tensor([tok], dtype=torch.int32), blank=0)
        spans = F.merge_tokens(al[0], sc[0].exp())
        k = 0
        for w in block:
            sp = spans[k : k + len(w)]
            k += len(w)
            onset.append((cur + sp[0].start) * HOP / SR)
            end.append((cur + sp[-1].end) * HOP / SR)
            score.append(sum(s.score * len(s) for s in sp) / sum(len(s) for s in sp))
        cur, i = cur + spans[k - 1].end, j
    starts = [None] * len(texts)
    for (t, _), s in zip(ws, onset):
        if starts[t] is None:
            starts[t] = round(s, 2)
    gaps = [b - a for a, b in zip(end, onset[1:])]
    st = {"duration": round(dur, 1), "words": len(ws), "score": round(sum(score) / max(1, len(score)), 3),
          "weak": round(sum(s < 0.2 for s in score) / max(1, len(score)), 3), "gap": round(max(gaps, default=0), 1),
          "first": onset[0] if onset else None, "tail": round(dur - end[-1], 1) if end else None}
    s = [x for x in starts if x is not None]
    why = ("no words" if not s else "starts not increasing" if any(b < a for a, b in zip(s, s[1:])) else
           "first turn starts late" if s[0] > 10 else "past the end" if s[-1] >= dur else
           "low confidence" if st["score"] < 0.5 or st["weak"] > 0.25 else
           "long gap between words" if st["gap"] > 20 else "audio left over after the last word" if st["tail"] > 30 else None)
    return {"starts": None if why else starts, "reason": why, "stats": st}


for job in json.load(sys.stdin):
    try:
        r = align(job["audio"], job["texts"])
    except Exception as e:  # one bad file must not stop the rest
        r = {"starts": None, "reason": f"{type(e).__name__}: {e}"}
    print(json.dumps({"audio": job["audio"], **r}), flush=True)

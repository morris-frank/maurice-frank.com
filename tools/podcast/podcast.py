"""The podcast feed: every <id>/*.episode.json in the bucket mirror, from any producer, as episodes.json + feed.xml.

  build            write episodes.json and feed.xml from the episode files and copy the mirror up with rclone
  add FILE ...     make an episode from an audio file: transcribe, let `llm` propose title and summary, edit, build
  rm ID            delete an episode folder locally and in the bucket, then build
  note ID          edit the episode's <id>.notes.md (tags, and one note per `- ` line, `mm:ss` optional), then build

An episode with a <id>.unlisted file beside its episode file opens from its direct link but is left out of the list and feed.

Notes live beside the episode file, not in it, because nblm rewrites its episode files on every publish.

nblm writes its own episode files and runs `build`; other tools never know about this site: `add` pulls from them.
"""

import argparse
import array
import hashlib
import html
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from email.utils import format_datetime
from pathlib import Path

MEDIA = Path("~/b2/morris-media/podcast").expanduser()  # local mirror of the bucket's podcast/
REMOTE = "B2:morris-media/podcast"
CDN = "https://cdn.maurice-frank.com/morris-media/podcast/"
URL = "https://maurice-frank.com/podcast/"
TITLE, AUTHOR = "Audio overviews", "Maurice Frank"
DISCLAIMER = "AI-generated audio, not a publication."
ALIGN = Path(__file__).with_name("align.py")
KINDS = ("notebooklm", "narration", "explainer", "recording")
PROMPT = """Below is the transcript of a podcast episode. Reply with only a JSON object:
{"title": "<a plain title of at most eight words>", "summary": ["<paragraph>", "<paragraph>"]}
The summary is two or three short paragraphs saying what the episode covers and argues. Name no sources or
citations that the transcript does not name itself."""


def duration(a: Path) -> int:
    out = subprocess.run(["afinfo", str(a)], capture_output=True, text=True).stdout
    return round(float(m.group(1))) if (m := re.search(r"estimated duration: ([\d.]+)", out)) else 0


def peaks(a: Path, n: int = 120) -> list[float]:
    """n loudness bars (RMS per slice, stretched to 0.1..1 since speech is evenly loud) for the player's waveform."""
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(a), "-ac", "1", "-ar", "4000", "-f", "s16le", "-"], check=True, capture_output=True).stdout
    x = array.array("h", pcm[: len(pcm) // 2 * 2])
    k = max(1, len(x) // n)
    rms = [(sum(v * v for v in x[i * k : (i + 1) * k]) / k) ** 0.5 for i in range(n)]
    lo, hi = min(rms), max(rms)
    return [round(0.1 + 0.9 * (r - lo) / ((hi - lo) or 1), 2) for r in rms]


def turns(md: Path) -> list[dict]:
    """Speaker turns of a cappy transcript, frontmatter and comments dropped."""
    body = re.sub(r"\A---\n.*?\n---\n|<!--.*?-->", "", md.read_text(), flags=re.S)
    return [{"speaker": w, "text": t} for w, t in re.findall(r"^(\w{1,3}): (.+)$", body, re.M)]


def notes(p: Path) -> tuple[list[str], list[str]]:
    """Tags and notes of an episode's <id>.notes.md: `tags: a, b` in its frontmatter, then one note per `- ` line."""
    if not (f := p.with_name(p.name.replace(".episode.json", ".notes.md"))).exists():
        return [], []
    t = f.read_text()
    tags = re.search(r"^tags:[ \t]*\[?(.*?)\]?[ \t]*$", t, re.M)
    body = re.sub(r"\A---\n.*?\n---\n", "", t, flags=re.S)
    return [x.strip() for x in tags.group(1).split(",") if x.strip()] if tags else [], re.findall(r"^- (.+)$", body, re.M)


def transcript_html(p: Path, ep: dict) -> str | None:
    """Write <id>.transcript.html from the transcript JSON for the feed's podcast:transcript; its URL, or None."""
    if not (ep.get("transcript") or {}).get("json") or not (j := p.parent / ep["transcript"]["json"].rsplit("/", 1)[-1]).exists():
        return None
    e = html.escape
    body = "".join(f"<p><b>{e(t['speaker'])}:</b> {e(t['text'])}</p>\n" for t in json.loads(j.read_text())["turns"])
    (p.parent / j.name.replace(".json", ".html")).write_text(f'<!doctype html>\n<meta charset="utf-8">\n<title>{e(ep["title"])}</title>\n{body}')
    return ep["transcript"]["json"].removesuffix(".json") + ".html"


def align() -> bool:
    """Each turn's start in each audio file, by forced alignment (align.py, which uv runs), into the transcript JSON
    as `starts`: {voicing label as in voicings ("original", "revoiced"): seconds}. Cached per audio file in
    <stem>.align.json beside it, keyed by its size, mtime and the turns' text; a file whose alignment looked
    wrong is cached with the reason and its turns get no start. True if any transcript changed."""
    eps, jobs, changed = [], [], False
    for p in MEDIA.glob("*/*.episode.json"):
        ep = json.loads(p.read_text())
        if not (u := (ep.get("transcript") or {}).get("json")) or not (j := p.parent / u.rsplit("/", 1)[-1]).exists():
            continue
        stem = ep["audio"]["url"].rsplit("/", 1)[-1].split(".")[0]
        texts = [t["text"] for t in json.loads(j.read_text())["turns"]]
        th = hashlib.sha256("\n".join(texts).encode()).hexdigest()[:16]
        c = p.parent / f"{stem}.align.json"
        cache = json.loads(c.read_text()) if c.exists() else {}
        keys = {a.name: f"{a.stat().st_size}:{int(a.stat().st_mtime)}:{th}" for a in p.parent.glob(f"{stem}.*") if a.suffix in (".m4a", ".mp3")}
        jobs += [{"audio": str(p.parent / a), "texts": texts, "key": k} for a, k in keys.items() if cache.get(a, {}).get("key") != k]
        eps.append((j, c, keys))
    if jobs and shutil.which("uv"):
        print(f"aligning {len(jobs)} audio files", file=sys.stderr)
        proc = subprocess.Popen(["uv", "run", "-q", "--script", str(ALIGN)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        proc.stdin.write(json.dumps(jobs))
        proc.stdin.close()
        key = {x["audio"]: x["key"] for x in jobs}
        for line in proc.stdout:  # one result per file, cached as it comes so an interrupted run keeps its work
            r = json.loads(line)
            a = Path(r["audio"])
            c = a.parent / f"{a.name.split('.')[0]}.align.json"
            cache = json.loads(c.read_text()) if c.exists() else {}
            cache[a.name] = {"key": key[r["audio"]], "starts": r["starts"], "reason": r["reason"]}
            c.write_text(json.dumps(cache))
            print(f"  {a.name}: {r['reason'] or 'aligned'}", file=sys.stderr)
        proc.wait()
    for j, c, keys in eps:
        cache = json.loads(c.read_text()) if c.exists() else {}
        ok = {("revoiced" if ".revoiced." in a else "original"): r["starts"] for a, r in cache.items() if r["key"] == keys.get(a) and r["starts"]}
        d = json.loads(j.read_text())
        new = {**d, "turns": [{k: v for k, v in t.items() if k != "starts"} for t in d["turns"]]}
        for i, t in enumerate(new["turns"]):
            if s := {v: st[i] for v, st in ok.items() if st[i] is not None}:
                t["starts"] = s
        if new != d:
            j.write_text(json.dumps(new, indent=1, ensure_ascii=False))
            changed = True
    return changed


def build() -> None:
    """Publish first so new episodes go live at once, then align and publish again if any transcript gained starts."""
    publish()
    if align():
        publish()


def publish() -> None:
    since = (MEDIA / "episodes.json").stat().st_mtime if (MEDIA / "episodes.json").exists() else 0
    eps = []
    for p in MEDIA.glob("*/*.episode.json"):
        ep = json.loads(p.read_text())
        ep.setdefault("notebook", {"id": None, "title": ""})
        a = p.parent / ep["audio"]["url"].rsplit("/", 1)[-1]
        if "peaks" not in ep and ep["audio"].get("type", "").startswith("audio/") and a.exists():
            ep["peaks"] = peaks(a)  # cached in the episode file, so each is computed once
            p.write_text(json.dumps(ep, indent=1, ensure_ascii=False) + "\n")
        ep["tags"], ep["notes"] = notes(p)
        # every audio file of the episode (the original and its revoicing) as a voicing the page can switch to
        vs = sorted(x for x in p.parent.glob(f"{a.name.split('.')[0]}.*") if x.suffix in (".m4a", ".mp3"))
        if len(vs) > 1:
            ep["voicings"] = [{"label": "revoiced" if ".revoiced." in x.name else "original", "url": ep["audio"]["url"].rsplit("/", 1)[0] + "/" + x.name,
                               "size": x.stat().st_size, "type": "audio/x-m4a" if x.suffix == ".m4a" else "audio/mpeg"} for x in vs]
            # the original voice is the default, on the page and in the feed; the revoicing stays a switch away
            if orig := next((v for v in ep["voicings"] if v["label"] == "original"), None):
                ep["audio"] = {k: v for k, v in orig.items() if k != "label"}
                ep["duration"] = duration(p.parent / orig["url"].rsplit("/", 1)[-1]) or ep["duration"]
        if url := transcript_html(p, ep):
            ep["transcript"]["html"] = url
        ep["unlisted"] = p.with_suffix("").with_suffix(".unlisted").exists()
        eps.append(ep)
    eps.sort(key=lambda ep: ep["date"], reverse=True)
    e = html.escape
    items = []
    listed = [ep for ep in eps if not ep["unlisted"]]
    for ep in listed:
        srcs = "".join(
            f"<li>{e(s['citation'])}" + (f' <a href="{e(s["url"])}">{"DOI" if "doi.org" in s["url"] else "link"}</a>' if s.get("url") else "") + "</li>"
            for s in ep["sources"]
        )
        desc = "".join(f"<p>{e(x)}</p>" for x in ep["summary"])
        desc += f"<p>Notes:</p><ul>{''.join(f'<li>{e(x)}</li>' for x in ep['notes'])}</ul>" if ep["notes"] else ""
        desc += (f"<p>Sources:</p><ol>{srcs}</ol>" if srcs else "") + f"<p>{e(DISCLAIMER)}</p>"
        a = ep["audio"]
        tr = f'<podcast:transcript url="{e(ep["transcript"]["html"])}" type="text/html"/>' if (ep.get("transcript") or {}).get("html") else ""
        items.append(f"""<item>
<title>{e(ep["title"])}</title>
<guid isPermaLink="false">{ep["id"]}</guid>
<link>{URL}#{ep["id"]}</link>
<pubDate>{format_datetime(datetime.fromisoformat(ep["date"]))}</pubDate>
<enclosure url="{a["url"]}" length="{a["size"]}" type="{a["type"]}"/>
<itunes:duration>{ep["duration"]}</itunes:duration>
<description>{e(desc)}</description>
{"".join(f"<category>{e(t)}</category>" for t in ep["tags"])}{tr}
</item>""")
    channel = {
        "title": TITLE,
        "author": AUTHOR,
        "url": URL,
        "feed": f"{URL}feed.xml",
        "disclaimer": DISCLAIMER,
        "updated": datetime.now(UTC).isoformat(timespec="seconds"),
        "count": len(listed),
        "duration": sum(ep["duration"] for ep in listed),
        "episodes": eps,
    }
    (MEDIA / "episodes.json").write_text(json.dumps(channel, indent=1, ensure_ascii=False))
    # the page's full-text search loads every listed transcript as plain text, once, on first search
    text = {}
    for ep in listed:
        if (u := (ep.get("transcript") or {}).get("json")) and (j := MEDIA / u.removeprefix(CDN)).exists():
            text[ep["id"]] = " ".join(t["text"] for t in json.loads(j.read_text())["turns"])
    (MEDIA / "search.json").write_text(json.dumps(text, ensure_ascii=False, separators=(",", ":")))
    icon = "https://maurice-frank.com/favicon.jpg"
    built = format_datetime(datetime.fromisoformat(listed[0]["date"])) if listed else ""
    (MEDIA / "feed.xml").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:podcast="https://podcastindex.org/namespace/1.0">
<channel>
<title>{e(TITLE)}</title>
<link>{URL}</link>
<atom:link href="{URL}feed.xml" rel="self" type="application/rss+xml"/>
<description>{e(DISCLAIMER)}</description>
<language>en</language>
<lastBuildDate>{built}</lastBuildDate>
<image><url>{icon}</url><title>{e(TITLE)}</title><link>{URL}</link></image>
<itunes:image href="{icon}"/>
<itunes:author>{e(AUTHOR)}</itunes:author>
<itunes:explicit>false</itunes:explicit>
<itunes:category text="Science"/>
<itunes:block>Yes</itunes:block>
{chr(10).join(items)}
</channel>
</rss>
""")
    subprocess.run(["rclone", "copy", str(MEDIA), REMOTE], check=True)
    # Cloudflare caches CDN audio for 7 days (a cache rule, so range requests get 206): purge audio written
    # since the last build, such as a revoicing that overwrote its file. Best effort: a failed purge only warns.
    new = [f"{CDN}{a.relative_to(MEDIA)}" for a in MEDIA.glob("*/*") if a.suffix in (".mp3", ".m4a") and a.stat().st_mtime > since]
    for i in range(0, len(new), 30):
        body = json.dumps({"files": new[i : i + 30]})
        if subprocess.run(["cf", "cache", "purge", "-z", "maurice-frank.com", "-f", "-q", "--body", body], capture_output=True).returncode:
            print(f"warning: could not purge {len(new[i : i + 30])} audio files from the CDN cache", file=sys.stderr)
    print(f"built {len(listed)} episodes: {URL}", file=sys.stderr)


def add(src: Path, title: str | None, date: str | None, kind: str, sources: list[str]) -> None:
    # the date: given, else a leading YYYY-MM-DD in the filename (the hub names files so), else the file's mtime
    m = re.match(r"(\d{4}-\d{2}-\d{2})[ _-]*(.*)", src.stem)
    day = date or (m and m.group(1)) or datetime.fromtimestamp(src.stat().st_mtime, UTC).date().isoformat()
    stem = re.sub(r"[^a-z0-9]+", "-", (m.group(2) if m else src.stem).lower()).strip("-")
    eid = f"{day}-{stem}"
    d = MEDIA / eid
    d.mkdir(parents=True, exist_ok=True)
    a = d / f"{eid}{src.suffix.lower()}"
    shutil.copy2(src, a)
    md = d / f"{eid}.transcript.md"
    if not md.exists():
        given = src.with_name(f"{src.stem}.transcript.md")
        if given.exists():
            shutil.copy2(given, md)
        else:
            out = subprocess.run(["cappy", "recording", "transcribe", str(a)], check=True, capture_output=True, text=True)
            md.write_text(out.stdout)
    (d / f"{eid}.transcript.json").write_text(json.dumps({"id": eid, "turns": turns(md)}, indent=1))
    text = "\n".join(f"{t['speaker']}: {t['text']}" for t in turns(md))
    out = subprocess.run(["llm", PROMPT], input=text, check=True, capture_output=True, text=True).stdout
    proposal = json.loads(re.search(r"\{.*\}", out, re.S).group())
    ep = {
        "id": eid,
        "kind": kind,
        "notebook": {"id": None, "title": ""},
        "title": title or proposal["title"],
        "date": f"{day}T12:00:00+00:00",
        "duration": duration(a),
        "audio": {"url": f"{CDN}{eid}/{a.name}", "size": a.stat().st_size, "type": "audio/x-m4a" if a.suffix == ".m4a" else "audio/mpeg"},
        "summary": proposal["summary"],
        "proposed": ["summary"] + ([] if title else ["title"]),  # generated from the transcript by llm
        "sources": [{"citation": s, "url": s if s.startswith("https://") else None} for s in sources],
        "transcript": {k: f"{CDN}{eid}/{eid}.transcript.{k}" for k in ("json", "md")},
    }
    f = d / f"{eid}.episode.json"
    f.write_text(json.dumps(ep, indent=1, ensure_ascii=False) + "\n")
    subprocess.run([os.environ.get("EDITOR", "vi"), str(f)], check=True)  # saving it is the promotion
    ep = json.loads(f.read_text())
    if not (ep.get("title") and ep.get("date") and ep.get("kind") in KINDS):
        sys.exit(f"{f}: needs title, date and a kind of {KINDS}; fix it and run build")
    build()


def note(eid: str) -> None:
    if not (eps := list(MEDIA.glob(f"*/{eid}.episode.json"))):
        sys.exit(f"no episode {eid} in {MEDIA}")
    f = eps[0].with_name(f"{eid}.notes.md")
    if not f.exists():
        known = sorted({t for p in MEDIA.glob("*/*.episode.json") for t in notes(p)[0]})
        f.write_text(f"---\ntags: \n---\n<!-- tags in use: {', '.join(known) or 'none yet'} -->\n\n- \n")
    before = f.read_text()
    subprocess.run([*shlex.split(os.environ.get("EDITOR", "vi")), str(f)], check=True)  # EDITOR may carry flags
    if f.read_text() != before:
        build()


def rm(eid: str) -> None:
    if not (MEDIA / eid).is_dir():
        sys.exit(f"no episode {eid} in {MEDIA}")
    shutil.rmtree(MEDIA / eid)
    subprocess.run(["rclone", "purge", f"{REMOTE}/{eid}"], check=True)
    build()


def main() -> None:
    ap = argparse.ArgumentParser(prog="podcast", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("build")
    p = sub.add_parser("add")
    p.add_argument("file", type=Path)
    p.add_argument("--title")
    p.add_argument("--date", help="YYYY-MM-DD (default: from the filename, else its mtime)")
    p.add_argument("--kind", choices=KINDS, default="recording")
    p.add_argument("--source", action="append", default=[], help="citation or URL; repeatable")
    sub.add_parser("rm").add_argument("id")
    sub.add_parser("note").add_argument("id")
    args = ap.parse_args()
    if args.cmd == "build":
        build()
    elif args.cmd == "add":
        add(args.file.expanduser().resolve(), args.title, args.date, args.kind, args.source)
    elif args.cmd == "note":
        note(args.id)
    else:
        rm(args.id)


if __name__ == "__main__":
    main()

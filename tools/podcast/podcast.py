"""The podcast feed: every <id>/*.episode.json in the bucket mirror, from any producer, as episodes.json + feed.xml.

  build            write episodes.json and feed.xml from the episode files and copy the mirror up with rclone
  add FILE ...     make an episode from an audio file: transcribe, let `llm` propose title and summary, edit, build
  rm ID            delete an episode folder locally and in the bucket, then build

nblm writes its own episode files and runs `build`; other tools never know about this site: `add` pulls from them.
"""

import argparse
import array
import html
import json
import os
import re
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


def build() -> None:
    eps = []
    for p in MEDIA.glob("*/*.episode.json"):
        ep = json.loads(p.read_text())
        ep.setdefault("notebook", {"id": None, "title": ""})
        a = p.parent / ep["audio"]["url"].rsplit("/", 1)[-1]
        if "peaks" not in ep and ep["audio"].get("type", "").startswith("audio/") and a.exists():
            ep["peaks"] = peaks(a)  # cached in the episode file, so each is computed once
            p.write_text(json.dumps(ep, indent=1, ensure_ascii=False) + "\n")
        eps.append(ep)
    eps.sort(key=lambda ep: ep["date"], reverse=True)
    e = html.escape
    items = []
    for ep in eps:
        srcs = "".join(
            f"<li>{e(s['citation'])}" + (f' <a href="{e(s["url"])}">{"DOI" if "doi.org" in s["url"] else "link"}</a>' if s.get("url") else "") + "</li>"
            for s in ep["sources"]
        )
        desc = "".join(f"<p>{e(x)}</p>" for x in ep["summary"])
        desc += (f"<p>Sources:</p><ol>{srcs}</ol>" if srcs else "") + f"<p>{e(DISCLAIMER)}</p>"
        a = ep["audio"]
        items.append(f"""<item>
<title>{e(ep["title"])}</title>
<guid isPermaLink="false">{ep["id"]}</guid>
<link>{URL}#{ep["id"]}</link>
<pubDate>{format_datetime(datetime.fromisoformat(ep["date"]))}</pubDate>
<enclosure url="{a["url"]}" length="{a["size"]}" type="{a["type"]}"/>
<itunes:duration>{ep["duration"]}</itunes:duration>
<description>{e(desc)}</description>
</item>""")
    channel = {
        "title": TITLE,
        "author": AUTHOR,
        "url": URL,
        "feed": f"{URL}feed.xml",
        "disclaimer": DISCLAIMER,
        "updated": datetime.now(UTC).isoformat(timespec="seconds"),
        "count": len(eps),
        "duration": sum(ep["duration"] for ep in eps),
        "episodes": eps,
    }
    (MEDIA / "episodes.json").write_text(json.dumps(channel, indent=1, ensure_ascii=False))
    icon = "https://maurice-frank.com/favicon.jpg"
    built = format_datetime(datetime.fromisoformat(eps[0]["date"])) if eps else ""
    (MEDIA / "feed.xml").write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:atom="http://www.w3.org/2005/Atom">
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
    print(f"built {len(eps)} episodes: {URL}", file=sys.stderr)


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
    args = ap.parse_args()
    if args.cmd == "build":
        build()
    elif args.cmd == "add":
        add(args.file.expanduser().resolve(), args.title, args.date, args.kind, args.source)
    else:
        rm(args.id)


if __name__ == "__main__":
    main()

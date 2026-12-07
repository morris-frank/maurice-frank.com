"""Add a music track to the homepage: copy it into the media mirror, upload it, and put a card with its
waveform at the top of the Music cards in index.html. Commit index.html yourself."""

import argparse
import html
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "podcast"))
from podcast import peaks  # noqa: E402

MEDIA = Path("~/b2/morris-media/music").expanduser()  # local mirror of the bucket's music/
REMOTE = "B2:morris-media/music"
CDN = "https://cdn.maurice-frank.com/morris-media/music/"
INDEX = Path(__file__).parent.parent.parent / "index.html"
BARS = 60  # fewer than the podcast's 120: the cards are narrow
CARD_START = '                        <div class="media-card"\n'

CARD = """                        <div class="media-card"
                             data-date="{date}">
                            <div>
                                <div class="media-card-top">
                                    <span class="media-card-title">{title}</span>
                                </div>
                                <p class="media-card-desc">{desc}</p>
                            </div>
                            <div class="audio-player" data-peaks="{peaks}">
                                <audio preload="metadata">
                                    <source src="{src}"
                                            type="audio/mpeg">
                                </audio>
                                <button type="button"
                                        class="audio-player-play"
                                        aria-label="Play">
                                    <svg class="audio-icon-play"
                                         aria-hidden="true">
                                        <use href="#i-play" />
                                    </svg>
                                    <svg class="audio-icon-pause"
                                         aria-hidden="true">
                                        <use href="#i-pause" />
                                    </svg>
                                </button>
                                <input type="range"
                                       class="audio-player-seek"
                                       min="0"
                                       max="1000"
                                       value="0"
                                       step="1"
                                       aria-label="Seek">
                                <span class="audio-player-time"><span data-audio-current>0:00</span><span
                                          class="audio-player-sep">/</span><span data-audio-duration>0:00</span></span>
                            </div>
                        </div>

"""


def main() -> None:
    ap = argparse.ArgumentParser(prog="music", description=__doc__)
    ap.add_argument("file", type=Path, help="an mp3")
    ap.add_argument("--title", required=True)
    ap.add_argument("--desc", required=True)
    ap.add_argument("--date", required=True, help='as shown on the card, e.g. "October 2023"')
    a = ap.parse_args()
    src = a.file.expanduser().resolve()
    dst = MEDIA / src.name
    if src != dst:
        shutil.copy2(src, dst)
    subprocess.run(["rclone", "copy", str(dst), REMOTE], check=True)
    s = INDEX.read_text()
    i = s.rfind(CARD_START, 0, s.index('<div class="audio-player" data-peaks='))  # the first track's card
    e = html.escape
    card = CARD.format(date=e(a.date), title=e(a.title), desc=e(a.desc), src=CDN + src.name,
                       peaks=",".join(f"{v:g}" for v in peaks(dst, BARS)))
    INDEX.write_text(s[:i] + card + s[i:])
    print(f"added {a.title} to {INDEX.name}")


if __name__ == "__main__":
    main()

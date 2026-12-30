"""Public YouTube Atom -> static Films metadata. Python standard library only."""
from datetime import datetime, timezone
import html.parser
from http.client import HTTPException
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

CHANNEL = "UCdEGNh5ByUKfqlrD4X1YpJA"
SINCE = datetime.fromisoformat("2026-12-28T19:03:04+00:00")
ROOT = Path(__file__).resolve().parent.parent
VIDEO = re.compile(r"[A-Za-z0-9_-]{11}")
SKIP = re.compile(r"[#＃]nofilms(?![a-zA-Z0-9_])", re.I)
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
      "m": "http://search.yahoo.com/mrss/"}


def instant(t):
    when = datetime.fromisoformat(t.replace("Z", "+00:00"))
    if not when.tzinfo:
        raise ValueError("Missing publication timezone")
    return when.astimezone(timezone.utc)


def get(url, limit):
    req = Request(url, headers={"User-Agent": "Kyohei-Fukuda-Films/1.0 (+https://notfukuda.com/films/)"})
    with urlopen(req, timeout=16) as res:
        data = res.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Unexpected response size")
        return data


def parse(data):
    if b"<!DOCTYPE" in data.upper():
        raise ValueError("Unexpected XML format")
    root = ET.fromstring(data)
    if root.tag != "{%s}feed" % NS["a"] or root.findtext("yt:channelId", "", NS) not in (CHANNEL, CHANNEL[2:]):
        raise ValueError("Unexpected channel")
    entries = {}
    for el in root.findall("a:entry", NS):
        def field(tag):
            return el.findtext(tag, "", NS).strip()
        vid = field("yt:videoId")
        if field("yt:channelId") != CHANNEL or not VIDEO.fullmatch(vid):
            raise ValueError("Unexpected channel or video ID")
        title = field("a:title")
        published = instant(field("a:published"))
        link = el.find("a:link[@rel='alternate']", NS)
        if not title or link is None:
            raise ValueError("Incomplete YouTube entry")
        href = link.get("href", "")
        if href.split("?")[0] != "https://www.youtube.com/shorts/" + vid and href != "https://www.youtube.com/watch?v=" + vid:
            if href != "https://www.youtube.com/live/" + vid:
                raise ValueError("Unrecognised YouTube link")
        media = el.find("m:group/m:content", NS)
        length = media.get("duration", "") if media is not None else ""
        entries[vid] = dict(id=vid, title=title, published=published.isoformat(), short="/shorts/" in href,
                            seconds=int(length) if length.isdigit() else None,
                            note=field("m:group/m:description"))
    if not entries:
        raise ValueError("Empty feed. Existing portfolio retained.")
    return entries


def fetch_feed():
    # The hourly schedule can be delayed. Allow a short outage to clear within
    # the current run, leaving time for metadata and publication under 8 minutes.
    tries = [(0, "feeds"), (12, "xml/feeds"), (30, "feeds"), (60, "feeds")]
    for i, (delay, prefix) in enumerate(tries, 1):
        if delay:
            time.sleep(delay)
        try:
            return parse(get(f"https://www.youtube.com/{prefix}/videos.xml?channel_id={CHANNEL}", 2_000_000))
        except (OSError, HTTPException, ET.ParseError, ValueError) as exc:
            if i == len(tries):
                raise
            print(f"Feed attempt {i}: {str(exc)[:110]}", flush=True)


class Timing(html.parser.HTMLParser):
    seconds = None

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "meta" and fields.get("itemprop") == "duration":
            match = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", fields.get("content") or "")
            if match:
                h, m, s = (int(x or 0) for x in match.groups())
                self.seconds = 3600*h + 60*m + s or None


def runtime(vid):
    # Optional public HTML duration tag only. Never fetch a video or audio stream.
    try:
        page = Timing()
        page.feed(get("https://www.youtube.com/watch?v=" + vid, 6_000_000).decode("utf8", "replace"))
        return page.seconds
    except (OSError, HTTPException, ValueError):
        return None


def write_json(path, value):
    data = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    if not path.exists() or path.read_text(encoding="utf8") != data:
        path.parent.mkdir(exist_ok=True)
        path.write_text(data, encoding="utf8")


def sync(entries, root=ROOT, now=None, duration=runtime):
    now = now or datetime.now(timezone.utc)
    # Permanent editorial selections, including their original descriptions, take priority.
    manual = set(json.loads(line.strip().rstrip(","))[0] for line in
                 (root / "films.js").read_text(encoding="utf8").splitlines() if line.strip().startswith('["'))
    if len(manual) < 108 or not all(VIDEO.fullmatch(i) for i in manual):
        raise ValueError("Check the curated film IDs before updating")
    index = root / "youtube.json"
    saved = json.loads(index.read_text(encoding="utf8")) if index.exists() else {"items": []}
    if saved.get("channel", CHANNEL) != CHANNEL:
        raise ValueError("Wrong destination")
    films = {v["id"]: v for v in saved["items"]}
    if len(films) != len(saved["items"]) or not all(VIDEO.fullmatch(i) for i in films):
        raise ValueError("Invalid saved catalog")
    before = set(films)
    for vid, entry in entries.items():
        date = instant(entry["published"])
        if vid in manual or date < SINCE or date > now:
            continue
        note = entry["note"]
        note_path = root / "notes" / ("yt-" + vid + ".json")
        if SKIP.search(entry["title"] + "\n" + note):
            if vid in films:
                films.pop(vid)
                note_path.unlink(missing_ok=True)
            continue
        item = {k:entry[k] for k in ("id","title","published","short","seconds")}
        if not item["seconds"]:
            item["seconds"] = films.get(vid, {}).get("seconds") or duration(vid)
        films[vid] = item
        # Keep the public description as text, excluding any marked lyrics section.
        body = re.split(r"(?im)^\s*(?:【|\[|#\s*)?(?:lyrics|歌詞)(?:】|\]|[:：]|\s*$)", note, maxsplit=1)[0].strip()
        write_json(note_path, {"ja":body or entry["title"]})
    rows = sorted((v for k, v in films.items() if k not in manual),
                  key=lambda v:(v["published"],v["id"]), reverse=True)
    write_json(index, {"channel": CHANNEL, "items": rows})
    print(f"Verified {len(entries)} public entries, {len(manual)} curated, {len(set(films)-before)} new, {len(rows)} automatic.")
    return rows


if __name__ == "__main__":
    sync(fetch_feed())

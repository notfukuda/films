"""Validate the stored film index and its notes, even in months without uploads."""
from datetime import date, datetime, timezone
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
REPORT = ".github/catalog-check.json"
INTERVAL_DAYS = 28
VIDEO = re.compile(r"[A-Za-z0-9_-]{11}")


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def validate_note(note):
    if not isinstance(note, dict) or not isinstance(note.get("ja"), str) or not note["ja"].strip():
        raise ValueError("Missing film note")
    if "en" in note and (not isinstance(note["en"], str) or not note["en"].strip()):
        raise ValueError("Empty English translation")


def check(root=ROOT, today=None):
    today = today or datetime.now(timezone.utc).date()
    report = root / REPORT
    if report.exists():
        last = date.fromisoformat(read(report)["checked_on_utc"])
        if 0 <= (today - last).days < INTERVAL_DAYS:
            print(f"Latest catalog check: {last}. No report due.")
            return False

    # Match the same curated records and permanent sharing keys as the player.
    lines = (root / "films.js").read_text(encoding="utf8").splitlines()
    rows = [json.loads(line.strip().rstrip(",")) for line in lines if line.strip().startswith('["')]
    captions = read(root / "captions.json")
    items = read(root / "youtube.json")["items"]
    videos, keys = set(), set()
    english = 0
    if not rows or not isinstance(items, list):
        raise ValueError("Missing catalog")
    for row in rows:
        video, length, genre, key, title = row[:5]
        if not VIDEO.fullmatch(video) or video in videos:
            raise ValueError("Invalid or duplicate editorial ID")
        if not re.fullmatch(r"[a-z0-9-]+", key) or key in keys or not title.strip() or not genre.strip():
            raise ValueError("Invalid film metadata or duplicate share key")
        if not re.fullmatch(r"\d+:[0-5]\d", length):
            raise ValueError("Invalid duration")
        validate_note(captions[video])
        english += int("en" in captions[video])
        videos.add(video)
        keys.add(key)
    if set(captions) != videos:
        raise ValueError("Editorial descriptions and index do not match")
    for item in items:
        video = item["id"]
        key = "yt-" + video
        if not VIDEO.fullmatch(video) or video in videos or key in keys or not item["title"].strip():
            raise ValueError("Invalid or duplicate automatic film")
        note = read(root / "notes" / (key + ".json"))
        validate_note(note)
        english += int("en" in note)
        videos.add(video)
        keys.add(key)

    # One small rolling report. No video data or descriptions are copied here.
    summary = {
        "checked_on_utc": today.isoformat(),
        "curated_films": len(rows),
        "automatic_films": len(items),
        "unique_video_ids": len(videos),
        "unique_share_keys": len(keys),
        "film_notes": len(captions) + len(items),
        "english_notes": english,
    }
    report.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf8")
    print(f"Checked {len(videos)} films and notes, {english} English versions.")
    return True


if __name__ == "__main__":
    check()

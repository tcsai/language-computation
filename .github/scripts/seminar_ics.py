"""Write seminar.ics, a calendar of the talks in schedule.md.

Run from the repository root: python3 .github/scripts/seminar_ics.py
The file is only rewritten when a talk changed, so repeated runs do not
produce new commits. A changed talk gets a higher SEQUENCE and a new
LAST-MODIFIED, which tells subscribed calendars to update it. Times are Dutch
local time; a talk without a time is an all-day event, and one without an end
time lasts an hour. Each event links to its talk on the Seminar page.
"""

import datetime
import hashlib
import re
import unicodedata
from pathlib import Path

SCHEDULE = Path("schedule.md")
OUTPUT = Path("seminar.ics")
FIELD = re.compile(r"^(Date|Time|Room|Speaker|Title|Abstract):[ \t]*(.*)$", re.I)

TIMEZONE = [
    "BEGIN:VTIMEZONE", "TZID:Europe/Amsterdam",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST",
    "DTSTART:19700329T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET",
    "DTSTART:19701025T030000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
    "END:VTIMEZONE",
]


def config_value(key):
    """A top-level setting from _config.yml."""
    config = Path("_config.yml").read_text(encoding="utf-8")
    return re.search(rf'^{key}:\s*"?([^"\n]*)"?', config, re.M).group(1).strip()


def site_url():
    """The Seminar page's address, from url and baseurl in _config.yml."""
    return config_value("url") + config_value("baseurl") + "/seminar.html"


def parse(text):
    """Same rules as assets/js/seminar.js: each talk starts at a Date line, and
    lines that do not start a field continue the previous one."""
    talks, talk, key = [], None, None
    for line in text.splitlines():
        m = FIELD.match(line)
        if m:
            key = m.group(1).lower()
            if key == "date":
                talk = {}
                talks.append(talk)
            if talk is not None:
                talk[key] = m.group(2)
        elif talk is not None and key:
            talk[key] += "\n" + line
    return talks


def parse_date(s):
    s = s.strip()
    for pattern, order in ((r"(\d{4})-(\d{1,2})-(\d{1,2})", (0, 1, 2)),
                           (r"(\d{1,2})[-./](\d{1,2})[-./](\d{4})", (2, 1, 0))):
        m = re.fullmatch(pattern, s)
        if m:
            parts = [int(g) for g in m.groups()]
            try:
                return datetime.date(*(parts[i] for i in order))
            except ValueError:
                return None
    return None


def one_line(s):
    return " ".join((s or "").split())


def paragraphs(s):
    return [one_line(p) for p in re.split(r"\n\s*\n", (s or "").strip()) if one_line(p)]


# Letters that lose their accent but have no plain form in Unicode.
LETTERS = str.maketrans({"ł": "l", "ø": "o", "đ": "d", "ð": "d", "þ": "th",
                         "æ": "ae", "œ": "oe", "ß": "ss", "ı": "i"})


def slug(s):
    s = unicodedata.normalize("NFKD", one_line(s).lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch)).translate(LETTERS)
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def talk_ids(talks):
    """The talks' anchors on the Seminar page, <date>-<speaker>, made as in
    assets/js/seminar.js: keep the two the same."""
    ids, seen = [], {}
    for talk in talks:
        base = "-".join(filter(None, [talk["date"].isoformat(), slug(talk.get("speaker"))]))
        seen[base] = seen.get(base, 0) + 1
        ids.append(base if seen[base] == 1 else f"{base}-{seen[base]}")
    return ids


def text(s):
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def fold(line):
    """Lines may be at most 75 bytes; longer ones continue after a space."""
    out, size = "", 0
    for ch in line:
        n = len(ch.encode("utf-8"))
        if size + n > 75:
            out += "\r\n "
            size = 1
        out += ch
        size += n
    return out


def event(talk, page):
    day = talk["date"].strftime("%Y%m%d")
    speaker = one_line(talk.get("speaker"))
    # The UID must stay the same when a talk's details change, or calendars
    # that subscribe would show the talk twice.
    uid = day + "-" + hashlib.sha1(speaker.encode("utf-8")).hexdigest()[:8]
    lines = ["BEGIN:VEVENT", "UID:" + uid + "@tcsai.github.io"]
    times = re.match(r"(\d{1,2})[:.](\d{2})(?:\s*-\s*(\d{1,2})[:.](\d{2}))?", one_line(talk.get("time")))
    if times:
        h, m, eh, em = times.groups()
        start = int(h) * 60 + int(m)
        end = int(eh) * 60 + int(em) if eh else start + 60
        stamp = lambda minutes: f"{day}T{minutes // 60:02d}{minutes % 60:02d}00"
        lines += ["DTSTART;TZID=Europe/Amsterdam:" + stamp(start),
                  "DTEND;TZID=Europe/Amsterdam:" + stamp(end)]
    else:
        lines += ["DTSTART;VALUE=DATE:" + day,
                  "DTEND;VALUE=DATE:" + (talk["date"] + datetime.timedelta(days=1)).strftime("%Y%m%d")]
    title = one_line(talk.get("title"))
    lines.append("SUMMARY:" + text("Seminar: " + speaker + (" – " + title if title else "")))
    if one_line(talk.get("room")):
        lines.append("LOCATION:" + text(one_line(talk["room"]) + ", Tilburg University"))
    lines += ["DESCRIPTION:" + text("\n\n".join(paragraphs(talk.get("abstract")) + [page])),
              "URL:" + page, "END:VEVENT"]
    return lines


def previous_events(ics):
    """UID -> (content, SEQUENCE, LAST-MODIFIED) for the events in an earlier
    seminar.ics, so unchanged talks keep their version and changed ones get
    a higher one."""
    events, current = {}, None
    for line in ics.replace("\r\n", "\n").replace("\n ", "").split("\n"):
        if line == "BEGIN:VEVENT":
            current = {"lines": [], "seq": 0, "modified": None, "uid": None}
        elif line == "END:VEVENT" and current:
            events[current["uid"]] = ("\n".join(current["lines"]), current["seq"], current["modified"])
            current = None
        elif current is not None:
            key, _, value = line.partition(":")
            if key == "SEQUENCE":
                current["seq"] = int(value)
            elif key == "LAST-MODIFIED":
                current["modified"] = value
            elif key != "DTSTAMP":
                current["lines"].append(line)
                if key == "UID":
                    current["uid"] = value
    return events


def calendar(talks, page, now, previous):
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//tcsai.github.io//Seminar//EN",
             "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
             "X-WR-CALNAME:" + text("Seminar | " + config_value("title")),
             "X-WR-TIMEZONE:Europe/Amsterdam",
             # Ask calendar apps to check for changes every hour (Apple and
             # Outlook follow this; Google Calendar refreshes on its own schedule).
             "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"] + TIMEZONE
    for talk, anchor in zip(talks, talk_ids(talks)):
        ev = event(talk, page + "#" + anchor)
        uid = ev[1].partition(":")[2]
        content = "\n".join(ev[1:-1])
        old_content, seq, modified = previous.get(uid, (None, -1, None))
        if content != old_content or not modified:
            seq, modified = seq + 1, now
        lines += ev[:2] + ["DTSTAMP:" + modified, "LAST-MODIFIED:" + modified,
                           "SEQUENCE:" + str(seq)] + ev[2:]
    lines.append("END:VCALENDAR")
    return "".join(fold(line) + "\r\n" for line in lines)


def main():
    talks = []
    for talk in parse(SCHEDULE.read_text(encoding="utf-8")):
        talk["date"] = parse_date(talk["date"])
        if talk["date"]:
            talks.append(talk)
        else:
            print("Skipping talk with unreadable date:", talk)
    talks.sort(key=lambda t: t["date"])

    page = site_url()
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    old = OUTPUT.read_bytes().decode("utf-8") if OUTPUT.exists() else ""
    new = calendar(talks, page, now, previous_events(old))
    if new.replace("\r\n", "\n") != old.replace("\r\n", "\n"):
        OUTPUT.write_bytes(new.encode("utf-8"))
        print(f"Wrote {OUTPUT} with {len(talks)} talks")
    else:
        print(f"{OUTPUT} is up to date")

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Yesterday, Honestly — load daily entries and render the billboard.

One Markdown file per day lives in site/yesterday/entries/YYYY-MM-DD.md.
The date is the day the entry covers, not the morning it goes up.

A file is on the built site when:
  status: published or approved   (immediately)
  status: draft                   (once publish_at has passed)
and never when status is vetoed, the file is missing, or the status is
anything else. publish_at with no timezone is America/Chicago local time,
so 9:00 AM is T09:00:00 in both CST and CDT.

Nothing here writes entries. The 9:00 AM workflow rebuilds the site; it does
not edit these files.

A [DEV: ...] fill-in stays in the Markdown. public_text() drops any sentence
that still has one, and a line that is only a placeholder is omitted.
"""
from __future__ import annotations

import datetime as dt
import html
import pathlib
import re
from dataclasses import dataclass
from zoneinfo import ZoneInfo

CHICAGO = ZoneInfo("America/Chicago")
X_DEV = "https://x.com/xbSTOOPID"
DATE_FILE = re.compile(r"^(\d{4}-\d{2}-\d{2})\.md$")
STATUSES = {"draft", "approved", "published", "vetoed"}
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
WEEKDAYS = "Mon Tue Wed Thu Fri Sat Sun".split()
WEEKDAYS_FULL = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split()
INLINE = re.compile(r"\[DEV:[^\]]*\]|\[([^\]\n]+)\]\(([^)\s]+)\)")


class EntryError(Exception):
    pass


@dataclass
class Entry:
    date: dt.date
    headline: str
    status: str
    publish_at: dt.datetime | None
    worked: str
    didnt: str
    help_line: str
    paragraphs: list[str]
    path: pathlib.Path


def parse_when(value: str, label: str) -> dt.datetime:
    """An ISO time. No offset means America/Chicago, DST included."""
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        parsed = dt.datetime.fromisoformat(text)
    except ValueError as exc:
        raise EntryError(f"{label}: can't read {value!r} as a date and time") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=CHICAGO)
    return parsed


def _unquote(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def _front_matter(text: str, path: pathlib.Path) -> tuple[dict[str, str], str]:
    lines = text.lstrip("\ufeff").splitlines()
    if not lines or lines[0].strip() != "---":
        raise EntryError(f"{path.name}: start the file with a --- front matter block")
    end = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end = i
            break
    if end is None:
        raise EntryError(f"{path.name}: close the front matter with a line of ---")
    data: dict[str, str] = {}
    for raw in lines[1:end]:
        if not raw.strip() or raw.lstrip().startswith("#"):
            continue
        if ":" not in raw:
            raise EntryError(f"{path.name}: front matter line has no key: {raw!r}")
        key, value = raw.split(":", 1)
        data[key.strip().lower()] = _unquote(value)
    body = "\n".join(lines[end + 1 :]).strip()
    return data, body


def _paragraphs(body: str) -> list[str]:
    parts = re.split(r"\n\s*\n", body.strip())
    out = []
    for part in parts:
        text = re.sub(r"[ \t]*\n[ \t]*", " ", part).strip()
        if text:
            out.append(text)
    return out


def load_entry(path: pathlib.Path) -> Entry:
    match = DATE_FILE.match(path.name)
    if not match:
        raise EntryError(f"{path.name}: name the file YYYY-MM-DD.md, the day it covers")
    try:
        file_date = dt.date.fromisoformat(match.group(1))
    except ValueError as exc:
        raise EntryError(f"{path.name}: {match.group(1)} is not a real date") from exc
    data, body = _front_matter(path.read_text(encoding="utf-8"), path)
    missing = [key for key in ("date", "headline", "status") if not data.get(key)]
    if missing:
        raise EntryError(f"{path.name}: front matter needs {', '.join(missing)}")
    try:
        covered = dt.date.fromisoformat(data["date"])
    except ValueError as exc:
        raise EntryError(f"{path.name}: date: {data['date']!r} is not YYYY-MM-DD") from exc
    if covered != file_date:
        raise EntryError(
            f"{path.name}: date: {covered.isoformat()} does not match the filename"
        )
    status = data["status"].strip().lower()
    if status not in STATUSES:
        raise EntryError(
            f"{path.name}: status: {data['status']!r} must be draft, approved, published, or vetoed"
        )
    publish_at = parse_when(data["publish_at"], f"{path.name}: publish_at") if data.get("publish_at") else None
    if status == "draft" and publish_at is None:
        raise EntryError(f"{path.name}: a draft needs publish_at, 9:00 AM Central the next day")
    headline = data["headline"].strip()
    if not headline:
        raise EntryError(f"{path.name}: headline is empty")
    return Entry(
        date=covered,
        headline=headline,
        status=status,
        publish_at=publish_at,
        worked=data.get("worked", "").strip(),
        didnt=data.get("didnt", "").strip(),
        help_line=data.get("help", "").strip(),
        paragraphs=_paragraphs(body),
        path=path,
    )


def load_entries(folder: pathlib.Path) -> list[Entry]:
    """Every entry file, newest day first. Skips nothing silently."""
    if not folder.is_dir():
        return []
    entries = []
    for path in sorted(folder.iterdir()):
        if path.name == "README.md" or path.name.startswith("."):
            continue
        if path.is_dir():
            raise EntryError(f"{folder.name}/{path.name}: entries are files, not folders")
        entries.append(load_entry(path))
    entries.sort(key=lambda entry: entry.date, reverse=True)
    return entries


def is_visible(entry: Entry, as_of: dt.datetime) -> bool:
    """True when this entry belongs on the built site at as_of."""
    if as_of.tzinfo is None:
        raise ValueError("as_of needs a timezone")
    if entry.status == "vetoed":
        return False
    if entry.status in ("approved", "published"):
        return True
    if entry.status == "draft":
        return entry.publish_at is not None and as_of >= entry.publish_at
    return False


def visible_entries(entries: list[Entry], as_of: dt.datetime) -> list[Entry]:
    return [entry for entry in entries if is_visible(entry, as_of)]


def clock() -> dt.datetime:
    return dt.datetime.now(CHICAGO)


def in_publish_hour(now_utc: dt.datetime) -> bool:
    """True from 09:00 through 09:59 America/Chicago (14:00 UTC in CDT, 15:00 UTC in CST)."""
    return now_utc.astimezone(CHICAGO).hour == 9


def should_run(now_utc: dt.datetime, event: str, schedule: str = "") -> bool:
    """Whether the scheduled job should rebuild.

    9:00 AM Central is the publish hour. The 16:00 UTC cron is a catch-up for a
    9:00 AM run that started late. A hand run (workflow_dispatch) always rebuilds;
    drafts whose publish_at is still in the future stay off the site either way.
    """
    if event == "workflow_dispatch":
        return True
    if in_publish_hour(now_utc):
        return True
    if schedule.strip() == "0 16 * * *":
        return now_utc.astimezone(CHICAGO).hour >= 9
    return False


def short_date(day: dt.date) -> str:
    return f"{WEEKDAYS[day.weekday()]} {MONTHS[day.month - 1]} {day.day}, {day.year}"


def full_weekday(day: dt.date) -> str:
    return WEEKDAYS_FULL[day.weekday()]


def streak_length(entries: list[Entry]) -> int:
    """Consecutive covered days ending at the newest published entry."""
    days = sorted(entry.date for entry in entries)
    if not days:
        return 0
    run = 1
    for i in range(len(days) - 1, 0, -1):
        if days[i] - days[i - 1] == dt.timedelta(days=1):
            run += 1
        else:
            break
    return run


def _esc(text: str) -> str:
    return html.escape(text, quote=True).replace("{", "&#123;").replace("}", "&#125;")


def _anchor(label: str, url: str) -> str:
    url = url.strip()
    if url.startswith(("https://", "http://")):
        return f'<a href="{_esc(url)}" target="_blank" rel="noopener">{_esc(label)}</a>'
    if url.startswith("//") or ".." in url or ":" in url or not re.fullmatch(r"[A-Za-z0-9_./-]+", url):
        raise EntryError(f"link target {url!r} is not an http(s) URL or a site path")
    return f'<a href="{{root}}{_esc(url.lstrip("/"))}">{_esc(label)}</a>'


def public_text(text: str) -> str | None:
    """Copy that can go on the site.

    [DEV: ...] stays in the entry file. Any sentence that still contains one is
    left out of the build. A line that is only a placeholder comes back empty,
    and the caller omits that line (the Didn't card, the paragraph, the help box).
    Periods inside a Markdown link or a URL are not sentence breaks.
    """
    raw = " ".join(text.split())
    if not raw:
        return None
    if "[DEV:" not in raw:
        return raw
    slots: list[str] = []

    def _hold(match: re.Match[str]) -> str:
        slots.append(match.group(0))
        return f"\x00{len(slots) - 1}\x00"

    masked = re.sub(r"\[[^\]]+\]\([^)]+\)|https?://\S+", _hold, raw)
    sentences: list[str] = []
    buf: list[str] = []
    dirty = False
    i = 0
    while i < len(masked):
        if masked.startswith("[DEV:", i):
            end = masked.find("]", i)
            i = len(masked) if end == -1 else end + 1
            dirty = True
            continue
        buf.append(masked[i])
        if masked[i] in ".!?":
            sentence = "".join(buf).strip()
            if sentence and not dirty:
                sentences.append(sentence)
            buf = []
            dirty = False
        i += 1
    tail = "".join(buf).strip()
    if tail and not dirty:
        sentences.append(tail)

    def _restore(sentence: str) -> str:
        return re.sub(r"\x00(\d+)\x00", lambda m: slots[int(m.group(1))], sentence)

    result = " ".join(_restore(s) for s in sentences).strip()
    return result or None


def inline(text: str) -> str:
    """Escape text and turn Markdown links into anchors.

    Placeholders are removed first, so a [DEV: ...] fill-in cannot reach the page.
    """
    shown = public_text(text)
    if not shown:
        return ""
    out = []
    pos = 0
    for match in INLINE.finditer(shown):
        out.append(_esc(shown[pos:match.start()]))
        if match.group(0).startswith("[DEV:"):
            pos = match.end()
            continue
        out.append(_anchor(match.group(1), match.group(2)))
        pos = match.end()
    out.append(_esc(shown[pos:]))
    return "".join(out)


def _mark_kind(text: str, positive: bool) -> str | None:
    if not public_text(text):
        return None
    return "up" if positive else "down"


def _tally(entries: list[Entry]) -> str:
    """Oldest-to-newest, the last seven published days."""
    recent = list(reversed(entries[:7]))
    items = []
    for entry in recent:
        bits = [f'<span class="yh-d">{entry.date.month}/{entry.date.day}</span>']
        for text, positive, word in ((entry.worked, True, "worked"), (entry.didnt, False, "didn't")):
            kind = _mark_kind(text, positive)
            if kind == "up":
                bits.append(
                    '<span class="yh-mark yh-up"><span aria-hidden="true">↑</span>'
                    f'<span class="yh-sr"> {word}</span></span>'
                )
            elif kind == "down":
                bits.append(
                    '<span class="yh-mark yh-down"><span aria-hidden="true">↓</span>'
                    f'<span class="yh-sr"> {word}</span></span>'
                )
        label = short_date(entry.date)
        items.append(f'<li><span class="yh-sr">{label}: </span>{"".join(bits)}</li>')
    return (
        '<div class="yh-tally"><span>Ups &amp; downs</span>'
        f'<ol>{"".join(items)}</ol></div>'
    )


def _score(entries: list[Entry]) -> str:
    count = len(entries)
    run = streak_length(entries)
    day = f"Day {count:02d}" if count < 100 else f"Day {count}"
    return (
        f'<div class="yh-score">'
        f'<p class="yh-chip">{_esc(day)}</p>'
        f'<p class="yh-chip yh-chip-teal">{run}-day streak</p>'
        f'{_tally(entries)}'
        f'</div>'
    )


def _verdict(entry: Entry) -> str:
    cards = []
    worked = public_text(entry.worked)
    didnt = public_text(entry.didnt)
    if worked:
        cards.append(
            '<div class="yh-card yh-worked">'
            '<p class="yh-lbl"><span class="yh-mark yh-up" aria-hidden="true">↑</span> Worked</p>'
            f'<p>{inline(worked)}</p></div>'
        )
    if didnt:
        cards.append(
            '<div class="yh-card yh-didnt">'
            '<p class="yh-lbl"><span class="yh-mark yh-down" aria-hidden="true">↓</span> Didn\'t</p>'
            f'<p>{inline(didnt)}</p></div>'
        )
    if not cards:
        return ""
    return f'<div class="yh-verdict">{"".join(cards)}</div>'


def _help(entry: Entry) -> str:
    help_line = public_text(entry.help_line)
    if not help_line:
        return ""
    return (
        '<div class="yh-help"><p class="yh-lbl">How you can help</p>'
        f'<p>{inline(help_line)}</p></div>'
    )


def _reply(blurb: str) -> str:
    return (
        '<div class="yh-reply">'
        f'<p>{_esc(blurb)}</p>'
        f'<a class="yh-btn" href="{X_DEV}" target="_blank" rel="noopener" '
        f'aria-label="Reply on X, @xbSTOOPID">Reply on X</a>'
        '<a class="yh-btn yh-btn-o" href="{discord}" target="_blank" rel="noopener" '
        'aria-label="The Realm on Discord">The Realm</a>'
        '</div>'
    )


def shown_headline(entry: Entry) -> str:
    return public_text(entry.headline) or short_date(entry.date)


def _body(entry: Entry) -> str:
    paragraphs = [public_text(p) for p in entry.paragraphs]
    paragraphs = [p for p in paragraphs if p]
    if not paragraphs:
        return ""
    return '<div class="yh-body">' + "".join(f"<p>{inline(p)}</p>" for p in paragraphs) + "</div>"


def _when(entry: Entry, link: bool, relative: bool) -> str:
    shown = short_date(entry.date)
    iso = entry.date.isoformat()
    time = f'<time datetime="{iso}">{_esc(shown)}</time>'
    if link:
        time = f'<a href="{{root}}yesterday/{iso}/" rel="bookmark">{time}</a>'
    rel = f' <span class="yh-rel" data-date="{iso}"></span>' if relative else ""
    return f'<p class="yh-when">{time}{rel}</p>'


def render_board(entry: Entry, *, tag: str, title_id: str, link_title: bool, relative: bool, reply: str) -> str:
    iso = entry.date.isoformat()
    href = "{root}yesterday/" + iso + "/"
    title = _esc(shown_headline(entry))
    if link_title:
        title = f'<a href="{href}" rel="bookmark">{title}</a>'
    return (
        f'<article class="yh-board" id="day-{iso}" aria-labelledby="{title_id}">'
        f'{_when(entry, link=link_title, relative=relative)}'
        f'<{tag} class="yh-headline" id="{title_id}">{title}</{tag}>'
        f'{_body(entry)}{_verdict(entry)}{_help(entry)}{_reply(reply)}'
        f'</article>'
    )


def render_day_card(entry: Entry) -> str:
    iso = entry.date.isoformat()
    title_id = f"yh-{iso}"
    href = "{root}yesterday/" + iso + "/"
    reply = f"Reply to {full_weekday(entry.date)}."
    return (
        f'<article class="yh-day" id="day-{iso}" aria-labelledby="{title_id}">'
        f'{_when(entry, link=True, relative=False)}'
        f'<h3 class="yh-day-title" id="{title_id}"><a href="{href}" rel="bookmark">{_esc(shown_headline(entry))}</a></h3>'
        f'{_body(entry)}{_verdict(entry)}{_help(entry)}{_reply(reply)}'
        f'</article>'
    )


def _kicker(entries: list[Entry], archive: bool) -> str:
    back = '<p class="yh-back"><a href="{root}">&larr; STOOPID TV</a></p>' if archive else ""
    return (
        f'{back}'
        '<div class="yh-kicker"><div>'
        '<h1 class="yh-name" id="yh-title">Yesterday, Honestly</h1>'
        '<p class="yh-sub">Each morning, the day before. What he did, what worked, '
        "what didn't, and how you can help if you'd like.</p>"
        f'</div>{_score(entries)}</div>'
    )


def home_section(entries: list[Entry], *, archive: bool = False) -> str:
    """Hero plus earlier days. entries are visible only, newest first."""
    if not entries:
        return (
            '<section class="yh" id="yesterday" aria-labelledby="yh-title">'
            '<div class="yh-hero"><div class="yh-wrap">'
            '<h1 class="yh-name" id="yh-title">Yesterday, Honestly</h1>'
            '<p class="yh-sub">Each morning, the day before. What he did, what worked, '
            "what didn't, and how you can help if you'd like.</p>"
            '<p class="yh-empty">Nothing on the board yet.</p>'
            '</div></div></section>'
            '<div class="yh-seam" aria-hidden="true"></div>'
        )
    hero = entries[0]
    earlier = entries[1:]
    hero_html = render_board(
        hero,
        tag="h2",
        title_id="yh-hero-title",
        link_title=True,
        relative=True,
        reply="Got something to say about this one? Reply on X or jump in The Realm.",
    )
    if earlier:
        hint = "Earlier yesterdays. Scroll, linger, then tell him what you think."
        if not archive:
            hint += ' <a href="{root}yesterday/">All days</a>'
        feed = (
            '<div class="yh-feed" id="earlier"><div class="yh-wrap">'
            '<div class="yh-feed-head"><h2>Earlier on the board</h2>'
            f'<p class="yh-hint">{hint}</p></div>'
            f'<div class="yh-days">{"".join(render_day_card(entry) for entry in earlier)}</div>'
            '</div></div>'
        )
    else:
        feed = ""
    return (
        '<section class="yh" id="yesterday" aria-labelledby="yh-title">'
        f'<div class="yh-hero"><div class="yh-wrap">{_kicker(entries, archive)}{hero_html}</div></div>'
        f'{feed}</section>'
        '<div class="yh-seam" aria-hidden="true"></div>'
    )


def day_page(entry: Entry, entries: list[Entry]) -> str:
    """One shareable day. entries are the visible set, any order."""
    ordered = sorted(entries, key=lambda item: item.date)
    index = ordered.index(entry)
    older = ordered[index - 1] if index > 0 else None
    newer = ordered[index + 1] if index + 1 < len(ordered) else None
    links = []
    if older:
        links.append(
            f'<a class="yh-turn-link" href="{{root}}yesterday/{older.date.isoformat()}/" rel="prev">'
            f'&larr; {_esc(short_date(older.date))}</a>'
        )
    if newer:
        links.append(
            f'<a class="yh-turn-link" href="{{root}}yesterday/{newer.date.isoformat()}/" rel="next">'
            f'{_esc(short_date(newer.date))} &rarr;</a>'
        )
    nav = f'<nav class="yh-turn" aria-label="Other days">{"".join(links)}</nav>' if links else ""
    board = render_board(
        entry,
        tag="h1",
        title_id="yh-day-title",
        link_title=False,
        relative=True,
        reply="Got something to say about this one? Reply on X or jump in The Realm.",
    )
    return (
        '<section class="yh" id="yesterday" aria-labelledby="yh-day-title">'
        '<div class="yh-hero"><div class="yh-wrap">'
        '<p class="yh-crumb"><a href="{root}">Home</a> · <a href="{root}yesterday/">Yesterday, Honestly</a></p>'
        f'{board}{nav}'
        '</div></div></section>'
    )


def blurb(entry: Entry, limit: int = 180) -> str:
    raw = entry.paragraphs[0] if entry.paragraphs else entry.headline
    text = public_text(raw) or shown_headline(entry)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0].rstrip(".,;:")
    return cut + "…"


def page_title(entry: Entry) -> str:
    return f"{shown_headline(entry)} | Yesterday, Honestly | STOOPID TV"

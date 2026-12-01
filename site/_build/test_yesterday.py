#!/usr/bin/env python3
"""Publish rules for Yesterday, Honestly. Run: python3 site/_build/test_yesterday.py [--built]"""
from __future__ import annotations

import datetime as dt
import pathlib
import sys
import tempfile
import unittest
from zoneinfo import ZoneInfo

import yesterday

CHICAGO = yesterday.CHICAGO
SITE = pathlib.Path(__file__).resolve().parent.parent
ENTRIES = SITE / "yesterday" / "entries"
BUILD = pathlib.Path(__file__).resolve().parent
ROOT = BUILD.parent.parent


def at(iso: str) -> dt.datetime:
    parsed = dt.datetime.fromisoformat(iso)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=CHICAGO)
    return parsed


def write_entry(folder: pathlib.Path, name: str, text: str) -> yesterday.Entry:
    path = folder / name
    path.write_text(text, encoding="utf-8")
    return yesterday.load_entry(path)


class PublishRules(unittest.TestCase):
    def test_seed_entries_and_fixtures(self):
        entries = yesterday.load_entries(ENTRIES)
        by_date = {entry.date: entry for entry in entries}
        self.assertEqual(
            [entry.date for entry in entries],
            [dt.date(2099, 1, 1), dt.date(2026, 11, 29), dt.date(2026, 11, 28),
             dt.date(2026, 11, 27), dt.date(2026, 11, 26)],
        )
        for day in (dt.date(2026, 11, 27), dt.date(2026, 11, 28), dt.date(2026, 11, 29)):
            self.assertEqual(by_date[day].status, "published")
        self.assertEqual(by_date[dt.date(2026, 11, 26)].status, "vetoed")
        draft = by_date[dt.date(2099, 1, 1)]
        self.assertEqual(draft.status, "draft")
        self.assertEqual(draft.publish_at, at("2099-01-02T09:00:00"))

        after_nine = at("2026-12-01T09:00:00")
        live = yesterday.visible_entries(entries, after_nine)
        self.assertEqual(
            [entry.date for entry in live],
            [dt.date(2026, 11, 29), dt.date(2026, 11, 28), dt.date(2026, 11, 27)],
        )
        far = at("2099-06-01T12:00:00")
        later = [entry.date for entry in yesterday.visible_entries(entries, far)]
        self.assertIn(dt.date(2099, 1, 1), later)
        self.assertNotIn(dt.date(2026, 11, 26), later)

    def test_verbatim_seed_lines(self):
        entries = {entry.date: entry for entry in yesterday.load_entries(ENTRIES)}
        fri = entries[dt.date(2026, 11, 27)]
        self.assertEqual(fri.headline, "I liked all those reels")
        self.assertIn("Music reels fade out. Always.", fri.paragraphs[0])
        self.assertEqual(fri.worked, "finishing things.")
        self.assertEqual(fri.didnt, "[DEV: ...]")
        self.assertIn("Dev's Magic Errands", fri.help_line)
        sat = entries[dt.date(2026, 11, 28)]
        self.assertEqual(sat.didnt, "phone storage lol")
        self.assertIn("[DEV: confirm he wants this ask]", sat.help_line)
        sun = entries[dt.date(2026, 11, 29)]
        self.assertIn("[DEV: why, if he wants to say]", sun.paragraphs[2])
        self.assertIn("[DEV: only if he wants that public]", sun.didnt)
        self.assertIn("Stoo's shirt never changes, only Dov's does.", sun.paragraphs[1])

    def test_draft_waits_for_chicago_nine_including_dst(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            summer = write_entry(folder, "2026-07-14.md", """---
date: 2026-07-14
headline: "summer draft"
status: draft
publish_at: 2026-07-15T09:00:00
worked: "ok"
didnt: "ok"
---

Summer body.
""")
            winter = write_entry(folder, "2026-12-01.md", """---
date: 2026-12-01
headline: "winter draft"
status: draft
publish_at: 2026-12-02T09:00:00
worked: "ok"
didnt: "ok"
---

Winter body.
""")
            # 14:00 UTC is 9:00 AM CDT. 13:59 UTC is still 8:59 AM CDT.
            self.assertFalse(yesterday.is_visible(summer, at("2026-07-15T13:59:00+00:00")))
            self.assertTrue(yesterday.is_visible(summer, at("2026-07-15T14:00:00+00:00")))
            # 15:00 UTC is 9:00 AM CST. 14:59 UTC is 8:59 AM CST.
            self.assertFalse(yesterday.is_visible(winter, at("2026-12-02T14:59:00+00:00")))
            self.assertTrue(yesterday.is_visible(winter, at("2026-12-02T15:00:00+00:00")))

    def test_approved_is_immediate_and_vetoed_never_shows(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            approved = write_entry(folder, "2026-11-20.md", """---
date: 2026-11-20
headline: "go early"
status: approved
publish_at: 2026-11-21T09:00:00
worked: "ok"
didnt: "ok"
---

Early.
""")
            vetoed = write_entry(folder, "2026-11-21.md", """---
date: 2026-11-21
headline: "nope"
status: vetoed
publish_at: 2026-11-22T09:00:00
worked: "secret worked"
didnt: "secret didn't"
---

This must stay off the site.
""")
            removed = at("2026-11-20T08:00:00")
            self.assertTrue(yesterday.is_visible(approved, removed))
            self.assertFalse(yesterday.is_visible(vetoed, at("2030-01-01T00:00:00+00:00")))
            html_out = yesterday.home_section(yesterday.visible_entries([approved, vetoed], removed))
            self.assertIn("go early", html_out)
            self.assertNotIn("secret worked", html_out)
            self.assertNotIn("This must stay off the site.", html_out)

    def test_missing_file_is_not_a_day(self):
        entries = yesterday.load_entries(ENTRIES)
        self.assertNotIn(dt.date(2026, 11, 25), [entry.date for entry in entries])

    def test_bad_files_fail_loudly(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = pathlib.Path(tmp)
            (folder / "2026-11-01.md").write_text("""---
date: 2026-11-02
headline: "wrong day"
status: draft
publish_at: 2026-11-02T09:00:00
---

Nope.
""", encoding="utf-8")
            with self.assertRaises(yesterday.EntryError):
                yesterday.load_entry(folder / "2026-11-01.md")
            (folder / "notes.txt").write_text("hello", encoding="utf-8")
            with self.assertRaises(yesterday.EntryError):
                yesterday.load_entries(folder)

    def test_fill_ins_stay_in_files_and_drop_off_the_page(self):
        self.assertIsNone(yesterday.public_text("[DEV: ...]"))
        self.assertIsNone(yesterday.public_text("I liked [DEV: the thing] a lot."))
        self.assertEqual(
            yesterday.public_text("I bounce around a lot. [DEV: only if he wants that public]"),
            "I bounce around a lot.",
        )
        self.assertEqual(
            yesterday.public_text(
                "I was born in 91, and my mom watched it all the time growing up. [DEV: why, if he wants to say]"
            ),
            "I was born in 91, and my mom watched it all the time growing up.",
        )
        help_line = (
            "if you've worked with me on a yard, a project or anything else, a quick "
            "[LinkedIn](https://www.linkedin.com/in/devin-rasche) recommendation would mean a lot. "
            "[DEV: confirm he wants this ask]"
        )
        shown = yesterday.public_text(help_line)
        self.assertNotIn("[DEV:", shown)
        self.assertIn("https://www.linkedin.com/in/devin-rasche", shown)
        self.assertIn("recommendation would mean a lot.", shown)
        text = yesterday.inline(
            "Send them to [Dev's Magic Errands](magic-errands/). <script>alert(1)</script>"
        )
        self.assertIn('href="{root}magic-errands/"', text)
        self.assertIn("Dev&#x27;s Magic Errands", text)
        self.assertIn("&lt;script&gt;", text)
        self.assertNotIn("<script>", text)
        self.assertNotIn("[DEV:", yesterday.inline("Fine. [DEV: secret] <script>alert(1)</script>"))
        with self.assertRaises(yesterday.EntryError):
            yesterday.inline("[click](javascript:alert(1))")

    def test_home_hides_fixtures_and_counts_the_streak(self):
        entries = yesterday.load_entries(ENTRIES)
        live = yesterday.visible_entries(entries, at("2026-12-01T18:00:00+00:00"))
        page = yesterday.home_section(live)
        self.assertIn("Yesterday, Honestly", page)
        self.assertIn("what NOT to do", page)
        self.assertIn("on our end", page)
        self.assertIn("I liked all those reels", page)
        self.assertIn("Day 03", page)
        self.assertIn("3-day streak", page)
        self.assertIn("https://x.com/xbSTOOPID", page)
        self.assertIn("{discord}", page)
        self.assertIn("{root}magic-errands/", page)
        self.assertIn("https://www.linkedin.com/in/devin-rasche", page)
        self.assertIn("Music reels fade out. Always.", page)
        self.assertIn("I bounce around a lot.", page)
        self.assertIn("growing up.", page)
        self.assertNotIn("[DEV:", page)
        self.assertNotIn("why, if he wants to say", page)
        self.assertNotIn("only if he wants that public", page)
        self.assertNotIn("confirm he wants this ask", page)
        friday = page.split('id="day-2026-11-27"', 1)[1].split("</article>", 1)[0]
        self.assertNotIn("Didn", friday)
        self.assertIn("finishing things.", friday)
        self.assertNotIn("vetoed test day", page)
        self.assertNotIn("VETOED FIXTURE", page)
        self.assertNotIn("unpublished draft fixture", page)
        self.assertNotIn("UNPUBLISHED DRAFT FIXTURE", page)
        self.assertEqual(yesterday.streak_length(live), 3)
        self.assertEqual(yesterday.short_date(dt.date(2026, 11, 29)), "Sun Nov 29, 2026")
        self.assertEqual(yesterday.short_date(dt.date(2026, 11, 28)), "Sat Nov 28, 2026")
        self.assertEqual(yesterday.short_date(dt.date(2026, 11, 27)), "Fri Nov 27, 2026")
        # A gap breaks the streak but still counts the day.
        self.assertEqual(yesterday.streak_length(live[:2]), 2)

    def test_permalink_has_neighbors(self):
        live = yesterday.visible_entries(yesterday.load_entries(ENTRIES), at("2026-12-01T18:00:00+00:00"))
        sunday = next(entry for entry in live if entry.date == dt.date(2026, 11, 29))
        page = yesterday.day_page(sunday, live)
        self.assertIn("what NOT to do", page)
        self.assertIn("{root}yesterday/2026-11-28/", page)
        self.assertNotIn("{root}yesterday/2026-11-30/", page)
        self.assertNotIn("vetoed test day", page)

    def test_publish_window_follows_chicago(self):
        # Second Sunday in March 2026 is the 8th: 9:00 AM is CDT, 14:00 UTC.
        self.assertTrue(yesterday.in_publish_hour(at("2026-03-08T14:00:00+00:00")))
        self.assertFalse(yesterday.in_publish_hour(at("2026-03-08T15:00:00+00:00")))
        # First Sunday in November 2026 is the 1st: 9:00 AM is CST, 15:00 UTC.
        self.assertFalse(yesterday.in_publish_hour(at("2026-11-01T14:00:00+00:00")))
        self.assertTrue(yesterday.in_publish_hour(at("2026-11-01T15:00:00+00:00")))
        self.assertTrue(yesterday.in_publish_hour(at("2026-07-15T14:30:00+00:00")))
        self.assertTrue(yesterday.in_publish_hour(at("2026-12-15T15:30:00+00:00")))
        self.assertFalse(yesterday.should_run(at("2026-12-15T14:00:00+00:00"), "schedule", "0 14 * * *"))
        self.assertTrue(yesterday.should_run(at("2026-12-15T15:05:00+00:00"), "schedule", "0 15 * * *"))
        self.assertTrue(yesterday.should_run(at("2026-07-15T14:05:00+00:00"), "schedule", "0 14 * * *"))
        self.assertFalse(yesterday.should_run(at("2026-07-15T15:05:00+00:00"), "schedule", "0 15 * * *"))
        # 16:00 UTC catch-up is after 9:00 AM in both CST and CDT.
        self.assertTrue(yesterday.should_run(at("2026-12-15T16:10:00+00:00"), "schedule", "0 16 * * *"))
        self.assertTrue(yesterday.should_run(at("2026-07-15T16:10:00+00:00"), "schedule", "0 16 * * *"))
        self.assertTrue(yesterday.should_run(at("2026-12-15T12:00:00+00:00"), "workflow_dispatch", ""))
        self.assertFalse(yesterday.should_run(at("2026-12-15T13:00:00+00:00"), "schedule", "0 13 * * *"))

    def test_repo_guards(self):
        deploy = (ROOT / ".github" / "workflows" / "deploy-site.yml").read_text(encoding="utf-8")
        publish = (ROOT / ".github" / "workflows" / "publish-yesterday.yml").read_text(encoding="utf-8")
        build_py = (BUILD / "build.py").read_text(encoding="utf-8")
        self.assertIn("default: false", deploy)
        self.assertIn("inputs.cutover", deploy)
        self.assertIn("CLOUDFLARE_API_TOKEN", deploy)
        self.assertIn("CLOUDFLARE_ACCOUNT_ID", deploy)
        self.assertIn('encoding="utf-8"', build_py)
        self.assertIn("yesterday/entries", deploy)
        self.assertNotIn("cutover=true", publish)
        self.assertIn("cutover=false", publish)
        self.assertIn("0 14 * * *", publish)
        self.assertIn("0 15 * * *", publish)
        self.assertIn("0 16 * * *", publish)
        self.assertNotIn("0 17 * * *", publish)
        self.assertNotIn("0 18 * * *", publish)
        self.assertNotIn("0 19 * * *", publish)


class BuiltSite(unittest.TestCase):
    def test_built_pages_omit_vetoed_and_undue_drafts(self):
        pages = [path.read_text(encoding="utf-8") for path in SITE.rglob("*.html")
                 if "_build" not in path.parts and "_cloudflare" not in path.parts]
        blob = "\n".join(pages)
        self.assertIn("what NOT to do", blob)
        self.assertIn("on our end", blob)
        self.assertIn("I liked all those reels", blob)
        self.assertNotIn("[DEV:", blob)
        self.assertNotIn("why, if he wants to say", blob)
        self.assertNotIn("only if he wants that public", blob)
        self.assertNotIn("confirm he wants this ask", blob)
        self.assertNotIn("vetoed test day", blob)
        self.assertNotIn("VETOED FIXTURE", blob)
        self.assertNotIn("this veto must not render", blob)
        now = dt.datetime.now(CHICAGO)
        due = now >= dt.datetime(2099, 1, 2, 9, tzinfo=CHICAGO)
        if due:
            self.assertIn("unpublished draft fixture", blob)
        else:
            self.assertNotIn("unpublished draft fixture", blob)
            self.assertNotIn("UNPUBLISHED DRAFT FIXTURE", blob)
            self.assertFalse((SITE / "yesterday" / "2099-01-01" / "index.html").exists())
        self.assertFalse((SITE / "yesterday" / "2026-11-26" / "index.html").exists())
        for day in ("2026-11-27", "2026-11-28", "2026-11-29"):
            page = SITE / "yesterday" / day / "index.html"
            self.assertTrue(page.is_file(), day)
            text = page.read_text(encoding="utf-8")
            self.assertIn("https://x.com/xbSTOOPID", text)
            self.assertIn("https://discord.gg/HfMSzrEEx", text)
            self.assertNotIn("{discord}", text)
            self.assertNotIn("{root}", text)
        home = (SITE / "index.html").read_text(encoding="utf-8")
        self.assertIn('id="yesterday"', home)
        self.assertIn('id="earlier"', home)
        self.assertIn("Day 03", home)
        self.assertIn("3-day streak", home)
        self.assertIn("./yesterday/2026-11-29/", home)
        self.assertIn("./embeds/home.html", home)
        archive = (SITE / "yesterday" / "index.html").read_text(encoding="utf-8")
        self.assertIn("what NOT to do", archive)
        self.assertNotIn("vetoed test day", archive)


if __name__ == "__main__":
    built = "--built" in sys.argv
    sys.argv = [arg for arg in sys.argv if arg != "--built"]
    if not built:
        sys.argv.append("PublishRules")
    unittest.main(verbosity=1)

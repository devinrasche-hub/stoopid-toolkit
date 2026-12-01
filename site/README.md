# stoopidtv.com

The public site, rebuilt from the Wix snapshot of 2026-11-11 (see `docs/stoopidtv-wix-snapshot/`). Plain static files; every link is relative, so this folder works at a domain root or in a subfolder.

- Edit page bodies in `_build/embeds-original/*.html` (the original embeds) or the hand-written pages, nav and footer in `_build/build.py`, then run `python3 site/_build/build.py`. Don't edit the generated `index.html` files or `embeds/` directly.
- `build.py` finishes with a link check (`_build/check_links.py`, also runnable on its own) and exits with an error if any link is root-absolute, points back at stoopidtv.com instead of being relative, or leads to a missing page, file, `#anchor` or `api/` function. `404.html`, `rel="canonical"` and the `og:`/`twitter:` tags are allowed full URLs. It also covers `museum/`, which `build.py` doesn't generate. The deploy workflow runs `build.py`, so a broken link stops the deploy.
- `assets/site.js` sizes each framed page to its content.
- Donate goes to Buy Me a Coffee. Hire Dev "Book Now" goes to Ask Dev.
- The footer newsletter box and the Earn form post to `/api/signup`, a Cloudflare Pages Function in `_cloudflare/` that writes to the D1 database `stoopidtv_signups`. It only writes; nothing reads sign-ups back out. They only work on the Cloudflare deployment, not on the GitHub Pages preview.
- Not carried over from Wix: online booking/checkout, the store.
- Fonts are self-hosted in `assets/fonts/` (woff2 + `fonts.css`, latin and latin-ext), so no page talks to Google. The shell and every embed link `fonts.css`. Stoopid Boy's cartridges are compressed text, so its loader swaps their Google font link for `fonts.css` as each game opens (don't edit the compressed `<script type=text/plain>` blocks by hand). To add a family or weight, add it to `REQUESTS` in `_build/fetch_fonts.py` and run `python3 site/_build/fetch_fonts.py`.

## Deploying

`.github/workflows/deploy-site.yml` publishes this folder to Cloudflare Pages (project `stoopidtv`) on every push to `main` that touches `site/`. Run it by hand with **cutover** ticked to point stoopidtv.com at it.

## Reading sign-ups

Cloudflare dashboard → Storage & databases → D1 → `stoopidtv_signups` → Console:

```sql
SELECT created_at, list, email, first_name, hangout FROM signups ORDER BY created_at DESC;
```

`list` is `newsletter` or `earn`. The same address can only appear once per list.

## Arcade billboards

Six little billboards sit beside STOOPID BOY on `/arcade/` (three each side; a grid under the game on narrow screens). The slots, the price and who has rented what are all in the `BILLBOARDS` block near the top of `_build/build.py`.

- **Empty slot** (`None`): shows "Insert your ad here!" and the price, and opens a "Rent a billboard" form with that slot picked. Requests go to `/api/billboard` (`_cloudflare/functions/api/billboard.js`) and into the D1 table `billboard_requests`. Nothing is charged on the site; Dev follows up by email.
- **Rented slot**: set it to `{"name": "...", "url": "https://...", "img": "assets/ads/<file>.png"}`, put a 300 x 250 image in `site/assets/ads/`, rebuild and push. It shows the image with a small "Ad" tag and links out with `rel="sponsored"`.
- **Price**: `BILLBOARD_PRICES` sets the monthly price per row, the same on both sides, climbing from the bottom (bottom $10, middle $15, top $20).
- **Alerts**: each new request sends an ntfy push ("New billboard request", which slot and the request number; no names or emails) to the topic in the repo secret `NTFY_TOPIC`, the same one Ask Dev uses. The deploy workflow copies it onto the Pages project. A failed push never loses a request.

Reading requests (Cloudflare dashboard → D1 → `stoopidtv_signups` → Console, or `npx wrangler d1 execute stoopidtv_signups --remote --command "..."`):

```sql
SELECT created_at, slot, name, email, promote, link FROM billboard_requests ORDER BY created_at DESC;
```

## Yesterday, Honestly

A daily billboard at the top of the homepage. Each entry is the day before: what Dev did, what worked, what didn't, and an optional line on how to help. The newest published day is the big board. Earlier days sit under it. A single day can be shared at `/yesterday/YYYY-MM-DD/`, and `/yesterday/` is the whole board.

Entries are one Markdown file per covered day in `site/yesterday/entries/`. `2026-11-29.md` is Sunday, Nov 29, even though it goes up Monday. A bot can write the file. Dev can edit it in any text editor.

```markdown
---
date: 2026-11-29
headline: what NOT to do
status: draft
publish_at: 2026-11-30T09:00:00
worked: one focused thing at a time, eventually.
didnt: I bounce around a lot.
help: what games did you play as a kid that still stick with you?
---

First paragraph of the day.

A [DEV: fill this in] stays in the file. The built site skips that sentence until it's replaced or cut.
Links look like [Dev's Magic Errands](magic-errands/).
```

`publish_at` is Central time with no offset. `T09:00:00` is 9:00 AM. The build reads that as America/Chicago, so the same line is 9:00 AM CST in winter and 9:00 AM CDT in summer. `status` is `draft`, `approved`, `published`, or `vetoed`.

**Add a day.** Put tomorrow morning's file in with `status: draft` and `publish_at` at the next 9:00 AM Central, then push. It stays off the site until that time.

**Approve it early.** Set `status: approved` (or `published`), run `python3 site/_build/build.py`, and push. Approved and published entries go up with that push.

**Veto it.** Before 9:00 AM, set `status: vetoed` or delete the file, and push. A draft that has not reached `publish_at` is not in the built pages, so that is the whole veto. To take down a day that is already up, veto or delete it, run `python3 site/_build/build.py`, and push.

**9:00 AM.** `.github/workflows/publish-yesterday.yml` runs at 14:00 and 15:00 UTC. It continues only when the clock in America/Chicago is in the 9:00 AM hour, rebuilds, and if a due draft changed the pages, commits them and deploys. A 16:00 UTC run catches a 9:00 AM run that started late. Running the workflow by hand does the same catch-up. It still will not publish a draft early. Vetoed files, deleted files, and drafts that are not due yet never appear in the built HTML.

A `[DEV: ...]` fill-in stays in the file until Dev replaces it or cuts it. The build leaves that sentence out of the site. A line that is only a placeholder, such as `didnt: "[DEV: ...]"`, is omitted entirely. Replace the placeholder and the next build includes the line.

`2026-11-26.md` (vetoed) and `2099-01-01.md` (a draft that is not due) are fixtures so the build can prove those days stay off the site. Delete them whenever you like.

This repo is public. A veto keeps a day off stoopidtv.com. It does not erase the git commit. Don't put passwords, addresses, or anything else that shouldn't be in a public repo into a draft.

## The Unmade Museum

`museum/` is the game, served as-is (it isn't built by `build.py`). To ship a new build, replace `museum/index.html`, then re-add the link-preview block (`og:` / `twitter:` tags, marked with a comment near the top of `<head>`). `exhibits/` rarely changes. `_headers` stops other sites from framing it. The homepage section and trailer (`assets/museum-trailer.mp4`, `assets/museum-poster.jpg`) live outside `museum/` so a new build can't break them.

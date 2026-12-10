# Scholar Wrapped 🕹️

An arcade-style "year in review" for researchers, in the spirit of the end-of-year
recaps from music and streaming apps. Pick a researcher and a year, press **START**,
and get an animated story with chiptune sound effects, a synthwave CRT backdrop, a
"boss paper", a high-score table, and a researcher class. It ends with a shareable
1080×1920 card.

It runs entirely in the browser with **no AI, no backend and no tracking**. Data
comes live from [OpenAlex](https://openalex.org), a free and open (CC0) catalogue
of research.

## The story

| Slide | What it shows |
| --- | --- |
| Player 1 | Name, institution, 3-2-1-GO countdown |
| Coins collected | Papers published that year, vs the year before |
| Speedrun splits | Papers by month, busiest month, first paper of the year |
| Combo meter | Citations received that year, 8-year history, personal bests |
| Boss paper | The paper (from any year) that was cited most that year |
| High scores | That year's papers ranked by citations, with top 1% / 10% badges |
| Co-op mode | Unique co-authors, new collaborators, top partners |
| Countries unlocked | Countries and institutions across your co-authors |
| Zones explored | Main research topics and fields |
| Power-ups | Open access share, first/last/corresponding authorship, venues |
| Character sheet | Career h-index, citations, i10-index, works, years active |
| Researcher class | A rule-based archetype (Speedrunner, Party Leader, Globetrotter…) |
| Stage clear | Summary, toy "final score", save card, share link |

Slides with nothing to show (for example, no co-authors) are skipped or swapped
for a variant.

**Controls:** tap right or press <kbd>→</kbd> for the next slide, tap left or
<kbd>←</kbd> to go back, hold or <kbd>Space</kbd> to pause, <kbd>M</kbd> for sound,
<kbd>F</kbd> for browser fullscreen, <kbd>Esc</kbd> to exit. The site fills the
window on any screen; on desktop the layouts spread out to use the width.

**Share links:** `?author=A5086198262&year=2025` opens with that researcher selected.
`?demo=1` loads a fictional demo player.

## Finding the right person

OpenAlex author search only matches names. For common names, add your
institution after a comma: `Jane Doe, Manchester` (or `Jane Doe at MIT`).
Matching profiles are listed first, with the institution shown in green. If a
plain search like `jane doe manchester` finds nobody, the last words are
retried as an institution automatically. An ORCID always gives an exact match.

OpenAlex sometimes merges several people with the same name into one profile.
When a profile lists more than one institution, a **COUNT PAPERS FROM** picker
appears: choose one and the wrap only counts papers where *this author* listed
that institution, with career totals (works, citations, h-index) rebuilt from
those papers. The choice is kept in the share link (`&inst=I…`). The real fix
is to correct the profile at openalex.org.

## Sharing

The final screen has **SAVE CARD** (a 1080×1920 image) and **SHARE LINK**,
which opens a panel with the link, a copy button (with a fallback for browsers
without the Clipboard API), the phone's share sheet where available, and
LinkedIn / Bluesky / X / email shortcuts.

## Running locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests for the stats engine
npm run build    # static site in dist/
```

## Deploying to GitHub Pages

Every push to `main` runs the tests, builds, and deploys via
`.github/workflows/deploy.yml`. One-time setup: in the repo, go to
**Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.

The build uses relative paths, so it works at `https://<owner>.github.io/<repo>/`
or on a custom domain without changes.

## How the numbers are made

- **Papers** are OpenAlex works by the author with that publication year
  (paratext such as covers and tables of contents excluded). A preprint and its
  published version with the same title are counted once.
- **Citations in a year** are citations the author's work received during that
  year, from OpenAlex's per-year counts.
- **Boss paper** is the work with the most citations received in that year,
  from the author's 100 most cited works plus that year's papers.
- **Co-authors and countries** come from the authorships on that year's papers.
- **Top 1% / 10%** use OpenAlex's field-normalised citation percentiles.
- **Researcher class** and **final score** are deterministic and just for fun
  (see `src/data/archetype.ts` and `arcadeScore` in `src/data/stats.ts`).

OpenAlex builds author profiles automatically, so they are sometimes split or
merged incorrectly, and numbers will differ from Google Scholar or Scopus.
Researchers can fix their own profile at openalex.org.

### API budget

OpenAlex is free, but the API is metered. Without a key, each network (IP address)
gets $0.10 of usage per day. One wrap costs about $0.0004, plus $0.001 if the player
was found by name search (ORCID and ID lookups are free), so a single network can run
dozens of wraps a day. Visitors can paste their own free OpenAlex API key (stored
only in their browser) for a 10× budget. No key is embedded in the site. Responses
are cached in `localStorage` for 12 hours.

## Project layout

```
src/
  api/openalex.ts     OpenAlex client: search, fetch, caching, retries, errors
  data/stats.ts       Raw OpenAlex data -> WrappedStats (pure, unit tested)
  data/archetype.ts   Rule-based researcher classes
  data/demo.ts        Fictional demo researcher
  story/engine.ts     Stories-style player (progress bars, tap/hold/keys)
  story/slides.ts     The slides
  fx/                 Pixel sprites, Web Audio chiptune, canvas backdrop, animation helpers
  share/card.ts       PNG share card
tests/stats.test.ts
```

Fonts: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) and
[VT323](https://fonts.google.com/specimen/VT323) (SIL Open Font License), self-hosted
via Fontsource. All sprites and music are original and generated in code.

## Credits

Made by Adrian Mircea Nenu & Claude. Data from [OpenAlex](https://openalex.org) (CC0).

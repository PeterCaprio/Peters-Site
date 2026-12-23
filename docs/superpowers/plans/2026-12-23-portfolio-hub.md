# Portfolio Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Changed after the build:** Peter reads on Wikipedia. The article import, cleaner and on-site reader
> (parts of Tasks 3 and 4) were removed; cards link to Wikipedia. The spec is current.

**Goal:** A static personal hub with Peter's Wikipedia articles, GitHub projects and photography.

**Architecture:** A Node sync script reads the Wikipedia user page and its articles into committed JSON; Astro builds static pages from that JSON and a hand-edited projects file. GitHub Actions deploys to Pages and re-syncs weekly.

**Tech Stack:** Astro 7, TypeScript, Vitest 5, sanitize-html, node-html-parser, Fraunces and Source Sans 3 (self-hosted via @fontsource-variable). Node >= 22.23.4.

**Spec:** `docs/superpowers/specs/2026-12-23-portfolio-hub-design.md`

## Global Constraints
- "Field atlas" look: large photos, serif headings, warm granite and dry-grass colors, thin contour lines. No gradient blobs, no grids of identical icon cards.
- No invented copy about Peter. Unwritten text is a visibly marked placeholder in a data file.
- Every article page credits Wikipedia contributors, names CC BY-SA 4.0, and links the article and its history. Every photo keeps its own credit and license.
- Wikimedia requests: serial, at least 2 s apart, User-Agent `PersonalPortfolioBuilder/0.1 (personal static site; low volume)` with no personal details, honor `Retry-After` on 429.
- No Strava, server, accounts or CMS.
- All internal links and assets respect Astro `base` (env `SITE_BASE`, default `/`).

## Review Focus
- 429 or outage mid-sync: previously committed content stays; nothing is half-written (Task 3).
- Missing (red link) or redirected article: skipped with a warning, or saved under the listed slug (Task 3).
- Article with no image: card shows a contour-line placeholder (Task 4).
- Built under `/Peters-Site/`: no link or image 404s (Task 6).
- Gallery captions containing `[[a|b]]` links: the inner pipe does not cut the caption (Task 2).

---

### Task 1: Scaffold, theme and home page

**Files:** Create `package.json`, `astro.config.mjs`, `tsconfig.json`, `.gitignore`, `src/layouts/Base.astro`, `src/styles/theme.css`, `src/pages/index.astro`, `src/assets/photos/{sierra,aspens,ridge}.jpg`, `src/lib/url.ts`, `tests/url.test.ts`

**Interfaces:** Produces `href(path: string, base?: string): string`; `<Base title description?>` layout with nav Writing, Projects, About.

- [ ] **Step 1: Failing test** `tests/url.test.ts`
```ts
expect(href('/writing/', '/')).toBe('/writing/')
expect(href('/writing/', '/Peters-Site')).toBe('/Peters-Site/writing/')
expect(href('writing/', '/Peters-Site/')).toBe('/Peters-Site/writing/')
```
- [ ] **Step 2:** Install dependencies; `npx vitest run` fails.
- [ ] **Step 3:** Implement `href` (base defaults to `import.meta.env.BASE_URL`). Copy the three supplied photos (1 sierra, 2 aspens, 3 ridge), metadata stripped. Theme tokens in `theme.css`, light and dark; layout; home with the sierra photo as hero, name "Peter J. Caprio", and three section entries (Writing with aspens, Projects with ridge, About). Images through `astro:assets`.
- [ ] **Step 4:** `npx vitest run && npm run build` pass.
- [ ] **Step 5:** Commit.

### Task 2: User page parser

**Files:** Create `scripts/lib/userpage.mjs`, `tests/userpage.test.ts`, `tests/fixtures/userpage.wiki` (copy of the real page)

**Interfaces:** Produces `parseUserPage(wikitext: string): { regions: Region[], gallery: GalleryPhoto[] }`
- `Region = { name, groups: { name, articles: { title, label, slug }[] }[] }`
- `GalleryPhoto = { file, caption, region }` (caption as plain text)
- `slugify(title: string): string`

- [ ] **Step 1: Failing tests** on the fixture: region names are `San Francisco Bay Area Geography`, `Sierra Nevada Geography`, `Colorado Geography`; `ᛜ`, `◎`, `'''` and trailing colons never appear in names; 25 articles in total (15, 8, 2); `Grizzly Creek, Contra Costa County|Grizzly Creek` keeps title and label apart; Sierra group names include `Kaweah River Watershed`, `Sequoia National Park`, `Kings Canyon National Park`, `Sequoia Groves`; 30 gallery photos; the caption of `File:Foxtail Pines on Avalanche Pass.jpg` ends `on Avalanche Pass in Kings Canyon`.
- [ ] **Step 2:** Run, fails.
- [ ] **Step 3:** Implement. Level-2 heading = region; deeper headings and bold-only lines = group (a group with no articles is dropped); `Article Photo Galleries` is not a region.
- [ ] **Step 4:** Run, passes.
- [ ] **Step 5:** Commit.

### Task 3: Sync from Wikipedia

**Files:** Create `scripts/lib/wiki.mjs`, `scripts/lib/clean.mjs`, `scripts/sync-wikipedia.mjs`, `tests/sync.test.ts`, output `src/content/wiki/{index.json,articles/<slug>.json}`

**Interfaces:**
- Consumes `parseUserPage`, `slugify`.
- Produces `createClient({ fetch, sleep }): { getJson(url), getText(url) }`, `cleanArticle(html: string, slugByTitle: Map<string,string>): string`, `sync({ client, outDir }): Promise<{ saved: number, skipped: string[] }>`
- `index.json = { syncedAt, regions, gallery }`; each article entry adds `thumb: Image | null`, `description`. `Image = { src, width, height, credit, license, page }`
- `articles/<slug>.json = { title, slug, html, revid, url }`

- [ ] **Step 1: Failing tests** with a fake fetch: a 429 with `Retry-After: 7` sleeps 7000 then succeeds; five 429s throw; a failed `sync` leaves the existing `outDir` byte-identical; a missing page is listed in `skipped`; a redirected title is saved under the listed slug; `cleanArticle` removes scripts, styles, edit links, navboxes and `on*` attributes, keeps infobox, figures and references, rewrites links to listed articles to `/writing/<slug>/`, other `/wiki/` links to `https://en.wikipedia.org/wiki/...`, and protocol-relative image URLs to `https:`.
- [ ] **Step 2:** Run, fails.
- [ ] **Step 3:** Implement. User page via `index.php?action=raw`; articles via `api.php?action=parse`; thumbnails and descriptions via `prop=pageimages|description`; credits via `prop=imageinfo&iiprop=url|size|extmetadata`. Batch titles (up to 50). Write to a temp directory, swap only on success. Images are hotlinked from `upload.wikimedia.org`.
- [ ] **Step 4:** Run, passes. Then `npm run sync`; expect about 25 saved. Commit the content. If Wikimedia still answers 429, stop and report; do not fake content.
- [ ] **Step 5:** Commit.

### Task 4: Writing pages

**Files:** Create `src/lib/wiki.ts`, `src/components/{Scroller,ArticleCard}.astro`, `src/pages/writing/index.astro`, `src/pages/writing/[slug].astro`, `tests/pages.test.ts`

**Interfaces:** Consumes the JSON of Task 3 and `href`. Produces `getRegions()`, `getArticle(slug)`, `withBase(html: string, base: string): string`.

- [ ] **Step 1: Failing tests:** `withBase` prefixes only root-relative `href`s; after a build, `writing/index.html` has one heading per region and group, each article page contains `CC BY-SA 4.0` and an `action=history` link, and a card with `thumb: null` has class `contour-placeholder`.
- [ ] **Step 2:** Run, fails.
- [ ] **Step 3:** Implement. Region jump links; one scroll-snap row per group, usable by touch, keyboard and arrow buttons; reader with about 70ch measure; gallery strip per region with captions and credits.
- [ ] **Step 4:** Run, passes.
- [ ] **Step 5:** Commit.

### Task 5: Projects and About

**Files:** Create `src/data/projects.ts`, `src/data/about.ts`, `src/pages/projects.astro`, `src/pages/about.astro`, `tests/projects.test.ts`

**Interfaces:** `Project = { title: string; repo: string; group: string; description: string; image?: string }`; `groupProjects(list: Project[]): { group: string; projects: Project[] }[]`

- [ ] **Step 1: Failing test:** groups keep first-appearance order; empty list gives `[]`.
- [ ] **Step 2:** Run, fails.
- [ ] **Step 3:** Implement. Ship an empty project list with a commented example and the groups GIS, Environmental, Data Science, Trip Reports; the page shows a short empty state. About holds a marked placeholder and the Wikipedia user page link.
- [ ] **Step 4:** `npx vitest run && npm run build` pass.
- [ ] **Step 5:** Commit.

### Task 6: Deploy, weekly sync and verification

**Files:** Create `.github/workflows/{deploy,sync}.yml`, modify `README.md`

- [ ] **Step 1:** `deploy.yml`: on push to `main`, test, build with `SITE_BASE` from `actions/configure-pages`, deploy to Pages. `sync.yml`: weekly and manual; run `npm run sync`, commit changed content, trigger deploy.
- [ ] **Step 2:** README: run locally, add a project, sync, enable Pages.
- [ ] **Step 3:** `SITE_BASE=/Peters-Site npm run build`; a script confirms every internal `href` and `src` in `dist/` resolves to a file.
- [ ] **Step 4:** Playwright screenshots of home, writing, one article and projects at 1440px and 390px, light and dark; no horizontal page overflow; fix what looks wrong.
- [ ] **Step 5:** Commit and push the branch. No pull request unless asked.

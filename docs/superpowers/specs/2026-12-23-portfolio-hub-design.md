# Portfolio hub: design

## Intent
A central hub for a wide set of interests: Wikipedia writing, GitHub projects and photography.
Something pleasant to browse and to send to people.

## Goals
- Modern, pleasant UI that does not look AI-generated: a "field atlas" feel. Large photos,
  serif headings, warm granite and dry-grass colors, thin contour-line details.
- Writing: the articles on [User:Peter J. Caprio](https://en.wikipedia.org/wiki/User:Peter_J._Caprio),
  grouped by the sections of that page, with photo thumbnails from the articles. Neat horizontal
  scrolling; each opens in a reader on the site.
- Projects: cards in groups (GIS, Environmental, Data Science, Trip Reports, ...) with
  descriptions Peter writes in one data file. Peter chooses the repos.

## Non-goals
Strava or other metrics (later). No server, accounts or CMS.

## Anti-goals
Gradient blobs, grids of identical icon cards, invented copy about Peter, uncredited Wikipedia text.

## Constraints
- Wikipedia text is CC BY-SA 4.0: each article credits contributors, names the license and links
  to the original. Each photo keeps its own credit and license.
- Wikimedia rate-limits bots: the sync sends an identifying User-Agent without personal details,
  works serially, backs off on 429 and caches what it fetched.

## Approaches
1. **Static site (Astro) on GitHub Pages, content copied in by a script, refreshed weekly (picked).**
   Fast and free for a public repo; Wikipedia edits can lag up to a week.
2. Load from Wikipedia live in the browser: always current, but slower and rate limited.
3. App with a server: could serve live Strava data later, too much for this version.

## Left to the builder
Exact type, palette values, layout details, and where the three supplied background photos go.

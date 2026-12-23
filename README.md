# Peter's site

A personal hub: Wikipedia writing, GitHub projects and photography. Built with Astro.

## Run it
```bash
npm install
```
```bash
npm run dev
```

## Change things
- **Projects:** edit `src/data/projects.ts`.
- **About:** edit `src/data/about.ts`.
- **Photos:** replace the files in `src/assets/photos/`.
- **Articles:** edit your Wikipedia user page, then sync.

## Sync from Wikipedia
```bash
npm run sync
```
This rewrites `src/content/wiki`; commit the result. It also runs every Monday through GitHub Actions.
If anything fails (including Wikimedia's "too many requests"), the old content is left as it was.

## Publish
1. On GitHub: Settings → Pages → Source: **GitHub Actions**.
2. Merge to `main`. The Deploy workflow tests, builds and publishes.

## Credits
Article text is by Wikipedia contributors, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

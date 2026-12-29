# Peter's site

A personal hub: Wikipedia writing, GitHub projects and photography. Built with Astro.

## Run it
Needs Node 22.23.4 or newer.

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
This rewrites `src/content/wiki/index.json` (links, thumbnails, gallery); commit the result. It also runs every Monday
through GitHub Actions. If Wikipedia refuses the thumbnail requests, the links still update and earlier thumbnails stay.

## Publish
1. On GitHub: Settings → Pages → Source: **GitHub Actions**.
2. Merge to `main`. The Deploy workflow tests, builds and publishes.

## Credits
Thumbnails and photos come from Wikipedia and Wikimedia Commons; each links to its credit and license.

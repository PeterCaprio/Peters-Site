// Copies the articles listed on the user page into src/content/wiki. Run with `npm run sync`.
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'node-html-parser';
import { cleanArticle } from './lib/clean.mjs';
import { parseUserPage } from './lib/userpage.mjs';
import { createClient } from './lib/wiki.mjs';

const USER_PAGE = 'User:Peter J. Caprio';
const WIKI = 'https://en.wikipedia.org';
const api = (params) => `${WIKI}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
const chunks = (list, n = 50) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const fileName = (title) => title.replace(/^(File|Image):/, 'File:').replace(/_/g, ' ');
const text = (html) => parse(html ?? '').textContent.replace(/\s+/g, ' ').trim();

/** Listed title -> page info, following normalisation and redirects. */
async function pageInfo(client, titles) {
  const out = new Map();
  for (const batch of chunks(titles)) {
    const { query } = await client.getJson(api({
      action: 'query', titles: batch.join('|'), redirects: '1',
      prop: 'pageimages|description|info', piprop: 'name', pilimit: '50',
    }));
    const hop = (list, t) => list?.find((x) => x.from === t)?.to ?? t;
    for (const title of batch) {
      const final = hop(query.redirects, hop(query.normalized, title));
      out.set(title, query.pages.find((p) => p.title === final));
    }
  }
  return out;
}

/** File title -> Image with its own credit and licence. */
async function images(client, files, width) {
  const out = new Map();
  for (const batch of chunks([...new Set(files.map(fileName))])) {
    const { query } = await client.getJson(api({
      action: 'query', titles: batch.join('|'), prop: 'imageinfo',
      iiprop: 'url|size|extmetadata', iiurlwidth: String(width),
      iiextmetadatafilter: 'Artist|LicenseShortName',
    }));
    for (const page of query.pages) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const asked = query.normalized?.find((n) => n.to === page.title)?.from ?? page.title;
      const src = info.thumburl ?? info.url;
      out.set(asked, {
        src: src.startsWith('//') ? `https:${src}` : src,
        width: info.thumbwidth ?? info.width,
        height: info.thumbheight ?? info.height,
        credit: text(info.extmetadata?.Artist?.value) || 'See file page',
        license: info.extmetadata?.LicenseShortName?.value ?? 'See file page',
        page: info.descriptionurl,
      });
    }
  }
  return out;
}

/** Parser output for one revision, kept on disk so a retry after a failure asks for less. */
async function articleHtml(client, info, slug, cacheDir) {
  const cached = join(cacheDir, `${slug}-${info.lastrevid}.json`);
  try {
    return JSON.parse(await readFile(cached, 'utf8'));
  } catch {
    const { parse: page } = await client.getJson(api({
      action: 'parse', page: info.title, prop: 'text|revid', disableeditsection: '1', disabletoc: '1',
    }));
    const data = { revid: page.revid, text: page.text };
    await writeFile(cached, JSON.stringify(data));
    return data;
  }
}

export async function sync({ client, outDir, cacheDir }) {
  const raw = await client.getText(`${WIKI}/w/index.php?${new URLSearchParams({ title: USER_PAGE, action: 'raw' })}`);
  const { regions, gallery } = parseUserPage(raw);
  const listed = regions.flatMap((r) => r.groups.flatMap((g) => g.articles));
  if (!listed.length) throw new Error('User page lists no articles; keeping the current content.');

  const info = await pageInfo(client, [...new Set(listed.map((a) => a.title))]);
  const found = listed.filter((a) => info.get(a.title) && !info.get(a.title).missing);
  const skipped = [...new Set(listed.filter((a) => !found.includes(a)).map((a) => a.title))];
  if (!found.length) throw new Error('Found no articles; keeping the current content.');

  const slugByTitle = new Map(found.flatMap((a) => [[a.title, a.slug], [info.get(a.title).title, a.slug]]));
  const thumbFile = (a) => info.get(a.title).pageimage && fileName(`File:${info.get(a.title).pageimage}`);
  const thumbs = await images(client, found.map(thumbFile).filter(Boolean), 500);
  const photos = await images(client, gallery.map((p) => p.file), 960);

  const tmp = `${outDir}.tmp`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(join(tmp, 'articles'), { recursive: true });
  await mkdir(cacheDir, { recursive: true });

  for (const a of new Map(found.map((a) => [a.slug, a])).values()) {
    const page = info.get(a.title);
    const { revid, text: html } = await articleHtml(client, page, a.slug, cacheDir);
    await writeFile(join(tmp, 'articles', `${a.slug}.json`), JSON.stringify({
      title: page.title,
      slug: a.slug,
      html: cleanArticle(html, slugByTitle),
      revid,
      url: `${WIKI}/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    }, null, 1));
  }

  const index = {
    syncedAt: new Date().toISOString(),
    regions: regions.map((r) => ({
      name: r.name,
      groups: r.groups.map((g) => ({
        name: g.name,
        articles: g.articles.filter((a) => found.some((f) => f.slug === a.slug)).map((a) => ({
          ...a,
          thumb: thumbs.get(thumbFile(a)) ?? null,
          description: info.get(a.title).description ?? '',
        })),
      })).filter((g) => g.articles.length),
    })).filter((r) => r.groups.length),
    gallery: gallery.map((p) => ({ ...p, image: photos.get(fileName(p.file)) ?? null })),
  };
  await writeFile(join(tmp, 'index.json'), JSON.stringify(index, null, 1));

  await rm(outDir, { recursive: true, force: true });
  await rename(tmp, outDir);
  return { saved: new Set(found.map((a) => a.slug)).size, skipped };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const result = await sync({
    client: createClient(),
    outDir: join(root, 'src/content/wiki'),
    cacheDir: join(root, '.cache/wiki'),
  });
  console.log(`Saved ${result.saved} articles.`);
  for (const title of result.skipped) console.warn(`Skipped (no such article): ${title}`);
}

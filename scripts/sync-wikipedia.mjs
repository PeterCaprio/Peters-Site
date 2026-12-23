// Builds src/content/wiki/index.json (links, thumbnails, gallery) from the user page. Run with `npm run sync`.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseUserPage } from './lib/userpage.mjs';
import { createClient } from './lib/wiki.mjs';

const USER_PAGE = 'User:Peter J. Caprio';
const WIKI = 'https://en.wikipedia.org';
const api = (params) => `${WIKI}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
const chunks = (list, n = 50) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
const fileName = (title) => title.replace(/^(File|Image):/, 'File:').replace(/_/g, ' ');
const path = (title) => encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':');

/** Listed title -> page info, following normalisation and redirects. */
async function pageInfo(client, titles) {
  const out = new Map();
  for (const batch of chunks(titles)) {
    const { query } = await client.getJson(api({
      action: 'query', titles: batch.join('|'), redirects: '1',
      prop: 'pageimages|description', piprop: 'name|thumbnail', pithumbsize: '500', pilimit: '50',
    }));
    // Follow chains (double redirects), stopping if one loops.
    const hop = (list, t, seen = new Set([t])) => {
      const next = list?.find((x) => x.from === t)?.to;
      return next && !seen.has(next) ? hop(list, next, seen.add(next)) : t;
    };
    for (const title of batch) {
      const final = hop(query.redirects, hop(query.normalized, title));
      out.set(title, query.pages.find((p) => p.title === final));
    }
  }
  return out;
}

/** The page that carries a file's credit and licence. */
const filePage = (name) => `${WIKI}/wiki/${path(fileName(name))}`;

/** Commons stores thumbnails under the first letters of the file name's MD5, so the address needs no request. */
function commonsThumb(name, width) {
  const file = fileName(name).slice('File:'.length).replace(/ /g, '_');
  const hash = createHash('md5').update(file).digest('hex');
  const encoded = encodeURIComponent(file);
  return `https://thumb.wikimedia.org/wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${encoded}/${width}px-${encoded}`;
}

/** What Wikipedia says about each article: details by slug, and the titles it reports as missing. */
async function details(client, articles) {
  const info = await pageInfo(client, [...new Set(articles.map((a) => a.title))]);
  const known = new Map();
  const missing = new Set();
  for (const a of articles) {
    const page = info.get(a.title);
    if (page?.missing) missing.add(a.title);
    if (!page || page.missing) continue;
    const { description = '', pageimage, thumbnail } = page;
    const thumb = thumbnail ? { src: thumbnail.source.split('?')[0], page: filePage(`File:${pageimage}`) } : null;
    known.set(a.slug, { description, thumb });
  }
  return { known, missing: [...missing] };
}

/** The last run's details and missing titles, used when Wikipedia does not answer. */
async function previousRun(file) {
  try {
    const { regions, skipped = [] } = JSON.parse(await readFile(file, 'utf8'));
    const cards = regions.flatMap((r) => r.groups.flatMap((g) => g.articles));
    return { known: new Map(cards.map((a) => [a.slug, { description: a.description, thumb: a.thumb }])), skipped };
  } catch {
    return { known: new Map(), skipped: [] };
  }
}

export async function sync({ client, outDir }) {
  const raw = await client.getText(`${WIKI}/w/index.php?${new URLSearchParams({ title: USER_PAGE, action: 'raw' })}`);
  const { regions, gallery } = parseUserPage(raw);
  const listed = regions.flatMap((r) => r.groups.flatMap((g) => g.articles));
  if (!listed.length) throw new Error('User page lists no articles; keeping the current content.');

  const target = join(outDir, 'index.json');
  // Links come from the user page alone. Thumbnails are extra: if Wikipedia refuses, keep the ones we had.
  const previous = await previousRun(target);
  let { known, skipped } = previous;
  let warning;
  try {
    const fresh = await details(client, listed);
    if (!fresh.known.size) throw new Error('Wikipedia returned no pages');
    known = new Map([...previous.known, ...fresh.known]);
    skipped = fresh.missing;
  } catch (error) {
    warning = `Thumbnails not refreshed: ${error.message.slice(0, 120)}`;
  }
  const keep = (a) => !skipped.includes(a.title);

  const index = {
    syncedAt: new Date().toISOString(),
    skipped,
    regions: regions.map((r) => ({
      name: r.name,
      groups: r.groups.map((g) => ({
        name: g.name,
        articles: g.articles.filter(keep).map((a) => ({
          ...a,
          url: `${WIKI}/wiki/${path(a.title)}`,
          description: known.get(a.slug)?.description ?? '',
          thumb: known.get(a.slug)?.thumb ?? null,
        })),
      })).filter((g) => g.articles.length),
    })).filter((r) => r.groups.length),
    gallery: gallery.map((p) => ({ ...p, src: commonsThumb(p.file, 960), page: filePage(p.file) })),
  };

  await mkdir(outDir, { recursive: true });
  await writeFile(`${target}.tmp`, JSON.stringify(index, null, 1));
  await rename(`${target}.tmp`, target);
  const saved = index.regions.flatMap((r) => r.groups.flatMap((g) => g.articles));
  return { articles: saved.length, thumbnails: saved.filter((a) => a.thumb).length, skipped, warning };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const result = await sync({ client: createClient(), outDir: join(root, 'src/content/wiki') });
  console.log(`Saved ${result.articles} article links, ${result.thumbnails} with thumbnails.`);
  for (const title of result.skipped) console.warn(`Skipped (no such article): ${title}`);
  if (result.warning) console.warn(result.warning);
}

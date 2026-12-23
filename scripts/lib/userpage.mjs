// Turns the wikitext of the user page into regions, groups, article links and gallery photos.

export function slugify(title) {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const clean = (s) => s.replace(/'{2,}/g, '').replace(/[ᛜ◎]/g, '').replace(/:\s*$/, '').trim();

/** Replace [[target|label]] with label. */
const plain = (s) => clean(s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1'));

function parseGallery(wikitext) {
  const photos = [];
  for (const [, attrs, body] of wikitext.matchAll(/<gallery([^>]*)>([\s\S]*?)<\/gallery>/g)) {
    const region = /caption="[^"]* on ([^"]*)"/.exec(attrs)?.[1] ?? '';
    for (const line of body.split('\n')) {
      const [file, ...rest] = line.trim().split('|');
      if (!/^(File|Image):/.test(file)) continue;
      photos.push({ file, caption: plain(rest.join('|')), region });
    }
  }
  return photos;
}

export function parseUserPage(wikitext) {
  const regions = [];
  const seen = new Set();
  let region = null;
  let group = null;
  let section = null; // the nearest level-3 heading

  for (const raw of wikitext.replace(/<gallery[\s\S]*?<\/gallery>/g, '').split('\n')) {
    const line = raw.trim();
    const heading = /^(={2,6})\s*(.*?)\s*\1$/.exec(line);
    const bold = /^'''([^']+)'''$/.exec(line);
    if (heading && heading[1].length === 2) {
      region = { name: clean(heading[2]), groups: [] };
      group = null;
      section = null;
      regions.push(region);
    } else if (region && (heading || bold)) {
      const name = clean(heading ? heading[2] : bold[1]);
      if (heading?.[1].length === 3) section = name;
      const nested = section && heading?.[1].length !== 3;
      group = { name, ...(nested && { parent: section }), articles: [] };
      region.groups.push(group);
    } else if (region && line.startsWith('*')) {
      const link = /\[\[([^|\]]+)(?:\|([^\]]*))?\]\]/.exec(line);
      if (!link) continue;
      const title = link[1].trim();
      const key = `${region.name}|${title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!group) {
        group = { name: region.name, articles: [] };
        region.groups.push(group);
      }
      group.articles.push({ title, label: clean(link[2] || title), slug: slugify(title) });
    }
  }

  for (const r of regions) r.groups = r.groups.filter((g) => g.articles.length);
  return { regions: regions.filter((r) => r.groups.length), gallery: parseGallery(wikitext) };
}

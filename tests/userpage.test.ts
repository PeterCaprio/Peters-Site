import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { parseUserPage, slugify } from '../scripts/lib/userpage.mjs';

const page = parseUserPage(readFileSync(new URL('./fixtures/userpage.wiki', import.meta.url), 'utf8'));
const articles = (r: number) => page.regions[r].groups.flatMap((g) => g.articles);

describe('parseUserPage', () => {
  test('finds the three regions without ornaments', () => {
    expect(page.regions.map((r) => r.name)).toEqual([
      'San Francisco Bay Area Geography', 'Sierra Nevada Geography', 'Colorado Geography',
    ]);
    const names = page.regions.flatMap((r) => [r.name, ...r.groups.map((g) => g.name)]);
    for (const n of names) expect(n).not.toMatch(/ᛜ|◎|'''|:$/);
  });
  test('lists every article once per region', () => {
    expect([0, 1, 2].map((r) => articles(r).length)).toEqual([15, 8, 2]);
  });
  test('keeps link title and label apart', () => {
    expect(articles(0)).toContainEqual({
      title: 'Grizzly Creek, Contra Costa County', label: 'Grizzly Creek',
      slug: 'grizzly-creek-contra-costa-county',
    });
  });
  test('names groups from headings and bold lines', () => {
    expect(page.regions[1].groups.map((g) => g.name)).toEqual(expect.arrayContaining(
      ['Kaweah River Watershed', 'Sequoia National Park', 'Kings Canyon National Park', 'Sequoia Groves']));
  });
  test('keeps the parent section of nested groups', () => {
    const parents = Object.fromEntries(page.regions[1].groups.map((g) => [g.name, g.parent]));
    expect(parents['Kaweah River Watershed']).toBe('Streams and Lakes');
    expect(parents['Sequoia National Park']).toBe('Mountains');
    expect(parents['Kings Canyon National Park']).toBe('Mountains');
    expect(parents['Sequoia Groves']).toBeUndefined();
  });
  test('reads the gallery, keeping captions that contain piped links whole', () => {
    expect(page.gallery).toHaveLength(30);
    const foxtail = page.gallery.find((p) => p.file === 'File:Foxtail Pines on Avalanche Pass.jpg')!;
    expect(foxtail.caption).toMatch(/on Avalanche Pass in Kings Canyon$/);
    expect(foxtail.region).toBe('Sierra Nevada Geography');
  });
});

test('slugify makes URL-safe slugs', () => {
  expect(slugify('Goose Creek (South Platte River)')).toBe('goose-creek-south-platte-river');
  expect(slugify('Cañon Creek')).toBe('canon-creek');
});

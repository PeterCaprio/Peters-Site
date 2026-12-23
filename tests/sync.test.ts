import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { createClient } from '../scripts/lib/wiki.mjs';
import { sync } from '../scripts/sync-wikipedia.mjs';

const reply = (status: number, body = '', headers: Record<string, string> = {}) =>
  new Response(body, { status, headers });

describe('createClient', () => {
  test('waits as long as Retry-After says, then succeeds', async () => {
    const queue = [reply(429, '', { 'retry-after': '7' }), reply(200, 'ok')];
    const slept: number[] = [];
    const client = createClient({ fetch: async () => queue.shift()!, sleep: async (ms) => void slept.push(ms) });
    expect(await client.getText('https://x.test')).toBe('ok');
    expect(slept).toContain(7000);
  });
  test('gives up after five 429s', async () => {
    let calls = 0;
    const client = createClient({ fetch: async () => (calls++, reply(429)), sleep: async () => {} });
    await expect(client.getText('https://x.test')).rejects.toThrow('429');
    expect(calls).toBe(5);
  });
});

const userPage = `== Area ==
=== Peaks ===
* [[Old Name]]
* [[Gone Peak]]
<gallery caption="Photos on Area">
File:A view.jpg|A view
</gallery>`;

function fakeClient({ apiDown = false, page = userPage } = {}) {
  return {
    getText: async () => page,
    getJson: async (url: string) => {
      if (apiDown) throw new Error('HTTP 429');
      expect(new URL(url).searchParams.get('prop')).toBe('pageimages|description');
      return { query: {
        redirects: [{ from: 'Old Name', to: 'New Name' }],
        pages: [{ title: 'New Name', pageimage: 'A.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a-500.jpg?utm_source=x' }, description: 'A peak' }, { title: 'Gone Peak', missing: true }] } };
    },
  };
}
const dir = () => mkdtempSync(join(tmpdir(), 'sync-'));
const read = (d: string) => JSON.parse(readFileSync(join(d, 'index.json'), 'utf8'));
const cards = (d: string) => read(d).regions[0].groups[0].articles;

describe('sync', () => {
  test('saves links with thumbnails and drops a missing page', async () => {
    const d = dir();
    expect(await sync({ client: fakeClient(), outDir: d })).toMatchObject({ articles: 1, skipped: ['Gone Peak'] });
    expect(cards(d)).toHaveLength(1);
    expect(cards(d)[0]).toMatchObject({
      url: 'https://en.wikipedia.org/wiki/Old_Name', description: 'A peak',
      thumb: { src: 'https://upload.wikimedia.org/a-500.jpg', page: 'https://en.wikipedia.org/wiki/File:A.jpg' } });
    expect(read(d).gallery[0]).toMatchObject({
      src: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/A_view.jpg/960px-A_view.jpg',
      page: 'https://en.wikipedia.org/wiki/File:A_view.jpg' });
  });
  test('still saves every link when the API refuses, keeping earlier thumbnails', async () => {
    const d = dir();
    await sync({ client: fakeClient(), outDir: d });
    const result = await sync({ client: fakeClient({ apiDown: true }), outDir: d });
    expect(result.warning).toContain('429');
    // Gone Peak was found missing last time, so it stays out.
    expect(cards(d).map((a: any) => a.label)).toEqual(['Old Name']);
    expect(cards(d)[0].thumb.src).toBe('https://upload.wikimedia.org/a-500.jpg');
  });
  test('follows a chain of redirects and keeps a title the reply does not mention', async () => {
    const d = dir();
    const client = {
      getText: async () => userPage,
      getJson: async () => ({ query: {
        redirects: [{ from: 'Old Name', to: 'Middle' }, { from: 'Middle', to: 'New Name' }],
        pages: [{ title: 'New Name', description: 'A peak' }] } }),
    };
    expect(await sync({ client, outDir: d })).toMatchObject({ articles: 2, skipped: [] });
    expect(cards(d)[0].description).toBe('A peak');
  });
  test('refuses to replace content with an empty user page', async () => {
    const d = dir();
    writeFileSync(join(d, 'index.json'), 'previous');
    await expect(sync({ client: fakeClient({ page: '' }), outDir: d })).rejects.toThrow('no articles');
    expect(readFileSync(join(d, 'index.json'), 'utf8')).toBe('previous');
  });
});

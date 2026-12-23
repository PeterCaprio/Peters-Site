import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { cleanArticle } from '../scripts/lib/clean.mjs';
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
  test('spaces requests at least two seconds apart and names itself', async () => {
    const slept: number[] = [];
    let agent = '';
    const client = createClient({
      fetch: async (_u, init) => ((agent = new Headers(init?.headers).get('user-agent')!), reply(200)),
      sleep: async (ms) => void slept.push(ms),
    });
    await client.getText('https://x.test/1');
    await client.getText('https://x.test/2');
    expect(slept.some((ms) => ms > 1900)).toBe(true);
    expect(agent).toBe('PersonalPortfolioBuilder/0.1 (personal static site; low volume)');
  });
});

const userPage = `== Area ==
=== Peaks ===
* [[Old Name]]
* [[Gone Peak]]
<gallery caption="Photos on Area">
File:A.jpg|A view
</gallery>`;

function fakeClient({ failParse = false, page = userPage } = {}) {
  return {
    getText: async () => page,
    getJson: async (url: string) => {
      const q = new URL(url).searchParams;
      if (q.get('action') === 'parse') {
        if (failParse) throw new Error('HTTP 429');
        return { parse: { revid: 5, text: '<p>Hello</p>' } };
      }
      if (q.get('prop')!.startsWith('imageinfo'))
        return { query: { pages: q.get('titles')!.split('|').map((title) => ({ title, imageinfo: [{
          thumburl: '//upload.wikimedia.org/a.jpg', thumbwidth: 500, thumbheight: 300,
          descriptionurl: 'https://commons.wikimedia.org/wiki/' + title,
          extmetadata: { Artist: { value: '<a href="#">Someone</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } } }] })) } };
      return { query: {
        redirects: [{ from: 'Old Name', to: 'New Name' }],
        pages: [
          { title: 'New Name', lastrevid: 5, pageimage: 'A.jpg', description: 'A peak' },
          { title: 'Gone Peak', missing: true },
        ] } };
    },
  };
}
const dirs = () => {
  const root = mkdtempSync(join(tmpdir(), 'sync-'));
  return { outDir: join(root, 'wiki'), cacheDir: join(root, 'cache') };
};

describe('sync', () => {
  test('saves a redirect under the listed slug and skips a missing page', async () => {
    const d = dirs();
    expect(await sync({ client: fakeClient(), ...d })).toEqual({ saved: 1, skipped: ['Gone Peak'] });
    expect(readdirSync(join(d.outDir, 'articles'))).toEqual(['old-name.json']);
    const index = JSON.parse(readFileSync(join(d.outDir, 'index.json'), 'utf8'));
    expect(index.regions[0].groups[0].articles.map((a: any) => a.slug)).toEqual(['old-name']);
    expect(index.regions[0].groups[0].articles[0].thumb).toMatchObject({
      src: 'https://upload.wikimedia.org/a.jpg', credit: 'Someone', license: 'CC BY-SA 4.0' });
    expect(index.gallery[0].image.src).toBe('https://upload.wikimedia.org/a.jpg');
  });
  test('a failed run leaves the committed content untouched', async () => {
    const d = dirs();
    mkdirSync(d.outDir);
    writeFileSync(join(d.outDir, 'index.json'), 'previous');
    await expect(sync({ client: fakeClient({ failParse: true }), ...d })).rejects.toThrow('429');
    expect(readdirSync(d.outDir)).toEqual(['index.json']);
    expect(readFileSync(join(d.outDir, 'index.json'), 'utf8')).toBe('previous');
  });
  test('refuses to replace content with an empty user page', async () => {
    await expect(sync({ client: fakeClient({ page: '' }), ...dirs() })).rejects.toThrow('no articles');
  });
});

test('cleanArticle strips chrome and rewrites links', () => {
  const out = cleanArticle(
    `<style>x{}</style><script>bad()</script><span class="mw-editsection">[edit]</span>
     <div class="navbox">nav</div><table class="infobox"><tbody><tr><td onclick="x()">info</td></tr></tbody></table>
     <figure><img src="//upload.wikimedia.org/a.jpg" srcset="//upload.wikimedia.org/b.jpg 2x"></figure>
     <p><a href="/wiki/Las_Trampas_Peak#Flora">here</a> <a href="/wiki/Other">there</a>
     <a href="/w/index.php?title=Nope&amp;redlink=1">red</a><a href="#cite_note-1">1</a></p>
     <ol class="references"><li id="cite_note-1">ref</li></ol>`,
    new Map([['Las Trampas Peak', 'las-trampas-peak']]),
  );
  for (const gone of ['<style', 'bad()', '[edit]', 'navbox', 'onclick', 'redlink']) expect(out).not.toContain(gone);
  expect(out).toContain('class="infobox"');
  expect(out).toContain('<figure>');
  expect(out).toContain('id="cite_note-1"');
  expect(out).toContain('href="#cite_note-1"');
  expect(out).toContain('src="https://upload.wikimedia.org/a.jpg"');
  expect(out).toContain('srcset="https://upload.wikimedia.org/b.jpg 2x"');
  expect(out).toContain('href="/writing/las-trampas-peak/#Flora"');
  expect(out).toContain('href="https://en.wikipedia.org/wiki/Other"');
  expect(out).toContain('red');
});

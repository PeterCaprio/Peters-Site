import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'node-html-parser';
import { beforeAll, describe, expect, test } from 'vitest';
import { withBase } from '../src/lib/wiki';

test('withBase prefixes only root-relative hrefs', () => {
  const html = '<a href="/writing/x/">a</a><a href="#n">b</a><a href="https://e.org/">c</a><img src="//u.org/a.jpg">';
  expect(withBase(html, '/Peters-Site/')).toBe(
    '<a href="/Peters-Site/writing/x/">a</a><a href="#n">b</a><a href="https://e.org/">c</a><img src="//u.org/a.jpg">');
});

describe('built writing pages', () => {
  const out = mkdtempSync(join(tmpdir(), 'dist-'));
  const page = (p: string) => parse(readFileSync(join(out, p), 'utf8'));
  beforeAll(() => {
    // Vitest exports these for itself; inherited, they would override the site's own build settings.
    const { BASE_URL, MODE, DEV, PROD, SSR, NODE_ENV, ...clean } = process.env;
    execFileSync('npx', ['astro', 'build', '--outDir', out], {
      env: { ...clean, WIKI_DIR: 'tests/fixtures/wiki', SITE_BASE: '/Peters-Site' }, stdio: 'pipe',
    });
  }, 120_000);

  test('index has a heading per region and group', () => {
    const index = page('writing/index.html');
    expect(index.querySelectorAll('h2').map((h) => h.textContent.trim())).toContain('Test Region');
    expect(index.querySelectorAll('h3').map((h) => h.textContent.trim())).toEqual(expect.arrayContaining(['Peaks', 'Streams']));
  });
  test('an article without an image gets a contour placeholder', () => {
    expect(page('writing/index.html').querySelectorAll('.contour-placeholder')).toHaveLength(1);
  });
  test('articles credit Wikipedia and link history', () => {
    const article = page('writing/some-peak/index.html');
    expect(article.textContent).toContain('CC BY-SA 4.0');
    expect(article.querySelector('a[href*="action=history"]')).not.toBeNull();
    expect(article.querySelector('a[href="/Peters-Site/writing/bare-creek/"]')).not.toBeNull();
  });
});

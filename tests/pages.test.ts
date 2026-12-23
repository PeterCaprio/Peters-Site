import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'node-html-parser';
import { beforeAll, describe, expect, test } from 'vitest';

describe('built writing page', () => {
  const out = mkdtempSync(join(tmpdir(), 'dist-'));
  const index = () => parse(readFileSync(join(out, 'writing/index.html'), 'utf8'));
  beforeAll(() => {
    // Vitest exports these for itself; inherited, they would override the site's own build settings.
    const { BASE_URL, MODE, DEV, PROD, SSR, NODE_ENV, ...clean } = process.env;
    execFileSync('npx', ['astro', 'build', '--outDir', out], {
      env: { ...clean, WIKI_DIR: 'tests/fixtures/wiki', SITE_BASE: '/Peters-Site' }, stdio: 'pipe',
    });
  }, 120_000);

  test('has a heading per region and group', () => {
    expect(index().querySelectorAll('h2').map((h) => h.textContent.trim())).toContain('Test Region');
    expect(index().querySelectorAll('h3').map((h) => h.textContent.trim())).toEqual(expect.arrayContaining(['Peaks', 'Streams']));
  });
  test('cards open the article on Wikipedia', () => {
    expect(index().querySelector('a[href="https://en.wikipedia.org/wiki/Some_Peak"] img')).not.toBeNull();
    expect(index().querySelector('a[href="https://en.wikipedia.org/wiki/Bare_Creek"] .contour-placeholder')).not.toBeNull();
  });
  test('gallery photos link to their file page for credit', () => {
    expect(index().querySelector('figure a[href="https://en.wikipedia.org/wiki/File:A.jpg"]')).not.toBeNull();
  });
});

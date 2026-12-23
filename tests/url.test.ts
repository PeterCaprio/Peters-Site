import { expect, test } from 'vitest';
import { href } from '../src/lib/url';

test('href prefixes the site base exactly once', () => {
  expect(href('/writing/', '/')).toBe('/writing/');
  expect(href('/writing/', '/Peters-Site')).toBe('/Peters-Site/writing/');
  expect(href('writing/', '/Peters-Site/')).toBe('/Peters-Site/writing/');
});

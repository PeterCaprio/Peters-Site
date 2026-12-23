// Reads the content written by `npm run sync`.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

export interface Image { src: string; width: number; height: number; credit: string; license: string; page: string }
export interface Entry { title: string; label: string; slug: string; description: string; thumb: Image | null }
export interface Region { name: string; groups: { name: string; articles: Entry[] }[] }
export interface Photo { file: string; caption: string; region: string; image: Image | null }
export interface Article { title: string; slug: string; html: string; revid: number; url: string }

const dir = () => resolve(process.env.WIKI_DIR ?? 'src/content/wiki');
const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8'));

function index(): { regions: Region[]; gallery: Photo[] } {
  const path = join(dir(), 'index.json');
  return existsSync(path) ? read(path) : { regions: [], gallery: [] };
}

export const getRegions = () => index().regions;
export const getGallery = (region: string) => index().gallery.filter((p) => p.region === region && p.image);

export function getSlugs(): string[] {
  const path = join(dir(), 'articles');
  return existsSync(path) ? readdirSync(path).map((f) => f.replace(/\.json$/, '')) : [];
}
export const getArticle = (slug: string) => read<Article>(join(dir(), 'articles', `${slug}.json`));

/** Article HTML is stored with root-relative links; prefix them for sites served from a sub-folder. */
export const withBase = (html: string, base: string) =>
  html.replace(/href="\/(?!\/)/g, `href="${base.replace(/\/+$/, '')}/`);

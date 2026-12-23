// Reads the content written by `npm run sync`.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Image { src: string; page: string }
export interface Entry { title: string; label: string; slug: string; url: string; description: string; thumb: Image | null }
export interface Region { name: string; groups: { name: string; parent?: string; articles: Entry[] }[] }
export interface Photo { file: string; caption: string; region: string; src: string; page: string }

function index(): { regions: Region[]; gallery: Photo[] } {
  const path = resolve(process.env.WIKI_DIR ?? 'src/content/wiki', 'index.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { regions: [], gallery: [] };
}

export const getRegions = () => index().regions;
export const getGallery = (region: string) => index().gallery.filter((p) => p.region === region);

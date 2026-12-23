// Reduces Wikipedia's parser HTML to article content that is safe to publish on our own pages.
import sanitizeHtml from 'sanitize-html';

const WIKI = 'https://en.wikipedia.org';
const DROP_CLASSES = ['mw-editsection', 'navbox', 'ambox', 'metadata', 'mw-empty-elt', 'noprint', 'locmap', 'sistersitebox'];

const absolute = (url) => (url.startsWith('//') ? `https:${url}` : url.startsWith('/') ? WIKI + url : url);

export function cleanArticle(html, slugByTitle) {
  const link = (tag, attribs) => {
    const { href, ...rest } = attribs;
    if (!href || href.includes('redlink=1')) return { tagName: 'span', attribs: {} };
    if (href.startsWith('#')) return { tagName: tag, attribs };
    const local = /^\/wiki\/([^#?]+)(#.*)?$/.exec(href);
    const slug = local && slugByTitle.get(decodeURIComponent(local[1]).replace(/_/g, ' '));
    return { tagName: tag, attribs: { ...rest, href: slug ? `/writing/${slug}/${local[2] ?? ''}` : absolute(href) } };
  };
  const image = (tagName, attribs) => {
    const out = { ...attribs, loading: 'lazy' };
    if (out.src) out.src = absolute(out.src);
    if (out.srcset) out.srcset = out.srcset.split(',').map((s) => absolute(s.trim())).join(', ');
    return { tagName, attribs: out };
  };

  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'img', 'figure', 'figcaption', 'sup', 'sub', 'span'],
    allowedAttributes: {
      '*': ['id', 'class', 'title', 'lang', 'dir'],
      a: ['href'],
      img: ['src', 'srcset', 'alt', 'width', 'height', 'loading'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan', 'scope'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { a: link, img: image },
    exclusiveFilter: (frame) => (frame.attribs.class ?? '').split(/\s+/).some((c) => DROP_CLASSES.includes(c)),
  }).trim();
}

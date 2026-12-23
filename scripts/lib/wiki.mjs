// A polite Wikimedia client: one request at a time, spaced out, backing off when told to.
export const USER_AGENT = 'PersonalPortfolioBuilder/0.1 (personal static site; low volume)';
const MIN_GAP = 2000;
const ATTEMPTS = 5;

export function createClient({
  fetch = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
} = {}) {
  let last = 0;
  let queue = Promise.resolve();

  async function request(url) {
    for (let attempt = 1; ; attempt++) {
      const wait = last + MIN_GAP - Date.now();
      if (wait > 0) await sleep(wait);
      const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
      last = Date.now();
      if (res.ok) return res.text();
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === ATTEMPTS) throw new Error(`HTTP ${res.status} for ${url}`);
      const after = Number(res.headers.get('retry-after'));
      await sleep((after > 0 ? after : 30 * attempt) * 1000);
    }
  }

  const getText = (url) => {
    const result = queue.then(() => request(url));
    queue = result.catch(() => {});
    return result;
  };
  return { getText, getJson: async (url) => JSON.parse(await getText(url)) };
}

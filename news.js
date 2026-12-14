// Fixed public feeds only. Requests contain no employee, project or office information.
const feeds = [
  ['BBC Technology', 'https://feeds.bbci.co.uk/news/technology/rss.xml'],
  ['BBC Culture', 'https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml'],
  ['BBC Business', 'https://feeds.bbci.co.uk/news/business/rss.xml'],
  ['BBC News', 'https://feeds.bbci.co.uk/news/world/rss.xml'],
  ['NASA', 'https://www.nasa.gov/feed/'],
];
export const fresh = (story, now = Date.now()) =>
  story.published <= now && now - story.published < 72 * 3600000;
export function parseFeed(xml, source, now = Date.now()) {
  const items = [];
  for (const [, body] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const field = (tag) =>
      body
        .match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>', 'i'))?.[1]
        ?.trim()
        .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1');
    const title = field('title')
      ?.replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#(?:39|8217);|&apos;/g, '’')
      .replace(/\s+/g, ' ');
    const published = Date.parse(field('pubDate'));
    const url = field('link');
    if (!title || title.length > 170 || /[<>]/.test(title) || !fresh({ published }, now)) continue;
    if (!/^https:\/\/(?:www\.)?(?:bbc\.com|bbc\.co\.uk|nasa\.gov)\//.test(url)) continue;
    items.push({ title, url, source, published });
  }
  return items.sort((a, b) => b.published - a.published).slice(0, 8);
}
export async function headlines() {
  const lists = await Promise.allSettled(
    feeds.map(async ([source, url]) => {
      const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw Error('Feed unavailable');
      let xml = '';
      const decoder = new TextDecoder();
      for await (const chunk of res.body) {
        xml += decoder.decode(chunk, { stream: true });
        if (xml.length > 2000000) throw Error('Feed too large');
      }
      return parseFeed(xml, source);
    }),
  );
  return lists.flatMap((x) => x.value || []);
}

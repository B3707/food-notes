// Reads a public Instagram, YouTube or webpage link and turns it into a draft food note.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const FOOD_WORDS = [
  // dishes and meals
  'pizza', 'margherita', 'pepperoni', 'calzone', 'pasta', 'spaghetti', 'lasagna', 'risotto', 'gnocchi', 'ravioli', 'mac and cheese', 'macaroni',
  'ramen', 'udon', 'soba', 'sushi', 'sashimi', 'nigiri', 'tempura', 'dumpling', 'dumplings', 'gyoza', 'dim sum', 'bao', 'bao bun', 'pho', 'pad thai', 'fried rice', 'noodles', 'curry',
  'biryani', 'naan', 'dosa', 'idli', 'samosa', 'tandoori', 'tikka', 'masala', 'butter chicken', 'dal', 'kebab', 'shawarma', 'falafel', 'hummus', 'pita',
  'burger', 'cheeseburger', 'smash burger', 'fries', 'hot dog', 'sandwich', 'wrap', 'burrito', 'taco', 'tacos', 'quesadilla', 'nachos', 'fajita', 'fajitas', 'enchilada', 'enchiladas', 'tamale', 'tamales', 'empanada', 'empanadas', 'arepa', 'arepas', 'al pastor', 'birria',
  'steak', 'ribs', 'brisket', 'chicken', 'wings', 'fried chicken', 'salmon', 'fish', 'seafood', 'shrimp', 'prawn', 'prawns', 'oyster', 'oysters', 'crab', 'lobster', 'calamari', 'soup', 'salad', 'bowl', 'poke', 'ceviche', 'paella', 'tapas', 'gyro', 'gyros', 'souvlaki', 'moussaka', 'tagine', 'couscous', 'poutine', 'stew', 'chili', 'risotto',
  // breakfast and sweets
  'croissant', 'bagel', 'pancake', 'pancakes', 'waffle', 'waffles', 'crepe', 'crepes', 'french toast', 'omelette', 'eggs', 'avocado toast', 'toast', 'brunch', 'breakfast', 'dessert', 'cake', 'cheesecake', 'brownie', 'cookie', 'cookies', 'donut', 'donuts', 'doughnut', 'ice cream', 'gelato', 'sorbet', 'tiramisu', 'baklava', 'churro', 'churros', 'chocolate', 'caramel',
  // drinks
  'coffee', 'latte', 'cappuccino', 'espresso', 'matcha', 'boba', 'bubble tea', 'tea', 'juice', 'lemonade', 'smoothie', 'milkshake', 'mocktail', 'cocktail', 'beer', 'wine'
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FOOD_RE = new RegExp(
  '\\b(?:' + [...FOOD_WORDS].sort((a, b) => b.length - a.length).map(escapeRe).join('|') + ')\\b',
  'i'
);

const FOOD_RE_G = new RegExp(
  '\\b(?:' + [...FOOD_WORDS].sort((a, b) => b.length - a.length).map(escapeRe).join('|') + ')\\b',
  'gi'
);

const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;

function safeFromCodePoint(n) {
  try {
    return String.fromCodePoint(n);
  } catch {
    return ' ';
  }
}

function decodeHtml(input) {
  return String(input).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
    const e = entity.toLowerCase();
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    if (e === 'nbsp') return ' ';
    if (e.startsWith('#x')) return safeFromCodePoint(parseInt(e.slice(2), 16));
    if (e.startsWith('#')) return safeFromCodePoint(parseInt(e.slice(1), 10));
    return match;
  });
}

async function getText(url, headers = {}) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'en-US,en;q=0.9',
      Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      ...headers
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

async function getJson(url) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
    headers: { 'User-Agent': UA, Accept: 'application/json' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function metaContent(html, key) {
  const k = escapeRe(key);
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decodeHtml(m[1]).trim() : '';
}

function tagText(html, tag) {
  const m = html.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? decodeHtml(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
}

function parseJsonString(raw) {
  try {
    return JSON.parse(`"${raw}"`);
  } catch {
    return '';
  }
}

function cleanText(s) {
  return String(s || '')
    .replace(/\r\n?/g, '\n')
    .replace(EMOJI_RE, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function prettifyHandle(handle) {
  const clean = String(handle || '').replace(/^@+/, '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length < 2) return '';
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

// ---------- Structured page data and maps links ----------

const PLACE_TYPES = /restaurant|foodestablishment|cafe|bakery|bar|fastfood|localbusiness|store|icecreamshop|coffeeshop/i;

function jsonLdPlaceName(html) {
  const names = [];
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 6) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const type = Array.isArray(node['@type']) ? node['@type'].join(' ') : String(node['@type'] || '');
    if (typeof node.name === 'string' && PLACE_TYPES.test(type)) names.push(node.name.trim());
    for (const key of ['@graph', 'mainEntity', 'itemListElement', 'item']) {
      if (node[key]) walk(node[key], depth + 1);
    }
  };
  for (const m of String(html).matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()));
    } catch {
      // Ignore broken blocks.
    }
  }
  return names.find((n) => n && n.length <= 60 && /[A-Za-z]/.test(n)) || '';
}

function mapsPlace(text) {
  const src = String(text || '');
  const m = src.match(/google\.[a-z.]+\/maps\/place\/([^/?#@]+)/i);
  if (m) {
    let raw = m[1];
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // Keep the raw text.
    }
    return cleanName(raw.replace(/\+/g, ' ').split(/[,(]/)[0]);
  }
  const apple = src.match(/maps\.apple\.com\/[^\s]*[?&]q=([^&\s]+)/i);
  if (apple) {
    let raw = apple[1];
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // Keep the raw text.
    }
    return cleanName(raw.replace(/\+/g, ' ').split(/[,(]/)[0]);
  }
  return '';
}

async function resolveMapsLink(text) {
  const m = String(text || '').match(/https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps)\/[\w-]+/i);
  if (!m) return '';
  try {
    const res = await fetch(m[0], {
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': UA }
    });
    return mapsPlace(res.url || '');
  } catch {
    return '';
  }
}

// ---------- YouTube ----------

// Reads the spoken words (captions) of a YouTube video from free transcript services.
async function fetchTranscript(id) {
  const clean = (raw) => String(raw || '').replace(/\s+/g, ' ').trim();

  // 1. transcribeyoutube.com
  try {
    const res = await fetch('https://transcribeyoutube.com/api/transcript', {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({ url: `https://www.youtube.com/watch?v=${id}`, lang: 'en' })
    });
    if (res.ok) {
      const j = await res.json();
      if (j && j.ok && Array.isArray(j.transcript)) {
        const text = clean(j.transcript.map((s) => (s && s.text) || '').join(' '));
        if (text.length > 40) return text;
      }
    }
  } catch {
    // Try the next service.
  }

  // 2. yt-transcript.net
  try {
    const res = await fetch(`https://yt-transcript.net/${encodeURIComponent(id)}?fmt=text`, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': UA }
    });
    if (res.ok) {
      const text = clean(await res.text());
      if (text.length > 40 && !text.startsWith('<')) return text;
    }
  } catch {
    // Try the next service.
  }

  // 3. freetranscriptapi.com
  try {
    const res = await fetch(`https://api.freetranscriptapi.com/v1/transcript?video_url=${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(15000),
      headers: { 'User-Agent': UA, Accept: 'application/json' }
    });
    if (res.ok) {
      const j = await res.json();
      if (j && Array.isArray(j.transcript)) {
        const text = clean(j.transcript.map((s) => (s && s.text) || '').join(' '));
        if (text.length > 40) return text;
      }
    }
  } catch {
    // No transcript available.
  }

  return '';
}

async function extractYouTube(id, url) {
  const out = {
    platform: 'youtube',
    title: '',
    author: '',
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    caption: '',
    transcript: '',
    placeName: '',
    warnings: []
  };

  try {
    const oe = await getJson(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
    if (oe && oe.title) out.title = String(oe.title);
    if (oe && oe.author_name) out.author = String(oe.author_name);
    if (oe && oe.thumbnail_url) out.thumbnail = String(oe.thumbnail_url);
  } catch {
    out.warnings.push('Could not read the YouTube title.');
  }

  try {
    const html = await getText(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en&persist_hl=1`);
    const desc = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
    if (desc) out.caption = parseJsonString(desc[1]);
    if (!out.title) out.title = metaContent(html, 'og:title') || tagText(html, 'title');
    if (!out.author) {
      const owner = html.match(/"ownerChannelName":"((?:[^"\\]|\\.)*)"/);
      if (owner) out.author = parseJsonString(owner[1]);
    }
  } catch {
    out.warnings.push('Could not read the YouTube description. You can type the note by hand.');
  }

  // A maps link in the description is a strong clue for the place name.
  out.placeName = mapsPlace(out.caption) || (await resolveMapsLink(out.caption));

  // The transcript (spoken words) can name the restaurant and the dishes too.
  try {
    out.transcript = await fetchTranscript(id);
  } catch {
    out.transcript = '';
  }

  return out;
}

// ---------- Instagram ----------

async function extractInstagram(kind, code, url) {
  const out = {
    platform: 'instagram',
    title: '',
    author: '',
    thumbnail: '',
    caption: '',
    placeName: '',
    warnings: []
  };
  const type = kind === 'reels' ? 'reel' : kind;

  // Public embed page often shows the caption without a login.
  try {
    const html = await getText(`https://www.instagram.com/${type}/${code}/embed/captioned/`, {
      Referer: 'https://www.instagram.com/',
      Accept: 'text/html'
    });

    const img =
      html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/) ||
      html.match(/src="([^"]+)"[^>]*class="EmbeddedMediaImage"/);
    if (img) out.thumbnail = decodeHtml(img[1]);

    const user = html.match(/"username":"([A-Za-z0-9._]+)"/);
    if (user) out.author = user[1];

    const captionJson = html.match(
      /"edge_media_to_caption":\{"edges":\[\{"node":\{"text":"((?:[^"\\]|\\.)*)"/
    );
    if (captionJson) out.caption = parseJsonString(captionJson[1]);

    if (!out.caption) {
      const capDiv = html.match(/<div[^>]*class="[^"]*\bCaption\b[^"]*"[^>]*>[\s\S]*?<\/div>/);
      if (capDiv) {
        let t = capDiv[0].replace(/<a[^>]*class="[^"]*CaptionUsername[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '');
        t = t.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ');
        out.caption = decodeHtml(t);
      }
    }

    const title = metaContent(html, 'og:title');
    if (title) out.title = title;
  } catch {
    // Continue to the fallback below.
  }

  // Fallback: the post page meta tags.
  if (!out.caption) {
    try {
      const html = await getText(url, { Accept: 'text/html' });
      const desc = metaContent(html, 'og:description');
      const m = desc.match(/^[\s\S]*?-\s*([A-Za-z0-9._]+)\s+on\s+[^:]+:\s*["“]([\s\S]*)["”]\s*$/);
      if (m) {
        if (!out.author) out.author = m[1];
        out.caption = m[2];
      }
      if (!out.thumbnail) out.thumbnail = metaContent(html, 'og:image');
      if (!out.title) out.title = metaContent(html, 'og:title');
    } catch {
      // Ignore and report below.
    }
  }

  if (!out.caption) {
    out.warnings.push(
      'Instagram did not show this post without a login. Add the place name, dishes and note by hand below.'
    );
  }

  return out;
}

// ---------- Any other webpage ----------

async function extractGeneric(url) {
  const out = {
    platform: 'web',
    title: '',
    author: '',
    thumbnail: '',
    caption: '',
    transcript: '',
    placeName: mapsPlace(url),
    warnings: []
  };
  try {
    const html = await getText(url);
    out.title = metaContent(html, 'og:title') || tagText(html, 'title');
    out.caption = metaContent(html, 'og:description') || metaContent(html, 'description');
    out.thumbnail = metaContent(html, 'og:image');
    const site = metaContent(html, 'og:site_name');
    if (site) out.author = site;
    if (!out.placeName) out.placeName = jsonLdPlaceName(html);
    if (!out.placeName) out.placeName = mapsPlace(html);
    if (!out.placeName) out.placeName = await resolveMapsLink(url);
  } catch {
    out.warnings.push('Could not open this link. Add the place name, dishes and note by hand below.');
  }
  return out;
}

// ---------- Heuristics: place name and dishes ----------

const NAME_STOPWORDS = new Set([
  'the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'our', 'your', 'his', 'her', 'their', 'its',
  'best', 'worst', 'top', 'new', 'old', 'home', 'night', 'noon', 'least', 'first', 'last', 'all', 'every',
  'each', 'some', 'one', 'two', 'three', 'another', 'once', 'times', 'it', 'work', 'school', 'place', 'places',
  'spot', 'spots', 'restaurant', 'restaurants', 'cafe', 'café', 'bar', 'bakery', 'food', 'truck', 'shop',
  'store', 'market', 'joint', 'eatery', 'kitchen', 'diner', 'bistro', 'house', 'road', 'street', 'city',
  'town', 'downtown', 'where', 'what', 'how', 'why', 'cheap', 'hidden', 'local', 'hole', 'wall', 'small',
  'big', 'great', 'good', 'amazing', 'favorite', 'favourite', 'famous', 'popular', 'real', 'true', 'only', 'just'
]);

const PLACE_HANDLE_RE = /(?:eats?|food|foods|foodie|kitchen|restaurant|resto|cafe|café|coffee|bakery|bake|bar|grill|bbq|pizza|taco|taqueria|sushi|ramen|noodle|diner|bistro|eatery|house|hub|shop|store|market|cream|juice|tea|deli|trattoria|osteria|patisserie|pastry|brunch|street|truck|cantina|pub|brew|wine|chef|grub|bites?|yum|tasty|flavou?r|spice|eater)/i;

function cleanName(raw) {
  let s = String(raw || '')
    .replace(EMOJI_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s
    .replace(/^[\s"'“”‘’\-–—:•·|]+/, '')
    .replace(/[\s"'“”‘’,.\-–—:!?|]+$/, '')
    .trim();
  if (s.length < 2 || s.length > 60) return '';
  if (s.split(/\s+/).length > 7) return '';
  if (!/[A-Za-z\u00C0-\u024F]/.test(s)) return '';
  if (/^\d/.test(s)) return '';
  if (/https?:|www\.|@/.test(s)) return '';
  if (NAME_STOPWORDS.has(s.toLowerCase())) return '';
  return s;
}

// A name after a label or a pin, for example "Location: Tacos El Gordo" or "📍 Tacos El Gordo".
const PIN_RE = /[📍📌🏠🍽️🍴🗺️📮👉]/u;
function labelPlace(text) {
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const pinAt = line.search(PIN_RE);
    const lab = pinAt >= 0
      ? line.slice(pinAt).replace(PIN_RE, '').replace(/^\uFE0F?\s*/, '').trim()
      : (line.match(
          /^(?:restaurant|resto|place|location|where(?: to eat)?|spot|venue|eatery|find (?:us|me|it) (?:at|on)|address|name)\s*[:\-–—]\s*(.+)$/i
        ) || [])[1];
    if (!lab) continue;
    const value = lab.trim();
    const handle = value.match(/^@([A-Za-z0-9._]+)/);
    if (handle) {
      const n = prettifyHandle(handle[1]);
      if (n) return n;
      continue;
    }
    const head = value.split(/\s+[|•·–—]\s+|,\s+|\s+-\s+|\s+\(/)[0];
    const cand = cleanName(head);
    if (!cand) continue;
    if (/\d/.test(cand)) continue;
    if (/\b(?:am|pm|hours?|open|closed|menu|link|bio|http|follow|subscribe)\b/i.test(cand)) continue;
    if (NAME_STOPWORDS.has(cand.split(/\s+/)[0].toLowerCase())) continue;
    return cand;
  }
  return '';
}

// A place name spoken in the video transcript, for example "We're at Tacos Los Cholos".
const TRANSCRIPT_TRIGGER =
  /\b(?:we(?:'re| are)? (?:here |right |now |back )?(?:at|inside|outside)|we(?:'re| are)? here at|we went to|we came to|we visited|we stopped (?:at|by)|i(?:'m| am) (?:here )?(?:at|inside|outside)|i(?:'m| am) here at|here at|right at|welcome to|located at|(?:this place|the place|the restaurant|the spot) is called|(?:it's|it is) called|(?:going|heading|headed|walking|driving) to|first stop is|first up is)\s+/g;
const NAME_HEAD_RE = /^((?:[A-Z][\w'’&-]*)(?:\s+(?:[A-Z][\w'’&-]*|&|of|and|de|la|el|del|y)){0,5})/;

function nameFromTrigger(sentence, triggerRe) {
  const lower = sentence.toLowerCase();
  const trailing = /^(?:of|and|de|la|el|del|y|&|in|on|for|with|to|the|a|an)$/i;
  for (const m of lower.matchAll(triggerRe)) {
    const rest = sentence.slice(m.index + m[0].length);
    const nm = rest.match(NAME_HEAD_RE);
    if (!nm) continue;
    const words = nm[1].replace(/[.!?,;:]+$/, '').split(/\s+/).filter(Boolean);
    while (words.length && (trailing.test(words[words.length - 1]) || NAME_STOPWORDS.has(words[words.length - 1].toLowerCase()))) words.pop();
    while (words.length && NAME_STOPWORDS.has(words[0].toLowerCase())) words.shift();
    if (!words.length) continue;
    if (words.some((w) => /^\d/.test(w))) continue;
    const cand = cleanName(words.join(' '));
    if (cand && cand.length >= 3) return cand;
  }
  return '';
}

function placeFromTranscript(text) {
  const src = String(text || '').replace(/\s+/g, ' ').slice(0, 5000);
  const sentences = src.split(/(?<=[.!?])\s+/).slice(0, 60);
  for (const sentence of sentences) {
    const found = nameFromTrigger(sentence, TRANSCRIPT_TRIGGER);
    if (found) return found;
  }
  return atPlace(src.slice(0, 700));
}

// "at NAME" / "from NAME" inside a title or a caption.
const AT_TRIGGER = /\b(?:at|from|inside|visiting|trying|visited|went to|stopped by)\s+/g;
function atPlace(text) {
  const src = String(text || '')
    .replace(EMOJI_RE, ' ')
    .replace(/#[\p{L}\d_]+/gu, ' ')
    .replace(/\s+/g, ' ');
  for (const sentence of src.split(/(?<=[.!?])\s+/)) {
    const found = nameFromTrigger(sentence, AT_TRIGGER);
    if (found) return found;
  }
  return '';
}

export function guessRestaurant(data) {
  const caption = String(data.caption || '');
  const rawCaption = String(data.rawCaption || data.caption || '');
  const title = String(data.title || '');
  const author = String(data.author || '').replace(/^@+/, '');

  // 1. A name from structured page data or a maps link.
  if (data.placeName) {
    const n = cleanName(data.placeName);
    if (n) return n;
  }

  // 2. A labelled or pinned line in the title, caption or description.
  const labelled = labelPlace(title) || labelPlace(rawCaption) || labelPlace(caption);
  if (labelled) return labelled;

  // 3. A maps place link in the text.
  const fromMaps = mapsPlace(rawCaption) || mapsPlace(caption);
  if (fromMaps) return fromMaps;

  // 4. "at @handle" in the text.
  for (const text of [caption, title]) {
    const tagged = text.match(/\b(?:at|from|by|via)\s+@([A-Za-z0-9._]+)/i);
    if (tagged) {
      const n = prettifyHandle(tagged[1]);
      if (n) return n;
    }
  }

  // 5. "at NAME" in the title, then in the first lines of the caption.
  const titlePlace = atPlace(title);
  if (titlePlace) return titlePlace;
  const intro = caption.split(/\r?\n/).filter(Boolean).slice(0, 3).join(' ');
  const introPlace = atPlace(intro);
  if (introPlace) return introPlace;

  // 5b. A place name spoken in the video transcript.
  if (data.transcript) {
    const spoken = placeFromTranscript(data.transcript);
    if (spoken) return spoken;
  }

  // 6. A quoted or bracketed name in the title, for example "(Tacos El Güero)".
  for (const m of title.matchAll(/["“]([^"”]{2,40})["”]|[\[(]([^\])]{2,40})[\])]/g)) {
    const cand = cleanName(m[1] || m[2] || '');
    if (!cand) continue;
    if (cand.split(/\s+/).length < 2) continue;
    if (/^(?:full|part|ep|episode|review|new|vlog|4k|hd|official|asmr|mukbang)$/i.test(cand)) continue;
    if (cand.split(/\s+/).some((w) => NAME_STOPWORDS.has(w.toLowerCase()))) continue;
    return cand;
  }

  // 7. On the web, the site name often is the restaurant name.
  if (data.platform === 'web' && author) {
    const n = cleanName(author);
    if (n) return n;
  }

  // 8. A creator handle that looks like a food business.
  if (author && PLACE_HANDLE_RE.test(author)) {
    const n = prettifyHandle(author);
    if (n) return n.slice(0, 60);
  }

  // 9. Last resort: the first clean part of the title.
  const cleanTitle = title
    .replace(/#[\p{L}\d_]+/gu, ' ')
    .replace(EMOJI_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const first = cleanTitle.split(/\s+[|\-–—]\s+|\s*\/\/\s*/)[0].trim();
  if (first) {
    if (first.length <= 60) return first;
    const cut = first.slice(0, 60);
    return cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : 60).trim();
  }
  return '';
}

export function extractDishes(text) {
  const source = String(text || '');
  const found = [];
  const seen = new Set();

  const add = (raw, forceTitleCase = false) => {
    if (found.length >= 15) return;
    let d = String(raw).replace(EMOJI_RE, ' ').replace(/\s+/g, ' ').trim();
    d = d
      .replace(/^[\s\-–—*•·>#]+/, '')
      .replace(/^\d+[.)]\s*/, '')
      .replace(/^["'“‘]+|["'”’.,!?:;]+$/g, '')
      .replace(/\s+(?:at|from|by|with|and|or|in|on|of|the|a|an|is|are|was|for|to)$/i, '')
      .trim();
    if (d.length < 2 || d.length > 48) return;
    if ((d.match(/[A-Za-z\u00C0-\u024F]/g) || []).length < 3) return;
    if (d.split(/\s+/).length > 7) return;
    if (/https?:|www\.|@/.test(d)) return;
    if (!FOOD_RE.test(d)) return;
    if (forceTitleCase) d = d.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    else d = d[0].toUpperCase() + d.slice(1);
    const key = d.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push(d);
  };

  // Hashtags that name a food, for example #birria or #padthai.
  for (const m of source.matchAll(/#([\p{L}\d_]{3,30})/gu)) {
    const tag = m[1].replace(/_/g, ' ');
    if (FOOD_RE.test(tag)) add(tag, true);
  }

  const body = source
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/#[\p{L}\d_]+/gu, ' ')
    .replace(/\s+(?:at|from|by)\s+@[\w.]+/gi, ' ')
    .replace(/@[\w.]+/g, ' ');

  const chunks = body.split(/[\n\r,;•·|!?]+|\s{3,}|(?<=\.)\s+/);
  for (const chunk of chunks) add(chunk);

  return found.slice(0, 15);
}

const TRANSCRIPT_STOP = new Set([
  'the', 'a', 'an', 'this', 'that', 'these', 'those', 'my', 'our', 'your', 'their', 'its', 'his', 'her',
  'and', 'or', 'but', 'of', 'with', 'for', 'in', 'on', 'at', 'to', 'from', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'it', 'its', 'they', 'we', 'i', 'you', 'he', 'she', 'some', 'any', 'all',
  'best', 'good', 'great', 'really', 'very', 'so', 'just', 'like', 'get', 'got', 'make', 'made', 'eat',
  'eating', 'ate', 'try', 'trying', 'tried', 'order', 'ordered', 'have', 'has', 'had', 'here', 'there',
  'now', 'then', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'more',
  'most', 'much', 'many', 'also', 'about', 'into', 'out', 'up', 'down', 'over', 'under', 'again', 'what',
  'which', 'who', 'how', 'when', 'where', 'why', 'can', 'could', 'will', 'would', 'should', 'do', 'does',
  'did', 'not', 'no', 'yes', 'if', 'as', 'by', 'than', 'too', 'only', 'even', 'still', 'back', 'way',
  'thing', 'things', 'lot', 'bit', 'kind', 'type', 'style', 'place', 'spot', 'restaurant', 'menu', 'food',
  'dish', 'dishes', 'plate', 'bowl', 'bite', 'bites', 'taste', 'tastes', 'flavor', 'flavors', 'flavour',
  'price', 'prices', 'dollar', 'dollars', 'bucks', 'money', 'worth', 'line', 'wait', 'time', 'day',
  'today', 'night', 'morning', 'lunch', 'dinner', 'breakfast', 'meal', 'meals', 'portion', 'portions',
  'size', 'sizes', 'sauce', 'sauces', 'side', 'sides', 'option', 'options', 'version', 'versions',
  'review', 'reviews', 'video', 'videos', 'guys', 'folks', 'everyone', 'people', 'person', 'guy', 'girl',
  'man', 'woman', 'kid', 'kids', 'family', 'friend', 'friends', 'owner', 'chef', 'staff', 'service', 'vibe',
  'location', 'city', 'area', 'street', 'road', 'new', 'local', 'fresh', 'hot', 'cold', 'big', 'small'
]);
const TRANSCRIPT_CONNECTORS = new Set(['de', 'con', 'with', 'and', 'of', 'a', 'la', 'al', 'y', 'del', 'di', 'da']);
const FOOD_ADJ = new Set([
  'smash', 'fried', 'grilled', 'crispy', 'spicy', 'cheesy', 'saucy', 'bbq', 'barbecue', 'smoked', 'roasted',
  'baked', 'steamed', 'fresh', 'homemade', 'house', 'prime', 'wagyu', 'angus', 'ribeye', 'sirloin', 'brisket',
  'beef', 'pork', 'chicken', 'lamb', 'fish', 'shrimp', 'prawn', 'carne', 'asada', 'pollo', 'birria', 'quesabirria',
  'cheese', 'garlic', 'truffle', 'chocolate', 'strawberry', 'matcha', 'vanilla', 'oreo', 'nutella', 'banana',
  'mango', 'lemon', 'honey', 'buffalo', 'teriyaki', 'miso', 'tonkotsu', 'shoyu', 'sweet', 'sour', 'sticky',
  'glazed', 'loaded', 'double', 'triple', 'classic', 'original', 'italian', 'mexican', 'korean', 'japanese',
  'chinese', 'thai', 'indian', 'french', 'greek', 'turkish', 'vietnamese', 'american', 'street', 'slow', 'pulled',
  'charred', 'seared', 'braised', 'butter', 'cream', 'coconut', 'tomato', 'basil', 'pesto', 'marinara', 'alfredo',
  'pepperoni', 'margherita', 'supreme', 'deluxe', 'veggie', 'vegan', 'vegetarian', 'crispy', 'soft', 'hard',
  'al', 'pastor', 'carne', 'mixed', 'seasonal', 'special', 'signature', 'famous', 'giant', 'mini', 'jumbo'
]);

// Picks dish names from spoken words, for example "birria tacos" or "carne asada fries".
export function extractDishesFromTranscript(text) {
  const src = String(text || '').replace(EMOJI_RE, ' ').replace(/\s+/g, ' ').trim();
  const words = src.split(' ');
  const shape = (w) => w.toLowerCase().replace(/^[^a-z0-9\u00C0-\u024F]+|[^a-z0-9\u00C0-\u024F]+$/g, '');
  const clean = words.map(shape);
  const used = new Array(words.length).fill(false);
  const found = [];
  const seen = new Set();

  const add = (from, to) => {
    const parts = clean.slice(from, to + 1).filter(Boolean);
    if (!parts.length || parts.length > 4) return false;
    if (parts.join(' ').length > 44) return false;
    if (!parts.some((p) => FOOD_RE.test(p))) return false;
    for (let i = from; i <= to; i++) used[i] = true;
    const key = parts.join(' ');
    if (seen.has(key)) return true;
    seen.add(key);
    found.push(key.replace(/\b\w/g, (c) => c.toUpperCase()));
    return true;
  };

  // Find each food word, then grow it by up to 2 words on each side.
  for (const m of src.matchAll(FOOD_RE_G)) {
    const before = src.slice(0, m.index).split(' ');
    const startIdx = before.length - 1;
    const matchWords = m[0].split(' ').length;
    const endIdx = startIdx + matchWords - 1;
    if (startIdx < 0 || used[startIdx] || used[endIdx]) continue;

    let from = startIdx;
    for (let step = 0; step < 2 && from > 0; step++) {
      const w = clean[from - 1];
      if (!w || w.length < 2) break;
      if (TRANSCRIPT_STOP.has(w) || TRANSCRIPT_CONNECTORS.has(w)) break;
      if (/^\d/.test(w)) break;
      const isFood = FOOD_RE.test(w);
      if (!isFood && !FOOD_ADJ.has(w)) break;
      if (used[from - 1]) break;
      from--;
    }

    let to = endIdx;
    for (let step = 0; step < 2 && to < words.length - 1; step++) {
      const w = clean[to + 1];
      if (!w) break;
      if (TRANSCRIPT_CONNECTORS.has(w)) {
        const next = clean[to + 2];
        if (next && FOOD_RE.test(next)) {
          to += 2;
          continue;
        }
        break;
      }
      if (FOOD_RE.test(w)) {
        to++;
        continue;
      }
      break;
    }

    add(from, to);
    if (found.length >= 15) break;
  }

  return found.slice(0, 15);
}

// ---------- Main entry ----------

export async function extractLink(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('That does not look like a link. Paste a full link that starts with https://');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https links work.');
  }
  const url = parsed.href;

  let data;
  const yt = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/
  );
  const ig = url.match(/instagram\.com\/(?:[^/]+\/)?(p|reels?|tv)\/([\w-]+)/);

  if (yt) data = await extractYouTube(yt[1], url);
  else if (ig) data = await extractInstagram(ig[1], ig[2], url);
  else data = await extractGeneric(url);

  const caption = cleanText(data.caption || '').slice(0, 2000);
  const transcript = cleanText(data.transcript || '').slice(0, 12000);
  const dishes = extractDishes(caption);
  const addDishes = (list, limit) => {
    for (const d of list) {
      if (dishes.length >= limit) break;
      if (!dishes.some((x) => x.toLowerCase() === d.toLowerCase())) dishes.push(d);
    }
  };
  if (dishes.length < 6 && data.title) addDishes(extractDishes(data.title), 8);
  if (transcript) addDishes(extractDishesFromTranscript(transcript), 12);

  return {
    ok: true,
    url,
    platform: data.platform,
    title: data.title || '',
    author: data.author || '',
    thumbnail: data.thumbnail || '',
    caption,
    transcript: transcript.slice(0, 4000),
    restaurantName: guessRestaurant({
      ...data,
      caption,
      rawCaption: data.caption || '',
      transcript,
      placeName: data.placeName || ''
    }).slice(0, 80),
    dishes,
    warnings: data.warnings || []
  };
}

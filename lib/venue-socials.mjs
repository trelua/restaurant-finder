// A venue's Facebook page and Instagram account, as its sources give them (PROCESS.md,
// "Online lead CRM" → "Social pages"). Read from the local data only: nothing here
// sends a request to Facebook or Instagram.
//
// Each link is { platform, url, handle, origin, page_hint }:
// - platform: "facebook" | "instagram";
// - url: the canonical address (https://www.facebook.com/<handle>,
//   https://www.instagram.com/<handle>/), the key a venue's links are deduplicated on;
// - handle: the page's numeric id or name, the account's username;
// - origin: "overture_socials" (Overture's `socials`, which is Meta's own page id for
//   every Meta-sourced place), "overture_website" (a Facebook or Instagram address in
//   Overture's `websites`), or "osm_contact" (OSM's contact:facebook/contact:instagram);
// - page_hint: what the data alone says about whose page it is (below).
//
// page_hint, judged without asking Facebook:
// - "named": the address is a chosen name (a vanity URL or username). Someone picked it,
//   most often the venue, and put it where a website goes.
// - "meta_email" / "meta_contacts" / "meta_bare": Overture's Meta page id, whose Meta
//   record also carries an email address / carries a phone or website but no email /
//   carries none of the three. Facebook's automatic place pages (made from check-ins,
//   not run by anyone) rarely have any of them; an email is almost always typed by the
//   page's admin. A hint, not a proof: the first 50 links the operator opens measure it.

export const SOCIAL_PLATFORMS = Object.freeze(["facebook", "instagram"]);
export const SOCIAL_ORIGINS = Object.freeze(["overture_socials", "overture_website", "osm_contact"]);
export const PAGE_HINTS = Object.freeze(["named", "meta_email", "meta_contacts", "meta_bare"]);

const FACEBOOK_HOSTS = /^(?:(?:www|m|mobile|web|touch|business|[a-z]{2}-[a-z]{2})\.)?(?:facebook\.com|fb\.com|fb\.me)$/;
const INSTAGRAM_HOSTS = /^(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)$/;
// First path segments that are Facebook features, not a page.
const FACEBOOK_NOT_PAGES = new Set(["share", "sharer", "sharer.php", "groups", "events", "watch",
  "photo", "photo.php", "photos", "story.php", "permalink.php", "hashtag", "login", "login.php",
  "tr", "plugins", "dialog", "search", "marketplace", "gaming", "reel", "reels", "stories",
  "help", "policies", "privacy", "legal", "home.php", "l.php", "media", "video.php", "notes",
  "messages", "friends", "bookmarks", "settings", "places", "public", "business", "ads"]);
const INSTAGRAM_NOT_ACCOUNTS = new Set(["p", "reel", "reels", "explore", "stories", "tv",
  "accounts", "direct", "about", "legal", "developer", "web", "s"]);

// A Facebook page address, or null when the value is not one (a share link, a group,
// a post, another site). Numeric ids keep their number; names keep their spelling.
export function normalizeFacebook(value) {
  const url = parseLink(String(value ?? "").trim().replace(/^@/, ""), "https://www.facebook.com/");
  if (!url || !FACEBOOK_HOSTS.test(url.hostname)) return null;
  const segments = url.pathname.split("/").filter(Boolean).map(safeDecode);
  if (!segments.length) return null;
  const first = segments[0].toLowerCase();
  if (first === "profile.php") return facebookLink(url.searchParams.get("id"));
  // /pages/<name>/<id>, /pages/category/<category>/<name>/<id>, /people/<name>/<id>
  if (first === "pages" || first === "people") return facebookLink(segments.findLast((item) => /^\d+$/.test(item)));
  // /p/<Name>-<id>/ (Facebook's newer page addresses)
  if (first === "p") return facebookLink(/-(\d{6,})$/.exec(segments[1] || "")?.[1]);
  if (url.hostname === "fb.me" || FACEBOOK_NOT_PAGES.has(first)) return null;
  // /<name>-<id> (older page addresses carry the id after the last dash)
  const trailingId = /^[^/]+-(\d{10,})$/.exec(segments[0])?.[1];
  return facebookLink(trailingId || segments[0]);
}

export function normalizeInstagram(value) {
  const raw = String(value ?? "").trim().replace(/^@/, "");
  const url = parseLink(raw, "https://www.instagram.com/");
  if (!url || !INSTAGRAM_HOSTS.test(url.hostname)) return null;
  const handle = safeDecode(url.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle) || INSTAGRAM_NOT_ACCOUNTS.has(handle)) return null;
  return { platform: "instagram", url: `https://www.instagram.com/${handle}/`, handle };
}

export function normalizeSocial(platform, value) {
  if (platform === "facebook") return normalizeFacebook(value);
  if (platform === "instagram") return normalizeInstagram(value);
  return null;
}

// The links of one Overture place record (its `properties`, or the whole feature).
export function socialsFromOverture(value) {
  const record = value?.type === "Feature" ? value.properties || {} : value || {};
  const links = [];
  const hasEmail = strings(record.emails).length > 0;
  const hasContacts = strings(record.phones).length > 0
    || strings(record.websites).some((item) => !normalizeFacebook(item) && !normalizeInstagram(item));
  const metaHint = hasEmail ? "meta_email" : hasContacts ? "meta_contacts" : "meta_bare";
  for (const item of strings(record.socials)) {
    const link = normalizeFacebook(item) || normalizeInstagram(item);
    if (link) links.push({ ...link, origin: "overture_socials",
      page_hint: link.platform === "facebook" && /^\d+$/.test(link.handle) ? metaHint : "named" });
  }
  for (const item of strings(record.websites)) {
    const link = normalizeFacebook(item) || normalizeInstagram(item);
    if (link) links.push({ ...link, origin: "overture_website",
      page_hint: /^\d+$/.test(link.handle) ? metaHint : "named" });
  }
  return uniqueLinks(links);
}

// The links of one OSM element's tags. Mappers write a full address or just the name.
export function socialsFromOsmTags(tags = {}) {
  const links = [];
  for (const [platform, keys] of [["facebook", ["contact:facebook", "facebook"]],
    ["instagram", ["contact:instagram", "instagram"]]]) {
    for (const key of keys) {
      for (const item of String(tags[key] || "").split(";")) {
        const link = normalizeSocial(platform, item);
        if (link) links.push({ ...link, origin: "osm_contact", page_hint: "named" });
      }
    }
  }
  return uniqueLinks(links);
}

// One link per platform and address; the first origin seen wins, and a "named" hint
// beats a Meta one (it says more about who runs the page).
export function uniqueLinks(links) {
  const byKey = new Map();
  for (const link of links) {
    const key = `${link.platform} ${link.url.toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) byKey.set(key, { ...link });
    else if (link.page_hint === "named" && existing.page_hint !== "named") existing.page_hint = "named";
  }
  return [...byKey.values()];
}

function facebookLink(handle) {
  const value = String(handle || "").trim();
  if (!/^[A-Za-z0-9.\-_]{2,100}$/.test(value) || /^\.|\.$/.test(value)) return null;
  const canonical = /^\d+$/.test(value) ? value : value.toLowerCase();
  return { platform: "facebook", url: `https://www.facebook.com/${canonical}`, handle: canonical };
}

function parseLink(value, base) {
  let text = String(value ?? "").trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    text = /^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.com|fb\.me|instagram\.com|instagr\.am)(?:\/|$)/i.test(text)
      ? `https://${text}` : `${base}${text.replace(/^\/+/, "")}`;
  }
  try {
    const url = new URL(text);
    if (!/^https?:$/.test(url.protocol)) return null;
    url.hostname = url.hostname.toLowerCase();
    return url;
  } catch { return null; }
}

function safeDecode(value) { try { return decodeURIComponent(value); } catch { return value; } }
function strings(value) {
  if (Array.isArray(value)) return value.map((item) => (typeof item === "string" ? item : item?.value))
    .filter((item) => typeof item === "string" && item.trim());
  return typeof value === "string" && value.trim() ? [value] : [];
}

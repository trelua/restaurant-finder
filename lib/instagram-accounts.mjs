// The Instagram account a venue links from its own website (find-instagram.mjs), for the
// follow deck (PROCESS.md, "Segui, the follow app"). Only the judgement is here: which
// links a page carries, and which of them, if any, is this venue's.

import { coreVenueName } from "./identity.mjs";
import { normalizeInstagram } from "./venue-socials.mjs";

const LINK = /(?:https?:)?\/\/(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/[^"'\s<>)]+/gi;
// Words too common in venues' names to tell one from another.
const COMMON = new Set(["ristorante", "trattoria", "osteria", "ostaria", "hostaria", "pizzeria", "taverna", "locanda", "enoteca",
  "bacaro", "birreria", "caffe", "cafe", "caffetteria", "gelateria", "pasticceria", "bistrot", "restaurant", "dalla", "dallo", "della",
  "dello", "delle", "degli", "alla", "alle", "agli", "antica", "antico", "casa", "food", "grill", "hotel", "snack"]);
// Above this it is a chain's or a brand's account, not one an owner reads.
export const MAX_FOLLOWERS = 100_000;

/** The usernames a page links to, each once, in page order (JSON-escaped links too). */
export function instagramHandles(html) {
  const handles = [];
  for (const [link] of String(html).replace(/\\\//g, "/").matchAll(LINK)) {
    const handle = normalizeInstagram(link.startsWith("//") ? `https:${link}` : link)?.handle;
    if (handle && !handles.includes(handle)) handles.push(handle);
  }
  return handles;
}

/**
 * The venue's own account among a page's, or null. A verified website with a single account
 * is enough; otherwise the username has to carry a telling word of the venue's name (a
 * page may credit its web agency, or list every branch of a chain).
 */
export function chooseAccount({ name, municipality = "", verified = false }, handles) {
  if (verified && handles.length === 1) return handles[0];
  const town = coreVenueName(municipality).split(" ");
  const words = coreVenueName(name).split(" ").filter((word) => word.length >= 4 && !COMMON.has(word) && !town.includes(word));
  const scored = handles.map((handle) => {
    const plain = handle.replace(/[._]/g, "");
    const hits = words.filter((word) => plain.includes(word)).length;
    return { handle, score: hits && hits + (town.some((word) => word.length >= 4 && plain.includes(word)) ? 0.5 : 0) };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  // Two equally good ones: not known which.
  return !scored.length || scored[0].score === scored[1]?.score ? null : scored[0].handle;
}

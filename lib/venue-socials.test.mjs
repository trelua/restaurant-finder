import assert from "node:assert/strict";
import test from "node:test";
import { normalizeFacebook, normalizeInstagram, socialsFromOsmTags, socialsFromOverture } from "./venue-socials.mjs";

test("Facebook addresses keep the page and drop everything that is not one", () => {
  const url = (value) => normalizeFacebook(value)?.url ?? null;
  assert.equal(url("https://www.facebook.com/301599233384539"), "https://www.facebook.com/301599233384539");
  assert.equal(url("http://m.facebook.com/Barhacca/?ref=page_internal"), "https://www.facebook.com/barhacca");
  assert.equal(url("facebook.com/BarHacca/posts/123"), "https://www.facebook.com/barhacca");
  assert.equal(url("https://it-it.facebook.com/profile.php?id=100063512345678"), "https://www.facebook.com/100063512345678");
  assert.equal(url("https://www.facebook.com/pages/Bar-Sole/123456789012345"), "https://www.facebook.com/123456789012345");
  assert.equal(url("https://www.facebook.com/people/Bar-Sole/100089999999999/"), "https://www.facebook.com/100089999999999");
  assert.equal(url("https://www.facebook.com/p/Bar-Sole-100089999999999/"), "https://www.facebook.com/100089999999999");
  assert.equal(url("https://www.facebook.com/Bar-Sole-123456789012345"), "https://www.facebook.com/123456789012345");
  assert.equal(url("barhacca"), "https://www.facebook.com/barhacca", "OSM mappers often write the name alone");
  assert.equal(url("@barhacca"), "https://www.facebook.com/barhacca");
  for (const notAPage of ["https://www.facebook.com/share/1FVcHLeovd/?mibextid=wwXIfr",
    "https://www.facebook.com/groups/12345", "https://www.facebook.com/events/1/", "https://www.facebook.com/",
    "https://fb.me/abc", "https://www.facebook.com/sharer/sharer.php?u=x", "https://example.com/barhacca",
    "https://www.facebook.com/tr?id=1", "", null]) {
    assert.equal(url(notAPage), null, String(notAPage));
  }
});

test("Instagram addresses become the lower-case username", () => {
  assert.deepEqual(normalizeInstagram("https://instagram.com/BarHacca?igsh=xyz"),
    { platform: "instagram", url: "https://www.instagram.com/barhacca/", handle: "barhacca" });
  assert.equal(normalizeInstagram("@bar.hacca_")?.handle, "bar.hacca_");
  for (const notAnAccount of ["https://www.instagram.com/p/Cxyz/", "https://www.instagram.com/reel/abc/",
    "https://www.instagram.com/", "https://example.com/barhacca"]) {
    assert.equal(normalizeInstagram(notAnAccount), null, notAnAccount);
  }
});

test("an Overture record gives Meta's page with a hint from its own details, and links in its websites", () => {
  const record = (extra) => ({ type: "Feature", properties: { id: "x",
    socials: ["https://www.facebook.com/301599233384539"], ...extra } });
  assert.equal(socialsFromOverture(record({ emails: ["info@barhacca.it"], phones: ["+39"] }))[0].page_hint, "meta_email");
  assert.equal(socialsFromOverture(record({ phones: ["+39"] }))[0].page_hint, "meta_contacts");
  assert.equal(socialsFromOverture(record({ websites: ["https://www.facebook.com/x.bar"] }))[0].page_hint, "meta_bare",
    "a Facebook address in websites is not a website");
  const links = socialsFromOverture(record({ websites: ["https://www.facebook.com/BarHacca/",
    "https://instagram.com/barhacca", "https://www.facebook.com/301599233384539"] }));
  assert.deepEqual(links.map((link) => [link.platform, link.handle, link.origin, link.page_hint]), [
    ["facebook", "301599233384539", "overture_socials", "meta_bare"],
    ["facebook", "barhacca", "overture_website", "named"],
    ["instagram", "barhacca", "overture_website", "named"],
  ], "the same page from socials and websites is one link");
  assert.deepEqual(socialsFromOverture({ properties: {} }), []);
});

test("OSM contact tags give named links", () => {
  const links = socialsFromOsmTags({ "contact:facebook": "https://www.facebook.com/barhacca",
    facebook: "barhacca", "contact:instagram": "barhacca;https://www.instagram.com/barhacca.oderzo/" });
  assert.deepEqual(links.map((link) => `${link.platform}:${link.handle}:${link.origin}:${link.page_hint}`), [
    "facebook:barhacca:osm_contact:named", "instagram:barhacca:osm_contact:named",
    "instagram:barhacca.oderzo:osm_contact:named"]);
});

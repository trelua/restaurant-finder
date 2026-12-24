import assert from "node:assert/strict";
import test from "node:test";
import { chooseAccount, instagramHandles } from "./instagram-accounts.mjs";

test("the accounts a page links to: escaped links too, no posts, each once", () => {
  assert.deepEqual(instagramHandles(`<a href="https://www.instagram.com/Da.Ugo/?hl=it">x</a> <a href='//instagram.com/da.ugo'>
    {"sameAs":"https:\\/\\/www.instagram.com\\/ugo_bar\\/"} <a href="https://www.instagram.com/p/Cxyz/">post</a>`), ["da.ugo", "ugo_bar"]);
  assert.deepEqual(instagramHandles(""), []);
});

test("which account is the venue's", () => {
  const venue = (name, verified = false) => ({ name, municipality: "Venezia", verified });
  assert.equal(chooseAccount(venue("Ristorante Glam", true), ["glam.venezia", "chef_enrico"]), "glam.venezia");
  assert.equal(chooseAccount(venue("Il Refettorio", true), ["majer_venezia"]), "majer_venezia", "one link on a verified site");
  assert.equal(chooseAccount(venue("Il Refettorio"), ["majer_venezia"]), null, "the town alone proves nothing");
  assert.equal(chooseAccount(venue("Trattoria Rossi"), ["webagency_it"]), null);
  assert.equal(chooseAccount(venue("La Prosciutteria Venezia"), ["laprosciutteriaroma", "laprosciutteriavenezia"]), "laprosciutteriavenezia");
  assert.equal(chooseAccount(venue("La Prosciutteria"), ["laprosciutteriaroma", "laprosciutteriabari"]), null, "either could be");
  assert.equal(chooseAccount(venue("Osteria Venezia"), ["venezia_foto"]), null);
  assert.equal(chooseAccount(venue("Da Ugo", true), []), null);
});

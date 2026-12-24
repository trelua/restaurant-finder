"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../ui";

// The Facebook deck (PROCESS.md, "Facebook deck"): one venue at a time. The big button
// opens its page in the Facebook app; when the operator comes back to this page, the
// venue is recorded (followed, or unfollowed) and the next one is ready. The other
// outcomes stay one tap away. On a computer, "Apri tutti" opens the day's pages as
// tabs, then one screen confirms them, with exceptions. Texts are Italian: the deck is
// the owner's daily tool, in his words.

type Card = {
  venue_id: string; name: string; municipality: string; province: string; facebook: string | null;
  instagram: string | null; no_website: boolean; distance_km: number | null; followed_on: string | null;
  do_not_contact?: boolean;
};
type Settings = { municipality: string; province: string; radius_km: number; pace: number };
type Deck = {
  day: string; weekday: boolean; settings: Settings; area: { municipality: string; province: string } | null;
  needs_area: boolean; unfollows: Card[]; follows: Card[];
  counts: { active: number; ceiling: number; window_days: number; pace: number; followed_today: number;
    unfollowed_today: number; due: number };
};
type Mode = "follow" | "unfollow";
type Last = { card: Card; mode: Mode; id: string; outcome: string };
type Pending = { card: Card; mode: Mode; opened: string[] };

const DONE: Record<Mode, string> = { follow: "followed", unfollow: "unfollowed" };
const DONE_TEXT: Record<string, string> = {
  followed: "Seguita", unfollowed: "Smesso di seguire", not_theirs: "Non è la loro", inactive: "Pagina ferma",
  skipped: "Saltata", kept: "Tenuta",
};

export function FollowDeck() {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<Last | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [batch, setBatch] = useState<{ card: Card; mode: Mode; outcome: string }[] | null>(null);
  const [desktop, setDesktop] = useState(false);
  const pendingRef = useRef<Pending | null>(null);
  const leftRef = useRef(false);

  const load = useCallback(async () => {
    try {
      setDeck(await api<Deck>("/api/crm/deck"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const query = window.matchMedia("(pointer: fine) and (min-width: 761px)");
    const update = () => setDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const record = useCallback(async (card: Card, mode: Mode, outcome: string, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    try {
      const { event } = await api<{ event: { id: string; outcome: string } }>("/api/crm/deck",
        { body: { venue_id: card.venue_id, outcome, ...extra } });
      setLast({ card, mode, id: event.id, outcome: event.outcome });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [load]);

  // Coming back from Facebook (or Instagram): the venue is done, unless it also has an
  // Instagram account not opened yet.
  const returned = useCallback(() => {
    const open = pendingRef.current;
    if (!open || !leftRef.current) return;
    leftRef.current = false;
    if (open.card.instagram && !open.opened.includes("instagram")) {
      setPending({ ...open });
      return;
    }
    pendingRef.current = null;
    setPending(null);
    record(open.card, open.mode, DONE[open.mode]);
  }, [record]);
  useEffect(() => {
    const away = () => { if (pendingRef.current) leftRef.current = true; };
    const visibility = () => (document.visibilityState === "hidden" ? away() : returned());
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("blur", away);
    window.addEventListener("focus", returned);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("blur", away);
      window.removeEventListener("focus", returned);
    };
  }, [returned]);

  const opening = (card: Card, mode: Mode, platform: string) => {
    const before = pendingRef.current?.card.venue_id === card.venue_id ? pendingRef.current.opened : [];
    pendingRef.current = { card, mode, opened: [...before, platform] };
    leftRef.current = false;
    setPending(pendingRef.current);
  };
  const finishWithoutInstagram = (open: Pending) => {
    pendingRef.current = null;
    setPending(null);
    record(open.card, open.mode, DONE[open.mode], open.mode === "follow" ? { instagram: false } : {});
  };
  const change = async (outcome: string) => {
    if (!last) return;
    if (outcome === "undo") {
      setBusy(true);
      try {
        await api("/api/crm/deck/undo", { body: { id: last.id } });
        setLast(null);
        await load();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }
    await record(last.card, last.mode, outcome, { undo: last.id });
  };

  if (!deck) {
    return <div className="deck"><div className="deck-inner">
      {error ? <p className="banner">{error}</p> : <p className="note">Carico la lista di oggi…</p>}
    </div></div>;
  }
  const cards: { card: Card; mode: Mode }[] = [
    ...deck.unfollows.map((card) => ({ card, mode: "unfollow" as Mode })),
    ...deck.follows.map((card) => ({ card, mode: "follow" as Mode })),
  ];
  // The server's order is fixed, and a recorded venue leaves the list: the head is next.
  const current = pending ? { card: pending.card, mode: pending.mode } : cards[0];
  const c = deck.counts;

  const openAll = () => {
    let blocked = 0;
    for (const { card } of cards) {
      for (const url of [card.facebook, card.instagram]) {
        if (!url) continue;
        // Not the "noopener" feature: with it window.open always returns null, which
        // would read as blocked. The opener is cut by hand instead.
        const tab = window.open(url, "_blank");
        if (tab) tab.opener = null;
        else blocked++;
      }
    }
    if (blocked) {
      setError("Il browser ha bloccato alcune schede: consenti i pop-up per questo sito (icona nella barra degli "
        + "indirizzi), chiudi le schede aperte e riprova.");
      return;
    }
    setBatch(cards.map(({ card, mode }) => ({ card, mode, outcome: DONE[mode] })));
  };
  const confirmBatch = async () => {
    if (!batch) return;
    setBusy(true);
    try {
      for (const row of batch) await api("/api/crm/deck", { body: { venue_id: row.card.venue_id, outcome: row.outcome } });
      setBatch(null);
      setLast(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="deck">
      <div className="deck-inner">
        <div className="deck-head">
          <h1>Facebook, oggi</h1>
          <p className="muted">
            Seguiti {c.followed_today}/{c.pace} · smessi {c.unfollowed_today}/{c.pace} · attivi {c.active}/{c.ceiling}
            {deck.area ? <> · da {deck.area.municipality} ({deck.area.province})</> : null}
          </p>
        </div>
        {error ? <p className="banner" role="alert">{error} <button className="linkish" onClick={() => setError("")}>OK</button></p> : null}

        {last ? (
          <div className="deck-last" aria-live="polite">
            <div><b>{DONE_TEXT[last.outcome] ?? last.outcome}</b>: {last.card.name}</div>
            <div className="deck-alt">
              <button className="btn" disabled={busy} onClick={() => change("undo")}>Annulla</button>
              {last.mode === "follow" ? <>
                {last.outcome !== "inactive" ? <button className="btn" disabled={busy} onClick={() => change("inactive")}>Pagina ferma</button> : null}
                {last.outcome !== "not_theirs" ? <button className="btn" disabled={busy} onClick={() => change("not_theirs")}>Non è la loro</button> : null}
                {last.outcome !== "skipped" ? <button className="btn" disabled={busy} onClick={() => change("skipped")}>Salta</button> : null}
              </> : <>
                {last.outcome !== "kept" ? <button className="btn" disabled={busy} onClick={() => change("kept")}>Tieni</button> : null}
                {last.outcome !== "skipped" ? <button className="btn" disabled={busy} onClick={() => change("skipped")}>Salta</button> : null}
              </>}
            </div>
          </div>
        ) : null}

        {batch ? (
          <section className="deck-batch">
            <h2>Conferma le schede aperte</h2>
            <p className="note">Ognuna è <b>Fatto</b>; cambia solo le eccezioni.</p>
            <ul>
              {batch.map((row, k) => (
                <li key={row.card.venue_id}>
                  <span><b>{row.card.name}</b> <span className="muted">{row.card.municipality}</span>
                    {row.mode === "unfollow" ? <span className="tag">Smetti di seguire</span> : null}</span>
                  <select className="select" value={row.outcome} aria-label={`Esito per ${row.card.name}`}
                    onChange={(e) => setBatch(batch.map((r, j) => (j === k ? { ...r, outcome: e.target.value } : r)))}>
                    <option value={DONE[row.mode]}>Fatto</option>
                    {row.mode === "follow" ? <><option value="inactive">Pagina ferma</option><option value="not_theirs">Non è la loro</option></> : <option value="kept">Tieni</option>}
                    <option value="skipped">Salta</option>
                  </select>
                </li>
              ))}
            </ul>
            <div className="form-actions">
              <button className="btn primary" disabled={busy} onClick={confirmBatch}>Conferma</button>
              <button className="btn" disabled={busy} onClick={() => setBatch(null)}>Torna al mazzo</button>
            </div>
          </section>
        ) : current ? (
          <CardView card={current.card} mode={current.mode} pending={pending?.card.venue_id === current.card.venue_id ? pending : null}
            busy={busy} onOpen={opening} onFinish={finishWithoutInstagram}
            onOutcome={(outcome) => record(current.card, current.mode, outcome)}
            left={cards.length} />
        ) : (
          <EmptyState deck={deck} />
        )}

        {!batch && desktop && cards.length > 1 ? (
          <p className="deck-all"><button className="btn" disabled={busy} onClick={openAll}>Apri tutti ({cards.length})</button>
            <span className="muted"> apre le pagine di oggi in schede; poi una schermata per confermare.</span></p>
        ) : null}

        <AreaForm deck={deck} onSaved={load} />
      </div>
    </div>
  );
}

function CardView({ card, mode, pending, busy, onOpen, onFinish, onOutcome, left }: {
  card: Card; mode: Mode; pending: Pending | null; busy: boolean; left: number;
  onOpen: (card: Card, mode: Mode, platform: string) => void; onFinish: (open: Pending) => void;
  onOutcome: (outcome: string) => void;
}) {
  const facebookDone = pending?.opened.includes("facebook");
  return (
    <section className={`deck-card ${mode}`}>
      {mode === "unfollow" ? (
        <p className="deck-kind">Smetti di seguire
          {card.do_not_contact ? " · segnata Do not contact" : card.followed_on ? ` · seguita il ${italianDay(card.followed_on)}` : ""}</p>
      ) : (
        <p className="deck-kind">Da seguire{card.no_website ? " · senza sito" : ""}
          {card.distance_km !== null ? ` · ${card.distance_km.toLocaleString("it-IT")} km` : ""}</p>
      )}
      <h2><Link href={`/venues/${encodeURIComponent(card.venue_id)}`} prefetch={false}>{card.name}</Link></h2>
      <p className="muted">{card.municipality}{card.province ? ` (${card.province})` : ""}</p>
      {facebookDone && card.instagram ? (
        <>
          <p className="note">Facebook fatto. {mode === "follow" ? "Ora segui anche su Instagram come pomami_menu." : "Ora smetti di seguire anche su Instagram."}</p>
          <a className="deck-open instagram" href={card.instagram} target="_blank" rel="noopener noreferrer"
            onClick={() => onOpen(card, mode, "instagram")}>Apri Instagram</a>
          <button className="btn" disabled={busy} onClick={() => onFinish(pending!)}>Solo Facebook, avanti</button>
        </>
      ) : card.facebook ? (
        <a className="deck-open" href={card.facebook} target="_blank" rel="noopener noreferrer"
          onClick={() => onOpen(card, mode, "facebook")}>
          {mode === "follow" ? "Apri su Facebook" : "Apri e smetti di seguire"}</a>
      ) : card.instagram ? (
        <a className="deck-open instagram" href={card.instagram} target="_blank" rel="noopener noreferrer"
          onClick={() => onOpen(card, mode, "instagram")}>{mode === "follow" ? "Apri su Instagram" : "Apri e smetti di seguire"}</a>
      ) : <p className="banner">Nessuna pagina registrata.</p>}
      {card.facebook && card.instagram && !facebookDone ? (
        <p className="note">Ha anche Instagram: <a href={card.instagram} target="_blank" rel="noopener noreferrer">{card.instagram.replace("https://www.", "")}</a> (te lo propongo al ritorno).</p>
      ) : null}
      <p className="note">{mode === "follow"
        ? "Segui come Pomami e metti mi piace a un post recente, poi torna qui: la segno come fatta."
        : "Smetti di seguire come Pomami, poi torna qui: la segno come fatta."}</p>
      <div className="deck-alt">
        {mode === "follow"
          ? <><button className="btn" disabled={busy} onClick={() => onOutcome("inactive")}>Pagina ferma</button>
            <button className="btn" disabled={busy} onClick={() => onOutcome("not_theirs")}>Non è la loro</button></>
          : <button className="btn" disabled={busy} onClick={() => onOutcome("kept")}>Tieni</button>}
        <button className="btn" disabled={busy} onClick={() => onOutcome("skipped")}>Salta</button>
      </div>
      <p className="muted deck-left">{left === 1 ? "L'ultima di oggi." : `${left} oggi, questa compresa.`}</p>
    </section>
  );
}

function italianDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
}

function EmptyState({ deck }: { deck: Deck }) {
  const c = deck.counts;
  let text = "Fatto per oggi.";
  if (!deck.weekday) text = "Oggi è fine settimana: il ritmo vale nei giorni feriali. A lunedì.";
  else if (deck.needs_area) text = "Serve una zona: scegli qui sotto il comune da cui partire.";
  else if (c.active >= c.ceiling) text = `Ci sono già ${c.active} follow attivi, il tetto è ${c.ceiling}: niente nuovi follow finché non ne finisce qualcuno.`;
  else if (c.followed_today < c.pace) text = "Nessun altro locale con una pagina Facebook da proporre (le pagine arrivano con la sincronizzazione).";
  return <section className="deck-card empty"><p>{text}</p></section>;
}

function AreaForm({ deck, onSaved }: { deck: Deck; onSaved: () => void }) {
  const s = deck.settings;
  const [form, setForm] = useState({ municipality: s.municipality, province: s.province, radius_km: String(s.radius_km),
    pace: String(s.pace) });
  const [message, setMessage] = useState("");
  return (
    <details className="deck-settings" open={deck.needs_area}>
      <summary>Zona e ritmo{deck.area ? `: ${deck.area.municipality}, ${s.radius_km} km, ${s.pace} al giorno` : ": manca la zona"}</summary>
      <form className="form" onSubmit={async (event) => {
        event.preventDefault();
        try {
          await api("/api/crm/deck/settings", { body: { municipality: form.municipality, province: form.province,
            radius_km: Number(form.radius_km), pace: Number(form.pace) } });
          setMessage("Salvato.");
          onSaved();
        } catch (e) {
          setMessage((e as Error).message);
        }
      }}>
        <div className="form-row">
          <label>Comune<input className="field" value={form.municipality} placeholder="es. Oderzo"
            onChange={(e) => setForm({ ...form, municipality: e.target.value })} /></label>
          <label>Provincia<input className="field" value={form.province} placeholder="TV" maxLength={2}
            onChange={(e) => setForm({ ...form, province: e.target.value })} /></label>
        </div>
        <div className="form-row">
          <label>Raggio di ogni giro (km)<input className="field" type="number" min={1} max={200} value={form.radius_km}
            onChange={(e) => setForm({ ...form, radius_km: e.target.value })} /></label>
          <label>Al giorno (feriale)<input className="field" type="number" min={1} max={50} value={form.pace}
            onChange={(e) => setForm({ ...form, pace: e.target.value })} /></label>
        </div>
        <p className="note">Prima i locali senza sito nel raggio, poi gli altri, poi il giro successivo verso l&apos;esterno.
          Ogni follow finisce dopo {deck.counts.window_days} giorni, salvo clienti e Tieni.</p>
        <div className="form-actions"><button className="btn primary" type="submit">Salva</button>
          {message ? <span className="muted">{message}</span> : null}</div>
      </form>
    </details>
  );
}

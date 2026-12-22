# B2B prospecting: the privacy gate (draft, awaiting the controller's signature)

Drafted 2026-12-11 for `PRIVACY.md` → "Second purpose, B2B prospecting", release-gate
items 1–4. **Not in force until the owner says yes**: his yes signs the assessment (§1),
approves the notice (§2) for publication, and records the processors (§3). Then
`PRIVACY.md`'s "not yet cleared" lines change to "cleared on <date>", and this file is
the signed record. Answers come from the sources cited. No external advisor was used.

The line it covers is Pomami's prospecting, as the marketing plan sets it out
(`../marketing/docs/plans/factory.md`, *Decisions*: "Reaching restaurants on their own
pages" and the letters; `PROCESS.md` → "Online lead CRM"):

- **The Facebook line.** restaurant-finder holds each venue's public Facebook page and
  Instagram account address (`PROCESS.md` → "Social pages"). A short daily list in the
  CRM shows him 10 venues each weekday (20 after two weeks). By hand, as the **Pomami**
  page, he follows the venue's page, and while the embed allows it likes a recent post.
  Each follow is logged on the venue with its date. After **60 days** the same list asks
  him to unfollow it, unless the venue became a customer or he chose to keep it. An
  unfollowed venue never comes back on the list. Never more than 1,000 follows at once.
  No comments and no messages.
- **Letters.** A paper letter to the venue's business address, showing the venue its
  own site already built by Pomami.
- **Visits.** He visits the venue in person and leaves a card.

## Controller

- Controller: **Trelua ApS**, CVR 46886410, Amagerfælledvej 118, 2300 Copenhagen,
  Denmark (as on pomami.com, `../pomami-website/lib/site-resources.ts`).
- Privacy contact: **info@pomami.com** (the same address as Pomami's privacy notice).
- EU representative: not applicable. The controller is established in the EU (GDPR
  Art. 27 applies only to controllers outside the Union).
- DPO: not required. Art. 37(1) asks for one only where the core activity is
  large-scale regular and systematic monitoring, or large-scale special-category data.
  Following a page and sending letters to businesses is neither.
- Lead supervisory authority: Datatilsynet (Denmark), under Art. 56. A person can also
  complain to the Garante in Italy (Art. 77).
- Process owner: the owner of Trelua ApS.

## Whose data this is

Most venues are companies (S.r.l., S.n.c., S.a.s.). Data about a legal person is not
personal data (GDPR Recital 14). Many venues are *ditte individuali*, though: the
business name, the page and the address can identify the person who runs it, and for
them the GDPR applies in full. In the CRM the two can't be told apart reliably, so
**every venue is treated as if it were a sole trader**. That is the assumption this
assessment is made under.

Data in this line: the venue's name, category, business address and phone (already in
the national map); the address of its public Facebook page and Instagram account, with
where it came from; and the CRM's own record of what was done and when (followed,
unfollowed, kept, skipped, "not their page", letter sent, visited). The line uses no
special-category data, no personal profiles, no private contact details, no data about
guests, and no tracking of what a venue posts.

## §1 Legitimate-interests assessment (Art. 6(1)(f))

The method is the three-step test of EDPB Guidelines 1/2024 on processing based on
Art. 6(1)(f) GDPR: the interest pursued, the necessity of the processing for it, and the
balance against the person's interests, rights and reasonable expectations.

**1. Legitimate interest.** Trelua offers Pomami, software for restaurants, to
restaurants. It wants them to learn that Pomami exists. Recital 47 says direct marketing
"may be regarded as carried out for a legitimate interest". The Court of Justice
confirmed that a purely commercial interest can be a legitimate interest, if it is
lawful (C‑621/22, *Koninklijke Nederlandse Lawn Tennisbond*, 4 October 2024). This
interest is lawful, real and present.

**2. Necessity.**
- A restaurant can only be reached where it is: at its address, at its door, on its
  public page. Keeping the address of that page is the least data that lets Pomami
  follow it. Nothing is inferred and nothing is enriched.
- Less intrusive alternatives were weighed. Email and SMS need prior consent (Codice
  privacy art. 130(1)–(2)), so they are excluded. Paid ads need a profile of the
  audience, which is more intrusive. Doing nothing does not reach the audience. Following
  a page creates no profile of the person and sends them no message.
- Minimisation. Only business pages are kept (a personal profile is not a venue's page
  and is not kept on purpose). Each follow lasts 60 days. At most 1,000 run at once, and
  20 are added a day.

**3. Balancing.**
- *Reasonable expectations* (Recital 47; EDPB Guidelines 1/2024; C‑252/21 *Meta
  Platforms*, 4 July 2023, on what users can expect). A business page exists to be found
  and followed. Its owner publishes it so that people and other businesses will follow
  it. A follow or a like from a software supplier is the ordinary use of a public
  business page. A letter or a visit to a restaurant's business address from a supplier
  is ordinary commercial life in Italy.
- *Impact.* One notification from Facebook that Pomami follows the page. Nothing to
  answer, nothing to pay, no profile and no automated decision (Art. 22 does not apply).
  The follow ends by itself after 60 days. The worst case is mild annoyance.
- *Who.* Adults acting in their trade. No minors and no vulnerable groups.
- *Safeguards.*
  - Every follow is made by hand, at a modest pace, with no bots and no automation on
    Meta's platforms.
  - No comments or messages.
  - The 60-day end, and no re-follow.
  - **Do not contact** blocks every channel at once.
  - An objection is honoured at once, without question (Art. 21(2)–(3)). The page is
    unfollowed and the venue is set to *Do not contact*.
  - The notice (§2) is published and linked from the Pomami page and from every letter.
  - The CRM is private behind Google sign-in. The data is not sold or shared.
  - Retention is bounded (below).

**Conclusion.** The interest is legitimate. The processing is necessary for it and
limited to it. With these safeguards, the interests and rights of the people behind the
venues do not override it. Art. 6(1)(f) applies to the Facebook line, to the letters and
to the visits.

**Channel rules that still bind** (`PRIVACY.md`):
- No marketing email, SMS or automated calls without consent (Codice privacy
  art. 130(1)–(2), which the Garante applies to legal persons too).
- Phone calls by an operator only after a check of the Registro pubblico delle
  opposizioni (art. 130(3-bis); D.P.R. 178/2010 as amended by D.P.R. 26/2022).
- Letters and visits are "other means", allowed under GDPR Arts. 6 and 7 (Codice privacy
  art. 130(3)).
- Following a page is not an electronic message sent to the venue. The notification is
  Facebook's, so art. 130 does not apply to it. Residual risk: an authority could read a
  like as a message. The pace, the 60-day end and no comments keep any such reading to a
  trivial footprint.

**Retention.**
- Page addresses are replaced at every sync from the sources and deleted when the
  source drops them.
- Follow and unfollow records are kept like the rest of the CRM's activity: 24 months
  after the last activity with a venue that never became a customer, or 12 months after
  it is set to lost or *Do not contact*. A *Do not contact* flag is kept as long as the
  venue is in the national map, because it is the objection's only safeguard
  (Art. 17(3)(e) and Art. 21: keeping what is needed to respect the objection).

**Review.** Again after the first 50 venues of the Facebook line, if a complaint
arrives, and at the latest on 2027-12-11.

Signed: ____________________ (Trelua ApS), date ______

## §2 The Art. 14 notice (Italian), and where it is published

Art. 14 applies because the data does not come from the person. It comes from Overture
Maps, OpenStreetMap and the venue's own public pages. Where the notice is given:

- **Letters.** In the letter itself, at the first communication (Art. 14(3)(b)). One
  line and the link: "Come abbiamo trovato il vostro locale e come opporvi:
  pomami.com/privacy-locali".
- **Visits.** The card left at the venue carries the same line.
- **The Facebook line.** Telling each of up to 150,000 venues by post that their public
  page's address sits in a list would cost far more than the follow itself affects them.
  That is the "disproportionate effort" case of Art. 14(5)(b), weighed as the Art. 29
  Working Party's transparency guidelines (WP260 rev.01, endorsed by the EDPB)
  ask. Its required "appropriate measures" are these:
  - the notice is public at the address below;
  - it is linked from the Pomami Facebook page's information section, which is where a
    venue that gets the notification looks first;
  - the record of this reasoning is this file.
- **Publication.** A static page on the public website, at `pomami.com/privacy-locali`
  (in `../pomami-website`, a change of its own after his yes). It is also linked from
  Pomami's existing privacy notice.

The text, to publish as it stands once approved:

> **Informativa per i locali che contattiamo (art. 14 GDPR)**
>
> **Chi siamo.** Titolare del trattamento è Trelua ApS, CVR 46886410, Amagerfælledvej 118,
> 2300 Copenaghen, Danimarca, che offre Pomami, il software per menu, sito e
> prenotazioni dei ristoranti. Contatto: info@pomami.com.
>
> **Perché vi contattiamo.** Presentiamo Pomami ai ristoranti, bar e pizzerie italiani: con
> una lettera, con una visita, oppure seguendo la pagina Facebook o Instagram del locale
> come Pomami e mettendo «Mi piace» a un post. Non inviamo email, SMS né messaggi
> senza il vostro consenso.
>
> **Quali dati e da dove.** Il nome del locale, la categoria, l'indirizzo e il telefono
> dell'attività, l'indirizzo della sua pagina Facebook o del profilo Instagram, presi da
> fonti pubbliche: Overture Maps Foundation (licenza CDLA Permissive 2.0),
> OpenStreetMap (© OpenStreetMap contributors, ODbL) e il sito o le pagine del locale.
> Teniamo anche la nota di quello che abbiamo fatto e quando (per esempio: pagina seguita
> il 12 gennaio, lettera inviata). Nessun dato personale privato, nessun dato dei
> vostri clienti.
>
> **Base giuridica.** Il nostro legittimo interesse a far conoscere Pomami ai ristoranti
> (art. 6, par. 1, lett. f, GDPR). Abbiamo valutato che non prevale sui vostri diritti:
> sono dati pubblici dell'attività, usati in modo leggero e per poco tempo.
>
> **Quanto li teniamo.** Smettiamo di seguire la vostra pagina dopo 60 giorni e non la
> seguiamo più. Le note dei contatti si cancellano 24 mesi dopo l'ultimo contatto (12 mesi
> se ci avete chiesto di non contattarvi). La richiesta di non essere contattati la
> teniamo finché il locale è nei nostri elenchi, per poterla rispettare.
>
> **A chi li affidiamo.** Ai fornitori che ospitano i nostri sistemi, come responsabili
> del trattamento: Vercel Inc. (hosting) e Neon/Databricks (database, nell'UE a
> Francoforte). Vercel ha sede negli Stati Uniti e aderisce all'EU‑U.S. Data Privacy
> Framework, riconosciuto adeguato dalla Commissione europea. Per Databricks valgono
> anche le clausole contrattuali standard della Commissione. Non vendiamo né cediamo i
> dati a nessuno.
>
> **I vostri diritti.** Potete chiederci di accedere ai dati, correggerli, cancellarli o
> limitarne l'uso. Potete **opporvi in qualsiasi momento**, senza motivo: scrivete a
> info@pomami.com o rispondete alla lettera. Smettiamo subito di seguire la vostra pagina
> e non vi contattiamo più. Nessuna decisione automatizzata. Potete fare reclamo al
> Garante per la protezione dei dati personali (garanteprivacy.it) o al Datatilsynet
> danese (datatilsynet.dk).
>
> Aggiornata il [data di pubblicazione].

## §3 Processors (Art. 28) and transfers (Chapter V)

| Processor | What it does here | Location | Contract | Transfer safeguard |
|---|---|---|---|---|
| Vercel Inc. | Hosts the CRM (`restaurants.trelua.com`, functions in `fra1`, Frankfurt) and keeps its request logs | Functions in the EU; company in the US | Vercel's DPA, part of its terms for the team `trelua` (Pro since 2026-11-14) | EU‑U.S. Data Privacy Framework (Commission adequacy decision of 10 July 2023, C(2023) 4745), as Pomami's own notice already records |
| Neon, LLC (Databricks, Inc.) | The CRM's Postgres database: map snapshot, venue details, social links, pipeline, contacts | AWS eu-central-1 (Frankfurt) | Neon's Data Processing schedule, accepted by using the service (neon.com/dpa, updated 2026-10-14), which brings in Databricks' DPA and data transfer addendum | Databricks' privacy notice states EU‑U.S. DPF participation. Its data transfer addendum also carries the Commission's standard contractual clauses (Decision (EU) 2021/914). Data at rest stays in the EU |
| Google (sign-in only) | Google OAuth for the operator's account. It receives no venue data | US | Google's terms | Already in Pomami's notice (DPF) |

Already recorded in `PRIVACY.md` and not part of this line: OpenRouter and the model
providers (website verification only; no prospecting data is sent).

- Access: the operator only (`AUTH_OWNER_EMAILS`), checked on every request.
- Breach contact: info@pomami.com. The steps are in `PRIVACY.md` → "Security and
  incidents" (72 hours, Art. 33).
- Check at signing: Databricks, Inc.'s active entry on the official list at
  dataprivacyframework.gov. The SCCs cover the transfer either way.

## Sources

- GDPR, Regulation (EU) 2016/679: Arts. 6(1)(f), 14, 17, 21, 22, 27, 28, 30, 33, 37,
  56, 77 and Recitals 14 and 47. <https://eur-lex.europa.eu/eli/reg/2016/679/oj>
- EDPB, Guidelines 1/2024 on processing of personal data based on Article 6(1)(f) GDPR.
  <https://www.edpb.europa.eu/our-work-tools/documents/public-consultations/2024/guidelines-12024-processing-personal-data-based_en>
- Art. 29 Working Party, Guidelines on transparency under Regulation 2016/679 (WP260
  rev.01), endorsed by the EDPB.
  <https://ec.europa.eu/newsroom/article29/items/622227>
- CJEU C‑621/22, *Koninklijke Nederlandse Lawn Tennisbond*, 4 October 2024.
  <https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62022CJ0621>
- CJEU C‑252/21, *Meta Platforms v Bundeskartellamt*, 4 July 2023.
  <https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62021CJ0252>
- Codice in materia di protezione dei dati personali (D.Lgs. 196/2003, as amended by
  D.Lgs. 101/2018), art. 130.
  <https://www.garanteprivacy.it/codice>
- Garante, Linee guida in materia di attività promozionale e contrasto allo spam,
  4 July 2013 (doc. web 2542348).
  <https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/2542348>
- Commission Implementing Decision (EU) 2021/914 (standard contractual clauses).
  <https://eur-lex.europa.eu/eli/dec_impl/2021/914/oj>
- Commission adequacy decision for the EU‑U.S. Data Privacy Framework, 10 July 2023.
  <https://commission.europa.eu/document/fa09cbad-dd7d-4684-ae60-be03fcb0fddf_en>
- Neon Data Processing schedule: <https://neon.com/dpa>. Databricks data transfer
  addendum: <https://www.databricks.com/legal/data-transfer-addendum>. Databricks DPF
  statement: <https://www.databricks.com/legal/dpf>

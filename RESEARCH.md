# Real Vehicle Data: DTCs, Specs, Recalls & Deep Repair — Source Research

**Scope:** US (NHTSA) + EU, with **Renault and Peugeot prioritised** (French OEMs).
**Date:** 2026-12-15. Everything marked ✅ was called live during this research (via Playwright MCP); ❌/⚠️ marks paywalled, restricted, or unverified items.

---

## 1. Executive summary (what you can actually get)

| Layer | Verdict | Best real source | Cost / access |
|---|---|---|---|
| **US recalls + complaints** | ✅ Open JSON API, no key | NHTSA `api.nhtsa.gov` | Free |
| **US VIN decode / specs** | ✅ Open JSON API, no key | NHTSA vPIC `vpic.nhtsa.dot.gov` | Free |
| **Renault / Peugeot recall campaigns (FR)** | ✅ Open data API (Opendatasoft v2.1) | `data.economie.gouv.fr` — **RappelConso V2** (mirrors Safety Gate / RAPEX vehicle alerts) | Free, no key |
| **EU consumer-product alerts (incl. some vehicles)** | ⚠️ Undocumented internal JSON API | `ec.europa.eu/safety-gate-alerts/public/api/...` | Free but not a published contract; terms apply |
| **OEM VIN recall checker** | ⚠️ Web form only (no public API) | `renault.fr/rappel-renault.html` (VIN form), `peugeot.fr/tools/campagnes-de-rappel.html` (Stellantis widget) | Playwright automation only; ToS review needed |
| **Renault / Peugeot specs (FR market)** | ✅ Open data API | ADEME **Car Labelling** (`data.ademe.fr` Data-Fair API) — 384 Renault / ~Peugeot rows, 55 fields (CO₂, power, gearbox, mass, price…) | Free, no key |
| **UK recalls** | ⚠️ No public read API | DVSA recalls API is **write-only for manufacturers**; public checkers on `gov.uk`; MOT History API is read-only but keyed and has no recall fields | Keyed / Playwright |
| **DTC definitions (P/C/B/U)** | ✅ Open datasets exist | `github.com/Wal33D/dtc-database` (28,220 codes, SAE J2012 generic + OEM-specific), `obdb`, HF dataset | Free (check licence) |
| **DTC → system / severity / safety flag** | ❌ No authoritative open API | Derive heuristically from code family + OEM description; commercial DTC APIs exist | Paid |
| **Placement: fuse/relay layouts, component locations, owner-level how-to** | ✅ Free official OEM owner's manuals | Renault **user-manual.renault.com** (search by model, plate or **VIN**) and Peugeot **APddb** eGuides (`public.servicebox.peugeot.com/APddb/`) | Free; Playwright / PDF indexing |
| **Repair guides (step-by-step DIY)** | ⚠️ Third-party only; quality varies | Auto-doc club, Scegliauto tutorials, YouTube (official Data API), StartMyCar / car-box.info / fuseandrelay.com for fuse maps | Free; link-out or ToS review — do not rehost |
| **Deep repair: wiring diagrams, torque specs, full OEM procedures** | ❌ Blocked & licensed | Renault **ASOS / New Dialogys**, Stellantis **Service Box**, **TecDoc/TecAlliance**, **HaynesPro** (Infopro), **Autodata**, **ALLDATA**, **Mitchell 1**, **RTA** | Licence / partner only |

**Bottom line:** everything for *codes, specs, recalls and complaints* can be assembled from free public APIs today. *Deep repair data* must be licensed from OEMs/aggregators — do not build a scraper for it.

---

## 2. United States — NHTSA (all free, no API key)

### 2.1 VIN decode & vehicle specifications — vPIC ✅
- Base: `https://vpic.nhtsa.dot.gov/api/vehicles/`
- Verified live:
  - `GET /DecodeVinValues/{VIN}?format=json` → HTTP 200, flat result with ~140 keys (`Make`, `Model`, `ModelYear`, `BodyClass`, `DisplacementL`, `EngineHP`, `FuelTypePrimary`, `ElectrificationLevel`, `PlantCountry`, `ABS`, `AirBagLoc*`, `BatteryKWh`, …). Missing values come back as `""`; the `AdditionalErrorText` / `ErrorCode` fields explain failures.
  - `GET /GetWMIsForManufacturer/{make}?format=json`, `GetModelsForMakeYear/make/{make}/modelyear/{year}?format=json`, `GetVehicleVariableList`, `DecodeVinValuesExtended/{VIN}` (returns data type + source per field).
- Coverage caveat for Renault/Peugeot: vPIC decodes EU VINs only partially (WMI is recognised; engine/trim/fuel details are often blank). **Use it as a fallback, not the primary spec source for EU cars.**

### 2.2 Recalls ✅
- `GET https://api.nhtsa.gov/recalls/recallsByVehicle?make=honda&model=accord&modelYear=2018` → HTTP 200, 6 campaigns.
- Fields per campaign: `Manufacturer`, `NHTSACampaignNumber`, `ReportReceivedDate`, `Component`, `Summary`, `Consequence`, `Remedy`, `parkIt`, `parkOutSide`, `overTheAirUpdate`, `Note`, `ModelYear`, `Make`, `Model`.
- Also `GET https://api.nhtsa.gov/products/vehicle/makes?modelYear=2020&issueType=r` ✅ (333 makes for 2020), `.../models?make=...&modelYear=...&issueType=r`, `.../years?make=&model=&issueType=r`.
- Flat-file bulk source (full history, not tried live): `https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL.zip` and friends under `static.nhtsa.gov/odi/ffdd/` (RCL = recalls, COMPLAINTS, TSBS, INV).

### 2.3 Complaints ✅ (and consumer complaints)
- `GET https://api.nhtsa.gov/complaints/complaintsByVehicle?make=honda&model=accord&modelYear=2018` → HTTP 200, 1,917 complaints (~1.9 MB payload — paginate/stream and cache).
- Fields: `odiNumber`, `manufacturer`, `crash`, `fire`, `numberOfInjuries`, `numberOfDeaths`, `dateOfIncident`, `dateComplaintFiled`, `vin`, `components` (comma-separated), `summary`.

### 2.4 Other NHTSA surfaces (not tested live)
- Safety ratings: `https://api.nhtsa.gov/SafetyRatings/...`
- Manufacturer communications / TSBs and investigations: flat files under `static.nhtsa.gov/odi/ffdd/` (e.g. `FLAT_TSBS`, `FLAT_INV`).
- Fuel economy / EPA: `https://www.fueleconomy.gov/ws/rest/vehicle/menu/make?year=2020` → returned **HTTP 503 (site under maintenance)** on 2026-12-15; it is a known keyless REST/XML service — retry later.

### 2.5 Sample payloads (trimmed, live)
```json
// recallsByVehicle — 1 item
{"Manufacturer":"Honda (American Honda Motor Co.)","NHTSACampaignNumber":"20V314000",
 "Component":"FUEL SYSTEM, GASOLINE:DELIVERY:FUEL PUMP",
 "Summary":"…low-pressure fuel pump inside the fuel tank may fail.",
 "Consequence":"If the fuel pump fails, the engine can stall while driving…",
 "Remedy":"Honda will notify owners and dealers will replace the fuel pump assembly…",
 "parkIt":false,"parkOutSide":false,"overTheAirUpdate":false}

// DecodeVinValues — selected keys
{"Make":"HONDA","Model":"Accord","ModelYear":"2003","BodyClass":"Coupe",
 "DisplacementL":"3.0","EngineHP":"240","FuelTypePrimary":"Gasoline",
 "AirBagLocFront":"1st Row (Driver and Passenger)", "PlantCountry":"UNITED STATES (USA)"}
```

---

## 3. European Union & France (Renault / Peugeot first)

### 3.1 RappelConso V2 — the best open API for Renault & Peugeot recalls ✅
France's DGCCRF publishes every consumer recall (including vehicle alerts notified via the EU Safety Gate / RAPEX) as open data on **data.economie.gouv.fr** (Opendatasoft). It is the practical way to get Renault/Peugeot recalls programmatically.

- Dataset: `rappelconso-v2-gtin-espaces` (19,477 records on 2026-12-15)
- Metadata: `GET https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces`
- Records: `GET https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records?limit=100&offset=0&where=...&order_by=date_publication%20desc&select=...`
- Export: `.../exports/json`, `.../exports/csv?use_labels=true` (also linked from data.gouv.fr dataset `rappelconso-v2-rappels-de-produits`, id `6749a95caeff040a717eb54a`).
- Auth: none. Quota: Opendatasoft default (generous; paginate with `limit`≤100, `offset`).
- **Vehicle category:** `categorie_produit = "automobiles et moyens de déplacement"`, `sous_categorie_produit = "automobiles, motos, scooters"`.
- **Brand counts (verified):** `marque_produit like "%RENAULT%"` → **85 records**; `like "%PEUGEOT%"` → **178 records**.
- Key fields: `libelle`, `marque_produit`, `modeles_ou_references`, `motif_rappel`, `risques_encourus`, `date_publication`, `categorie_produit`, `sous_categorie_produit`, `zone_geographique_de_vente`, `conduites_a_tenir_par_le_consommateur`, `modalites_de_compensation`, `lien_vers_la_fiche_rappel`, `lien_vers_la_liste_des_produits`, `numero_fiche`, `id`.
- **VIN ranges appear in free text!** Peugeot example: `"niv : vf3vnfc17ru359995 – vf3vpfc3xtu392451"` (`NIV` = *numéro d'identification du véhicule* = VIN). A regex over `modeles_ou_references` (`vf[0-9a-z]{14}` / `niv\s*:`) gives you VIN-range matching for some campaigns.

Live Renault / Peugeot samples:
```json
// RENAULT — published 2026-11-16
{"libelle":"voiture particulière","marque_produit":"renault",
 "modele":"(in modeles_ou_references) voiture particulière.",
 "motif_rappel":"…erreur d'assemblage dans la batterie de traction… mauvais contact électrique… risque d'incendie…",
 "risques_encourus":"incendie","sous_categorie_produit":"automobiles, motos, scooters",
 "lien_vers_la_fiche_rappel":"https://rappel.conso.gouv.fr/fiche-rappel/50087/rapex"}

// RENAULT AUSTRAL — published 2026-09-24
{"libelle":"austral voiture particulière","marque_produit":"renault",
 "motif_rappel":"l'unité de commande abs-esp peut avoir été mal programmée… le conducteur ne reçoive pas d'avertissement… ABS, ESP, AEB…",
 "risques_encourus":"blessures","lien_vers_la_fiche_rappel":"https://rappel.conso.gouv.fr/fiche-rappel/49886/rapex"}

// PEUGEOT 208 II — published 2023-03-03
{"libelle":"208 ii voiture de tourisme","marque_produit":"peugeot",
 "motif_rappel":"…dommages au harnais chauffage/ventilation/climatisation… la climatisation peut être activée automatiquement… incendie…",
 "risques_encourus":"incendie","lien_vers_la_fiche_rappel":"https://rappel.conso.gouv.fr/fiche-rappel/48267/rapex"}

// PEUGEOT Traveller / Expert — published 2026-11-12  (VIN range in text)
{"libelle":"traveller, expert fourgonnette / véhicule utilitaire léger","marque_produit":"peugeot",
 "modeles_ou_references":"… niv : vf3vnfc17ru359995 – vf3vpfc3xtu392451.",
 "motif_rappel":"le corps du démarreur peut entrer en contact avec le câble positif de la batterie… risque d'incendie.",
 "risques_encourus":"incendie"}
```
- Note: `rappel.conso.gouv.fr` itself showed "Site en maintenance" on 2026-12-15; the data platform (`data.economie.gouv.fr`) was fully up — **query the API, not the website.**
- The site also exposes brand/category browse URLs (`rappel.conso.gouv.fr/categorie/101` for automobiles, `/categorie/0/1/renault`) — useful only as a human deep-link.

### 3.2 EU Safety Gate (ex-RAPEX) — undocumented public JSON API ⚠️
The Commission's Safety Gate site is an Angular SPA whose data comes from JSON endpoints that are **not officially documented**:
- `GET  https://ec.europa.eu/safety-gate-alerts/public/api/languages` ✅
- `GET  .../public/api/country/list` ✅, `.../public/api/enum/list` ✅ (risk types, categories…), `.../public/api/translations/en` ✅
- `POST .../public/api/notification/carousel/?` with body `{"language":"en","page":"0"}` ✅ → paginated notification objects (`id`, `reference` e.g. `SR/03753/26`, `publicationDate`, `product`, `risk.riskType[].key`, `hasBeenUpdated`).
- Other paths discovered in the JS bundle (not all exercised): `/public/api/notification/{id}`, `/notification/mostRecent/`, `/notification/allId/`, `/webreport/notifications?…`, `/webreport/years/all`, `/webreport/reference/all`, `/public/api/country/list`.
- Caveats: 405 on wrong method (several are POST), no versioning, no SLA, no docs → treat as best-effort, cache aggressively, and prefer RappelConso for FR OEMs.
- Safety Gate is the consumer-product rapid alert system; **motor vehicles under type-approval (Reg. 2018/858) have their own national recall regimes**, yet France does notify vehicle campaigns to Safety Gate (hence `…/fiche-rappel/{id}/rapex` links and the "automobiles" category in RappelConso).
- Also useful: Safety Gate weekly email alerts (subscription endpoint exists under `/public/api/subscription/`), and the RAPEX/Safety Gate weekly reports (PDF/XLSX) published on the Commission site.

### 3.3 OEM recall checkers — Renault & Peugeot ⚠️ (Playwright only)
- **Renault:** `https://www.renault.fr/rappel-renault.html` ✅ live. Two-step VIN checker; the input is `#VinRequestForm__vinNumber`; the page explains that if the vehicle is concerned you contact a dealer (free repair). No public API — server-side VIN lookup behind the form. Markets have sibling pages (`renault.ch`, `renault.dz`, `renault.re`, etc.).
- **Peugeot:** `https://www.peugeot.fr/tools/campagnes-de-rappel.html` ✅ live (title "Campagne de Rappel Peugeot – Vérifiez 208, 3008 et Plus"). Stellantis-hosted VIN widget; prominently shows the **Takata airbag** campaign for ION models (Oct 2010–May 2017). Siblings: `citroen.fr/entretenir/campagnes-de-rappel.html`.
- These forms are the only VIN-level "is *my* car recalled?" answer for FR OEMs. Automating them requires a ToS review (form is meant for owners, GDPR notice on the page). Reasonable approach: Playwright, low rate, no PII storage, explicit user-triggered lookup only.
- Aggregators (third-party, unverified quality): `rappelsconstructeurs.fr/verification`, `quelct.fr/rappels/`.

### 3.4 Other EU national sources
| Source | Type | Status / notes |
|---|---|---|
| **UK DVSA Vehicle Recalls API** (`documentation.vehicle-recalls.api.gov.uk`, GitHub `dvsa/vehicle-recalls-api`) | **Write-side only** — manufacturers *send* recall data by API or SFTP ✅ (docs verified) | No public read API. Public answer = `gov.uk/check-vehicle-recall` (Playwright) and recall banners inside MOT History service. DVSA **MOT History API** is a separate keyed read API (`documentation.history.mot.api.gov.uk`, v1, OAuth2 key) — vehicle/test data, not recall records. |
| **Germany KBA** (`kba.de` recalls) | Web database, no open API | The `/DE/Themen/Typgenehmigung/Rueckruf/…` URL I tried returned 404 ❌; browse from kba.de search. Scraping not advised. |
| **EU type-approval / emissions** | EEA CO₂ monitoring dataset, EU car registrations | Official aggregate/fine-grained CO₂ data; per-vehicle specs are better from ADEME (FR) or TecDoc (licensed). |
| **France `rappel.conso.gouv.fr` HTML** | Human portal | Under maintenance on the test date; redundant with the ODS API. |

### 3.5 Renault / Peugeot specifications & fuel/emissions — ADEME Car Labelling ✅
The best free per-version spec source for the French market (covers Renault, Dacia, Alpine, Peugeot, Citroën, DS — `Marque` and `Groupe` fields exist: `RENAULT`, `VGF`, `STELLANTIS`).

- Dataset id: `ademe-car-labelling` (3,604 rows, **55 fields**).
- Search/catalog: `GET https://data.ademe.fr/data-fair/api/v1/datasets?q=car%20labelling`
- Rows: `GET https://data.ademe.fr/data-fair/api/v1/datasets/ademe-car-labelling/lines?size=100&q=Marque%3A%22RENAULT%22&q_mode=complete&after=<cursor>`
  - `q_mode` accepts `simple | complete | and | adapt` (not `standard`; error message confirmed).
  - **384 Renault rows** ✅; Peugeot query with the same `q_mode=complete` syntax returns its subset (the bare search API reported the full dataset at 3,604 rows).
- Verified fields: `Marque`, `Modèle`, `Libellé_modèle`, `Description_Commerciale`, `Gamme`, `Groupe`, `Energie` (`ESSENCE`, `GAZOLE`, `ESS+ELEC HNR`, `ELECTRIC`, `ESS+G.P.L.`, `SUPERETHANOL`, …), `Carrosserie`, `Cylindrée` (cm³), `Puissance_maximale`, `Puissance_fiscale`, `Type_de_boite` (`AUTOMATIQUE`/…), `Nombre_rapports`, `Poids_à_vide`, `Masse_OM_Min/Max`, `CO2_vitesse_mixte_Min/Max`, `CO2_*` per speed profile (basse/moyenne/haute/T-haute), `Conso_*_Min/Max` (l/100 km), `Essai_CO2_type_1`, `Essai_Nox`, `Essai_particules`, `Essai_HC`, `Prix_véhicule`, `Bonus-Malus` / `Barème_Bonus-Malus`, `Rapport_poids-puissance`.
- Sample (Renault, KANGOO): `Energie=ESSENCE`, `Cylindrée=1332`, `Puissance_fiscale=7`, `Type_de_boite=AUTOMATIQUE`, `Poids_à_vide≈`, `CO2_vitesse_mixte_Min=150.86`, `Conso_vitesse_mixte_Min=6.656`, `Groupe=RENAULT`.
- Caveat: **no VIN column** — matching is by make + model + commercial description (+ year isn't a first-class field; `Description_Commerciale` encodes it). For VIN→exact engine/trim you need a licensed decoder (TecDoc, OEM, or a commercial VIN API).

### 3.6 Renault / Peugeot VIN patterns & decoders
- WMI prefixes commonly seen: **`VF1` = Renault**, **`VF3` = Peugeot**, **`VF7` = Citroën**, `VR1` = DS, `UU1` = Dacia (verify each against the vPIC WMI list / manufacturer docs). The Peugeot Traveller/Expert sample confirms `VF3…` NIV ranges live in RappelConso.
- Free/cheap EU-capable VIN decoders: NHTSA vPIC (partial for EU), **vindecoder.eu** (free tier, keyed), **TecDoc VIN lookup** (licensed), commercial: DataOne/Chrome/Vincue/AutoDNA. ⚠️ Not tested live.

---

## 4. DTC layer (P / C / B / U codes)

### 4.1 What open data exists
| Source | Content | Notes |
|---|---|---|
| **`github.com/Wal33D/dtc-database`** ✅ | **28,220+ codes**: 9,415 generic SAE J2012 + 18,805 manufacturer-specific across 33+ brands; SQLite + Python/Java/TS/Android wrappers | Zero dependencies; check repo `LICENSE` before redistribution. |
| `github.com/obdb` | Open OBD-II database projects / code lists | Community-maintained. |
| `huggingface.co/datasets/Epitech/obd-codes-fine-tune` | Curated OBD code list for fine-tuning | Licence on dataset card. |
| `cardatabases.com/dtc` | 65,000 codes + causes/symptoms (commercial site) | Scraping likely against ToS — treat as a paid product. |
| **SAE J2012 / ISO 15031-6** | The normative definitions (generic P/C/B/U ranges) | The standard itself is **paid**; generic tables are widely reproduced. |

### 4.2 Renault vs Peugeot code conventions (domain nuance)
- **Renault** ECUs report **`DFxxx`** fault codes in Renault's CLIP diagnostic tool (`DF001`, `DF002`…), with a French description; the same ECU also stores standard **P-codes**. Mapping DF ↔ P is partial and lives in proprietary Renault documentation (Dialogys/ASOS) or in scattered repair-forum lists. No authoritative open table — build your own curated mapping table and flag it as best-effort.
- **Peugeot / Citroën (PSA → Stellantis)** mostly report standard **P/C/B/U** codes (read with DiagBox/PP2000), plus PSA-proprietary extended codes for specific ECUs. DiagBox content is dealer software — not licensed for redistribution.
- Generic decoding gives you the *system family* (P0xxx powertrain, P1xxx manufacturer-specific powertrain, P2xxx generic powertrain, P3xxx powertrain/EV, C chassis, B body, U network) but **not severity**. Severity/safety flags must be modelled by you (e.g. rule table: airbag/ABSand brake codes = safety-critical; EV battery isolation = fire risk) and validated per OEM.

### 4.3 Severity / safety flags
There is no free authoritative "severity" feed. Options: (a) in-house rules over component family + description; (b) licensed DTC products (e.g. DTC Solutions, CARDB, Identifix) that attach causes/symptoms/labour. Recommend (a) now, (b) only if customers pay for it.

---

## 5. Deep repair data — licensed only (do NOT scrape)

| Provider | What it has | Access model | Verification |
|---|---|---|---|
| **Renault ASOS** (`asos.renault.com`) + **New Dialogys** (`newdialogys.renault.com`) | Renault OEM workshop docs, wiring, repair procedures, parts | Subscription (after-sales offer) for professionals | Both domains resolve in search; login-walled |
| **Stellantis / Peugeot Service Box** (`public.servicebox.peugeot.com`, `servicebox.peugeot.com`) | Peugeot/Citroën OEM procedures, parts, wiring; PDF price list `…/cgv/AP/DOCTECH_ctc_en.pdf` | Paid subscription tiers | Public site + price-list PDF found; login-walled |
| **HaynesPro** (now **Infopro Digital Automotive**, `haynespro.com` → `infopro-digital-automotive.com/haynespro/`) | Workshop repair data for independents (EU strong) | Licence/API partnership | Verified redirect & product page |
| **TecDoc / TecAlliance** (`tecalliance.net`) | Parts + **VIN→vehicle specs** + repair info across EU makes incl. Renault/Peugeot | Commercial data licence | Verified live |
| **Autodata**, **Bosch ESI[tronic]**, **Vivid WorkshopData**, **Delphi** | EU workshop data, timing/torque/wiring | Commercial licence | — |
| **RTA — Revue Technique Automobile** (France) | French-market repair manuals, Renault/Peugeot | Publisher licence | — |
| **ALLDATA** (AutoZone), **Mitchell 1 / ProDemand**, **Identifix** | US OEM procedures, wiring diagrams, TSBs | Subscription / API partner | — |

These portals use login walls + anti-bot + contractual terms. Correct path: **commercial agreement / API partnership**, not crawling.

---

## 5A. Placement & repair guides (component locations, fuse/relay maps, how-to)

**Yes — placement IS obtainable for free from the OEMs' own owner's manuals. Full repair guides are not; those are third-party or licensed.**

### 5A.1 Official OEM owner's manuals — free, verified ✅
Both French OEMs publish complete owner's manuals free, and they contain exactly the "where is it / how do I" content: **fuse box & relay locations with assignment tables, component placement** (battery, cabin/air filter, bulbs, fluids, jacking points, towing eye), warning-lamp meanings, and maintenance schedules. They do **not** contain torque specs or wiring diagrams — only owner-level placement.

| OEM | Portal | Access | Live check |
|---|---|---|---|
| **Renault** | `https://www.user-manual.renault.com/fr` (+ `/fr/notices`, ~40 languages) | Search by **model**, **registration plate**, or **VIN**; per-model sections e.g. `https://www.user-manual.renault.com/fr/renault-clio/entretien`; HTML pages + downloadable PDF notices | ✅ home page, search modes and section URLs verified |
| **Peugeot** | `https://public.servicebox.peugeot.com/APddb/index.html` — "INFOTEC / Service Box Peugeot — Guides d'utilisation" | Pick model (107/108/208/208-II/2008/3008/308/408/5008/508/Boxer/Expert-Traveller/Partner/Rifter/ION/RCZ…) → HTML eGuide + PDF, e.g. `…/APddb/modeles/208.p2/eGuide_p21_ed01-20/pdfs/9999_9999_401_fr-FR.pdf` | ✅ index and model list verified (page footer: INFOTEC 2026-10-13, v551) |

Suggested pipeline: Playwright → resolve model/year page → index section anchors → store text + PDF (`pdf-parse`) → build **placement cards**: `{ vehicle, component, locationText, diagramRef, sourceUrl, manualEdition }`. The Renault portal's VIN search even lets you pick the right manual edition for a VIN.

### 5A.2 Third-party placement & guides (verified links, link-out only ⚠️)
| Source | Covers | Example URL | Notes |
|---|---|---|---|
| **StartMyCar — fuse box** | Make/model/year fuse + relay diagrams | `https://www.startmycar.com/renault/clio/info/fusebox/2019/clio-v` | Free HTML; ToS review before storing content |
| **car-box.info** | Peugeot 208 (P21) 2019–2024; Renault Clio 5 (BF) 2019–2026 | `https://car-box.info/peugeot/200-series/208-p21-2019-2024.html`, `https://car-box.info/renault/clio/5-bf-2019-2024.html` | Fuse/relay diagrams + assignment |
| **fuseandrelay.com** | Peugeot 208 (2019–2024) etc. | `https://fuseandrelay.com/peugeot/208-2g.html` | Same class |
| **bezpieczniki.net** | Renault Clio V (2019–2022) | `https://bezpieczniki.net/en/renault-clio-v-2019-2022-bezpieczniki-schemat/` | Same class |
| **Auto-doc club** | Maintenance sheets + repair guides per model | `https://club.auto-doc.fr/manuals/renault/clio/clio-v-bf` | Free, ad/affiliate-driven; step-by-step for common jobs |
| **Scegliauto** | FR video tutorials (e.g. Clio 5 cabin filter) | `https://www.scegliauto.com/fr/video/renault/tutorial/90788/` | Video walk-throughs |
| **YouTube** | Any job, any model | — | Use **official YouTube Data API** (keyed) with search + embed; do not scrape |
| **Revue Technique Automobile (RTA)** | FR-market manuals — has torque specs, wiring, full procedures | rta.fr / ETAI | **Paid** — the realistic "deep repair" option for Renault/Peugeot besides HaynesPro |

For full OEM procedures (torque values, wiring diagrams, dealer-level placement) the licensed list in §5 applies: Renault ASOS/Dialogys, Stellantis Service Box, TecDoc, HaynesPro, Autodata, ALLDATA, Mitchell 1, RTA.

### 5A.3 Product rules for "Placement / Guides" in the app
- Two tabs on each vehicle page: **Placement** (fuse/relay card with diagram + assignment table, component locations, bulbs, fluids, jacking points) and **Guides** (how-to cards).
- Every card carries a **source badge & licence**: `Officiel Renault`, `Officiel Peugeot`, `Tiers (lien)`, `Licence`. Never present third-party content as OEM.
- Normalised record: `Guide { vehicleId, kind: 'placement'|'repair', system, title, steps[], tools[], torqueSpecs[], diagrams[], source, sourceUrl, licence, confidence }`.
- For unlicensed third-party guides: store metadata (title, URL, thumbnail, short original summary) and **deep-link out**; don't rehost images/text. OEM manuals: can be indexed and quoted under the portal's terms — keep the source URL on every card.
- `torqueSpecs` and `wiringDiagrams` fields stay **null** until a licensed feed (RTA / HaynesPro / TecDoc / Service Box) is contracted — flag the gap in UI rather than inventing values.

---

## 5B. Torque values, wiring diagrams & full OEM procedures — free options vs paid (verified 2026-12-15)

**Short answer: there is no free/open-source authoritative source for torque values or wiring diagrams for Renault/Peugeot. The cheapest legal way to get them is the OEM's own time-based RMI access — just a few euros for a 1-hour pack.**

### Why time-based access exists (lever to negotiate / rely on)
EU type-approval rules (Reg. (EC) 715/2007, carried into Reg. (EU) 2018/858 Annex X for RMI) oblige manufacturers to give independent operators access to repair & maintenance information — **including wiring diagrams and technical specifications — through websites on a time-based fee basis** (hourly / daily / weekly / monthly / yearly). That is exactly what Renault and Stellantis sell below.

### OEM "by the hour" portals — verified live
| OEM | Portal | What you get | Access / price |
|---|---|---|---|
| **Renault** | `https://asos.renault.com/offers/documentation` — **ASOS → New Dialogys** | Official after-sales documentation: **repair manuals, technical bulletins, parts catalogues, electrical wiring diagrams** ("schémas électriques") | Account validated as a professional; **New Dialogys Work Packs: 1 hour / 1 day / 1 week / 1 month / 1 year** (prices shown on portal) ✅ page verified |
| **Peugeot / Stellantis** | `https://public.servicebox.peugeot.com/` — **Service Box Technical Documentation** (price list `…/cgv/AP/DOCTECH_ctc_en.pdf`, version Dec 2026) | Paid tier: **Time Scales & Methods** (labour times, repair methods, specific tools), **Wiring diagrams ("Schematics")**, diagnostic documentation, **TSBs**, spare parts catalogue. Free tier: user guides + product catalogue for professionals | Credit-card subscription, prices ex-tax: **1 h €9.50** · 24 h €34.70 · 1 week €142.45 · 1 month €502.20 (PC) / €351.50 (LCV) · 1 year €3,230 / €2,195.20. Spare parts catalogue alone €6.65/h … €190.15/yr ✅ PDF verified |

**Practical pattern:** treat these as a *lookup workflow* — the app tells the user "wiring/torque requires OEM access", deep-links to the right OEM portal, and the user (a licensed professional) buys a 1-hour or 24-hour pack. No scraping, no ToS breach, no pirated PDFs.

### Free / open-source alternatives (what they do and don't cover)
| Need | Free option | Covers | Gap |
|---|---|---|---|
| Component placement, fuse/relay maps, owner procedures | **OEM owner's manuals** (Renault `user-manual.renault.com`, Peugeot `APddb`) — see §5A | ✅ placement + how-to | ❌ no torque, ❌ no wiring diagrams |
| Exploded parts diagrams (part numbers + assembly order) | Stellantis free **product catalogue** (free tier of Service Box); aftermarket EPC: `catcar.info` (Renault/Peugeot), `7zap`, `partsouq` | Assembly layout, part numbers | ❌ no torque, ❌ no wiring; check each site's ToS |
| Step-by-step DIY guides / videos | `club.auto-doc.fr`, `scegliauto.com`, YouTube (Data API), owner forums/clubs | Common jobs (filters, brakes, bulbs) | Quality varies, no official torque; **link-out only** |
| Open-source diagnostics (read DTCs / live data — not repair data) | **PyRen** (Renault CLIP-compatible), **DDT4All** (Renault/Dacia), `python-OBD` | Fault codes, sensor data | ❌ no procedures, ❌ no torque |
| TSBs / manufacturer communications | NHTSA flat files (`static.nhtsa.gov/odi/ffdd/`, TSBS) | US-market OEM communications, free | US only — not Renault/Peugeot EU models |
| Torque values | — | — | ❌ **no authoritative free/open database**; scattered forum/YouTube values are unverified |
| Wiring diagrams | — | — | ❌ **none free**; PDFs circulating on forums are pirated OEM documents — do not use |

### Honest verdict
| Layer | Free? | Recommended route |
|---|---|---|
| Placement / owner-level how-to | ✅ Free | Crawl OEM owner's manuals (done — see `README.md`) |
| Step-by-step DIY guides | ⚠️ Free third-party | Link-out + YouTube Data API |
| Torque values | ❌ | OEM RMI hourly pack (Renault ASOS / Stellantis Service Box) or RTA / HaynesPro licence |
| Wiring diagrams | ❌ | Same — OEM RMI hourly pack (Renault Dialogys, Stellantis Service Box) or HaynesPro / RTA licence |
| Full OEM procedures | ❌ | Same |

If the product needs torque/wiring *inside* the app for many users, the realistic options are: (a) a redistribution licence from **HaynesPro (Infopro Digital Automotive)**, **RTA/ETAI** or **TecAlliance/TecDoc**, or (b) an OEM data agreement (Renault ASOS / Stellantis). Everything else is either unpaid scraping of paywalled portals or copyright infringement.

### 5B.1 What the local crawl already produced (2026-12-15)
Implemented in `crawler/crawl.ts` → MongoDB `vehicle_data` + `data/images/` (see `README.md`):
- **3 manuals** (Renault Clio 5 V 15/09/2025→16/03/2026 · 424 pp; Peugeot 208 II `ed10-26` · 312 pp; Peugeot 2008 II `ed10-26` · 296 pp), **531 topic pages**, **135 rendered PNGs** (45/manual).
- Renault manual publishes **full fuse/relay box placement pages** (e.g. Clio 5 pp. 377–381: fuse boxes A/B/C, pliers, assignment label) plus engine-bay and towing call-outs.
- **Peugeot caveat found in the manual:** its 208 manual gives engine-bay component placement (p. 256: 12 V battery, fuse box, air filter, oil filler/dipstick per engine type) but for **fuses it explicitly states replacement must be done only by a dealer/qualified workshop and gives no assignment table** — that gap is dealer-level (Service Box) only.

---

## 6. Recommended architecture (TypeScript / Node)

```
src/
  adapters/
    nhtsaVpic.ts        // VIN decode (US + fallback)
    nhtsaRecalls.ts     // recallsByVehicle + flat files
    nhtsaComplaints.ts  // paginated, cached
    rappelConso.ts      // Opendatasoft v2.1 (Renault/Peugeot priority, categorie=automobiles)
    safetyGate.ts       // POST carousel + notification detail (undocumented, best-effort)
    ademeCarLabelling.ts// specs by Marque/Modèle (cursor "after")
    oemRecallCheck.ts   // Playwright: renault.fr VIN form, peugeot.fr widget (user-triggered)
    renaultManual.ts    // user-manual.renault.com: model/plate/VIN → manual sections + PDF
    peugeotManual.ts    // public.servicebox.peugeot.com/APddb: eGuide HTML + PDF
    guidesThirdParty.ts // link-out metadata only (StartMyCar, car-box.info, auto-doc, Scegliauto, YouTube Data API)
    dtcDatabase.ts      // local SQLite/JSON from dtc-database
  domain/
    dtc.ts              // parse P/C/B/U, generic system family, DF-mapping table, severity rules
    vin.ts              // WMI prefix → make, VIN range matcher (NIV ranges in recall text)
    recall.ts           // normalised Recall {source, id, make, model, years, vinRange?, component, risk, remedy, url}
    spec.ts             // normalised Spec {make, model, trim, energy, displacement, power, gearbox, co2, mass, price}
  cache/                // HTTP cache + daily snapshots (recalls change slowly)
  jobs/                 // nightly sync: rappelConso, nhtsa flat files, ademe
  http/                 // undici/fetch wrapper: retries, ETag, rate limit
```

Design notes:
1. **Normalise to one model** (`Recall`, `Spec`, `Dtc`) at the adapter boundary; keep raw payload in `_raw`.
2. **RappelConso is the primary Renault/Peugeot recall feed**; Safety Gate is enrichment (reference `SR/xxxxx/yy`, risk type, product photos). Both are free; mirror into Postgres/SQLite.
3. **VIN-range extraction**: parse `niv\s*:?\s*(vf[0-9a-z]{14})` pairs out of RappelConso `modeles_ou_references`; ranges are model-year-encoded in the VIN (char 10). Validate against real VINs before surfacing.
4. **VIN→spec**: ADEME has no VIN; use vPIC for US and a licensed decoder (TecDoc or vindecoder.eu) for EU; join by make+model+description.
5. **Playwright only where unavoidable** — the two OEM VIN checkers. One request per user action, no bulk crawling, cache result per VIN for 24h; document the ToS position.
6. **DTC**: ship `dtc-database` as a build-time asset; generic codes decode offline; Renault `DF` codes go through a curated mapping table marked "unverified".
7. **Compliance**: NHTSA = US Gov public domain; RappelConso/ADEME = Licence Ouverte / Open Licence (attribution required); Safety Gate = Commission reuse policy (check per-endpoint); OEM checkers and repair portals = no redistribution without licence.

---

## 7. Gaps & next steps
- [ ] Confirm Peugeot row count in ADEME (`Marque:"PEUGEOT"`, `q_mode=complete`) and whether a model-year field is derivable from `Description_Commerciale`.
- [ ] Pull the full Renault + Peugeot recall sets (85 + 178) and count how many contain extractable VIN/NIV ranges.
- [ ] Check `Wal33D/dtc-database` LICENSE and whether it includes Renault **DF** codes or only P/C/B/U.
- [ ] Retry fueleconomy.gov (was 503) and decide if EPA data is needed beyond ADEME/NHTSA.
- [ ] Find the current KBA recall URL (the old path 404s).
- [ ] Get quotes / API docs from TecAlliance (TecDoc VIN + repair data) and HaynesPro/Infopro for EU deep-repair licensing; Renault ASOS and Stellantis Service Box pricing for OEM route.
- [ ] Legal review of automating the Renault/Peugeot VIN recall checkers.
- [ ] Prototype the placement-card extractor on one Renault Clio V manual (user-manual.renault.com) and one Peugeot 208 eGuide PDF: confirm fuse/relay tables and component locations parse cleanly.
- [ ] Check the Peugeot eGuide PDF index for all models/years and whether older editions remain available.
- [ ] Decide guide sourcing policy: OEM manuals only (safe) vs. linking third-party (StartMyCar, car-box.info, auto-doc, YouTube Data API) with ToS review.
- [ ] Get RTA / HaynesPro quote if `torqueSpecs` + wiring diagrams are required in v1.

---

## 8. Source list (quick reference)

| # | Source | Endpoint / URL | Key? | Live check |
|---|---|---|---|---|
| 1 | NHTSA vPIC VIN decode | `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/{VIN}?format=json` | No | ✅ 200 |
| 2 | NHTSA recalls | `https://api.nhtsa.gov/recalls/recallsByVehicle?make=&model=&modelYear=` | No | ✅ 200 |
| 3 | NHTSA complaints | `https://api.nhtsa.gov/complaints/complaintsByVehicle?make=&model=&modelYear=` | No | ✅ 200 (1.9 MB) |
| 4 | NHTSA makes list | `https://api.nhtsa.gov/products/vehicle/makes?modelYear=2020&issueType=r` | No | ✅ 200 (333) |
| 5 | NHTSA bulk flat files | `https://static.nhtsa.gov/odi/ffdd/` (`FLAT_RCL`, `FLAT_TSBS`, `FLAT_INV`, complaints) | No | not tried |
| 6 | fueleconomy.gov | `https://www.fueleconomy.gov/ws/rest/vehicle/menu/make?year=2020` | No | ⚠️ 503 maintenance |
| 7 | **RappelConso V2** (ODS) | `https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records` | No | ✅ 19,477 rows; R 85 / P 178 |
| 8 | RappelConso dataset page | `https://www.data.gouv.fr/api/1/datasets/?q=rappel+conso` → id `6749a95caeff040a717eb54a` | No | ✅ |
| 9 | Safety Gate internal API | `https://ec.europa.eu/safety-gate-alerts/public/api/notification/carousel/?` (POST `{"language":"en","page":"0"}`) | No | ✅ 200 (undocumented) |
| 10 | Safety Gate enums/countries | `…/public/api/enum/list`, `…/public/api/country/list`, `…/public/api/languages` | No | ✅ 200 |
| 11 | Renault VIN recall checker | `https://www.renault.fr/rappel-renault.html` (`#VinRequestForm__vinNumber`) | No | ✅ page (form) |
| 12 | Peugeot VIN recall checker | `https://www.peugeot.fr/tools/campagnes-de-rappel.html` | No | ✅ page (widget, Takata notice) |
| 13 | **ADEME Car Labelling** | `https://data.ademe.fr/data-fair/api/v1/datasets/ademe-car-labelling/lines?q=Marque%3A%22RENAULT%22&q_mode=complete` | No | ✅ 3,604 rows / 55 fields / 384 Renault |
| 14 | DVSA Vehicle Recalls API docs | `https://documentation.vehicle-recalls.api.gov.uk/` (write-side, manufacturers) | Yes (write) | ✅ docs |
| 15 | DVSA MOT History API docs | `https://documentation.history.mot.api.gov.uk/` | Yes | docs only |
| 16 | UK public recall checker | `https://www.gov.uk/check-vehicle-recall` | No | Playwright |
| 17 | KBA recalls (DE) | `https://www.kba.de` (search "Rückruf") | No | ❌ old URL 404 |
| 18 | DTC database | `https://github.com/Wal33D/dtc-database` (28,220+ codes / 33+ brands / SQLite) | No | ✅ repo |
| 19 | OBD code lists | `https://github.com/obdb`, HF `Epitech/obd-codes-fine-tune` | No | search hit |
| 20 | Renault ASOS / Dialogys | `https://asos.renault.com/`, `https://newdialogys.renault.com/` | Account | ✅ domains |
| 21 | Stellantis Service Box | `https://public.servicebox.peugeot.com/` (+ `DOCTECH_ctc_en.pdf` price list) | Subscription | ✅ domain/PDF hit |
| 22 | TecAlliance / TecDoc | `https://www.tecalliance.net/` | Licence | ✅ live |
| 23 | HaynesPro (Infopro) | `https://www.infopro-digital-automotive.com/haynespro/` | Licence | ✅ redirect |
| 24 | ALLDATA / Mitchell 1 / Autodata / RTA | vendor sites | Licence | not verified |
| 33 | **Torque Genie** (free torque sheets) | `https://torque-genie.pirug.fr/en/torque-specs/renault/`, `/peugeot/` | No | ✅ 200 — Renault 4 gen/35 values, Peugeot 6 gen/54 values |
| 34 | **Open Labor Project API** (torque, labour, fluids, DTC, VIN) | `https://openlaborproject.com/developers/torque-specs-api/` | Free API key | ✅ docs 200 (US-focused; page HTML behind Cloudflare) |
| 35 | **Renault DF code dictionary** | `https://www.mastertuning.it/dtc/en/list/renault` | No | ✅ 200 — 103 DF codes DF001–DF998 |
| 36 | **PSA fault codes list** | `https://www.autodiag-france.com/en/blogs/infos/liste-complete-des-codes-defauts-psa-peugeot-citroen-ds` | No | ✅ 200 (full list, ~225 KB text) |
| 37 | Other DTC lists | `troublecodes.net/peugeotcodes/`, `garajo.co.uk/fault-codes/psa` (1,791), `carcoding.app`, `obd2db.com` | No | search hits |
| 38 | Open-source DTC projects | `github.com/obdb`, `github.com/todrobbins/dtcdb`, `pypi.org/project/odxtools` | No | search hits |
| 39 | **SoloCatalog Renault/Dacia parts EPC** | `https://solocatalog.com/catalogue/renault` | Account/API | ✅ 200 — 102 model catalogues, diagrams + OEM part numbers, VIN search |
| 40 | 7zap / PartSouq / catalogs-parts / oemly (parts EPC) | `7zap.com/en/catalog/cars/renault/`, `partsouq.com`, `peugeot.catalogs-parts.com` | No | 7zap = Cloudflare 403 in headless; others search hits |
| 41 | **KBA recall database (DE)** | `https://www.kba-online.de/rrdb/buerger/` | No | ✅ 200 — search by vehicle type / recall code / KBA ref |
| 42 | **Car-Recalls.eu** (aggregator) | `https://car-recalls.eu/` | No | ✅ 200 — 5,517 recalls, EU + KBA + UK + US, Renault & Peugeot listed |
| 43 | **EEA CO₂ monitoring dataset** | `https://data.europa.eu/data/datasets/5018ec17-2348-4c92-8761-6f2377bbd1c0` | No | ✅ 200 — per new car registration (make, model, power, mass, WLTP CO₂) |
| 44 | **Vehicle Specs & CO₂ API** (EEA-derived, RapidAPI) | `https://rapidapi.com/regains-regains-default/api/vehicle-specs-co2-api2` | RapidAPI key | article verified — 137,010 EU versions / 360 makes |
| 45 | Apex DB (specs + emissions) | `https://apex-db.org/` | Paid | ✅ 200 — 43,077 variants, 49 sources |
| 46 | HistoVec (FR vehicle history) | `https://histovec.interieur.gouv.fr/histovec/` | Owner login | ✅ 200 — official SIV-based history report, not specs |
| 47 | **Wenmar Open VIN decoder** | `https://open.wenmarpro.com/docs`, `github.com/opencars/vin-decoder-api` | No key | ✅ 200 — free, open-source, self-hostable VIN decode (EU-friendly) |
| 48 | **DDT4All / PyRen** (open-source Renault diagnostics) | `github.com/cedricp/ddt4all`, `gitlab.com/py_ren/pyren`, `github.com/emtee40/pyren-OBD2` | No | ✅ 200 |
| 49 | Commercial APIs to evaluate | `developer.autodata-group.com`, `developer.tecalliance.cn`, `infopro-digital-automotive.com` (HaynesPro), `vinrichment.com`, `auto-data.net`, `auto.dev`, `oneautoapi.com`, `macsds.com` | Licence/key | search hits |
| 50 | Unusable free-manual sites | `workshop-manuals.com` (Renault 1982–85 only, Peugeot 1982–94), `charm.li` / `lemon-manuals.la` (US/CA only), `diagnostdata.com` / `autofixdata.net` (anti-bot, unverifiable provenance) | — | ✅ 200 — not useful / avoid |

---

## 9. DuckDuckGo deep search — additional sources (2026-12-15)

Searched via DuckDuckGo Lite through headless Chromium (`crawler/search.ts`, raw results in `search-results.json`) and page-checked each candidate (`crawler/fetch-pages.ts`).

### 9.1 Torque / service specs
| Source | What it is | Renault/Peugeot | Access | Check |
|---|---|---|---|---|
| **Torque Genie** `torque-genie.pirug.fr/en/torque-specs/{renault,peugeot}/` | Small curated web sheets per generation: engine, fastener, Nm, angle/passes, updated date | **Renault 4 generations, 35 values, 22 components** (e.g. Clio 4: wheel nut 110 Nm, belt tensioner 21 Nm); **Peugeot 6 generations, 54 values, 32 components** (208 2012–19: rear caliper bracket 90 Nm, caliper 70 Nm, wheel nut 110 Nm) | Free HTML, no API | ✅ 200 |
| **Open Labor Project** `openlaborproject.com` | **Free API key** — Torque Specs (claims 75 M fasteners / 28 M+ specs / 36,000+ vehicles "every US vehicle back to 1955"), Labor Times, Fluid Specs, Battery/Filter/Wiper Specs, **DTC Codes**, Maintenance Schedules, VIN Decode | US-focused → **Renault/Peugeot coverage not verified**; per-make HTML pages sit behind Cloudflare bot check (403 headless) | Free key, no card | ✅ docs 200 |
| freetorquespecs.com · bookingautomotive.com/torque | Free torque lookup sites | unknown | Free HTML | search hits only |
| **VINrichment** `vinrichment.com/oem-service-data-api` | Commercial JSON: fluids, capacities, **torque values**, tyre pressures, service intervals | OEM service data (coverage unstated) | Paid API | search hit |
| TorqueNode · CarSpecsAPI · Auto-Data.net · Autodata API · TecDoc Web Service | Commercial vehicle/spec/repair APIs | Autodata & TecDoc are the strong EU ones | Paid / partner | docs pages found (`developer.autodata-group.com`, `developer.tecalliance.cn`) |

### 9.2 Wiring diagrams & full manuals — what's actually free
| Source | Verdict | Check |
|---|---|---|
| **workshop-manuals.com** ("free Haynes alternative", 59 makes) | Real factory manuals but **Renault: 4 model lines / 8 manuals, 1982–1985 only; Peugeot: 5 model lines / 11 manuals, 1982–1994 only** → useless for Clio 5 / 208 | ✅ 200 |
| charm.li / lemon-manuals.la | Free US/Canada factory manuals (Acura…Volvo; 1982–2013 / to 2025) — no Renault/Peugeot | ✅ 200 |
| diagnostdata.com · autofixdata.net | Claim Peugeot/Renault wiring diagrams + repair manuals; bot-challenge / Cloudflare block, no provenance, almost certainly pirated OEM content | 403 / CAPTCHA — **avoid** |
| Scribd "Peugeot All Models Wiring Diagrams", "Renault DF to P fault codes" | Uploaded OEM/community documents, copyrighted | search hits — **avoid rehosting** |
| **Conclusion unchanged:** no legitimate free source for current Renault/Peugeot wiring diagrams → Renault ASOS/New Dialogys or Stellantis Service Box hourly pack (§5B) | | |

### 9.3 DTC lists for Renault & Peugeot (fills the DF-code gap)
| Source | Content | Check |
|---|---|---|
| **mastertuning.it/dtc/en/list/renault** | **103 Renault DF codes** DF001–DF998 with meaning, severity and action (DF001 coolant temp sensor circuit, DF002 air temp, DF004 boost pressure, DF007 rail pressure, DF011–013 sensor supply…) | ✅ 200 |
| **autodiag-france.com** (EN/FR) | Complete **PSA fault codes list** (Peugeot, Citroën, DS) as one long free article (~225 KB text) | ✅ 200 |
| garajo.co.uk/fault-codes/psa · troublecodes.net/peugeotcodes/ · carcoding.app · tat.net.au · obd2db.com | PSA/Peugeot DTC lists (1,791 / 7,087 codes) | search hits |
| github.com/obdb · github.com/todrobbins/dtcdb · gist `wzr1337` dtcmapping.json · pyOBD · libautomotive · `odxtools` (ASAM ODX) | Open-source DTC/PID projects & ODX parser | search hits |
| Community "Renault DF → P code" tables (Scribd, kupdf) | Useful as reference; unverified, don't redistribute | search hits |

### 9.4 Parts / exploded diagrams (placement + OEM part numbers)
| Source | Content | Check |
|---|---|---|
| **SoloCatalog** `solocatalog.com/catalogue/renault` | 102 Renault/Dacia model catalogues from the original Renault electronic parts catalogue — **diagrams + genuine part numbers, VIN search**; has API/pricing tier | ✅ 200 |
| 7zap (`7zap.com/en/catalog/cars/{renault,peugeot}/`) · PartSouq · catalogs-parts.com (Peugeot) · oemly.com · catcar.info | Same class (aftermarket EPC front-ends) | 7zap = Cloudflare 403 headless; others search hits |

### 9.5 Recalls, vehicle history, specs & VIN
| Source | Content | Check |
|---|---|---|
| **KBA recall database** `kba-online.de/rrdb/buerger/` | German official public recall search: by vehicle type / manufacturer recall code / KBA reference number | ✅ 200 (no API seen) |
| **Car-Recalls.eu** | Aggregator, **5,517 recalls** — EU + KBA + UK + US, filter by make incl. **Renault, Peugeot, Citroën, DS, Dacia**; weekly updates | ✅ 200 |
| data.europa.eu — *Vehicle Safety Branch Recalls Database* (UK DVSA) | UK recall dataset mirrored on EU portal | search hit; page load flaky in headless (not verified) |
| Commercial recall APIs | macsds.com (KBA-coordinated recalls API), One Auto API, auto.dev, vehicledatabases.com, automotivedataset.com | search hits |
| **EEA CO₂ monitoring — passenger cars 2024 Final** `data.europa.eu/data/datasets/5018ec17-2348-4c92-8761-6f2377bbd1c0` | Official per-new-car-registration dataset (make, model, power, mass, WLTP CO₂, fuel) — the EU-wide spec/emissions counterpart to ADEME | ✅ 200 |
| **Vehicle Specs & CO₂ API** (RapidAPI, built from EEA + EPA) | Free tier: **137,010 EU vehicle versions, 360 makes, 6,000+ models**, WLTP CO₂, power, mass, registration counts by country/year; `GET /v1/vehicles?q=…` | article ✅ 200 (`dev.to/ogn/…`) |
| **Apex DB** `apex-db.org` | 43,077 variants, 49 sources with source links, CO₂ + EV fields; snapshot download or API | ✅ 200 (paid) |
| VDID `vdid.eu` | EU type-approval-aligned vehicle data | HTTP/2 error in headless (unverified) |
| **HistoVec** `histovec.interieur.gouv.fr` | French Ministry of Interior official used-vehicle history from the SIV (owners generate & share a report) — not an open API, not specs | ✅ 200 |
| data.gouv.fr — *Immatriculations de véhicules routiers* (SDES) | Aggregate registration stats by commune/fuel — not per-vehicle | ✅ 200 |
| **Wenmar Open** `open.wenmarpro.com/docs` + `github.com/opencars/vin-decoder-api` | **Free, open-source, self-hostable VIN decoder API — no key, CORS-open**; notes non-North-American VINs often fail the check digit (doesn't reject them); year/make/model/trim/engine catalogue | ✅ 200 |

### 9.6 Open-source diagnostics (Renault-specific)
- **DDT4All** — `github.com/cedricp/ddt4all` (≈2k★): ELM327 OBD tool with Renault/Dacia ECU definitions ✅
- **PyRen** — `gitlab.com/py_ren/pyren`, mirror `github.com/emtee40/pyren-OBD2`: CLIP/DDT mode for Renault & Dacia ECUs over ELM327 ✅
- **open-mechanic** — `speed785.github.io/open-mechanic`: open-source OBD-II diagnostics + repair steps (search hit)

### 9.7 What this changes in the plan
1. **DTC layer can be populated now** for both brands: PSA list (autodiag-france / garajo / troublecodes.net) + Renault DF list (mastertuning 103 codes) alongside `Wal33D/dtc-database`; normalise `{code, brand, system, description, severity?, source}` and keep `verified:false` for scraped/community tables.
2. **Exploded parts diagrams** via SoloCatalog (Renault/Dacia, VIN search) extend the "Placement" tab beyond the owner's manual — link-out or licensed API.
3. **EU-wide specs** can be added from EEA CO₂ dataset (or the free EEA-derived API) — complements ADEME (FR trims) for other markets.
4. **Free torque data** exists only in small community sheets (Torque Genie: 35 Renault / 54 Peugeot values) or US-centric Open Labor Project — not enough for a product; keep OEM hourly RMI / licence as the real source for torque + wiring.
5. **Recall coverage** can be widened with KBA (DE) and car-recalls.eu (EU/UK/US aggregator) in addition to NHTSA + RappelConso + Safety Gate.
6. **VIN decoding for EU** can be self-hosted with Wenmar Open / opencars instead of relying on NHTSA vPIC (which is partial for EU VINs).

---

## 10. Multilingual & forum search — Eastern Europe focus (DuckDuckGo Lite, 2026-12-15)

Ran 30+ queries in PL, RO, CS/SK, HU, RU, UK, BG, HR/SR, LT, LV, TR, DE, ES, IT, EL + English (`crawler/ddg.ts`; raw results in `search-results.json`), then page-checked the hits (`crawler/fetch-pages.ts`).

### 10.1 OEM recall VIN-checkers in other markets (same Playwright pattern, free)
| Market | Renault | Peugeot | Check |
|---|---|---|---|
| France | `renault.fr/rappel-renault.html` | `peugeot.fr/tools/campagnes-de-rappel.html` | ✅ earlier |
| **Poland** | `renault.pl/aktualizacja-produktow.html` — "Akcje przywoławcze", 2-step VIN form | `peugeot.pl/lacza/Kampanie-przywolawcze.html` | Renault ✅ 200 |
| **Romania** | `renault.ro/rechemare-in-service.html` | `peugeot.ro/intretinere-si-service/intretinere-vehicul/campanii-de-rechemare.html` — VIN must be 17 chars **starting VF3 or VR3** | Peugeot ✅ 200 |
| **Slovakia** | `rja.renault.sk/servis/servisna-kampan/` | `peugeot.sk/servis-a-prislusenstvo/popredajne-sluzby/zvolavacie-akcie.html` | search hits |
| **Turkey** | — | `peugeot.com.tr/tools/gonullu-geri-cagirma.html`, `talep.peugeot.com.tr/gonullu-geri-cagirma` | search hits |
| Switzerland / Algeria / Réunion | `renault.ch`, `renault.dz`, `renault.re` (`/rappel-renault.html`) | — | search hits |

Same VIN-form architecture everywhere → one generic Playwright "OEM recall checker" adapter with a per-country URL table.

### 10.2 Recall datasets & aggregators in Eastern Europe / other markets
| Source | Country | What | Check |
|---|---|---|---|
| **Rosstandart — "Отзывные кампании транспортных средств"** `easy.gost.ru/` + **open data** `easy.gost.ru/opendata/7706406291-recallcampaigns/` (also `rst.gov.ru`) | RU | Official Russian recall registry with an **open-data endpoint** (includes Renault/Peugeot Russia campaigns) | search-verified; **HTTP 504 from this network** |
| **akcjeserwisowe.pl** | PL | Independent database: **6,137 campaigns, 150 makes, 74k+ official records**, updated 15.11.2026; search by brand/model/year/code + VIN confirm | ✅ 200 |
| **zvolavacka.sk** | SK | Recall aggregator incl. `zvolavacka.sk/category/renault/` and Peugeot service actions (lioncar.sk) | search hits |
| **RAR (Registrul Auto Român)** `rarom.ro` | RO | Official Romanian recall campaigns database (VIN check) | search hits; 504 from here |
| **sanayi.gov.tr — Gönüllü Geri Çağırma Faaliyetleri** | TR | Turkish Ministry of Industry voluntary recall list | search hit |
| **UOKiK** `uokik.gov.pl/bip/powiadomienia-o-produktach-niebezpiecznych` | PL | Dangerous-product notifications (incl. vehicles) | search hit |
| **KBA** `kba-online.de/rrdb/buerger/` | DE | Official recall DB (§9.5) | ✅ 200 |
| **Car-Recalls.eu** | EU | 5,517 recalls aggregator (§9.5) | ✅ 200 |
| vindatax.com (`/ru/recalls/renault`) | — | Commercial VIN recall check (NHTSA+EU) | search hit |

### 10.3 Forums by country — what they actually hold
| Country / lang | Forums & sites | Content | Check |
|---|---|---|---|
| **PL** | `forum-mechanika.pl` (thread "Renault – schematy elektryczne", 48 KB), `renault.auto.com.pl`, `peugeot.auto.com.pl`, `klubrenault.pl/forum/viewforum.php?f=13` ("Schematy i Instrukcje"), `klubclio.pl`, `elektroda.pl`, `forum.samnaprawiam.com` (Renault & Peugeot sub-forums), `club.autodoc.pl/manuals/renault/clio/clio-v-bf` + `/peugeot/208` | Torque tables (head bolts etc.), **wiring-diagram PDFs (attachments, login)**, DIY step-by-step guides | forum-mechanika ✅ 200; others search hits |
| **RO** | `reno.ro` (torque topics e.g. "Cuplu de strangere suruburi roti"), `logauto.ro/forum/renault/clio`, `club.autodoc24.ro` | Torque values, DIY | search hits |
| **CZ / SK** | `forum.renaultclub.cz` ("Utahovací momenty" ×2), `peugeotclub.eu` ("Utahovací momenty – 206"), `dieselpower.cz`, `forum.205gti.org`, `manualypdf.cz` (manual library) | Torque values, repair threads | search hits |
| **HU** | `renaultforum.hu`, `forum.index.hu`, club.autodoc.hu | General repair | search hits |
| **RU** | `club-renault.ru` ("Моменты затяжки резьбовых соединений", "Схемы электрооборудования", "Данные по ремонту"), `peugeot-club.net`, `peugeot-lab.ru`, `megane2.ru`, `autoprogs.ru` (диагностика forum with Renault wiring/repair docs), `carmasters.org`, `autopeople.ru`, `glav-auto.ru`, `forum-renault.ru`, `drive2.ru` (community posts) | Torque tables, wiring diagrams, repair how-tos, DF-code discussions | search hits; drive2.ru = DDoS-Guard 403 headless |
| **UA** | `renault-club.com.ua/forum/103/` ("Технічна зона"), Facebook club | Repair threads | search hits |
| **BG** | `renault.start.bg`, club.autodoc.bg | General repair | search hits |
| **GR** | `club.autodoc.gr`, `renaultforums.co.uk` | General repair | search hits |
| **LT / LV** | `renaultclub.lt` (Clio "Gedimai, remontas"), `elektronika.lt`, `iauto.lv/forums/forum/renault` | Repair threads | search hits |
| **TR** | `renaultfanclub.com` (Clio 4 wiring requests), `kontrolkalemi.com`, `forum.donanimhaber.com`, `renaultforum.net` | Wiring requests, electrical faults | search hits |
| **ES / EN** | `manualesdemecanica.com` (manual exchange forum), `peugeotforums.com`, `automotiveforum.net` (Clio 5 wiring diagram thread) | Manual exchange, wiring | search hits |

**Takeaway:** forums (especially PL/RU/CZ/RO) are the real source of *scattered* torque tables and OEM wiring-diagram scans. They are community content of unverified accuracy and unclear copyright → **build a link-out "community" layer** (title + URL + short user-written summary), never ingest/rehost the PDFs; use them to curate a small verified torque table with manual citations.

### 10.4 Paid/anti-bot sites in the region (claim full wiring + repair manuals)
`diagnostdata.com` / `diagnostdata.ru` (claims per-model Peugeot 208 / Renault Clio wiring + repair manuals, "Моменты затяжки" pages), `autogener.ru` ("Электросхемы Renault Clio 5 2024-2026"), `manuals4car.ru/torque` (model torque tables), `renault-guide.vercel.app`, `avto-moto8.com` — all show bot challenges (coin-rotation / Cloudflare / DDoS-Guard) and have **no verifiable licence or provenance**; treat like the other unlicensed manual aggregators: do not ingest or scrape.

### 10.5 What this adds
1. **Recall VIN-checker coverage** extends to PL, RO, SK, TR + existing FR — one generic Playwright adapter, per-country URLs (§10.1).
2. **More free recall data**: Rosstandart open data (RU), akcjeserwisowe.pl (PL, 6k+ campaigns), zvolavacka.sk (SK), RAR (RO), sanayi.gov.tr (TR), alongside KBA, car-recalls.eu, RappelConso, Safety Gate, NHTSA.
3. **Localised owner's manuals**: Renault portal already serves PL/CS/SK/HU/RO/BG/HR/SR/LT/LV/ET/TR/EL/RU/UK (same crawler works per `/{lang}/renault-{model}/{section}`; e.g. PL `user-manual.renault.com/pl/dane-techniczne/czesci-zamienne-i-naprawy` ✅).
4. **Forums confirmed as the only "free" wiring/torque source** → link-out community layer + curated, cited torque table; authoritative torque/wiring remains OEM hourly RMI (§5B).
5. **Torque Genie** (§9.1) and Russian/Polish forum tables agree on common values (e.g. wheel nut 110 Nm, Clio/208 caliper 70–90 Nm) — useful cross-check for a first curated dataset.

---

## 11. Alternatives to OEM portals (third-party repair data for Renault / Peugeot)

Verified 2026-12-15 (page checks) — for when you don't want Renault ASOS / Stellantis Service Box.

### 11.1 EU-strong workshop aggregators (best fit for Renault/Peugeot)
| Provider | What you get | Price / access | Check |
|---|---|---|---|
| **HaynesPro – WorkshopData** (Infopro Digital Automotive) | Full EU workshop data: **wiring diagrams, fuses & relays, repair manuals, repair times, adjustment data, fluids, recalls, technical drawings, TSBs (SmarTSB), known fixes (SmartCASE), guided diagnostics (VESA)** | UK reseller list: **Mechanic Pack £55/mo · Electronic Pack £69/mo** (adds wiring diagrams, fuses & relays, repair times, VESA) **· Full Pack £89/mo** (adds SmartCASE, TSBs) — 2 users, monthly, free trial; 4-user tiers exist | ✅ `logicat.co.uk/pricing/` 200 |
| **TecAlliance – TecRMI** | OEM-compliant repair, maintenance & diagnostic data + verified real-world repair cases; designed for **white-label / API embedding** (workshops, distributors, e-commerce) | Commercial licence; **web service docs** `tecrmi-services.tecalliance.net` | ✅ `tecalliance.net/solutions/tecrmi` 200 |
| **Autodata** (Solera) | Repair data incl. wiring diagrams, timing, torque, service schedules; API for developers | Subscription (quote via `autodata-group.com`) + API `developer.autodata-group.com` | docs found; global pricing page 504 from here |
| **Bosch ESI[tronic]** | Diagnostic + repair info (cars/trucks), sold via Bosch distributors | Licence/subscription (UK price-list PDFs public) | search hits |
| **Vivid WorkshopData** | Legacy EU workshop data (same Infopro family as HaynesPro) | Licence | search hits |
| **RTA / E.T.A.I** (`fr-rta.haynes.com`) | French-market model manuals (Renault/Peugeot): torque, wiring, step-by-step; print + digital | Per-model book/digital, cheap | ✅ 200 |

### 11.2 US/NA-centric (weaker on Renault/Peugeot EU models)
| Provider | Price seen | Notes | Check |
|---|---|---|---|
| **ALLDATA** (AutoZone) | **$209/mo Repair · $249/mo Collision** (US list) | "95% of vehicles", OEM-accurate procedures, specs, TSBs, DTCs, wiring diagrams; has Europe country sites | ✅ `alldata.com/us/en/plp` 200 |
| **Mitchell 1 ProDemand** (Snap-on) | Lease via `buymitchell1.net` | US/Canada focus | search hits |
| **Identifix** (Solera) | ~$239–$298/mo reported by third parties | Known fixes / hotspot diagnostics | search hits |
| Chilton, Motor Information Systems | legacy subscriptions | US | — |

### 11.3 DIY / free tier
- **Haynes AllAccess** online manuals — **$34.99/month** (12 payments) for Cars/Trucks/SUVs, US site ✅ 200. DIY-level, good for consumer-facing "how to" links.
- Free community layer already catalogued in §9–§10 (auto-doc club localised, Scegliauto, YouTube Data API, forums, parts EPC diagrams).

### 11.4 Licensing reality (important)
- These portals are sold as **per-seat reference subscriptions** — you can use them internally (research, building your own curated notes), but **you cannot redistribute their content inside your app** without a **data/API redistribution licence**.
- For embedding in a product, the realistic partners are **Infopro Digital Automotive (HaynesPro data integration)**, **TecAlliance (TecRMI web service)**, **Solera (Autodata API / Identifix)** or an **OEM data agreement** (Renault ASOS, Stellantis).
- For "reference lookup" by a licensed technician, the cheapest mix is: **OEM hourly packs** (€9.50/h Stellantis, Renault 1 h work pack) for occasional needs + **HaynesPro Electronic/Full pack** (≈€69–89/mo per 2 seats) as an everyday alternative; **RTA** books for French DIY citations.

**Recommendation for this project:** use **HaynesPro (Electronic/Full)** as the human reference alternative to OEM portals, **TecRMI** as the candidate for programmatic/API integration, **RTA** for French-market citations, and keep OEM hourly access for dealer-level procedures — while the free layer (owner's manuals, recalls, DTCs, parts diagrams) stays as already built.

---

## 12. Legitimate free / low-cost access routes (no cracked or pirated copies)

> **Policy:** cracked/pirated builds of HaynesPro, Autodata, TecDoc, Service Box, Dialogys, RTA or leaked OEM PDF bundles are copyright infringement and a common malware vector — **excluded from this research**. What follows is legal free access only (verified 2026-12-15).

### 12.1 Free trials & evaluation
| Route | What you get | Link | Check |
|---|---|---|---|
| **HaynesPro two-week free trial** (Infopro Digital Automotive, via e3technical) | Full repair procedures, technical data, **wiring diagrams** — no obligation | `marketing.infopro-digital-automotive.com/en-gb/haynespro-free-trial`, `red.haynespro.com/FreeTrial.aspx`, reseller `logicat.co.uk/free_trial/` | ✅ 200 ("free two-week trial") |

### 12.2 Public-library subscriptions (free with a library card)
| Resource | Provider | Access | Coverage | Check |
|---|---|---|---|---|
| **ChiltonLibrary** | Gale | Free with participating public library card (e.g. Madison Public Library, Kansas City Public Library, Pima County) | US-market vehicles (maintenance, repair, wiring, TSBs) — useful for US models, weak for Renault/Peugeot EU | library pages via search ✅ |
| **Auto Repair Source** | EBSCO | Free via participating library | US-market vehicles | ✅ product page |

### 12.3 Academic / training / institutional accounts
- **Renault ASOS** explicitly offers account types for **"Établissement technique scolaire" (vocational schools) and "Centre de formation" (training centres)** alongside garages — students/training centres can request access through the official portal (`asos.renault.com/home`, `r-campus.dcs2.renault.com`). ✅ (account types listed on ASOS home)
- Stellantis offers **free technical information for Periodic Roadworthiness Testing centres** and free owner guides + parts catalogue (its Dec 2026 price list, §5B).
- **SERMI** — EU scheme for security-related repair info (keys/immobiliser); independent operators get accredited access. Search-verified.

### 12.4 Regulatory route — OEMs must give independent operators access (cheap/standardised)
The EU has just strengthened this: **Delegated Regulation (EU) 2026/699** (23 Mar 2026, OJ 3 Jun 2026, **in force 23 Jun 2026**) rewrote Annex X of Reg. (EU) 2018/858 (Thomson/Wessing analysis, 22 Jul 2026 ✅):
- Manufacturers must give independent operators **unrestricted, non-discriminatory access to repair & maintenance information (RMI)** — including wiring diagrams, **ADAS/DCAS repair & calibration**, **HV battery diagnostics/repair**, **software versions & variant coding**, diagnostic & programming functions — via 3 equivalent access channels (serial OBD, Ethernet/API/local wireless, remote).
- RMI packages per **ISO 18541**; **API-based VIN-related information packages + electronic maintenance log from June 2027**; web services for independent diagnostic-tool makers by **23 Dec 2026**.
- Security-gateway conditions narrowed to a fixed list (Appendix 4): reading DTCs/VIN with universal OBD scanners needs no device authentication; no permanent server link for simple calibrations.
- Enforcement: **formal complaint to the approval authority (decision within 3 months)**, type-approval suspension, fines up to **€30,000 per non-compliant vehicle**, civil litigation — CJEU **C-296/22 (Carglass)** already struck down extra access conditions.
- Commission overview: `single-market-economy.ec.europa.eu/.../access-vehicle-repair-and-maintenance-information_en` ✅ 200.
- Access remains fee-based but must be **time-based and reasonable** (Stellantis **€9.50 / hour**, Renault **1-hour Work Pack**; see §5B) — that is the legitimate "pay €9.50 and get the OEM diagrams/torque for the day" route.
- Related: **Right-to-repair Directive (EU) 2024/1799** applies from **31 July 2026** (consumer repair rights; Commission news 31 Jul 2026 ✅).

### 12.5 Genuinely free data (already catalogued above)
- Owner's manuals (Renault `user-manual.renault.com`, Peugeot `APddb`) — placement, fuse maps, owner how-to (**crawled**, §5A).
- NHTSA vPIC/recalls/complaints, RappelConso, Safety Gate, ADEME, EEA CO₂, KBA, car-recalls.eu, akcjeserwisowe.pl, Rosstandart open data (§2–§3, §9–§10).
- DTC lists: `Wal33D/dtc-database`, mastertuning DF codes, autodiag-france PSA codes (§4, §9.3).
- Open-source diagnostics: PyRen, DDT4All (§9.6); open VIN decoders: Wenmar Open, opencars (§9.5).
- Community guides & torque sheets: Torque Genie, Auto-doc clubs (localised), forums (PL/RU/CZ/RO…), YouTube Data API — link-out only (§9–§10).

### 12.6 Bottom line
There is **no legal free full copy** of HaynesPro / Autodata / TecDoc / Service Box / Dialogys / RTA. The best *free* paths are: **HaynesPro 2-week trial**, **ASOS school/training account** if eligible, **library card** (US content), and the **free layer we already crawl**. For professional use, the **€9.50/h Stellantis Service Box** or Renault hourly Work Pack buys the actual OEM wiring + torque + procedures — and under Reg. (EU) 2026/699 an OEM that refuses or over-restricts that access can be **formally complained about** to the approval authority.

### 12.7 One-hour capture budget (what fits in a 1-hour OEM Work Pack / Service Box session)
Estimates are planning assumptions for one model (Clio V / 208) — per-model totals are not visible before login.

| Approach | Docs saved in ~50 usable minutes | Volume | Comment |
|---|---|---|---|
| Manual browsing (open → print to PDF / save) | **20–50 documents** | 5–50 MB | 1–3 min per doc; enough for 1 job or 1 system |
| Playwright-assisted, human-paced (≈6–15 s/doc: navigate + print-to-PDF) | **200–500 documents** | 50–300 MB | Realistic target for a planned 1-hour session |
| Unattended bulk (1–3 docs/s) | 2,000–8,000 docs — **not acceptable** | GBs | Breaches typical licence terms; only with a written OEM data licence |

What that buys for **one model** (typical OEM RMI content):

| Content | Typical size for a model | In 1 scripted hour | In 1 manual hour |
|---|---|---|---|
| Labour times (time scales) | one table/export, 1,000–3,000 operations | **~100%** | ~100% (save/export the table) |
| Maintenance schedule | 1–5 pages | **100%** | 100% |
| Torque specs / spec sheets | dozens of pages; 10–40 per engine family | **all pages for 1–2 engine families** | 5–15 pages (1 engine) |
| Wiring diagrams | 150–400 circuit diagrams per model | **150–400** (most/all, as PDFs) | 30–60 |
| TSBs | 50–300 documents | index + 50–150 docs | 10–25 |
| Repair methods | 2,000–6,000 documents | **~5–15%** (~300–500) | ~1–2% (10–30, 1 job) |
| DTC tables / fuses & relays | a few pages | **100%** | 100% |
| **Normalised DB footprint** | — | 200–500 docs → **~5–30 MB** text/tables JSON + PDFs 50–300 MB | 0.5–3 MB JSON |

**1-hour playbook (scripted, targeted):** before buying the pack, prepare a queue of URLs from the free index/parts/owner-manual layer; in the session (1) export labour times, (2) pull all wiring diagrams for the model, (3) pull torque/spec pages for the target engine, (4) save TSB list + top TSBs, (5) save the 20–50 repair methods for the most common jobs, (6) save maintenance schedule + fuse/relay pages. That yields near-complete coverage for the jobs you care about in a single €9.50 hour; a **full-model** dump of every repair method is a multi-hour job and is better bought as a **data licence** (TecRMI / Autodata / HaynesPro / OEM agreement) than harvested hour by hour.

### 12.8 HaynesPro free trial — what's inside and a 14-day evaluation plan
HaynesPro is actually a **free two-week trial** (not 1 week): requested via Infopro's form `marketing.infopro-digital-automotive.com/en-gb/haynespro-free-trial` (e3technical access) or resellers — Logicat (UK/IE/FR/ES) has a "request access to a free trial" form for WorkshopData/Jaltest/E-training; `red.haynespro.com/FreeTrial.aspx` (callback form). Trial content per Infopro/vendor pages (✅ verified):
- **HaynesPro Tech** — maintenance schedules, adjustment data, lubricants/fluids, repair manuals/procedures, **labour/repair times**, technical drawings, recalls.
- **HaynesPro Electronics** — **wiring diagrams, fuses & relays**, component locations, diagnostics.
- **HaynesPro Smart** — **VESA™** guided diagnostics (up to 7 fault codes at once: descriptions, components to test, verified fixes, expert tips via **SmartCASE™**, TSBs via **SmartFIX™**, related recalls), EV/hybrid database.
- Coverage claims: 125 makes, **3M+ repair methods, 1M+ wiring diagrams**, 27 languages, "99% of European vehicles", OEM-based; delivery for products = portal-to-portal SSO, **web services API**, or standalone licences.

**What 14 days realistically lets you capture (evaluation use):**

| Pace | Docs/day | Over 14 days | What it covers for Clio V + 208 |
|---|---|---|---|
| Manual, 1–2 h/day | 20–100 | 300–1,400 | All wiring diagrams (150–400/model), labour times, maintenance, torque pages for 1–2 engines, 50–150 TSBs, 50–200 repair methods |
| Targeted script, 2 h/day | 400–1,000 | 5,000–14,000 | **Full repair-method set (~2,000–6,000/model) + all diagrams + labour times + TSBs** for 1–2 models |

⚠️ The trial is an **evaluation licence, single user, no redistribution / no bulk export into a shipped product** — treat captures as evaluation evidence and notes; for embedding in the app use HaynesPro Web Services / portal-to-portal integration, a TecRMI/Autodata licence, or OEM hourly capture (§12.7).

**14-day plan (Renault/Peugeot focus):**
1. **D1–D2 – coverage audit:** confirm Clio V (2019+), Captur II, Mégane IV, 208 II (P21), 2008 II (P24), 308 III, all engines (petrol/diesel/hybrid/EV); count wiring diagrams, fuse/relay pages, repair times, TSBs, SmartCASE entries per model.
2. **D3–D5 – priority jobs capture:** front/rear brakes, timing belt/chain, clutch, alternator/starter, battery, cabin/air filter, EGR, turbo, injectors — save torque tables + wiring diagram + method + labour time for each.
3. **D6–D7 – wiring & fuses:** full circuit index for one model; check HV/EV safety procedures and ADAS calibration procedures.
4. **D8–D9 – accuracy spot-check:** compare 5 procedures/torque values against OEM hourly access (€9.50) — validate HaynesPro vs OEM.
5. **D10 – diagnostics:** run VESA on common Renault DF / PSA P codes; capture SmartCASE known fixes + SmartFIX TSB links; check recalls integration.
6. **D11–D12 – commercial options:** get quotes for portal-to-portal SSO vs HaynesPro Web Services / data licence (vs TecRMI, Autodata API).
7. **D13–D14 – decision:** licence for product embedding, or keep trial for internal evaluation + OEM hourly for reference + the free crawled layer in-app.
| 25 | **Renault owner's manuals** (placement, fuse/relay, how-to) | `https://www.user-manual.renault.com/fr` (search by model / plate / VIN; e.g. `/fr/renault-clio/entretien`) | No | ✅ 200, official free |
| 26 | **Peugeot eGuides** (placement, fuse/relay, how-to) | `https://public.servicebox.peugeot.com/APddb/index.html` → HTML + PDF (e.g. `…/modeles/208.p2/eGuide_p21_ed01-20/pdfs/9999_9999_401_fr-FR.pdf`) | No | ✅ 200, official free |
| 27 | StartMyCar fuse box diagrams | `https://www.startmycar.com/renault/clio/info/fusebox/2019/clio-v` | No | link verified (third-party) |
| 28 | car-box.info fuse diagrams | `https://car-box.info/peugeot/200-series/208-p21-2019-2024.html`, `https://car-box.info/renault/clio/5-bf-2019-2024.html` | No | link verified (third-party) |
| 29 | fuseandrelay.com / bezpieczniki.net | `https://fuseandrelay.com/peugeot/208-2g.html`, `https://bezpieczniki.net/en/renault-clio-v-2019-2022-bezpieczniki-schemat/` | No | link verified (third-party) |
| 30 | Auto-doc club guides | `https://club.auto-doc.fr/manuals/renault/clio/clio-v-bf` | No | link verified (third-party) |
| 31 | Scegliauto video tutorials (FR) | `https://www.scegliauto.com/fr/video/renault/tutorial/90788/` | No | link verified (third-party) |
| 32 | YouTube Data API (guides/videos) | `https://www.googleapis.com/youtube/v3/search` | Yes (API key) | not tried |

# vehicle-data — Renault & Peugeot manuals → local images + MongoDB

Crawls the **official, free** Renault and Peugeot owner's manuals (placement: fuse/relay boxes, battery, filters, wheels, towing, engine bay) and stores:

- `data/pdfs/<id>.pdf` — original manual PDFs
- `data/images/<id>/page-XXX.png` — rendered pages that contain placement topics (45 per manual max)
- **MongoDB** (`vehicle_data` db, container `vehicle-mongo` on `127.0.0.1:27017`):
  - `manuals` — one doc per manual (source, edition, PDF url, page count, category counts, licence)
  - `pages` — every page that mentions a placement topic (`text`, `categories[]`, `image`, `sourcePdfUrl`)
  - `images` — rendered pages (`file`, `bytes`, `sha256`, `categories[]`, `caption`)

## Run

```powershell
# requires: Docker (for MongoDB), Node 24+, Playwright chromium cache
docker run -d --name vehicle-mongo -p 27017:27017 -v vehicle_mongo_data:/data/db public.ecr.aws/docker/library/mongo:7
npm install --ignore-scripts
node crawler/crawl.ts          # crawl + render + persist
node crawler/query.ts          # summary
node crawler/query.ts list     # images with captions
node crawler/query.ts cat fuses
node crawler/query.ts search "boîte à fusibles"
```

## What gets crawled

| id | Brand / model | Source | Edition |
|---|---|---|---|
| `renault-clio5` | Renault Clio 5 (V, BF) | `user-manual.renault.com/fr/renault-clio/entretien` → `/fr/notice/<id>/pdf` → iframe PDF | latest notice (15/09/2025 → 16/03/2026) |
| `peugeot-208` | Peugeot 208 II (P21) | `public.servicebox.peugeot.com/APddb` → newest `dCar(...)` entry for `208.p2` → eGuide `index.html` → iframe PDF | `ed10-26` |
| `peugeot-2008` | Peugeot 2008 II (P24) | same APddb resolver | newest (`ed10-26`) |

All HTTP goes through a real Chromium page (Playwright). The Playwright `APIRequestContext` times out on these hosts; `page.goto` and in-page `fetch` work.

## Topic classifier (FR keywords)

`fuses`, `battery`, `filters`, `wheels_tires`, `towing`, `engine_bay`, `bulbs_lighting`, `warning_lamps` — see `CATEGORIES` in `crawler/crawl.ts`.
Pages are rendered to PNG only for the placement topics in `RENDER_ORDER`, capped at `MAX_RENDER_PER_MANUAL = 45` per manual, at `RENDER_SCALE = 1.4`.

## Licensing

Owner's manuals are published by Renault / Stellantis for free public access. Keep `sourcePdfUrl` on every image/page card; do not redistribute commercially without permission.

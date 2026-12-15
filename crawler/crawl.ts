/**
 * Crawler: Renault + Peugeot official owner's manuals (placement diagrams)
 *   -> downloads PDFs, extracts page text, flags placement topics,
 *      renders matching pages to local PNGs, and stores everything in MongoDB.
 *
 * All HTTP goes through a real Chromium page (Playwright) — the APIRequestContext
 * times out on these hosts (happy-eyeballs/IPv6 issue), browser navigation works.
 *
 * Run:  node crawler/crawl.ts
 */
import { chromium } from "playwright-core";
import { MongoClient } from "mongodb";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.min.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = path.join(ROOT, "data");
const PDF_DIR = path.join(DATA, "pdfs");
const IMG_DIR = path.join(DATA, "images");
const MONGO_URI = process.env.MONGO_URI ?? "mongodb://127.0.0.1:27017";
const DB_NAME = "vehicle_data";
const RENDER_SCALE = 1.4;
const MAX_RENDER_PER_MANUAL = 45;

// ---------------------------------------------------------------- topics
// Order = priority for image rendering.
const CATEGORIES: [string, RegExp][] = [
  ["fuses", /fusibles?|bo[iî]te [àa] fusibles|relais|fuse box/i],
  ["battery", /batterie|bornier|d[ée]brancher la batterie|recharge de la batterie/i],
  ["filters", /filtre [àa] habitacle|filtre [àa] pollen|filtre [àa] air|filtre [àa] huile|filtre [àa] carburant|filtre [àa] gazole/i],
  ["wheels_tires", /roue de secours|\bcric\b|cl[ée] de roue|changer une roue|gonflage|pneu|anti-crevaison/i],
  ["towing", /remorquage|anneau de remorquage|d[ée]pannage/i],
  ["engine_bay", /compartiment moteur|jauge d['’]huile|niveau d['’]huile|remplissage d['’]huile|bo[iî]te [àa] air|liquide de refroidissement|bouchon de remplissage/i],
  ["bulbs_lighting", /ampoule|feux de croisement|feux arri[èe]re|clignotant|r[ée]glage des phares/i],
  ["warning_lamps", /t[ée]moins? d['’]alerte|voyants? lumineux|tableau de bord/i],
];
const RENDER_ORDER = ["fuses", "battery", "filters", "wheels_tires", "towing", "engine_bay", "bulbs_lighting"];

function classify(text: string): string[] {
  const hits: string[] = [];
  for (const [name, re] of CATEGORIES) if (re.test(text)) hits.push(name);
  return hits;
}

// ---------------------------------------------------------------- chrome
function findChrome(): string {
  const base = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
  if (!existsSync(base)) throw new Error(`Playwright cache not found at ${base}`);
  const dirs = readdirSync(base).filter((d) => d.startsWith("chromium-")).sort().reverse();
  for (const d of dirs) {
    for (const sub of ["chrome-win64", "chrome-win"]) {
      const exe = path.join(base, d, sub, "chrome.exe");
      if (existsSync(exe)) return exe;
    }
  }
  throw new Error("No chromium executable found in Playwright cache");
}

// ---------------------------------------------------------------- browser helpers
type BrowserCtx = { page: import("playwright-core").Page; ctx: import("playwright-core").BrowserContext; browser: import("playwright-core").Browser };

async function gotoHtml(b: BrowserCtx, url: string, tries = 3): Promise<string> {
  let lastErr: Error | undefined;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await b.page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
      if (!res || res.status() >= 400) throw new Error(`HTTP ${res?.status()} for ${url}`);
      await b.page.waitForTimeout(500);
      return await b.page.content();
    } catch (e) {
      lastErr = e as Error;
      console.warn(`  ! goto attempt ${i}/${tries} failed for ${url}: ${lastErr.message.split("\n")[0]}`);
      await b.page.waitForTimeout(1500 * i);
    }
  }
  throw lastErr ?? new Error("goto failed");
}

/** Fetch a URL from inside the page (same-origin) and return its bytes as Buffer. */
async function fetchBytes(b: BrowserCtx, url: string, tries = 3): Promise<{ bytes: Buffer; contentType: string }> {
  let lastErr: Error | undefined;
  for (let i = 1; i <= tries; i++) {
    try {
      const out = await b.page.evaluate(async (u: string) => {
        const r = await fetch(u);
        if (!r.ok) return { status: r.status, contentType: r.headers.get("content-type") || "", b64: "" };
        const ab = new Uint8Array(await r.arrayBuffer());
        let s = "";
        const CH = 0x8000;
        for (let k = 0; k < ab.length; k += CH) s += String.fromCharCode.apply(null, ab.subarray(k, k + CH) as any);
        return { status: r.status, contentType: r.headers.get("content-type") || "", b64: btoa(s), size: ab.length };
      }, url);
      if (out.status !== 200 || !out.b64) throw new Error(`HTTP ${out.status} fetching ${url}`);
      return { bytes: Buffer.from(out.b64, "base64"), contentType: out.contentType };
    } catch (e) {
      lastErr = e as Error;
      console.warn(`  ! fetch attempt ${i}/${tries} failed for ${url}: ${lastErr.message.split("\n")[0]}`);
      await b.page.waitForTimeout(1500 * i);
    }
  }
  throw lastErr ?? new Error("fetch failed");
}

// ---------------------------------------------------------------- types
type ManualSource = {
  id: string;
  brand: "Renault" | "Peugeot";
  make: string;
  model: string;
  generation?: string;
  pageUrl: string;
  source: "user-manual.renault.com" | "public.servicebox.peugeot.com";
};

// ---------------------------------------------------------------- resolvers
async function resolveRenault(b: BrowserCtx, pageUrl: string) {
  // The section page links to /fr/notice/<id>/pdf (HTML viewer) whose <iframe src> is the real PDF.
  const html = await gotoHtml(b, pageUrl);
  const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const editionMatch = plain.match(/(\d{2}\/\d{2}\/\d{4})\s*[àa]\s*(\d{2}\/\d{2}\/\d{4})/);
  const editionLabel = editionMatch ? `${editionMatch[1]} → ${editionMatch[2]}` : undefined;
  const noticeMatch = html.match(/\/fr\/notice\/(\d+)\/pdf/);
  if (!noticeMatch) throw new Error("Renault notice id not found in " + pageUrl);
  const noticeId = noticeMatch[1];
  const viewerUrl = new URL(`/fr/notice/${noticeId}/pdf`, pageUrl).toString();
  const viewerHtml = await gotoHtml(b, viewerUrl);
  const pdfMatch = viewerHtml.match(/src="([^"]+\.pdf)"/i);
  if (!pdfMatch) throw new Error("Renault PDF url not found in viewer page");
  return { pdfUrl: new URL(pdfMatch[1], pageUrl).toString(), editionLabel, noticeId };
}

type PeugeotEntry = { mode: string; vehicle: string; silhouette: string; edition: string; label: string };

async function resolvePeugeot(b: BrowserCtx, target: { vehicle: string; silhouette?: string; model: string }) {
  const indexUrl = "https://public.servicebox.peugeot.com/APddb/index.html";
  const html = await gotoHtml(b, indexUrl);
  const entries: PeugeotEntry[] = [];
  const re = /onclick="dCar\('([^']+)','([^']+)','([^']+)','([^']+)',\s*this\)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[2] !== target.vehicle) continue;
    if (target.silhouette && m[3] !== target.silhouette) continue;
    const after = html.slice(m.index + m[0].length, m.index + m[0].length + 260);
    const label = (after.match(/>([^<]*\d{2}\/\d{2}\/\d{4}[^<]*)</) ?? [])[1]?.trim() ?? "";
    entries.push({ mode: m[1], vehicle: m[2], silhouette: m[3], edition: m[4], label });
  }
  if (!entries.length) throw new Error("No Peugeot APddb entries for " + target.vehicle);

  entries.sort((a, b) => a.edition.localeCompare(b.edition));
  const chosen = entries[entries.length - 1];
  const root = "https://public.servicebox.peugeot.com/APddb/";
  // The APddb JS uses currentLangue = "fr_fr"; eGuide/pdfsimple live under modeles/{vehicle}/eGuide_{silhouette}_{edition}/{lang}/index.html
  const dirs = [
    `modeles/${chosen.vehicle}/eGuide_${chosen.silhouette}_${chosen.edition}`,
    `modeles/${chosen.vehicle}/${chosen.silhouette}/${chosen.edition}`,
  ];
  const candidates: string[] = [];
  for (const d of dirs) for (const lang of ["fr_fr", "fr-FR"]) candidates.push(`${root}${d}/${lang}/index.html`);

  for (const url of candidates) {
    try {
      const t = await b.page.evaluate(async (u: string) => {
        const r = await fetch(u);
        return r.ok ? await r.text() : null;
      }, url);
      if (!t) continue;
      const src = t.match(/src="([^"]+)"/i)?.[1];
      if (src && /\.pdf/i.test(src)) {
        return {
          pdfUrl: new URL(src, url).toString(),
          editionLabel: chosen.label,
          mode: chosen.mode,
          edition: chosen.edition,
          silhouette: chosen.silhouette,
          entryUrl: url,
        };
      }
    } catch {
      /* try next candidate */
    }
  }
  throw new Error(`Could not resolve Peugeot PDF for ${target.vehicle} (edition ${chosen.edition}, mode ${chosen.mode})`);
}

// ---------------------------------------------------------------- pdf
async function openPdf(buf: Buffer): Promise<any> {
  return getDocument({
    data: new Uint8Array(buf),
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
    isEvalSupported: false,
  } as any).promise;
}

async function extractText(doc: any): Promise<string[]> {
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const text = tc.items
      .map((i: any) => (typeof i.str === "string" ? i.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    pages.push(text);
  }
  return pages;
}

async function renderPage(doc: any, pageNumber: number, scale: number): Promise<Buffer> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx as any, viewport, canvas: canvas as any }).promise;
  return canvas.toBuffer("image/png");
}

// ---------------------------------------------------------------- main
async function main() {
  await mkdir(PDF_DIR, { recursive: true });
  await mkdir(IMG_DIR, { recursive: true });

  const mongo = new MongoClient(MONGO_URI);
  await mongo.connect();
  const db = mongo.db(DB_NAME);
  const manuals = db.collection("manuals");
  const pagesCol = db.collection("pages");
  const imagesCol = db.collection("images");
  await pagesCol.createIndex({ manualId: 1, page: 1 }, { unique: true });
  await pagesCol.createIndex({ categories: 1 });
  await imagesCol.createIndex({ manualId: 1, page: 1 }, { unique: true });
  await imagesCol.createIndex({ categories: 1 });

  const browser = await chromium.launch({ executablePath: findChrome(), headless: true });
  const ctx = await browser.newContext({
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
    locale: "fr-FR",
  });
  const b: BrowserCtx = { browser, ctx, page: await ctx.newPage() };

  const sources: ManualSource[] = [
    {
      id: "renault-clio5",
      brand: "Renault",
      make: "Renault",
      model: "Clio 5",
      generation: "V (BF, 2019+)",
      pageUrl: "https://www.user-manual.renault.com/fr/renault-clio/entretien",
      source: "user-manual.renault.com",
    },
    {
      id: "peugeot-208",
      brand: "Peugeot",
      make: "Peugeot",
      model: "208",
      generation: "II (P21, 2019+)",
      pageUrl: "https://public.servicebox.peugeot.com/APddb/index.html",
      source: "public.servicebox.peugeot.com",
    },
    {
      id: "peugeot-2008",
      brand: "Peugeot",
      make: "Peugeot",
      model: "2008",
      generation: "II (P24, 2019+)",
      pageUrl: "https://public.servicebox.peugeot.com/APddb/index.html",
      source: "public.servicebox.peugeot.com",
    },
  ];

  for (const src of sources) {
    console.log(`\n=== ${src.id} (${src.make} ${src.model}) ===`);
    let pdfUrl: string | undefined;
    let editionLabel: string | undefined;
    let noticeId: string | undefined;
    let entryUrl: string | undefined;

    if (src.brand === "Renault") {
      const r = await resolveRenault(b, src.pageUrl);
      pdfUrl = r.pdfUrl; editionLabel = r.editionLabel; noticeId = r.noticeId;
    } else {
      const target = src.model === "208"
        ? { vehicle: "208.p2", silhouette: "p21", model: "208" }
        : { vehicle: "2008.p2", silhouette: "p24", model: "2008" };
      const r = await resolvePeugeot(b, target);
      pdfUrl = r.pdfUrl; editionLabel = r.editionLabel; entryUrl = r.entryUrl;
    }
    if (!pdfUrl) throw new Error("No pdf url for " + src.id);
    console.log("PDF:", pdfUrl, editionLabel ? `| edition: ${editionLabel}` : "");

    // ---- download (from a page on the same origin so fetch() is allowed)
    if (src.brand === "Renault") await gotoHtml(b, src.pageUrl);
    else await gotoHtml(b, "https://public.servicebox.peugeot.com/APddb/index.html");
    const { bytes: buf, contentType } = await fetchBytes(b, pdfUrl);
    if (!/pdf/i.test(contentType) && buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`Not a PDF (${contentType}) from ${pdfUrl}`);
    const filename = `${src.id}.pdf`;
    await writeFile(path.join(PDF_DIR, filename), buf);
    const sha256 = createHash("sha256").update(buf).digest("hex");
    console.log(`Saved ${filename} (${(buf.length / 1024 / 1024).toFixed(2)} MB, sha256 ${sha256.slice(0, 12)}…)`);

    // ---- text per page
    const pdfDoc = await openPdf(buf);
    const texts = await extractText(pdfDoc);
    const pageCount = texts.length;
    console.log(`Pages: ${pageCount}`);

    type Hit = { page: number; text: string; categories: string[] };
    const hits: Hit[] = [];
    for (let i = 0; i < texts.length; i++) {
      const cats = classify(texts[i]);
      if (cats.length) hits.push({ page: i + 1, text: texts[i], categories: cats });
    }
    console.log(`Pages with placement keywords: ${hits.length}`);

    const chosenPages: Hit[] = [];
    const seen = new Set<number>();
    for (const cat of RENDER_ORDER) {
      for (const h of hits) {
        if (chosenPages.length >= MAX_RENDER_PER_MANUAL) break;
        if (!seen.has(h.page) && h.categories.includes(cat)) {
          seen.add(h.page);
          chosenPages.push(h);
        }
      }
    }
    chosenPages.sort((a, b) => a.page - b.page);
    console.log(`Rendering ${chosenPages.length} pages → data/images/${src.id}/`);

    // ---- render selected pages
    const imgDir = path.join(IMG_DIR, src.id);
    await mkdir(imgDir, { recursive: true });
    const rendered = new Map<number, { file: string; bytes: number; sha256: string }>();
    for (const h of chosenPages) {
      try {
        const png = await renderPage(pdfDoc, h.page, RENDER_SCALE);
        const file = `page-${String(h.page).padStart(3, "0")}.png`;
        await writeFile(path.join(imgDir, file), png);
        rendered.set(h.page, { file, bytes: png.length, sha256: createHash("sha256").update(png).digest("hex") });
      } catch (e) {
        console.warn(`  ! render failed for page ${h.page}: ${(e as Error).message.split("\n")[0]}`);
      }
    }
    await pdfDoc.destroy?.();

    // ---- persist
    const crawledAt = new Date();
    const catCounts: Record<string, number> = {};
    for (const h of hits) for (const c of h.categories) catCounts[c] = (catCounts[c] ?? 0) + 1;

    await manuals.replaceOne(
      { _id: src.id as any },
      {
        _id: src.id as any,
        brand: src.brand,
        make: src.make,
        model: src.model,
        generation: src.generation ?? null,
        country: "FR",
        source: src.source,
        sourcePageUrl: entryUrl ?? src.pageUrl,
        pdfUrl,
        editionLabel: editionLabel ?? null,
        noticeId: noticeId ?? null,
        pdfFile: `data/pdfs/${filename}`,
        pdfBytes: buf.length,
        sha256,
        pageCount,
        topicPages: hits.length,
        renderedImages: rendered.size,
        categories: catCounts,
        crawledAt,
        licence: "OEM owner's manual published for free public access; keep source URL on every card, do not redistribute for commercial use without permission",
      },
      { upsert: true }
    );

    await pagesCol.deleteMany({ manualId: src.id });
    if (hits.length) {
      await pagesCol.insertMany(
        hits.map((h) => ({
          manualId: src.id,
          page: h.page,
          text: h.text,
          chars: h.text.length,
          categories: h.categories,
          image: rendered.get(h.page)?.file ?? null,
          sourcePdfUrl: pdfUrl,
        }))
      );
    }

    await imagesCol.deleteMany({ manualId: src.id });
    const imgDocs = chosenPages
      .filter((h) => rendered.has(h.page))
      .map((h) => {
        const r = rendered.get(h.page)!;
        return {
          manualId: src.id,
          page: h.page,
          file: `data/images/${src.id}/${r.file}`,
          bytes: r.bytes,
          sha256: r.sha256,
          categories: h.categories,
          caption: h.text.slice(0, 180),
          sourcePdfUrl: pdfUrl,
        };
      });
    if (imgDocs.length) await imagesCol.insertMany(imgDocs);

    console.log(`Mongo: manual upserted, ${hits.length} topic pages, ${imgDocs.length} images`);
  }

  await browser.close();

  // ---- summary
  const summary = {
    manuals: await manuals.countDocuments(),
    pages: await pagesCol.countDocuments(),
    images: await imagesCol.countDocuments(),
  };
  console.log("\nMongoDB summary:", summary);
  const perCat = await imagesCol
    .aggregate([{ $unwind: "$categories" }, { $group: { _id: { manualId: "$manualId", cat: "$categories" }, n: { $sum: 1 } } }, { $sort: { "_id.manualId": 1, "_id.cat": 1 } }])
    .toArray();
  console.log("Images per manual/category:", perCat.map((r: any) => `${r._id.manualId}/${r._id.cat}=${r.n}`).join("  "));
  await mongo.close();
}

main().catch((e) => {
  console.error("CRAWL FAILED:", e);
  process.exit(1);
});

/**
 * Compact DDG Lite search for many queries (headless Chromium, Playwright).
 *   node crawler/ddg.ts "query 1" "query 2" ...
 * Appends results to search-results.json and prints top 5 per query.
 */
import { chromium } from "playwright-core";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const base = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
const d = readdirSync(base).filter((x) => x.startsWith("chromium-")).sort().reverse()[0];
const exe = ["chrome-win64", "chrome-win"].map((s) => path.join(base, d, s, "chrome.exe")).find((p) => existsSync(p))!;
const RESULTS_FILE = path.join(import.meta.dirname, "..", "search-results.json");
const all: Record<string, { title: string; url: string }[]> = existsSync(RESULTS_FILE) ? JSON.parse(readFileSync(RESULTS_FILE, "utf8")) : {};

const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  locale: "en-US",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
});
const page = await ctx.newPage();

for (const q of process.argv.slice(2)) {
  const rows: { title: string; url: string }[] = [];
  try {
    await page.goto("https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(q), { waitUntil: "domcontentloaded", timeout: 25000 });
    await page.waitForTimeout(700);
    const r = await page.evaluate(() =>
      [...document.querySelectorAll("a.result-link")].map((a) => ({
        title: (a.textContent ?? "").trim(),
        url: (a as HTMLAnchorElement).href,
      }))
    );
    for (const x of r) {
      const m = x.url.match(/uddg=([^&]+)/);
      rows.push({ title: x.title, url: m ? decodeURIComponent(m[1]) : x.url });
    }
  } catch (e) {
    console.log(`!! ${q}: ${(e as Error).message.split("\n")[0].slice(0, 90)}`);
  }
  all[q] = rows;
  console.log(`\n## ${q}`);
  rows.slice(0, 5).forEach((x) => console.log(`  - ${x.title.slice(0, 80)} :: ${x.url}`));
}
writeFileSync(RESULTS_FILE, JSON.stringify(all, null, 2));
await browser.close();

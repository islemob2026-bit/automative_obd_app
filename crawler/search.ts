/**
 * Deep web search helper (Playwright, headless Chromium).
 * Uses DuckDuckGo Lite (works headless) + Brave Search as fallback.
 *   node crawler/search.ts "query 1" "query 2" ...
 */
import { chromium } from "playwright-core";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const base = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
const d = readdirSync(base).filter((x) => x.startsWith("chromium-")).sort().reverse()[0];
const exe = ["chrome-win64", "chrome-win"].map((s) => path.join(base, d, s, "chrome.exe")).find((p) => existsSync(p))!;

const queries = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  locale: "en-US",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
});
const page = await ctx.newPage();

function clean(u: string): string {
  const m = u.match(/uddg=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : u;
}

const RESULTS_FILE = path.join(import.meta.dirname, "..", "search-results.json");
const all: Record<string, { title: string; url: string }[]> = existsSync(RESULTS_FILE) ? JSON.parse(readFileSync(RESULTS_FILE, "utf8")) : {};
for (const q of queries) {
  const results: { title: string; url: string; snippet: string }[] = [];
  try {
    await page.goto("https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(q), { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(900);
    const rows = await page.evaluate(() => {
      const out: { title: string; url: string; snippet: string }[] = [];
      const anchors = [...document.querySelectorAll("a.result-link")];
      for (const a of anchors) {
        const tr = a.closest("tr");
        const sn = tr?.nextElementSibling?.querySelector(".result-snippet")?.textContent?.trim() ?? "";
        out.push({ title: (a.textContent ?? "").trim(), url: (a as HTMLAnchorElement).href, snippet: sn });
      }
      return out;
    });
    for (const r of rows) results.push({ ...r, url: clean(r.url) });
  } catch (e) {
    console.log(`!! DDG failed for "${q}": ${(e as Error).message.split("\n")[0]}`);
  }
  all[q] = results.map((r) => ({ title: r.title, url: r.url }));
  console.log(`\n## ${q}`);
  results.slice(0, 9).forEach((r, i) => console.log(`${i + 1}. ${r.title}\n   ${r.url}\n   ${r.snippet.slice(0, 150)}`));
}
writeFileSync(RESULTS_FILE, JSON.stringify(all, null, 2));
await browser.close();

/**
 * Visit pages with Playwright (headless) and print status/title/keywords/text snippet.
 *   node crawler/fetch-pages.ts <url> [<url> ...]
 */
import { chromium } from "playwright-core";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const base = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
const d = readdirSync(base).filter((x) => x.startsWith("chromium-")).sort().reverse()[0];
const exe = ["chrome-win64", "chrome-win"].map((s) => path.join(base, d, s, "chrome.exe")).find((p) => existsSync(p))!;

const urls = process.argv.slice(2);
const chars = Number(process.env.PAGE_CHARS ?? 900);
const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({
  locale: "fr-FR",
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  ignoreHTTPSErrors: true,
});
const page = await ctx.newPage();
for (const url of urls) {
  try {
    const r = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.waitForTimeout(1800);
    const info = await page.evaluate(() => {
      const t = document.body.innerText.replace(/\s+/g, " ");
      return {
        title: document.title,
        len: t.length,
        h: [...document.querySelectorAll("h1,h2")].map((x) => x.textContent?.trim()).filter(Boolean).slice(0, 6),
        snippet: t.slice(0, 20000),
      };
    });
    console.log(`\n========== ${url}\n[${r?.status()}] ${info.title} | textLen=${info.len}`);
    if (info.h.length) console.log("headings:", info.h.join(" | "));
    console.log(info.snippet.slice(0, chars));
  } catch (e) {
    console.log(`\n========== ${url}\nERR ${(e as Error).message.split("\n")[0].slice(0, 180)}`);
  }
}
await browser.close();

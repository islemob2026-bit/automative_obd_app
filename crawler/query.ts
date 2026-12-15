/**
 * Quick inspector for the crawled MongoDB data.
 *   node crawler/query.ts                      -> summary (manuals + counts)
 *   node crawler/query.ts list                 -> images per manual with captions
 *   node crawler/query.ts cat fuses            -> pages/images for a category
 *   node crawler/query.ts search "fusibles"    -> regex search in page text
 */
import { MongoClient } from "mongodb";

const uri = process.env.MONGO_URI ?? "mongodb://127.0.0.1:27017";
const dbName = "vehicle_data";
const [cmd = "summary", arg1 = "", arg2 = ""] = process.argv.slice(2);

const client = new MongoClient(uri);
await client.connect();
const db = client.db(dbName);
const manuals = db.collection("manuals");
const pages = db.collection("pages");
const images = db.collection("images");

if (cmd === "summary") {
  const ms = await manuals.find().toArray();
  console.log("MANUALS");
  for (const m of ms) {
    console.log(
      `- ${m._id} | ${m.make} ${m.model} ${m.generation ?? ""} | edition=${m.editionLabel ?? "?"} | pages=${m.pageCount} | topicPages=${m.topicPages} | images=${m.renderedImages} | pdf=${(m.pdfBytes / 1024 / 1024).toFixed(2)}MB`
    );
    console.log(`    src: ${m.sourcePageUrl}`);
    console.log(`    pdf: ${m.pdfUrl}`);
    console.log(`    cats: ${JSON.stringify(m.categories)}`);
  }
  console.log("\nTOTALS", {
    manuals: await manuals.countDocuments(),
    pages: await pages.countDocuments(),
    images: await images.countDocuments(),
  });
} else if (cmd === "list") {
  const filter: any = arg1 ? { manualId: arg1 } : {};
  const imgs = await images.find(filter).sort({ manualId: 1, page: 1 }).toArray();
  for (const i of imgs) {
    console.log(`${i.manualId} p${String(i.page).padStart(3, "0")} [${i.categories.join(",")}] ${i.file} (${(i.bytes / 1024).toFixed(0)}KB)`);
    console.log(`    ${i.caption.slice(0, 140)}`);
  }
  console.log(`\n${imgs.length} images`);
} else if (cmd === "cat") {
  const imgs = await images.find({ categories: arg1 }).sort({ manualId: 1, page: 1 }).toArray();
  for (const i of imgs) console.log(`${i.manualId} p${i.page} ${i.file} :: ${i.caption.slice(0, 120)}`);
  console.log(`\n${imgs.length} images in category "${arg1}"`);
} else if (cmd === "search") {
  const re = new RegExp(arg1, "i");
  const query: any = { text: re };
  if (arg2) query.manualId = arg2;
  const docs = await pages.find(query).sort({ manualId: 1, page: 1 }).limit(40).toArray();
  for (const d of docs) {
    const idx = d.text.search(re);
    const snip = idx >= 0 ? d.text.slice(Math.max(0, idx - 80), idx + 200) : d.text.slice(0, 200);
    console.log(`${d.manualId} p${d.page} [${d.categories.join(",")}] img=${d.image ?? "-"} :: ${snip}`);
  }
  console.log(`\n${docs.length} pages`);
} else {
  console.log("unknown command; use summary | list | cat <category> | search <regex>");
}
await client.close();

import fs from "node:fs";
import path from "node:path";
import { classify, isCuratedPart } from "../src/core/engineering.js";
import { prep } from "../src/core/model.js";

const ROOT = process.cwd();
const stats = {
  filesProcessed: 0,
  nx10Fixed: 0,
  recategorized: 0,
  curatedMarked: 0,
  curatedUnmarked: 0,
  totalRecords: 0,
};

function auditRecord(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return raw;
  stats.totalRecords++;
  const rec = { ...raw };
  const modelUpper = String(rec.model || "").toUpperCase();

  // Fix misclassified NX10 enclosure models (must never remain under PLC)
  if (/^NX10/i.test(modelUpper) && rec.cat !== "箱体") {
    rec.cat = "箱体";
    stats.nx10Fixed++;
  }

  // Reclaim misclassified "其他" items when model/brand matches standard classes
  const cls = classify({ ...rec, cat: rec.cat === "其他" ? "" : rec.cat });
  if ((!rec.cat || rec.cat === "其他") && cls.cat && cls.cat !== "其他") {
    rec.cat = cls.cat;
    stats.recategorized++;
  }
  if (!rec.brand && cls.brand && cls.brand !== "待核实") {
    rec.brand = cls.brand;
  }

  const hydrated = classify(rec);
  if (isCuratedPart(hydrated)) {
    rec.curated = true;
    stats.curatedMarked++;
  } else {
    if (rec.curated) delete rec.curated;
    stats.curatedUnmarked++;
  }
  return rec;
}

function processFile(filePath, pretty = false) {
  if (!fs.existsSync(filePath)) return;
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const isArr = Array.isArray(parsed);
  if (!isArr && (!parsed || !parsed.id)) return;
  const list = isArr ? parsed : [parsed];
  const updated = list.map(auditRecord);
  const out = isArr ? updated : updated[0];
  fs.writeFileSync(
    filePath,
    JSON.stringify(out, null, pretty || !isArr ? 2 : 0) + "\n",
    "utf8",
  );
  stats.filesProcessed++;
}

processFile(path.join(ROOT, "library", "base.json"), false);
processFile(path.join(ROOT, "library", "extra.json"), false);

const compRoot = path.join(ROOT, "元器件库");
if (fs.existsSync(compRoot)) {
  const compFiles = fs
    .readdirSync(compRoot, { recursive: true })
    .filter((f) => f.endsWith(".json"));
  for (const rel of compFiles) {
    processFile(path.join(compRoot, rel), rel.endsWith("catalog.json"));
  }
}

// Verify merged catalog
const readJsonSafe = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : []);
const allRaw = [];
for (const p of [path.join(ROOT, "library", "base.json"), path.join(ROOT, "library", "extra.json")]) {
  const d = readJsonSafe(p);
  if (Array.isArray(d)) allRaw.push(...d);
}
if (fs.existsSync(compRoot)) {
  for (const rel of fs.readdirSync(compRoot, { recursive: true }).filter((f) => f.endsWith(".json"))) {
    const d = readJsonSafe(path.join(compRoot, rel));
    if (Array.isArray(d)) allRaw.push(...d);
    else if (d && d.id) allRaw.push(d);
  }
}
const byId = new Map();
for (const r of allRaw) {
  if (r && r.id) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
}
const merged = prep([...byId.values()]);
const curatedCount = merged.filter((o) => o.curated).length;
const boxCount = merged.filter((o) => o.cat === "箱体").length;
const otherCount = merged.filter((o) => o.cat === "其他").length;
console.log("Audit stats:", stats);
console.log("Merged catalog verification:", { total: merged.length, curatedCount, boxCount, otherCount });

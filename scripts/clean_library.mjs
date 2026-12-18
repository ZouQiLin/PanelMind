import fs from "node:fs";
import path from "node:path";
import { classify, isBad3D, inferPins } from "../src/core/engineering.js";
import { prep } from "../src/core/model.js";

const ROOT = process.cwd();
const NO_PIN_CATS = new Set(["铭牌", "辅材", "汇流排", "箱体"]);
const DEFAULT_DEPTH = {
  断路器: 72,
  接触器: 85,
  热继电器: 70,
  继电器: 42,
  继电器底座: 38,
  电源: 98,
  PLC: 75,
  HMI触摸屏: 45,
  变频器: 145,
  软启动器: 140,
  伺服步进: 145,
  端子: 47,
  按钮指示: 52,
  熔断器: 60,
  变压器: 95,
  互感器: 45,
  仪表: 60,
  通信网络: 65,
  安全隔离: 75,
  浪涌保护: 65,
  散热温控: 55,
  插座: 60,
  附件: 45,
  汇流排: 24,
  辅材: 32,
};

function clampPins(pins, w, h) {
  return pins.map(([name, x, y, dir, z]) => {
    const cx = Math.round(Math.max(0.5, Math.min(w - 0.5, Number(x) || w / 2)) * 10) / 10;
    const cy = Math.round(Math.max(0.5, Math.min(h - 0.5, Number(y) || h / 2)) * 10) / 10;
    const d = dir || (cy >= h / 2 ? "上" : "下");
    const cz = z !== undefined && z !== null ? Math.round(Number(z) * 10) / 10 : 32;
    return [String(name), cx, cy, d, cz];
  });
}

function cleanRecord(raw, stats) {
  if (!raw || !raw.id) return null;
  const w = Number(raw.w);
  const h = Number(raw.h);
  if (!(w > 0 && h > 0)) {
    stats.dropped++;
    return null;
  }

  const rec = { ...raw };
  const cls = classify(rec);
  const cat = rec.cat || cls.cat;

  // 1. Strip broken/rotated 3D mesh references so parametric 3D model takes over cleanly
  const bad3d = isBad3D(rec, cat);
  const missingMeshFile = rec.mesh && !fs.existsSync(path.join(ROOT, "public", "assets", `${rec.mesh}.js`));
  const missingProjFile = rec.mesh && (!rec.projection || !fs.existsSync(path.join(ROOT, rec.projection.replace(/^\//, ""))));
  if (bad3d || missingMeshFile || missingProjFile) {
    if (rec.mesh) stats.meshStripped++;
    delete rec.mesh;
    delete rec.axes;
    delete rec.review;
  }

  // 2. Ensure depth d > 0
  if (!(Number(rec.d) > 0)) {
    rec.d = DEFAULT_DEPTH[cat] || 60;
    stats.depthFixed++;
  }

  // 3. Backfill / clamp pins for all electrical parts
  if (Array.isArray(rec.pins) && rec.pins.length > 0) {
    rec.pins = clampPins(rec.pins, w, h);
  } else if (!NO_PIN_CATS.has(cat)) {
    const inferred = inferPins(rec, cat) || cls.pins;
    if (Array.isArray(inferred) && inferred.length > 0) {
      rec.pins = clampPins(inferred, w, h);
      if (!rec.pinSource) rec.pinSource = "标准模板";
      stats.pinsAdded++;
    }
  }

  // 4. Normalize category/brand if uncategorized electrical MCCB/accessory
  if (!rec.cat && cls.cat !== "其他") {
    rec.cat = cls.cat;
    stats.recat++;
  }

  return rec;
}

const stats = { dropped: 0, meshStripped: 0, depthFixed: 0, pinsAdded: 0, recat: 0, filesUpdated: 0 };

function processJsonFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const isArray = Array.isArray(parsed);
  if (!isArray && (!parsed || !parsed.id)) return;
  const list = isArray ? parsed : [parsed];
  const cleaned = list.map((r) => cleanRecord(r, stats)).filter(Boolean);
  const out = isArray ? cleaned : cleaned[0];
  if (!out) return;
  fs.writeFileSync(filePath, JSON.stringify(out, null, filePath.endsWith("catalog.json") || !isArray ? 2 : 0) + "\n", "utf8");
  stats.filesUpdated++;
}

processJsonFile(path.join(ROOT, "library", "base.json"));
processJsonFile(path.join(ROOT, "library", "extra.json"));

const compFiles = fs
  .readdirSync(path.join(ROOT, "元器件库"), { recursive: true })
  .filter((f) => f.endsWith("catalog.json"));
for (const rel of compFiles) {
  processJsonFile(path.join(ROOT, "元器件库", rel));
}

// Verify merged state
const base = JSON.parse(fs.readFileSync("library/base.json", "utf8"));
const extra = fs.existsSync("library/extra.json") ? JSON.parse(fs.readFileSync("library/extra.json", "utf8")) : [];
const comp = [];
for (const rel of compFiles) {
  const d = JSON.parse(fs.readFileSync(path.join("元器件库", rel), "utf8"));
  if (Array.isArray(d)) comp.push(...d);
  else if (d && d.id) comp.push(d);
}
const byId = new Map();
for (const r of [...base, ...comp, ...extra]) {
  if (r && r.id) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
}
const merged = prep([...byId.values()]);
const remBad = merged.filter((o) => !o.healthy3d).length;
const remNoPins = merged.filter((o) => !NO_PIN_CATS.has(o.cat) && (!o.pins || !o.pins.length)).length;
console.log("Clean stats:", stats);
console.log("Merged verification:", { total: merged.length, remBad, remNoPins });

import fs from "node:fs";
import path from "node:path";
import { prep, blank, uid } from "../src/core/model.js";
import { wiring } from "../src/core/engineering.js";
import { buildTerminalStrip } from "../src/core/terminals.js";
import { createMainNameplate } from "../src/outputs/nameplate.js";
import { inspect, auditElectrical } from "../src/engine/route.js";
import {
  analyzeDucts,
  analyzeClearance,
  analyzeLayoutWarnings,
  analyzeThermal,
  analyzePowerBudget,
  analyzeDoorSwingCollision,
} from "../src/engine/auto.js";
import { buildSchematicModel } from "../src/core/schematic_model.js";
import {
  buildBomSummary,
  buildCutList,
  buildDrillTable,
  buildDoorCutoutTable,
  buildDoorCutoutSvg,
  buildFerruleRows,
  buildStockCutPlan,
  generateLayoutDxf,
  generateSchematicDxf,
  generatePdfReportHtml,
} from "../src/outputs/export.js";
import { generateNameplateDxf } from "../src/outputs/nameplate.js";

const ROOT = process.cwd();
const API_BASE = "http://127.0.0.1:18761";
const r1 = (n) => Math.round(n * 10) / 10;

async function fetchParts() {
  const res = await fetch(`${API_BASE}/parts`);
  if (!res.ok) throw new Error("Failed to fetch /parts from PanelMind server");
  return prep(await res.json());
}

const parts = await fetchParts();
const byId = new Map(parts.map((p) => [p.id, p]));
const mustPart = (id) => {
  const p = byId.get(id);
  if (!p) throw new Error(`Missing part in library: ${id}`);
  return p;
};

// Create base 800x2000x600 cabinet (mounting plate 700x1880)
let proj = {
  ...blank("S7-1500_ET200SP_标准控制柜"),
  width: 800,
  height: 2000,
  depth: 600,
  w: 700,
  h: 1880,
  box: "标准控制柜 · 1600/2000 扩展 800×2000×600",
  locationCode: "EC01",
  grid: 5,
  accessories: {
    docPocket: true,
    cabinetLight: true,
    coolingFan: true,
    groundingBar: true,
    doorGround: true,
  },
  potentials: [
    { id: "pot-l", name: "L1", label: "AC220V 火线", color: "#d51e26", gauge: "2.5 mm²", role: "ac", builtin: true },
    { id: "pot-n", name: "N", label: "AC220V 零线", color: "#70ccf3", gauge: "2.5 mm²", role: "neutral", builtin: true },
    { id: "pot-pe", name: "PE", label: "保护地线", color: "#008545", gauge: "2.5 mm²", role: "earth", builtin: true },
    { id: "pot-24p", name: "+24V", label: "DC24V 逻辑正极", color: "#1541b5", gauge: "1.5 mm²", role: "plus", builtin: true },
    { id: "pot-24m", name: "0V", label: "DC24V 公共负极", color: "#265ec3", gauge: "1.5 mm²", role: "zero", builtin: true },
    { id: "pot-do", name: "DC24V_DO", label: "继电器驱动 0V", color: "#1d4ed8", gauge: "1.0 mm²", role: "control", builtin: false },
  ],
};

const items = [];
const lines = [];

const addPart = (partId, tag, face, x, y, extra = {}) => {
  const tpl = mustPart(partId);
  const obj = {
    ...structuredClone(tpl),
    key: uid(),
    tag,
    face,
    x: r1(x),
    y: r1(y),
    ...extra,
  };
  items.push(obj);
  return obj;
};

const addRail = (tag, x, y, w) => {
  const obj = {
    key: uid(),
    kind: "rail",
    name: "导轨",
    tag,
    face: 0,
    x: r1(x),
    y: r1(y),
    w: r1(w),
    h: 35,
    pins: [],
  };
  items.push(obj);
  return obj;
};

const addDuct = (tag, face, x, y, w, h, ductType = "mixed") => {
  const obj = {
    key: uid(),
    kind: "duct",
    name: "线槽",
    tag,
    face,
    x: r1(x),
    y: r1(y),
    w: r1(w),
    h: r1(h),
    d: face === 1 ? 22 : 50,
    ductType,
    pins: [],
  };
  items.push(obj);
  return obj;
};

// Vertical side ducts (50x50 mm)
addDuct("WDV1", 0, 16, 16, 50, 1848, "power");
addDuct("WDV2", 0, 634, 16, 50, 1848, "signal");

// 8 Horizontal ducts (50x50 mm, clear span x=66..634, w=568)
const hDuctYs = [16, 246, 500, 700, 880, 1060, 1240, 1814];
hDuctYs.forEach((dy, idx) => {
  const dtype = idx <= 1 ? "power" : "signal";
  addDuct(`WDH${idx + 1}`, 0, 66, dy, 568, 50, dtype);
});

// Row 1 (y band 66..246, centerY=156): AC220V Breakers + Dual 24V/10A PSUs + PROFINET Switch
addRail("R1", 74, 156 - 17.5, 552);
const qf0 = addPart("A9F18232", "QF0", 0, 88, 156 - 42.5, { elecParams: { curve: "C型 (配电)", ratedCurrent: "32A" } }).key ? items.at(-1) : null;
const mkBreaker = (id, tag, x, amps) =>
  byId.has(id)
    ? addPart(id, tag, 0, x, 156 - 42.5, { elecParams: { curve: "C型 (配电)", ratedCurrent: `${amps}A` } })
    : addPart("A9F18216", tag, 0, x, 156 - 42.5, { model: `A9F182${amps}`, elecParams: { curve: "C型 (配电)", ratedCurrent: `${amps}A` } });
// Re-clean Row 1 without extra qf0
items.pop();
const b0 = mkBreaker("A9F18216", "QF0", 88, 32);
const b1 = mkBreaker("A9F18216", "QF1", 130, 16);
const b2 = mkBreaker("A9F18206", "QF2", 172, 6);
const b3 = mkBreaker("A9F18210", "QF3", 214, 10);
const b4 = mkBreaker("A9F18210", "QF4", 256, 10);
const ps1 = addPart("SIE.6EP1334-1LB00", "PS1", 0, 314, 156 - 62.5, { elecParams: { ratedCurrent: "10A" } });
const ps2 = addPart("SIE.6EP1334-1LB00", "PS2", 0, 396, 156 - 62.5, { elecParams: { ratedCurrent: "10A" } });
const sw1 = addPart("SIE.6GK5005-0BA00-1AB2", "SW1", 0, 486, 156 - 50, { elecParams: { ip: "192.168.0.10", commMode: "PROFINET / S7" } });

// Row 2 (y band 296..500, centerY=398): S7-1500 CPU 1511 + ET 200SP IM155-6 PN + 4xDI16 + 3xDQ16 + 3xAI8 + 3xAQ4 + Server
addRail("R2", 74, 398 - 17.5, 552);
const a1 = addPart("SIE.6ES7511-1AK02-0AB0", "A1", 0, 88, 398 - 73.5, { elecParams: { ip: "192.168.0.1", commMode: "PNP 源型 (1M→0V)", dcCurrentA: "0.7" } });
let etX = 148;
const a2 = addPart("SIE.6ES7155-6AA02-0BN0.FULL", "A2", 0, etX, 398 - 58.5, { elecParams: { ip: "192.168.0.2", commMode: "PROFINET / S7", dcCurrentA: "0.4" } });
etX += 50;
const diMods = [];
for (let i = 1; i <= 4; i++) {
  diMods.push(addPart("SIE.6ES7131-6BH01-0BA0.FULL", `DI${i}`, 0, etX, 398 - 58.5, { elecParams: { dcCurrentA: "0.18" } }));
  etX += 15;
}
const dqMods = [];
for (let i = 1; i <= 3; i++) {
  dqMods.push(addPart("SIE.6ES7132-6BH01-0BA0.FULL", `DQ${i}`, 0, etX, 398 - 58.5, { elecParams: { dcCurrentA: "0.2" } }));
  etX += 15;
}
const aiMods = [];
for (let i = 1; i <= 3; i++) {
  aiMods.push(addPart("SIE.6ES7134-6GF00-0AA1.FULL", `AI${i}`, 0, etX, 398 - 58.5, { elecParams: { dcCurrentA: "0.25" } }));
  etX += 15;
}
const aqMods = [];
for (let i = 1; i <= 3; i++) {
  aqMods.push(addPart("SIE.6ES7135-6HD00-0BA1.FULL", `AQ${i}`, 0, etX, 398 - 58.5, { elecParams: { dcCurrentA: "0.25" } }));
  etX += 15;
}
const sm1 = addPart("SIE.6ES7193-6PA00-0AA0", "SM1", 0, etX, 398 - 58.5);

// Row 3 (y band 550..700, centerY=625): 48x Slim DC24V Relays KA1..KA48 (3 groups x 16)
addRail("R3", 74, 625 - 17.5, 552);
const relays = [];
for (let i = 0; i < 48; i++) {
  const grp = Math.floor(i / 16);
  const rx = 90 + i * 6.2 + grp * 14;
  relays.push(
    addPart("PHOENIX.PLC-RSC-24DC-21", `KA${i + 1}`, 0, rx, 625 - 40, {
      elecParams: { coilVoltage: "DC24V", ratedCurrent: "6A" },
    }),
  );
}

// Helper to place terminal strip explicitly on a row
const addStrip = (cfg, x, centerY) => {
  const st = buildTerminalStrip(cfg);
  st.x = r1(x);
  st.y = r1(centerY - st.h / 2);
  items.push(st);
  return st;
};

// Row 4 (y band 750..880, centerY=815): XT_DI1 (32) + XT_DI2 (32) + XT_24V (16)
addRail("R4", 74, 815 - 17.5, 552);
const xtDi1 = addStrip({ tag: "XT_DI1", seriesId: "uk25", count: 32, presetType: "generic", startNo: 1 }, 84, 815);
const xtDi2 = addStrip({ tag: "XT_DI2", seriesId: "uk25", count: 32, presetType: "generic", startNo: 33 }, 84 + xtDi1.w + 14, 815);
const xt24 = addStrip(
  {
    tag: "XT_24V",
    seriesId: "pt25",
    count: 16,
    presetType: "dc24",
    bridges: [0, 1, 2, 4, 5, 6],
  },
  84 + xtDi1.w + 14 + xtDi2.w + 14,
  815,
);

// Row 5 (y band 930..1060, centerY=995): XT_DO1 (32) + XT_DO2 (32) + XT_AC (6)
addRail("R5", 74, 995 - 17.5, 552);
const xtDo1 = addStrip({ tag: "XT_DO1", seriesId: "uk25", count: 32, presetType: "generic", startNo: 1 }, 84, 995);
const xtDo2 = addStrip({ tag: "XT_DO2", seriesId: "uk25", count: 32, presetType: "generic", startNo: 33 }, 84 + xtDo1.w + 14, 995);
const xtAc = addStrip({ tag: "XT_AC", seriesId: "uk4", count: 6, presetType: "power" }, 84 + xtDo1.w + 14 + xtDo2.w + 14, 995);

// Row 6 (y band 1110..1240, centerY=1175): XT_DO3 (32) + XT_AI1 (24) + XT_AI2 (24)
addRail("R6", 74, 1175 - 17.5, 552);
const xtDo3 = addStrip({ tag: "XT_DO3", seriesId: "uk25", count: 32, presetType: "generic", startNo: 65 }, 84, 1175);
const xtAi1 = addStrip({ tag: "XT_AI1", seriesId: "uk25", count: 24, presetType: "generic", startNo: 1 }, 84 + xtDo3.w + 14, 1175);
const xtAi2 = addStrip({ tag: "XT_AI2", seriesId: "uk25", count: 24, presetType: "generic", startNo: 25 }, 84 + xtDo3.w + 14 + xtAi1.w + 14, 1175);

// Row 7 (y band 1290..1814, centerY=1360): XT_AQ1 (24) + PE Bar + N Bar
addRail("R7", 74, 1360 - 17.5, 552);
const xtAq1 = addStrip({ tag: "XT_AQ1", seriesId: "uk25", count: 24, presetType: "generic", startNo: 1 }, 84, 1360);
const peBar = addPart("BUSBAR.PE-12", "PE", 0, 84 + xtAq1.w + 36, 1740);
const nBar = addPart("BUSBAR.N-12", "N", 0, 84 + xtAq1.w + 36 + 120, 1740);

// Front Door (Face 1: 800x2000): ONLY 15-inch TP1500 Comfort HMI + Main Nameplate + Door Wire Ducts
const hmi1 = addPart("SIE.6AV2124-0QC02-0AX1", "HMI1", 1, 192.5, 340, {
  elecParams: { ip: "192.168.0.20", commMode: "PROFINET / S7", dcCurrentA: "0.9" },
});
addDuct("WD_M1", 1, 30, 120, 28, 1700, "signal");
addDuct("WD_M2", 1, 58, 676, 360, 28, "signal");

// Build base project before nameplate helper so createMainNameplate puts NP1 cleanly
proj = { ...proj, items, lines };
proj = createMainNameplate(proj, {
  style: "black",
  specId: "main_std",
  w: 220,
  h: 90,
  title: "西门子 S7-1500 PLC 主控柜",
  voltage: "AC220V 50Hz / DC24V",
  power: "2×10A · 64DI/48DQ/24AI/12AQ",
  serial: "PM-1500-2026-001",
  maker: "智能电气成套事业部",
});
// Position main nameplate nicely above the 15-inch HMI
const npItem = proj.items.find((o) => o.cat === "铭牌");
if (npItem) {
  npItem.x = r1((proj.width - npItem.w) / 2);
  npItem.y = 190;
}

// Helper to resolve pin index by pin name
const pinIdx = (dev, pinName) => {
  const idx = (dev.pins || []).findIndex(([pn]) => String(pn).trim() === pinName);
  if (idx < 0) throw new Error(`Pin "${pinName}" not found on ${dev.tag} (${dev.model})`);
  return idx;
};

const addWire = (devA, pNameA, devB, pNameB, role, wireNo, gauge) => {
  const ia = typeof pNameA === "number" ? pNameA : pinIdx(devA, pNameA);
  const ib = typeof pNameB === "number" ? pNameB : pinIdx(devB, pNameB);
  proj.lines.push({
    id: uid(),
    a: { key: devA.key, i: ia },
    b: { key: devB.key, i: ib },
    role,
    color: wiring[role]?.[2] || "#1d4ed8",
    wireNo,
    gauge,
  });
};

// 1. AC220V Incoming & Distribution (XT_AC -> QF0 -> QF1 -> PS1/PS2, N/PE busbars)
addWire(xtAc, 0, b0, "1", "ac", "L10", "4.0 mm²");
addWire(xtAc, 6, b0, "3", "neutral", "N10", "4.0 mm²"); // pos3 on power preset is N -> index 6
addWire(xtAc, 8, peBar, "PE1", "earth", "PE", "4.0 mm²"); // pos4 is PE -> index 8
addWire(b0, "2", b1, "1", "ac", "L11", "2.5 mm²");
addWire(b0, "4", nBar, "N1", "neutral", "N11", "2.5 mm²");
addWire(b1, "2", ps1, "L", "ac", "L12", "2.5 mm²");
addWire(b1, "4", ps1, "N", "neutral", "N12", "2.5 mm²");
addWire(ps1, "L", ps2, "L", "ac", "L12", "2.5 mm²");
addWire(ps1, "N", ps2, "N", "neutral", "N12", "2.5 mm²");
addWire(ps1, "PE", peBar, "PE2", "earth", "PE", "2.5 mm²");
addWire(ps2, "PE", peBar, "PE3", "earth", "PE", "2.5 mm²");
addWire(b1, "2", b4, "1", "ac", "L11", "2.5 mm²");
addWire(nBar, "N2", b4, "3", "neutral", "N11", "2.5 mm²");

// 2. Dual DC24V Distribution: PS1 -> QF2 -> XT_24V -> CPU/IM155/SW1/HMI1 + ET200SP modules
addWire(ps1, "+V1", b2, "1", "plus", "+24V_IN1", "2.5 mm²");
addWire(ps1, "-V1", b2, "3", "zero", "0V_IN1", "2.5 mm²");
addWire(b2, "2", xt24, 0, "plus", "+24V", "2.5 mm²"); // pos0 = 24V
addWire(b2, "4", xt24, 8, "zero", "0V", "2.5 mm²"); // pos4 = 0V

// Logic 24V loads from XT_24V (pos 1,2,3 = +24V; pos 5,6,7 = 0V)
addWire(xt24, 2, a1, "-X80:1", "plus", "+24V", "1.5 mm²");
addWire(xt24, 10, a1, "-X80:2", "zero", "0V", "1.5 mm²");
addWire(xt24, 4, a2, "1L+", "plus", "+24V", "1.5 mm²");
addWire(xt24, 12, a2, "1M", "zero", "0V", "1.5 mm²");
addWire(xt24, 6, sw1, "L+", "plus", "+24V", "1.0 mm²");
addWire(xt24, 14, sw1, "M", "zero", "0V", "1.0 mm²");
addWire(sw1, "PE", peBar, "PE4", "earth", "PE", "2.5 mm²");
addWire(a2, "PE", peBar, "PE5", "earth", "PE", "2.5 mm²");

// Cross-door HMI1 power & PE
addWire(a1, "-X80:3", hmi1, "L+", "plus", "+24V", "1.5 mm²");
addWire(a1, "-X80:4", hmi1, "M", "zero", "0V", "1.5 mm²");
addWire(peBar, "PE6", hmi1, "PE", "earth", "PE", "2.5 mm²");

// Daisy-chain 24V L+ / M across ET 200SP IO modules (from IM155 2L+/2M -> DI1..DI4 -> DQ1..DQ3 -> AI1..AI3 -> AQ1..AQ3)
const etIoList = [...diMods, ...dqMods, ...aiMods, ...aqMods];
addWire(a2, "2L+", etIoList[0], "L+", "plus", "+24V", "1.5 mm²");
addWire(a2, "2M", etIoList[0], "M", "zero", "0V", "1.5 mm²");
for (let i = 0; i < etIoList.length - 1; i++) {
  addWire(etIoList[i], "L+", etIoList[i + 1], "L+", "plus", "+24V", "1.5 mm²");
  addWire(etIoList[i], "M", etIoList[i + 1], "M", "zero", "0V", "1.5 mm²");
}

// 3. PS2 -> QF3 -> Relay 0V common distribution (XT_24V pos 8..15 -> 6 relay groups of 8)
addWire(ps2, "+V1", b3, "1", "plus", "+24V_DO", "2.5 mm²");
addWire(ps2, "-V1", b3, "3", "zero", "0V_DO", "2.5 mm²");
addWire(b3, "2", xt24, 16, "plus", "+24V_DO", "2.5 mm²"); // pos8
addWire(b3, "4", xt24, 24, "zero", "0V_DO", "2.5 mm²"); // pos12

for (let g = 0; g < 6; g++) {
  const startR = g * 8;
  // Use separate terminal slot pos(10 + g) on XT_24V for each relay bank 0V return
  const slotIdx = (10 + g) * 2;
  addWire(xt24, slotIdx, relays[startR], "A2", "zero", "0V_DO", "1.0 mm²");
  for (let k = 0; k < 7; k++) {
    addWire(relays[startR + k], "A2", relays[startR + k + 1], "A2", "zero", "0V_DO", "1.0 mm²");
  }
}

// 4. PROFINET Ethernet Topology: CPU1511 -> SW1 -> IM155 & SW1 -> HMI1 (cross-door)
addWire(a1, "P1 R", sw1, "P1", "eth", "ETH_PLC", "Cat5e 网线");
addWire(sw1, "P2", a2, "P1R", "eth", "ETH_ET", "Cat5e 网线");
addWire(sw1, "P3", hmi1, "PN1", "eth", "ETH_HMI", "Cat5e 网线");

// 5. 64 Digital Inputs (4xDI16 -> XT_DI1 + XT_DI2)
for (let m = 0; m < 4; m++) {
  const mod = diMods[m];
  const tb = m < 2 ? xtDi1 : xtDi2;
  const basePos = (m % 2) * 16;
  for (let ch = 0; ch < 16; ch++) {
    const byteIdx = m * 2 + (ch >= 8 ? 1 : 0);
    const bitIdx = ch % 8;
    const wNo = `DI${byteIdx}.${bitIdx}`;
    addWire(mod, `I${ch}`, tb, (basePos + ch) * 2, "control", wNo, "1.0 mm²");
  }
}

// 6. 48 Digital Outputs (3xDQ16 -> KA1..KA48 A1 coils)
for (let m = 0; m < 3; m++) {
  const mod = dqMods[m];
  for (let ch = 0; ch < 16; ch++) {
    const rIdx = m * 16 + ch;
    const byteIdx = m * 2 + (ch >= 8 ? 1 : 0);
    const bitIdx = ch % 8;
    const wNo = `DQ${byteIdx}.${bitIdx}`;
    addWire(mod, `Q${ch}`, relays[rIdx], "A1", "control", wNo, "1.0 mm²");
  }
}

// 7. 48 Relay Dry Contacts (COM 11 + NO 14 -> XT_DO1, XT_DO2, XT_DO3 independent 2-wire per channel)
const doStrips = [xtDo1, xtDo2, xtDo3];
for (let i = 0; i < 48; i++) {
  const strip = doStrips[Math.floor(i / 16)];
  const posCom = (i % 16) * 2;
  const posNo = posCom + 1;
  const numStr = String(i + 1).padStart(2, "0");
  addWire(relays[i], "11", strip, posCom * 2, "control", `DO${numStr}C`, "1.0 mm²");
  addWire(relays[i], "14", strip, posNo * 2, "control", `DO${numStr}O`, "1.0 mm²");
}

// 8. 24 Analog Inputs (3xAI8 -> XT_AI1 + XT_AI2, 2 wires per channel: AI+ & AI-)
for (let m = 0; m < 3; m++) {
  const mod = aiMods[m];
  for (let ch = 0; ch < 8; ch++) {
    const absCh = m * 8 + ch;
    const strip = absCh < 12 ? xtAi1 : xtAi2;
    const posP = (absCh % 12) * 2;
    const posM = posP + 1;
    const numStr = String(absCh + 1).padStart(2, "0");
    addWire(mod, `AI${ch}+`, strip, posP * 2, "comm", `AI${numStr}+`, "0.75 mm²");
    addWire(mod, `AI${ch}-`, strip, posM * 2, "comm", `AI${numStr}-`, "0.75 mm²");
  }
}

// 9. 12 Analog Outputs (3xAQ4 -> XT_AQ1, 2 wires per channel: AQ+ & M)
for (let m = 0; m < 3; m++) {
  const mod = aqMods[m];
  for (let ch = 0; ch < 4; ch++) {
    const absCh = m * 4 + ch;
    const posP = absCh * 2;
    const posM = posP + 1;
    const numStr = String(absCh + 1).padStart(2, "0");
    addWire(mod, `AQ${ch}+`, xtAq1, posP * 2, "comm", `AQ${numStr}+`, "0.75 mm²");
    addWire(mod, `M${ch}`, xtAq1, posM * 2, "comm", `AQ${numStr}-`, "0.75 mm²");
  }
}

// Save to PanelMind disk backend
const saveRes = await fetch(`${API_BASE}/projects/save`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: API_BASE },
  body: JSON.stringify({
    id: "S7_1500_ET200SP_标准控制柜",
    projectName: "S7-1500_ET200SP_标准控制柜",
    activeIdx: 0,
    cabinets: [proj],
    auto: false,
  }),
});
if (!saveRes.ok) throw new Error(`Save failed: ${saveRes.status}`);
const savedMeta = await saveRes.json();

// Run full engineering diagnostics
const { issues: geoIssues, routes } = inspect(proj);
const elecIssues = auditElectrical(proj, routes);
const ductStats = analyzeDucts(proj, routes);
const clearanceTips = analyzeClearance(proj);
const layoutWarn = analyzeLayoutWarnings(proj, 0);
const thermal = analyzeThermal(proj);
const powerBudget = analyzePowerBudget(proj);
const swing = analyzeDoorSwingCollision(proj);
const schModel = buildSchematicModel(proj, routes);

// Export full delivery package files
const outDir = path.join(ROOT, "projects", "交付包_西门子S7-1500_ET200SP控制柜");
fs.mkdirSync(outDir, { recursive: true });

const csvCell = (v) =>
  '"' + String(v ?? "").replace(/^[=+@\-]/, "'$&").replaceAll('"', '""') + '"';

const bom = buildBomSummary(proj);
fs.writeFileSync(
  path.join(outDir, "BOM_采购清单.csv"),
  "\uFEFF" +
    [
      ["序号", "类别", "品牌", "型号/规格", "名称", "数量", "尺寸/长度", "包含位号", "安装面"],
      ...bom.map((r) => [r.index, r.cat, r.brand, r.model, r.name, r.qty, r.dims, r.tags, r.face]),
    ]
      .map((r) => r.map(csvCell).join(","))
      .join("\r\n"),
  "utf8",
);

const cuts = buildCutList(proj, routes, 60);
fs.writeFileSync(
  path.join(outDir, "导线三维下料表.csv"),
  "\uFEFF" +
    [
      ["序号", "线号", "起点", "终点", "安装面", "用途", "线色", "选定线径", "建议线径", "线径校核", "状态", "三维净长mm", "参考下料mm"],
      ...cuts.map((r) => [r.index, r.wireNo, r.from, r.to, r.face, r.roleName, r.colorName, r.gauge, r.suggestedGauge, r.gaugeWarning || "通过", r.status, r.netLen, r.cutLen]),
    ]
      .map((r) => r.map(csvCell).join(","))
      .join("\r\n"),
  "utf8",
);

const ferrules = buildFerruleRows(proj, routes);
fs.writeFileSync(
  path.join(outDir, "号码管打号机清单.csv"),
  "\uFEFF" +
    [
      ["线号", "端头", "本端端子", "对端去向", "打印内容", "套管规格", "线色", "线径"],
      ...ferrules.map((r) => [r.wireNo, r.endSide, r.localTerminal, r.remoteTerminal, r.labelText, r.sleeveSpec, r.colorName, r.gauge]),
    ]
      .map((r) => r.map(csvCell).join(","))
      .join("\r\n"),
  "utf8",
);

const doorCutouts = buildDoorCutoutTable(proj);
fs.writeFileSync(
  path.join(outDir, "前柜门开孔CNC坐标表.csv"),
  "\uFEFF" +
    [
      ["序号", "位号", "型号", "开孔规格", "中心距左边缘X(mm)", "中心距下边缘Y(mm)", "中心距上边缘Y(mm)", "状态"],
      ...doorCutouts.map((r) => [r.index, r.tag, r.model, r.specText, r.cx, r.cyBot, r.cyTop, r.status]),
    ]
      .map((r) => r.map(csvCell).join(","))
      .join("\r\n"),
  "utf8",
);

fs.writeFileSync(path.join(outDir, "前柜门开孔图.svg"), '<?xml version="1.0" encoding="UTF-8"?>\n' + buildDoorCutoutSvg(proj), "utf8");
fs.writeFileSync(path.join(outDir, "安装板与柜门开孔图.dxf"), generateLayoutDxf(proj, routes), "utf8");
fs.writeFileSync(path.join(outDir, "电气原理图.dxf"), generateSchematicDxf(proj, routes), "utf8");
fs.writeFileSync(path.join(outDir, "铭牌雕刻图.dxf"), generateNameplateDxf(proj), "utf8");
fs.writeFileSync(path.join(outDir, "工程生产包.html"), generatePdfReportHtml(proj, routes), "utf8");

const diagnostics = {
  savedMeta,
  itemCount: proj.items.length,
  lineCount: proj.lines.length,
  routedCount: routes.filter((r) => r.path).length,
  unroutedCount: routes.filter((r) => !r.path).length,
  crossDoorCount: routes.filter((r) => r.crossDoor).length,
  geoIssues,
  elecIssues,
  ductStats,
  clearanceTips,
  layoutWarnings: {
    overlaps: layoutWarn.overlapList,
    tightDucts: layoutWarn.tightDucts,
  },
  thermal,
  powerBudget: {
    capacityA: powerBudget.capacityA,
    totalA: powerBudget.totalA,
    designA: powerBudget.designA,
    loadPct: powerBudget.loadPct,
    overload: powerBudget.overload,
    recommendation: powerBudget.recommendation,
  },
  doorSwingCollisions: swing.collisions,
  drillsCount: buildDrillTable(proj).length,
  doorCutouts,
  stockCutPlan: buildStockCutPlan(proj, 2000),
  schematic: {
    totalSheets: schModel.sheets.length,
    sheetTitles: schModel.sheets.map((s) => `${s.pageCode} ${s.title} (${s.wireIds.length}线)`),
    audit: schModel.audit,
    compliance: {
      allGatesPassed: schModel.compliance.allGatesPassed,
      errorCount: schModel.compliance.errorCount,
      gates: schModel.compliance.gates,
      errors: schModel.compliance.errors,
    },
  },
};

fs.writeFileSync(
  path.join(outDir, "工程诊断报告.json"),
  JSON.stringify(diagnostics, null, 2) + "\n",
  "utf8",
);

console.log(JSON.stringify({
  savedId: savedMeta.id,
  items: diagnostics.itemCount,
  lines: diagnostics.lineCount,
  routed: diagnostics.routedCount,
  unrouted: diagnostics.unroutedCount,
  crossDoor: diagnostics.crossDoorCount,
  geoIssues,
  elecIssues,
  overlaps: layoutWarn.overlapList.length,
  tightDucts: layoutWarn.tightDucts.length,
  overloadedDucts: ductStats.filter((d) => d.overload).map((d) => `${d.tag}:${d.wireCount}线(${d.fillPct}%)`),
  powerBudget: diagnostics.powerBudget,
  thermal: { totalWatts: thermal.totalWatts, internalC: thermal.internalC, withFanInternalC: thermal.withFanInternalC, fanSufficient: thermal.fanSufficient },
  swingCollisions: swing.collisions.length,
  schematicSheets: schModel.sheets.length,
  overloadedPins: schModel.audit.overloadedPins,
  compliancePassed: schModel.compliance.allGatesPassed,
  gates: schModel.compliance.gates,
}, null, 2));

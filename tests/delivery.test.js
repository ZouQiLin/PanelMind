import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {
  classify,
  getPartCutout,
  getPartMountHoles,
  suggestWireGauge,
  isCuratedPart,
} from "../src/core/engineering.js";
import {
  analyzePowerBudget,
  analyzeThermal,
  analyzeDoorSwingCollision,
} from "../src/engine/auto.js";
import { buildTerminalStrip, toggleTerminalBridge } from "../src/core/terminals.js";
import { buildSchematicModel, syncEquipotentialWireNo } from "../src/core/schematic_model.js";
import {
  buildDoorCutoutTable,
  buildDoorCutoutSvg,
  buildFerruleRows,
  buildDrillTable,
  buildCutList,
} from "../src/outputs/export.js";
import { generateFullDeliveryBookHtml } from "../src/outputs/schematic_pdf.js";
import { blank, prep, wiredDemo } from "../src/core/model.js";
import { inspect } from "../src/engine/route.js";
import { CIRCUIT_PRESETS, insertCircuit } from "../src/engine/circuits.js";

test("V3.0: 柜门真实开孔规格、安装孔分级与 NX10/精选核验库清洗", () => {
  // 1. Cutout specifications
  const btn22 = getPartCutout({ cat: "按钮指示", model: "XB2BA31C", name: "绿色按钮", w: 30, h: 40 });
  assert.equal(btn22.shape, "circle");
  assert.equal(btn22.dia, 22.5);
  assert.equal(btn22.verified, true);

  const hmi = getPartCutout({ cat: "HMI触摸屏", model: "6AV2123-2GB03-0AX0 KTP700", name: "7寸屏", w: 214, h: 158 });
  assert.equal(hmi.shape, "rect");
  assert.equal(hmi.w, 197);
  assert.equal(hmi.h, 141);
  assert.equal(hmi.verified, true);

  const meter = getPartCutout({ cat: "仪表", model: "6L2-A", name: "电流表", w: 96, h: 96 });
  assert.deepEqual([meter.w, meter.h, meter.verified], [91, 91, true]);

  assert.equal(getPartCutout({ cat: "铭牌", model: "NP1", w: 120, h: 50 }), null);

  // 2. Mounting holes verified vs estimated
  const railHoles = getPartMountHoles({ kind: "rail", tag: "R1", name: "导轨", x: 50, y: 100, w: 400, h: 35 });
  assert.ok(railHoles.length >= 3);
  assert.ok(railHoles.every((h) => h.verified === true));

  const vfdHoles = getPartMountHoles({ cat: "变频器", tag: "U1", model: "ATV320U15N4C", x: 100, y: 200, w: 105, h: 143 });
  assert.equal(vfdHoles.length, 4);
  assert.ok(vfdHoles.every((h) => h.verified === true));

  // 3. NX10 forced out of PLC into 箱体 & curated classification
  const nx = classify({ id: "NX10-10080", model: "NX10-10080/30", cat: "PLC", brand: "正泰", w: 760, h: 920, d: 200 });
  assert.equal(nx.cat, "箱体");
  assert.equal(nx.curated, false);

  const siemensPlc = classify({ id: "S7-200-SR40", model: "6ES7288-1SR40-0AA1", brand: "西门子", cat: "PLC", w: 125, h: 100, d: 75 });
  assert.equal(isCuratedPart(siemensPlc), true);
});

test("V3.0: 线径自动校核、24V 电源预算、热设计风机闭环与 3D 动态扫掠干涉", () => {
  // 1. Wire gauge suggestion & mismatch warning
  const vfd = { cat: "变频器", model: "ATV320U75N4C", elecParams: { motorKw: "7.5" } };
  const qf = { cat: "断路器", model: "NSX100", elecParams: { ratedCurrent: "25" } };
  const chkFail = suggestWireGauge({ role: "l1", gauge: "1.5 mm²" }, qf, vfd);
  assert.equal(chkFail.mismatch, true);
  assert.equal(chkFail.recommended, "4.0 mm²");

  const chkOk = suggestWireGauge({ role: "l1", gauge: "4.0 mm²" }, qf, vfd);
  assert.equal(chkOk.mismatch, false);

  // 2. 24V power budget overload & capacity
  const baseProj = blank("电源校验");
  const overloadProj = {
    ...baseProj,
    items: [
      { key: "ps", kind: "part", cat: "电源", tag: "PS1", model: "HDR-60-24", face: 0, x: 50, y: 50, w: 52, h: 90, d: 55, pins: [] },
      { key: "p1", kind: "part", cat: "PLC", tag: "A1", model: "6ES7288-1SR40", face: 0, x: 120, y: 50, w: 125, h: 100, d: 75, elecParams: { dcCurrentA: "1.2" }, pins: [] },
      { key: "h1", kind: "part", cat: "HMI触摸屏", tag: "HMI1", model: "KTP700", face: 1, x: 100, y: 100, w: 214, h: 158, d: 45, elecParams: { dcCurrentA: "1.2" }, pins: [] },
    ],
  };
  const pb = analyzePowerBudget(overloadProj);
  assert.equal(pb.capacityA, 2.5);
  assert.equal(pb.totalA, 2.4);
  assert.equal(pb.overload, true);

  // 3. Thermal closed-loop with coolingFan accessory
  const hotProj = {
    ...baseProj,
    width: 500,
    height: 600,
    depth: 250,
    accessories: { coolingFan: true },
    items: [
      { key: "u1", kind: "part", cat: "变频器", tag: "U1", model: "ATV320", face: 0, x: 100, y: 100, w: 105, h: 180, d: 150, pins: [] },
      { key: "u2", kind: "part", cat: "变频器", tag: "U2", model: "ATV320", face: 0, x: 240, y: 100, w: 105, h: 180, d: 150, pins: [] },
    ],
  };
  const th = analyzeThermal(hotProj);
  assert.ok(th.installedAirflowM3h >= 55);
  assert.ok(th.withFanInternalC <= th.internalC);

  // 4. Door swing sweep collision detection (shallow cabinet with deep VFD vs door HMI)
  const collideProj = {
    ...blank("扫掠测试"),
    width: 600,
    height: 800,
    depth: 130,
    w: 540,
    h: 720,
    items: [
      { key: "qf", kind: "part", cat: "断路器", tag: "QF1", face: 0, x: 200, y: 200, w: 80, h: 120, d: 110, pins: [] },
      { key: "hm", kind: "part", cat: "HMI触摸屏", tag: "HMI1", face: 1, x: 210, y: 210, w: 180, h: 130, d: 45, pins: [] },
    ],
  };
  const swing = analyzeDoorSwingCollision(collideProj);
  assert.ok(swing.collisions.length > 0);
});

test("V3.0: 端子排物理短接片同步、同电位线号联动与整柜完整交付包生成", () => {
  // 1. Terminal bridges sync across 2D/3D/schematic (=XT)
  let strip = buildTerminalStrip({ tag: "XT2", seriesId: "pt25", count: 10, presetType: "dc24" });
  assert.deepEqual(strip.terminalMeta.bridges, [0, 1, 2, 4, 5, 6]);
  strip = toggleTerminalBridge(strip, 7);
  assert.ok(strip.terminalMeta.bridges.includes(7));

  const projWithBridge = {
    ...blank("短接测试"),
    items: [strip],
    lines: [],
  };
  const mBridge = buildSchematicModel(projWithBridge, []);
  const xtSheetRows = mBridge.terminalStrips[0].rows;
  assert.equal(xtSheetRows[2].bridgedWithPrev, true);

  // 2. syncEquipotentialWireNo propagates across connected net
  const netProj = {
    ...blank("等电位测试"),
    items: [
      { key: "a", kind: "part", cat: "电源", tag: "PS1", face: 0, x: 20, y: 20, w: 50, h: 80, d: 60, pins: [["+V", 10, 10, "下"]] },
      { key: "b", kind: "part", cat: "PLC", tag: "A1", face: 0, x: 120, y: 20, w: 90, h: 80, d: 60, pins: [["L+", 10, 10, "上"]] },
      { key: "c", kind: "part", cat: "继电器", tag: "KA1", face: 0, x: 240, y: 20, w: 22, h: 70, d: 60, pins: [["A1", 10, 10, "上"]] },
    ],
    lines: [
      { id: "l1", a: { key: "a", i: 0 }, b: { key: "b", i: 0 }, role: "plus", wireNo: "OLD1" },
      { id: "l2", a: { key: "b", i: 0 }, b: { key: "c", i: 0 }, role: "plus", wireNo: "OLD2" },
    ],
  };
  const synced = syncEquipotentialWireNo(netProj, "l1", "+24V_MAIN");
  assert.equal(synced.updatedCount, 2);
  assert.ok(synced.project.lines.every((l) => l.wireNo === "+24V_MAIN"));

  // 3. Full delivery exports: door cutout SVG/table, ferrule rows, full delivery book HTML
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const demoP = wiredDemo(parts);
  const { routes } = inspect(demoP);
  const drills = buildDrillTable(demoP);
  assert.ok(drills.some((d) => d.verified));
  const cuts = buildCutList(demoP, routes);
  assert.ok(cuts.every((c) => c.suggestedGauge));
  const doorRows = buildDoorCutoutTable(demoP);
  assert.ok(doorRows.length >= 1);
  const doorSvg = buildDoorCutoutSvg(demoP);
  assert.ok(doorSvg.includes("<svg") && doorSvg.includes("Ø22.5"));
  const ferrules = buildFerruleRows(demoP, routes);
  assert.equal(ferrules.length, routes.length * 2);

  const bookHtml = generateFullDeliveryBookHtml(demoP, routes, [{ pageCode: "=AA+EC00/1", svgMarkup: "<svg/>" }], { allGatesPassed: true });
  assert.ok(bookHtml.includes("整柜工程完整设计交付包") && bookHtml.includes("24V DC 开关电源容量校核") && bookHtml.includes("前柜门开孔矢量图"));
});

test("V3.1: 14 套内置常用工业标准回路预设全部可无报错插入并生成合法接线", () => {
  assert.ok(CIRCUIT_PRESETS.length >= 13);
  const rawBase = JSON.parse(fs.readFileSync("library/base.json", "utf8"));
  const rawExtra = fs.existsSync("library/extra.json") ? JSON.parse(fs.readFileSync("library/extra.json", "utf8")) : [];
  const catRows = [];
  for (const dir of fs.readdirSync("元器件库", { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of fs.readdirSync(`元器件库/${dir.name}`)) {
      if (!f.endsWith(".json")) continue;
      const d = JSON.parse(fs.readFileSync(`元器件库/${dir.name}/${f}`, "utf8"));
      if (Array.isArray(d)) catRows.push(...d);
      else if (d && d.id) catRows.push(d);
    }
  }
  const byId = new Map();
  for (const r of [...rawBase, ...catRows, ...rawExtra]) {
    if (r?.id) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
  }
  const parts = prep([...byId.values()]);
  for (const preset of CIRCUIT_PRESETS) {
    const base = { ...blank(`回路测试-${preset.id}`), width: 800, height: 1200, depth: 400, w: 700, h: 1100 };
    const out = insertCircuit(base, parts, preset.id, { kw: 7.5 });
    assert.ok(out.items.length >= 2, `${preset.id} 应至少生成 2 个器件`);
    assert.ok(Array.isArray(out.lines), `${preset.id} lines 应为数组`);
    if (preset.id !== "door" && preset.id !== "door_full") {
      assert.ok(out.lines.length >= 1, `${preset.id} 应生成至少 1 条规范连线`);
    }
  }
});

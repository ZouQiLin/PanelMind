import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { templates, gridSteps, step, classify, wireInfo, isBad3D, hasHealthy3D, reviewProject, trustBadge, inferWireRole } from "../src/core/engineering.js";
import {
  NAMEPLATE_STYLES,
  NAMEPLATE_SPECS,
  NAMEPLATE_TEMPLATES,
  createDefaultNameplateFields,
  buildNameplateElements,
  createMainNameplate,
  autoGenerateButtonPlates,
  syncLinkedPlates,
  generateNameplateDxf,
} from "../src/outputs/nameplate.js";
import { blank, valid, prep, wiredDemo } from "../src/core/model.js";
import { inspect, checkDoorCollision, auditElectrical } from "../src/engine/route.js";
import {
  autoLayout,
  analyzeDucts,
  analyzeClearance,
  analyzeLayoutWarnings,
  analyzeThermal,
  autoWireByPotential,
} from "../src/engine/auto.js";
import { buildTerminalStrip, resizeTerminalStrip } from "../src/core/terminals.js";
import { insertCircuit, assignWireNumbers } from "../src/engine/circuits.js";
import {
  parseIoCsv,
  parsePromptToSpec,
  generateCabinetFromIO,
  SAMPLE_IO_CSV,
} from "../src/engine/io_generator.js";
import { calculatePricing } from "../src/outputs/pricing.js";
import { createSnapshot, diffProjects, restoreSnapshot } from "../src/core/versions.js";
import {
  buildBomSummary,
  buildCutList,
  buildDrillTable,
  buildStockCutPlan,
  generateLayoutDxf,
  generateSchematicDxf,
  generatePdfReportHtml,
} from "../src/outputs/export.js";
test("网格步距和旧工程", () => {
  assert.ok(valid(blank("旧")));
  for (const grid of gridSteps) assert.ok(valid({ ...blank("新"), grid }));
  assert.equal(step(17.25, 10), 20);
  assert.equal(step(17.25, 1), 17);
  assert.equal(step(17.25, 0.5), 17.5);
  assert.ok(!valid({ ...blank("坏"), grid: -1 }));
});
test("柜体模板尺寸与标识", () => {
  assert.ok(new Set(templates.map((o) => o.id)).size >= 29);
  assert.ok(templates.some((t) => t.id === "标准控制柜 · 1800 系列 800×1800×600"));
  for (const t of templates)
    assert.ok(
      t.width > t.w && t.height > t.h && t.depth > 0 && t.h > 0 && t.w > 0,
    );
});
test("厂家、类型与系列", () => {
  assert.equal(
    classify({ brand: "德力西", model: "DZ47sN1C10" }).brand,
    "德力西",
  );
  assert.equal(classify({ model: "NDR-240-24" }).series, "NDR");
  assert.equal(classify({ model: "NJR2-11D" }).cat, "软启动器");
});
test("线色保留用途和极性", () => {
  assert.notEqual(wireInfo({ role: "plus" })[0], wireInfo({ role: "zero" })[0]);
  assert.equal(wireInfo({ role: "earth" })[1], "绿黄双色");
  assert.equal(wireInfo({ color: "#ff0011" })[2], "#ff0011");
});
test("所有已关联模型、投影和原包可读取", () => {
  for (const o of JSON.parse(fs.readFileSync("library/base.json"))) {
    if (o.mesh)
      assert.ok(
        fs.existsSync("public/assets/" + o.mesh + ".js") &&
          o.projection &&
          fs.existsSync("." + o.projection),
        o.model,
      );
    if (o.archive) assert.ok(fs.existsSync(o.archive), o.model);
  }
});
test("工控新增分类、前缀与端子不覆盖厂家定义", () => {
  const hmi = classify({ brand: "SIEMENS", model: "6AV2123-2GB03-0AX0", name: "KTP700" });
  assert.equal(hmi.brand, "西门子");
  assert.equal(hmi.cat, "HMI触摸屏");
  assert.equal(hmi.prefix, "HMI");

  const servo = classify({ brand: "INOVANCE", model: "SV660NS2R8I", name: "400W 伺服" });
  assert.equal(servo.brand, "汇川");
  assert.equal(servo.cat, "伺服步进");
  assert.equal(servo.prefix, "SV");

  const sw = classify({ brand: "MOXA", model: "EDS-208A", name: "8口交换机" });
  assert.equal(sw.brand, "摩莎");
  assert.equal(sw.cat, "通信网络");
  assert.equal(sw.prefix, "SW");

  const factoryPins = [["X10:1", 5, 80, null, 42]];
  const plc = classify({
    brand: "SIE",
    model: "6ES7288-1SR40-0AA1",
    name: "CPU SR40",
    pins: factoryPins,
    source: "本机西门子 EDZ",
  });
  assert.deepEqual(plc.pins, factoryPins);
  assert.equal(plc.pinSource, "厂家宏");

  const inferredMcb = classify({ brand: "施耐德", model: "A9F18216", w: 36, h: 85 });
  assert.equal(inferredMcb.pins.length, 4);
  assert.equal(inferredMcb.pinSource, "自动推算(待复核)");
});
test("元器件库文件夹覆盖完整且几何端子合法", () => {
  const files = fs
    .readdirSync("元器件库", { recursive: true })
    .filter((f) => f.endsWith("catalog.json"));
  assert.ok(files.length >= 12);
  const seen = new Set();
  let total = 0;
  for (const f of files) {
    const items = JSON.parse(fs.readFileSync("元器件库/" + f, "utf8"));
    assert.ok(Array.isArray(items) && items.length > 0, f);
    for (const item of items) {
      assert.ok(item.id && !seen.has(item.id), item.id);
      seen.add(item.id);
      assert.ok(item.w > 0 && item.h > 0 && item.d > 0, item.id);
      assert.ok(item.cat && item.brand && item.model, item.id);
      for (const pin of item.pins || []) {
        assert.ok(
          pin[1] >= 0 && pin[1] <= item.w && pin[2] >= 0 && pin[2] <= item.h,
          `${item.id} pin ${pin[0]} out of bounds`,
        );
      }
      total++;
    }
  }
  assert.ok(total >= 90);
});
test("3D 健全性校验剔除异常模型且补齐端子", () => {
  assert.ok(isBad3D({ id: "RXM2LB2BD", mesh: "x", axes: "012" }));
  assert.ok(isBad3D({ id: "SCH.RXM2AB2BD", mesh: "x", axes: "012" }));
  assert.ok(isBad3D({ id: "ATV610D30N4", cat: "变频器", mesh: "x", axes: "021R" }));
  assert.ok(hasHealthy3D({ id: "SIE.6ES7288-1SR40-0AA1", mesh: "6ES7288-1SR40-0AA1", axes: "012" }));

  const vfd = classify({ brand: "SCH", model: "ATV310HU15N4E", w: 72, h: 143, d: 140, libPath: "06/x.json" });
  assert.ok(vfd.healthy3d && vfd.pins.length > 0);
});
test("自动布局后工程合法、无重叠且演示连线全部入槽", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const demoProj = wiredDemo(parts);
  const res = autoLayout(demoProj);
  assert.ok(valid(res.project));
  const check = inspect(res.project);
  assert.deepEqual(check.issues, []);
  assert.equal(check.routes.filter((r) => r.path).length, 6);

  const ducts = analyzeDucts(res.project, check.routes);
  assert.ok(ducts.length >= 4);
  const thermal = analyzeThermal(res.project);
  assert.ok(thermal.totalWatts > 0 && thermal.areaM2 > 0);
  const clearance = analyzeClearance(res.project);
  assert.ok(Array.isArray(clearance));
});
test("标准回路一键插入、自动线号与 CAD/PDF/BOM 导出", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = blank("测试交付柜");
  proj = insertCircuit(proj, parts, "power");
  proj = insertCircuit(proj, parts, "plc");
  proj = insertCircuit(proj, parts, "motor");
  proj = insertCircuit(proj, parts, "door");
  assert.ok(valid(proj));
  assert.ok(proj.items.length >= 12);
  assert.ok(proj.lines.length >= 10);

  const numbered = assignWireNumbers(proj);
  assert.ok(numbered.lines.every((l) => typeof l.wireNo === "string" && l.wireNo.length > 0));

  const layoutRes = autoLayout(numbered);
  const { routes } = inspect(layoutRes.project);

  const bom = buildBomSummary(layoutRes.project);
  assert.ok(bom.length >= 5);

  const cuts = buildCutList(layoutRes.project, routes);
  assert.equal(cuts.length, numbered.lines.length);

  const layoutDxf = generateLayoutDxf(layoutRes.project, routes);
  assert.ok(layoutDxf.includes("ENTITIES") && layoutDxf.includes("EOF") && layoutDxf.includes("Mounting Plate"));
  assert.ok(!layoutDxf.includes("NaN"));

  const schDxf = generateSchematicDxf(layoutRes.project, routes);
  assert.ok(schDxf.includes("ENTITIES") && schDxf.includes("EOF") && schDxf.includes("+24V"));
  assert.ok(!schDxf.includes("NaN"));

  const html = generatePdfReportHtml(layoutRes.project, routes);
  assert.ok(html.includes("<svg") && html.includes("电气原理图") && html.includes("采购元器件清单"));
  assert.ok(html.includes("端子排接线") && html.includes("数控加工钻孔坐标"));

  const drills = buildDrillTable(layoutRes.project);
  assert.ok(drills.length >= 6);
});
test("跨门走线、3D关门碰撞、AI/IO一键成柜、核价与版本Diff", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const specPrompt = parsePromptToSpec("2台 2.2kW 水泵，16路DI，12路DO，带7寸触摸屏");
  assert.equal(specPrompt.motors.length, 2);
  assert.equal(specPrompt.di, 16);
  assert.ok(specPrompt.hmi);

  const specCsv = parseIoCsv(SAMPLE_IO_CSV);
  assert.equal(specCsv.motors.length, 3);
  const generated = generateCabinetFromIO(specCsv, parts);
  assert.ok(valid(generated.project));
  assert.ok(generated.project.items.length >= 15);
  assert.ok(generated.project.lines.length >= 8);

  const check = inspect(generated.project);
  assert.ok(check.routes.some((r) => r.crossDoor && r.path));

  const price = calculatePricing(generated.project, check.routes);
  assert.ok(price.totalCost > 0 && price.quoteWithTax > price.totalCost);

  const snapProj = createSnapshot(generated.project, "V1.0");
  const modified = insertCircuit(snapProj, parts, "motor", { kw: 7.5 });
  const diff = diffProjects(snapProj.snapshots[0], modified);
  assert.ok(diff.hasChanges && diff.addedItems.length >= 3);

  // Force a shallow cabinet to verify door closing collision detection
  const shallow = { ...generated.project, depth: 90 };
  const cols = checkDoorCollision(shallow);
  assert.ok(cols.length > 0);
  const elec = auditElectrical(shallow, check.routes);
  assert.ok(elec.some((t) => t.includes("关门碰撞")));
});
test("自动布局线槽零重叠且HMI触摸屏库完整", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const res = autoLayout(wiredDemo(parts));
  const ducts = res.project.items.filter((o) => o.kind === "duct" && o.face === 0);
  for (let i = 0; i < ducts.length; i++) {
    for (let j = i + 1; j < ducts.length; j++) {
      const a = ducts[i],
        b = ducts[j];
      const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(!(dx > 0.01 && dy > 0.01), `${a.tag} 与 ${b.tag} 面积重叠`);
    }
  }
  assert.deepEqual(inspect(res.project).issues, []);

  const hmis = JSON.parse(fs.readFileSync("元器件库/09_按钮指示与仪表/catalog.json", "utf8"));
  for (const id of ["KINCO.GL070E", "MCGS.TPC7022Et", "WEIN.MT8071iE"]) {
    const item = hmis.find((x) => x.id === id);
    assert.ok(item && item.pins.length >= 4 && item.w > 150, id);
  }
});
test("同电位一键自动接线、三相黄绿红相色与正反转回路防重叠", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = blank("测试正反转");
  proj.width = 800;
  proj.height = 1000;
  proj.w = 740;
  proj.h = 920;

  proj = insertCircuit(proj, parts, "power");
  proj = insertCircuit(proj, parts, "motor_rev");
  // Insert another motor circuit and verify anti-overlap spots avoid collisions
  proj = insertCircuit(proj, parts, "motor");
  assert.ok(valid(proj));
  assert.ok(proj.lines.some((l) => l.role === "l1" && l.color === "#e5b80b"));
  assert.ok(proj.lines.some((l) => l.role === "l2" && l.color === "#009944"));
  assert.ok(proj.lines.some((l) => l.role === "l3" && l.color === "#d51e26"));

  const overlapIssues = inspect(proj).issues.filter((s) => s.includes("重叠"));
  assert.deepEqual(overlapIssues, []);

  // Test autoWireByPotential on un-wired power + PLC + motor project
  const plcs = prep(JSON.parse(fs.readFileSync("元器件库/01_PLC与模块/catalog.json", "utf8")));
  proj.items.push({ ...plcs[0], key: "test-plc", tag: "A1", face: 0, x: 40, y: 400 });
  proj.lines = [];
  const wired = autoWireByPotential(proj);
  assert.ok(valid(wired.project));
  assert.ok(wired.addedCount >= 6);
});
test("工业铭牌生成、前门自动配牌与雕刻DXF导出", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = insertCircuit(blank("铭牌测试柜"), parts, "door");
  proj = createMainNameplate(proj, { title: "1# 恒压供水控制柜", style: "silver" });
  const btnRes = autoGenerateButtonPlates(proj, "black");
  proj = btnRes.project;
  assert.ok(valid(proj));
  assert.equal(btnRes.created, 3);

  const plates = proj.items.filter((o) => o.cat === "铭牌");
  assert.equal(plates.length, 4);
  const dxf = generateNameplateDxf(proj);
  assert.ok(dxf.includes("ENGRAVE") && dxf.includes("1# 恒压供水控制柜") && !dxf.includes("NaN"));

  // Nameplates must not trigger missing-pin warnings or door collision warnings
  const review = reviewProject(proj, parts);
  assert.ok(!review.some((t) => t.includes("NP") && t.includes("尚无接线点")));
  assert.equal(checkDoorCollision(proj).length, 0);
});

test("V1.5 P0: 跨门三维实算长度、强弱电分槽、完整版本Diff/恢复与CNC钻孔安全", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const p = generateCabinetFromIO(parseIoCsv(SAMPLE_IO_CSV), parts).project;
  const beforeRoutes = inspect(p).routes;
  const crossIdx = beforeRoutes.findIndex((r) => r.crossDoor && r.path);
  assert.ok(crossIdx >= 0, "需存在跨门连线");
  const crossLine = p.lines[crossIdx];
  const endA = p.items.find((o) => o.key === crossLine.a.key);
  const endB = p.items.find((o) => o.key === crossLine.b.key);
  const doorBtn = endA.face === 1 ? endA : endB;
  assert.ok(doorBtn && doorBtn.face === 1, "示例工程需包含柜门按钮");

  // 1. Moving door button +100mm horizontally must increase cross-door length and cutLen by +100mm
  const beforeLen = beforeRoutes[crossIdx].length;
  const beforeCut = buildCutList(p, beforeRoutes)[crossIdx];
  assert.equal(beforeCut.cutLen, beforeLen + 60);

  const movedProj = {
    ...p,
    items: p.items.map((o) => (o.key === doorBtn.key ? { ...o, x: o.x + 100 } : o)),
  };
  const afterRoutes = inspect(movedProj).routes;
  const afterLen = afterRoutes[crossIdx].length;
  assert.equal(afterLen - beforeLen, 100);

  // 2. Setting all plate ducts to power must flag cross-door 24V signal wire with segregationWarning
  const powerDuctProj = {
    ...p,
    items: p.items.map((o) => (o.kind === "duct" ? { ...o, ductType: "power" } : o)),
    lines: p.lines.map((l, idx) => (idx === crossIdx ? { ...l, role: "plus", gauge: "1.5 mm²" } : l)),
  };
  const segRes = inspect(powerDuctProj);
  assert.equal(segRes.routes[crossIdx].segregationWarning, true);
  assert.ok(auditElectrical(powerDuctProj, segRes.routes).some((s) => s.includes("强弱电混槽")));
  assert.equal(buildCutList(powerDuctProj, segRes.routes)[crossIdx].gauge, "1.5 mm²");

  // 3. Version diff detects wire pin changes & moved items even at equal line count, and restoreSnapshot reverts them
  const withSnap = createSnapshot(p, "V1.0基准");
  const snap = withSnap.snapshots[0];
  const modified = {
    ...withSnap,
    items: withSnap.items.map((o) => (o.key === doorBtn.key ? { ...o, x: o.x + 80 } : o)),
    lines: withSnap.lines.map((l, idx) =>
      idx === crossIdx ? { ...l, b: { ...l.b, i: (l.b.i + 1) % 2 } } : l,
    ),
  };
  const diff = diffProjects(snap, modified);
  assert.equal(diff.lineDiff, 0);
  assert.equal(diff.hasChanges, true);
  assert.ok(diff.movedItems.length >= 1);
  assert.ok(diff.wireChanges.length >= 1);

  const restored = restoreSnapshot(modified, snap.id);
  assert.equal(restored.items.find((o) => o.key === doorBtn.key).x, doorBtn.x);
  assert.equal(restored.lines[crossIdx].b.i, p.lines[crossIdx].b.i);

  // 4. Drill table has un-truncated holes +待复核 status + CNC warning in PDF, and trustBadge works
  const bigProj = insertCircuit(p, parts, "motor_rev");
  const drills = buildDrillTable(bigProj);
  assert.ok(drills.length > 24);
  assert.ok(drills.every((h) => h.status === "待复核(程序推算)"));
  const html = generatePdfReportHtml(bigProj, inspect(bigProj).routes);
  assert.ok(html.includes(`>${drills.length}</td>`));
  assert.ok(html.includes("数控加工风险提示"));
  assert.equal(trustBadge({ kind: "part", cat: "接触器", pins: [] }).level, "missing");
});

test("V1.6: 柜门小线槽路由、一键门槽生成与魏德米勒/国产直插式端子库", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const terms = prep(JSON.parse(fs.readFileSync("元器件库/08_端子与汇流排/catalog.json", "utf8")));
  assert.ok(terms.some((t) => t.id === "WEIDMULLER.WDU2.5-10" && t.brand === "魏德米勒"));
  assert.ok(terms.some((t) => t.id === "WEIDMULLER.A2C2.5-10" && t.pins.length === 20));
  assert.ok(terms.some((t) => t.id === "CHINT.JXB-PT2.5-10" && t.brand === "正泰"));
  assert.ok(terms.some((t) => t.id === "SUPU.PT2.5-10" && t.brand === "联捷"));

  // autoLayout automatically adds door wiring ducts (face=1) when door controls exist
  const baseProj = generateCabinetFromIO(parseIoCsv(SAMPLE_IO_CSV), parts).project;
  const noDoorDucts = { ...baseProj, items: baseProj.items.filter((o) => !(o.face === 1 && o.kind === "duct")) };
  const laid = autoLayout(noDoorDucts).project;
  const doorDucts = laid.items.filter((o) => o.face === 1 && o.kind === "duct");
  assert.ok(doorDucts.length >= 1, "存在门按钮时一键布局应自动生成门内线槽");

  // Cross-door routes must populate doorPath when door ducts exist
  const checked = inspect(laid);
  const crossRoutes = checked.routes.filter((r) => r.crossDoor && r.path);
  assert.ok(crossRoutes.length >= 1);
  assert.ok(crossRoutes.every((r) => Array.isArray(r.doorPath) && r.doorPath.length >= 2));

  // Unwired door buttons should be auto-wired by autoWireByPotential
  const unwiredDoor = { ...laid, lines: [] };
  const wired = autoWireByPotential(unwiredDoor);
  assert.ok(wired.addedCount >= 1);
});

test("按钮小铭牌关联 ownerKey 并随按钮移动保持居中对齐", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = insertCircuit(blank("随动铭牌测试"), parts, "door");
  const res = autoGenerateButtonPlates(proj, "black");
  proj = res.project;
  assert.equal(res.created, 3);

  const btn = proj.items.find((o) => o.face === 1 && o.cat === "按钮指示");
  const plate = proj.items.find((o) => o.ownerKey === btn.key);
  assert.ok(plate, "按钮铭牌必须保存 ownerKey");

  // Move button by (+120, +65) and syncLinkedPlates
  const movedItems = syncLinkedPlates(
    proj.items.map((o) => (o.key === btn.key ? { ...o, x: o.x + 120, y: o.y + 65 } : o)),
    proj.width,
  );
  const movedBtn = movedItems.find((o) => o.key === btn.key);
  const movedPlate = movedItems.find((o) => o.key === plate.key);
  assert.equal(Math.round((movedPlate.x + movedPlate.w / 2) * 10), Math.round((movedBtn.x + movedBtn.w / 2) * 10));
  assert.equal(movedPlate.y, Math.round((movedBtn.y - movedPlate.h - 3) * 10) / 10);
});

test("手动画线自动识别线缆功能类型与默认线径", () => {
  const km = { cat: "接触器" };
  const qf = { cat: "断路器" };
  const psu = { cat: "电源" };
  const plc = { cat: "PLC" };
  const btn = { cat: "按钮指示" };

  assert.equal(inferWireRole(qf, ["1"], km, ["L1"]).role, "l1");
  assert.equal(inferWireRole(km, ["3/L2"], km, ["4/T2"]).role, "l2");
  assert.equal(inferWireRole(km, ["5/L3"], km, ["6/T3"]).role, "l3");
  assert.equal(inferWireRole(psu, ["+V"], plc, ["1L+"]).role, "plus");
  assert.equal(inferWireRole(psu, ["-V"], plc, ["1M"]).role, "zero");
  assert.equal(inferWireRole(psu, ["PE"], plc, ["PE"]).role, "earth");
  assert.equal(inferWireRole(qf, ["N"], psu, ["N"]).role, "neutral");
  assert.equal(inferWireRole(btn, ["13"], plc, ["I0.0"]).role, "control");
  assert.equal(inferWireRole(km, ["A1"], km, ["A2"]).role, "control");
  assert.equal(inferWireRole(qf, ["2"], qf, ["1"]).role, "power");
  assert.equal(inferWireRole(qf, ["2"], qf, ["1"]).gauge, "2.5 mm²");
});

test("一键自动连线自动装配 PE 地排与 N 零排并完成星形接地/接零", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = insertCircuit(blank("零排地排测试"), parts, "power");
  const plcs = prep(JSON.parse(fs.readFileSync("元器件库/01_PLC与模块/catalog.json", "utf8")));
  const plcCpu = plcs.find((o) => o.cat === "PLC");
  proj.items.push({ ...plcCpu, key: "plc-pe", tag: "A1", face: 0, x: 40, y: 260 });
  proj.lines = [];
  const res = autoWireByPotential(proj);
  const peBar = res.project.items.find((o) => o.cat === "汇流排" && o.model === "PE-BAR-12");
  const nBar = res.project.items.find((o) => o.cat === "汇流排" && o.model === "N-BAR-12");
  assert.ok(peBar, "应自动生成 PE 地排");
  assert.ok(nBar, "应自动生成 N 零排");
  const earthWires = res.project.lines.filter((l) => l.role === "earth");
  const neutralWires = res.project.lines.filter((l) => l.role === "neutral");
  assert.ok(earthWires.length >= 2 && earthWires.every((l) => l.b.key === peBar.key || l.a.key === peBar.key));
  assert.ok(neutralWires.length >= 1 && neutralWires.every((l) => l.b.key === nBar.key || l.a.key === nBar.key));
});

test("导轨/线槽 2000mm 定长套裁下料与 PDF 报表集成", () => {
  const proj = {
    ...blank("套裁测试"),
    items: [
      { key: "r1", kind: "rail", tag: "R1", face: 0, x: 20, y: 100, w: 600, h: 35, pins: [] },
      { key: "r2", kind: "rail", tag: "R2", face: 0, x: 20, y: 200, w: 850, h: 35, pins: [] },
      { key: "r3", kind: "rail", tag: "R3", face: 0, x: 20, y: 300, w: 700, h: 35, pins: [] },
      { key: "d1", kind: "duct", tag: "D1", face: 0, x: 20, y: 50, w: 600, h: 25, pins: [] },
      { key: "d2", kind: "duct", tag: "D2", face: 0, x: 20, y: 150, w: 500, h: 25, pins: [] },
    ],
  };
  const plan = buildStockCutPlan(proj, 2000, 5);
  const railPlan = plan.find((s) => s.type === "导轨");
  assert.ok(railPlan);
  assert.equal(railPlan.totalLength, 2150);
  // [850, 700] + [600] => 2 bars needed; utilization > 50% and <= 100%
  assert.equal(railPlan.barsNeeded, 2);
  assert.ok(railPlan.utilizationPct > 50 && railPlan.utilizationPct <= 100);
  const html = generatePdfReportHtml(proj, []);
  assert.ok(html.includes("导轨与线槽 2000mm 标准定长套裁下料方案"));
});

test("V1.7: 3D模型解析脚本(STL)、默认50x50mm线槽及小件辅材/零地排库", () => {
  // 1. Test scripts/import_3d.cjs on ASCII STL box [0..45] x [0..80] x [0..50]
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pm3d-"));
  const stlPath = path.join(tmpDir, "box.stl");
  const outJs = path.join(tmpDir, "box.js");
  fs.writeFileSync(
    stlPath,
    `solid box
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 45 0 0
      vertex 45 80 50
    endloop
  endfacet
  facet normal 0 0 1
    outer loop
      vertex 0 0 0
      vertex 45 80 50
      vertex 0 80 50
    endloop
  endfacet
endsolid box
`,
  );
  const stdout = execFileSync("node", ["scripts/import_3d.cjs", stlPath, outJs], { encoding: "utf8" });
  const parsed = JSON.parse(stdout.trim());
  assert.deepEqual(parsed.dims, [45, 80, 50]);
  assert.equal(parsed.triangles, 2);
  const jsText = fs.readFileSync(outJs, "utf8");
  assert.ok(jsText.startsWith("export default ["));
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // 2. Verify 50x50mm default duct sizing on >=500mm plates
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const p = insertCircuit({ ...blank("50槽测试"), width: 800, height: 1000, w: 700, h: 900 }, parts, "power");
  const laid = autoLayout(p).project;
  const plateDuct = laid.items.find((o) => o.face === 0 && o.kind === "duct");
  assert.ok(plateDuct && Math.min(plateDuct.w, plateDuct.h) === 50);

  // 3. Verify PE-BAR-6, N-BAR-6 & small accessories in library catalogs
  const busbars = JSON.parse(fs.readFileSync("元器件库/08_端子与汇流排/catalog.json", "utf8"));
  assert.ok(busbars.some((b) => b.model === "PE-BAR-6") && busbars.some((b) => b.model === "N-BAR-6"));
  const accs = JSON.parse(fs.readFileSync("元器件库/12_柜体与辅材/catalog.json", "utf8"));
  assert.ok(accs.some((a) => a.id === "PHOENIX.EW35"));
  assert.ok(accs.some((a) => a.id === "CHINT.DIN-SOCK-10A"));
  assert.ok(accs.some((a) => a.id === "GENERIC.M25-GLAND"));
});

test("V1.8: GB 5226.1线径与槽轨净距校核", () => {
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  let proj = blank("GB国标校验");
  proj.width = 800;
  proj.height = 1000;
  proj.w = 720;
  proj.h = 920;
  proj = insertCircuit(proj, parts, "power");
  proj = insertCircuit(proj, parts, "motor");
  proj = insertCircuit(proj, parts, "door");

  const powerIdx = proj.lines.findIndex((l) => ["power", "redL", "earth", "l1", "l2", "l3"].includes(l.role));
  const ctrlIdx = proj.lines.findIndex((l) => ["plus", "zero", "ac", "control"].includes(l.role));
  assert.ok(powerIdx >= 0 && ctrlIdx >= 0);
  proj.lines[powerIdx] = { ...proj.lines[powerIdx], gauge: "1.0 mm²" };
  proj.lines[ctrlIdx] = { ...proj.lines[ctrlIdx], gauge: "0.5 mm²" };

  const elecIssues = auditElectrical(proj, inspect(proj).routes);
  const gbWireIssues = elecIssues.filter((s) => s.includes("[GB 5226.1]"));
  assert.ok(gbWireIssues.some((s) => s.includes("1.5")));
  assert.ok(gbWireIssues.some((s) => s.includes("0.75")));

  const clearProj = {
    ...blank("轨槽净距"),
    w: 600,
    h: 800,
    items: [
      { key: "d1", face: 0, kind: "duct", x: 30, y: 100, w: 540, h: 50, name: "横线槽50" },
      { key: "r1", face: 0, kind: "rail", x: 40, y: 165, w: 520, h: 35, name: "导轨1" },
    ],
  };
  const clearWarnings = analyzeClearance(clearProj);
  assert.ok(clearWarnings.some((s) => s.includes("[GB 5226.1]") && s.includes("15")));
});

test("V1.9: 铭牌常用固定项勾选改值、样式规格模板及矢量DXF导出", () => {
  assert.ok(Object.keys(NAMEPLATE_STYLES).length >= 8);
  assert.ok(NAMEPLATE_SPECS.length >= 9);
  assert.ok(NAMEPLATE_TEMPLATES.length >= 6);

  const baseProj = blank("恒压供水总控柜");
  const fields = createDefaultNameplateFields(baseProj);
  const vField = fields.find((f) => f.key === "voltage");
  const mField = fields.find((f) => f.key === "maker");
  assert.ok(vField && vField.label === "额定电压" && vField.value === "AC380V");
  assert.ok(mField && mField.label === "制造厂商");

  const editedFields = fields.map((f) => {
    if (f.key === "freq") return { ...f, enabled: false };
    if (f.key === "voltage") return { ...f, value: "AC400V" };
    if (f.key === "power") return { ...f, enabled: true, value: "22kW" };
    if (f.key === "maker") return { ...f, value: "苏州星辰电气有限公司" };
    return f;
  });

  for (const tpl of NAMEPLATE_TEMPLATES) {
    const els = buildNameplateElements({
      templateId: tpl.id,
      w: tpl.id === "small_tag" ? 80 : 160,
      h: tpl.id === "small_tag" ? 30 : 80,
      fields: editedFields,
      mountHoles: tpl.id === "small_tag" ? 2 : 4,
    });
    assert.ok(els.length >= 2);
    for (const el of els) {
      assert.ok(Number.isFinite(el.x) && Number.isFinite(el.y));
      if (el.w !== undefined) assert.ok(Number.isFinite(el.w));
      if (el.h !== undefined) assert.ok(Number.isFinite(el.h));
    }
  }

  const gbEls = buildNameplateElements({
    templateId: "gb_table",
    w: 160,
    h: 80,
    fields: editedFields,
    mountHoles: 2,
  });
  const txtJoined = gbEls
    .filter((e) => e.type === "text")
    .map((e) => e.text)
    .join(" | ");
  assert.ok(txtJoined.includes("AC400V"));
  assert.ok(txtJoined.includes("22kW"));
  assert.ok(txtJoined.includes("苏州星辰电气有限公司"));
  assert.ok(!txtJoined.includes("50Hz"));

  const proj = createMainNameplate(baseProj, {
    style: "stainless",
    templateId: "gb_table",
    specId: "160x80",
    mountHoles: 2,
    w: 160,
    h: 80,
    title: "恒压供水总控柜",
    maker: "苏州星辰电气有限公司",
    fields: editedFields,
    elements: gbEls,
  });
  assert.ok(valid(proj));
  const dxf = generateNameplateDxf(proj);
  assert.ok(dxf.includes("AC400V"));
  assert.ok(dxf.includes("苏州星辰电气有限公司"));
  assert.ok(!dxf.includes("NaN"));
  const circleCount = (dxf.match(/\nCIRCLE\n/g) || []).length;
  assert.equal(circleCount, 2);
});

test("V2.0: 1800柜体模板、批量端子排、PLC扩展IO自动布线及2D重叠近槽提醒", () => {
  const tpl1800 = templates.find((t) => t.id === "标准控制柜 · 1800 系列 800×1800×600");
  assert.ok(tpl1800 && tpl1800.height === 1800 && tpl1800.w === 700 && tpl1800.h === 1680);

  // Batch terminal strip with EW35 clamps, D-UK cover & KLM marker holder
  const strip16 = buildTerminalStrip({
    seriesId: "uk25",
    tag: "X1",
    count: 16,
    endClamps: true,
    endCover: true,
    markerHolder: true,
  });
  assert.equal(strip16.pins.length, 32);
  assert.equal(strip16.w, 104.4);
  assert.ok(strip16.terminalMeta.endClamps && strip16.terminalMeta.endCover && strip16.terminalMeta.markerHolder);
  const strip24 = resizeTerminalStrip(strip16, { count: 24, tag: "X2" });
  assert.equal(strip24.pins.length, 48);
  assert.equal(strip24.tag, "X2");
  assert.ok(strip24.w > strip16.w);

  // PLC CPU + PLC expansion module auto-wiring to field terminal strip & duct routing
  const parts = prep(JSON.parse(fs.readFileSync("library/base.json", "utf8")));
  const plcs = prep(JSON.parse(fs.readFileSync("元器件库/01_PLC与模块/catalog.json", "utf8")));
  const expModule = plcs.find((o) => o.w <= 48 && o.pins?.some(([pn]) => /^(I\d|DI|Q\d|DO)/i.test(pn))) || {
    id: "SIE.6ES7223-1BH32-0XB0",
    brand: "西门子",
    cat: "PLC",
    model: "6ES7223-1BH32-0XB0",
    name: "SM 1223 8DI/8DO 扩展模块",
    w: 45,
    h: 100,
    d: 75,
    pins: [
      ["L+", 6, 94, "上", 38],
      ["M", 12, 94, "上", 38],
      ["I1.0", 20, 94, "上", 38],
      ["I1.1", 28, 94, "上", 38],
      ["Q1.0", 18, 6, "下", 38],
      ["Q1.1", 28, 6, "下", 38],
    ],
  };

  let proj = {
    ...blank("PLC扩展布线测试"),
    box: tpl1800.id,
    width: tpl1800.width,
    height: tpl1800.height,
    depth: tpl1800.depth,
    w: tpl1800.w,
    h: tpl1800.h,
  };
  proj = insertCircuit(proj, parts, "power");
  proj.items.push({ ...plcs[0], key: "cpu1", tag: "A1", face: 0, x: 40, y: 260 });
  proj.items.push({ ...expModule, key: "exp1", tag: "A2", face: 0, x: 160, y: 260 });
  proj = autoLayout(proj).project;
  proj.lines = [];
  const wired = autoWireByPotential(proj);
  assert.ok(valid(wired.project));
  assert.ok(wired.project.items.some((o) => o.kind === "terminal" && o.cat === "端子"));
  assert.ok(wired.project.lines.some((l) => l.a.key === "exp1" || l.b.key === "exp1"));
  const expRoutes = inspect(wired.project).routes.filter((r) => r.l.a.key === "exp1" || r.l.b.key === "exp1");
  assert.ok(expRoutes.length >= 2 && expRoutes.every((r) => Array.isArray(r.path) && r.path.length >= 2));

  // 2D overlap + tight-duct (< 20 mm) warnings
  const warnProj = {
    ...blank("防错测试"),
    w: 600,
    h: 800,
    items: [
      { key: "d1", tag: "D1", face: 0, kind: "duct", x: 30, y: 100, w: 540, h: 50, pins: [] },
      { key: "p1", tag: "KM1", face: 0, kind: "part", x: 100, y: 160, w: 45, h: 80, pins: [["1/L1", 10, 74, "上", 40]] },
      { key: "p2", tag: "KM2", face: 0, kind: "part", x: 200, y: 180, w: 45, h: 80, pins: [["1/L1", 10, 74, "上", 40]] },
      { key: "p3", tag: "KM3", face: 0, kind: "part", x: 220, y: 190, w: 45, h: 80, pins: [["1/L1", 10, 74, "上", 40]] },
    ],
  };
  const lw = analyzeLayoutWarnings(warnProj, 0);
  assert.ok(lw.overlapKeys.has("p2") && lw.overlapKeys.has("p3"));
  assert.ok(lw.tightKeys.has("p1") && lw.tightDucts.some((t) => t.key === "p1" && t.gap === 10));
});

test("V2.1: 器件库全量3D与接线点零缺漏、目录规整及Favicon统一", () => {
  const base = JSON.parse(fs.readFileSync("library/base.json", "utf8"));
  const extra = fs.existsSync("library/extra.json") ? JSON.parse(fs.readFileSync("library/extra.json", "utf8")) : [];
  const compFiles = fs.readdirSync("元器件库", { recursive: true }).filter((f) => f.endsWith("catalog.json"));
  const comp = compFiles.flatMap((f) => JSON.parse(fs.readFileSync(path.join("元器件库", f), "utf8")));
  const byId = new Map();
  for (const r of [...base, ...comp, ...extra]) {
    if (r && r.id) byId.set(r.id, { ...(byId.get(r.id) || {}), ...r });
  }
  const merged = prep([...byId.values()]);
  const NO_PIN_CATS = new Set(["铭牌", "辅材", "汇流排", "箱体"]);
  assert.equal(merged.filter((o) => !o.healthy3d).length, 0);
  assert.equal(merged.filter((o) => !NO_PIN_CATS.has(o.cat) && (!o.pins || !o.pins.length)).length, 0);
  for (const o of merged) {
    for (const pin of o.pins || []) {
      assert.ok(pin[1] >= 0 && pin[1] <= o.w && pin[2] >= 0 && pin[2] <= o.h, `${o.id} pin ${pin[0]} out of bounds`);
    }
  }
  assert.ok(fs.existsSync("public/favicon.svg"));
  const html = fs.readFileSync("index.html", "utf8");
  assert.ok(html.includes("/favicon.svg") && html.includes("/src/main.jsx"));
  assert.ok(valid(JSON.parse(fs.readFileSync("examples/示例控制柜.panelmind", "utf8"))));
});

import {
  downloadText,
  buildBomSummary,
  buildCutList,
  buildDrillTable,
  buildDoorCutoutTable,
  buildDoorCutoutSvg,
  buildStockCutPlan,
  buildFerruleRows,
} from "./export.js";
import { analyzePowerBudget, analyzeThermal, analyzeDoorSwingCollision } from "../engine/auto.js";
import { real } from "../engine/route.js";

const escHtml = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/**
 * Wrap an array of `{ pageCode, title, svgMarkup }` EPLAN SVG pages into a print-ready A3 landscape PDF HTML document.
 */
export function buildSchematicPdfHtml(p, svgPages = [], meta = {}) {
  const projectName = escHtml(p?.name || "控制柜工程");
  const today = new Date().toISOString().slice(0, 10);
  const total = svgPages.length || 1;
  const gateStatus = meta.allGatesPassed ? "G1–G5 合规门禁全部通过" : `待处理门禁项 ${meta.errorCount || 0} 处`;

  const pagesHtml = svgPages
    .map(
      (pg, idx) => `
  <section class="a3-page" data-page="${idx + 1}" data-code="${escHtml(pg.pageCode)}">
    ${pg.svgMarkup || ""}
  </section>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${projectName} - 全套电气原理图 (A3 矢量)</title>
<style>
  @page { size: A3 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 0;
    background: #e2e8f0;
    font-family: "Microsoft YaHei UI", "PingFang SC", sans-serif;
    color: #0f172a;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 20px;
    background: #0f172a;
    color: #ffffff;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
  }
  .print-toolbar .meta {
    font-size: 13px;
    color: #cbd5e1;
  }
  .print-toolbar strong {
    color: #2dd4bf;
  }
  .print-toolbar button {
    padding: 8px 18px;
    background: #0d9488;
    color: #ffffff;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  .print-toolbar button:hover {
    background: #0f766e;
  }
  .a3-page {
    width: 420mm;
    height: 297mm;
    margin: 10mm auto;
    background: #ffffff;
    box-shadow: 0 8px 28px rgba(15, 23, 42, 0.2);
    overflow: hidden;
    page-break-after: always;
    break-after: page;
  }
  .a3-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  .a3-page svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  @media print {
    body {
      background: #ffffff;
    }
    .print-toolbar {
      display: none !important;
    }
    .a3-page {
      margin: 0;
      box-shadow: none;
      width: 420mm;
      height: 297mm;
    }
  }
</style>
</head>
<body>
  <div class="print-toolbar">
    <div>
      <strong>${projectName}</strong> · 全套矢量电气原理图（共 ${total} 页 · A3 横向）
      <span class="meta"> ｜ 编制日期：${today} ｜ 状态：${escHtml(gateStatus)}（打印对话框选择「另存为 PDF」→ 纸张 A3 横向 / 无边距）</span>
    </div>
    <button onclick="window.print()">打印 / 另存为 A3 PDF</button>
  </div>
  ${pagesHtml}
</body>
</html>`;
}

export function openSchematicPdfPrint(p, svgPages, meta = {}) {
  const html = buildSchematicPdfHtml(p, svgPages, meta);
  const win = typeof window !== "undefined" ? window.open("", "_blank") : null;
  if (!win) {
    downloadText(`${p?.name || "控制柜"}_全套原理图_A3打印版.html`, html, "text/html;charset=utf-8");
    return false;
  }
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 350);
  return true;
}

export function generateFullDeliveryBookHtml(p, routes = [], svgPages = [], meta = {}) {
  const projectName = escHtml(p?.name || "控制柜工程");
  const today = new Date().toISOString().slice(0, 10);
  const bom = buildBomSummary(p);
  const stockPlan = buildStockCutPlan(p, 2000);
  const drills = buildDrillTable(p);
  const doorCutouts = buildDoorCutoutTable(p);
  const doorSvg = buildDoorCutoutSvg(p);
  const cuts = buildCutList(p, routes);
  const ferrules = buildFerruleRows(p, routes);
  const powerBudget = analyzePowerBudget(p);
  const thermal = analyzeThermal(p);
  const swing = analyzeDoorSwingCollision(p);
  const gateStatus = meta.allGatesPassed ? "G1–G5 合规门禁通过" : `待复核门禁项 ${meta.errorCount || 0} 处`;

  const plateSvgItems = (p?.items || [])
    .filter((o) => o.face === 0)
    .map((o) => {
      const fill = o.kind === "rail" ? "#e5d7a3" : o.kind === "duct" ? "#cbd5e1" : "#f8fafc";
      const stroke = o.kind === "rail" ? "#92400e" : o.kind === "duct" ? "#475569" : "#0f172a";
      return (
        `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>` +
        (real(o)
          ? `<text x="${o.x + o.w / 2}" y="${o.y + o.h / 2 + 2.5}" text-anchor="middle" font-size="7" font-weight="bold" fill="#0f172a">${escHtml(o.tag)}</text>`
          : "")
      );
    })
    .join("");
  const plateSvgWires = routes
    .filter((r) => r.face === 0 && r.path)
    .map((r) => `<polyline points="${r.path.map((pt) => pt.join(",")).join(" ")}" fill="none" stroke="${r.color}" stroke-width="1.6"/>`)
    .join("");

  const totalPages = 5 + svgPages.length;
  const pageHeader = (no, title) => `
    <div class="doc-hdr">
      <div><strong>${projectName}</strong> · ${escHtml(title)}</div>
      <span>规格：${p.width}×${p.height}×${p.depth} mm（板 ${p.w}×${p.h} mm） ｜ 日期：${today} ｜ 第 ${no} / ${totalPages} 页</span>
    </div>`;

  const schematicSections = svgPages
    .map(
      (pg, idx) => `
  <section class="a3-page" data-page="${5 + idx}" data-code="${escHtml(pg.pageCode)}">
    ${pg.svgMarkup || ""}
  </section>`,
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>${projectName} - 成套工程完整交付图册 (A3)</title>
<style>
  @page { size: A3 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 0; background: #e2e8f0; font-family: "Microsoft YaHei UI", Arial, sans-serif; color: #0f172a; }
  .print-toolbar { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; padding: 10px 20px; background: #0f172a; color: #fff; }
  .print-toolbar strong { color: #2dd4bf; }
  .print-toolbar button { padding: 8px 18px; background: #0d9488; color: #fff; border: 0; border-radius: 6px; font-weight: 700; cursor: pointer; }
  .a3-page { width: 420mm; height: 297mm; margin: 10mm auto; background: #fff; box-shadow: 0 8px 28px rgba(15,23,42,0.2); overflow: hidden; page-break-after: always; break-after: page; }
  .a3-page:last-child { page-break-after: auto; break-after: auto; }
  .doc-sheet { padding: 12mm 14mm; display: flex; flex-direction: column; gap: 8px; }
  .doc-hdr { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0d9488; padding-bottom: 6px; font-size: 13px; }
  .doc-hdr strong { font-size: 17px; color: #0f172a; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: start; }
  .card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #f8fafc; font-size: 12px; }
  .card h4 { margin: 0 0 6px; font-size: 13px; color: #0f766e; }
  .ok { color: #15803d; font-weight: 600; }
  .warn { color: #b91c1c; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; background: #fff; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 700; }
  .svg-box { border: 1px solid #cbd5e1; background: #fff; padding: 8px; display: flex; justify-content: center; align-items: center; height: 155mm; }
  .svg-box svg { max-width: 100%; max-height: 100%; }
  .a3-page > svg { display: block; width: 100%; height: 100%; }
  @media print {
    body { background: #fff; }
    .print-toolbar { display: none !important; }
    .a3-page { margin: 0; box-shadow: none; width: 420mm; height: 297mm; }
  }
</style>
</head>
<body>
  <div class="print-toolbar">
    <div><strong>${projectName}</strong> · 整柜工程完整设计交付包（共 ${totalPages} 页 · A3 横向：封面/校验 → BOM/套裁 → 安装板钻孔 → 柜门开孔 → 全套原理图 → 接线与号码管）</div>
    <button onclick="window.print()">打印 / 另存为整套 A3 PDF</button>
  </div>

  <section class="a3-page doc-sheet" data-page="1">
    ${pageHeader(1, "01 · 工程封面与电气/热学校验报告")}
    <div class="grid-2">
      <div class="card">
        <h4>工程基础参数</h4>
        <p>工程名称：<b>${projectName}</b> ｜ 柜体规格：${p.width}×${p.height}×${p.depth} mm（安装板 ${p.w}×${p.h} mm）</p>
        <p>柜内器件总计：${(p.items || []).filter(real).length} 台 ｜ 电气连线总数：${routes.length} 条</p>
        <p>原理图合规门禁：<span class="${meta.allGatesPassed ? "ok" : "warn"}">${escHtml(gateStatus)}</span></p>
        <p>3D 关门动态干涉：<span class="${swing.collisions.length ? "warn" : "ok"}">${swing.collisions.length ? `发现 ${swing.collisions.length} 处碰撞风险` : "0°~100° 开合扫掠无干涉"}</span></p>
      </div>
      <div class="card">
        <h4>24V DC 开关电源容量校核</h4>
        <p>实配开关电源总额定输出：<b>${powerBudget.capacityA} A</b> ｜ 柜内统计 24V 负载：<b>${powerBudget.totalA} A</b>（含20%余量需 ${powerBudget.designA} A）</p>
        <p class="${powerBudget.overload ? "warn" : "ok"}">${escHtml(powerBudget.recommendation)}</p>
      </div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h4>柜内热设计与强迫风冷闭环（IEC 60890）</h4>
        <p>估算总发热功耗：<b>${thermal.totalWatts} W</b> ｜ 有效散热面积：${thermal.areaM2} m² ｜ 自然温升：+${thermal.deltaT} K（内部约 ${thermal.internalC}℃）</p>
        <p>已配风机风量：<b>${thermal.installedAirflowM3h} m³/h</b> ｜ 风冷后预计柜内温度：<b>${thermal.withFanInternalC}℃</b></p>
        <p class="${thermal.needFan && !thermal.fanSufficient ? "warn" : "ok"}">${escHtml(thermal.fanRecommendation)}</p>
      </div>
      <div class="card">
        <h4>交付图纸目录索引</h4>
        <p>P1：工程封面与电气/热学校验报告</p>
        <p>P2：元器件汇总采购清单 (BOM) 与 2m 导轨/线槽套裁下料</p>
        <p>P3：安装板 2D 矢量布置图与 CNC 钻孔坐标表</p>
        <p>P4：前柜门矢量开孔图与开孔尺寸坐标表</p>
        <p>P5–P${4 + svgPages.length}：全套 A3 矢量电气原理图 (${svgPages.length} 页)</p>
        <p>P${totalPages}：导线三维净长下料与号码管打号机清单</p>
      </div>
    </div>
  </section>

  <section class="a3-page doc-sheet" data-page="2">
    ${pageHeader(2, "02 · 元器件汇总采购清单 (BOM) 与 2m 辅材套裁")}
    <table>
      <thead><tr><th>序号</th><th>类别</th><th>品牌</th><th>型号/规格</th><th>名称</th><th>数量</th><th>尺寸/总长</th><th>位号</th><th>安装面</th></tr></thead>
      <tbody>${bom.slice(0, 26).map((r) => `<tr><td>${r.index}</td><td>${escHtml(r.cat)}</td><td>${escHtml(r.brand)}</td><td>${escHtml(r.model)}</td><td>${escHtml(r.name)}</td><td>${r.qty}</td><td>${escHtml(r.dims)}</td><td>${escHtml(r.tags)}</td><td>${escHtml(r.face)}</td></tr>`).join("")}</tbody>
    </table>
    <div class="card" style="margin-top:6px;">
      <h4>导轨与线槽 2000mm 标准定长套裁下料方案（锯缝 5mm）</h4>
      <table>
        <thead><tr><th>规格</th><th>需求根数</th><th>总长 mm</th><th>利用率</th><th>切割明细</th></tr></thead>
        <tbody>${stockPlan.map((s) => `<tr><td>${escHtml(s.keyLabel)}</td><td>${s.barsNeeded} 根</td><td>${s.totalLength}</td><td>${s.utilizationPct}%</td><td>${s.schedule.map((b) => `#${b.barNo}[${b.cuts.join("+")}]余${b.scrap}`).join("；")}</td></tr>`).join("")}</tbody>
      </table>
    </div>
  </section>

  <section class="a3-page doc-sheet" data-page="3">
    ${pageHeader(3, "03 · 安装板布置矢量图与数控钻孔坐标")}
    <div class="grid-2">
      <div class="svg-box">
        <svg viewBox="-12 -12 ${p.w + 24} ${p.h + 24}">
          <rect x="0" y="0" width="${p.w}" height="${p.h}" fill="#f1f5f9" stroke="#334155" stroke-width="1.5"/>
          ${plateSvgItems}${plateSvgWires}
        </svg>
      </div>
      <div>
        <table>
          <thead><tr><th>序号</th><th>位号</th><th>孔位说明</th><th>X(mm)</th><th>Y(mm)</th><th>孔径</th><th>状态</th></tr></thead>
          <tbody>${drills.slice(0, 28).map((h) => `<tr><td>${h.index}</td><td>${escHtml(h.tag)}</td><td>${escHtml(h.purpose)}</td><td>${h.x}</td><td>${h.y}</td><td>${h.dia}</td><td class="${h.verified ? "ok" : "warn"}">${escHtml(h.status)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
  </section>

  <section class="a3-page doc-sheet" data-page="4">
    ${pageHeader(4, "04 · 前柜门开孔矢量图与开孔坐标表")}
    <div class="grid-2">
      <div class="svg-box">${doorSvg}</div>
      <div>
        <table>
          <thead><tr><th>序号</th><th>位号</th><th>型号</th><th>开孔规格</th><th>左距 X(mm)</th><th>下距 Y(mm)</th><th>状态</th></tr></thead>
          <tbody>${doorCutouts.slice(0, 28).map((r) => `<tr><td>${r.index}</td><td>${escHtml(r.tag)}</td><td>${escHtml(r.model)}</td><td><b>${escHtml(r.specText)}</b></td><td>${r.cx}</td><td>${r.cyBot}</td><td>${escHtml(r.status)}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </div>
  </section>

  ${schematicSections}

  <section class="a3-page doc-sheet" data-page="${totalPages}">
    ${pageHeader(totalPages, `${String(totalPages).padStart(2, "0")} · 导线三维下料表与号码管打印清册`)}
    <table>
      <thead><tr><th>序号</th><th>线号</th><th>起点</th><th>终点</th><th>用途</th><th>线色</th><th>实配线径</th><th>建议线径</th><th>三维净长</th><th>下料参考</th></tr></thead>
      <tbody>${cuts.slice(0, 22).map((c) => `<tr><td>${c.index}</td><td><b>${escHtml(c.wireNo)}</b></td><td>${escHtml(c.from)}</td><td>${escHtml(c.to)}</td><td>${escHtml(c.roleName)}</td><td>${escHtml(c.colorName)}</td><td>${escHtml(c.gauge)}</td><td class="${c.gaugeWarning ? "warn" : ""}">${escHtml(c.suggestedGauge)}</td><td>${c.planeLen || "-"}</td><td>${c.cutLen || "-"}</td></tr>`).join("")}</tbody>
    </table>
    <div class="card" style="margin-top:6px;">
      <h4>号码管打号机清单预览（全柜共 ${ferrules.length} 个端头套管，完整列表可导出打号机 CSV）</h4>
      <p>${ferrules.slice(0, 16).map((f) => `[${escHtml(f.wireNo)}: ${escHtml(f.localTerminal)}]`).join("  ·  ")}</p>
    </div>
  </section>
</body>
</html>`;
}

export function openFullDeliveryBookPrint(p, routes = [], svgPages = [], meta = {}) {
  const html = generateFullDeliveryBookHtml(p, routes, svgPages, meta);
  const win = typeof window !== "undefined" ? window.open("", "_blank") : null;
  if (!win) {
    downloadText(`${p?.name || "控制柜"}_整柜完整交付包_A3打印版.html`, html, "text/html;charset=utf-8");
    return false;
  }
  win.document.write(html);
  win.document.close();
  setTimeout(() => win.print(), 350);
  return true;
}

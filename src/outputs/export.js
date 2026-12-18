import { faces } from "../core/model.js";
import { wireInfo, AUX_CONTACT_MODULES, getPartCutout, getPartMountHoles, suggestWireGauge } from "../core/engineering.js";
import { real } from "../engine/route.js";

const r1 = (n) => Math.round(n * 10) / 10;

const escHtml = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const csvCell = (v) =>
  '"' +
  String(v ?? "")
    .replace(/^[=+@\-]/, "'$&")
    .replaceAll('"', '""') +
  '"';

export function downloadText(filename, content, mime = "text/plain;charset=utf-8") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

export function buildStockCutPlan(p, stockLen = 2000, kerf = 5) {
  const groups = new Map();
  for (const o of p.items) {
    if (o.kind !== "rail" && o.kind !== "duct") continue;
    const sec = Math.round(Math.min(o.w, o.h));
    const type = o.kind === "rail" ? "导轨" : "线槽";
    const key = `${o.kind}|${sec}`;
    if (!groups.has(key)) {
      groups.set(key, {
        type,
        size: `${sec} mm`,
        keyLabel: o.kind === "rail" ? `TS35 导轨 (${sec} mm)` : `PVC 线槽 (${sec} mm)`,
        pieces: [],
      });
    }
    groups.get(key).pieces.push(Math.round(Math.max(o.w, o.h)));
  }

  const out = [];
  for (const g of groups.values()) {
    const sorted = [...g.pieces].sort((a, b) => b - a);
    const bars = [];
    for (const len of sorted) {
      let targetBar = bars.find((b) => {
        const extraKerf = b.cuts.length > 0 ? kerf : 0;
        return b.remaining >= len + extraKerf;
      });
      if (!targetBar) {
        targetBar = { barNo: bars.length + 1, cuts: [], used: 0, remaining: Math.max(stockLen, len) };
        bars.push(targetBar);
      }
      const cutCost = targetBar.cuts.length > 0 ? len + kerf : len;
      targetBar.cuts.push(len);
      targetBar.used += len;
      targetBar.remaining = Math.max(0, targetBar.remaining - cutCost);
    }
    const schedule = bars.map((b) => ({
      barNo: b.barNo,
      cuts: b.cuts,
      used: b.used,
      scrap: b.remaining,
    }));
    const totalLength = sorted.reduce((s, n) => s + n, 0);
    const totalStock = bars.reduce((s, b) => s + Math.max(stockLen, b.used), 0);
    const utilizationPct = totalStock ? Math.min(100, Math.round((totalLength / totalStock) * 1000) / 10) : 0;
    out.push({
      type: g.type,
      size: g.size,
      keyLabel: g.keyLabel,
      pieces: sorted,
      barsNeeded: bars.length,
      totalLength,
      utilizationPct,
      schedule,
    });
  }
  return out;
}

export function exportMultiCabinetBomCsv(projectName, cabinets) {
  const merged = new Map();
  for (const cab of cabinets) {
    for (const r of buildBomSummary(cab)) {
      const key = `${r.cat}|${r.brand}|${r.model}`;
      if (!merged.has(key)) {
        merged.set(key, {
          cat: r.cat,
          brand: r.brand,
          model: r.model,
          name: r.name,
          qty: 0,
          mmSum: 0,
          isMat: r.dims.startsWith("合计 "),
          dims: r.dims,
          tags: [],
          faces: new Set(),
        });
      }
      const m = merged.get(key);
      m.qty += r.qty;
      if (m.isMat) {
        const num = parseInt(r.dims.replace(/[^\d]/g, ""), 10) || 0;
        m.mmSum += num;
      }
      m.tags.push(`${cab.name}:[${r.tags}]`);
      r.face.split("/").forEach((f) => f && m.faces.add(f));
    }
  }
  const rows = [
    ["序号", "类别", "品牌", "型号/规格", "名称", "整项目总数量", "尺寸/总长", "所属机柜与位号", "安装面"],
    ...[...merged.values()].map((m, idx) => [
      idx + 1,
      m.cat,
      m.brand,
      m.model,
      m.name,
      m.qty,
      m.isMat ? `合计 ${m.mmSum} mm (约 ${Math.ceil(m.mmSum / 2000)} 根2m料)` : m.dims,
      m.tags.join("；"),
      [...m.faces].join("/"),
    ]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  downloadText(`${projectName || "成套工程"}_多柜合并采购清单.csv`, csv, "text/csv;charset=utf-8");
}

export function buildBomSummary(p) {
  const groups = new Map();
  for (const o of p.items) {
    const isMaterial = !real(o);
    const key = isMaterial
      ? `${o.kind}|${Math.min(o.w, o.h)}`
      : `${o.brand || ""}|${o.model || o.name}|${o.cat || ""}`;
    if (!groups.has(key)) {
      groups.set(key, {
        cat: isMaterial ? (o.kind === "rail" ? "导轨" : "线槽") : o.cat || o.name,
        brand: isMaterial ? "通用辅材" : o.brand || "",
        model: isMaterial
          ? `${o.kind === "rail" ? "TS35 导轨" : "PVC 走线槽"} (${Math.min(o.w, o.h)} mm)`
          : o.model || o.name,
        name: o.name,
        dims: `${o.w}×${o.h}${o.d ? "×" + o.d : ""}`,
        qty: 0,
        totalLengthMm: 0,
        tags: [],
        faces: new Set(),
        isMaterial,
      });
    }
    const g = groups.get(key);
    g.qty += 1;
    if (isMaterial) g.totalLengthMm += Math.max(o.w, o.h);
    g.tags.push(o.tag);
    g.faces.add(faces[o.face]);
    if (o.auxModule && AUX_CONTACT_MODULES[o.auxModule] && o.auxModule !== "none") {
      const auxSpec = AUX_CONTACT_MODULES[o.auxModule];
      const auxKey = `AUX|施耐德|${auxSpec.code}|附件`;
      if (!groups.has(auxKey)) {
        groups.set(auxKey, {
          cat: "附件",
          brand: "施耐德",
          model: auxSpec.code,
          name: auxSpec.label,
          dims: "44×39×36",
          qty: 0,
          totalLengthMm: 0,
          tags: [],
          faces: new Set(),
          isMaterial: false,
        });
      }
      const ag = groups.get(auxKey);
      ag.qty += 1;
      ag.tags.push(`${o.tag}(前装)`);
      ag.faces.add(faces[o.face]);
    }
  }
  return [...groups.values()].map((g, idx) => ({
    index: idx + 1,
    cat: g.cat,
    brand: g.brand,
    model: g.model,
    name: g.name,
    dims: g.isMaterial ? `合计 ${Math.round(g.totalLengthMm)} mm` : g.dims + " mm",
    qty: g.qty,
    tags: g.tags.join(", "),
    face: [...g.faces].join("/"),
  }));
}

export function buildCutList(p, routes, allowance = 60) {
  const byKey = new Map(p.items.map((o) => [o.key, o]));
  const desc = (end) => {
    const o = byKey.get(end.key);
    return o ? `${o.tag}/${o.pins?.[end.i]?.[0] || end.i}` : "?";
  };
  return routes.map((r, idx) => {
    const itemA = byKey.get(r.l.a.key);
    const itemB = byKey.get(r.l.b.key);
    const [roleName, colorName] = wireInfo(r.l);
    const gauge = r.l.gauge || (["power", "redL", "earth", "l1", "l2", "l3"].includes(r.l.role) ? "2.5 mm²" : "1.0 mm²");
    const check = suggestWireGauge({ ...r.l, gauge }, itemA, itemB);
    const wireNo = r.l.wireNo || `W${101 + idx}`;
    const netLen = r.path ? r.length : 0;
    const cutLen = r.path ? netLen + allowance : 0;
    return {
      index: idx + 1,
      wireNo,
      from: desc(r.l.a),
      to: desc(r.l.b),
      face: r.crossDoor ? "跨门(板↔门)" : faces[r.face],
      roleName,
      colorName,
      colorHex: r.color,
      gauge,
      suggestedGauge: check.recommended,
      gaugeWarning: check.mismatch ? check.reason : "",
      currentA: check.currentA,
      status: r.path ? (r.crossDoor ? "跨门过线" : "已入槽") : "未入槽",
      planeLen: netLen,
      netLen,
      allowance,
      cutLen,
      segments: r.segments || null,
    };
  });
}

export function buildDrillTable(p) {
  const holes = [];
  let idx = 1;
  for (const [label, x, y] of [
    ["安装板左下固定孔", 12, p.h - 12],
    ["安装板右下固定孔", p.w - 12, p.h - 12],
    ["安装板左上固定孔", 12, 12],
    ["安装板右上固定孔", p.w - 12, 12],
  ]) {
    holes.push({ index: idx++, tag: "PLATE", purpose: label, x: r1(x), y: r1(y), dia: "Ø8.5", verified: false, status: "待复核(程序推算)" });
  }
  for (const o of p.items.filter((i) => i.face === 0)) {
    for (const h of getPartMountHoles(o)) {
      holes.push({ index: idx++, ...h });
    }
  }
  return holes;
}

export function buildDoorCutoutTable(p) {
  const rows = [];
  let idx = 1;
  for (const o of p.items.filter((i) => i.face === 1)) {
    const cut = getPartCutout(o);
    if (!cut) continue;
    const cx = r1(o.x + o.w / 2);
    const cyTop = r1(o.y + o.h / 2);
    const cyBot = r1(p.height - cyTop);
    const specText = cut.shape === "circle" ? `Ø${cut.dia} mm 圆孔` : `${cut.w}×${cut.h} mm 方孔`;
    rows.push({
      index: idx++,
      key: o.key,
      tag: o.tag,
      model: o.model || o.name,
      cat: o.cat || "",
      shape: cut.shape,
      dia: cut.dia || null,
      cutW: cut.w || cut.dia,
      cutH: cut.h || cut.dia,
      outerW: o.w,
      outerH: o.h,
      cx,
      cyTop,
      cyBot,
      specText,
      verified: !!cut.verified,
      status: cut.verified ? `🟢 ${cut.note}` : `🟡 ${cut.note}`,
    });
  }
  return rows;
}

export function buildDoorCutoutSvg(p) {
  const rows = buildDoorCutoutTable(p);
  const w = p.width || 800;
  const h = p.height || 1800;
  const pad = 65;
  const hingeYs = [Math.round(h * 0.14), Math.round(h * 0.5), Math.round(h * 0.86)];
  const hinges = hingeYs
    .map((hy) => `<rect x="-8" y="${hy - 18}" width="10" height="36" rx="2" fill="#475569"/>`)
    .join("");
  const cutoutsSvg = rows
    .map((r) => {
      const col = r.verified ? "#0369a1" : "#b45309";
      const fill = r.verified ? "#e0f2fe" : "#fef3c7";
      const cross = `<line x1="${r.cx - 16}" y1="${r.cyTop}" x2="${r.cx + 16}" y2="${r.cyTop}" stroke="#dc2626" stroke-width="0.9" stroke-dasharray="4 2"/>
        <line x1="${r.cx}" y1="${r.cyTop - 16}" x2="${r.cx}" y2="${r.cyTop + 16}" stroke="#dc2626" stroke-width="0.9" stroke-dasharray="4 2"/>`;
      const shapeSvg =
        r.shape === "circle"
          ? `<circle cx="${r.cx}" cy="${r.cyTop}" r="${r.dia / 2}" fill="${fill}" stroke="${col}" stroke-width="1.5"/>`
          : `<rect x="${r1(r.cx - r.cutW / 2)}" y="${r1(r.cyTop - r.cutH / 2)}" width="${r.cutW}" height="${r.cutH}" fill="${fill}" stroke="${col}" stroke-width="1.5"/>`;
      const bezel = `<rect x="${r1(r.cx - r.outerW / 2)}" y="${r1(r.cyTop - r.outerH / 2)}" width="${r.outerW}" height="${r.outerH}" fill="none" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="3 2"/>`;
      const lblY = r.shape === "circle" ? r.cyTop + r.dia / 2 + 12 : r.cyTop + r.cutH / 2 + 12;
      return `${bezel}${shapeSvg}${cross}<text x="${r.cx}" y="${lblY}" text-anchor="middle" font-size="9" font-weight="bold" fill="#0f172a">${escHtml(r.tag)} ${escHtml(r.shape === "circle" ? `Ø${r.dia}` : `${r.cutW}×${r.cutH}`)}</text>
        <text x="${r.cx}" y="${lblY + 10}" text-anchor="middle" font-size="7.5" fill="#475569">(${r.cx}, 下距${r.cyBot})</text>`;
    })
    .join("");
  const dimLines = `
    <line x1="0" y1="${h + 24}" x2="${w}" y2="${h + 24}" stroke="#0f172a" stroke-width="1"/>
    <text x="${w / 2}" y="${h + 38}" text-anchor="middle" font-size="12" font-weight="bold" fill="#0f172a">柜门宽 ${w} mm</text>
    <line x1="${w + 24}" y1="0" x2="${w + 24}" y2="${h}" stroke="#0f172a" stroke-width="1"/>
    <text x="${w + 30}" y="${h / 2}" font-size="12" font-weight="bold" fill="#0f172a" transform="rotate(90 ${w + 30} ${h / 2})">柜门高 ${h} mm</text>
  `;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} -35 ${w + pad * 2} ${h + 95}">
    <rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" stroke="#1e293b" stroke-width="2"/>
    <rect x="14" y="14" width="${Math.max(20, w - 28)}" height="${Math.max(20, h - 28)}" fill="none" stroke="#cbd5e1" stroke-width="0.9" stroke-dasharray="6 4"/>
    ${hinges}
    ${cutoutsSvg}
    ${dimLines}
  </svg>`;
}

export function exportDoorCutoutCsv(p) {
  const rows = buildDoorCutoutTable(p);
  const csvRows = [
    ["序号", "位号", "型号", "孔型与开孔尺寸", "中心距左边缘 X(mm)", "中心距下边缘 Y(mm)", "中心距上边缘 Y(mm)", "数据来源/状态"],
    ...rows.map((r) => [r.index, r.tag, r.model, r.specText, r.cx, r.cyBot, r.cyTop, r.status]),
  ];
  const csv = "\uFEFF" + csvRows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  downloadText(`${p.name}_前柜门开孔坐标表.csv`, csv, "text/csv;charset=utf-8");
}

export function buildFerruleRows(p, routes) {
  const list = buildCutList(p, routes);
  const rows = [];
  for (const r of list) {
    const sleeveSpec =
      r.gauge === "Cat5e 网线" || r.gauge === "RVVP 2×0.5"
        ? "标签纸(网线/通讯)"
        : parseFloat(r.gauge) >= 2.5
          ? "Ø4.0 号码管"
          : "Ø3.0 号码管";
    rows.push({
      wireNo: r.wireNo,
      endSide: "A端(起点)",
      localTerminal: r.from,
      remoteTerminal: r.to,
      labelText: `${r.wireNo} (${r.from}→${r.to})`,
      sleeveSpec,
      colorName: r.colorName,
      gauge: r.gauge,
    });
    rows.push({
      wireNo: r.wireNo,
      endSide: "B端(终点)",
      localTerminal: r.to,
      remoteTerminal: r.from,
      labelText: `${r.wireNo} (${r.to}←${r.from})`,
      sleeveSpec,
      colorName: r.colorName,
      gauge: r.gauge,
    });
  }
  return rows;
}

export function exportFerruleCsv(p, routes) {
  const rows = buildFerruleRows(p, routes);
  const csvRows = [
    ["线号", "端头", "本端端子", "对端去向", "打号机打印内容", "套管/标签规格", "线色", "线径"],
    ...rows.map((r) => [r.wireNo, r.endSide, r.localTerminal, r.remoteTerminal, r.labelText, r.sleeveSpec, r.colorName, r.gauge]),
  ];
  const csv = "\uFEFF" + csvRows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  downloadText(`${p.name}_号码管打号机清单.csv`, csv, "text/csv;charset=utf-8");
}

export function exportBomCsv(p) {
  const summary = buildBomSummary(p);
  const rows = [
    ["序号", "类别", "品牌", "型号/规格", "名称", "数量", "尺寸/长度", "包含位号", "安装面"],
    ...summary.map((r) => [r.index, r.cat, r.brand, r.model, r.name, r.qty, r.dims, r.tags, r.face]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  downloadText(`${p.name}_元器件采购清单.csv`, csv, "text/csv;charset=utf-8");
}

export function exportCutListCsv(p, routes, allowance = 60) {
  const list = buildCutList(p, routes, allowance);
  const rows = [
    ["序号", "线号/号码管", "起点", "终点", "安装面", "回路用途", "线色", "选定线径", "建议线径", "线径校核", "路径状态", "三维净长 mm", `参考下料(含余量${allowance}) mm`],
    ...list.map((r) => [
      r.index,
      r.wireNo,
      r.from,
      r.to,
      r.face,
      r.roleName,
      r.colorName,
      r.gauge,
      r.suggestedGauge || r.gauge,
      r.gaugeWarning || "通过",
      r.status,
      r.netLen || "",
      r.cutLen || "",
    ]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  downloadText(`${p.name}_加工下料与线号表.csv`, csv, "text/csv;charset=utf-8");
}

// --- Minimal AutoCAD ASCII DXF Builder (R12/2000 compatible) ---
function createDxf() {
  const entities = [];
  const layers = [
    ["FRAME", 7],
    ["PLATE", 7],
    ["DOOR", 5],
    ["RAIL", 2],
    ["DUCT", 8],
    ["DEVICE", 3],
    ["WIRE", 1],
    ["HOLE", 6],
    ["TEXT", 7],
    ["DIM", 4],
  ];

  const push = (...pairs) => {
    for (let i = 0; i < pairs.length; i += 2) {
      entities.push(String(pairs[i]), String(pairs[i + 1]));
    }
  };

  const line = (x1, y1, x2, y2, layer = "PLATE") => {
    push(0, "LINE", 8, layer, 10, r1(x1), 20, r1(y1), 11, r1(x2), 21, r1(y2));
  };

  const rect = (x, y, w, h, layer = "DEVICE") => {
    line(x, y, x + w, y, layer);
    line(x + w, y, x + w, y + h, layer);
    line(x + w, y + h, x, y + h, layer);
    line(x, y + h, x, y, layer);
  };

  const circle = (cx, cy, r, layer = "HOLE") => {
    push(0, "CIRCLE", 8, layer, 10, r1(cx), 20, r1(cy), 40, r1(r));
  };

  const text = (x, y, str, height = 6, layer = "TEXT") => {
    push(0, "TEXT", 8, layer, 10, r1(x), 20, r1(y), 40, r1(height), 1, String(str || ""));
  };

  const polyline = (pts, layer = "WIRE") => {
    for (let i = 1; i < pts.length; i++) {
      line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], layer);
    }
  };

  const build = () => {
    const out = [
      "0", "SECTION", "2", "HEADER",
      "9", "$INSUNITS", "70", "4",
      "0", "ENDSEC",
      "0", "SECTION", "2", "TABLES",
      "0", "TABLE", "2", "LAYER", "70", String(layers.length),
    ];
    for (const [name, color] of layers) {
      out.push("0", "LAYER", "2", name, "70", "0", "62", String(color), "6", "CONTINUOUS");
    }
    out.push("0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES");
    out.push(...entities);
    out.push("0", "ENDSEC", "0", "EOF");
    return out.join("\n") + "\n";
  };

  return { line, rect, circle, text, polyline, build };
}

export function generateLayoutDxf(p, routes) {
  const d = createDxf();
  const sheetW = p.w + p.width + 280;
  const sheetH = Math.max(p.h, p.height) + 210;

  // Engineering dimension helpers (extension lines + 45-deg tick marks + centered text on DIM layer)
  const dimH = (x1, x2, y, label, extFromY = null) => {
    const a = Math.min(x1, x2);
    const b = Math.max(x1, x2);
    if (b - a < 1) return;
    d.line(a, y, b, y, "DIM");
    if (extFromY != null) {
      d.line(a, extFromY, a, y + (y >= extFromY ? 4 : -4), "DIM");
      d.line(b, extFromY, b, y + (y >= extFromY ? 4 : -4), "DIM");
    }
    // 45-degree engineering ticks
    d.line(a - 2.5, y - 2.5, a + 2.5, y + 2.5, "DIM");
    d.line(b - 2.5, y - 2.5, b + 2.5, y + 2.5, "DIM");
    d.text((a + b) / 2 - Math.min(18, String(label).length * 1.8), y + 3, String(label), 4.2, "DIM");
  };
  const dimV = (x, y1, y2, label, extFromX = null) => {
    const a = Math.min(y1, y2);
    const b = Math.max(y1, y2);
    if (b - a < 1) return;
    d.line(x, a, x, b, "DIM");
    if (extFromX != null) {
      d.line(extFromX, a, x + (x >= extFromX ? 4 : -4), a, "DIM");
      d.line(extFromX, b, x + (x >= extFromX ? 4 : -4), b, "DIM");
    }
    d.line(x - 2.5, a - 2.5, x + 2.5, a + 2.5, "DIM");
    d.line(x - 2.5, b - 2.5, x + 2.5, b + 2.5, "DIM");
    d.text(x + 3.5, (a + b) / 2 - 2, String(label), 4.2, "DIM");
  };

  // Outer drawing border & title block
  d.rect(0, 0, sheetW, sheetH, "FRAME");
  d.rect(10, 10, sheetW - 20, sheetH - 20, "FRAME");
  d.rect(sheetW - 280, 10, 270, 55, "FRAME");
  d.text(sheetW - 270, 48, `PanelMind Layout: ${p.name}`, 8, "TEXT");
  d.text(sheetW - 270, 32, `Cabinet: ${p.width}x${p.height}x${p.depth} mm`, 6, "TEXT");
  d.text(sheetW - 270, 18, `Plate: ${p.w}x${p.h} mm`, 6, "TEXT");

  // Left view: Mounting Plate (face 0)
  const px0 = 75;
  const py0 = 105;
  d.text(px0, py0 + p.h + 28, `1. Mounting Plate (${p.w} x ${p.h} mm)`, 10, "TEXT");
  d.rect(px0, py0, p.w, p.h, "PLATE");
  // Overall plate width & height dimensions
  dimH(px0, px0 + p.w, py0 - 22, `${p.w} mm`, py0);
  dimV(px0 + p.w + 22, py0, py0 + p.h, `${p.h} mm`, px0 + p.w);

  // 4 mounting holes
  for (const hx of [px0 + 12, px0 + p.w - 12]) {
    for (const hy of [py0 + 12, py0 + p.h - 12]) {
      d.circle(hx, hy, 4, "HOLE");
    }
  }
  const toDxfY0 = (y) => py0 + (p.h - y);

  for (const o of p.items.filter((i) => i.face === 0)) {
    const x = px0 + o.x;
    const y = toDxfY0(o.y + o.h);
    const layer = o.kind === "rail" ? "RAIL" : o.kind === "duct" ? "DUCT" : "DEVICE";
    d.rect(x, y, o.w, o.h, layer);
    if (real(o)) {
      d.text(x + 2, y + o.h + 3, o.tag, 5, "TEXT");
      if (o.w >= 25) d.text(x + 2, y + o.h / 2, (o.model || "").slice(0, 16), 3.5, "TEXT");
    }
  }

  for (const r of routes) {
    if (r.face !== 0 || !r.path) continue;
    d.polyline(r.path.map(([x, y]) => [px0 + x, toDxfY0(y)]), "WIRE");
  }

  // Export DIN rail center-distance chain (left margin) & rail-to-duct vertical clearance onto DIM layer
  const rails0 = p.items.filter((i) => i.face === 0 && i.kind === "rail").sort((a, b) => a.y - b.y);
  const hDucts = p.items.filter((i) => i.face === 0 && i.kind === "duct" && i.w > i.h);
  if (rails0.length) {
    let prevTopY = 0;
    rails0.forEach((r, idx) => {
      const cy = r1(r.y + r.h / 2);
      const seg = r1(cy - prevTopY);
      dimV(px0 - 24, toDxfY0(cy), toDxfY0(prevTopY), idx === 0 ? `R1=${seg}` : `${seg}`, px0);
      prevTopY = cy;
    });
  }
  for (const r of rails0) {
    const above = hDucts
      .filter((du) => du.y + du.h <= r.y + 1 && Math.min(r.x + r.w, du.x + du.w) > Math.max(r.x, du.x))
      .sort((a, b) => b.y - a.y)[0];
    if (above) {
      const gap = r1(r.y - (above.y + above.h));
      const lx = px0 + r.x + Math.min(40, r.w * 0.25);
      dimV(lx, toDxfY0(r.y), toDxfY0(above.y + above.h), `${gap}mm`);
    }
    const below = hDucts
      .filter((du) => du.y >= r.y + r.h - 1 && Math.min(r.x + r.w, du.x + du.w) > Math.max(r.x, du.x))
      .sort((a, b) => a.y - b.y)[0];
    if (below) {
      const gap = r1(below.y - (r.y + r.h));
      const lx = px0 + r.x + r.w - Math.min(40, r.w * 0.25);
      dimV(lx, toDxfY0(below.y), toDxfY0(r.y + r.h), `${gap}mm`);
    }
  }

  // Export custom 2D rulers for face 0
  for (const rl of (p.rulers || []).filter((r) => (r.face ?? 0) === 0)) {
    const dist = r1(Math.hypot(rl.x2 - rl.x1, rl.y2 - rl.y1));
    d.line(px0 + rl.x1, toDxfY0(rl.y1), px0 + rl.x2, toDxfY0(rl.y2), "DIM");
    d.text(px0 + (rl.x1 + rl.x2) / 2, toDxfY0((rl.y1 + rl.y2) / 2) + 3, `${dist}mm`, 4, "DIM");
  }

  // Right view: Cabinet & Front Door Cutouts (face 1)
  const dx0 = px0 + p.w + 115;
  const dy0 = 105;
  d.text(dx0, dy0 + p.height + 28, `2. Front Door & Cutout (${p.width} x ${p.height} x ${p.depth} mm)`, 10, "TEXT");
  d.rect(dx0, dy0, p.width, p.height, "DOOR");
  // Overall door width & height dimensions
  dimH(dx0, dx0 + p.width, dy0 - 22, `${p.width} mm`, dy0);
  dimV(dx0 + p.width + 22, dy0, dy0 + p.height, `${p.height} mm`, dx0 + p.width);
  const toDxfY1 = (y) => dy0 + (p.height - y);

  for (const o of p.items.filter((i) => i.face === 1)) {
    const cxLocal = r1(o.x + o.w / 2);
    const cyLocal = r1(o.y + o.h / 2);
    const cx = dx0 + cxLocal;
    const cy = toDxfY1(cyLocal);
    const cut = getPartCutout(o);
    if (!cut) continue;
    if (cut.shape === "circle") {
      d.circle(cx, cy, cut.dia / 2, "HOLE");
      d.line(cx - 15, cy, cx + 15, cy, "DIM");
      d.line(cx, cy - 15, cx, cy + 15, "DIM");
      d.text(cx - 12, cy + 14, `${o.tag} D${cut.dia} (${cxLocal},${cyLocal})`, 4.2, "TEXT");
    } else {
      const rx = dx0 + o.x + (o.w - cut.w) / 2;
      const ry = toDxfY1(o.y + o.h / 2 + cut.h / 2);
      d.rect(rx, ry, cut.w, cut.h, "HOLE");
      d.line(cx - 15, cy, cx + 15, cy, "DIM");
      d.line(cx, cy - 15, cx, cy + 15, "DIM");
      d.text(rx + 2, ry + cut.h + 4, `${o.tag} ${cut.w}x${cut.h} (X=${cxLocal},Y=${cyLocal})`, 4.5, "TEXT");
    }
    // Center coordinate reference lines from door left & top edges
    d.line(dx0, cy, cx, cy, "DIM");
    d.line(cx, dy0 + p.height, cx, cy, "DIM");
  }

  // Export custom 2D rulers for face 1
  for (const rl of (p.rulers || []).filter((r) => r.face === 1)) {
    const dist = r1(Math.hypot(rl.x2 - rl.x1, rl.y2 - rl.y1));
    d.line(dx0 + rl.x1, toDxfY1(rl.y1), dx0 + rl.x2, toDxfY1(rl.y2), "DIM");
    d.text(dx0 + (rl.x1 + rl.x2) / 2, toDxfY1((rl.y1 + rl.y2) / 2) + 3, `${dist}mm`, 4, "DIM");
  }

  return d.build();
}

export function generateSchematicDxf(p, routes) {
  const d = createDxf();
  const realItems = p.items.filter(real);
  const cols = Math.max(4, realItems.length);
  const colW = 70;
  const margin = 40;
  const sheetW = margin * 2 + cols * colW;
  const sheetH = 340;

  d.rect(0, 0, sheetW, sheetH, "FRAME");
  d.rect(10, 10, sheetW - 20, sheetH - 20, "FRAME");
  d.text(20, sheetH - 26, `PanelMind Schematic: ${p.name}`, 9, "TEXT");

  // Top power buses: L1, L2, L3, N, PE, +24V, 0V
  const buses = ["L1", "L2", "L3", "N", "PE", "+24V", "0V"];
  const busY = (i) => sheetH - 45 - i * 10;
  buses.forEach((b, i) => {
    d.line(30, busY(i), sheetW - 30, busY(i), "WIRE");
    d.text(14, busY(i) - 2, b, 4.5, "TEXT");
  });

  // Sort items functionally
  const order = { 断路器: 1, 熔断器: 2, 浪涌保护: 2, 电源: 3, 接触器: 4, 热继电器: 5, 继电器: 6, PLC: 7, 变频器: 8, 端子: 9 };
  const sorted = [...realItems].sort((a, b) => (order[a.cat] || 9) - (order[b.cat] || 9));

  const pinPos = new Map();
  sorted.forEach((o, idx) => {
    const sx = margin + idx * colW + 10;
    const sy = 120;
    const sw = 48;
    const sh = 65;
    d.rect(sx, sy, sw, sh, "DEVICE");
    d.text(sx + 2, sy + sh + 6, o.tag, 6, "TEXT");
    d.text(sx + 2, sy + sh / 2, (o.model || "").slice(0, 10), 3.5, "TEXT");
    d.text(sx + 2, sy + sh / 2 - 7, o.cat || "", 3.5, "TEXT");

    const pins = o.pins || [];
    const topPins = pins.filter(([, , py, dir]) => dir === "上" || (!dir && py >= o.h / 2));
    const botPins = pins.filter(([, , py, dir]) => dir !== "上" && !(!dir && py >= o.h / 2));

    pins.forEach((pin, pi) => {
      const isTop = topPins.includes(pin);
      const list = isTop ? topPins : botPins;
      const li = list.indexOf(pin);
      const px = sx + ((li + 0.5) * sw) / Math.max(1, list.length);
      const py = isTop ? sy + sh + 10 : sy - 10;
      d.line(px, isTop ? sy + sh : sy, px, py, "DEVICE");
      d.text(px - 2, isTop ? sy + sh + 2 : sy - 5, pin[0], 2.5, "TEXT");
      pinPos.set(`${o.key}:${pi}`, [px, py, isTop]);
    });
  });

  // Draw schematic orthogonal connections with wire numbers
  routes.forEach((r, idx) => {
    const a = pinPos.get(`${r.l.a.key}:${r.l.a.i}`);
    const b = pinPos.get(`${r.l.b.key}:${r.l.b.i}`);
    if (!a || !b) return;
    const laneY = a[2] && b[2] ? 215 + (idx % 8) * 5 : 95 - (idx % 8) * 5;
    d.polyline(
      [
        [a[0], a[1]],
        [a[0], laneY],
        [b[0], laneY],
        [b[0], b[1]],
      ],
      "WIRE",
    );
    const midX = (a[0] + b[0]) / 2;
    d.text(midX - 6, laneY + 1.5, r.l.wireNo || `W${101 + idx}`, 3.5, "TEXT");
  });

  return d.build();
}

export function generatePdfReportHtml(p, routes) {
  const bom = buildBomSummary(p);
  const cuts = buildCutList(p, routes);
  const drills = buildDrillTable(p);
  const stockPlan = buildStockCutPlan(p, 2000);
  const realItems = p.items.filter(real);
  const byKey = new Map(p.items.map((o) => [o.key, o]));
  const today = new Date().toISOString().slice(0, 10);

  const termRows = [];
  for (const t of realItems.filter((o) => o.kind === "terminal" || o.cat === "端子" || o.cat === "汇流排")) {
    (t.pins || []).forEach(([pinName], idx) => {
      const r = routes.find((rt) => (rt.l.a.key === t.key && rt.l.a.i === idx) || (rt.l.b.key === t.key && rt.l.b.i === idx));
      const otherEnd = r ? (r.l.a.key === t.key && r.l.a.i === idx ? r.l.b : r.l.a) : null;
      const otherObj = otherEnd ? byKey.get(otherEnd.key) : null;
      termRows.push({
        tag: t.tag,
        pinName,
        wireNo: r ? r.l.wireNo || "-" : "备用",
        from: otherObj ? `${otherObj.tag}/${otherObj.pins?.[otherEnd.i]?.[0] || ""}` : "-",
        ext: r ? `EXT-${t.tag}-${pinName}` : "现场预留",
      });
    });
  }

  // Build Layout SVG
  const plateSvgItems = p.items
    .filter((o) => o.face === 0)
    .map((o) => {
      const fill = o.kind === "rail" ? "#e5d7a3" : o.kind === "duct" ? "#cbd5e1" : "#f8fafc";
      const stroke = o.kind === "rail" ? "#92400e" : o.kind === "duct" ? "#475569" : "#0f172a";
      return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${fill}" stroke="${stroke}" stroke-width="0.9"/>` +
        (real(o)
          ? `<text x="${o.x + o.w / 2}" y="${o.y + o.h / 2 + 2}" text-anchor="middle" font-size="6.5" font-weight="bold" fill="#0f172a">${escHtml(o.tag)}</text>`
          : "");
    })
    .join("");
  const plateSvgWires = routes
    .filter((r) => r.face === 0 && r.path)
    .map((r) => `<polyline points="${r.path.map((pt) => pt.join(",")).join(" ")}" fill="none" stroke="${r.color}" stroke-width="1.6"/>`)
    .join("");

  const doorSvgFull = buildDoorCutoutSvg(p);

  // Build EPLAN-style Schematic SVG (Power Distribution + Motor Main + Control)
  const schW = 1020;
  const schH = 560;
  const breakers = realItems.filter((o) => o.cat === "断路器");
  const psus = realItems.filter((o) => o.cat === "电源");
  const contactors = realItems.filter((o) => o.cat === "接触器");
  const thermals = realItems.filter((o) => o.cat === "热继电器");

  const schBus = [
    ["L1", 56, "#d4a008"],
    ["L2", 70, "#009944"],
    ["L3", 84, "#d51e26"],
    ["N", 98, "#38bdf8"],
    ["PE", 112, "#16a34a"],
  ]
    .map(
      ([lbl, y, col]) =>
        `<line x1="40" y1="${y}" x2="980" y2="${y}" stroke="${col}" stroke-width="1.5" ${lbl === "PE" ? 'stroke-dasharray="6 4"' : ""}/>
         <text x="16" y="${y + 3}" font-size="9" font-weight="bold" fill="${col}">${lbl}</text>`,
    )
    .join("");

  const psuSvg = psus[0]
    ? `<line x1="120" y1="56" x2="120" y2="200" stroke="#d51e26" stroke-width="1.3"/>
       <line x1="142" y1="98" x2="142" y2="200" stroke="#38bdf8" stroke-width="1.3"/>
       <rect x="106" y="200" width="84" height="58" fill="#f8fafc" stroke="#0f172a" stroke-width="1.4"/>
       <line x1="106" y1="258" x2="190" y2="200" stroke="#94a3b8" stroke-width="1"/>
       <text x="114" y="216" font-size="9" font-weight="bold">AC ~</text>
       <text x="182" y="250" text-anchor="end" font-size="9" font-weight="bold" fill="#1541b5">DC =</text>
       <text x="148" y="274" text-anchor="middle" font-size="9" font-weight="bold" fill="#007d78">${escHtml(psus[0].tag)} (${escHtml(psus[0].model)})</text>
       <line x1="128" y1="258" x2="128" y2="495" stroke="#1541b5" stroke-width="1.4"/>
       <line x1="168" y1="258" x2="168" y2="515" stroke="#2563eb" stroke-width="1.4"/>
       <line x1="128" y1="495" x2="980" y2="495" stroke="#1541b5" stroke-width="1.6"/>
       <line x1="168" y1="515" x2="980" y2="515" stroke="#2563eb" stroke-width="1.6"/>
       <text x="975" y="490" text-anchor="end" font-size="9" font-weight="bold" fill="#1541b5">+24V DC</text>
       <text x="975" y="510" text-anchor="end" font-size="9" font-weight="bold" fill="#2563eb">0V DC</text>`
    : "";

  const motorBranches = contactors
    .slice(0, 5)
    .map((km, idx) => {
      const bx = 280 + idx * 145;
      const qf = breakers[idx] || breakers[0];
      const fr = thermals[idx];
      const poles = [0, 1, 2]
        .map((i) => {
          const px = bx + i * 20;
          return `<circle cx="${px}" cy="${56 + i * 14}" r="2.2" fill="#0f172a"/>
            <line x1="${px}" y1="${56 + i * 14}" x2="${px}" y2="145" stroke="#0f172a" stroke-width="1.3"/>
            <line x1="${px - 5}" y1="147" x2="${px}" y2="173" stroke="#0f172a" stroke-width="1.6"/>
            <line x1="${px}" y1="173" x2="${px}" y2="215" stroke="#0f172a" stroke-width="1.3"/>
            <line x1="${px - 5}" y1="217" x2="${px}" y2="243" stroke="#0f172a" stroke-width="1.6"/>
            <line x1="${px}" y1="243" x2="${px}" y2="285" stroke="#0f172a" stroke-width="1.3"/>
            <polyline points="${px},285 ${px},295 ${px - 4},298 ${px + 4},304 ${px - 4},310 ${px},313 ${px},365" fill="none" stroke="#0f172a" stroke-width="1.3"/>
            <circle cx="${px}" cy="345" r="3.5" fill="#fff" stroke="#0f172a" stroke-width="1.1"/>`;
        })
        .join("");
      return `${poles}
        <text x="${bx - 8}" y="164" text-anchor="end" font-size="9" font-weight="bold" fill="#b91c1c">${escHtml(qf?.tag || "QF")}</text>
        <text x="${bx - 8}" y="234" text-anchor="end" font-size="9" font-weight="bold" fill="#007d78">${escHtml(km.tag)}</text>
        ${fr ? `<text x="${bx - 8}" y="305" text-anchor="end" font-size="9" font-weight="bold" fill="#b45309">${escHtml(fr.tag)}</text>` : ""}
        <circle cx="${bx + 20}" cy="385" r="18" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
        <text x="${bx + 20}" y="384" text-anchor="middle" font-size="10" font-weight="bold">M</text>
        <text x="${bx + 20}" y="395" text-anchor="middle" font-size="7.5">3~</text>
        <text x="${bx + 44}" y="390" font-size="8.5" font-weight="bold">M${idx + 1}</text>`;
    })
    .join("");

  const schNodes = schBus + psuSvg + motorBranches;
  const schWires = "";

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>${escHtml(p.name)} - 工程图纸与清单一览</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: "Microsoft YaHei UI", Arial, sans-serif; color: #111827; margin: 0; padding: 16px; }
  .page { page-break-after: always; margin-bottom: 24px; border: 1.5px solid #1e293b; padding: 14px; }
  .page:last-child { page-break-after: auto; }
  .hdr { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #007d78; padding-bottom: 6px; margin-bottom: 12px; }
  .hdr h2 { margin: 0; font-size: 16px; color: #0f172a; }
  .hdr span { font-size: 12px; color: #475569; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 6px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; }
  .drawings { display: flex; gap: 18px; align-items: flex-start; }
  .drawings > div { flex: 1; text-align: center; }
  svg { max-width: 100%; max-height: 460px; border: 1px solid #cbd5e1; background: #fff; }
  .bar { margin-bottom: 12px; }
  .warn-box { background: #fef2f2; border: 1.5px solid #dc2626; color: #991b1b; padding: 7px 10px; border-radius: 4px; font-size: 11px; font-weight: 600; margin: 8px 0; }
  @media print { .bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="bar">
    <button onclick="window.print()" style="padding:8px 18px;background:#007d78;color:#fff;border:0;border-radius:5px;cursor:pointer;font-size:14px;">打印 / 另存为 PDF</button>
  </div>

  <div class="page">
    <div class="hdr">
      <h2>01 · 电气控制柜图纸集 · 采购元器件清单 (BOM)</h2>
      <span>项目：${escHtml(p.name)} ｜ 柜体：${p.width}×${p.height}×${p.depth} mm ｜ 安装板：${p.w}×${p.h} mm ｜ 日期：${today}</span>
    </div>
    <table>
      <thead><tr><th>序号</th><th>类别</th><th>品牌</th><th>型号/规格</th><th>名称</th><th>数量</th><th>尺寸/总长</th><th>位号</th><th>安装面</th></tr></thead>
      <tbody>${bom
        .map(
          (r) =>
            `<tr><td>${r.index}</td><td>${escHtml(r.cat)}</td><td>${escHtml(r.brand)}</td><td>${escHtml(r.model)}</td><td>${escHtml(r.name)}</td><td>${r.qty}</td><td>${escHtml(r.dims)}</td><td>${escHtml(r.tags)}</td><td>${escHtml(r.face)}</td></tr>`,
        )
        .join("")}</tbody>
    </table>
  </div>

  <div class="page">
    <div class="hdr">
      <h2>02 · 安装板布置图、柜门开孔图 & 数控钻孔坐标表</h2>
      <span>安装板 ${p.w}×${p.h} mm ｜ 前门 ${p.width}×${p.height} mm（单位：mm，原点为左上角）</span>
    </div>
    <div class="drawings">
      <div>
        <div style="font-size:12px;font-weight:bold;margin-bottom:4px;">安装板布置与沿槽走线</div>
        <svg viewBox="-12 -12 ${p.w + 24} ${p.h + 24}" style="max-height:280px;">
          <rect x="0" y="0" width="${p.w}" height="${p.h}" fill="#f1f5f9" stroke="#334155" stroke-width="1.5"/>
          ${plateSvgItems}${plateSvgWires}
        </svg>
      </div>
      <div>
        <div style="font-size:12px;font-weight:bold;margin-bottom:4px;">前柜门精确开孔图</div>
        ${doorSvgFull.replace("<svg ", '<svg style="max-height:280px;" ')}
      </div>
    </div>
    <div style="font-size:12px;font-weight:bold;margin:8px 0 4px;">安装板数控加工钻孔坐标（共 ${drills.length} 孔位）</div>
    <div class="warn-box">⚠ 数控加工提示：标注为「标准安装孔 / 厂家规格」的点位可直接参考；标注「待复核(程序推算)」的点位请在加工前核对实物孔距。</div>
    <table>
      <thead><tr><th>序号</th><th>关联位号</th><th>孔位说明</th><th>X (mm)</th><th>Y (mm)</th><th>孔径</th><th>数据状态</th></tr></thead>
      <tbody>${drills
        .map((h) => `<tr><td>${h.index}</td><td>${escHtml(h.tag)}</td><td>${escHtml(h.purpose)}</td><td>${h.x}</td><td>${h.y}</td><td>${h.dia}</td><td style="color:${h.verified ? "#15803d" : "#b45309"};font-weight:600;">${escHtml(h.status || "待复核")}</td></tr>`)
        .join("")}</tbody>
    </table>
  </div>

  <div class="page">
    <div class="hdr">
      <h2>03 · 电气原理图（自动生成供审阅）</h2>
      <span>器件数：${realItems.length} ｜ 连接数：${routes.length}</span>
    </div>
    <svg viewBox="0 0 ${schW} ${schH}" style="width:100%;max-height:480px;">
      <line x1="20" y1="26" x2="${schW - 20}" y2="26" stroke="#111" stroke-width="1.5"/>
      <text x="22" y="22" font-size="8" font-weight="bold">L1 / L2 / L3 / N / PE</text>
      <line x1="20" y1="42" x2="${schW - 20}" y2="42" stroke="#1541b5" stroke-width="1.5"/>
      <text x="22" y="38" font-size="8" font-weight="bold" fill="#1541b5">+24V / 0V DC</text>
      ${schNodes}${schWires}
    </svg>
  </div>

  <div class="page">
    <div class="hdr">
      <h2>04 · 端子排接线与外部电缆清册</h2>
      <span>端子总点数：${termRows.length}</span>
    </div>
    <table>
      <thead><tr><th>端子排</th><th>柜内来源</th><th>线号</th><th>短接片</th><th>端子号</th><th>外部现场电缆去向</th></tr></thead>
      <tbody>${termRows
        .map((t, i) => {
          const prev = termRows[i - 1];
          const br = prev && prev.tag === t.tag && ["+24V", "0V", "PE", "N"].includes(t.wireNo) && prev.wireNo === t.wireNo;
          return `<tr><td>${escHtml(t.tag)}</td><td>${escHtml(t.from)}</td><td><b>${escHtml(t.wireNo)}</b></td><td>${br ? "●═● 短接" : "-"}</td><td>${escHtml(t.pinName)}</td><td>${escHtml(t.ext)}</td></tr>`;
        })
        .join("")}</tbody>
    </table>
  </div>

  <div class="page">
    <div class="hdr">
      <h2>05 · 加工下料与号码管接线表</h2>
      <span>线数：${cuts.length}（注：三维净长按实算分段路径累加，参考下料长度含剥线压接余量 60 mm）</span>
    </div>
    <table>
      <thead><tr><th>序号</th><th>线号</th><th>起点</th><th>终点</th><th>回路用途</th><th>线色</th><th>线径</th><th>状态</th><th>三维净长 mm</th><th>参考下料 mm</th></tr></thead>
      <tbody>${cuts
        .map(
          (c) =>
            `<tr><td>${c.index}</td><td><b>${escHtml(c.wireNo)}</b></td><td>${escHtml(c.from)}</td><td>${escHtml(c.to)}</td><td>${escHtml(c.roleName)}</td><td>${escHtml(c.colorName)}</td><td>${escHtml(c.gauge)}</td><td>${escHtml(c.status)}</td><td>${c.planeLen || "-"}</td><td>${c.cutLen || "-"}</td></tr>`,
        )
        .join("")}</tbody>
    </table>
    <div style="font-size:12px;font-weight:bold;margin:12px 0 4px;">导轨与线槽 2000mm 标准定长套裁下料方案（锯缝 5mm）</div>
    <table>
      <thead><tr><th>物料规格</th><th>需求根数 (2m/根)</th><th>总用长 mm</th><th>材料利用率</th><th>单根套裁切割明细</th></tr></thead>
      <tbody>${stockPlan
        .map(
          (s) =>
            `<tr><td><b>${escHtml(s.keyLabel)}</b></td><td>${s.barsNeeded} 根</td><td>${s.totalLength}</td><td>${s.utilizationPct}%</td><td>${s.schedule.map((b) => `#${b.barNo}: [${b.cuts.join("+")}] 余${b.scrap}`).join("；")}</td></tr>`,
        )
        .join("")}</tbody>
    </table>
  </div>
</body>
</html>`;
}

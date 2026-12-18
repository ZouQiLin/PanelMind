import { uid } from "../core/model.js";
import { real, depth } from "./route.js";
import { templates, wiring } from "../core/engineering.js";
import { assignWireNumbers } from "./circuits.js";
import { buildTerminalStrip, findTerminalRailSpot } from "../core/terminals.js";

const r1 = (n) => Math.round(n * 10) / 10;

const ZONES = [
  ["进线与电源区", new Set(["断路器", "熔断器", "浪涌保护", "电源", "变压器", "互感器"])],
  ["控制与通信区", new Set(["PLC", "通信网络", "安全隔离"])],
  ["执行与驱动区", new Set(["接触器", "热继电器", "继电器", "继电器底座", "变频器", "软启动器", "伺服步进", "其他"])],
  ["底部端子与辅材区", new Set(["端子", "汇流排", "插座", "辅材"])],
];

const NO_RAIL_CATS = new Set(["变频器", "软启动器", "伺服步进", "汇流排", "辅材", "变压器", "互感器"]);

function zoneIndex(o) {
  if (o.kind === "terminal") return 3;
  const i = ZONES.findIndex(([, set]) => set.has(o.cat || "其他"));
  return i >= 0 ? i : 2;
}

function pairGap(prev, cur) {
  if (!prev) return 0;
  if (prev.cat === "PLC" && cur.cat === "PLC" && prev.brand === cur.brand) return 0;
  if (["电源", "变频器", "软启动器", "伺服步进"].includes(prev.cat) || ["电源", "变频器", "软启动器", "伺服步进"].includes(cur.cat)) {
    return 15;
  }
  return 6;
}

export function autoLayout(p) {
  const plateW = p.w;
  const plateH = p.h;
  const marginX = 16;
  const ductW = plateW >= 540 && plateH >= 650 ? 50 : 25;
  const ductH = ductW;
  const sidePad = 14;
  const dvLeftX = marginX;
  const dvRightX = Math.max(dvLeftX + ductW + 80, plateW - marginX - ductW);
  const usableW = dvRightX - (dvLeftX + ductW) - sidePad * 2;

  const frontAll = p.items.filter((o) => o.face === 0 && real(o));
  const lockedItems = frontAll.filter((o) => o.locked);
  const frontReal = frontAll.filter((o) => !o.locked);
  const otherItems = [...p.items.filter((o) => o.face !== 0), ...lockedItems];

  // Build wire affinity graph so interconnected devices stay adjacent
  const adj = new Map();
  for (const l of p.lines) {
    const ka = l.a.key,
      kb = l.b.key;
    if (!adj.has(ka)) adj.set(ka, new Set());
    if (!adj.has(kb)) adj.set(kb, new Set());
    adj.get(ka).add(kb);
    adj.get(kb).add(ka);
  }

  // Sort items within each zone consistently + greedy wire affinity ordering
  const byZone = ZONES.map(() => []);
  for (const o of frontReal) {
    byZone[zoneIndex(o)].push(o);
  }
  for (let zi = 0; zi < byZone.length; zi++) {
    const list = byZone[zi];
    list.sort((a, b) => {
      const catCmp = (a.cat || "").localeCompare(b.cat || "", "zh");
      if (catCmp !== 0) return catCmp;
      return (a.tag || "").localeCompare(b.tag || "", "zh", { numeric: true });
    });
    if (list.length > 2) {
      const ordered = [list.shift()];
      while (list.length) {
        const tail = ordered[ordered.length - 1];
        const neighbors = adj.get(tail.key);
        const nextIdx = neighbors
          ? list.findIndex((c) => neighbors.has(c.key) || (c.cat === tail.cat && c.brand === tail.brand))
          : -1;
        ordered.push(list.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0]);
      }
      byZone[zi] = ordered;
    }
  }

  // Split each zone into rows that fit usableW
  const rows = [];
  for (let zi = 0; zi < byZone.length; zi++) {
    const list = byZone[zi];
    if (!list.length) continue;
    let cur = [];
    let curW = 0;
    for (const item of list) {
      const gap = cur.length ? pairGap(cur[cur.length - 1], item) : 0;
      if (cur.length && curW + gap + item.w > usableW) {
        rows.push({ zi, items: cur, rowW: curW });
        cur = [item];
        curW = item.w;
      } else {
        curW += gap + item.w;
        cur.push(item);
      }
    }
    if (cur.length) rows.push({ zi, items: cur, rowW: curW });
  }

  // Determine vertical spacing (compress slightly if board is compact so everything fits cleanly)
  const totalItemH = rows.reduce((s, r) => s + Math.max(...r.items.map((o) => o.h)), 0);
  const topMargin = 16;
  const botMargin = 16;
  const numDucts = rows.length + 1;
  const defaultClear = 26;
  const availForClear = plateH - topMargin - botMargin - numDucts * ductH - totalItemH;
  const gapY = rows.length
    ? Math.max(12, Math.min(defaultClear, Math.floor(availForClear / (rows.length * 2))))
    : defaultClear;

  const newItems = [...otherItems];
  const hDucts = [];
  let y = topMargin;

  // Top horizontal duct
  hDucts.push({ y, h: ductH });
  y += ductH;

  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    const maxH = Math.max(...row.items.map((o) => o.h));
    const centerY = y + gapY + maxH / 2;

    // Add DIN rail if row contains rail-mounted components
    const needsRail = row.items.some((o) => !NO_RAIL_CATS.has(o.cat) && o.h <= 155);
    if (needsRail) {
      const railX = dvLeftX + ductW + 4;
      const railW = dvRightX - railX - 4;
      newItems.push({
        key: uid(),
        kind: "rail",
        name: "导轨",
        tag: "R" + (ri + 1),
        face: 0,
        x: r1(railX),
        y: r1(centerY - 17.5),
        w: r1(railW),
        h: 35,
        pins: [],
      });
    }

    // Center row items horizontally between vertical ducts (or spread nicely)
    let x = dvLeftX + ductW + sidePad + Math.max(0, (usableW - row.rowW) / 2);
    for (let i = 0; i < row.items.length; i++) {
      const o = row.items[i];
      if (i > 0) x += pairGap(row.items[i - 1], o);
      newItems.push({
        ...o,
        x: r1(x),
        y: r1(centerY - o.h / 2),
      });
      x += o.w;
    }

    y += gapY * 2 + maxH;
    hDucts.push({ y, h: ductH });
    y += ductH;
  }

  // Add horizontal ducts butt-jointed cleanly between left and right vertical ducts (zero overlap!)
  const hSpanX = dvLeftX + ductW;
  const hSpanW = dvRightX - (dvLeftX + ductW);
  hDucts.forEach((d, i) => {
    newItems.push({
      key: uid(),
      kind: "duct",
      name: `线槽 ${ductW}×50`,
      tag: "D" + (i + 1),
      face: 0,
      x: r1(hSpanX),
      y: r1(d.y),
      w: r1(hSpanW),
      h: d.h,
      d: 50,
      pins: [],
    });
  });

  // Add left & right vertical ducts connecting top duct to bottom duct
  const vTop = hDucts[0].y;
  const vBot = hDucts[hDucts.length - 1].y + ductH;
  [dvLeftX, dvRightX].forEach((vx, i) => {
    newItems.push({
      key: uid(),
      kind: "duct",
      name: `线槽 ${ductW}×50`,
      tag: "DV" + (i + 1),
      face: 0,
      x: r1(vx),
      y: r1(vTop),
      w: ductW,
      h: r1(vBot - vTop),
      d: 50,
      pins: [],
    });
  });

  // Auto-place compact inside-door wiring ducts (hinge vertical + horizontal button bus) if door has controls
  const doorControls = newItems.filter(
    (o) => o.face === 1 && real(o) && o.cat !== "铭牌",
  );
  const hasDoorDuct = newItems.some((o) => o.face === 1 && o.kind === "duct");
  if (doorControls.length && !hasDoorDuct) {
    const minBy = Math.min(...doorControls.map((o) => o.y));
    const maxByBot = Math.max(...doorControls.map((o) => o.y + o.h));
    const maxBxRight = Math.max(...doorControls.map((o) => o.x + o.w));
    const dThick = 22;
    const hBusY =
      maxByBot + 8 + dThick <= p.height - 12
        ? r1(maxByBot + 8)
        : r1(Math.max(12, minBy - 8 - dThick));
    const vTopDoor = r1(Math.max(20, Math.min(minBy, hBusY)));
    const vBotDoor = r1(Math.min(p.height - 20, Math.max(maxByBot, hBusY + dThick)));
    const vX = 20;
    newItems.push({
      key: uid(),
      kind: "duct",
      name: "门内线槽",
      tag: "DDV1",
      face: 1,
      ductType: "signal",
      x: vX,
      y: vTopDoor,
      w: dThick,
      h: r1(Math.max(60, vBotDoor - vTopDoor)),
      d: 22,
      pins: [],
    });
    const hStartX = vX + dThick;
    const hSpanW = r1(Math.max(60, Math.min(p.width - 20 - hStartX, maxBxRight + 10 - hStartX)));
    if (hSpanW >= 40) {
      newItems.push({
        key: uid(),
        kind: "duct",
        name: "门内线槽",
        tag: "DDH1",
        face: 1,
        ductType: "signal",
        x: hStartX,
        y: hBusY,
        w: hSpanW,
        h: dThick,
        d: 22,
        pins: [],
      });
    }
  }

  const requiredH = Math.ceil(vBot + botMargin);
  const maxRowW = rows.reduce((m, r) => Math.max(m, r.rowW), 0);
  const requiredW = Math.ceil(Math.max(plateW, maxRowW + (marginX + ductW + sidePad) * 2));
  const maxDepth = frontReal.reduce((m, o) => Math.max(m, depth(o)), 80);
  const requiredD = Math.ceil(maxDepth + 45);

  const recommendedTemplate =
    templates.find((t) => t.w >= requiredW && t.h >= requiredH && t.depth >= requiredD) || null;

  return {
    project: {
      ...p,
      items: newItems,
    },
    summary: {
      rows: rows.length,
      placed: frontReal.length,
      fitsWidth: requiredW <= plateW,
      fitsHeight: requiredH <= plateH,
      fitsDepth: requiredD <= p.depth,
      requiredW,
      requiredH,
      requiredD,
      recommendedTemplate,
    },
  };
}

function segInDuct(a, b, d) {
  const minX = Math.min(a[0], b[0]),
    maxX = Math.max(a[0], b[0]),
    minY = Math.min(a[1], b[1]),
    maxY = Math.max(a[1], b[1]);
  return maxX >= d.x && minX <= d.x + d.w && maxY >= d.y && minY <= d.y + d.h;
}

export function analyzeDucts(p, routes) {
  const ducts = p.items.filter((o) => o.kind === "duct" && o.face === 0);
  return ducts.map((d) => {
    let wireCount = 0;
    let areaMm2 = 0;
    for (const r of routes) {
      if (r.face !== 0 || !r.path || r.path.length < 3) continue;
      let hit = false;
      for (let i = 1; i < r.path.length - 2; i++) {
        if (segInDuct(r.path[i], r.path[i + 1], d)) {
          hit = true;
          break;
        }
      }
      if (hit) {
        wireCount++;
        const outerDia = ["power", "redL", "l1", "l2", "l3"].includes(r.l.role) ? 4.2 : 2.8;
        areaMm2 += Math.PI * (outerDia / 2) ** 2;
      }
    }
    const wDuct = Math.min(d.w, d.h);
    const hDuct = depth(d);
    const ductArea = wDuct * hDuct;
    const fillPct = Math.round((areaMm2 / Math.max(1, ductArea)) * 1000) / 10;
    const recommended =
      wireCount > 24 || fillPct > 45
        ? "60×80 mm"
        : wireCount > 12 || fillPct > 30
          ? "40×60 mm"
          : "25×40 mm";
    return {
      tag: d.tag,
      size: `${wDuct}×${hDuct} mm`,
      wireCount,
      fillPct,
      recommended,
      overload: fillPct > 45,
    };
  });
}

export function analyzeClearance(p) {
  const items = p.items.filter((o) => o.face === 0 && real(o));
  const ducts = p.items.filter((o) => o.face === 0 && o.kind === "duct");
  const tips = [];

  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (a.x < 12 || p.w - (a.x + a.w) < 12) {
      tips.push(`${a.tag} 距离安装板左右边缘不足 12 mm，建议留出固定与走线余量`);
    }
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (yOverlap > 5) {
        const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        if (gapX >= 0 && gapX < 10 && (a.cat === "电源" || b.cat === "电源" || a.cat === "变频器" || b.cat === "变频器")) {
          tips.push(`${a.tag} 与 ${b.tag} 横向散热间距仅 ${r1(gapX)} mm，建议 ≥ 15 mm`);
        }
      }
    }
    if (["电源", "PLC", "变频器", "软启动器", "伺服步进"].includes(a.cat)) {
      const minGap = a.cat === "变频器" || a.cat === "软启动器" ? 50 : 20;
      for (const d of ducts) {
        const xOverlap = Math.min(a.x + a.w, d.x + d.w) - Math.max(a.x, d.x);
        if (xOverlap > 8) {
          const gapY = Math.max(d.y - (a.y + a.h), a.y - (d.y + d.h));
          if (gapY >= 0 && gapY < minGap) {
            tips.push(`${a.tag} (${a.cat}) 距线槽 ${d.tag} 仅 ${r1(gapY)} mm，建议 ≥ ${minGap} mm 保证风道散热`);
            break;
          }
        }
      }
    }
  }

  // GB 5226.1 rail-to-duct minimum wiring clearance check
  const rails0 = p.items.filter((o) => o.face === 0 && o.kind === "rail");
  const hDucts = ducts.filter((d) => d.w > d.h);
  for (const r of rails0) {
    for (const d of hDucts) {
      const xOverlap = Math.min(r.x + r.w, d.x + d.w) - Math.max(r.x, d.x);
      if (xOverlap > 12) {
        const gapY = Math.max(d.y - (r.y + r.h), r.y - (d.y + d.h));
        if (gapY >= 0 && gapY < 25) {
          tips.push(`[GB 5226.1] 导轨 ${r.tag} 与线槽 ${d.tag} 净距仅 ${r1(gapY)} mm，建议 ≥ 25 mm 便于打线与散热`);
          break;
        }
      }
    }
  }

  const layoutWarn = analyzeLayoutWarnings(p, 0);
  for (const td of layoutWarn.tightDucts) {
    if (!tips.some((s) => s.includes(td.tag) && s.includes(td.ductTag))) {
      tips.push(td.message);
    }
  }
  return tips;
}

export function analyzeLayoutWarnings(p, face = 0) {
  const items = p.items.filter((o) => o.face === face);
  const parts = items.filter((o) => o.kind !== "rail" && o.kind !== "duct");
  const ducts = items.filter((o) => o.kind === "duct");
  const overlapKeys = new Set();
  const overlapList = [];

  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0.5 && oy > 0.5) {
        overlapKeys.add(a.key);
        overlapKeys.add(b.key);
        overlapList.push({
          aKey: a.key,
          bKey: b.key,
          aTag: a.tag,
          bTag: b.tag,
          message: `${a.tag} 与 ${b.tag} 位置重叠`,
        });
      }
    }
    for (const d of ducts) {
      const ox = Math.min(a.x + a.w, d.x + d.w) - Math.max(a.x, d.x);
      const oy = Math.min(a.y + a.h, d.y + d.h) - Math.max(a.y, d.y);
      if (ox > 0.5 && oy > 0.5) {
        overlapKeys.add(a.key);
        overlapKeys.add(d.key);
        overlapList.push({
          aKey: a.key,
          bKey: d.key,
          aTag: a.tag,
          bTag: d.tag,
          message: `${a.tag} 与线槽 ${d.tag} 重叠`,
        });
      }
    }
  }

  const tightDucts = [];
  const tightKeys = new Set();
  if (face === 0) {
    const hDucts = ducts.filter((d) => d.w > d.h);
    const wiredParts = parts.filter((o) => (o.pins?.length || 0) > 0);
    for (const a of wiredParts) {
      if (overlapKeys.has(a.key)) continue;
      let worst = null;
      for (const d of hDucts) {
        const ox = Math.min(a.x + a.w, d.x + d.w) - Math.max(a.x, d.x);
        if (ox <= 4) continue;
        const gapTop = a.y - (d.y + d.h);
        const gapBot = d.y - (a.y + a.h);
        const gap = gapTop >= 0 ? gapTop : gapBot >= 0 ? gapBot : -1;
        if (gap >= 0 && gap < 20) {
          const midX = r1((Math.max(a.x, d.x) + Math.min(a.x + a.w, d.x + d.w)) / 2);
          const y1 = gapTop >= 0 ? d.y + d.h : a.y + a.h;
          const y2 = gapTop >= 0 ? a.y : d.y;
          if (!worst || gap < worst.gap) {
            worst = {
              key: a.key,
              tag: a.tag,
              ductKey: d.key,
              ductTag: d.tag,
              side: gapTop >= 0 ? "上" : "下",
              gap: r1(gap),
              x: midX,
              y1: r1(y1),
              y2: r1(y2),
              message: `${a.tag} 距线槽 ${d.tag} 仅 ${r1(gap)} mm（< 20 mm 影响接线）`,
            };
          }
        }
      }
      if (worst) {
        tightDucts.push(worst);
        tightKeys.add(a.key);
      }
    }
  }

  return { overlapKeys, overlapList, tightKeys, tightDucts };
}

function estimateWatts(o) {
  if (!real(o)) return 0;
  const volFactor = ((o.w || 40) * (o.h || 80) * (o.d || 70)) / 300000;
  switch (o.cat) {
    case "电源":
      return Math.round(Math.max(12, 18 * volFactor));
    case "PLC":
      return o.w >= 90 ? 14 : 6;
    case "变频器":
      return Math.round(Math.max(35, 65 * volFactor));
    case "软启动器":
      return Math.round(Math.max(25, 45 * volFactor));
    case "伺服步进":
      return 32;
    case "接触器":
      return 5;
    case "热继电器":
      return 3;
    case "继电器":
    case "继电器底座":
      return 1.5;
    case "断路器":
      return Math.max(2, Math.round(o.w / 18) * 2.5);
    case "通信网络":
      return 6;
    case "HMI触摸屏":
      return 12;
    case "安全隔离":
      return 3;
    case "仪表":
      return 3;
    default:
      return 2;
  }
}

export function analyzeThermal(p, ambientC = 35) {
  const realItems = p.items.filter(real);
  const totalWatts = r1(realItems.reduce((s, o) => s + estimateWatts(o), 0));
  const wM = p.width / 1000,
    hM = p.height / 1000,
    dM = p.depth / 1000;
  // IEC 60890 effective enclosure cooling surface (front + sides + top + back*0.7)
  const areaM2 = r1(wM * hM * 1.7 + 2 * dM * hM + wM * dM);
  const deltaT = r1(totalWatts / (5.5 * Math.max(0.2, areaM2)));
  const internalC = r1(ambientC + deltaT);
  const needFan = internalC > 45;
  // Required airflow (m³/h) to hold ΔT <= 10 K
  const requiredAirflow = needFan ? Math.ceil((3.1 * totalWatts) / 10) : 0;

  // Detect installed cooling fans (via cabinet accessories or散热温控 components)
  let installedAirflowM3h = 0;
  if (p.accessories?.coolingFan || p.accessories?.fan) installedAirflowM3h += 55;
  for (const o of realItems) {
    if (o.cat === "散热温控" || /SK\s*32|风扇/i.test(`${o.model || ""} ${o.name || ""}`)) {
      const large = /3240|180/i.test(`${o.model || ""} ${o.name || ""}`) || (o.w || 0) >= 200;
      installedAirflowM3h += large ? 180 : 55;
    }
  }
  const hasFan = installedAirflowM3h > 0;
  const withFanDeltaT = hasFan
    ? r1(Math.min(deltaT, (3.1 * totalWatts) / Math.max(1, installedAirflowM3h) + 2))
    : deltaT;
  const withFanInternalC = r1(ambientC + withFanDeltaT);
  const fanSufficient = !needFan || (hasFan && installedAirflowM3h >= requiredAirflow && withFanInternalC <= 45);

  const fanRecommendation = !needFan
    ? "自然散热即可满足（建议保留顶部/底部散热余量）"
    : hasFan && fanSufficient
      ? `已配强制风冷（${installedAirflowM3h} m³/h ≥ 需求 ${requiredAirflow} m³/h），风冷后柜内约 ${withFanInternalC}℃（达标）`
      : hasFan
        ? `当前风机风量 ${installedAirflowM3h} m³/h 不足（需 ≥ ${requiredAirflow} m³/h），建议升级大风量风扇`
        : requiredAirflow <= 55
          ? `建议加装威图 SK 3238.100 过滤风扇（55 m³/h）+ 出风百叶网`
          : `建议加装威图 SK 3240.100 大风量过滤风扇（180 m³/h）+ 出风百叶网`;

  return {
    totalWatts,
    areaM2,
    ambientC,
    deltaT,
    internalC,
    needFan,
    requiredAirflow,
    installedAirflowM3h,
    withFanDeltaT,
    withFanInternalC,
    fanSufficient,
    fanRecommendation,
  };
}

function parsePsuRatedAmps(o) {
  const ep = o.elecParams || {};
  if (ep.ratedCurrent) {
    const m = String(ep.ratedCurrent).match(/(\d+(?:\.\d+)?)/);
    if (m) return Number(m[1]);
  }
  const m = `${o.model || ""} ${o.name || ""}`.toUpperCase();
  if (/6EP1332|HDR-60|NDR-60|LRS-50|LRS-75|2\.5A/.test(m)) return 2.5;
  if (/6EP1333|HDR-100|NDR-120|ABL8MEM24050|\b5A\b/.test(m)) return 5;
  if (/6EP1334|NDR-240|RSP-240|ABL8RPM24100|\b10A\b/.test(m)) return 10;
  if (/NDR-480|6EP1436|ABL8WPS24200|\b20A\b/.test(m)) return 20;
  const ampMatch = m.match(/(\d+(?:\.\d+)?)\s*A\b/);
  if (ampMatch) return Number(ampMatch[1]);
  const wMatch = m.match(/(?:HDR|NDR|MDR|LRS|RSP)-(\d+)/);
  if (wMatch) return r1(Number(wMatch[1]) / 24);
  return 5;
}

function estimateDcLoadAmps(o) {
  const ep = o.elecParams || {};
  if (ep.dcCurrentA !== undefined && ep.dcCurrentA !== "") {
    const v = Number(ep.dcCurrentA);
    if (!Number.isNaN(v) && v >= 0) return v;
  }
  const m = `${o.model || ""} ${o.name || ""}`;
  switch (o.cat) {
    case "PLC":
      return /1SR|1ST|1CR|CPU|121|151/i.test(m) || (o.w || 0) >= 65 ? 0.45 : 0.18;
    case "HMI触摸屏":
      return (o.w || 0) >= 240 ? 0.75 : 0.55;
    case "通信网络":
      return 0.25;
    case "安全隔离":
      return 0.15;
    case "继电器":
    case "继电器底座":
      return 0.04;
    case "按钮指示":
      return /灯|BVB|ND16|带灯/i.test(m) ? 0.025 : 0;
    case "接触器":
      return /24V|BD\b/i.test(m) ? 0.12 : 0;
    case "仪表":
      return 0.08;
    default:
      return 0;
  }
}

export function analyzePowerBudget(p) {
  const realItems = (p.items || []).filter(real);
  const psus = realItems.filter((o) => o.cat === "电源");
  const capacityA = r1(psus.reduce((s, o) => s + parsePsuRatedAmps(o), 0));
  const loads = [];
  for (const o of realItems) {
    const amps = estimateDcLoadAmps(o);
    if (amps > 0) {
      loads.push({
        key: o.key,
        tag: o.tag,
        cat: o.cat,
        model: o.model || o.name,
        amps: r1(amps),
      });
    }
  }
  const totalA = r1(loads.reduce((s, l) => s + l.amps, 0));
  const designA = r1(totalA * 1.2); // 20% engineering margin
  const hasPsu = psus.length > 0;
  const loadPct = capacityA > 0 ? Math.round((totalA / capacityA) * 1000) / 10 : totalA > 0 ? 999 : 0;
  const overload = totalA > 0 && (!hasPsu || designA > capacityA);

  let recommendation = "当前无 24V 直流负载";
  if (totalA > 0 && !hasPsu) {
    recommendation = `柜内需 DC24V 负载 ${totalA}A（含20%余量需 ${designA}A），但未配置开关电源！`;
  } else if (overload) {
    const recA = designA <= 2.5 ? "2.5A (HDR-60-24)" : designA <= 5 ? "5A (NDR-120-24 / 6EP1333)" : designA <= 10 ? "10A (NDR-240-24 / 6EP1334)" : "20A (NDR-480-24)";
    recommendation = `24V 电源容量告警：实配 ${capacityA}A < 校核需求 ${designA}A（负载率 ${loadPct}%），建议扩容至 ${recA}`;
  } else if (hasPsu) {
    recommendation = `24V 电源容量充足：实配 ${capacityA}A，预计负载 ${totalA}A（含20%余量 ${designA}A，占用 ${loadPct}%）`;
  }

  return {
    psus: psus.map((o) => ({ key: o.key, tag: o.tag, model: o.model, amps: parsePsuRatedAmps(o) })),
    loads,
    hasPsu,
    capacityA,
    totalA,
    designA,
    loadPct,
    overload,
    recommendation,
  };
}

export function analyzeDoorSwingCollision(p) {
  const plateOffX = (p.width - p.w) / 2;
  const plateOffY = (p.height - p.h) / 2;
  const doorItems = (p.items || []).filter(
    (o) => o.face === 1 && real(o) && o.cat !== "铭牌",
  );
  const plateItems = (p.items || []).filter((o) => o.face === 0 && real(o));
  const collisions = [];
  const collisionKeys = new Set();

  if (!doorItems.length || !plateItems.length) {
    return { collisions, collisionKeys };
  }

  for (const dItem of doorItems) {
    const inwardD = Math.max(18, (Number(dItem.d) || 42) - 8);
    const dY0 = dItem.y;
    const dY1 = dY0 + dItem.h;
    const xL = dItem.x;
    const xR = dItem.x + dItem.w;
    // Sample door inner footprint around hinge axis at (x=0, z=p.depth)
    const samplePts = [];
    for (const tx of [0, 0.25, 0.5, 0.75, 1]) {
      for (const tz of [0, 0.5, 1]) {
        samplePts.push([xL + (xR - xL) * tx, -inwardD * tz]);
      }
    }

    for (const pItem of plateItems) {
      const pY0 = plateOffY + pItem.y;
      const pY1 = pY0 + pItem.h;
      if (Math.min(dY1, pY1) - Math.max(dY0, pY0) <= 1) continue;

      const pX0 = plateOffX + pItem.x;
      const pX1 = pX0 + pItem.w;
      const pZ0 = 22;
      const pZ1 = 22 + depth(pItem);
      const plateCorners = [
        [pX0, pZ0],
        [pX1, pZ0],
        [pX0, pZ1],
        [pX1, pZ1],
      ];

      let hitAngle = null;
      for (let deg = 0; deg <= 100; deg += 5) {
        const rad = (-deg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        for (const [lx, lz] of samplePts) {
          const wx = lx * cos + lz * sin;
          const wz = p.depth - lx * sin + lz * cos;
          if (wx >= pX0 + 1 && wx <= pX1 - 1 && wz >= pZ0 && wz <= pZ1 - 1) {
            hitAngle = deg;
            break;
          }
        }
        if (hitAngle === null) {
          // Inverse-transform plate corners into door frame (rotation by -rad)
          for (const [wx, wz] of plateCorners) {
            const dz = wz - p.depth;
            const lx = wx * cos - dz * sin;
            const lz = wx * sin + dz * cos;
            if (lx >= xL + 1 && lx <= xR - 1 && lz >= -inwardD && lz <= 0) {
              hitAngle = deg;
              break;
            }
          }
        }
        if (hitAngle !== null) break;
      }

      if (hitAngle !== null) {
        collisionKeys.add(dItem.key);
        collisionKeys.add(pItem.key);
        collisions.push({
          doorKey: dItem.key,
          doorTag: dItem.tag,
          plateKey: pItem.key,
          plateTag: pItem.tag,
          angleDeg: hitAngle,
          message: `开门 ${hitAngle}° 扫掠干涉：前门 ${dItem.tag} 与安装板 ${pItem.tag} 碰撞`,
        });
      }
    }
  }

  return { collisions, collisionKeys };
}

export function autoWireByPotential(p) {
  const realItems = p.items.filter(real);
  const lines = [...p.lines];
  let addedCount = 0;

  const pinCount = new Map();
  const hasEdge = new Set();
  const edgeKey = (a, b) => {
    const sa = `${a.key}:${a.i}`,
      sb = `${b.key}:${b.i}`;
    return sa < sb ? `${sa}|${sb}` : `${sb}|${sa}`;
  };
  for (const l of lines) {
    hasEdge.add(edgeKey(l.a, l.b));
    pinCount.set(`${l.a.key}:${l.a.i}`, (pinCount.get(`${l.a.key}:${l.a.i}`) || 0) + 1);
    pinCount.set(`${l.b.key}:${l.b.i}`, (pinCount.get(`${l.b.key}:${l.b.i}`) || 0) + 1);
  }

  const connectSafe = (a, ia, b, ib, role, gauge) => {
    if (!a?.pins?.[ia] || !b?.pins?.[ib]) return false;
    if (a.key === b.key && ia === ib) return false;
    const endA = { key: a.key, i: ia },
      endB = { key: b.key, i: ib };
    const ek = edgeKey(endA, endB);
    if (hasEdge.has(ek)) return false;
    const ca = pinCount.get(`${a.key}:${ia}`) || 0;
    const cb = pinCount.get(`${b.key}:${ib}`) || 0;
    if (ca >= 2 || cb >= 2) return false;
    hasEdge.add(ek);
    pinCount.set(`${a.key}:${ia}`, ca + 1);
    pinCount.set(`${b.key}:${ib}`, cb + 1);
    lines.push({
      id: uid(),
      a: endA,
      b: endB,
      role,
      color: wiring[role]?.[2] || wiring.none[2],
      ...(gauge ? { gauge } : {}),
    });
    addedCount++;
    return true;
  };

  // 1. Common DC Buses (+24V, 0V) via daisy-chain from PSU (including PLC CPU & expansion L+/M)
  const nets = [
    { role: "plus", rx: /^(\d*L\+|\+V\d*|24\+|24V\+|V\+|V1\+)$/i, preferCat: "电源" },
    { role: "zero", rx: /^(\d*M|-V\d*|0V|V-|V1-)$/i, preferCat: "电源" },
  ];

  for (const net of nets) {
    const nodes = [];
    for (const o of realItems) {
      if (o.kind === "terminal" || o.cat === "端子") continue;
      (o.pins || []).forEach(([pinName, px, py], idx) => {
        if (net.rx.test(String(pinName).trim())) {
          nodes.push({
            o,
            i: idx,
            wx: o.x + px,
            wy: o.y + o.h - py,
            isSource: o.cat === net.preferCat,
          });
        }
      });
    }
    if (nodes.length < 2) continue;
    // Order: source first, then nearest neighbor spatial sort
    nodes.sort((a, b) => Number(b.isSource) - Number(a.isSource) || a.wy - b.wy || a.wx - b.wx);
    for (let k = 0; k < nodes.length - 1; k++) {
      // Only connect one pin per device per net unless it's a single source jumping out
      if (nodes[k].o.key === nodes[k + 1].o.key) continue;
      connectSafe(nodes[k].o, nodes[k].i, nodes[k + 1].o, nodes[k + 1].i, net.role);
    }
  }

  // 1B. Auto-place & star-wire PE ground busbar (地排) and N neutral busbar (零排)
  const nextItems = [...p.items];
  const findFreeBusSpot = (preferRight) => {
    const ducts0 = nextItems.filter((d) => d.kind === "duct" && d.face === 0 && d.w > d.h);
    const botDuct = ducts0.sort((a, b) => b.y - a.y)[0];
    const bw = 96, bh = 20;
    const minX = botDuct ? Math.max(8, botDuct.x) : 20;
    const maxX = botDuct ? Math.min(p.w - bw - 8, botDuct.x + botDuct.w - bw) : p.w - bw - 20;
    const candXs = preferRight
      ? [Math.max(minX, maxX - 10), Math.max(minX, maxX - 120), minX + 120]
      : [minX + 10, minX + 120, Math.max(minX, maxX - 120)];
    const candYs = botDuct
      ? [botDuct.y + botDuct.h + 8, botDuct.y - bh - 8, p.h - bh - 12]
      : [p.h - bh - 16, p.h - bh - 44];
    for (const cy of candYs) {
      if (cy < 4 || cy + bh > p.h - 4) continue;
      for (const cx of candXs) {
        const rx = r1(Math.max(4, Math.min(p.w - bw - 4, cx)));
        const ry = r1(cy);
        const collides = nextItems.some(
          (o) =>
            o.face === 0 &&
            o.kind !== "rail" &&
            Math.min(rx + bw, o.x + o.w) - Math.max(rx, o.x) > -4 &&
            Math.min(ry + bh, o.y + o.h) - Math.max(ry, o.y) > -4,
        );
        if (!collides) return { x: rx, y: ry };
      }
    }
    return { x: r1(preferRight ? Math.max(4, p.w - bw - 24) : 24), y: r1(Math.max(4, p.h - bh - 10)) };
  };

  const makeBusbar = (isNeutral) => {
    const pre = isNeutral ? "N" : "PE";
    let tag = pre;
    let idx = 1;
    while (nextItems.some((o) => o.tag === tag)) tag = `${pre}${++idx}`;
    const pos = findFreeBusSpot(isNeutral);
    const pins = Array.from({ length: 12 }, (_, i) => [
      `${pre}${i + 1}`,
      r1(8 + (i * 80) / 11),
      10,
      "上",
      16,
    ]);
    return {
      key: uid(),
      id: isNeutral ? "BUSBAR.N-12" : "BUSBAR.PE-12",
      kind: "part",
      cat: "汇流排",
      brand: "通用",
      series: isNeutral ? "N汇流排" : "PE汇流排",
      model: isNeutral ? "N-BAR-12" : "PE-BAR-12",
      name: isNeutral ? "蓝色绝缘 12孔零线铜汇流排 (零排)" : "黄绿绝缘 12孔接地铜汇流排 (地排)",
      tag,
      face: 0,
      x: pos.x,
      y: pos.y,
      w: 96,
      h: 20,
      d: 24,
      pinSource: "标准模板",
      pins,
    };
  };

  const peTargets = [];
  const nTargets = [];
  for (const o of realItems) {
    if (o.cat === "汇流排" || o.kind === "terminal" || o.cat === "端子") continue;
    (o.pins || []).forEach(([pinName], idx) => {
      const pn = String(pinName).trim();
      if (/^(PE\d*'?|FG|GND_PE)$/i.test(pn)) peTargets.push({ o, i: idx });
      else if (/^(N\d*|零)$/i.test(pn)) nTargets.push({ o, i: idx });
    });
  }

  if (peTargets.length) {
    let peBar = nextItems.find(
      (o) =>
        o.face === 0 &&
        o.cat === "汇流排" &&
        (/PE/i.test((o.model || "") + (o.tag || "")) || /^PE/i.test(o.pins?.[0]?.[0] || "")),
    );
    if (!peBar) {
      peBar = makeBusbar(false);
      nextItems.push(peBar);
    }
    let holeIdx = 0;
    for (const t of peTargets) {
      if ((pinCount.get(`${t.o.key}:${t.i}`) || 0) > 0) continue;
      while (holeIdx < peBar.pins.length && (pinCount.get(`${peBar.key}:${holeIdx}`) || 0) > 0) {
        holeIdx++;
      }
      const targetPinIdx = holeIdx < peBar.pins.length ? holeIdx : 0;
      if (connectSafe(t.o, t.i, peBar, targetPinIdx, "earth", "2.5 mm²")) holeIdx++;
    }
  }

  if (nTargets.length) {
    let nBar = nextItems.find(
      (o) =>
        o.face === 0 &&
        o.cat === "汇流排" &&
        (/N-BAR|零/i.test((o.model || "") + (o.name || "")) || /^N\d*$/i.test(o.pins?.[0]?.[0] || "")),
    );
    if (!nBar) {
      nBar = makeBusbar(true);
      nextItems.push(nBar);
    }
    let holeIdx = 0;
    for (const t of nTargets) {
      if ((pinCount.get(`${t.o.key}:${t.i}`) || 0) > 0) continue;
      while (holeIdx < nBar.pins.length && (pinCount.get(`${nBar.key}:${holeIdx}`) || 0) > 0) {
        holeIdx++;
      }
      const targetPinIdx = holeIdx < nBar.pins.length ? holeIdx : 0;
      if (connectSafe(t.o, t.i, nBar, targetPinIdx, "neutral", "1.5 mm²")) holeIdx++;
    }
  }

  // 2. Auto-pair 3P motor main branches (Breaker -> Contactor -> Thermal Relay)
  const breakers3p = realItems.filter((o) => o.cat === "断路器" && o.w >= 50 && o.w <= 62);
  const contactors = realItems.filter((o) => o.cat === "接触器");
  const thermals = realItems.filter((o) => o.cat === "热继电器");

  const findPin = (o, rx, fallback) => {
    const idx = (o.pins || []).findIndex(([n]) => rx.test(n));
    return idx >= 0 ? idx : fallback;
  };

  for (let idx = 0; idx < contactors.length; idx++) {
    const km = contactors[idx];
    const qf = breakers3p[idx];
    const fr = thermals[idx];
    if (qf) {
      connectSafe(qf, findPin(qf, /^2$/, 1), km, findPin(km, /L1/, 0), "l1");
      connectSafe(qf, findPin(qf, /^4$/, 3), km, findPin(km, /L2/, 1), "l2");
      connectSafe(qf, findPin(qf, /^6$/, 5), km, findPin(km, /L3/, 2), "l3");
    }
    if (fr) {
      connectSafe(km, findPin(km, /T1/, 5), fr, findPin(fr, /L1/, 0), "l1");
      connectSafe(km, findPin(km, /T2/, 6), fr, findPin(fr, /L2/, 1), "l2");
      connectSafe(km, findPin(km, /T3/, 7), fr, findPin(fr, /L3/, 2), "l3");
    }
  }

  // 3. Auto-pair door buttons/lamps, relays & contactor coils with PSU (+24V/0V) and ALL PLC CPU + expansion I/O modules
  const psu = realItems.find((o) => o.cat === "电源");
  const plcs = realItems.filter((o) => o.cat === "PLC").sort((a, b) => a.x - b.x);
  const relays = realItems.filter((o) => o.cat === "继电器" || o.cat === "继电器底座");
  const psuPlusIdx = psu ? findPin(psu, /^\+V|24\+|V\+/i, -1) : -1;
  const psuZeroIdx = psu ? findPin(psu, /^-V|0V|V-/i, -1) : -1;

  if (psu && psuZeroIdx >= 0) {
    for (const coilDev of [...contactors, ...relays]) {
      const a2Idx = findPin(coilDev, /^A2$/i, -1);
      if (a2Idx >= 0 && (pinCount.get(`${coilDev.key}:${a2Idx}`) || 0) === 0) {
        connectSafe(psu, psuZeroIdx, coilDev, a2Idx, "zero");
      }
    }
  }

  const diPins = [];
  const doPins = [];
  const aiPins = [];
  for (const plc of plcs) {
    (plc.pins || []).forEach(([pn], idx) => {
      if ((pinCount.get(`${plc.key}:${idx}`) || 0) > 0) return;
      const pStr = String(pn).trim();
      if (/^(I\d|DI\d|X\d|\d*\.?\d*DI)/i.test(pStr)) {
        diPins.push({ o: plc, idx, name: pStr, kind: "di" });
      } else if (/^(Q\d|DO\d|DQ\d|Y\d)/i.test(pStr)) {
        doPins.push({ o: plc, idx, name: pStr, kind: "do" });
      } else if (/^(AI\d|AQ\d|AO\d|IW\d|QW\d)/i.test(pStr)) {
        aiPins.push({ o: plc, idx, name: pStr, kind: "ai" });
      }
    });
  }

  const doorControls = realItems.filter((o) => o.face === 1 && o.cat === "按钮指示");
  for (const dc of doorControls) {
    const isLamp = /灯|BVB|ND16/.test((dc.model || "") + (dc.name || ""));
    if (dc.pins.length < 2) continue;
    const p0Used = pinCount.get(`${dc.key}:0`) || 0;
    const p1Used = pinCount.get(`${dc.key}:1`) || 0;
    if (isLamp) {
      if (p0Used === 0) {
        if (doPins.length) {
          const ch = doPins.shift();
          connectSafe(ch.o, ch.idx, dc, 0, "control");
        } else if (contactors.length) {
          const km = contactors[0];
          const a1Idx = findPin(km, /^A1$/i, -1);
          if (a1Idx >= 0) connectSafe(km, a1Idx, dc, 0, "control");
        }
      }
      if (p1Used === 0 && psu && psuZeroIdx >= 0) {
        connectSafe(psu, psuZeroIdx, dc, 1, "zero");
      }
    } else {
      if (p0Used === 0 && psu && psuPlusIdx >= 0) {
        connectSafe(psu, psuPlusIdx, dc, 0, "plus");
      }
      if (p1Used === 0) {
        if (diPins.length) {
          const ch = diPins.shift();
          connectSafe(dc, 1, ch.o, ch.idx, "plus");
        } else if (contactors.length) {
          const km = contactors.find((c) => {
            const a1 = findPin(c, /^A1$/i, -1);
            return a1 >= 0 && (pinCount.get(`${c.key}:${a1}`) || 0) === 0;
          });
          if (km) connectSafe(dc, 1, km, findPin(km, /^A1$/i, 0), "control");
        }
      }
    }
  }

  // 3B. Wire remaining free PLC DO channels to relays/contactors A1
  for (const coilDev of [...relays, ...contactors]) {
    if (!doPins.length) break;
    const a1Idx = findPin(coilDev, /^A1$/i, -1);
    if (a1Idx >= 0 && (pinCount.get(`${coilDev.key}:${a1Idx}`) || 0) === 0) {
      const ch = doPins.shift();
      connectSafe(ch.o, ch.idx, coilDev, a1Idx, "control", "1.0 mm²");
    }
  }

  // 3C. Auto-wire remaining PLC CPU + expansion I/O channels to field terminal strip (generating one if absent)
  const remainingIO = [...diPins, ...doPins, ...aiPins];
  if (remainingIO.length) {
    let fieldTerms = nextItems.filter(
      (o) =>
        o.face === 0 &&
        (o.kind === "terminal" || o.cat === "端子") &&
        !/PE|USLKG|BU|\(N\)/i.test((o.model || "") + (o.name || "")),
    );
    const collectFreeTermPins = () => {
      const free = [];
      for (const tb of fieldTerms) {
        (tb.pins || []).forEach(([pn], idx) => {
          if (/^下/.test(String(pn))) return;
          if ((pinCount.get(`${tb.key}:${idx}`) || 0) === 0) free.push({ tb, idx });
        });
      }
      return free;
    };
    let freeTermPins = collectFreeTermPins();
    if (!freeTermPins.length) {
      let xIdx = 1;
      while (nextItems.some((o) => o.tag === `X${xIdx}`)) xIdx++;
      const needCount = Math.max(10, Math.min(32, remainingIO.length + 2));
      const probe = buildTerminalStrip({
        tag: `X${xIdx}`,
        seriesId: "uk25",
        count: needCount,
        endClamps: true,
        endCover: true,
        markerHolder: true,
        presetType: "io",
      });
      if (probe.w < p.w - 16) {
        const pos = findTerminalRailSpot({ ...p, items: nextItems }, probe.w, probe.h);
        const strip = { ...probe, x: pos.x, y: pos.y };
        nextItems.push(strip);
        fieldTerms = [strip];
        freeTermPins = collectFreeTermPins();
      }
    }
    for (const ch of remainingIO) {
      if (!freeTermPins.length) break;
      const target = freeTermPins.shift();
      const role = ch.kind === "ai" ? "external" : ch.kind === "do" ? "control" : "plus";
      connectSafe(ch.o, ch.idx, target.tb, target.idx, role, "1.0 mm²");
    }
  }

  return {
    project: assignWireNumbers({ ...p, items: nextItems, lines }),
    addedCount,
  };
}

function makeDefaultBusbar(type, parts, p, tag) {
  const isPe = type === "PE";
  const fromLib = (parts || []).find((o) =>
    o.cat === "汇流排" && (isPe ? /PE-BAR/i.test(o.model || "") : /N-BAR/i.test(o.model || "")),
  );
  const bw = fromLib?.w || 96;
  const bh = fromLib?.h || 20;
  const pins = fromLib?.pins?.length
    ? structuredClone(fromLib.pins)
    : Array.from({ length: 12 }, (_, idx) => [
        `${type}${idx + 1}`,
        r1(8 + (idx * (bw - 16)) / 11),
        r1(bh / 2),
        "上",
        14,
      ]);
  return {
    ...(fromLib || {
      id: `${type}-BAR-12`,
      kind: "part",
      cat: "汇流排",
      brand: "通用辅材",
      model: `${type}-BAR-12`,
      name: isPe ? "黄绿底座 12孔接地铜汇流排 (PE)" : "蓝色绝缘 12孔零线铜汇流排 (N)",
      d: 18,
      healthy3d: true,
    }),
    key: uid(),
    tag,
    face: 0,
    w: bw,
    h: bh,
    pins,
    x: isPe ? 24 : r1(Math.max(130, (p.w || 500) - bw - 24)),
    y: r1(Math.max(12, (p.h || 500) - bh - 12)),
    autoDefault: type,
  };
}

function makeDefaultRelays(parts, existingItems, p, count = 4) {
  const tpl = (parts || []).find(
    (o) => o.cat === "继电器" && /RXM2LB2BD/i.test(o.model || ""),
  ) || (parts || []).find((o) => o.cat === "继电器");
  const rw = tpl?.w || 22;
  const rh = tpl?.h || 72;
  const rd = tpl?.d || 68;
  const pins = tpl?.pins?.length
    ? structuredClone(tpl.pins)
    : [
        ["11", 4, rh - 6, "上", 42],
        ["21", rw - 4, rh - 6, "上", 42],
        ["14", 4, 6, "下", 42],
        ["24", rw - 4, 6, "下", 42],
        ["A1", r1(rw / 2), rh - 6, "上", 42],
        ["A2", r1(rw / 2), 6, "下", 42],
        ["12", 4, r1(rh * 0.65), "上", 42],
        ["22", rw - 4, r1(rh * 0.65), "上", 42],
      ];

  // Find a DIN rail center Y on mounting plate, else lower control row
  const rails0 = existingItems.filter((o) => o.face === 0 && o.kind === "rail").sort((a, b) => a.y - b.y);
  const targetRail = rails0[1] || rails0[0];
  const baseY = targetRail ? r1(targetRail.y + targetRail.h / 2 - rh / 2) : r1(Math.max(40, (p.h || 500) * 0.45));
  const totalW = count * (rw + 4);
  let startX = r1(Math.max(24, (p.w || 500) - totalW - 30));
  const overlapsAny = (rx, ry) =>
    existingItems.some(
      (o) =>
        o.face === 0 &&
        o.kind !== "rail" &&
        Math.min(rx + totalW, o.x + o.w) - Math.max(rx, o.x) > -4 &&
        Math.min(ry + rh, o.y + o.h) - Math.max(ry, o.y) > -4,
    );
  if (overlapsAny(startX, baseY)) {
    for (let cy = 40; cy <= (p.h || 500) - rh - 40; cy += 30) {
      for (let cx = 24; cx <= (p.w || 500) - totalW - 24; cx += 24) {
        if (!overlapsAny(cx, cy)) {
          startX = r1(cx);
          break;
        }
      }
    }
  }

  const out = [];
  let idx = 1;
  for (let k = 0; k < count; k++) {
    while (existingItems.some((o) => o.tag === `KA${idx}`) || out.some((o) => o.tag === `KA${idx}`)) idx++;
    out.push({
      ...(tpl || {
        id: "RXM2LB2BD+RXZE1M2C",
        kind: "part",
        cat: "继电器",
        brand: "施耐德",
        model: "RXM2LB2BD+RXZE1M2C",
        name: "施耐德 DC24V 中间继电器 (2CO)",
        healthy3d: true,
      }),
      key: uid(),
      tag: `KA${idx}`,
      face: 0,
      w: rw,
      h: rh,
      d: rd,
      pins: structuredClone(pins),
      x: r1(Math.min((p.w || 500) - rw - 6, startX + k * (rw + 4))),
      y: baseY,
      autoDefault: "RELAY",
    });
  }
  return out;
}

export function syncCabinetDefaults(p, parts, opts = {}) {
  const prev = p.defaults || { peBar: false, nBar: false, relayBank: false };
  const nextDefaults = { ...prev, ...opts };
  let items = [...(p.items || [])];
  let lines = [...(p.lines || [])];

  if (opts.peBar === true) {
    const hasPe = items.some((o) => o.cat === "汇流排" && /PE/i.test(`${o.tag} ${o.model}`));
    if (!hasPe) items.push(makeDefaultBusbar("PE", parts, p, "PE"));
  } else if (opts.peBar === false) {
    const rmKeys = new Set(items.filter((o) => o.autoDefault === "PE").map((o) => o.key));
    if (rmKeys.size) {
      items = items.filter((o) => !rmKeys.has(o.key));
      lines = lines.filter((l) => !rmKeys.has(l.a?.key) && !rmKeys.has(l.b?.key));
    }
  }

  if (opts.nBar === true) {
    const hasN = items.some((o) => o.cat === "汇流排" && /^N\b|N-BAR/i.test(`${o.tag} ${o.model}`));
    if (!hasN) items.push(makeDefaultBusbar("N", parts, p, "N"));
  } else if (opts.nBar === false) {
    const rmKeys = new Set(items.filter((o) => o.autoDefault === "N").map((o) => o.key));
    if (rmKeys.size) {
      items = items.filter((o) => !rmKeys.has(o.key));
      lines = lines.filter((l) => !rmKeys.has(l.a?.key) && !rmKeys.has(l.b?.key));
    }
  }

  if (opts.relayBank === true) {
    const relays = items.filter((o) => o.cat === "继电器");
    if (relays.length < 2) {
      items.push(...makeDefaultRelays(parts, items, p, 4));
    }
  } else if (opts.relayBank === false) {
    const rmKeys = new Set(items.filter((o) => o.autoDefault === "RELAY").map((o) => o.key));
    if (rmKeys.size) {
      items = items.filter((o) => !rmKeys.has(o.key));
      lines = lines.filter((l) => !rmKeys.has(l.a?.key) && !rmKeys.has(l.b?.key));
    }
  }

  return { ...p, defaults: nextDefaults, items, lines };
}

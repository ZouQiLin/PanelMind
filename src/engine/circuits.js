import { uid, sizes } from "../core/model.js";
import { wiring } from "../core/engineering.js";

const r1 = (n) => Math.round(n * 10) / 10;

export function assignWireNumbers(p) {
  const byKey = new Map(p.items.map((o) => [o.key, o]));
  const counters = { power: 1, l1: 1, l2: 1, l3: 1, ac: 1, redL: 1, external: 1, other: 1 };
  const lines = p.lines.map((l) => {
    const role = l.role || "none";
    let wireNo = l.wireNo;
    if (role === "plus") wireNo = "+24V";
    else if (role === "zero") wireNo = "0V";
    else if (role === "neutral") wireNo = "N";
    else if (role === "earth") wireNo = "PE";
    else if (role === "l1") wireNo = "L1" + counters.l1++;
    else if (role === "l2") wireNo = "L2" + counters.l2++;
    else if (role === "l3") wireNo = "L3" + counters.l3++;
    else if (role === "power") wireNo = "L" + (100 + counters.power++);
    else if (role === "ac" || role === "redL") wireNo = "AC" + (100 + counters.ac++);
    else if (role === "external") wireNo = "EX" + (100 + counters.external++);
    else {
      const a = byKey.get(l.a.key);
      const pinName = a?.pins?.[l.a.i]?.[0] || "";
      if (/^(I|Q)\d/.test(pinName)) wireNo = pinName;
      else wireNo = "W" + (100 + counters.other++);
    }
    return { ...l, wireNo };
  });
  return { ...p, lines };
}

function nextTag(items, prefix) {
  let i = 1;
  while (items.some((o) => o.tag === prefix + i)) i++;
  return prefix + i;
}

function pickPart(parts, pred) {
  return parts.find((o) => o.healthy3d && pred(o)) || parts.find(pred) || null;
}

function findPinIndex(item, matcher) {
  if (!item?.pins?.length) return -1;
  const idx = item.pins.findIndex(([name]) => matcher.test(name));
  return idx >= 0 ? idx : 0;
}

function rectsOverlap(a, b) {
  return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
}

function findFreeSpot(items, face, w, h, W, H, prefX, prefY) {
  const sameFace = items.filter((o) => o.face === face && !["rail", "duct"].includes(o.kind));
  const clamped = (x, y) => ({
    x: r1(Math.max(8, Math.min(W - w - 8, x))),
    y: r1(Math.max(8, Math.min(H - h - 8, y))),
    w,
    h,
  });
  const candidate0 = clamped(prefX, prefY);
  if (!sameFace.some((o) => rectsOverlap(candidate0, o))) {
    return { x: candidate0.x, y: candidate0.y, overlapped: false };
  }
  for (let y = 35; y <= H - h - 10; y += 25) {
    for (let x = 35; x <= W - w - 10; x += 20) {
      const box = { x, y, w, h };
      if (!sameFace.some((o) => rectsOverlap(box, o))) {
        return { x: r1(x), y: r1(y), overlapped: false };
      }
    }
  }
  return { x: candidate0.x, y: candidate0.y, overlapped: true };
}

export const CIRCUIT_PRESETS = [
  {
    id: "power",
    title: "24V 电源分配回路",
    desc: "2P总断路器 + 1P控制断路器 + 24V开关电源 + 端子排",
  },
  {
    id: "plc",
    title: "西门子 PLC 核心单元",
    desc: "S7-200 SMART SR40 + DI16 + DO16 + 10位端子排",
  },
  {
    id: "motor",
    title: "三相电机启保停回路",
    desc: "按电机功率自动配断路器 + 接触器 + 热继 + 端子排（黄绿红三相）",
  },
  {
    id: "motor_rev",
    title: "三相电机正反转互锁回路",
    desc: "3P断路器 + 正转KM1 + 反转KM2（自动换相）+ 热继 + 端子排",
  },
  {
    id: "door",
    title: "前门启停与急停按钮组",
    desc: "绿色启动 + 红色停止 + 急停蘑菇头（置于前柜门）",
  },
];

export function loadCustomCircuits() {
  try {
    return JSON.parse(localStorage.pmCustomCircuits || "[]");
  } catch {
    return [];
  }
}

export function saveCustomCircuit(title, selectedItems, allLines) {
  const keySet = new Set(selectedItems.map((o) => o.key));
  const minX = Math.min(...selectedItems.map((o) => o.x));
  const minY = Math.min(...selectedItems.map((o) => o.y));
  const keyToIdx = new Map(selectedItems.map((o, i) => [o.key, i]));
  const items = selectedItems.map((o) => ({
    id: o.id,
    model: o.model,
    name: o.name,
    brand: o.brand,
    cat: o.cat,
    series: o.series,
    prefix: o.prefix,
    kind: o.kind,
    w: o.w,
    h: o.h,
    d: o.d,
    dx: r1(o.x - minX),
    dy: r1(o.y - minY),
    face: o.face,
    pins: structuredClone(o.pins || []),
    pinSource: o.pinSource,
    mesh: o.mesh,
    axes: o.axes,
    pic: o.pic,
    projection: o.projection,
  }));
  const lines = allLines
    .filter((l) => keySet.has(l.a.key) && keySet.has(l.b.key))
    .map((l) => ({
      ai: keyToIdx.get(l.a.key),
      ap: l.a.i,
      bi: keyToIdx.get(l.b.key),
      bp: l.b.i,
      role: l.role,
      color: l.color,
    }));
  const macro = { id: "custom-" + Date.now().toString(36), title, items, lines };
  const next = [...loadCustomCircuits(), macro];
  localStorage.pmCustomCircuits = JSON.stringify(next);
  return next;
}

export function deleteCustomCircuit(id) {
  const next = loadCustomCircuits().filter((m) => m.id !== id);
  localStorage.pmCustomCircuits = JSON.stringify(next);
  return next;
}

export function insertCustomCircuit(p, macro) {
  const items = [...p.items];
  const lines = [...p.lines];
  let hadOverlap = false;
  const created = macro.items.map((tpl) => {
    const face = tpl.face || 0;
    const [W, H] = sizes(p, face);
    const tag = nextTag(items, tpl.prefix || "K");
    const pos = findFreeSpot(items, face, tpl.w, tpl.h, W, H, 60 + tpl.dx, 60 + tpl.dy);
    if (pos.overlapped) hadOverlap = true;
    const placed = {
      ...tpl,
      pins: structuredClone(tpl.pins || []),
      key: uid(),
      tag,
      x: pos.x,
      y: pos.y,
    };
    delete placed.dx;
    delete placed.dy;
    items.push(placed);
    return placed;
  });
  for (const l of macro.lines || []) {
    const a = created[l.ai],
      b = created[l.bi];
    if (a?.pins?.[l.ap] && b?.pins?.[l.bp]) {
      lines.push({
        id: uid(),
        a: { key: a.key, i: l.ap },
        b: { key: b.key, i: l.bp },
        role: l.role,
        color: l.color,
      });
    }
  }
  const out = assignWireNumbers({ ...p, items, lines });
  if (hadOverlap) out._warning = "安装板空间不足，自定义回路部分器件重叠，请调整或使用一键自动布局";
  return out;
}

export function insertCircuit(p, parts, presetId, opts = {}) {
  const items = [...p.items];
  const lines = [...p.lines];
  let hadOverlap = false;

  const [W, H] = sizes(p, presetId === "door" ? 1 : 0);
  const clampPlace = (proto, face, x, y, prefixOverride) => {
    if (!proto) return null;
    const tag = nextTag(items, prefixOverride || proto.prefix || "K");
    const pos = findFreeSpot(items, face, proto.w, proto.h, W, H, x, y);
    if (pos.overlapped) hadOverlap = true;
    const placed = {
      ...proto,
      pins: structuredClone(proto.pins || []),
      key: uid(),
      face,
      tag,
      x: pos.x,
      y: pos.y,
    };
    items.push(placed);
    return placed;
  };

  const wire = (a, ia, b, ib, role = "none") => {
    if (!a?.pins?.[ia] || !b?.pins?.[ib]) return;
    lines.push({
      id: uid(),
      a: { key: a.key, i: ia },
      b: { key: b.key, i: ib },
      role,
      color: wiring[role]?.[2] || wiring.none[2],
    });
  };

  if (presetId === "power") {
    const qfMain = pickPart(parts, (o) => o.cat === "断路器" && (o.model === "A9F18216" || (o.w >= 34 && o.w <= 40)));
    const qfCtrl = pickPart(parts, (o) => o.cat === "断路器" && (o.model === "A9F18110" || o.w <= 20));
    const psu = pickPart(parts, (o) => o.cat === "电源" && /120|240/.test(o.model));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");

    const yRow = 50;
    const q1 = clampPlace(qfMain, 0, 50, yRow);
    const q2 = clampPlace(qfCtrl, 0, 96, yRow);
    const ps = clampPlace(psu, 0, 134, yRow);
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, 200));

    if (q1 && ps) {
      wire(q1, 1, ps, findPinIndex(ps, /^L$/i), "ac");
      wire(q1, 3, ps, findPinIndex(ps, /^N$/i), "neutral");
    }
    if (q2 && ps) wire(ps, findPinIndex(ps, /^\+V/i), q2, 0, "plus");
    if (ps && x1) wire(ps, findPinIndex(ps, /^-V/i), x1, 0, "zero");
  } else if (presetId === "plc") {
    const cpu = pickPart(parts, (o) => o.model === "6ES7288-1SR40-0AA1" || (o.cat === "PLC" && o.w >= 90));
    const di = pickPart(parts, (o) => o.model === "6ES7288-2DE16-0AA0" || (o.cat === "PLC" && o.w <= 50));
    const dq = pickPart(parts, (o) => o.model === "6ES7288-2DR16-0AA0" || (o.cat === "PLC" && o.w <= 50 && o !== di));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");

    const yRow = Math.min(H - 120, 180);
    let x = 50;
    const a1 = clampPlace(cpu, 0, x, yRow);
    if (a1) x = a1.x + a1.w;
    const a2 = clampPlace(di, 0, x, yRow);
    if (a2) x = a2.x + a2.w;
    const a3 = clampPlace(dq, 0, x, yRow);
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, yRow + 130));

    if (a1 && x1) {
      wire(a1, 0, x1, 0, "ac");
      wire(a1, Math.min(28, a1.pins.length - 1), x1, Math.min(2, x1.pins.length - 1), "plus");
    }
    if (a2 && x1) wire(a2, 0, x1, Math.min(4, x1.pins.length - 1), "plus");
  } else if (presetId === "motor" || presetId === "motor_rev") {
    const kw = Number(opts.kw) || 2.2;
    const qf3 = pickPart(parts, (o) => o.cat === "断路器" && o.w >= 50 && o.w <= 60);
    const kmProto = pickPart(
      parts,
      (o) =>
        o.cat === "接触器" &&
        (kw >= 11 ? /38|50/.test(o.model) : kw >= 5.5 ? /25|18/.test(o.model) : /09|18/.test(o.model)),
    );
    const fr = pickPart(parts, (o) => o.cat === "热继电器" && /LRD|NXR/.test(o.model));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");

    const yRow = Math.min(H - 100, 150);
    const q1 = clampPlace(qf3, 0, 50, yRow);
    const k1 = clampPlace(kmProto, 0, 118, yRow);
    const k2 = presetId === "motor_rev" ? clampPlace(kmProto, 0, 174, yRow) : null;
    const f1 = clampPlace(fr, 0, presetId === "motor_rev" ? 230 : 178, yRow);
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, yRow + 115));

    if (q1 && k1) {
      wire(q1, 1, k1, findPinIndex(k1, /L1/), "l1");
      wire(q1, 3, k1, findPinIndex(k1, /L2/), "l2");
      wire(q1, 5, k1, findPinIndex(k1, /L3/), "l3");
    }
    if (k2 && k1) {
      wire(k1, findPinIndex(k1, /L1/), k2, findPinIndex(k2, /L1/), "l1");
      wire(k1, findPinIndex(k1, /L2/), k2, findPinIndex(k2, /L2/), "l2");
      wire(k1, findPinIndex(k1, /L3/), k2, findPinIndex(k2, /L3/), "l3");
      // Reverse contactor phase swap L1 <-> L3 on bottom
      wire(k2, findPinIndex(k2, /T1/), f1, findPinIndex(f1, /L3/), "l3");
      wire(k2, findPinIndex(k2, /T2/), f1, findPinIndex(f1, /L2/), "l2");
      wire(k2, findPinIndex(k2, /T3/), f1, findPinIndex(f1, /L1/), "l1");
    }
    if (k1 && f1) {
      wire(k1, findPinIndex(k1, /T1/), f1, findPinIndex(f1, /L1/), "l1");
      wire(k1, findPinIndex(k1, /T2/), f1, findPinIndex(f1, /L2/), "l2");
      wire(k1, findPinIndex(k1, /T3/), f1, findPinIndex(f1, /L3/), "l3");
    }
    if (f1 && x1) {
      wire(f1, findPinIndex(f1, /T1/), x1, 0, "l1");
      wire(f1, findPinIndex(f1, /T2/), x1, Math.min(1, x1.pins.length - 1), "l2");
      wire(f1, findPinIndex(f1, /T3/), x1, Math.min(2, x1.pins.length - 1), "l3");
    }
  } else if (presetId === "door") {
    const startBtn = pickPart(parts, (o) => /XB2BA31C/.test(o.model));
    const stopBtn = pickPart(parts, (o) => /XB2BA42C/.test(o.model));
    const estop = pickPart(parts, (o) => /XB2BS542C/.test(o.model));
    const cy = Math.round(H * 0.42);
    clampPlace(startBtn, 1, W * 0.25 - 15, cy);
    clampPlace(stopBtn, 1, W * 0.45 - 15, cy);
    clampPlace(estop, 1, W * 0.68 - 30, cy - 15);
  }

  const out = assignWireNumbers({ ...p, items, lines });
  if (hadOverlap) out._warning = "安装板空间不足，部分新插入器件存在重叠，请使用「智能优化」自动排版";
  return out;
}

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
    group: "电源配电",
    title: "24V 电源分配回路",
    desc: "2P总断路器 + 1P控制断路器 + 24V开关电源 + 端子排",
  },
  {
    id: "power_3p_spd",
    group: "电源配电",
    title: "三相进线 + 4P防雷与零地排",
    desc: "3P主断路器 + 4P浪涌保护器 + PE接地排 + N零线排（黄绿红三相进线）",
  },
  {
    id: "motor",
    group: "电机驱动",
    kwAware: true,
    title: "三相电机启保停回路 (DOL)",
    desc: "按电机功率自动配断路器 + 接触器 + 热继 + 端子排（黄绿红三相）",
  },
  {
    id: "motor_rev",
    group: "电机驱动",
    kwAware: true,
    title: "三相电机正反转互锁回路",
    desc: "3P断路器 + 正转KM1 + 反转KM2（自动换相）+ 热继 + 端子排",
  },
  {
    id: "motor_yd",
    group: "电机驱动",
    kwAware: true,
    title: "三相电机星三角降压启动 (Y-Δ)",
    desc: "3P断路器 + 主接触器KM1 + 角接触器KM2 + 星接触器KM3 + 热继 + 端子排",
  },
  {
    id: "vfd",
    group: "电机驱动",
    kwAware: true,
    title: "变频器调速控制回路 (VFD)",
    desc: "3P进线断路器 + 工业变频器（按功率选型）+ 电机出线端子排",
  },
  {
    id: "dual_pump",
    group: "电机驱动",
    kwAware: true,
    title: "双水泵一用一备轮换回路",
    desc: "双路3P断路器 + 1#/2#接触器 + 双热继 + 轮换控制继电器 + 端子排",
  },
  {
    id: "plc",
    group: "PLC与控制",
    title: "西门子 S7-200 SMART 核心单元",
    desc: "S7-200 SMART SR40 + DI16 + DO16 + 10位端子排",
  },
  {
    id: "plc_1500",
    group: "PLC与控制",
    title: "西门子 S7-1500 + 交换机单元",
    desc: "CPU 1511-1 PN + 工业以太网交换机 + DC24V电源（PROFINET直连）",
  },
  {
    id: "relay_4ch",
    group: "PLC与控制",
    title: "4路 DC24V 中间继电器输出组",
    desc: "4只施耐德 RXM2LB2BD 继电器（公共0V总线汇总 + 常开干接点引至端子排）",
  },
  {
    id: "safety_estop",
    group: "安全与辅电",
    title: "急停安全继电器双接触器回路",
    desc: "皮尔兹 PNOZ s4 安全继电器 + 双冗余安全接触器 + 控制端子排",
  },
  {
    id: "aux_cab",
    group: "安全与辅电",
    title: "柜内照明、温控与检修插座回路",
    desc: "1P辅助断路器 + 导轨检修插座 + STEGO温控器 + 威图柜内照明灯",
  },
  {
    id: "door",
    group: "柜门操作",
    title: "前门启停与急停按钮组",
    desc: "绿色启动 + 红色停止 + 急停蘑菇头（置于前柜门）",
  },
  {
    id: "door_full",
    group: "柜门操作",
    title: "前门启停/急停与双色指示灯组",
    desc: "启动/停止/急停按钮 + 运行(绿)/故障(红)指示灯（置于前柜门）",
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

  const [W, H] = sizes(p, presetId === "door" || presetId === "door_full" ? 1 : 0);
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
  } else if (presetId === "power_3p_spd") {
    const qf3 = pickPart(parts, (o) => o.cat === "断路器" && o.pins?.length >= 6 && o.w >= 50 && o.w <= 95);
    const spd = pickPart(parts, (o) => o.cat === "浪涌保护" && o.pins?.some(([pn]) => /L1/i.test(pn)));
    const peBar = pickPart(parts, (o) => o.cat === "汇流排" && /PE/i.test(o.model));
    const nBar = pickPart(parts, (o) => o.cat === "汇流排" && /N-BAR/i.test(o.model));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = 50;
    const q1 = clampPlace(qf3, 0, 50, yRow, "QF");
    const f1 = clampPlace(spd, 0, (q1 ? q1.x + q1.w + 14 : 130), yRow, "F");
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, yRow + 125), "XT");
    const pe = clampPlace(peBar, 0, Math.min(W - 110, 50), Math.min(H - 45, yRow + 200), "PE");
    const nb = clampPlace(nBar, 0, Math.min(W - 110, 165), Math.min(H - 45, yRow + 200), "N");
    if (q1 && f1) {
      wire(q1, 1, f1, findPinIndex(f1, /^L1$/i), "l1");
      wire(q1, 3, f1, findPinIndex(f1, /^L2$/i), "l2");
      wire(q1, 5, f1, findPinIndex(f1, /^L3$/i), "l3");
    }
    if (f1 && pe) wire(f1, findPinIndex(f1, /^PE$/i), pe, 0, "earth");
    if (f1 && nb) wire(f1, findPinIndex(f1, /^N$/i), nb, 0, "neutral");
    if (q1 && x1) {
      wire(q1, 1, x1, 0, "l1");
      wire(q1, 3, x1, Math.min(1, x1.pins.length - 1), "l2");
      wire(q1, 5, x1, Math.min(2, x1.pins.length - 1), "l3");
    }
  } else if (presetId === "motor_yd") {
    const kw = Number(opts.kw) || 11;
    const qf3 = pickPart(parts, (o) => o.cat === "断路器" && o.pins?.length >= 6 && o.w >= 50 && o.w <= 95);
    const kmProto = pickPart(
      parts,
      (o) => o.cat === "接触器" && (kw >= 11 ? /25|38|50/.test(o.model) : /12|18|25/.test(o.model)),
    );
    const fr = pickPart(parts, (o) => o.cat === "热继电器" && /LRD|NXR/.test(o.model));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = Math.min(H - 120, 140);
    const q1 = clampPlace(qf3, 0, 50, yRow);
    const k1 = clampPlace(kmProto, 0, 118, yRow);
    const k2 = clampPlace(kmProto, 0, 174, yRow);
    const k3 = clampPlace(kmProto, 0, 230, yRow);
    const f1 = clampPlace(fr, 0, 118, Math.min(H - 95, yRow + 95));
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, yRow + 175));
    if (q1 && k1) {
      wire(q1, 1, k1, findPinIndex(k1, /L1/), "l1");
      wire(q1, 3, k1, findPinIndex(k1, /L2/), "l2");
      wire(q1, 5, k1, findPinIndex(k1, /L3/), "l3");
    }
    if (k1 && k2) {
      wire(k1, findPinIndex(k1, /L1/), k2, findPinIndex(k2, /L1/), "l1");
      wire(k1, findPinIndex(k1, /L2/), k2, findPinIndex(k2, /L2/), "l2");
      wire(k1, findPinIndex(k1, /L3/), k2, findPinIndex(k2, /L3/), "l3");
    }
    if (k2 && k3) {
      // Star contactor shorts U2-V2-W2 on top and parallels bottom from Delta output
      wire(k3, findPinIndex(k3, /L1/), k3, findPinIndex(k3, /L2/), "power");
      wire(k3, findPinIndex(k3, /L2/), k3, findPinIndex(k3, /L3/), "power");
      wire(k2, findPinIndex(k2, /T1/), k3, findPinIndex(k3, /T1/), "l1");
      wire(k2, findPinIndex(k2, /T2/), k3, findPinIndex(k3, /T2/), "l2");
      wire(k2, findPinIndex(k2, /T3/), k3, findPinIndex(k3, /T3/), "l3");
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
    if (k2 && x1 && x1.pins.length >= 6) {
      wire(k2, findPinIndex(k2, /T1/), x1, 3, "l1");
      wire(k2, findPinIndex(k2, /T2/), x1, 4, "l2");
      wire(k2, findPinIndex(k2, /T3/), x1, 5, "l3");
    }
  } else if (presetId === "vfd") {
    const kw = Number(opts.kw) || 2.2;
    const qf3 = pickPart(parts, (o) => o.cat === "断路器" && o.pins?.length >= 6 && o.w >= 50 && o.w <= 95);
    const vfd = pickPart(
      parts,
      (o) =>
        o.cat === "变频器" &&
        o.pins?.some(([pn]) => /L1|R/i.test(pn)) &&
        o.pins?.some(([pn]) => /\bU\b/i.test(pn)) &&
        (kw >= 11 ? o.w <= 220 : o.w <= 180),
    ) || pickPart(parts, (o) => o.cat === "变频器" && o.pins?.length >= 6);
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = 50;
    const q1 = clampPlace(qf3, 0, 50, yRow);
    const u1 = clampPlace(vfd, 0, 130, yRow, "U");
    const x1 = clampPlace(xt, 0, 50, Math.min(H - 60, yRow + (u1 ? u1.h + 40 : 220)));
    if (q1 && u1) {
      wire(q1, 1, u1, findPinIndex(u1, /R\/L1|^L1$/i), "l1");
      wire(q1, 3, u1, findPinIndex(u1, /S\/L2|^L2$/i), "l2");
      wire(q1, 5, u1, findPinIndex(u1, /T\/L3|^L3$/i), "l3");
    }
    if (u1 && x1) {
      wire(u1, findPinIndex(u1, /^U(\/T1)?$/i), x1, 0, "l1");
      wire(u1, findPinIndex(u1, /^V(\/T2)?$/i), x1, Math.min(1, x1.pins.length - 1), "l2");
      wire(u1, findPinIndex(u1, /^W(\/T3)?$/i), x1, Math.min(2, x1.pins.length - 1), "l3");
      if (x1.pins.length >= 6) {
        const di1 = findPinIndex(u1, /^DI1$/i);
        const com = findPinIndex(u1, /^COM$/i);
        if (di1 >= 0) wire(u1, di1, x1, 4, "control");
        if (com >= 0) wire(u1, com, x1, 5, "zero");
      }
    }
  } else if (presetId === "dual_pump") {
    const kw = Number(opts.kw) || 2.2;
    const qf3 = pickPart(parts, (o) => o.cat === "断路器" && o.pins?.length >= 6 && o.w >= 50 && o.w <= 95);
    const kmProto = pickPart(
      parts,
      (o) => o.cat === "接触器" && (kw >= 11 ? /38|50/.test(o.model) : /09|12|18/.test(o.model)),
    );
    const fr = pickPart(parts, (o) => o.cat === "热继电器" && /LRD|NXR/.test(o.model));
    const ka = pickPart(parts, (o) => o.cat === "继电器" && /RXM2LB2BD/.test(o.model)) || pickPart(parts, (o) => o.cat === "继电器");
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = Math.min(H - 120, 110);
    const q1 = clampPlace(qf3, 0, 45, yRow);
    const k1 = clampPlace(kmProto, 0, 110, yRow);
    const f1 = clampPlace(fr, 0, 165, yRow);
    const q2 = clampPlace(qf3, 0, 225, yRow);
    const k2 = clampPlace(kmProto, 0, 290, yRow);
    const f2 = clampPlace(fr, 0, 345, yRow);
    const r1 = clampPlace(ka, 0, 405, yRow, "KA");
    const x1 = clampPlace(xt, 0, 45, Math.min(H - 60, yRow + 125));
    for (const [q, k, f, off] of [[q1, k1, f1, 0], [q2, k2, f2, 3]]) {
      if (q && k) {
        wire(q, 1, k, findPinIndex(k, /L1/), "l1");
        wire(q, 3, k, findPinIndex(k, /L2/), "l2");
        wire(q, 5, k, findPinIndex(k, /L3/), "l3");
      }
      if (k && f) {
        wire(k, findPinIndex(k, /T1/), f, findPinIndex(f, /L1/), "l1");
        wire(k, findPinIndex(k, /T2/), f, findPinIndex(f, /L2/), "l2");
        wire(k, findPinIndex(k, /T3/), f, findPinIndex(f, /L3/), "l3");
      }
      if (f && x1 && x1.pins.length > off + 2) {
        wire(f, findPinIndex(f, /T1/), x1, off, "l1");
        wire(f, findPinIndex(f, /T2/), x1, off + 1, "l2");
        wire(f, findPinIndex(f, /T3/), x1, off + 2, "l3");
      }
    }
    if (r1 && k1 && k2) {
      wire(r1, findPinIndex(r1, /^14$/), k1, findPinIndex(k1, /^A1$/), "control");
      wire(r1, findPinIndex(r1, /^24$/), k2, findPinIndex(k2, /^A1$/), "control");
    }
  } else if (presetId === "plc_1500") {
    const cpu =
      pickPart(parts, (o) => /6ES7511-1AK02/.test(o.model)) ||
      pickPart(parts, (o) => o.cat === "PLC" && /1511|1513|1515/.test(o.model)) ||
      pickPart(parts, (o) => o.cat === "PLC" && o.w >= 90);
    const sw = pickPart(parts, (o) => /6GK5005/.test(o.model)) || pickPart(parts, (o) => o.cat === "通信网络");
    const psu = pickPart(parts, (o) => /6EP1334|DR-120/.test(o.model)) || pickPart(parts, (o) => o.cat === "电源");
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = Math.min(H - 130, 80);
    const ps = clampPlace(psu, 0, 50, yRow, "PS");
    const a1 = clampPlace(cpu, 0, (ps ? ps.x + ps.w + 16 : 130), yRow, "A");
    const s1 = clampPlace(sw || xt, 0, (a1 ? a1.x + a1.w + 14 : 230), yRow, sw ? "SW" : "XT");
    if (ps && a1) {
      wire(ps, findPinIndex(ps, /^\+V/i), a1, findPinIndex(a1, /X80:1|L\+/i), "plus");
      wire(ps, findPinIndex(ps, /^-V/i), a1, findPinIndex(a1, /X80:2|^M$/i), "zero");
    }
    if (ps && s1 && sw) {
      wire(ps, findPinIndex(ps, /^\+V/i), s1, findPinIndex(s1, /^L\+$/i), "plus");
      wire(ps, findPinIndex(ps, /^-V/i), s1, findPinIndex(s1, /^M$/i), "zero");
    }
    if (a1 && s1 && sw) {
      wire(a1, findPinIndex(a1, /P1/i), s1, findPinIndex(s1, /^P1$/i), "eth");
    }
  } else if (presetId === "relay_4ch") {
    const ka = pickPart(parts, (o) => o.cat === "继电器" && /RXM2LB2BD/.test(o.model)) || pickPart(parts, (o) => o.cat === "继电器");
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = 70;
    const relays = [];
    for (let k = 0; k < 4; k++) {
      const r = clampPlace(ka, 0, 55 + k * ((ka?.w || 22) + 8), yRow, "KA");
      if (r) relays.push(r);
    }
    const x1 = clampPlace(xt, 0, 55, Math.min(H - 60, yRow + 120), "XT");
    relays.forEach((r, idx) => {
      if (idx > 0) {
        wire(relays[idx - 1], findPinIndex(relays[idx - 1], /^A2$/), r, findPinIndex(r, /^A2$/), "zero");
      }
      if (x1 && x1.pins.length > idx * 2 + 1) {
        wire(r, findPinIndex(r, /^A1$/), x1, idx, "control");
        wire(r, findPinIndex(r, /^14$/), x1, Math.min(x1.pins.length - 1, idx + 4), "power");
      }
    });
  } else if (presetId === "safety_estop") {
    const sr = pickPart(parts, (o) => o.cat === "安全隔离" && /PNOZ|XPSAF/.test(o.model));
    const kmProto = pickPart(parts, (o) => o.cat === "接触器" && /09|12|18/.test(o.model));
    const xt = pickPart(parts, (o) => o.cat === "端子" || o.kind === "terminal");
    const yRow = 70;
    const ks = clampPlace(sr, 0, 55, yRow, "KS");
    const k1 = clampPlace(kmProto, 0, 100, yRow, "KM");
    const k2 = clampPlace(kmProto, 0, 155, yRow, "KM");
    const x1 = clampPlace(xt, 0, 55, Math.min(H - 60, yRow + 130), "XT");
    if (ks && x1) {
      wire(ks, findPinIndex(ks, /^S11$/), x1, 0, "control");
      wire(ks, findPinIndex(ks, /^S12$/), x1, Math.min(1, x1.pins.length - 1), "control");
      wire(ks, findPinIndex(ks, /^S21$/), x1, Math.min(2, x1.pins.length - 1), "control");
      wire(ks, findPinIndex(ks, /^S22$/), x1, Math.min(3, x1.pins.length - 1), "control");
    }
    if (ks && k1 && k2) {
      wire(ks, findPinIndex(ks, /^14$/), k1, findPinIndex(k1, /^A1$/), "control");
      wire(ks, findPinIndex(ks, /^24$/), k2, findPinIndex(k2, /^A1$/), "control");
      wire(k1, findPinIndex(k1, /^A2$/), k2, findPinIndex(k2, /^A2$/), "zero");
    }
  } else if (presetId === "aux_cab") {
    const qf1 = pickPart(parts, (o) => o.cat === "断路器" && (o.model === "A9F18110" || o.w <= 20));
    const sock = pickPart(parts, (o) => o.cat === "插座" && o.pins?.some(([pn]) => /^L$/i.test(pn))) || pickPart(parts, (o) => o.cat === "插座");
    const th = pickPart(parts, (o) => o.cat === "散热温控" && /KTS/i.test(o.model));
    const lamp = pickPart(parts, (o) => o.cat === "辅材" && /2500\.100/.test(o.model));
    const yRow = 60;
    const q1 = clampPlace(qf1, 0, 50, yRow, "QF");
    const xs = clampPlace(sock, 0, 82, yRow, "XS");
    const kt = clampPlace(th, 0, 140, yRow, "BT");
    const el = clampPlace(lamp, 0, 50, Math.min(H - 60, yRow + 115), "EL");
    if (q1 && xs) wire(q1, 1, xs, findPinIndex(xs, /^L$/i), "ac");
    if (q1 && el) wire(q1, 1, el, 0, "ac");
    if (q1 && kt) wire(q1, 1, kt, 0, "ac");
  } else if (presetId === "door" || presetId === "door_full") {
    const startBtn = pickPart(parts, (o) => /XB2BA31C/.test(o.model));
    const stopBtn = pickPart(parts, (o) => /XB2BA42C/.test(o.model));
    const estop = pickPart(parts, (o) => /XB2BS542C/.test(o.model));
    const cy = Math.round(H * 0.42);
    clampPlace(startBtn, 1, W * 0.25 - 15, cy);
    clampPlace(stopBtn, 1, W * 0.45 - 15, cy);
    clampPlace(estop, 1, W * 0.68 - 30, cy - 15);
    if (presetId === "door_full") {
      const runLamp = pickPart(parts, (o) => /XB2BVB3LC/.test(o.model));
      const errLamp = pickPart(parts, (o) => /XB2BVB4LC/.test(o.model));
      clampPlace(runLamp, 1, W * 0.28 - 15, Math.max(40, cy - 60), "HL");
      clampPlace(errLamp, 1, W * 0.48 - 15, Math.max(40, cy - 60), "HL");
    }
  }

  const out = assignWireNumbers({ ...p, items, lines });
  if (hadOverlap) out._warning = "安装板空间不足，部分新插入器件存在重叠，请使用「智能优化」自动排版";
  return out;
}

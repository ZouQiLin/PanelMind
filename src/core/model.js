import { gridSteps, classify } from "./engineering.js";
export const uid = () => crypto.randomUUID();
export const faces = ["安装板", "前柜门", "左侧板", "右侧板"];
export const sizes = (p, f) =>
  f === 0 ? [p.w, p.h] : [f === 1 ? p.width : p.depth, p.height];
export const blank = (name) => ({
  version: 1,
  name,
  width: 500,
  height: 550,
  depth: 250,
  w: 450,
  h: 500,
  items: [],
  lines: [],
});
export const special = [
  "6ES7288-1SR40-0AA1",
  "6ES7288-2DE16-0AA0",
  "6ES7288-2DR16-0AA0",
  "A9F18216",
  "A9F18110",
  "A9F18106",
  "NDR-240-24",
  "NXB-63 2P C10",
];
export function prep(rows) {
  const parts = rows.map(classify);
  parts.push({
    id: "sample-terminal",
    kind: "terminal",
    model: "示例 · 10 位",
    name: "端子排（示意）",
    w: 80,
    h: 48,
    d: 47,
    healthy3d: true,
    cat: "端子",
    brand: "示意件",
    series: "示例",
    prefix: "X",
    pinSource: "示意件",
    pins: Array.from({ length: 20 }, (_, i) => [
      (i < 10 ? "上" : "下") + ((i % 10) + 1),
      4 + (i % 10) * 8,
      i < 10 ? 43 : 5,
    ]),
  });
  const rank = (x) => {
    if (x.kind === "terminal") return 8;
    if (special.includes(x.model)) return special.indexOf(x.model);
    if (x.healthy3d && ["西门子", "施耐德"].includes(x.brand)) return 9;
    if (x.healthy3d && x.libPath) return 10;
    if (x.healthy3d) return 11;
    return 20;
  };
  parts.sort((a, b) => rank(a) - rank(b));
  // Deduplicate identical (brand + model) entries, keeping highest-quality record (3D mesh / curated / factory pins)
  const score = (x) =>
    (x.mesh ? 100 : 0) +
    (x.curated ? 40 : 0) +
    (x.pinSource === "厂家宏" || x.pinSource === "人工核定" ? 20 : 0) +
    (x.pins?.length ? 5 : 0);
  const bestByKey = new Map();
  const deduped = [];
  for (const p of parts) {
    if (p.kind === "terminal" || !p.model) {
      deduped.push(p);
      continue;
    }
    const dk = `${p.brand}|${String(p.model).trim().toUpperCase()}|${Math.round(Number(p.w) || 0)}`;
    const prevIdx = bestByKey.get(dk);
    if (prevIdx === undefined) {
      bestByKey.set(dk, deduped.length);
      deduped.push(p);
    } else if (score(p) > score(deduped[prevIdx])) {
      deduped[prevIdx] = p;
    }
  }
  return deduped;
}
export function demo(parts) {
  const p = blank("示例控制柜");
  function add(obj, tag, x, y) {
    if (obj)
      p.items.push({
        ...obj,
        pins: structuredClone(obj.pins),
        tag,
        x,
        y,
        face: 0,
        key: uid(),
      });
  }
  [110, 270, 410].forEach((y, i) =>
    add(
      { kind: "rail", name: "导轨", w: 364, h: 35, pins: [] },
      "R" + (i + 1),
      43,
      y - 17.5,
    ),
  );
  [25, 180, 340, 455].forEach((y, i) =>
    add(
      { kind: "duct", name: "线槽", w: 366, h: 20, pins: [] },
      "D" + (i + 1),
      42,
      y,
    ),
  );
  [22, 408].forEach((x, i) =>
    add(
      { kind: "duct", name: "线槽", w: 20, h: 430, pins: [] },
      "DV" + (i + 1),
      x,
      35,
    ),
  );
  [
    [3, "QF1", 67, 110],
    [4, "QF2", 118, 110],
    [5, "QF3", 152, 110],
    [4, "QF4", 186, 110],
    [6, "PS1", 290, 110],
    [0, "A1", 80, 270],
    [1, "A2", 209, 270],
    [2, "A3", 258, 270],
    [8, "X1", 68, 410],
    [8, "X2", 182, 410],
    [8, "X3", 296, 410],
  ].forEach(([i, t, x, y]) => {
    const o = parts.find((b) =>
      i === 8 ? b.kind === "terminal" : b.model === special[i],
    );
    if (o) add(o, t, x, y - o.h / 2);
  });
  return p;
}
export function valid(p) {
  const finite = (n) => Number.isFinite(n) && Math.abs(n) < 100000;
  const str = (s) => typeof s === "string";
  return (
    p?.version === 1 &&
    (p.grid == null || gridSteps.includes(p.grid)) &&
    str(p.name) &&
    [p.w, p.h, p.depth, p.width, p.height].every((n) => finite(n) && n > 0) &&
    Array.isArray(p.items) &&
    Array.isArray(p.lines) &&
    p.items.every(
      (o) =>
        str(o.tag) &&
        str(o.name) &&
        str(o.key) &&
        (!o.model || str(o.model)) &&
        (!o.d || finite(o.d)) &&
        ["part", "terminal", "duct", "rail"].includes(o.kind) &&
        faces[o.face] &&
        [o.x, o.y, o.w, o.h].every(finite) &&
        o.w > 0 &&
        o.h > 0 &&
        (!o.projection ||
          /^\/library\/[a-f0-9]{64}\.png$/.test(o.projection)) &&
        (!o.axes || /^(012|021|102|120|201|210)R?$/.test(o.axes)) &&
        (!o.pic || /^\/library\/[a-f0-9]{64}\.(png|jpe?g)$/.test(o.pic)) &&
        Array.isArray(o.pins) &&
        o.pins.every(
          (a) =>
            Array.isArray(a) &&
            str(a[0]) &&
            finite(a[1]) &&
            finite(a[2]) &&
            (!a[3] || ["上", "下", "左", "右"].includes(a[3])) &&
            (a[4] == null || finite(a[4])),
        ),
    ) &&
    p.lines.every((l) =>
      [l.a, l.b].every((a) => p.items.find((o) => o.key === a.key)?.pins[a.i]),
    )
  );
}
export function wiredDemo(parts) {
  const p = demo(parts);
  p.name = "沿槽走线演示（非施工图）";
  const item = (t) => p.items.find((o) => o.tag === t);
  function connect(tag, index, to, j) {
    const a = item(tag),
      b = item(to);
    if (a?.pins[index] && b?.pins[j])
      p.lines.push({
        id: uid(),
        a: { key: a.key, i: index },
        b: { key: b.key, i: j },
      });
  }
  for (const [model, tag, x] of [
    ["XB2BA31C", "SB1", 125],
    ["XB2BA42C", "SB2", 200],
    ["XB2BS542C", "SB3", 290],
  ]) {
    const o = parts.find((t) => t.model === model);
    if (o)
      p.items.push({ ...o, face: 1, key: uid(), tag, x, y: 275 - o.h / 2 });
  }
  connect("A1", 28, "X1", 0);
  connect("A1", 32, "X1", 3);
  connect("A1", 39, "X2", 4);
  connect("A2", 0, "X2", 7);
  connect("A3", 0, "X3", 9);
  connect("A1", 0, "X1", 10);
  return p;
}

import { uid } from "./model.js";

const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export const TERMINAL_SERIES = {
  uk25: {
    id: "uk25",
    brand: "菲尼克斯",
    model: "UK 2.5 B",
    name: "菲尼克斯 UK2.5B 通用螺钉端子排",
    pitch: 5.2,
    h: 46,
    d: 48,
    styleType: "screw",
    colorMode: "gray",
  },
  pt25: {
    id: "pt25",
    brand: "菲尼克斯",
    model: "PT 2.5",
    name: "菲尼克斯 PT2.5 直插式端子排",
    pitch: 5.2,
    h: 48.5,
    d: 48,
    styleType: "pushin",
    colorMode: "gray",
  },
  wdu25: {
    id: "wdu25",
    brand: "魏德米勒",
    model: "WDU 2.5",
    name: "魏德米勒 WDU2.5 螺钉端子排",
    pitch: 5.1,
    h: 46,
    d: 47,
    styleType: "screw",
    colorMode: "gray",
  },
  uk4: {
    id: "uk4",
    brand: "菲尼克斯",
    model: "UK 4",
    name: "菲尼克斯 UK4 大电流端子排",
    pitch: 6.2,
    h: 48,
    d: 50,
    styleType: "screw",
    colorMode: "gray",
  },
  uk25_bu: {
    id: "uk25_bu",
    brand: "菲尼克斯",
    model: "UK 2.5 B BU",
    name: "蓝色中性线(N)端子排",
    pitch: 5.2,
    h: 46,
    d: 48,
    styleType: "screw",
    colorMode: "blue",
  },
  uslkg: {
    id: "uslkg",
    brand: "菲尼克斯",
    model: "USLKG 2.5",
    name: "黄绿接地(PE)保护端子排",
    pitch: 5.2,
    h: 46,
    d: 48,
    styleType: "screw",
    colorMode: "pe",
  },
};

function makeTerminalLabels(count, startNo, presetType) {
  if (presetType === "power") {
    const pwr = ["L1", "L2", "L3", "N", "PE"];
    return Array.from({ length: count }, (_, i) =>
      i < pwr.length ? pwr[i] : String(startNo + i - pwr.length),
    );
  }
  if (presetType === "dc24") {
    const dc = ["24V", "24V", "24V", "24V", "0V", "0V", "0V", "0V"];
    return Array.from({ length: count }, (_, i) =>
      i < dc.length ? dc[i] : String(startNo + i - dc.length),
    );
  }
  if (presetType === "pe") {
    return Array.from({ length: count }, (_, i) => `PE${startNo + i}`);
  }
  if (presetType === "io") {
    const io = ["24V", "0V"];
    return Array.from({ length: count }, (_, i) =>
      i < io.length ? io[i] : String(startNo + i - io.length),
    );
  }
  return Array.from({ length: count }, (_, i) => String(startNo + i));
}

export function buildTerminalStrip(cfg = {}) {
  const series = TERMINAL_SERIES[cfg.seriesId] || TERMINAL_SERIES.uk25;
  const count = Math.max(1, Math.min(64, Math.round(Number(cfg.count) || 10)));
  const startNo = Math.max(1, Math.round(Number(cfg.startNo) || 1));
  const pitch = Number(cfg.pitch) || series.pitch || 5.2;
  const endClamps = cfg.endClamps !== false;
  const endCover = cfg.endCover !== false;
  const markerHolder = cfg.markerHolder !== false;
  const stripTag = String(cfg.tag || "X1").trim() || "X1";
  const presetType = cfg.presetType || "generic";
  const styleType = cfg.styleType || series.styleType || "screw";
  const colorMode = cfg.colorMode || series.colorMode || "gray";

  const leftClampW = endClamps ? 9.5 : 0;
  const coverW = endCover ? 2.2 : 0;
  const rightClampW = endClamps ? 9.5 : 0;
  const w = r1(leftClampW + count * pitch + coverW + rightClampW);
  const h = Number(cfg.h) || series.h || 46;
  const d = Number(cfg.d) || series.d || 48;

  const labels = makeTerminalLabels(count, startNo, presetType);
  const rawBridges = Array.isArray(cfg.bridges)
    ? cfg.bridges
    : presetType === "dc24"
      ? [0, 1, 2, 4, 5, 6]
      : [];
  const bridges = [...new Set(rawBridges.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n < count - 1))].sort((a, b) => a - b);
  const pins = [];
  for (let i = 0; i < count; i++) {
    const cx = r1(leftClampW + (i + 0.5) * pitch);
    pins.push([`上${labels[i]}`, cx, r1(h - 6), "上", 30]);
    pins.push([`下${labels[i]}`, cx, 6, "下", 30]);
  }

  const accParts = [];
  if (endClamps) accParts.push("EW35端挡");
  if (endCover) accParts.push("D-UK端板");
  if (markerHolder) accParts.push("KLM标记座");

  return {
    key: cfg.key || uid(),
    id: `TERM.${series.id.toUpperCase()}.${count}P`,
    kind: "terminal",
    cat: "端子",
    brand: series.brand,
    series: series.model,
    model: `${series.model} ×${count}位`,
    name: `${series.name} (${count}位${accParts.length ? "+" + accParts.join("+") : ""})`,
    tag: stripTag,
    face: cfg.face ?? 0,
    x: cfg.x ?? 40,
    y: cfg.y ?? 40,
    w,
    h,
    d,
    mount: "rail",
    healthy3d: true,
    pinSource: "端子排生成器",
    pins,
    terminalMeta: {
      seriesId: series.id,
      count,
      startNo,
      pitch,
      leftClampW,
      coverW,
      rightClampW,
      endClamps,
      endCover,
      markerHolder,
      stripTag,
      styleType,
      colorMode,
      presetType,
      labels,
      bridges,
    },
  };
}

export function toggleTerminalBridge(existingItem, bridgeIdx) {
  if (!existingItem) return existingItem;
  const tm = existingItem.terminalMeta || {};
  const count = tm.count || Math.max(1, Math.round((existingItem.pins?.length || 2) / 2));
  if (bridgeIdx < 0 || bridgeIdx >= count - 1) return existingItem;
  const prev = Array.isArray(tm.bridges) ? tm.bridges : [];
  const next = prev.includes(bridgeIdx)
    ? prev.filter((b) => b !== bridgeIdx)
    : [...prev, bridgeIdx].sort((a, b) => a - b);
  return {
    ...existingItem,
    terminalMeta: {
      ...tm,
      bridges: next,
    },
  };
}

export function resizeTerminalStrip(existingItem, patchCfg = {}) {
  const prevMeta = existingItem.terminalMeta || {};
  const inferredCount = Math.max(1, Math.round((existingItem.pins?.length || 20) / 2));
  const seriesId =
    patchCfg.seriesId ||
    prevMeta.seriesId ||
    (/PT/i.test(existingItem.model || "")
      ? "pt25"
      : /WDU/i.test(existingItem.model || "")
        ? "wdu25"
        : /USLKG|PE/i.test(existingItem.model || "")
          ? "uslkg"
          : /BU/i.test(existingItem.model || "")
            ? "uk25_bu"
            : "uk25");

  const built = buildTerminalStrip({
    key: existingItem.key,
    face: existingItem.face,
    x: existingItem.x,
    y: existingItem.y,
    h: existingItem.h,
    d: existingItem.d,
    seriesId,
    count: patchCfg.count ?? prevMeta.count ?? inferredCount,
    startNo: patchCfg.startNo ?? prevMeta.startNo ?? 1,
    pitch: patchCfg.pitch ?? prevMeta.pitch,
    endClamps: patchCfg.endClamps ?? prevMeta.endClamps ?? true,
    endCover: patchCfg.endCover ?? prevMeta.endCover ?? true,
    markerHolder: patchCfg.markerHolder ?? prevMeta.markerHolder ?? true,
    tag: patchCfg.tag ?? prevMeta.stripTag ?? existingItem.tag ?? "X1",
    presetType: patchCfg.presetType ?? prevMeta.presetType ?? "generic",
    colorMode: patchCfg.colorMode ?? prevMeta.colorMode,
    bridges: patchCfg.bridges ?? prevMeta.bridges ?? [],
  });

  return {
    ...built,
    locked: existingItem.locked,
    note: existingItem.note,
  };
}

export function findTerminalRailSpot(p, w, h) {
  const rails = p.items
    .filter((o) => o.face === 0 && o.kind === "rail" && o.w >= o.h)
    .sort((a, b) => b.y - a.y);
  const ducts = p.items.filter((o) => o.face === 0 && o.kind === "duct" && o.w > o.h);
  const blockers = p.items.filter(
    (o) => o.face === 0 && o.kind !== "rail",
  );

  const isFree = (x, y) => {
    if (x < 8 || x + w > p.w - 8 || y < 8 || y + h > p.h - 8) return false;
    const hitItem = blockers.some(
      (b) =>
        Math.min(x + w, b.x + b.w) - Math.max(x, b.x) > -6 &&
        Math.min(y + h, b.y + b.h) - Math.max(y, b.y) > -4,
    );
    if (hitItem) return false;
    return true;
  };

  for (const r of rails) {
    const ry = r1(r.y + r.h / 2 - h / 2);
    const tooCloseDuct = ducts.some(
      (d) =>
        Math.min(r.x + r.w, d.x + d.w) - Math.max(r.x, d.x) > 10 &&
        Math.max(d.y - (ry + h), ry - (d.y + d.h)) < 18 &&
        Math.max(d.y - (ry + h), ry - (d.y + d.h)) > -h,
    );
    if (tooCloseDuct && rails.length > 1) continue;
    for (let x = r1(r.x + 8); x <= r.x + r.w - w - 4; x += 10) {
      if (isFree(x, ry)) return { x, y: ry };
    }
  }

  for (const r of rails) {
    const ry = r1(r.y + r.h / 2 - h / 2);
    for (let x = r1(r.x + 4); x <= r.x + r.w - w; x += 8) {
      if (isFree(x, ry)) return { x, y: ry };
    }
  }

  // Fallback: place in clear area above bottom duct
  const botDuct = ducts.slice().sort((a, b) => b.y - a.y)[0];
  const fallbackY = botDuct ? Math.max(24, r1(botDuct.y - h - 24)) : r1(Math.max(24, p.h - h - 80));
  for (let x = 24; x <= p.w - w - 24; x += 12) {
    if (isFree(x, fallbackY)) return { x, y: fallbackY };
  }
  return { x: r1(Math.max(16, (p.w - w) / 2)), y: fallbackY };
}

export function placeTerminalStrip(p, cfg = {}) {
  let stripTag = String(cfg.tag || "").trim();
  if (!stripTag) {
    let idx = 1;
    while (p.items.some((o) => o.tag === `X${idx}`)) idx++;
    stripTag = `X${idx}`;
  }
  const probe = buildTerminalStrip({ ...cfg, tag: stripTag });
  const pos = findTerminalRailSpot(p, probe.w, probe.h);
  const item = { ...probe, x: pos.x, y: pos.y };
  return { project: { ...p, items: [...p.items, item] }, item };
}

import { real } from "../engine/route.js";

const deepClone = (v) => JSON.parse(JSON.stringify(v));
const itemId = (o) => o.tag || o.key;
const isRealItem = (o) => o.kind !== "rail" && o.kind !== "duct";

export function createSnapshot(p, label) {
  const snap = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    label: label || `V${(p.snapshots?.length || 0) + 1}.0`,
    time: new Date().toLocaleString("zh-CN", { hour12: false }),
    width: p.width,
    height: p.height,
    depth: p.depth,
    w: p.w,
    h: p.h,
    items: deepClone(p.items),
    lines: deepClone(p.lines),
  };
  return {
    ...p,
    snapshots: [...(p.snapshots || []), snap],
  };
}

export function restoreSnapshot(p, snapId) {
  const snap = (p.snapshots || []).find((s) => s.id === snapId);
  if (!snap) return p;
  const fullItems = snap.items.every((o) => typeof o.x === "number");
  return {
    ...p,
    width: snap.width ?? p.width,
    height: snap.height ?? p.height,
    depth: snap.depth ?? p.depth,
    w: snap.w ?? p.w,
    h: snap.h ?? p.h,
    items: fullItems ? deepClone(snap.items) : p.items,
    lines: deepClone(snap.lines),
  };
}

export function diffProjects(snap, current) {
  const oldItems = new Map(snap.items.filter(isRealItem).map((o) => [itemId(o), o]));
  const curItems = new Map(current.items.filter(real).map((o) => [itemId(o), o]));

  const addedItems = [];
  const removedItems = [];
  const changedItems = [];
  const movedItems = [];
  const railDuctChanges = [];
  const wireChanges = [];

  for (const [id, o] of curItems.entries()) {
    const old = oldItems.get(id);
    if (!old) {
      addedItems.push(`${id} (${o.model || o.name})`);
      continue;
    }
    if ((old.model || old.name) !== (o.model || o.name)) {
      changedItems.push(`${id}: ${old.model || old.name} → ${o.model || o.name}`);
    }
    if (
      typeof old.x === "number" &&
      (Math.abs(old.x - o.x) > 0.5 || Math.abs(old.y - o.y) > 0.5 || (old.face ?? 0) !== (o.face ?? 0))
    ) {
      const faceTxt = (old.face ?? 0) !== (o.face ?? 0) ? ` [面${old.face ?? 0}→面${o.face ?? 0}]` : "";
      movedItems.push(
        `${id}: (${Math.round(old.x)},${Math.round(old.y)}) → (${Math.round(o.x)},${Math.round(o.y)})${faceTxt}`,
      );
    }
  }
  for (const [id, o] of oldItems.entries()) {
    if (!curItems.has(id)) removedItems.push(`${id} (${o.model || o.name || ""})`);
  }

  // Rails & ducts comparison
  const oldInfra = new Map(snap.items.filter((o) => !isRealItem(o)).map((o) => [o.key || o.tag, o]));
  const curInfra = new Map(current.items.filter((o) => !real(o)).map((o) => [o.key || o.tag, o]));
  for (const [k, o] of curInfra.entries()) {
    const old = oldInfra.get(k);
    if (!old) {
      railDuctChanges.push(`新增${o.kind === "rail" ? "导轨" : "线槽"} ${o.tag || k} (${Math.round(o.w)}×${Math.round(o.h)})`);
    } else if (
      typeof old.x === "number" &&
      (Math.abs(old.x - o.x) > 0.5 ||
        Math.abs(old.y - o.y) > 0.5 ||
        Math.abs(old.w - o.w) > 0.5 ||
        Math.abs(old.h - o.h) > 0.5 ||
        (old.ductType || "mixed") !== (o.ductType || "mixed"))
    ) {
      const dtChange =
        (old.ductType || "mixed") !== (o.ductType || "mixed")
          ? ` 槽型 ${old.ductType || "mixed"}→${o.ductType || "mixed"}`
          : "";
      railDuctChanges.push(
        `${o.tag || k}: (${Math.round(old.x)},${Math.round(old.y)},${Math.round(old.w)}×${Math.round(old.h)}) → (${Math.round(o.x)},${Math.round(o.y)},${Math.round(o.w)}×${Math.round(o.h)})${dtChange}`,
      );
    }
  }
  for (const [k, o] of oldInfra.entries()) {
    if (!curInfra.has(k)) {
      railDuctChanges.push(`移除${o.kind === "rail" ? "导轨" : "线槽"} ${o.tag || k}`);
    }
  }

  // Wires comparison (endpoints, pins, wireNo, role, gauge)
  const oldByKey = new Map(snap.items.map((o) => [o.key, o]));
  const curByKey = new Map(current.items.map((o) => [o.key, o]));
  const endLabel = (end, map) => {
    const o = map.get(end?.key);
    const pin = o?.pins?.[end.i]?.[0] ?? end?.i ?? "?";
    return `${o?.tag || end?.key || "?"}/${pin}`;
  };
  const oldLinesById = new Map((snap.lines || []).map((l, idx) => [l.id ?? `__idx_${idx}`, l]));
  const seenOldIds = new Set();

  (current.lines || []).forEach((l, idx) => {
    const id = l.id ?? `__idx_${idx}`;
    const old = oldLinesById.get(id);
    const curFrom = endLabel(l.a, curByKey);
    const curTo = endLabel(l.b, curByKey);
    if (!old) {
      wireChanges.push(`新增连线 ${l.wireNo || id}: ${curFrom} → ${curTo}`);
      return;
    }
    seenOldIds.add(id);
    const oldFrom = endLabel(old.a, oldByKey);
    const oldTo = endLabel(old.b, oldByKey);
    const endChanged =
      old.a?.key !== l.a?.key ||
      old.a?.i !== l.a?.i ||
      old.b?.key !== l.b?.key ||
      old.b?.i !== l.b?.i ||
      oldFrom !== curFrom ||
      oldTo !== curTo;
    const attrDiffs = [];
    if ((old.wireNo || "") !== (l.wireNo || "")) attrDiffs.push(`线号 ${old.wireNo || "-"}→${l.wireNo || "-"}`);
    if ((old.role || "") !== (l.role || "")) attrDiffs.push(`用途 ${old.role || "-"}→${l.role || "-"}`);
    if ((old.gauge || "") !== (l.gauge || "")) attrDiffs.push(`线径 ${old.gauge || "默认"}→${l.gauge || "默认"}`);

    if (endChanged) {
      wireChanges.push(`端子变更 ${l.wireNo || old.wireNo || id}: ${oldFrom}→${oldTo} 改为 ${curFrom}→${curTo}`);
    }
    if (attrDiffs.length) {
      wireChanges.push(`线缆属性 ${curFrom}→${curTo}: ${attrDiffs.join("，")}`);
    }
  });

  for (const [id, old] of oldLinesById.entries()) {
    if (!seenOldIds.has(id)) {
      wireChanges.push(`移除连线 ${old.wireNo || id}: ${endLabel(old.a, oldByKey)} → ${endLabel(old.b, oldByKey)}`);
    }
  }

  const lineDiff = current.lines.length - snap.lines.length;
  const sizeParts = [];
  if (snap.width !== current.width || snap.height !== current.height || snap.depth !== current.depth) {
    sizeParts.push(`柜体 ${snap.width}×${snap.height}×${snap.depth} → ${current.width}×${current.height}×${current.depth}`);
  }
  if (snap.w != null && snap.h != null && (snap.w !== current.w || snap.h !== current.h)) {
    sizeParts.push(`安装板 ${snap.w}×${snap.h} → ${current.w}×${current.h}`);
  }
  const sizeChanged = sizeParts.join("；");

  return {
    addedItems,
    removedItems,
    changedItems,
    movedItems,
    railDuctChanges,
    wireChanges,
    lineDiff,
    sizeChanged,
    hasChanges:
      addedItems.length > 0 ||
      removedItems.length > 0 ||
      changedItems.length > 0 ||
      movedItems.length > 0 ||
      railDuctChanges.length > 0 ||
      wireChanges.length > 0 ||
      lineDiff !== 0 ||
      Boolean(sizeChanged),
  };
}

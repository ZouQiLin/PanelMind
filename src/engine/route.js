import { sizes } from "../core/model.js";

const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
const yover = (a, b) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);

export const depth = (o) =>
  o.kind === "duct" ? o.d || 50 : o.kind === "rail" ? 8 : o.d || 38;
export const real = (o) => !["rail", "duct"].includes(o.kind);

export const colors = [
  "#008780",
  "#245fc2",
  "#b25124",
  "#963d96",
  "#344656",
  "#cc8715",
];

function isPowerRole(role) {
  return role === "power" || role === "redL" || role === "l1" || role === "l2" || role === "l3";
}

function isSignalRole(role) {
  return role === "plus" || role === "zero" || role === "eth" || role === "comm";
}

function ductCompatible(d, role) {
  const dt = d.ductType || "mixed";
  if (dt === "mixed" || !role || role === "none") return true;
  if (isPowerRole(role) && dt === "signal") return false;
  if (isSignalRole(role) && dt === "power") return false;
  return true;
}

function buildBaseNetwork(faceDucts, lane) {
  const ducts = faceDucts.map((d) => {
    const h = d.w >= d.h;
    return {
      ...d,
      hor: h,
      c:
        (h ? d.y + d.h / 2 : d.x + d.w / 2) +
        lane * Math.min(1, Math.min(d.w, d.h) / 16),
      baseNodeIdxs: [],
    };
  });
  const idToIdx = new Map();
  const basePts = [];
  const baseAdj = [];
  function node(x, y) {
    const id = x + "," + y;
    let idx = idToIdx.get(id);
    if (idx === undefined) {
      idx = basePts.length;
      idToIdx.set(id, idx);
      basePts.push([x, y]);
      baseAdj.push([]);
    }
    return idx;
  }
  function link(a, b) {
    baseAdj[a].push(b);
    baseAdj[b].push(a);
  }
  for (let i = 0; i < ducts.length; i++) {
    for (let k = i + 1; k < ducts.length; k++) {
      const a = ducts[k];
      const b = ducts[i];
      const dx = overlap(a, b);
      const dy = yover(a, b);
      if (dx < 0 || dy < 0 || (!dx && !dy)) continue;
      if (a.hor !== b.hor) {
        const h = a.hor ? a : b;
        const v = a.hor ? b : a;
        const x = v.c;
        const y = h.c;
        const xx = Math.max(h.x, Math.min(h.x + h.w, x));
        const yy = Math.max(v.y, Math.min(v.y + v.h, y));
        if (xx !== x && yy !== y) {
          const n = node(xx, yy);
          const j = node(xx, y);
          const m = node(x, yy);
          h.baseNodeIdxs.push(j);
          v.baseNodeIdxs.push(m);
          link(j, n);
          link(n, m);
        } else {
          const j = node(x, y);
          h.baseNodeIdxs.push(j);
          v.baseNodeIdxs.push(j);
        }
      } else {
        const q = a.hor
          ? Math.max(a.x, b.x) + dx / 2
          : Math.max(a.y, b.y) + dy / 2;
        const j = a.hor ? node(q, a.c) : node(a.c, q);
        const m = a.hor ? node(q, b.c) : node(b.c, q);
        a.baseNodeIdxs.push(j);
        b.baseNodeIdxs.push(m);
        link(j, m);
      }
    }
  }
  return { ducts, idToIdx, basePts, baseAdj };
}

function makeQuerySolver(base, realItems) {
  const { ducts: baseDucts, idToIdx: baseIdToIdx, basePts, baseAdj } = base;
  const nodes = basePts.map((pt) => ({ pt, edges: [], cost: Infinity, prev: null }));
  for (let i = 0; i < baseAdj.length; i++) {
    const e = nodes[i].edges;
    const adj = baseAdj[i];
    for (let j = 0; j < adj.length; j++) e.push(nodes[adj[j]]);
  }
  const idToNode = new Map();
  for (const [id, idx] of baseIdToIdx.entries()) idToNode.set(id, nodes[idx]);

  const ducts = baseDucts.map((d) => ({
    ...d,
    nodes: d.baseNodeIdxs.map((idx) => nodes[idx]),
  }));

  function node(x, y) {
    const id = x + "," + y;
    let n = idToNode.get(id);
    if (!n) {
      n = { pt: [x, y], edges: [], cost: Infinity, prev: null };
      idToNode.set(id, n);
    }
    return n;
  }
  function link(a, b) {
    a.edges.push(b);
    b.edges.push(a);
  }
  function tap(o, i) {
    const [, px, py, dir] = o.pins[i];
    const x = o.x + px;
    const y = o.y + o.h - py;
    const side = dir || (py >= o.h / 2 ? "上" : "下");
    const vertical = side === "上" || side === "下";
    const sign = side === "上" || side === "左" ? -1 : 1;
    let bestD = null;
    let bestMetric = Infinity;
    for (let di = 0; di < ducts.length; di++) {
      const d = ducts[di];
      if (d.hor !== vertical) continue;
      if (vertical ? (x < d.x || x > d.x + d.w || sign * (d.c - y) <= 0) : (y < d.y || y > d.y + d.h || sign * (d.c - x) <= 0)) continue;
      const metric = sign * d.c;
      if (metric < bestMetric) {
        bestMetric = metric;
        bestD = d;
      }
    }
    if (!bestD) return null;
    const j = vertical ? node(x, bestD.c) : node(bestD.c, y);
    const seg = {
      x: Math.min(x, j.pt[0]),
      y: Math.min(y, j.pt[1]),
      w: Math.abs(x - j.pt[0]),
      h: Math.abs(y - j.pt[1]),
    };
    for (let ri = 0; ri < realItems.length; ri++) {
      const b = realItems[ri];
      if (b !== o && overlap(seg, b) >= 0 && yover(seg, b) >= 0) return null;
    }
    bestD.nodes.push(j);
    return { j, pt: [x, y] };
  }

  function finalizeAndRun(startNode, targetNode, startPt, endPt) {
    for (let di = 0; di < ducts.length; di++) {
      const d = ducts[di];
      if (d.nodes.length < 2) continue;
      const axis = d.hor ? 0 : 1;
      d.nodes.sort((a, b) => a.pt[axis] - b.pt[axis]);
      for (let ni = 1; ni < d.nodes.length; ni++) link(d.nodes[ni], d.nodes[ni - 1]);
    }
    const queue = new Set([startNode]);
    startNode.cost = 0;
    while (queue.size) {
      let cur = null;
      for (const qn of queue) {
        if (!cur || qn.cost < cur.cost) cur = qn;
      }
      queue.delete(cur);
      if (cur === targetNode) {
        const path = [endPt];
        for (let n = cur; n; n = n.prev) path.unshift(n.pt);
        return [startPt, ...path];
      }
      for (let ei = 0; ei < cur.edges.length; ei++) {
        const n = cur.edges[ei];
        const cost = cur.cost + dist(cur.pt, n.pt);
        if (cost < n.cost) {
          n.cost = cost;
          n.prev = cur;
          queue.add(n);
        }
      }
    }
    return null;
  }

  return {
    solve(a, b) {
      if (!a || !b) return null;
      const A = tap(...a);
      const B = tap(...b);
      if (!A || !B) return null;
      return finalizeAndRun(A.j, B.j, A.pt, B.pt);
    },
    routeToPoint(o, i, targetPt) {
      const A = tap(o, i);
      if (!A) return null;
      let nearDuct = null;
      let bestVertDist = Infinity;
      for (let di = 0; di < ducts.length; di++) {
        const d = ducts[di];
        if (!d.hor) {
          const dv = Math.abs(d.c - targetPt[0]);
          if (dv < bestVertDist) {
            bestVertDist = dv;
            nearDuct = d;
          }
        }
      }
      if (!nearDuct) nearDuct = ducts[0];
      if (!nearDuct) return null;
      const tx = nearDuct.hor ? Math.max(nearDuct.x, Math.min(nearDuct.x + nearDuct.w, targetPt[0])) : nearDuct.c;
      const ty = nearDuct.hor ? nearDuct.c : Math.max(nearDuct.y, Math.min(nearDuct.y + nearDuct.h, targetPt[1]));
      const exitNode = node(tx, ty);
      nearDuct.nodes.push(exitNode);
      return finalizeAndRun(A.j, exitNode, A.pt, targetPt);
    },
  };
}

export function getPlateDepthOffset(p) {
  const D = Number(p?.depth) || 250;
  const mode = p?.platePos || "auto";
  if (mode === "back") return 19;
  if (mode === "custom") {
    const val = Number(p?.plateOffsetMm);
    const maxOff = Math.max(19, D - 120);
    return Number.isFinite(val) ? Math.max(19, Math.min(maxOff, Math.round(val))) : 19;
  }
  if (mode === "center") {
    return Math.max(19, Math.min(Math.max(19, D - 140), Math.round(D * 0.48)));
  }
  // auto: deep floor-standing cabinets (depth >= 500mm) mount plate in the middle; shallow boxes stay near rear wall
  if (D >= 500) {
    return Math.max(19, Math.min(Math.max(19, D - 240), Math.round(D * 0.48)));
  }
  return 19;
}

export function checkDoorCollision(p) {
  const plateItems = p.items.filter((o) => o.face === 0 && real(o));
  const doorItems = p.items.filter((o) => o.face === 1 && real(o));
  const collisions = [];
  if (!plateItems.length || !doorItems.length) return collisions;

  // Backplate surface is at z = -D/2 + plateOffset + 2; part base is +8 -> front z = -D/2 + plateOffset + 10 + depth
  // Door inner surface when closed is at z = D/2 + 3; door item protrudes inward by d_in
  const availGap = p.depth - (getPlateDepthOffset(p) + 7);
  const offX = (p.width - p.w) / 2;
  const offY = (p.height - p.h) / 2;

  for (const d of doorItems) {
    if (d.cat === "铭牌") continue;
    // Door is hinged on left: closed door x maps roughly onto cabinet x, plate starts at offX
    const dInPlate = {
      x: d.x - offX,
      y: d.y - offY,
      w: d.w,
      h: d.h,
    };
    const doorProtrude = d.cat === "HMI触摸屏" ? Math.max(22, depth(d) - 6) : Math.max(28, depth(d) - 18);
    for (const o of plateItems) {
      if (overlap(dInPlate, o) > 2 && yover(dInPlate, o) > 2) {
        const needed = depth(o) + doorProtrude;
        if (needed > availGap) {
          collisions.push({
            doorKey: d.key,
            plateKey: o.key,
            doorTag: d.tag,
            plateTag: o.tag,
            overlapMm: Math.round(needed - availGap),
          });
        }
      }
    }
  }
  return collisions;
}

export function auditElectrical(p, routes) {
  const issues = [];
  const byKey = new Map(p.items.map((o) => [o.key, o]));
  const pinUsage = new Map();

  for (const l of p.lines) {
    for (const end of [l.a, l.b]) {
      const k = `${end.key}:${end.i}`;
      pinUsage.set(k, (pinUsage.get(k) || 0) + 1);
    }
    if (l.a.key === l.b.key && l.a.i === l.b.i) {
      const o = byKey.get(l.a.key);
      issues.push(`${o?.tag || ""} 存在同端子自环短接`);
    }
  }

  for (const [k, cnt] of pinUsage.entries()) {
    if (cnt > 2) {
      const [key, idx] = k.split(":");
      const o = byKey.get(key);
      const pinName = o?.pins?.[+idx]?.[0] || idx;
      issues.push(`[GB/T 7251.1] ${o?.tag || key}/${pinName} 压接了 ${cnt} 根导线（规范要求 ≤ 2 根，应改用端子排转接）`);
    }
  }

  // GB 5226.1 §12.2 minimum wire gauge compliance check
  for (const r of routes) {
    const l = r.l;
    const mm2 = l.gauge ? parseFloat(String(l.gauge)) : NaN;
    if (!Number.isFinite(mm2) || mm2 <= 0) continue;
    const isPower = ["power", "redL", "earth", "l1", "l2", "l3"].includes(l.role);
    const isCtrl = ["plus", "zero", "ac", "control"].includes(l.role);
    if (isPower && mm2 < 1.5) {
      issues.push(`[GB 5226.1] ${r.title} 动力/接地线径 (${l.gauge}) 低于国标最小截面 1.5 mm² 要求`);
    } else if (r.crossDoor && mm2 < 1.0) {
      issues.push(`[GB 5226.1] ${r.title} 跨门活动线径 (${l.gauge}) 低于移动软线建议截面 1.0 mm²`);
    } else if (isCtrl && mm2 < 0.75) {
      issues.push(`[GB 5226.1] ${r.title} 控制线径 (${l.gauge}) 低于国标最小截面 0.75 mm² 要求`);
    }
  }

  // 24V DC load vs PSU capacity check
  const psus = p.items.filter((o) => o.cat === "电源" && real(o));
  if (psus.length) {
    let supplyA = 0;
    for (const ps of psus) {
      const m = (ps.model || "") + " " + (ps.name || "");
      const ampMatch = m.match(/(\d+(?:\.\d+)?)\s*A/i);
      if (ampMatch) supplyA += parseFloat(ampMatch[1]);
      else if (/480/.test(m)) supplyA += 20;
      else if (/240|10A/.test(m)) supplyA += 10;
      else if (/120|150|5A/.test(m)) supplyA += 5;
      else supplyA += 3.2;
    }
    let loadA = 0.5; // base sensor reserve
    for (const o of p.items.filter(real)) {
      if (o.cat === "PLC") loadA += o.w >= 90 ? 0.6 : 0.25;
      else if (o.cat === "HMI触摸屏") loadA += 0.5;
      else if (o.cat === "继电器" || o.cat === "接触器") loadA += 0.08;
      else if (o.cat === "安全隔离" || o.cat === "通信网络") loadA += 0.25;
    }
    const ratio = (loadA / Math.max(0.1, supplyA)) * 100;
    if (ratio > 75) {
      issues.push(`24V 电源估算负载率 ${Math.round(ratio)}%（负载约 ${loadA.toFixed(1)}A / 电源 ${supplyA.toFixed(1)}A），建议扩容预留 25% 余量`);
    }
  }

  // Door closing collision check
  for (const col of checkDoorCollision(p)) {
    issues.push(`关门碰撞：前门 ${col.doorTag} 与安装板 ${col.plateTag} 干涉约 ${col.overlapMm} mm`);
  }

  // Strong/weak segregation warning
  for (const r of routes) {
    if (r.segregationWarning) {
      issues.push(`[GB 5226.1] ${r.title} 经过异性线槽（强弱电混槽），建议独立分配动力/信号槽`);
    }
  }

  return issues;
}

export function inspect(p) {
  const byKey = new Map(p.items.map((o) => [o.key, o])),
    issues = [];
  if (p.w > p.width || p.h > p.height) issues.push("安装板大于柜体");
  for (const [i, o] of p.items.entries()) {
    const [w, h] = sizes(p, o.face);
    if (o.x < 0 || o.y < 0 || o.x + o.w > w + 0.001 || o.y + o.h > h + 0.001)
      issues.push(o.tag + " 超出板面");
    if (real(o) && o.face === 0 && depth(o) + getPlateDepthOffset(p) + 7 > p.depth)
      issues.push(o.tag + " 柜深不足");
    if (real(o))
      for (const b of p.items.slice(i + 1))
        if (
          o.face === b.face &&
          real(b) &&
          overlap(o, b) > 0.01 &&
          yover(o, b) > 0.01
        )
          issues.push(o.tag + " 与 " + b.tag + " 重叠");
  }
  // Compute ONE unified hinge bundle Y for ALL cross-door wires (single protective sleeve entry)
  const crossDoorItems = p.lines
    .map((l) => [byKey.get(l.a.key), byKey.get(l.b.key)])
    .filter(([a, b]) => a && b && ((a.face === 0 && b.face === 1) || (a.face === 1 && b.face === 0)));
  const bundledHingeY = (() => {
    const fallback = Math.round((p.h || 500) * 0.55);
    if (!crossDoorItems.length) return fallback;
    const sumY = crossDoorItems.reduce((s, [a, b]) => {
      const doorObj = a.face === 1 ? a : b;
      return s + (doorObj.y + doorObj.h / 2);
    }, 0);
    const avg = sumY / crossDoorItems.length;
    const lo = Math.min(fallback, Math.max(70, (p.h || 500) * 0.22));
    const hi = Math.max(fallback, Math.min((p.h || 500) - 70, (p.h || 500) * 0.78));
    return Math.round(Math.max(lo, Math.min(hi, avg)) * 10) / 10;
  })();

  const ductsByFace = new Map();
  const realByFace = new Map();
  const hasIncompatibleDuctByFace = new Map();
  for (const o of p.items) {
    if (o.kind === "duct") {
      if (!ductsByFace.has(o.face)) ductsByFace.set(o.face, []);
      ductsByFace.get(o.face).push(o);
    } else if (real(o)) {
      if (!realByFace.has(o.face)) realByFace.set(o.face, []);
      realByFace.get(o.face).push(o);
    }
  }
  const baseCache = new Map();
  function getBase(targetFace, lane, role, strictSegregation) {
    const segKey = !strictSegregation || !role || role === "none"
      ? "ALL"
      : isPowerRole(role)
        ? "P"
        : isSignalRole(role)
          ? "S"
          : "ALL";
    const cKey = `${targetFace}|${lane}|${segKey}`;
    let base = baseCache.get(cKey);
    if (!base) {
      const allDucts = ductsByFace.get(targetFace) || [];
      const filteredDucts =
        segKey === "ALL"
          ? allDucts
          : allDucts.filter((d) => ductCompatible(d, role));
      base = buildBaseNetwork(filteredDucts, lane);
      baseCache.set(cKey, base);
    }
    return base;
  }
  function hasIncompatible(targetFace, role) {
    const rKey = !role || role === "none" ? "ALL" : isPowerRole(role) ? "P" : isSignalRole(role) ? "S" : "ALL";
    if (rKey === "ALL") return false;
    const cKey = `${targetFace}|${rKey}`;
    if (!hasIncompatibleDuctByFace.has(cKey)) {
      const allDucts = ductsByFace.get(targetFace) || [];
      hasIncompatibleDuctByFace.set(cKey, allDucts.some((d) => !ductCompatible(d, role)));
    }
    return hasIncompatibleDuctByFace.get(cKey);
  }

  const routes = p.lines.map((l, i) => {
    const a = byKey.get(l.a.key),
      b = byKey.get(l.b.key),
      face = a.face;
    const lane = [0, 2, -2, 4, -4, 6, -6][i % 7];
    let path = null;
    let doorPath = null;
    let crossDoor = false;
    let segregationWarning = false;

    if (face === b.face) {
      const faceReal = realByFace.get(face) || [];
      const strict = makeQuerySolver(getBase(face, lane, l.role, true), faceReal);
      path = strict.solve([a, l.a.i], [b, l.b.i]);
      if (!path) {
        const relaxed = makeQuerySolver(getBase(face, lane, l.role, false), faceReal);
        path = relaxed.solve([a, l.a.i], [b, l.b.i]);
        if (path && hasIncompatible(face, l.role)) {
          segregationWarning = true;
        }
      }
    } else if ((a.face === 0 && b.face === 1) || (a.face === 1 && b.face === 0)) {
      crossDoor = true;
      const plateEnd = a.face === 0 ? [a, l.a.i] : [b, l.b.i];
      const doorEnd = a.face === 1 ? [a, l.a.i] : [b, l.b.i];
      const plateReal = realByFace.get(0) || [];
      const doorReal = realByFace.get(1) || [];
      const hingeY = bundledHingeY;
      const strict = makeQuerySolver(getBase(0, lane, l.role, true), plateReal);
      path = strict.routeToPoint(plateEnd[0], plateEnd[1], [18, hingeY]);
      if (!path) {
        const relaxed = makeQuerySolver(getBase(0, lane, l.role, false), plateReal);
        path = relaxed.routeToPoint(plateEnd[0], plateEnd[1], [18, hingeY]);
        if (path && hasIncompatible(0, l.role)) {
          segregationWarning = true;
        }
      }
      const dObj = doorEnd[0];
      const dPin = dObj.pins?.[doorEnd[1]] || ["", dObj.w / 2, dObj.h / 2];
      const dx = dObj.x + dPin[1];
      const dy = dObj.y + dObj.h - dPin[2];
      const doorDucts = ductsByFace.get(1) || [];
      if (doorDucts.length) {
        const doorSolver = makeQuerySolver(getBase(1, lane, l.role, false), doorReal);
        const dRaw = doorSolver.routeToPoint(doorEnd[0], doorEnd[1], [26, hingeY]);
        if (dRaw && dRaw.length >= 2) {
          doorPath = [...dRaw].reverse();
        } else {
          const nearest = doorDucts
            .slice()
            .sort(
              (u, v) =>
                Math.abs(u.x + u.w / 2 - dx) +
                Math.abs(u.y + u.h / 2 - dy) -
                (Math.abs(v.x + v.w / 2 - dx) + Math.abs(v.y + v.h / 2 - dy)),
            )[0];
          if (nearest.w >= nearest.h) {
            const cy = nearest.y + nearest.h / 2 + lane * 0.4;
            const cx = Math.max(nearest.x + 4, Math.min(nearest.x + nearest.w - 4, dx));
            const vert = doorDucts.find((d) => d.h > d.w);
            const vx = vert ? vert.x + vert.w / 2 + lane * 0.4 : 26;
            doorPath = [[26, hingeY], [vx, hingeY], [vx, cy], [cx, cy], [dx, dy]];
          } else {
            const cx = nearest.x + nearest.w / 2 + lane * 0.4;
            doorPath = [[26, hingeY], [cx, hingeY], [cx, dy], [dx, dy]];
          }
        }
      } else {
        doorPath = [[26, hingeY], [26, dy], [dx, dy]];
      }
    }

    const pinZDrop = (obj, pinIdx) => {
      if (obj.face === 1) {
        const rearZ = -Math.min(34, Math.max(18, depth(obj) * 0.56));
        return Math.round(Math.abs(rearZ - (-11)));
      }
      const pz = obj.pins?.[pinIdx]?.[4];
      const termZ = typeof pz === "number" ? pz : Math.min(48, Math.max(18, Math.round(depth(obj) * 0.65)));
      return Math.round(Math.abs(termZ - 18));
    };

    const title =
      a.tag + "/" + a.pins[l.a.i][0] + " → " + b.tag + "/" + b.pins[l.b.i][0];
    if (!path) issues.push(title + " 未入槽");
    const planeLen = path
      ? Math.round(path.slice(1).reduce((s, v, j) => s + dist(path[j], v), 0))
      : 0;

    let length = 0;
    let segments = null;
    if (path) {
      if (crossDoor) {
        const plateEnd = a.face === 0 ? [a, l.a.i] : [b, l.b.i];
        const doorEnd = a.face === 1 ? [a, l.a.i] : [b, l.b.i];
        const doorObj = doorEnd[0];
        const doorPin = doorObj.pins?.[doorEnd[1]] || ["", doorObj.w / 2, doorObj.h / 2];
        const dx = doorObj.x + doorPin[1];
        const dy = doorObj.y + doorObj.h - doorPin[2];
        const hingeY = bundledHingeY;
        const plateZ = pinZDrop(plateEnd[0], plateEnd[1]);
        const hingeFlex = 120;
        const doorRun = doorPath
          ? Math.round(doorPath.slice(1).reduce((s, v, j) => s + dist(doorPath[j], v), 0)) + 18
          : Math.round(Math.abs(dx - 26) + Math.abs(dy - hingeY) + 18);
        const doorZ = pinZDrop(doorObj, doorEnd[1]);
        length = planeLen + plateZ + hingeFlex + doorRun + doorZ;
        segments = { platePlane: planeLen, plateZ, hingeFlex, doorRun, doorZ };
      } else {
        const zTotal = pinZDrop(a, l.a.i) + pinZDrop(b, l.b.i);
        length = planeLen + zTotal;
        segments = { platePlane: planeLen, zTotal };
      }
    }
    return {
      l,
      face: crossDoor ? 0 : face,
      crossDoor,
      ...(crossDoor ? { hingeY: bundledHingeY } : {}),
      segregationWarning,
      title,
      path,
      doorPath,
      color: l.color || colors[i % colors.length],
      length,
      segments,
    };
  });
  return { issues, routes };
}

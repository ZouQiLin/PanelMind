import { real } from "../engine/route.js";
import { wireInfo } from "./engineering.js";
import {
  classifyHighLevel,
  formatDeviceDesignation,
  validateSchematicCompliance,
  DEFAULT_POTENTIALS,
} from "./schematic_rules.js";

function isPhase1Pin(name) {
  return /^(1|2|1\/L1|2\/T1|L1|L1\/R|U|U\/T1)$/i.test(String(name || "").trim());
}
function isPhase2Pin(name) {
  return /^(3|4|3\/L2|4\/T2|L2|L2\/S|V|V\/T2)$/i.test(String(name || "").trim());
}
function isPhase3Pin(name) {
  return /^(5|6|5\/L3|6\/T3|L3|L3\/T|W|W\/T3)$/i.test(String(name || "").trim());
}
function isInputPhasePin(name) {
  return /^(1|3|5|1\/L1|3\/L2|5\/L3|L1|L2|L3|L1\/R|L2\/S|L3\/T)$/i.test(String(name || "").trim());
}
function isOutputPhasePin(name) {
  return /^(2|4|6|2\/T1|4\/T2|6\/T3|U|V|W|U\/T1|V\/T2|W\/T3)$/i.test(String(name || "").trim());
}

function phaseIndexOfPin(name) {
  if (isPhase1Pin(name)) return 0;
  if (isPhase2Pin(name)) return 1;
  if (isPhase3Pin(name)) return 2;
  return -1;
}

function extractEquipotentialNets(devices, connections) {
  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let cur = x;
    while (cur !== r) {
      const nxt = parent.get(cur);
      parent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const d of devices) {
    for (const pt of d.ports) find(pt.pinId);
  }
  for (const c of connections) {
    if (!c.validEndpoints) continue;
    union(`${c.fromKey}:${c.fromIdx}`, `${c.toKey}:${c.toIdx}`);
  }

  const netMap = new Map();
  for (const c of connections) {
    if (!c.validEndpoints) continue;
    const root = find(`${c.fromKey}:${c.fromIdx}`);
    if (!netMap.has(root)) {
      netMap.set(root, {
        root,
        wires: [],
        pins: new Set(),
      });
    }
    const g = netMap.get(root);
    g.wires.push(c);
    g.pins.add(`${c.fromKey}:${c.fromIdx}`);
    g.pins.add(`${c.toKey}:${c.toIdx}`);
  }

  const roleStd = { plus: "+24V", zero: "0V", neutral: "N", earth: "PE" };
  const nets = [];
  let idx = 1;
  for (const g of netMap.values()) {
    const primaryWire = g.wires[0];
    let name = primaryWire?.wireNo || `N${idx}`;
    for (const w of g.wires) {
      if (roleStd[w.role]) {
        name = roleStd[w.role];
        break;
      }
    }
    const id = `NET_${idx++}`;
    const netObj = {
      id,
      name,
      role: primaryWire?.role || "none",
      roleLabel: primaryWire?.roleLabel || "未指定",
      color: primaryWire?.color || "#475569",
      gauge: primaryWire?.gauge || "1.0 mm²",
      wires: g.wires,
      pins: [...g.pins],
    };
    nets.push(netObj);
    for (const w of g.wires) {
      w.netId = id;
      w.netName = name;
    }
  }
  return nets;
}

function classifyControlNodeKind(dev, pinName) {
  const cat = dev.cat || "";
  const txt = `${dev.name} ${dev.model} ${dev.tag}`;
  if (cat === "热继电器" || /^FR/i.test(dev.tag)) {
    return /^(95|96)$/.test(pinName) ? "thermal_nc" : "thermal_no";
  }
  if (cat === "按钮") {
    if (/^(11|12|21|22|NC)/i.test(pinName) || /停|急停/.test(txt)) return "button_nc";
    return "button_no";
  }
  if (cat === "转换开关" || cat === "行程开关") {
    return /^(11|12|21|22|NC)/i.test(pinName) ? "contact_nc" : "contact_no";
  }
  if (cat === "PLC") return "plc_out";
  if (cat === "端子" || dev.kind === "terminal") return "terminal";
  if (["断路器", "熔断器", "电源", "汇流排"].includes(cat)) return "supply";
  if (/^(11|12|21|22|31|32|41|42)/.test(pinName)) return "contact_nc";
  return "contact_no";
}

function findOtherContactPin(dev, enteredPinIdx) {
  const entered = dev.ports[enteredPinIdx];
  if (!entered) return null;
  const pn = String(entered.name || "").trim().toUpperCase();
  const pairs = [
    ["11", "12"], ["13", "14"], ["21", "22"], ["23", "24"],
    ["31", "32"], ["33", "34"], ["41", "42"], ["43", "44"],
    ["95", "96"], ["97", "98"],
    ["1", "2"], ["3", "4"], ["5", "6"],
    ["1/L1", "2/T1"], ["3/L2", "4/T2"], ["5/L3", "6/T3"],
    ["L1", "T1"], ["L2", "T2"], ["L3", "T3"],
    ["L1/R", "U/T1"], ["L2/S", "V/T2"], ["L3/T", "W/T3"],
  ];
  for (const [a, b] of pairs) {
    if (pn === a) return dev.ports.find((pt) => pt.name.trim().toUpperCase() === b) || null;
    if (pn === b) return dev.ports.find((pt) => pt.name.trim().toUpperCase() === a) || null;
  }
  if (dev.ports.length === 2) {
    return dev.ports[1 - enteredPinIdx] || null;
  }
  // Common 2CO relay: 11 <-> 14 or 12, 21 <-> 24 or 22
  if (pn === "11") return dev.ports.find((pt) => /^(14|12)$/.test(pt.name.trim())) || null;
  if (pn === "14" || pn === "12") return dev.ports.find((pt) => pt.name.trim() === "11") || null;
  if (pn === "21") return dev.ports.find((pt) => /^(24|22)$/.test(pt.name.trim())) || null;
  if (pn === "24" || pn === "22") return dev.ports.find((pt) => pt.name.trim() === "21") || null;
  return null;
}

export function buildSchematicModel(p, routes = []) {
  const realItems = (p?.items || []).filter(real);
  const locationCode = p?.locationCode || "EC00";
  const byKey = new Map();
  const portWireMap = new Map();

  const devices = realItems.map((o) => {
    const ports = (o.pins || []).map(([name, px, py, dir], idx) => ({
      idx,
      pinId: `${o.key}:${idx}`,
      name: String(name || idx + 1),
      px,
      py,
      dir: dir || (py >= o.h / 2 ? "上" : "下"),
      wires: [],
    }));
    const dev = {
      key: o.key,
      tag: o.tag || "K?",
      cat: o.cat || "其他",
      brand: o.brand || "",
      model: o.model || "",
      name: o.name || "",
      kind: o.kind || "part",
      face: o.face || 0,
      x: o.x || 0,
      y: o.y || 0,
      w: o.w || 40,
      h: o.h || 60,
      raw: o,
      ports,
    };
    dev.highLevel = classifyHighLevel(dev);
    dev.fullTag = formatDeviceDesignation(dev, locationCode);
    byKey.set(o.key, dev);
    return dev;
  });

  const routeByLineId = new Map();
  const routeByLineObj = new Map();
  for (const r of routes) {
    if (r?.l?.id) routeByLineId.set(r.l.id, r);
    if (r?.l) routeByLineObj.set(r.l, r);
  }

  const connections = (p?.lines || []).map((l, idx) => {
    const devA = byKey.get(l.a?.key);
    const devB = byKey.get(l.b?.key);
    const portA = devA?.ports?.[l.a?.i];
    const portB = devB?.ports?.[l.b?.i];
    const validEndpoints = Boolean(devA && devB && portA && portB);
    const route = (l.id && routeByLineId.get(l.id)) || routeByLineObj.get(l) || null;
    const wi = wireInfo(l);

    const conn = {
      id: l.id || `L_${idx}`,
      line: l,
      wireNo: l.wireNo || `W${101 + idx}`,
      role: l.role || "none",
      roleLabel: wi[0],
      colorName: wi[1],
      color: l.color || wi[2] || "#475569",
      gauge: l.gauge || "1.0 mm²",
      fromKey: l.a?.key || "",
      fromIdx: l.a?.i ?? -1,
      fromTag: devA?.tag || "?",
      fromFullTag: devA?.fullTag || devA?.tag || "?",
      fromPin: portA?.name || `#${l.a?.i ?? "?"}`,
      toKey: l.b?.key || "",
      toIdx: l.b?.i ?? -1,
      toTag: devB?.tag || "?",
      toFullTag: devB?.fullTag || devB?.tag || "?",
      toPin: portB?.name || `#${l.b?.i ?? "?"}`,
      validEndpoints,
      routed: Boolean(route?.path),
      length: route?.length || 0,
      crossDoor: Boolean(route?.crossDoor),
      sheets: new Set(),
      drawnOnSheets: new Set(),
    };

    if (portA) {
      portA.wires.push(conn);
      const k = `${devA.key}:${portA.idx}`;
      if (!portWireMap.has(k)) portWireMap.set(k, []);
      portWireMap.get(k).push(conn);
    }
    if (portB) {
      portB.wires.push(conn);
      const k = `${devB.key}:${portB.idx}`;
      if (!portWireMap.has(k)) portWireMap.set(k, []);
      portWireMap.get(k).push(conn);
    }

    return conn;
  });

  const connById = new Map(connections.map((c) => [c.id, c]));
  const customPots = Array.isArray(p?.potentials) ? p.potentials : [];
  const potMap = new Map();
  for (const pt of [...DEFAULT_POTENTIALS, ...customPots]) {
    if (pt?.name) potMap.set(pt.name.toUpperCase(), pt);
  }
  const potentials = [...potMap.values()];
  for (const c of connections) {
    const hit = potMap.get(String(c.wireNo || "").trim().toUpperCase());
    if (hit) c.potentialDef = hit;
  }
  const nets = extractEquipotentialNets(devices, connections);

  // 01 Power & distribution devices (=DY)
  const powerDevices = devices.filter((d) =>
    ["断路器", "熔断器", "浪涌保护", "电源", "变压器", "互感器", "汇流排"].includes(d.cat),
  );
  const powerKeys = new Set(powerDevices.map((d) => d.key));
  const powerConns = connections.filter((c) => powerKeys.has(c.fromKey) || powerKeys.has(c.toKey));

  // 02 Main Motor/Drive Feeders (=DJ) - ONLY real wired power links
  const drives = devices.filter((d) =>
    ["接触器", "变频器", "软启动器", "伺服步进"].includes(d.cat),
  );
  const breakers = devices.filter((d) => ["断路器", "熔断器"].includes(d.cat));
  const thermals = devices.filter((d) => d.cat === "热继电器");

  const findConnectedNeighbor = (dev, candidates) => {
    const candSet = new Set(candidates.map((c) => c.key));
    for (const p0 of dev.ports) {
      for (const w of p0.wires) {
        const otherKey = w.fromKey === dev.key ? w.toKey : w.fromKey;
        if (candSet.has(otherKey)) return byKey.get(otherKey);
      }
    }
    return null;
  };

  const motorGroups = drives.map((drv, idx) => {
    const qf = findConnectedNeighbor(drv, breakers) || null;
    const fr = findConnectedNeighbor(drv, thermals) || null;
    const groupKeys = new Set([drv.key, qf?.key, fr?.key].filter(Boolean));
    const conns = connections.filter((c) => groupKeys.has(c.fromKey) || groupKeys.has(c.toKey));
    const pageNo = `P2.${Math.floor(idx / 3) + 1}`;
    return { drv, qf, fr, conns, pageNo };
  });

  const mainFeeders = drives.map((drv, idx) => {
    const wireIds = new Set();
    const phases = [0, 1, 2].map((pIdx) => {
      const inPort = drv.ports.find(
        (pt) => phaseIndexOfPin(pt.name) === pIdx && isInputPhasePin(pt.name),
      );
      const outPort = drv.ports.find(
        (pt) => phaseIndexOfPin(pt.name) === pIdx && isOutputPhasePin(pt.name),
      );
      let upWire = null;
      let qf = null;
      let qfInPin = null;
      let qfOutPin = null;
      if (inPort && inPort.wires.length > 0) {
        for (const w of inPort.wires) {
          const ok = w.fromKey === drv.key ? w.toKey : w.fromKey;
          const op = w.fromKey === drv.key ? w.toPin : w.fromPin;
          const od = byKey.get(ok);
          if (od && ["断路器", "熔断器", "电源", "汇流排"].includes(od.cat)) {
            upWire = w;
            qf = od;
            qfOutPin = op;
            const opp = findOtherContactPin(od, od.ports.findIndex((x) => x.name === op));
            qfInPin = opp?.name || null;
            wireIds.add(w.id);
            break;
          }
        }
        if (!upWire) {
          upWire = inPort.wires[0];
          wireIds.add(upWire.id);
        }
      }

      let midWire = null;
      let fr = null;
      let frInPin = null;
      let frOutPin = null;
      let downWire = null;
      let xt = null;
      let xtPin = null;

      if (outPort && outPort.wires.length > 0) {
        for (const w of outPort.wires) {
          const ok = w.fromKey === drv.key ? w.toKey : w.fromKey;
          const op = w.fromKey === drv.key ? w.toPin : w.fromPin;
          const od = byKey.get(ok);
          if (od && od.cat === "热继电器") {
            midWire = w;
            fr = od;
            frInPin = op;
            wireIds.add(w.id);
            const frOutPort = findOtherContactPin(
              od,
              od.ports.findIndex((x) => x.name === op),
            );
            if (frOutPort) {
              frOutPin = frOutPort.name;
              if (frOutPort.wires.length > 0) {
                downWire = frOutPort.wires[0];
                wireIds.add(downWire.id);
                const xk = downWire.fromKey === fr.key ? downWire.toKey : downWire.fromKey;
                const xp = downWire.fromKey === fr.key ? downWire.toPin : downWire.fromPin;
                const xd = byKey.get(xk);
                if (xd && (xd.kind === "terminal" || xd.cat === "端子")) {
                  xt = xd;
                  xtPin = xp;
                }
              }
            }
            break;
          }
        }
        if (!midWire) {
          const w0 = outPort.wires[0];
          downWire = w0;
          wireIds.add(w0.id);
          const xk = w0.fromKey === drv.key ? w0.toKey : w0.fromKey;
          const xp = w0.fromKey === drv.key ? w0.toPin : w0.fromPin;
          const xd = byKey.get(xk);
          if (xd && (xd.kind === "terminal" || xd.cat === "端子")) {
            xt = xd;
            xtPin = xp;
          }
        }
      }

      return {
        phaseIdx: pIdx,
        phaseLabel: ["L1", "L2", "L3"][pIdx],
        phaseColor: ["#e5b80b", "#009944", "#d51e26"][pIdx],
        inPin: inPort?.name || ["1/L1", "3/L2", "5/L3"][pIdx],
        outPin: outPort?.name || ["2/T1", "4/T2", "6/T3"][pIdx],
        upWire,
        qf,
        qfInPin,
        qfOutPin,
        midWire,
        fr,
        frInPin,
        frOutPin,
        downWire,
        xt,
        xtPin,
      };
    });

    const primaryQf = phases.find((ph) => ph.qf)?.qf || null;
    const primaryFr = phases.find((ph) => ph.fr)?.fr || null;
    const primaryXt = phases.find((ph) => ph.xt)?.xt || null;
    // Also grab incoming supply wires connected to primaryQf input pins if any
    if (primaryQf) {
      for (const ph of phases) {
        const qfInPort = primaryQf.ports.find((pt) => pt.name === ph.qfInPin);
        if (qfInPort?.wires?.[0]) {
          ph.qfSupplyWire = qfInPort.wires[0];
          wireIds.add(qfInPort.wires[0].id);
        }
      }
    }

    return {
      index: idx + 1,
      drv,
      qf: primaryQf,
      fr: primaryFr,
      xt: primaryXt,
      phases,
      wireIds: [...wireIds],
    };
  });

  // 03 Secondary Control Branches + Real Control Rung Tracing (=KZ)
  const controlBranches = devices
    .filter((d) => ["接触器", "继电器", "时间继电器"].includes(d.cat))
    .map((coilDev, idx) => {
      const coilWires = [];
      const auxContacts = [];
      for (const pt of coilDev.ports) {
        if (/^A[12]$/i.test(pt.name)) {
          pt.wires.forEach((w) => {
            coilWires.push({ pin: pt.name, conn: w });
          });
        } else if (pt.wires.length > 0 || /^(1[1234]|2[1234]|3[1234]|4[1234])$/.test(pt.name)) {
          auxContacts.push(pt);
        }
      }
      const neighbors = [];
      for (const cw of coilWires) {
        const otherKey = cw.conn.fromKey === coilDev.key ? cw.conn.toKey : cw.conn.fromKey;
        const otherPin = cw.conn.fromKey === coilDev.key ? cw.conn.toPin : cw.conn.fromPin;
        const other = byKey.get(otherKey);
        if (other) neighbors.push({ dev: other, pin: otherPin, conn: cw.conn, coilPin: cw.pin });
      }
      const frProt = neighbors.find((n) => n.dev.cat === "热继电器" || /^FR/i.test(n.dev.tag)) || null;
      const buttons = neighbors.filter((n) =>
        ["按钮", "转换开关", "行程开关", "继电器", "PLC"].includes(n.dev.cat),
      );
      return {
        index: idx + 1,
        coil: coilDev,
        coilWires,
        neighbors,
        frProt,
        buttons,
        auxContacts,
        hasSelfHold: coilDev.ports.some(
          (pt) => /^(13|14)$/.test(pt.name) && pt.wires.length > 0,
        ),
      };
    });

  const traceUpstreamChain = (startDev, startPort, visited = new Set(), depth = 0) => {
    if (!startDev || !startPort || depth > 7) return [];
    const incoming = startPort.wires || [];
    if (!incoming.length) return [];

    // Multiple upstream wires entering the same pin form parallel branches (e.g., SB2 14 || KM1 14)
    const nodes = [];
    for (const w of incoming) {
      if (visited.has(w.id)) continue;
      const nextVisited = new Set(visited);
      nextVisited.add(w.id);

      const otherKey = w.fromKey === startDev.key ? w.toKey : w.fromKey;
      const otherPinName = w.fromKey === startDev.key ? w.toPin : w.fromPin;
      const otherDev = byKey.get(otherKey);
      if (!otherDev) continue;
      const otherIdx = otherDev.ports.findIndex(
        (pt) => pt.name === otherPinName && pt.wires.some((pw) => pw.id === w.id),
      );
      const safeIdx =
        otherIdx >= 0
          ? otherIdx
          : otherDev.ports.findIndex((pt) => pt.name === otherPinName);
      const oppPort = safeIdx >= 0 ? findOtherContactPin(otherDev, safeIdx) : null;
      const kind = classifyControlNodeKind(otherDev, otherPinName);

      let subBranches = [];
      if (
        oppPort &&
        !["supply", "terminal", "plc_out"].includes(kind) &&
        !(["接触器", "继电器"].includes(otherDev.cat) && /^A[12]$/i.test(oppPort.name))
      ) {
        subBranches = traceUpstreamChain(otherDev, oppPort, nextVisited, depth + 1);
      }
      nodes.push({
        dev: otherDev,
        exitPin: otherPinName,
        enterPin: oppPort?.name || null,
        kind,
        wireAfter: w,
        upstream: subBranches,
      });
    }
    return nodes;
  };

  const coilOrLoadDevices = devices.filter((d) =>
    ["接触器", "继电器", "时间继电器", "指示灯", "蜂鸣器"].includes(d.cat),
  );

  const tracedRungs = coilOrLoadDevices.map((loadDev, idx) => {
    const a1Port =
      loadDev.ports.find((pt) => /^(A1|X1|\+|L)$/i.test(pt.name.trim())) ||
      loadDev.ports[0] ||
      null;
    const a2Port =
      loadDev.ports.find((pt) => /^(A2|X2|-|N)$/i.test(pt.name.trim())) ||
      loadDev.ports[1] ||
      null;

    const a1Tree = a1Port ? traceUpstreamChain(loadDev, a1Port) : [];
    const a2Wires = a2Port?.wires || [];
    const wireIds = new Set();

    const collectWireIds = (branchList) => {
      for (const n of branchList) {
        if (n.wireAfter) wireIds.add(n.wireAfter.id);
        if (n.upstream?.length) collectWireIds(n.upstream);
      }
    };
    collectWireIds(a1Tree);
    for (const w of a2Wires) wireIds.add(w.id);

    // Flatten into visual series segments + parallel forks for crisp SVG ladder rendering
    const findFirstReturn = () => {
      const w0 = a2Wires[0];
      if (!w0) return null;
      const ok = w0.fromKey === loadDev.key ? w0.toKey : w0.fromKey;
      const op = w0.fromKey === loadDev.key ? w0.toPin : w0.fromPin;
      return { wire: w0, dev: byKey.get(ok), pin: op };
    };

    return {
      index: idx + 1,
      coil: loadDev,
      a1Pin: a1Port?.name || "A1",
      a2Pin: a2Port?.name || "A2",
      a1Tree,
      a2Return: findFirstReturn(),
      wireIds: [...wireIds],
    };
  });

  // 04 ALL PLC CPU & Expansion Modules (=PLC)
  const plcModules = devices
    .filter((d) => d.cat === "PLC")
    .map((plc, idx) => {
      const channels = plc.ports.map((port) => ({
        ...port,
        wires: port.wires,
      }));
      const wireIds = new Set();
      channels.forEach((ch) => ch.wires.forEach((w) => wireIds.add(w.id)));
      return {
        device: plc,
        sheetId: `P4.${idx + 1}`,
        channels,
        wireIds: [...wireIds],
      };
    });

  // 05 ALL Terminal Strips & Busbars (=XT)
  const terminalStrips = devices
    .filter((d) => d.kind === "terminal" || d.cat === "端子" || d.cat === "汇流排")
    .map((tb) => {
      const wireIds = new Set();
      const manualBridges = new Set(Array.isArray(tb.raw?.terminalMeta?.bridges) ? tb.raw.terminalMeta.bridges : []);
      const rows = tb.ports.map((port, idx) => {
        port.wires.forEach((w) => wireIds.add(w.id));
        const prevPort = tb.ports[idx - 1];
        const prevWire = prevPort?.wires?.[0];
        const curWire = port.wires[0];
        const pinSlotIdx = Math.floor(idx / 2);
        const isManualBridge =
          tb.kind === "terminal" &&
          idx % 2 === 0 &&
          pinSlotIdx > 0 &&
          manualBridges.has(pinSlotIdx - 1);
        const isPotentialBridge =
          isManualBridge ||
          Boolean(
            curWire &&
              prevWire &&
              ["plus", "zero", "earth", "neutral"].includes(curWire.role) &&
              curWire.role === prevWire.role,
          ) ||
          Boolean(curWire?.line?.bridged);

        return {
          pinId: port.pinId,
          idx: port.idx,
          pinName: port.name,
          dir: port.dir,
          wires: port.wires,
          bridgedWithPrev: isPotentialBridge,
          extCable: port.wires.map((w) => w.line?.extCable).filter(Boolean).join(", "),
        };
      });
      return { device: tb, rows, wireIds: [...wireIds] };
    });

  // Build ordered EPLAN multi-page sheet book from REAL devices & connections
  const rawSheets = [];
  rawSheets.push({
    kind: "index",
    hl: "AA",
    title: "图纸目录与规范门禁总览",
    funcDesc: `自动汇总全柜 ${devices.length} 台实配器件、${connections.length} 条导线与 ${nets.length} 组等电位网络，并通过 G1–G5 红线安检。`,
    wireIds: [],
    data: {},
  });

  if (powerDevices.length > 0 || powerConns.length > 0) {
    const hasDoorGnd = p?.accessories?.doorGround !== false;
    rawSheets.push({
      kind: "power",
      hl: "DY",
      title: "进线电源与配电系统图",
      funcDesc: `由实配断路器、熔断器、开关电源及汇流排生成，严格分离相线(L1/L2/L3)、中性线(N)与保护接地(PE)${hasDoorGnd ? "，并默认配置柜体-柜门保护跨接地线(PE ≥2.5mm²)" : ""}。`,
      wireIds: powerConns.map((c) => c.id),
      data: { devices: powerDevices, conns: powerConns },
    });
  }

  for (let i = 0; i < mainFeeders.length; i += 3) {
    const slice = mainFeeders.slice(i, i + 3);
    const wIds = [...new Set(slice.flatMap((f) => f.wireIds))];
    rawSheets.push({
      kind: "main",
      hl: "DJ",
      title: `动力驱动主回路 (${slice.map((s) => s.drv.tag).join(" / ")})`,
      funcDesc: `真实映射 ${slice.map((s) => s.drv.tag).join("、")} 动力链路（仅绘制 2D 布局中已实际连接的相线与保护元件）。`,
      wireIds: wIds,
      data: { feeders: slice },
    });
  }

  for (let i = 0; i < tracedRungs.length; i += 5) {
    const slice = tracedRungs.slice(i, i + 5);
    const wIds = [...new Set(slice.flatMap((r) => r.wireIds))];
    rawSheets.push({
      kind: "control",
      hl: "KZ",
      title: `二次控制原理图 (${slice.map((r) => r.coil.tag).join(" / ")})`,
      funcDesc: `由 2D 连线自动溯源 ${slice.map((r) => r.coil.tag).join("、")} 线圈回路（含串联保护、并联自锁/互锁及触点去向表）。`,
      wireIds: wIds,
      data: { rungs: slice },
    });
  }

  for (const mod of plcModules) {
    rawSheets.push({
      kind: "plc",
      hl: "PLC",
      title: `PLC I/O 接线图 (${mod.device.tag} · ${mod.device.model})`,
      funcDesc: `精确绑定 ${mod.device.fullTag} 全部 ${mod.channels.length} 个实测引脚，高亮公共端 1M/2M/1L/2L 与实配线号。`,
      wireIds: mod.wireIds,
      data: { mod },
    });
  }

  // Paginate terminal strips into sheets (~18 rows per sheet)
  const termChunks = [];
  for (const st of terminalStrips) {
    for (let i = 0; i < Math.max(1, st.rows.length); i += 18) {
      const rowSlice = st.rows.slice(i, i + 18);
      const wIds = [...new Set(rowSlice.flatMap((r) => r.wires.map((w) => w.id)))];
      termChunks.push({ strip: st, rows: rowSlice, wireIds: wIds });
    }
  }
  for (let i = 0; i < termChunks.length; i++) {
    const ch = termChunks[i];
    rawSheets.push({
      kind: "terminal",
      hl: "XT",
      title: `端子排图 (${ch.strip.device.tag}${ch.strip.rows.length > 18 ? ` #${Math.floor(i) + 1}` : ""})`,
      funcDesc: `${ch.strip.device.fullTag} 端子排矢量接线图，包含内部扇出导线、线号、电位短接片(●═●)与外部电缆去向。`,
      wireIds: ch.wireIds,
      data: { strip: ch.strip, rows: ch.rows },
    });
  }

  // Dedicated Ethernet / RS485 Communication Topology Sheet (=NET)
  const networkConns = connections.filter(
    (c) =>
      c.role === "eth" ||
      c.role === "comm" ||
      /^(ETH|PN|LAN|RJ45|RS485)/i.test(c.fromPin) ||
      /^(ETH|PN|LAN|RJ45|RS485)/i.test(c.toPin),
  );
  if (networkConns.length > 0) {
    const netDevKeys = new Set();
    for (const c of networkConns) {
      if (c.fromKey) netDevKeys.add(c.fromKey);
      if (c.toKey) netDevKeys.add(c.toKey);
    }
    const netDevs = [...netDevKeys].map((k) => byKey.get(k)).filter(Boolean);
    rawSheets.push({
      kind: "network",
      hl: "NET",
      title: `以太网与工业通讯拓扑图 (${netDevs.map((d) => d.tag).join(" / ")})`,
      funcDesc: `展示柜内 PLC、触摸屏 HMI、交换机与变频器之间的 Cat5e 网线(PROFINET)及 RS485 总线连接（含设备 IP 地址与端口编号）。`,
      wireIds: networkConns.map((c) => c.id),
      data: { devices: netDevs, conns: networkConns },
    });
  }

  // Ensure 100% of connections in p.lines are drawn on at least one vector sheet
  const coveredWireIds = new Set();
  for (const sh of rawSheets) {
    for (const wid of sh.wireIds) coveredWireIds.add(wid);
  }
  const uncoveredConns = connections.filter((c) => c.validEndpoints && !coveredWireIds.has(c.id));
  for (let i = 0; i < uncoveredConns.length; i += 12) {
    const slice = uncoveredConns.slice(i, i + 12);
    rawSheets.push({
      kind: "signal",
      hl: "WL",
      title: `柜内点对点补充接线图 (${i + 1}–${i + slice.length})`,
      funcDesc: "补充展示其余未归属标准动力/控制/PLC/端子的柜内直连线路，确保全柜 100% 导线进入正式原理图集。",
      wireIds: slice.map((c) => c.id),
      data: { conns: slice },
    });
  }

  // Assign final sheetNo & EPLAN pageCode (`=HL+EC00/N`), wire cross-refs & deviceRefs
  const totalPages = rawSheets.length;
  const deviceRefs = new Map();
  const ensureRef = (k) => {
    if (!deviceRefs.has(k)) {
      deviceRefs.set(k, { mainSheets: [], controlSheets: [], plcSheets: [], termSheets: [], allSheets: [] });
    }
    return deviceRefs.get(k);
  };

  const sheets = rawSheets.map((sh, idx) => {
    const sheetNo = idx + 1;
    const pageCode = `=${sh.hl}+${locationCode}/${sheetNo}`;
    for (const wid of sh.wireIds) {
      const c = connById.get(wid);
      if (c) {
        c.drawnOnSheets.add(pageCode);
        c.sheets.add(pageCode);
      }
    }
    if (sh.kind === "main") {
      for (const f of sh.data.feeders) {
        ensureRef(f.drv.key).mainSheets.push(pageCode);
        ensureRef(f.drv.key).allSheets.push(pageCode);
        if (f.qf) ensureRef(f.qf.key).allSheets.push(pageCode);
        if (f.fr) ensureRef(f.fr.key).allSheets.push(pageCode);
      }
    } else if (sh.kind === "control") {
      for (const r of sh.data.rungs) {
        ensureRef(r.coil.key).controlSheets.push(pageCode);
        ensureRef(r.coil.key).allSheets.push(pageCode);
      }
    } else if (sh.kind === "plc") {
      ensureRef(sh.data.mod.device.key).plcSheets.push(pageCode);
      ensureRef(sh.data.mod.device.key).allSheets.push(pageCode);
    } else if (sh.kind === "terminal") {
      ensureRef(sh.data.strip.device.key).termSheets.push(pageCode);
      ensureRef(sh.data.strip.device.key).allSheets.push(pageCode);
    } else if (sh.kind === "power") {
      for (const d of sh.data.devices) {
        ensureRef(d.key).allSheets.push(pageCode);
      }
    }
    return { ...sh, sheetNo, totalPages, pageCode };
  });

  // Backfill Contact Mirror cross-references on tracedRungs
  for (const r of tracedRungs) {
    const rf = deviceRefs.get(r.coil.key);
    const entries = [];
    if (rf?.mainSheets?.[0]) {
      entries.push(["NO", "主触点 1-2/3-4/5-6", rf.mainSheets[0]]);
    }
    const usedAux = r.coil.ports.filter(
      (pt) => /^(13|14|21|22|23|24|31|32|43|44)$/.test(pt.name) && pt.wires.length > 0,
    );
    if (usedAux.length) {
      const auxSheets = [...new Set(usedAux.flatMap((pt) => pt.wires.flatMap((w) => [...w.drawnOnSheets])))];
      entries.push([
        usedAux.some((pt) => /21|22/.test(pt.name)) ? "NC" : "NO",
        `辅助 ${usedAux.map((x) => x.name).slice(0, 2).join("-")}`,
        auxSheets[0] || rf?.controlSheets?.[0] || "=KZ",
      ]);
    }
    if (!entries.length) {
      entries.push(["CO", "线圈本体", rf?.controlSheets?.[0] || "=KZ"]);
    }
    r.mirrorEntries = entries;
  }

  // Keep topologyPages for legacy callers/audit
  const PAGE_SIZE = 10;
  const pageCount = Math.max(1, Math.ceil(devices.length / PAGE_SIZE));
  const devicePageMap = new Map();
  const topologyPages = Array.from({ length: pageCount }, (_, pi) => {
    const slice = devices.slice(pi * PAGE_SIZE, (pi + 1) * PAGE_SIZE);
    slice.forEach((d) => devicePageMap.set(d.key, pi + 1));
    return {
      pageNo: pi + 1,
      sheetId: `P6.${pi + 1}`,
      devices: slice,
      samePageConns: [],
      crossPageRefs: [],
    };
  });

  for (const c of connections) {
    if (!c.validEndpoints) continue;
    const pA = devicePageMap.get(c.fromKey);
    const pB = devicePageMap.get(c.toKey);
    if (!pA || !pB) continue;
    if (pA === pB) {
      topologyPages[pA - 1].samePageConns.push(c);
    } else {
      const tpA = topologyPages[pA - 1];
      const tpB = topologyPages[pB - 1];
      tpA.crossPageRefs.push({
        conn: c,
        localKey: c.fromKey,
        localIdx: c.fromIdx,
        localTag: c.fromTag,
        localPin: c.fromPin,
        targetPage: pB,
        targetTag: c.toTag,
        targetPin: c.toPin,
        side: "out",
      });
      tpB.crossPageRefs.push({
        conn: c,
        localKey: c.toKey,
        localIdx: c.toIdx,
        localTag: c.toTag,
        localPin: c.toPin,
        targetPage: pA,
        targetTag: c.fromTag,
        targetPin: c.fromPin,
        side: "in",
      });
    }
  }

  const coveredLines = connections.filter((c) => c.drawnOnSheets.size > 0 || !c.validEndpoints).length;
  const uncoveredLines = connections.filter((c) => c.validEndpoints && c.drawnOnSheets.size === 0).length;
  const routedLines = connections.filter((c) => c.routed).length;
  const unroutedLines = connections.length - routedLines;
  const brokenEndpointLines = connections.filter((c) => !c.validEndpoints).length;
  const overloadedPins = [...portWireMap.entries()]
    .filter(([, ws]) => ws.length > 2)
    .map(([pinId, ws]) => ({ pinId, count: ws.length }));

  const compliance = validateSchematicCompliance({
    devices,
    byKey,
    connections,
    motorGroups,
    plcModules,
    terminalStrips,
    topologyPages,
    controlBranches,
  });

  return {
    locationCode,
    devices,
    byKey,
    connections,
    potentials,
    networkConns,
    nets,
    powerDevices,
    powerConns,
    motorGroups,
    mainFeeders,
    controlBranches,
    tracedRungs,
    plcModules,
    terminalStrips,
    topologyPages,
    sheets,
    deviceRefs,
    compliance,
    audit: {
      totalDevices: devices.length,
      totalLines: connections.length,
      coveredLines,
      uncoveredLines,
      routedLines,
      unroutedLines,
      brokenEndpointLines,
      overloadedPins,
      coverageOk: uncoveredLines === 0 && brokenEndpointLines === 0,
    },
  };
}

export function syncEquipotentialWireNo(p, lineId, newWireNo) {
  const lines = p?.lines || [];
  const targetLine = lines.find((l) => l.id === lineId);
  if (!targetLine || !newWireNo) return { project: p, updatedCount: 0 };

  const parent = new Map();
  const find = (x) => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r);
    let cur = x;
    while (cur !== r) {
      const nxt = parent.get(cur);
      parent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const l of lines) {
    if (!l?.a || !l?.b) continue;
    union(`${l.a.key}:${l.a.i}`, `${l.b.key}:${l.b.i}`);
  }

  const targetRoot = find(`${targetLine.a?.key}:${targetLine.a?.i}`);
  let updatedCount = 0;
  const nextLines = lines.map((l) => {
    if (!l?.a) return l;
    if (find(`${l.a.key}:${l.a.i}`) === targetRoot) {
      if (l.wireNo !== newWireNo) updatedCount++;
      return { ...l, wireNo: newWireNo };
    }
    return l;
  });

  return {
    project: { ...p, lines: nextLines },
    updatedCount,
  };
}

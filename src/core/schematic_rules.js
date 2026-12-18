/**
 * GB/T 5094 (=+-), GB/T 4728, GB 14048 domain rules and automated schematic compliance auditor.
 */

export const HIGH_LEVEL_CODES = {
  DY: "电源配电",
  DJ: "电机主回路",
  KZ: "控制回路",
  PLC: "PLC及I/O",
  XT: "端子排",
  NET: "通信与以太网",
  TP: "全柜拓扑",
};

export const DEFAULT_POTENTIALS = [
  { id: "pot-l1", name: "L1", label: "AC380V L1相", color: "#e5b80b", role: "l1", gauge: "2.5 mm²", builtin: true },
  { id: "pot-l2", name: "L2", label: "AC380V L2相", color: "#009944", role: "l2", gauge: "2.5 mm²", builtin: true },
  { id: "pot-l3", name: "L3", label: "AC380V L3相", color: "#d51e26", role: "l3", gauge: "2.5 mm²", builtin: true },
  { id: "pot-n", name: "N", label: "AC220V 中性线", color: "#0284c7", role: "neutral", gauge: "1.5 mm²", builtin: true },
  { id: "pot-pe", name: "PE", label: "保护接地铜排", color: "#008545", role: "earth", gauge: "2.5 mm²", builtin: true },
  { id: "pot-24p", name: "+24V", label: "DC24V 正极母线", color: "#1541b5", role: "plus", gauge: "1.0 mm²", builtin: true },
  { id: "pot-0v", name: "0V", label: "DC24V 负极(M)", color: "#265ec3", role: "zero", gauge: "1.0 mm²", builtin: true },
  { id: "pot-eth", name: "ETH", label: "PROFINET 以太网", color: "#10b981", role: "eth", gauge: "Cat5e 网线", builtin: true },
  { id: "pot-485", name: "RS485", label: "Modbus RS485", color: "#7c3aed", role: "comm", gauge: "RVVP 2×0.5", builtin: true },
];

export const TERMINAL_MODEL = {
  relay_contact_groups: {
    NC: { common: "x1", contact: "x2", pattern: "11-12,21-22,31-32,41-42" },
    NO: { common: "x3", contact: "x4", pattern: "13-14,23-24,33-34,43-44" },
    CO: { common: "x1", nc: "x2", no: "x4", pattern: "11-12-14,21-22-24" },
  },
  coil: { plus: "A1", minus: "A2" },
  thermal_relay: {
    nc_protect: ["95", "96"],
    no_alarm: ["97", "98"],
    main_in: ["1/L1", "3/L2", "5/L3"],
    main_out: ["2/T1", "4/T2", "6/T3"],
  },
  main_switch: { in: ["1", "3", "5"], out: ["2", "4", "6"] },
  button: { NO: ["13", "14"], NC: ["11", "12"] },
};

export const DEVICE_KNOWLEDGE = {
  RXM2LB2BD: {
    type: "intermediate_relay",
    brand: "Schneider",
    coil_voltage: "DC24V",
    contact_groups: 2,
    contact_form: "2CO",
    terminals: ["A1", "A2", "11", "12", "14", "21", "22", "24"],
    socket: "RXZE1M2C",
    safety_rated: false,
  },
  LC1D: {
    type: "contactor",
    brand: "Schneider",
    main_in: ["1/L1", "3/L2", "5/L3"],
    main_out: ["2/T1", "4/T2", "6/T3"],
    aux_no: ["13", "14"],
    aux_nc: ["21", "22"],
    coil: ["A1", "A2"],
  },
  LRD: {
    type: "thermal_relay",
    brand: "Schneider",
    main_in: ["1/L1", "3/L2", "5/L3"],
    main_out: ["2/T1", "4/T2", "6/T3"],
    nc_protect: ["95", "96"],
    no_alarm: ["97", "98"],
  },
  "S7-200SMART_SR": {
    type: "plc",
    brand: "Siemens",
    power: "AC85-264V L1/N",
    di: { addr_base: 8, notation: "octal", common: ["1M", "2M"] },
    do: { type: "relay", addr_base: 8, common: ["1L", "2L", "3L"] },
  },
  "S7-200SMART_ST": {
    type: "plc",
    brand: "Siemens",
    power: "DC24V L+/M",
    do: { type: "transistor_source_PNP", common_out: ["1L+", "2L+"], common_in: ["1M", "2M"] },
  },
  ATV320: {
    type: "vfd",
    brand: "Schneider",
    power_in: ["L1/R", "L2/S", "L3/T"],
    power_out: ["U/T1", "V/T2", "W/T3"],
    logic_in: ["LI1", "LI2", "LI3", "LI4", "LI5", "LI6"],
    analog_in: ["AI1:0-10V", "AI2:4-20mA"],
    relay_out: ["R1", "R2"],
    internal_24v: ["+24", "COM"],
    params: { tcc: "2C", Cd1: "tEr", Fr1: "AI1", rrs: "LI2" },
  },
  ATS22: {
    type: "softstarter",
    brand: "Schneider",
    internal_bypass: true,
    power_in: ["1/L1", "3/L2", "5/L3"],
    power_out: ["2/T1", "4/T2", "6/T3"],
    control_power: ["CL1", "CL2"],
    logic_in: ["LI1", "LI2"],
    relay_out: ["R1", "R2"],
  },
};

export const STANDARD_CIRCUIT_SPECS = {
  self_lock: {
    id: "self_lock",
    title: "自锁（起保停）控制回路",
    pageCode: "=KZ+EC00/3.1",
    funcDesc:
      "按下启动按钮 SB2(13-14)，KM 线圈(A1-A2)得电，主触点闭合电机运行，同时 KM 辅助常开 13-14 闭合并与 SB2 并联实现自锁；按下停止按钮 SB1(11-12 NC)或热继电器过载断开 FR(95-96 NC)时，KM 失电停机。",
  },
  reversing: {
    id: "reversing",
    title: "正反转（双重互锁）控制回路",
    pageCode: "=KZ+EC00/3.2",
    funcDesc:
      "SB2 控制正转接触器 KMF，SB3 控制反转接触器 KMR（主回路换相）。KMR(21-22 NC)与 KMF(21-22 NC)交叉串入对方线圈实现电气互锁，并配机械联锁防止相间短路；公共支路串联 SB1(11-12) 与过载保护 FR(95-96)。",
  },
  plc_smart: {
    id: "plc_smart",
    title: "西门子 S7-200 SMART PLC 控制回路",
    pageCode: "=PLC+EC00/4.1",
    funcDesc:
      "AC220V 经 QF 进开关电源输出 DC24V；DI 采用八进制编址(I0.0-I0.3，公共端 1M→0V，停止按钮建议 NC 接法断线即停)；DO 输出 Q0.0 驱动中间继电器 RXM2LB2BD(KA1，直流线圈并联续流二极管)，再由 KA1 常开 11-14 控制 KM1 线圈。",
  },
  vfd_atv320: {
    id: "vfd_atv320",
    title: "施耐德 ATV320 变频控制回路",
    pageCode: "=DJ+EC00/2.1",
    funcDesc:
      "三相电源经 QF/KM1 接入变频器进线端 L1/R、L2/S、L3/T（严禁接至 U/V/W），U/T1-W/T3 接电机且 PE 独立接地；两线制端子控制(tcc=2C, Cd1=tEr, rrs=LI2)，采用内部 +24V/COM，AI1 屏蔽双绞单端接地，R1 故障接点串入上游保护。",
  },
  softstarter_ats22: {
    id: "softstarter_ats22",
    title: "施耐德 ATS22 软启动控制回路",
    pageCode: "=DJ+EC00/2.2",
    funcDesc:
      "QF 经上游隔离接触器 KM1 接入 ATS22 1/L1-5/L3，2/T1-6/T3 接电机；ATS22 内置旁路接触器，严禁在输出侧并联外部旁路。CL1/CL2 接控制电源，LI1/LI2 启停，R1 故障跳闸使 KM1 断开；启动先合 KM1 后给 LI1，停机先停软启再分 KM1。",
  },
};

export function classifyHighLevel(dev) {
  const cat = dev?.cat || "";
  const tag = String(dev?.tag || "").toUpperCase();
  if (dev?.kind === "terminal" || cat === "端子" || tag.startsWith("XT") || tag.startsWith("XB")) return "XT";
  if (cat === "PLC" || cat === "触摸屏" || tag.startsWith("PLC") || tag.startsWith("HMI")) return "PLC";
  if (["断路器", "熔断器", "浪涌保护", "电源", "变压器", "互感器", "汇流排"].includes(cat)) return "DY";
  if (["接触器", "热继电器", "变频器", "软启动器", "伺服步进"].includes(cat)) return "DJ";
  return "KZ";
}

export function formatDeviceDesignation(dev, locationCode = "EC00") {
  const hl = dev?.highLevel || classifyHighLevel(dev);
  const loc = String(locationCode || "EC00").replace(/^\+/, "");
  const cleanTag = String(dev?.tag || "K?").replace(/^-+/, "");
  return `=${hl}+${loc}-${cleanTag}`;
}

function isCoilCategory(dev) {
  return ["接触器", "继电器", "时间继电器"].includes(dev?.cat || "");
}

function isPowerRole(role) {
  return ["power", "l1", "l2", "l3"].includes(role || "");
}

export function validateSchematicCompliance(model) {
  const devices = model?.devices || [];
  const byKey = model?.byKey || new Map();
  const connections = model?.connections || [];
  const issues = [];
  const toBeCalibrated = [];

  // G1: Unnumbered devices ("?" or empty tag)
  const badTags = devices.filter((d) => !d.tag || d.tag.includes("?"));
  for (const d of badTags) {
    issues.push({
      level: "error",
      code: "G1",
      title: `未编号设备 (${d.tag || "空"})`,
      detail: `器件 ${d.model || d.name} 缺少有效位号，请在属性中规范命名（如 -KM1、-KA1）。`,
      deviceKey: d.key,
    });
  }

  // G2: Dangling interrupts / broken endpoints
  const brokenConns = connections.filter((c) => !c.validEndpoints);
  for (const c of brokenConns) {
    issues.push({
      level: "error",
      code: "G2",
      title: `悬空连接 / 无效端点 (${c.wireNo})`,
      detail: `导线 ${c.wireNo} (${c.fromTag}/${c.fromPin} → ${c.toTag}/${c.toPin}) 存在缺失端点或孤立引用。`,
      lineId: c.id,
    });
  }

  // G3: Duplicate device designations
  const tagMap = new Map();
  for (const d of devices) {
    const t = String(d.tag || "").trim();
    if (!t || t.includes("?")) continue;
    if (!tagMap.has(t)) tagMap.set(t, []);
    tagMap.get(t).push(d);
  }
  const dupTags = [...tagMap.entries()].filter(([, list]) => list.length > 1);
  for (const [t, list] of dupTags) {
    issues.push({
      level: "error",
      code: "G3",
      title: `设备位号重复 (-${t})`,
      detail: `项目内存在 ${list.length} 个相同位号 ${t}，违反 GB/T 5094 项目内主标识唯一性要求。`,
      deviceKey: list[0]?.key,
    });
  }

  // G4: Unconnected required coil pins (A1/A2) on coil devices
  let unconnectedCoilPins = 0;
  for (const d of devices) {
    if (!isCoilCategory(d)) continue;
    const a1 = d.ports.find((pt) => /^A1$/i.test(pt.name));
    const a2 = d.ports.find((pt) => /^A2$/i.test(pt.name));
    const hasCoilWire = (a1?.wires?.length || 0) > 0 || (a2?.wires?.length || 0) > 0;
    // Flag when partially wired or coil device has wires elsewhere (Aux contacts) without coil power
    const totalWires = d.ports.reduce((s, pt) => s + pt.wires.length, 0);
    if ((a1 || a2) && (hasCoilWire || totalWires > 0)) {
      if (a1 && a1.wires.length === 0) {
        unconnectedCoilPins++;
        issues.push({
          level: "error",
          code: "G4",
          title: `线圈引脚未接 (${d.tag}/A1)`,
          detail: `${d.fullTag || d.tag} 的线圈端 A1 处于悬空状态，所有线圈引脚 A1/A2 必须成对闭环连接。`,
          deviceKey: d.key,
        });
      }
      if (a2 && a2.wires.length === 0) {
        unconnectedCoilPins++;
        issues.push({
          level: "error",
          code: "G4",
          title: `线圈引脚未接 (${d.tag}/A2)`,
          detail: `${d.fullTag || d.tag} 的线圈端 A2 处于悬空状态，所有线圈引脚 A1/A2 必须成对闭环连接。`,
          deviceKey: d.key,
        });
      }
    }
  }

  // G5: Forbidden wiring rules from Chapter 5.3 & Chapter 6
  let g5Violations = 0;

  for (const c of connections) {
    const devA = byKey.get(c.fromKey);
    const devB = byKey.get(c.toKey);
    if (!devA || !devB) continue;

    // Rule 5.3.1: Thermal relay 97-98 (NO) misused in coil protection circuit instead of 95-96 (NC)
    const pairCheckFR = [
      [devA, c.fromPin, devB, c.toPin],
      [devB, c.toPin, devA, c.fromPin],
    ];
    for (const [frDev, frPin, otherDev, otherPin] of pairCheckFR) {
      const isFr = frDev.cat === "热继电器" || /^FR/i.test(frDev.tag);
      const isNoAlarmPin = /^(97|98)\b/.test(frPin);
      const isCoilTarget = isCoilCategory(otherDev) && /^A[12]$/i.test(otherPin);
      if (isFr && isNoAlarmPin && isCoilTarget) {
        g5Violations++;
        issues.push({
          level: "error",
          code: "G5-FR",
          title: `热继电器过载触点误用 (${frDev.tag}/${frPin} → ${otherDev.tag}/${otherPin})`,
          detail: `过载保护必须使用 FR 95-96 (NC) 串入接触器线圈回路，严禁误用 97-98 (NO 报警触点)！`,
          deviceKey: frDev.key,
          lineId: c.id,
        });
      }
    }

    // Rule 5.3.2: VFD power input connected to U/V/W output terminals
    for (const [vfdDev, vfdPin, srcDev] of [
      [devA, c.fromPin, devB],
      [devB, c.toPin, devA],
    ]) {
      const isVfd = vfdDev.cat === "变频器" || /^UF/i.test(vfdDev.tag) || /ATV/i.test(vfdDev.model);
      const isOutTerminal = /^(U|V|W|U\/T1|V\/T2|W\/T3|T1|T2|T3)$/i.test(vfdPin.trim());
      const srcIsSupply =
        ["断路器", "熔断器", "电源", "汇流排", "接触器"].includes(srcDev.cat) || isPowerRole(c.role);
      // Allow VFD -> motor or contactor if motor tag, flag explicit supply/breaker/L1-L3 feeding U/V/W
      const isSupplyFeed =
        ["断路器", "熔断器", "汇流排", "电源"].includes(srcDev.cat) ||
        ["l1", "l2", "l3"].includes(c.role);
      if (isVfd && isOutTerminal && (isSupplyFeed || (srcIsSupply && /^QF|^QS/i.test(srcDev.tag)))) {
        g5Violations++;
        issues.push({
          level: "error",
          code: "G5-VFD",
          title: `变频器电源反接至输出端 (${srcDev.tag} → ${vfdDev.tag}/${vfdPin})`,
          detail: `电源进线必须接至 L1/R、L2/S、L3/T，严禁接入输出端 U/V/W（会导致炸机）！`,
          deviceKey: vfdDev.key,
          lineId: c.id,
        });
      }
    }

    // Rule 5.3.5 / 1.5: Mixing PE and N
    const touchesPePin = /\bPE\b/i.test(c.fromPin) || /\bPE\b/i.test(c.toPin);
    const touchesNPin = /^N$/i.test(c.fromPin.trim()) || /^N$/i.test(c.toPin.trim());
    if (
      (c.role === "earth" && touchesNPin) ||
      (c.role === "neutral" && touchesPePin) ||
      (touchesPePin && touchesNPin)
    ) {
      g5Violations++;
      issues.push({
        level: "error",
        code: "G5-PEN",
        title: `PE 与 N 线混接 (${c.wireNo}: ${c.fromTag}/${c.fromPin} ↔ ${c.toTag}/${c.toPin})`,
        detail: `保护接地 PE（黄绿双色）与中性线 N（浅蓝）必须严格分开，严禁混用！`,
        lineId: c.id,
      });
    }

    // Warning: PLC DO directly driving Contactor coil without intermediate KA
    for (const [plcDev, plcPin, kmDev, kmPin] of [
      [devA, c.fromPin, devB, c.toPin],
      [devB, c.toPin, devA, c.fromPin],
    ]) {
      const isPlc = plcDev.cat === "PLC";
      const isDoPin = /^(Q\d|DO|1L|2L)/i.test(plcPin);
      const isKmCoil = kmDev.cat === "接触器" && /^A[12]$/i.test(kmPin);
      if (isPlc && isDoPin && isKmCoil) {
        issues.push({
          level: "warn",
          code: "WARN-PLC-DO",
          title: `PLC 输出直驱接触器线圈 (${plcDev.tag}/${plcPin} → ${kmDev.tag}/${kmPin})`,
          detail: `建议 PLC DO 经中间继电器 KA (如 RXM2LB2BD) 放大驱动接触器，直流感性线圈需并联续流二极管。`,
          deviceKey: plcDev.key,
          lineId: c.id,
        });
      }
    }

    // Warning: E-Stop / Safety device wired directly to standard non-safety relay
    for (const [safeDev, otherDev] of [
      [devA, devB],
      [devB, devA],
    ]) {
      const isEmergency = /急停|E-?STOP|安全门|光幕/i.test(`${safeDev.name} ${safeDev.tag}`);
      const isNormalRelay =
        ["继电器", "接触器"].includes(otherDev.cat) &&
        !/XPS|3SK|PNOZ|安全/i.test(`${otherDev.model} ${otherDev.name}`);
      if (isEmergency && isNormalRelay) {
        issues.push({
          level: "warn",
          code: "WARN-SAFETY",
          title: `安全回路器件直连普通继电器 (${safeDev.tag} → ${otherDev.tag})`,
          detail: `急停/安全回路禁止用普通中间继电器逻辑替代，请选用安全继电器（如 Preventa XPS / 西门子 3SK）或安全 PLC。`,
          deviceKey: safeDev.key,
          lineId: c.id,
        });
      }
    }
  }

  // Rule 5.3.3: ATS22 external parallel bypass contactor detection
  const softStarters = devices.filter((d) => d.cat === "软启动器" || /ATS22/i.test(d.model));
  for (const ss of softStarters) {
    const ssNeighbors = new Set();
    for (const pt of ss.ports) {
      for (const w of pt.wires) {
        const nb = w.fromKey === ss.key ? w.toKey : w.fromKey;
        ssNeighbors.add(nb);
      }
    }
    for (const nbKey of ssNeighbors) {
      const nb = byKey.get(nbKey);
      if (!nb || nb.cat !== "接触器") continue;
      // Check if contactor shares wires with both input side (L/1/3/5) and output side (T/2/4/6) of ATS22
      const connectsInput = ss.ports.some(
        (pt) =>
          /(L1|L2|L3|1\/L1|3\/L2|5\/L3|^1$|^3$|^5$)/i.test(pt.name) &&
          pt.wires.some((w) => w.fromKey === nb.key || w.toKey === nb.key),
      );
      const connectsOutput = ss.ports.some(
        (pt) =>
          /(T1|T2|T3|U|V|W|2\/T1|4\/T2|6\/T3|^2$|^4$|^6$)/i.test(pt.name) &&
          pt.wires.some((w) => w.fromKey === nb.key || w.toKey === nb.key),
      );
      if (connectsInput && connectsOutput) {
        g5Violations++;
        issues.push({
          level: "error",
          code: "G5-ATS",
          title: `软启动器外接并联旁路 (${ss.tag} ∥ ${nb.tag})`,
          detail: `ATS22 内置旁路接触器，禁止在输入/输出侧外接并联旁路接触器（会损坏晶闸管并失去保护）。`,
          deviceKey: ss.key,
        });
      }
    }
  }

  // Calibration placeholders ([整定] parameters that must not be fabricated)
  const frDevs = devices.filter((d) => d.cat === "热继电器" && !d.raw?.elecParams?.tripCurrent);
  if (frDevs.length) {
    toBeCalibrated.push(
      `<待整定:FR整定电流> ${frDevs.map((d) => d.tag).join("/")} 需按电机额定电流 ×(0.95~1.05) 核定整定值`,
    );
  }
  const vfdDevs = devices.filter((d) => d.cat === "变频器");
  if (vfdDevs.length) {
    toBeCalibrated.push(
      `<待整定:变频参数> ${vfdDevs.map((d) => d.tag).join("/")} 需确认宏命令/给定源(tcc/Cd1/Fr1/rrs)与通讯站号`,
    );
  }
  const ssDevs = softStarters;
  if (ssDevs.length) {
    toBeCalibrated.push(
      `<待整定:软启参数> ${ssDevs.map((d) => d.tag).join("/")} 需核对 CL1/CL2 控制电压及 R1/R2 故障触点 NO/NC 逻辑`,
    );
  }
  const plcDevs = devices.filter((d) => d.cat === "PLC");
  if (plcDevs.length) {
    toBeCalibrated.push(
      `<待整定:PLC与24V容量> ${plcDevs.map((d) => d.tag).join("/")} 需核定现场 I/O 地址表、DI 极性(PNP/NPN)及 24V 电源余量(×1.2)`,
    );
  }

  const gates = [
    {
      id: "G1",
      name: "未编号设备 (?)",
      passed: badTags.length === 0,
      count: badTags.length,
      detail: badTags.length ? `${badTags.length} 个未编号器件` : "全部已编号",
    },
    {
      id: "G2",
      name: "悬空中断点/断线",
      passed: brokenConns.length === 0,
      count: brokenConns.length,
      detail: brokenConns.length ? `${brokenConns.length} 条端点异常` : "端点完整",
    },
    {
      id: "G3",
      name: "设备位号唯一性",
      passed: dupTags.length === 0,
      count: dupTags.length,
      detail: dupTags.length ? `${dupTags.length} 组重号` : "唯一无重复",
    },
    {
      id: "G4",
      name: "线圈/触点未接引脚",
      passed: unconnectedCoilPins === 0,
      count: unconnectedCoilPins,
      detail: unconnectedCoilPins ? `${unconnectedCoilPins} 处线圈脚悬空` : "线圈回路闭合",
    },
    {
      id: "G5",
      name: "红线禁用项校验",
      passed: g5Violations === 0,
      count: g5Violations,
      detail: g5Violations ? `${g5Violations} 项红线违规` : "通过红线安检",
    },
  ];

  return {
    gates,
    issues,
    toBeCalibrated,
    allGatesPassed: gates.every((g) => g.passed),
    errorCount: issues.filter((i) => i.level === "error").length,
    warnCount: issues.filter((i) => i.level === "warn").length,
  };
}

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const COMP_DIR = path.join(ROOT, "元器件库");

const r1 = (n) => Math.round(n * 10) / 10;

// Helper builders for accurate industrial terminal layouts (origin = bottom-left, x right, y up)
function rowPins(names, x0, x1, y, dir, z = 40) {
  if (names.length === 1) return [[names[0], r1((x0 + x1) / 2), r1(y), dir, z]];
  const step = (x1 - x0) / (names.length - 1);
  return names.map((n, i) => [n, r1(x0 + i * step), r1(y), dir, z]);
}

function mcbPins(poles, w, h, z = 44) {
  const step = w / poles;
  const topNames = ["1", "3", "5", "7"];
  const botNames = ["2", "4", "6", "8"];
  const pins = [];
  for (let i = 0; i < poles; i++) {
    const cx = r1((i + 0.5) * step);
    pins.push([topNames[i], cx, r1(h - 7), "上", z]);
    pins.push([botNames[i], cx, 7, "下", z]);
  }
  return pins;
}

function contactorPins(w, h, poles = 3, hasNo = true, z = 46) {
  const top = poles === 3 ? ["1/L1", "3/L2", "5/L3"] : ["1/L1", "3/L2", "5/L3", "7/L4"];
  const bot = poles === 3 ? ["2/T1", "4/T2", "6/T3"] : ["2/T1", "4/T2", "6/T3", "8/T4"];
  if (hasNo) {
    top.push("13NO", "A1");
    bot.push("14NO", "A2");
  } else {
    top.push("A1");
    bot.push("A2");
  }
  return [
    ...rowPins(top, 7, w - 7, h - 7, "上", z),
    ...rowPins(bot, 7, w - 7, 7, "下", z),
  ];
}

function thermalRelayPins(w, h, z = 44) {
  return [
    ...rowPins(["1/L1", "3/L2", "5/L3"], 8, w - 8, h - 6, "上", z),
    ...rowPins(["2/T1", "4/T2", "6/T3", "95", "96", "97", "98"], 6, w - 6, 7, "下", z),
  ];
}

function psuRailPins(w, h, z = 48) {
  return [
    ...rowPins(["+V1", "+V2", "-V1", "-V2"], 8, w - 8, h - 7, "上", z),
    ...rowPins(["PE", "N", "L"], 8, w - 8, 7, "下", z),
  ];
}

function psuFlatPins(w, h, z = 18) {
  return rowPins(["L", "N", "PE", "-V", "-V", "+V", "+V"], 8, w - 8, 7, "下", z);
}

function terminalBlockPins(count, w, h, z = 28) {
  const pitch = w / count;
  const pins = [];
  for (let i = 0; i < count; i++) {
    const cx = r1((i + 0.5) * pitch);
    pins.push([`上${i + 1}`, cx, r1(h - 5.5), "上", z]);
    pins.push([`下${i + 1}`, cx, 5.5, "下", z]);
  }
  return pins;
}

function busbarPins(holes, w, h, prefix = "", z = 16) {
  return rowPins(
    Array.from({ length: holes }, (_, i) => `${prefix}${i + 1}`),
    8,
    w - 8,
    h / 2,
    "上",
    z,
  );
}

function vfdPins(w, h, threePhase = true, z = 45) {
  const top = threePhase ? ["R/L1", "S/L2", "T/L3"] : ["L1", "L2/N", "PE"];
  const bot = ["U", "V", "W", "PE", "DI1", "DI2", "COM", "AI1", "GND", "24V"];
  return [
    ...rowPins(top, 14, w * 0.48, 18, "下", z),
    ...rowPins(["U", "V", "W"], w * 0.55, w - 14, 18, "下", z),
    ...rowPins(["DI1", "DI2", "DI3", "COM", "+24V", "AI1", "GND", "AO1"], 14, w - 14, 8, "下", z + 10),
  ];
}

function servoPins(w, h, z = 50) {
  return [
    ...rowPins(["L1", "L2", "L3", "P+", "C", "U", "V", "W", "PE"], 7, w - 7, 8, "下", z),
    ...rowPins(["CN1:DI", "CN1:DO", "CN2:ENC"], 8, w - 8, h * 0.36, "下", z + 16),
  ];
}

function relaySocketPins(poles, w, h, z = 24) {
  if (poles === 2) {
    return [
      ...rowPins(["11", "21", "14", "24"], 5, w - 5, h - 6, "上", z),
      ...rowPins(["A1", "12", "22", "A2"], 5, w - 5, 6, "下", z),
    ];
  }
  return [
    ...rowPins(["11", "21", "31", "41", "14", "24", "34", "44"], 4, w - 4, h - 6, "上", z),
    ...rowPins(["A1", "12", "22", "32", "42", "A2"], 4, w - 4, 6, "下", z),
  ];
}

function plcSmartOr1200Pins(w, h, diCount, doCount, aiCount = 0, z = 42) {
  const top = ["L+", "M", "PE"];
  for (let i = 0; i < diCount; i++) top.push(`I0.${i}`);
  const bot = ["1L+", "1M"];
  for (let i = 0; i < doCount; i++) bot.push(`Q0.${i}`);
  for (let i = 0; i < aiCount; i++) bot.push(`AI${i}`);
  return [
    ...rowPins(top, 7, w - 7, h - 8, "上", z),
    ...rowPins(bot, 7, w - 7, 8, "下", z),
  ];
}

const catalog = {
  "01_PLC与模块": [
    {
      id: "SIE.6ES7212-1AE40-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7212-1AE40-0XB0",
      name: "CPU 1212C DC/DC/DC (8DI/6DO/2AI)",
      cat: "PLC",
      w: 90,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(90, 100, 8, 6, 2),
    },
    {
      id: "SIE.6ES7214-1AG40-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7214-1AG40-0XB0",
      name: "CPU 1214C DC/DC/DC (14DI/10DO/2AI)",
      cat: "PLC",
      w: 110,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(110, 100, 14, 10, 2),
    },
    {
      id: "SIE.6ES7215-1AG40-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7215-1AG40-0XB0",
      name: "CPU 1215C DC/DC/DC (双网口 14DI/10DO/2AI/2AO)",
      cat: "PLC",
      w: 130,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(130, 100, 14, 10, 4),
    },
    {
      id: "SIE.6ES7221-1BH32-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7221-1BH32-0XB0",
      name: "SM 1221 数字量输入 16×24VDC",
      cat: "PLC",
      w: 45,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(45, 100, 8, 8, 0),
    },
    {
      id: "SIE.6ES7222-1BH32-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7222-1BH32-0XB0",
      name: "SM 1222 数字量输出 16×24VDC",
      cat: "PLC",
      w: 45,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(45, 100, 8, 8, 0),
    },
    {
      id: "SIE.6ES7223-1BL32-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7223-1BL32-0XB0",
      name: "SM 1223 数字量混合 16DI/16DO",
      cat: "PLC",
      w: 70,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: plcSmartOr1200Pins(70, 100, 16, 16, 0),
    },
    {
      id: "SIE.6ES7231-4HF32-0XB0",
      brand: "西门子",
      seriesRaw: "S7-1200",
      model: "6ES7231-4HF32-0XB0",
      name: "SM 1231 模拟量输入 8×AI",
      cat: "PLC",
      w: 45,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1200 手册",
      pins: [
        ...rowPins(["L+", "M", "0+", "0-", "1+", "1-", "2+", "2-"], 5, 40, 92, "上", 42),
        ...rowPins(["3+", "3-", "4+", "4-", "5+", "5-", "6+", "6-"], 5, 40, 8, "下", 42),
      ],
    },
    {
      id: "SIE.6ES7511-1AK02-0AB0",
      brand: "西门子",
      seriesRaw: "S7-1500",
      model: "6ES7511-1AK02-0AB0",
      name: "CPU 1511-1 PN (带显示屏)",
      cat: "PLC",
      w: 35,
      h: 147,
      d: 129,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1500 手册",
      pins: [
        ...rowPins(["1L+", "1M", "P1R", "P1X"], 7, 28, 12, "下", 85),
      ],
    },
    {
      id: "SIE.6ES7521-1BL00-0AB0",
      brand: "西门子",
      seriesRaw: "S7-1500",
      model: "6ES7521-1BL00-0AB0",
      name: "S7-1500 DI 32×24VDC 模块",
      cat: "PLC",
      w: 35,
      h: 147,
      d: 129,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "西门子 S7-1500 手册",
      pins: [
        ...rowPins(["L+", "M", "DI0", "DI1", "DI2", "DI3"], 7, 28, 14, "下", 95),
      ],
    },
    {
      id: "MIT.FX5U-32MT-ES",
      brand: "三菱",
      seriesRaw: "FX5U",
      model: "FX5U-32MT/ES",
      name: "三菱 FX5U-32MT/ES PLC 主机 (16DI/16DO)",
      cat: "PLC",
      w: 150,
      h: 90,
      d: 83,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "三菱 MELSEC iQ-F 手册",
      pins: [
        ...rowPins(["L", "N", "PE", "S/S", "X0", "X1", "X2", "X3", "X4", "X5", "X6", "X7"], 8, 142, 82, "上", 45),
        ...rowPins(["24+", "0V", "COM0", "Y0", "Y1", "Y2", "Y3", "COM1", "Y4", "Y5", "Y6", "Y7"], 8, 142, 8, "下", 45),
      ],
    },
    {
      id: "MIT.FX5U-64MT-ES",
      brand: "三菱",
      seriesRaw: "FX5U",
      model: "FX5U-64MT/ES",
      name: "三菱 FX5U-64MT/ES PLC 主机 (32DI/32DO)",
      cat: "PLC",
      w: 220,
      h: 90,
      d: 83,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "三菱 MELSEC iQ-F 手册",
      pins: [
        ...rowPins(["L", "N", "PE", "S/S", "X0", "X1", "X2", "X3", "X4", "X5", "X6", "X7", "X10", "X11"], 8, 212, 82, "上", 45),
        ...rowPins(["24+", "0V", "COM0", "Y0", "Y1", "Y2", "Y3", "COM1", "Y4", "Y5", "Y6", "Y7", "Y10", "Y11"], 8, 212, 8, "下", 45),
      ],
    },
    {
      id: "INOV.Easy521-0808TN",
      brand: "汇川",
      seriesRaw: "Easy521",
      model: "Easy521-0808TN",
      name: "汇川 Easy521 紧凑型 EtherCAT PLC",
      cat: "PLC",
      w: 60,
      h: 100,
      d: 75,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "汇川 Easy 系列选型手册",
      pins: plcSmartOr1200Pins(60, 100, 8, 8, 0),
    },
    {
      id: "OMRON.CP1H-XA40DT-D",
      brand: "欧姆龙",
      seriesRaw: "CP1H",
      model: "CP1H-XA40DT-D",
      name: "欧姆龙 CP1H 40点 PLC (24DI/16DO/4AI/2AO)",
      cat: "PLC",
      w: 150,
      h: 90,
      d: 85,
      mount: "rail",
      pinSource: "标准模板(待复核)",
      source: "欧姆龙 CP1H 手册",
      pins: [
        ...rowPins(["24V", "0V", "COM", "00", "01", "02", "03", "04", "05", "06", "07"], 8, 142, 82, "上", 45),
        ...rowPins(["COM", "00", "01", "02", "03", "04", "05", "AD0+", "AD0-", "DA0"], 8, 142, 8, "下", 45),
      ],
    },
  ],

  "02_断路器与空开": [
    // Matching existing base.json IDs to enrich them with standard terminals!
    { id: "A9F18106", brand: "施耐德", seriesRaw: "Acti9", model: "A9F18106", name: "施耐德 iC65N 1P C6A 小型断路器", cat: "断路器", w: 18, h: 85, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 18, 85) },
    { id: "A9F18110", brand: "施耐德", seriesRaw: "Acti9", model: "A9F18110", name: "施耐德 iC65N 1P C10A 小型断路器", cat: "断路器", w: 18, h: 85, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 18, 85) },
    { id: "A9F18216", brand: "施耐德", seriesRaw: "Acti9", model: "A9F18216", name: "施耐德 iC65N 2P C16A 小型断路器", cat: "断路器", w: 36, h: 85, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(2, 36, 85) },
    { id: "SCH.A9F74116", brand: "施耐德", seriesRaw: "Acti9", model: "A9F74116", name: "施耐德 iC60N 1P C16A 小型断路器", cat: "断路器", w: 17.7, h: 93.9, d: 74.12, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 17.7, 93.9) },
    { id: "SCH.A9F74332", brand: "施耐德", seriesRaw: "Acti9", model: "A9F74332", name: "施耐德 iC60N 3P C32A 小型断路器", cat: "断路器", w: 54, h: 85, d: 78.5, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 54, 85) },
    { id: "SCH.A9F74463", brand: "施耐德", seriesRaw: "Acti9", model: "A9F74463", name: "施耐德 iC60N 4P C63A 小型断路器", cat: "断路器", w: 72, h: 85, d: 78.5, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(4, 72, 85) },
    { id: "SCH.GV2ME14", brand: "施耐德", seriesRaw: "TeSys GV2", model: "GV2ME14", name: "施耐德 GV2ME14 电机保护断路器 (6-10A)", cat: "断路器", w: 44.5, h: 89, d: 77.75, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 44.5, 89) },
    { id: "SCH.NSX100F-3P100", brand: "施耐德", seriesRaw: "Compact NSX", model: "NSX100F 3P 100A", name: "施耐德 NSX100F 3P 100A 塑壳断路器", cat: "断路器", w: 105, h: 161, d: 86, mount: "plate", pinSource: "标准模板(待复核)", pins: mcbPins(3, 105, 161, 40) },
    { id: "NXB-63 1P C10", brand: "正泰", seriesRaw: "NXB-63", model: "NXB-63 1P C10", name: "正泰 NXB-63 1P C10A 微型断路器", cat: "断路器", w: 18, h: 81, d: 78, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 18, 81) },
    { id: "NXB-63 2P C10", brand: "正泰", seriesRaw: "NXB-63", model: "NXB-63 2P C10", name: "正泰 NXB-63 2P C10A 微型断路器", cat: "断路器", w: 36, h: 81, d: 78, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(2, 36, 81) },
    { id: "CHINT.NXB-63-3P-C32", brand: "正泰", seriesRaw: "NXB-63", model: "NXB-63 3P C32", name: "正泰 NXB-63 3P C32A 微型断路器", cat: "断路器", w: 54, h: 81, d: 78, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 54, 81) },
    { id: "CHINT.NXM-125S-3300-100", brand: "正泰", seriesRaw: "NXM", model: "NXM-125S/3300 100A", name: "正泰 NXM-125S 3P 100A 塑壳断路器", cat: "断路器", w: 90, h: 155, d: 86, mount: "plate", pinSource: "标准模板(待复核)", pins: mcbPins(3, 90, 155, 38) },
    { id: "ABB.S201-C16", brand: "ABB", seriesRaw: "System pro M", model: "S201-C16", name: "ABB S201-C16 1P 16A 微型断路器", cat: "断路器", w: 17.5, h: 88, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 17.5, 88) },
    { id: "ABB.S202-C16", brand: "ABB", seriesRaw: "System pro M", model: "S202-C16", name: "ABB S202-C16 2P 16A 微型断路器", cat: "断路器", w: 35, h: 88, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(2, 35, 88) },
    { id: "ABB.S203-C32", brand: "ABB", seriesRaw: "System pro M", model: "S203-C32", name: "ABB S203-C32 3P 32A 微型断路器", cat: "断路器", w: 52.5, h: 88, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 52.5, 88) },
    { id: "SIE.5SY6116-7", brand: "西门子", seriesRaw: "5SY6", model: "5SY6116-7", name: "西门子 5SY6 1P C16A 小型断路器", cat: "断路器", w: 18, h: 90, d: 76, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(1, 18, 90) },
    { id: "SIE.5SY6332-7", brand: "西门子", seriesRaw: "5SY6", model: "5SY6332-7", name: "西门子 5SY6 3P C32A 小型断路器", cat: "断路器", w: 54, h: 90, d: 76, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 54, 90) },
    { id: "DELIXI.DZ47s-3P-C25", brand: "德力西", seriesRaw: "DZ47s", model: "DZ47s 3P C25", name: "德力西 DZ47s 3P C25A 微型断路器", cat: "断路器", w: 54, h: 80, d: 75, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 54, 80) },
  ],

  "03_接触器与热继": [
    { id: "LC1D09BD", brand: "施耐德", seriesRaw: "TeSys D", model: "LC1D09BD", name: "施耐德 LC1D09BD 交流接触器 9A 24VDC", cat: "接触器", w: 45, h: 77, d: 84, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 77) },
    { id: "SCH.LC1D18BD", brand: "施耐德", seriesRaw: "TeSys D", model: "LC1D18BD", name: "施耐德 LC1D18BD 交流接触器 18A 24VDC", cat: "接触器", w: 45, h: 77, d: 95, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 77) },
    { id: "SCH.LC1D25M7C", brand: "施耐德", seriesRaw: "TeSys D", model: "LC1D25M7C", name: "施耐德 LC1D25M7C 交流接触器 25A 220VAC", cat: "接触器", w: 45, h: 85, d: 92, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 85) },
    { id: "SCH.LC1D38M7C", brand: "施耐德", seriesRaw: "TeSys D", model: "LC1D38M7C", name: "施耐德 LC1D38M7C 交流接触器 38A 220VAC", cat: "接触器", w: 45, h: 85, d: 92, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 85) },
    { id: "SCH.LC1D50AM7C", brand: "施耐德", seriesRaw: "TeSys D", model: "LC1D50AM7C", name: "施耐德 LC1D50A 交流接触器 50A 220VAC", cat: "接触器", w: 55, h: 122, d: 120, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(55, 122) },
    { id: "SCH.LRD08", brand: "施耐德", seriesRaw: "TeSys LRD", model: "LRD08", name: "施耐德 LRD08 热过载继电器 (2.5-4A)", cat: "热继电器", w: 44.9, h: 64.85, d: 70.55, mount: "rail", pinSource: "标准模板(待复核)", pins: thermalRelayPins(44.9, 64.85) },
    { id: "SCH.LRD16", brand: "施耐德", seriesRaw: "TeSys LRD", model: "LRD16", name: "施耐德 LRD16 热过载继电器 (9-13A)", cat: "热继电器", w: 44.9, h: 64.85, d: 70.55, mount: "rail", pinSource: "标准模板(待复核)", pins: thermalRelayPins(44.9, 64.85) },
    { id: "SCH.LRD22", brand: "施耐德", seriesRaw: "TeSys LRD", model: "LRD22", name: "施耐德 LRD22 热过载继电器 (16-24A)", cat: "热继电器", w: 44.9, h: 64.85, d: 70.55, mount: "rail", pinSource: "标准模板(待复核)", pins: thermalRelayPins(44.9, 64.85) },
    { id: "NXC-09", brand: "正泰", seriesRaw: "NXC", model: "NXC-09", name: "正泰 NXC-09 交流接触器 9A", cat: "接触器", w: 45.5, h: 75, d: 90, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45.5, 75) },
    { id: "NXC-18", brand: "正泰", seriesRaw: "NXC", model: "NXC-18", name: "正泰 NXC-18 交流接触器 18A", cat: "接触器", w: 45.5, h: 75, d: 90, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45.5, 75) },
    { id: "NXC-25", brand: "正泰", seriesRaw: "NXC", model: "NXC-25", name: "正泰 NXC-25 交流接触器 25A", cat: "接触器", w: 56.5, h: 87, d: 95, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(56.5, 87) },
    { id: "NXC-38", brand: "正泰", seriesRaw: "NXC", model: "NXC-38", name: "正泰 NXC-38 交流接触器 38A", cat: "接触器", w: 56.5, h: 87, d: 95, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(56.5, 87) },
    { id: "CHINT.NXR-25-18", brand: "正泰", seriesRaw: "NXR", model: "NXR-25 12-18A", name: "正泰 NXR-25 热过载继电器 (12-18A)", cat: "热继电器", w: 45, h: 67, d: 72, mount: "rail", pinSource: "标准模板(待复核)", pins: thermalRelayPins(45, 67) },
    { id: "SIE.3RT2016-1BB41", brand: "西门子", seriesRaw: "SIRIUS 3RT2", model: "3RT2016-1BB41", name: "西门子 3RT2016 交流接触器 9A 24VDC", cat: "接触器", w: 45, h: 57.5, d: 73, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 57.5) },
    { id: "ABB.AF16-30-10-13", brand: "ABB", seriesRaw: "AF", model: "AF16-30-10-13", name: "ABB AF16 宽压线圈接触器 18A", cat: "接触器", w: 45, h: 86, d: 77, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(45, 86) },
    { id: "DELIXI.CJX2s-1810", brand: "德力西", seriesRaw: "CJX2s", model: "CJX2s-1810", name: "德力西 CJX2s-1810 交流接触器 18A", cat: "接触器", w: 47, h: 76, d: 88, mount: "rail", pinSource: "标准模板(待复核)", pins: contactorPins(47, 76) },
  ],

  "04_继电器与底座": [
    { id: "OMRON.MY2N-GS-24DC", brand: "欧姆龙", seriesRaw: "MY-GS", model: "MY2N-GS 24VDC+PYF08A", name: "欧姆龙 MY2N-GS 2组中间继电器含底座 (24VDC)", cat: "继电器", w: 23, h: 72, d: 63, mount: "rail", pinSource: "标准模板(待复核)", source: "欧姆龙 MY-GS 样本", pins: relaySocketPins(2, 23, 72) },
    { id: "OMRON.MY4N-GS-24DC", brand: "欧姆龙", seriesRaw: "MY-GS", model: "MY4N-GS 24VDC+PYF14A", name: "欧姆龙 MY4N-GS 4组中间继电器含底座 (24VDC)", cat: "继电器", w: 30, h: 75, d: 63, mount: "rail", pinSource: "标准模板(待复核)", source: "欧姆龙 MY-GS 样本", pins: relaySocketPins(4, 30, 75) },
    { id: "OMRON.G2R-1-SN-24DC", brand: "欧姆龙", seriesRaw: "G2R", model: "G2R-1-SN 24VDC+P2RF-05", name: "欧姆龙 G2R 单组窄型继电器含底座 (10A)", cat: "继电器", w: 16, h: 79, d: 61, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["11", "14"], 4, 12, 73, "上", 24), ...rowPins(["A1", "12", "A2"], 3, 13, 6, "下", 24)] },
    { id: "SCH.RXM2AB2BD", brand: "施耐德", seriesRaw: "RXM", model: "RXM2AB2BD", name: "施耐德 RXM2 2组中间继电器 (24VDC)", cat: "继电器", w: 27, h: 78, d: 64, mount: "rail", pinSource: "标准模板(待复核)", pins: relaySocketPins(2, 27, 78) },
    { id: "SCH.RXM4AB2BD", brand: "施耐德", seriesRaw: "RXM", model: "RXM4AB2BD", name: "施耐德 RXM4 4组中间继电器 (24VDC)", cat: "继电器", w: 27, h: 78, d: 64, mount: "rail", pinSource: "标准模板(待复核)", pins: relaySocketPins(4, 27, 78) },
    { id: "CHINT.NXJ-2Z-24DC", brand: "正泰", seriesRaw: "NXJ", model: "NXJ/2Z 24VDC+CZS08A", name: "正泰 NXJ 2组中间继电器含底座", cat: "继电器", w: 23, h: 72, d: 61, mount: "rail", pinSource: "标准模板(待复核)", pins: relaySocketPins(2, 23, 72) },
    { id: "PHOENIX.PLC-RSC-24DC-21", brand: "菲尼克斯", seriesRaw: "PLC-INTERFACE", model: "PLC-RSC-24DC/21", name: "菲尼克斯 6.2mm 超薄继电器模块 24VDC", cat: "继电器", w: 6.2, h: 80, d: 94, mount: "rail", pinSource: "标准模板(待复核)", source: "Phoenix PLC-RSC 手册", pins: [...rowPins(["11", "14"], 3.1, 3.1, 74, "上", 42), ["12", 3.1, 66, "上", 42], ["A1", 3.1, 14, "下", 42], ["A2", 3.1, 6, "下", 42]] },
    { id: "PHOENIX.PLC-RSC-24DC-21-21", brand: "菲尼克斯", seriesRaw: "PLC-INTERFACE", model: "PLC-RSC-24DC/21-21", name: "菲尼克斯 14mm 双刀继电器模块 24VDC", cat: "继电器", w: 14, h: 80, d: 94, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["11", "21", "14", "24"], 3, 11, 74, "上", 42), ...rowPins(["A1", "A2"], 4, 10, 6, "下", 42)] },
  ],

  "05_开关电源": [
    { id: "NDR-75-24", brand: "明纬", seriesRaw: "NDR", model: "NDR-75-24", name: "明纬 NDR-75-24 导轨开关电源 (24V/3.2A)", cat: "电源", w: 32, h: 125.2, d: 102, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(32, 125.2) },
    { id: "NDR-120-24", brand: "明纬", seriesRaw: "NDR", model: "NDR-120-24", name: "明纬 NDR-120-24 导轨开关电源 (24V/5A)", cat: "电源", w: 40, h: 125.2, d: 113.5, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(40, 125.2) },
    { id: "NDR-240-24", brand: "明纬", seriesRaw: "NDR", model: "NDR-240-24", name: "明纬 NDR-240-24 导轨开关电源 (24V/10A)", cat: "电源", w: 63, h: 125.2, d: 113.5, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(63, 125.2) },
    { id: "NDR-480-24", brand: "明纬", seriesRaw: "NDR", model: "NDR-480-24", name: "明纬 NDR-480-24 导轨开关电源 (24V/20A)", cat: "电源", w: 85.5, h: 125.2, d: 128.5, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(85.5, 125.2) },
    { id: "MW.EDR-120-24", brand: "明纬", seriesRaw: "EDR", model: "EDR-120-24", name: "明纬 EDR-120-24 经济型导轨电源 (24V/5A)", cat: "电源", w: 40, h: 125.2, d: 113.5, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(40, 125.2) },
    { id: "MW.HDR-60-24", brand: "明纬", seriesRaw: "HDR", model: "HDR-60-24", name: "明纬 HDR-60-24 阶梯超薄导轨电源 (24V/2.5A)", cat: "电源", w: 52.5, h: 90, d: 54.5, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["-V", "-V", "+V", "+V"], 8, 44.5, 83, "上", 38), ...rowPins(["L", "N"], 14, 38.5, 7, "下", 38)] },
    { id: "LRS-150-24", brand: "明纬", seriesRaw: "LRS", model: "LRS-150-24", name: "明纬 LRS-150-24 机壳开关电源 (24V/6.5A)", cat: "电源", w: 97, h: 159, d: 30, mount: "plate", pinSource: "标准模板(待复核)", pins: psuFlatPins(97, 159) },
    { id: "LRS-350-24", brand: "明纬", seriesRaw: "LRS", model: "LRS-350-24", name: "明纬 LRS-350-24 机壳开关电源 (24V/14.6A)", cat: "电源", w: 115, h: 215, d: 30, mount: "plate", pinSource: "标准模板(待复核)", pins: psuFlatPins(115, 215) },
    { id: "SIE.6EP3333-8SB00-0AY0", brand: "西门子", seriesRaw: "SITOP", model: "6EP3333-8SB00-0AY0", name: "西门子 SITOP PSU100S 开关电源 24V/5A", cat: "电源", w: 50, h: 125, d: 120, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(50, 125) },
    { id: "SIE.6EP3334-8SB00-0AY0", brand: "西门子", seriesRaw: "SITOP", model: "6EP3334-8SB00-0AY0", name: "西门子 SITOP PSU100S 开关电源 24V/10A", cat: "电源", w: 70, h: 125, d: 120, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(70, 125) },
    { id: "SCH.ABL8RPS24100", brand: "施耐德", seriesRaw: "Phaseo", model: "ABL8RPS24100", name: "施耐德 Phaseo 导轨开关电源 24V/10A", cat: "电源", w: 86, h: 143, d: 125, mount: "rail", pinSource: "标准模板(待复核)", pins: psuRailPins(86, 143) },
  ],

  "06_变频器与软启动": [
    { id: "SIE.6SL3210-5BE17-5UV0", brand: "西门子", seriesRaw: "SINAMICS V20", model: "6SL3210-5BE17-5UV0", name: "西门子 V20 变频器 380V 0.75kW", cat: "变频器", w: 90, h: 150, d: 145.5, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(90, 150) },
    { id: "SIE.6SL3210-5BE22-2UV0", brand: "西门子", seriesRaw: "SINAMICS V20", model: "6SL3210-5BE22-2UV0", name: "西门子 V20 变频器 380V 2.2kW", cat: "变频器", w: 90, h: 150, d: 145.5, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(90, 150) },
    { id: "SIE.6SL3210-5BE27-5UV0", brand: "西门子", seriesRaw: "SINAMICS V20", model: "6SL3210-5BE27-5UV0", name: "西门子 V20 变频器 380V 7.5kW", cat: "变频器", w: 184, h: 182, d: 169, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(184, 182) },
    { id: "SIE.6SL3210-1KE18-8AF2", brand: "西门子", seriesRaw: "SINAMICS G120C", model: "6SL3210-1KE18-8AF2", name: "西门子 G120C PN 变频器 4kW", cat: "变频器", w: 73, h: 196, d: 225.4, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(73, 196) },
    { id: "SCH.ATV310HU15N4E", brand: "施耐德", seriesRaw: "ATV310", model: "ATV310HU15N4E", name: "施耐德 ATV310 变频器 1.5kW", cat: "变频器", w: 72, h: 143, d: 140, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(72, 143) },
    { id: "SCH.ATV310HU40N4E", brand: "施耐德", seriesRaw: "ATV310", model: "ATV310HU40N4E", name: "施耐德 ATV310 变频器 4.0kW", cat: "变频器", w: 105, h: 143, d: 151, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(105, 143) },
    { id: "ATV610D15N4", brand: "施耐德", seriesRaw: "ATV610", model: "ATV610D15N4", name: "施耐德 ATV610 变频器 15kW", cat: "变频器", w: 171, h: 360, d: 233, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(171, 360) },
    { id: "INOV.MD290T2.2GB", brand: "汇川", seriesRaw: "MD290", model: "MD290T2.2GB", name: "汇川 MD290 通用变频器 2.2kW", cat: "变频器", w: 106, h: 185, d: 158, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(106, 185) },
    { id: "INOV.MD500T7.5GB", brand: "汇川", seriesRaw: "MD500", model: "MD500T7.5GB", name: "汇川 MD500 高性能矢量变频器 7.5kW", cat: "变频器", w: 140, h: 263, d: 180, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(140, 263) },
    { id: "ABB.ACS510-01-017A-4", brand: "ABB", seriesRaw: "ACS510", model: "ACS510-01-017A-4", name: "ABB ACS510 变频器 7.5kW", cat: "变频器", w: 125, h: 369, d: 212, mount: "plate", pinSource: "标准模板(待复核)", pins: vfdPins(125, 369) },
    { id: "CHINT.NJR2-15D", brand: "正泰", seriesRaw: "NJR2-D", model: "NJR2-15D", name: "正泰 NJR2-15D 软启动器 15kW", cat: "软启动器", w: 145, h: 268, d: 190, mount: "plate", pinSource: "标准模板(待复核)", pins: [...rowPins(["1L1", "3L2", "5L3"], 20, 125, 258, "上", 48), ...rowPins(["2T1", "4T2", "6T3", "A1", "A2", "RUN", "COM"], 16, 129, 10, "下", 48)] },
    { id: "CHINT.NJR2-45D", brand: "正泰", seriesRaw: "NJR2-D", model: "NJR2-45D", name: "正泰 NJR2-45D 软启动器 45kW", cat: "软启动器", w: 145, h: 268, d: 190, mount: "plate", pinSource: "标准模板(待复核)", pins: [...rowPins(["1L1", "3L2", "5L3"], 20, 125, 258, "上", 48), ...rowPins(["2T1", "4T2", "6T3", "A1", "A2", "RUN", "COM"], 16, 129, 10, "下", 48)] },
  ],

  "07_伺服与步进": [
    { id: "INOV.SV660NS2R8I", brand: "汇川", seriesRaw: "SV660N", model: "SV660NS2R8I", name: "汇川 SV660N 总线伺服驱动器 400W", cat: "伺服步进", w: 40, h: 170, d: 150, mount: "plate", pinSource: "标准模板(待复核)", source: "汇川 SV660N 手册", pins: servoPins(40, 170) },
    { id: "INOV.SV660NS5R5I", brand: "汇川", seriesRaw: "SV660N", model: "SV660NS5R5I", name: "汇川 SV660N 总线伺服驱动器 750W", cat: "伺服步进", w: 50, h: 170, d: 175, mount: "plate", pinSource: "标准模板(待复核)", source: "汇川 SV660N 手册", pins: servoPins(50, 170) },
    { id: "SIE.6SL3210-5FB10-4UF1", brand: "西门子", seriesRaw: "SINAMICS V90", model: "6SL3210-5FB10-4UF1", name: "西门子 V90 PN 伺服驱动器 400W", cat: "伺服步进", w: 45, h: 170, d: 170, mount: "plate", pinSource: "标准模板(待复核)", pins: servoPins(45, 170) },
    { id: "SIE.6SL3210-5FB10-8UF0", brand: "西门子", seriesRaw: "SINAMICS V90", model: "6SL3210-5FB10-8UF0", name: "西门子 V90 PN 伺服驱动器 750W", cat: "伺服步进", w: 55, h: 170, d: 170, mount: "plate", pinSource: "标准模板(待复核)", pins: servoPins(55, 170) },
    { id: "DELTA.ASD-B3-0421-L", brand: "台达", seriesRaw: "ASDA-B3", model: "ASD-B3-0421-L", name: "台达 ASDA-B3 伺服驱动器 400W", cat: "伺服步进", w: 42, h: 162, d: 156, mount: "plate", pinSource: "标准模板(待复核)", pins: servoPins(42, 162) },
    { id: "LEAD.DM542", brand: "雷赛", seriesRaw: "DM", model: "DM542", name: "雷赛 DM542 数字式步进驱动器", cat: "伺服步进", w: 25.5, h: 118, d: 75.5, mount: "plate", pinSource: "标准模板(待复核)", pins: [...rowPins(["PUL+", "PUL-", "DIR+", "DIR-", "ENA+", "ENA-"], 4, 21.5, 108, "上", 42), ...rowPins(["+V", "GND", "A+", "A-", "B+", "B-"], 4, 21.5, 10, "下", 42)] },
    { id: "LEAD.DM860H", brand: "雷赛", seriesRaw: "DM", model: "DM860H", name: "雷赛 DM860H 大功率步进驱动器", cat: "伺服步进", w: 34, h: 151, d: 97, mount: "plate", pinSource: "标准模板(待复核)", pins: [...rowPins(["PUL+", "PUL-", "DIR+", "DIR-", "ENA+", "ENA-"], 5, 29, 138, "上", 48), ...rowPins(["AC1", "AC2", "A+", "A-", "B+", "B-"], 5, 29, 12, "下", 48)] },
  ],

  "08_端子与汇流排": [
    { id: "PHOENIX.UK2.5B-10", brand: "菲尼克斯", seriesRaw: "UK", model: "UK 2.5 B ×10位", name: "菲尼克斯 UK2.5B 通用螺钉端子排 (10位)", cat: "端子", w: 62, h: 42.5, d: 47, mount: "rail", pinSource: "标准模板(待复核)", source: "Phoenix UK 2.5 B 样本 (5.2mm/位+端板)", pins: terminalBlockPins(10, 62, 42.5) },
    { id: "PHOENIX.UK2.5B-20", brand: "菲尼克斯", seriesRaw: "UK", model: "UK 2.5 B ×20位", name: "菲尼克斯 UK2.5B 通用螺钉端子排 (20位)", cat: "端子", w: 114, h: 42.5, d: 47, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(20, 114, 42.5) },
    { id: "PHOENIX.PT2.5-10", brand: "菲尼克斯", seriesRaw: "PT", model: "PT 2.5 ×10位", name: "菲尼克斯 PT2.5 直插式端子排 (10位)", cat: "端子", w: 62, h: 48.5, d: 36.5, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(10, 62, 48.5) },
    { id: "PHOENIX.UK5N-10", brand: "菲尼克斯", seriesRaw: "UK", model: "UK 5 N ×10位", name: "菲尼克斯 UK5N 动力端子排 (4mm² 10位)", cat: "端子", w: 72, h: 42.5, d: 47, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(10, 72, 42.5) },
    { id: "PHOENIX.USLKG4N-5", brand: "菲尼克斯", seriesRaw: "USLKG", model: "USLKG 4 N ×5位 (PE)", name: "菲尼克斯 USLKG4N 黄绿接地端子排 (5位)", cat: "端子", w: 31, h: 42.5, d: 47, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(5, 31, 42.5) },
    { id: "PHOENIX.UK2.5B-BU-6", brand: "菲尼克斯", seriesRaw: "UK", model: "UK 2.5 B BU ×6位 (N)", name: "菲尼克斯 UK2.5B-BU 蓝色中性线端子排 (6位)", cat: "端子", w: 36, h: 42.5, d: 47, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(6, 36, 42.5) },
    { id: "WEID.WDU2.5-10", brand: "魏德米勒", seriesRaw: "WDU", model: "WDU 2.5 ×10位", name: "魏德米勒 WDU 2.5 螺钉端子排 (10位)", cat: "端子", w: 60, h: 60, d: 46.5, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(10, 60, 60) },
    { id: "CHINT.JF5-2.5-10", brand: "正泰", seriesRaw: "JF5", model: "JF5-2.5 ×10位", name: "正泰 JF5-2.5 组合接线端子排 (10位)", cat: "端子", w: 64, h: 44, d: 46, mount: "rail", pinSource: "标准模板(待复核)", pins: terminalBlockPins(10, 64, 44) },
    { id: "BUSBAR.PE-12", brand: "通用", seriesRaw: "PE汇流排", model: "PE-BAR-12", name: "黄绿底座 12孔接地铜汇流排 (PE)", cat: "汇流排", w: 96, h: 20, d: 24, mount: "plate", pinSource: "标准模板(待复核)", pins: busbarPins(12, 96, 20, "PE") },
    { id: "BUSBAR.N-12", brand: "通用", seriesRaw: "N汇流排", model: "N-BAR-12", name: "蓝色绝缘 12孔零线铜汇流排 (N)", cat: "汇流排", w: 96, h: 20, d: 24, mount: "plate", pinSource: "标准模板(待复核)", pins: busbarPins(12, 96, 20, "N") },
  ],

  "09_按钮指示与仪表": [
    { id: "XB2BA31C", brand: "施耐德", seriesRaw: "XB2", model: "XB2BA31C", name: "施耐德 XB2 绿色启动按钮 (1NO)", cat: "按钮指示", w: 29, h: 29, d: 67, mount: "door", pinSource: "标准模板(待复核)", pins: [["13", 9, 14.5, "下", 12], ["14", 20, 14.5, "下", 12]] },
    { id: "XB2BA42C", brand: "施耐德", seriesRaw: "XB2", model: "XB2BA42C", name: "施耐德 XB2 红色停止按钮 (1NC)", cat: "按钮指示", w: 29, h: 29, d: 67, mount: "door", pinSource: "标准模板(待复核)", pins: [["11", 9, 14.5, "下", 12], ["12", 20, 14.5, "下", 12]] },
    { id: "XB2BS542C", brand: "施耐德", seriesRaw: "XB2", model: "XB2BS542C", name: "施耐德 XB2 急停蘑菇头按钮 (旋转复位 1NC)", cat: "按钮指示", w: 60, h: 60, d: 67, mount: "door", pinSource: "标准模板(待复核)", pins: [["11", 20, 30, "下", 12], ["12", 40, 30, "下", 12]] },
    { id: "XB2BD33C", brand: "施耐德", seriesRaw: "XB2", model: "XB2BD33C", name: "施耐德 XB2 三档选择旋钮开关 (2NO)", cat: "按钮指示", w: 29, h: 29, d: 67, mount: "door", pinSource: "标准模板(待复核)", pins: [["13", 8, 20, "下", 12], ["14", 21, 20, "下", 12], ["23", 8, 9, "下", 12], ["24", 21, 9, "下", 12]] },
    { id: "XB2BVB3LC", brand: "施耐德", seriesRaw: "XB2", model: "XB2BVB3LC", name: "施耐德 XB2 绿色 LED 指示灯 24V", cat: "按钮指示", w: 30, h: 30, d: 58, mount: "door", pinSource: "标准模板(待复核)", pins: [["X1", 10, 15, "下", 12], ["X2", 20, 15, "下", 12]] },
    { id: "XB2BVB4LC", brand: "施耐德", seriesRaw: "XB2", model: "XB2BVB4LC", name: "施耐德 XB2 红色 LED 指示灯 24V", cat: "按钮指示", w: 30, h: 30, d: 58, mount: "door", pinSource: "标准模板(待复核)", pins: [["X1", 10, 15, "下", 12], ["X2", 20, 15, "下", 12]] },
    { id: "XB2BVB5LC", brand: "施耐德", seriesRaw: "XB2", model: "XB2BVB5LC", name: "施耐德 XB2 黄色 LED 指示灯 24V", cat: "按钮指示", w: 30, h: 30, d: 58, mount: "door", pinSource: "标准模板(待复核)", pins: [["X1", 10, 15, "下", 12], ["X2", 20, 15, "下", 12]] },
    { id: "CHINT.ND16-22DS-G", brand: "正泰", seriesRaw: "ND16", model: "ND16-22DS/2 绿", name: "正泰 ND16-22DS 绿色指示灯 24V", cat: "按钮指示", w: 28, h: 28, d: 52, mount: "door", pinSource: "标准模板(待复核)", pins: [["X1", 9, 14, "下", 12], ["X2", 19, 14, "下", 12]] },
    { id: "SIE.6AV2123-2GB03-0AX0", brand: "西门子", seriesRaw: "KTP", model: "6AV2123-2GB03-0AX0", name: "西门子 KTP700 Basic 7寸工业触摸屏", cat: "HMI触摸屏", w: 214, h: 158, d: 39, mount: "door", pinSource: "标准模板(待复核)", source: "西门子精简面板手册", pins: [["L+", 22, 22, "下", 8], ["M", 32, 22, "下", 8], ["PE", 42, 22, "下", 8], ["PN1", 80, 22, "下", 8]] },
    { id: "SIE.6AV2123-2JB03-0AX0", brand: "西门子", seriesRaw: "KTP", model: "6AV2123-2JB03-0AX0", name: "西门子 KTP900 Basic 9寸工业触摸屏", cat: "HMI触摸屏", w: 267, h: 182, d: 55, mount: "door", pinSource: "标准模板(待复核)", pins: [["L+", 26, 22, "下", 8], ["M", 38, 22, "下", 8], ["PE", 50, 22, "下", 8], ["PN1", 92, 22, "下", 8]] },
    { id: "SIE.6AV2124-0MC01-0AX0", brand: "西门子", seriesRaw: "TP Comfort", model: "6AV2124-0MC01-0AX0", name: "西门子 TP1200 Comfort 12寸工业触摸屏", cat: "HMI触摸屏", w: 330, h: 241, d: 65, mount: "door", pinSource: "标准模板(待复核)", pins: [["L+", 30, 24, "下", 10], ["M", 42, 24, "下", 10], ["PE", 54, 24, "下", 10], ["PN1", 95, 24, "下", 10]] },
    { id: "WEIN.MT8071iE", brand: "威纶通", seriesRaw: "MT8000", model: "MT8071iE", name: "威纶通 MT8071iE 7寸工业触摸屏", cat: "HMI触摸屏", w: 200.4, h: 146.5, d: 34, mount: "door", pinSource: "标准模板(待复核)", source: "Weintek MT8071iE 样本", pins: [["24+", 22, 20, "下", 8], ["0V", 32, 20, "下", 8], ["FG", 42, 20, "下", 8], ["COM", 74, 20, "下", 8], ["LAN", 106, 20, "下", 8]] },
    { id: "WEIN.MT8102iE", brand: "威纶通", seriesRaw: "MT8000", model: "MT8102iE", name: "威纶通 MT8102iE 10.1寸工业触摸屏", cat: "HMI触摸屏", w: 271, h: 213, d: 36.4, mount: "door", pinSource: "标准模板(待复核)", source: "Weintek MT8102iE 样本", pins: [["24+", 26, 22, "下", 8], ["0V", 38, 22, "下", 8], ["FG", 50, 22, "下", 8], ["COM", 86, 22, "下", 8], ["LAN", 122, 22, "下", 8]] },
    { id: "WEIN.cMT2108X2", brand: "威纶通", seriesRaw: "cMT-X", model: "cMT2108X2", name: "威纶通 cMT2108X2 10.1寸双网口智慧屏", cat: "HMI触摸屏", w: 271, h: 213, d: 38, mount: "door", pinSource: "标准模板(待复核)", pins: [["24+", 26, 22, "下", 8], ["0V", 38, 22, "下", 8], ["FG", 50, 22, "下", 8], ["LAN1", 92, 22, "下", 8], ["LAN2", 126, 22, "下", 8]] },
    { id: "KINCO.GL070E", brand: "步科", seriesRaw: "GREEN", model: "GL070E", name: "步科 GL070E 7寸以太网工业触摸屏", cat: "HMI触摸屏", w: 204, h: 150, d: 37, mount: "door", pinSource: "标准模板(待复核)", source: "Kinco GREEN 系列样本", pins: [["24+", 22, 20, "下", 8], ["0V", 32, 20, "下", 8], ["FG", 42, 20, "下", 8], ["COM0", 72, 20, "下", 8], ["LAN", 104, 20, "下", 8]] },
    { id: "KINCO.GL100E", brand: "步科", seriesRaw: "GREEN", model: "GL100E", name: "步科 GL100E 10.1寸以太网工业触摸屏", cat: "HMI触摸屏", w: 272, h: 200, d: 42, mount: "door", pinSource: "标准模板(待复核)", source: "Kinco GREEN 系列样本", pins: [["24+", 26, 22, "下", 8], ["0V", 38, 22, "下", 8], ["FG", 50, 22, "下", 8], ["COM0", 86, 22, "下", 8], ["LAN", 122, 22, "下", 8]] },
    { id: "KINCO.MT4434TE", brand: "步科", seriesRaw: "MT4000", model: "MT4434TE", name: "步科 MT4434TE 7寸经典触摸屏", cat: "HMI触摸屏", w: 204, h: 150, d: 42, mount: "door", pinSource: "标准模板(待复核)", pins: [["24+", 22, 20, "下", 8], ["0V", 32, 20, "下", 8], ["FG", 42, 20, "下", 8], ["COM", 76, 20, "下", 8]] },
    { id: "MCGS.TPC7022Et", brand: "昆仑通态", seriesRaw: "TPC", model: "TPC7022Et", name: "昆仑通态 MCGS TPC7022Et 7寸嵌入屏", cat: "HMI触摸屏", w: 200, h: 146, d: 35, mount: "door", pinSource: "标准模板(待复核)", source: "MCGS 昆仑通态选型手册", pins: [["24+", 22, 20, "下", 8], ["0V", 32, 20, "下", 8], ["FG", 42, 20, "下", 8], ["RS485", 74, 20, "下", 8], ["LAN", 108, 20, "下", 8]] },
    { id: "MCGS.TPC1061Ti", brand: "昆仑通态", seriesRaw: "TPC", model: "TPC1061Ti", name: "昆仑通态 MCGS TPC1061Ti 10.2寸高清屏", cat: "HMI触摸屏", w: 274, h: 193, d: 40, mount: "door", pinSource: "标准模板(待复核)", source: "MCGS 昆仑通态选型手册", pins: [["24+", 26, 22, "下", 8], ["0V", 38, 22, "下", 8], ["FG", 50, 22, "下", 8], ["RS485", 86, 22, "下", 8], ["LAN", 122, 22, "下", 8]] },
    { id: "MCGS.TPC1570Gn", brand: "昆仑通态", seriesRaw: "TPC", model: "TPC1570Gn", name: "昆仑通态 MCGS TPC1570Gn 15寸大屏", cat: "HMI触摸屏", w: 400, h: 310, d: 52, mount: "door", pinSource: "标准模板(待复核)", pins: [["24+", 32, 24, "下", 10], ["0V", 46, 24, "下", 10], ["FG", 60, 24, "下", 10], ["RS485", 98, 24, "下", 10], ["LAN", 136, 24, "下", 10]] },
    { id: "INOV.IT7070E", brand: "汇川", seriesRaw: "IT7000", model: "IT7070E", name: "汇川 IT7070E 7寸工业触摸屏", cat: "HMI触摸屏", w: 204, h: 148, d: 34, mount: "door", pinSource: "标准模板(待复核)", pins: [["24+", 22, 20, "下", 8], ["0V", 32, 20, "下", 8], ["FG", 42, 20, "下", 8], ["COM", 76, 20, "下", 8], ["LAN", 108, 20, "下", 8]] },
    { id: "INOV.IT7100E", brand: "汇川", seriesRaw: "IT7000", model: "IT7100E", name: "汇川 IT7100E 10.1寸工业触摸屏", cat: "HMI触摸屏", w: 271, h: 213, d: 36, mount: "door", pinSource: "标准模板(待复核)", pins: [["24+", 26, 22, "下", 8], ["0V", 38, 22, "下", 8], ["FG", 50, 22, "下", 8], ["COM", 86, 22, "下", 8], ["LAN", 122, 22, "下", 8]] },
    { id: "OMRON.E5CC-RX2ASM-800", brand: "欧姆龙", seriesRaw: "E5CC", model: "E5CC-RX2ASM-800", name: "欧姆龙 E5CC 数字温控仪 (48×48)", cat: "仪表", w: 48, h: 48, d: 60, mount: "door", pinSource: "标准模板(待复核)", pins: [...rowPins(["1", "2", "3", "4", "5", "6"], 8, 40, 40, "上", 10), ...rowPins(["7", "8", "9", "10", "11", "12"], 8, 40, 8, "下", 10)] },
    { id: "CHINT.6L2-V-500", brand: "正泰", seriesRaw: "6L2", model: "6L2-V 500V", name: "正泰 6L2 指针式交流电压表 (80×80)", cat: "仪表", w: 80, h: 80, d: 54, mount: "door", pinSource: "标准模板(待复核)", pins: [["V1", 26, 16, "下", 10], ["V2", 54, 16, "下", 10]] },
    { id: "CHINT.PD666-3S3", brand: "正泰", seriesRaw: "PD666", model: "PD666-3S3", name: "正泰 PD666 三相多功能数显电力仪表 (96×96)", cat: "仪表", w: 96, h: 96, d: 72, mount: "door", pinSource: "标准模板(待复核)", pins: [...rowPins(["Ua", "Ub", "Uc", "Un", "L", "N"], 12, 84, 82, "上", 12), ...rowPins(["Ia*", "Ia", "Ib*", "Ib", "Ic*", "Ic", "A+", "B-"], 12, 84, 12, "下", 12)] },
  ],

  "10_通信与网络": [
    { id: "SIE.6GK5005-0BA00-1AB2", brand: "西门子", seriesRaw: "SCALANCE", model: "6GK5005-0BA00-1AB2", name: "西门子 SCALANCE XB005 5口非网管工业交换机", cat: "通信网络", w: 45, h: 100, d: 87, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["L+", "M", "PE"], 10, 35, 92, "上", 42), ...rowPins(["P1", "P2", "P3", "P4", "P5"], 9, 36, 18, "下", 75)] },
    { id: "SIE.6GK5008-0BA10-1AB2", brand: "西门子", seriesRaw: "SCALANCE", model: "6GK5008-0BA10-1AB2", name: "西门子 SCALANCE XB008 8口非网管工业交换机", cat: "通信网络", w: 45, h: 100, d: 87, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["L+", "M", "PE"], 10, 35, 92, "上", 42), ...rowPins(["P1", "P2", "P3", "P4"], 10, 35, 35, "下", 75), ...rowPins(["P5", "P6", "P7", "P8"], 10, 35, 16, "下", 75)] },
    { id: "MOXA.EDS-205A", brand: "摩莎", seriesRaw: "EDS-200A", model: "EDS-205A", name: "MOXA EDS-205A 5口工业以太网交换机", cat: "通信网络", w: 30, h: 115, d: 70, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["V1+", "V1-", "PE"], 6, 24, 108, "上", 36), ...rowPins(["P1", "P2", "P3", "P4", "P5"], 15, 15, 18, "下", 60)] },
    { id: "MOXA.EDS-208A", brand: "摩莎", seriesRaw: "EDS-200A", model: "EDS-208A", name: "MOXA EDS-208A 8口工业以太网交换机", cat: "通信网络", w: 50, h: 114, d: 70, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["V1+", "V1-", "PE"], 10, 40, 107, "上", 36), ...rowPins(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"], 10, 40, 22, "下", 60)] },
    { id: "UTEK.UT-6508", brand: "宇泰", seriesRaw: "UT-6500", model: "UT-6508", name: "宇泰 UT-6508 8口导轨工业交换机", cat: "通信网络", w: 48, h: 118, d: 86, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["V+", "V-", "FG"], 10, 38, 111, "上", 40), ...rowPins(["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"], 10, 38, 22, "下", 70)] },
    { id: "MOXA.NPORT-5150A", brand: "摩莎", seriesRaw: "NPort", model: "NPort 5150A", name: "MOXA 1口 RS232/422/485 串口服务器", cat: "通信网络", w: 52, h: 80, d: 22, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["V+", "V-", "FG"], 10, 42, 74, "上", 14), ...rowPins(["D+", "D-", "GND", "LAN"], 10, 42, 6, "下", 14)] },
  ],

  "11_安全与传感": [
    { id: "PILZ.PNOZ-S4", brand: "皮尔兹", seriesRaw: "PNOZsigma", model: "PNOZ s4 24VDC 3n/o 1n/c", name: "皮尔兹 PNOZ s4 安全继电器 (急停/安全门)", cat: "安全隔离", w: 22.5, h: 98, d: 120, mount: "rail", pinSource: "标准模板(待复核)", source: "Pilz PNOZ s4 数据手册", pins: [...rowPins(["A1", "S11", "S12", "13", "23", "33", "41"], 4, 18.5, 91, "上", 55), ...rowPins(["A2", "S21", "S22", "14", "24", "34", "42"], 4, 18.5, 7, "下", 55)] },
    { id: "SCH.XPSAF5130", brand: "施耐德", seriesRaw: "Preventa", model: "XPSAF5130", name: "施耐德 Preventa 安全继电器 24VAC/DC", cat: "安全隔离", w: 22.5, h: 99, d: 114, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["A1", "S11", "S12", "13", "23", "33"], 4, 18.5, 92, "上", 52), ...rowPins(["A2", "S21", "S22", "14", "24", "34"], 4, 18.5, 7, "下", 52)] },
    { id: "PHOENIX.MINI-MCR-UI-UI", brand: "菲尼克斯", seriesRaw: "MINI MCR", model: "MINI MCR-SL-UI-UI", name: "菲尼克斯 6.2mm 模拟量信号隔离器 (4-20mA)", cat: "安全隔离", w: 6.2, h: 93.1, d: 102.5, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["IN+", "IN-", "24V+", "0V"], 3.1, 3.1, 86, "上", 45), ...rowPins(["OUT+", "OUT-"], 3.1, 3.1, 8, "下", 45)] },
    { id: "CHINT.NU6-II-40-4P", brand: "正泰", seriesRaw: "NU6", model: "NU6-II 40kA 385V 4P", name: "正泰 NU6-II 4P 40kA 浪涌保护器 (SPD)", cat: "浪涌保护", w: 72, h: 90, d: 66, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["L1", "L2", "L3", "N"], 9, 63, 83, "上", 40), ...rowPins(["PE"], 36, 36, 7, "下", 40)] },
    { id: "SCH.IPRD40R-4P", brand: "施耐德", seriesRaw: "Acti9", model: "A9L40601 (iPRD40r 4P)", name: "施耐德 iPRD40r 4P 可插拔浪涌保护器", cat: "浪涌保护", w: 72, h: 85, d: 69, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["L1", "L2", "L3", "N"], 9, 63, 78, "上", 42), ...rowPins(["PE"], 36, 36, 7, "下", 42)] },
    { id: "CHINT.RT18-32X-1P", brand: "正泰", seriesRaw: "RT18", model: "RT18-32X 1P", name: "正泰 RT18-32X 1P 熔断器底座 (带灯)", cat: "熔断器", w: 18, h: 78, d: 58, mount: "rail", pinSource: "标准模板(待复核)", pins: [["1", 9, 72, "上", 34], ["2", 9, 6, "下", 34]] },
    { id: "CHINT.RT18-32X-3P", brand: "正泰", seriesRaw: "RT18", model: "RT18-32X 3P", name: "正泰 RT18-32X 3P 熔断器底座", cat: "熔断器", w: 54, h: 78, d: 58, mount: "rail", pinSource: "标准模板(待复核)", pins: mcbPins(3, 54, 78, 34) },
    { id: "CHINT.LMK-0.66-100", brand: "正泰", seriesRaw: "LMK", model: "LMK-0.66 100/5A", name: "正泰 LMK-0.66 穿心式电流互感器", cat: "互感器", w: 60, h: 82, d: 38, mount: "plate", pinSource: "标准模板(待复核)", pins: [["S1", 18, 76, "上", 22], ["S2", 42, 76, "上", 22]] },
  ],

  "12_柜体与辅材": [
    { id: "RITTAL.SK3238-100", brand: "威图", seriesRaw: "TopTherm", model: "SK 3238.100", name: "威图 SK 3238 柜体轴流散热风扇+过滤网 (55m³/h)", cat: "散热温控", w: 148.5, h: 148.5, d: 58, mount: "door", pinSource: "标准模板(待复核)", source: "Rittal TopTherm 手册", pins: [["L", 18, 18, "下", 12], ["N", 30, 18, "下", 12], ["PE", 42, 18, "下", 12]] },
    { id: "RITTAL.SK3240-100", brand: "威图", seriesRaw: "TopTherm", model: "SK 3240.100", name: "威图 SK 3240 大风量散热风扇+过滤网 (180m³/h)", cat: "散热温控", w: 255, h: 255, d: 105, mount: "door", pinSource: "标准模板(待复核)", pins: [["L", 22, 22, "下", 15], ["N", 36, 22, "下", 15], ["PE", 50, 22, "下", 15]] },
    { id: "RITTAL.SK3238-200", brand: "威图", seriesRaw: "TopTherm", model: "SK 3238.200", name: "威图 SK 3238 柜体出风过滤百叶网", cat: "散热温控", w: 148.5, h: 148.5, d: 24, mount: "door", pinSource: "标准模板(待复核)", pins: [] },
    { id: "STEGO.KTO011", brand: "STEGO", seriesRaw: "KTO/KTS", model: "KTO 011 (常闭)", name: "STEGO KTO 011 机械温控器 (控加热器)", cat: "散热温控", w: 33, h: 60, d: 43, mount: "rail", pinSource: "标准模板(待复核)", pins: [["1", 11, 7, "下", 26], ["2", 22, 7, "下", 26]] },
    { id: "STEGO.KTS011", brand: "STEGO", seriesRaw: "KTO/KTS", model: "KTS 011 (常开)", name: "STEGO KTS 011 机械温控器 (控散热风扇)", cat: "散热温控", w: 33, h: 60, d: 43, mount: "rail", pinSource: "标准模板(待复核)", pins: [["1", 11, 7, "下", 26], ["2", 22, 7, "下", 26]] },
    { id: "STEGO.HG140-45W", brand: "STEGO", seriesRaw: "HG 140", model: "HG 140 45W", name: "STEGO HG 140 柜内防凝露铝散热加热器 (45W)", cat: "散热温控", w: 70, h: 100, d: 50, mount: "rail", pinSource: "标准模板(待复核)", pins: [["L", 22, 7, "下", 24], ["N", 35, 7, "下", 24], ["PE", 48, 7, "下", 24]] },
    { id: "RITTAL.SZ2500-100", brand: "威图", seriesRaw: "LED", model: "SZ 2500.100", name: "柜内 LED 照明灯带 (带开关 24V/220V)", cat: "辅材", w: 280, h: 38, d: 28, mount: "plate", pinSource: "标准模板(待复核)", pins: [["L/+", 12, 19, "左", 16], ["N/-", 24, 19, "左", 16]] },
    { id: "CHINT.AC30-16A", brand: "正泰", seriesRaw: "AC30", model: "AC30-16A 导轨插座", name: "正泰 AC30 导轨式五孔维修插座 (16A)", cat: "插座", w: 54, h: 80, d: 65, mount: "rail", pinSource: "标准模板(待复核)", pins: [...rowPins(["L", "N", "PE"], 12, 42, 72, "上", 38)] },
  ],
};

// Validate and write all catalog.json files
const seenIds = new Set();
let total = 0;

for (const [folder, items] of Object.entries(catalog)) {
  const dir = path.join(COMP_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  for (const item of items) {
    if (!item.id || seenIds.has(item.id)) {
      throw new Error(`Duplicate or missing id: ${item.id}`);
    }
    seenIds.add(item.id);
    if (!(item.w > 0 && item.h > 0 && item.d > 0)) {
      throw new Error(`Invalid dimensions for ${item.id}`);
    }
    for (const pin of item.pins || []) {
      const [name, x, y, dir] = pin;
      if (!name || x < 0 || x > item.w || y < 0 || y > item.h) {
        throw new Error(`Pin out of bounds for ${item.id}: ${JSON.stringify(pin)}`);
      }
      if (dir && !["上", "下", "左", "右"].includes(dir)) {
        throw new Error(`Invalid pin dir for ${item.id}: ${dir}`);
      }
    }
    total++;
  }
  fs.writeFileSync(
    path.join(dir, "catalog.json"),
    JSON.stringify(items, null, 2) + "\n",
    "utf8",
  );
}

fs.mkdirSync(path.join(COMP_DIR, "自定义补充"), { recursive: true });
console.log(`Generated ${Object.keys(catalog).length} category folders, ${total} industrial components.`);

export const templates = [
  ...[
    [300, 400, 200],
    [400, 500, 200],
    [400, 600, 200],
    [500, 600, 200],
    [500, 700, 250],
    [600, 800, 200],
    [600, 800, 250],
    [800, 1000, 250],
    [800, 1000, 300],
  ].map(([x, y, z]) => [
    "基业箱 · JXF 参考",
    x,
    y,
    z,
    x - 60,
    y - 80,
    "外形参考正泰 JXF，安装板为估值，请核对实物",
  ]),
  ["AE 箱", 300, 300, 210, 254, 275, "威图 AE 1033500"],
  ["AE 箱", 400, 500, 210, 354, 475, "威图 AE 1015600"],
  ["AE 箱", 600, 800, 250, 554, 775, "通用参考，板尺寸待复核"],
  ...[400, 600, 800, 1000, 1200].map((w) => [
    "威图柜 · VX25",
    w,
    2000,
    600,
    w - 101,
    1896,
    "威图 VX25 样本，单门示意，未计底座",
  ]),
  ...[
    [600, 600],
    [800, 800],
    [1000, 1000],
  ].map(([w, d]) => [
    "GGD 柜",
    w,
    2200,
    d,
    w - 160,
    1700,
    "参考外形，单板仅作占位，须按分区及柜架修订",
  ]),
  ...[
    [600, 1800, 500],
    [800, 1800, 500],
    [800, 1800, 600],
    [1000, 1800, 600],
    [1200, 1800, 600],
  ].map(([w, h, d]) => [
    "标准控制柜 · 1800 系列",
    w,
    h,
    d,
    w - 100,
    1680,
    "标准 1800mm 落地控制柜（推荐常用机型）",
  ]),
  [
    "标准控制柜 · 1600/2000 扩展",
    800,
    1600,
    500,
    700,
    1480,
    "标准 1600mm 落地控制柜",
  ],
  [
    "标准控制柜 · 1600/2000 扩展",
    800,
    2000,
    800,
    700,
    1880,
    "深型 2000mm 落地控制柜",
  ],
  [
    "标准控制柜 · 1600/2000 扩展",
    1000,
    2000,
    800,
    900,
    1880,
    "宽体 2000mm 落地控制柜",
  ],
  [
    "标准控制柜 · 1600/2000 扩展",
    1200,
    2000,
    800,
    1100,
    1880,
    "双门宽体总控柜标准型",
  ],
].map(([group, width, height, depth, w, h, note]) => ({
  group,
  width,
  height,
  depth,
  w,
  h,
  note,
  id: group + " " + [width, height, depth].join("×"),
}));

export const gridSteps = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50];
export const step = (x, n) => Math.round(x / n) * n;

export const wiring = {
  none: ["未指定用途", "待确认", "#717985"],
  power: ["交直流动力", "黑", "#171c21"],
  l1: ["L1 相动力线 (黄)", "黄", "#e5b80b"],
  l2: ["L2 相动力线 (绿)", "绿", "#009944"],
  l3: ["L3 相动力线 (红)", "红", "#d51e26"],
  ac: ["交流控制 L", "红", "#d51e26"],
  plus: ["+24 V 直流控制", "蓝", "#1541b5"],
  zero: ["0 V 直流控制", "蓝", "#265ec3"],
  neutral: ["N 中性线", "浅蓝", "#70ccf3"],
  earth: ["PE 保护导体", "绿黄双色", "#008545"],
  control: ["控制信号线", "蓝", "#1d4ed8"],
  external: ["例外电路", "橙", "#ed7405"],
  redL: ["L 相线 · 项目约定", "红", "#d51e26"],
};

export function wireInfo(l) {
  return (
    wiring[l.role] || [
      l.color ? "自定线色" : "未指定用途",
      l.color || "待确认",
      l.color || wiring.none[2],
    ]
  );
}

const brandMap = {
  SIE: "西门子",
  SIEMENS: "西门子",
  SCH: "施耐德",
  SCHNEIDER: "施耐德",
  CHINT: "正泰",
  DELIXI: "德力西",
  MW: "明纬",
  MEANWELL: "明纬",
  ABB: "ABB",
  OMRON: "欧姆龙",
  MITSUBISHI: "三菱",
  INOVANCE: "汇川",
  PHOENIX: "菲尼克斯",
  WEIDMULLER: "魏德米勒",
  DELTA: "台达",
  MOXA: "摩莎",
  PILZ: "皮尔兹",
  WEINTEK: "威纶通",
  KINCO: "步科",
  MCGS: "昆仑通态",
  RITTAL: "威图",
  LEADSHINE: "雷赛",
  STEGO: "STEGO",
  DANFOSS: "丹佛斯",
  INVT: "英威腾",
  XINJE: "信捷",
  WAGO: "万可",
  ROCKWELL: "AB",
};

const classes = [
  [/^6AV2/, "HMI触摸屏", "SIMATIC HMI"],
  [/^(MT8\d+|TK6\d+|CMT\d+|GL\d+|MT4\d+|TPC\d+|IT7\d+)/, "HMI触摸屏"],
  [/^6ES7288/, "PLC", "S7-200 SMART"],
  [/^6ES72[1-3]/, "PLC", "S7-1200"],
  [/^6ES75/, "PLC", "S7-1500"],
  [/^6ES/, "PLC", "SIMATIC"],
  [/^(FX5|FX3|Q0|CP1|NX1|EASY\d+|H5U|173[48]-|1756-|1769-|AS\d{2}|XC\d|XD\d|XL\d|A6TBX)/, "PLC"],
  [/^(SV660|6SL3210-5FB|ASD-B|DM\d{3})/, "伺服步进"],
  [/^6GK5/, "通信网络", "SCALANCE"],
  [/^(EDS-\d|NPORT|UT-6|AS00SCM)/, "通信网络"],
  [/^(PNOZ|XPSAF|MINI MCR|G9SA)/, "安全隔离"],
  [/^(NU6|A9L|IPRD|CW4E?L)/, "浪涌保护"],
  [/^(SK\s*32|KT[OS]\s*011|HG\s*140)/, "散热温控"],
  [/^SZ\s*2500/, "辅材"],
  [/^(UK\s*\d|PTU?\s*[\d,]|USLKG|WDU|JF5|200[24]-)/, "端子"],
  [/^(PE-BAR|N-BAR)/, "汇流排"],
  [/^(ATS(01|22|48[0]?)|CMC-)/, "软启动器"],
  [/^NJR/, "软启动器", "NJR2-D"],
  [/^(LRD|LRN|JRS1D?|NXR)/, "热继电器"],
  [/^(RXZE|PYF|RS-NXJ|CZS)/, "继电器底座"],
  [/^(RXM|NXJ|CDZ|JSZ|NJB|CDXJ|CDJS|JYB|MY\d|G2R|PLC-RSC|H3CR|61F)/, "继电器"],
  [/^(LC1D|LC1N|LC1E|LC1F|NXC|NC1|CJX2S?|CJ20|3RT2|3RH2|AF\d+|A2X)/, "接触器"],
  [/^(ATV\d{2,3}|6SL3210-[15]B|6SL3210-1KE|MD\d{3}|ACS510|FC-\d|VLT|GD\d+|CHF|FR-[AEFD]|VFD)/, "变频器"],
  [/^(NDR|DRP|DR|RSP|RS[P]?R|LRS|NES|MDR|HDR|EDR|SDR|S|6EP\d|ABL8|QUINT|ESSENTIAL-PS|TRIO-PS|UNO-PS|AS-PS)-?/, "电源"],
  [/^(GV2|NS2|CDV2)/, "断路器"],
  [/^(NSC\d|NSX\d|CVS\d|EZD\d|NS\d|\d+P\s*VEA\b|VEA\b)/, "断路器"],
  [/^(NXB-?\d+|NXM|NM\d|A9F|EA9|EZD|NSX|DZ47(?!X)|CDB\d|CDM\d|NBH|S20\d|5SY\d|IC65|IMNV|MVMN|OUVT|WATSN)/, "断路器"],
  [/^(XB2B?|LAY5S?|NP2|ND16|LW)/, "按钮指示"],
  [/^(RT\d+|RS\d+)/, "熔断器"],
  [/^(BH|LMK)/, "互感器"],
  [/^NX10/, "箱体", "NX10"],
  [/^(DZ47X|AC30)/, "插座"],
  [/^\d+V\//, "变压器", "BK"],
  [/^(6L2|E5CC|PD666)/, "仪表"],
  [/^(AL|AX|OF|LADN|GVAD|GVAE|A9V|VIGI|IOF)/, "附件"],
];

const prefixes = {
  PLC: "A",
  断路器: "QF",
  电源: "PS",
  继电器: "KA",
  继电器底座: "KA",
  接触器: "KM",
  热继电器: "FR",
  变频器: "U",
  软启动器: "SS",
  伺服步进: "SV",
  HMI触摸屏: "HMI",
  按钮指示: "SB",
  端子: "X",
  汇流排: "PE",
  通信网络: "SW",
  安全隔离: "KS",
  浪涌保护: "F",
  散热温控: "E",
  熔断器: "FU",
  互感器: "TA",
  变压器: "T",
  仪表: "P",
  插座: "XS",
  辅材: "EL",
  铭牌: "NP",
};

const r1 = (n) => Math.round(n * 10) / 10;

function row(names, x0, x1, y, dir, z = 42, wLimit = 9999, hLimit = 9999) {
  const cy = r1(Math.max(1, Math.min(hLimit - 1, y)));
  const clampX = (v) => r1(Math.max(0.5, Math.min(wLimit - 0.5, v)));
  if (names.length === 1) return [[names[0], clampX((x0 + x1) / 2), cy, dir, z]];
  const stepX = (x1 - x0) / (names.length - 1);
  return names.map((n, i) => [n, clampX(x0 + i * stepX), cy, dir, z]);
}

export function inferPins(r, cat) {
  if (Array.isArray(r.pins) && r.pins.length) return null;
  const w = Number(r.w),
    h = Number(r.h),
    m = (r.model || "").toUpperCase(),
    name = r.name || "";
  if (!(w > 0 && h > 0)) return null;

  if (cat === "断路器") {
    const poles = Math.min(4, Math.max(1, Math.round(w / 18)));
    if (w >= 70 && h >= 120) {
      return [
        ...row(["1", "3", "5"], 18, w - 18, h - 10, "上", 40),
        ...row(["2", "4", "6"], 18, w - 18, 10, "下", 40),
      ];
    }
    const dx = w / poles;
    const pins = [];
    for (let i = 0; i < poles; i++) {
      const cx = r1((i + 0.5) * dx);
      pins.push([String(i * 2 + 1), cx, r1(h - 7), "上", 42]);
      pins.push([String(i * 2 + 2), cx, 7, "下", 42]);
    }
    return pins;
  }

  if (cat === "接触器") {
    return [
      ...row(["1/L1", "3/L2", "5/L3", "13NO", "A1"], 6, w - 6, h - 7, "上", 46),
      ...row(["2/T1", "4/T2", "6/T3", "14NO", "A2"], 6, w - 6, 7, "下", 46),
    ];
  }

  if (cat === "热继电器") {
    return [
      ...row(["1/L1", "3/L2", "5/L3"], 8, w - 8, h - 6, "上", 44),
      ...row(["2/T1", "4/T2", "6/T3", "95", "96", "97", "98"], 5, w - 5, 7, "下", 44),
    ];
  }

  if (cat === "电源") {
    if (/^(LRS|NES|S-)/.test(m)) {
      return row(["L", "N", "PE", "-V", "-V", "+V", "+V"], 8, w - 8, 7, "下", 18);
    }
    return [
      ...row(["+V1", "+V2", "-V1", "-V2"], 7, w - 7, h - 7, "上", 48),
      ...row(["PE", "N", "L"], 7, w - 7, 7, "下", 48),
    ];
  }

  if (cat === "继电器" || cat === "继电器底座") {
    const fourPole = /4|14/.test(m) || w >= 28;
    const top = fourPole ? ["11", "21", "31", "41", "14", "24", "34", "44"] : ["11", "21", "14", "24"];
    const bot = fourPole ? ["A1", "12", "22", "32", "42", "A2"] : ["A1", "12", "22", "A2"];
    return [
      ...row(top, 4, w - 4, h - 5, "上", 24),
      ...row(bot, 4, w - 4, 5, "下", 24),
    ];
  }

  if (cat === "按钮指示") {
    if (/灯|XB2BV|ND16/.test(m + name)) {
      return [
        ["X1", r1(w * 0.33), r1(h * 0.5), "下", 12],
        ["X2", r1(w * 0.67), r1(h * 0.5), "下", 12],
      ];
    }
    if (/停|急停|42|542/.test(m + name)) {
      return [
        ["11", r1(w * 0.33), r1(h * 0.5), "下", 12],
        ["12", r1(w * 0.67), r1(h * 0.5), "下", 12],
      ];
    }
    return [
      ["13", r1(w * 0.33), r1(h * 0.5), "下", 12],
      ["14", r1(w * 0.67), r1(h * 0.5), "下", 12],
    ];
  }

  if (cat === "变频器") {
    return [
      ...row(["R/L1", "S/L2", "T/L3"], 12, w * 0.45, 18, "下", 45),
      ...row(["U", "V", "W"], w * 0.55, w - 12, 18, "下", 45),
      ...row(["DI1", "DI2", "COM", "+24V", "AI1", "GND"], 12, w - 12, 8, "下", 52),
    ];
  }

  if (cat === "软启动器") {
    return [
      ...row(["1L1", "3L2", "5L3"], 16, w - 16, h - 10, "上", 48),
      ...row(["2T1", "4T2", "6T3", "A1", "A2"], 14, w - 14, 10, "下", 48),
    ];
  }

  if (cat === "熔断器") {
    const poles = Math.min(4, Math.max(1, Math.round(w / 18)));
    const dx = w / poles;
    const pins = [];
    for (let i = 0; i < poles; i++) {
      const cx = r1((i + 0.5) * dx);
      pins.push([String(i * 2 + 1), cx, r1(h - 6), "上", 34]);
      pins.push([String(i * 2 + 2), cx, 6, "下", 34]);
    }
    return pins;
  }

  if (cat === "互感器") {
    return [
      ["S1", r1(w * 0.3), r1(h - 6), "上", 22],
      ["S2", r1(w * 0.7), r1(h - 6), "上", 22],
    ];
  }

  if (cat === "仪表") {
    return [
      ["L", r1(w * 0.33), 8, "下", 12],
      ["N", r1(w * 0.67), 8, "下", 12],
    ];
  }

  if (cat === "PLC") {
    const tagText = m + " " + name.toUpperCase();
    const xPad = Math.min(8, Math.max(3.5, r1(w * 0.12)));
    const x0 = xPad;
    const x1 = Math.max(x0 + 4, r1(w - xPad));
    if (/AI|AE|231|331|531|3AE/.test(tagText)) {
      return [
        ...row(["L+", "M", "AI0+", "AI0-"], x0, x1, h - 6, "上", 38),
        ...row(["AI1+", "AI1-", "AI2+", "AI2-"], x0, x1, 6, "下", 38),
      ];
    }
    if (/AQ|AO|232|332|532|3AQ/.test(tagText)) {
      return [
        ...row(["L+", "M", "AQ0+", "M0"], x0, x1, h - 6, "上", 38),
        ...row(["AQ1+", "M1"], x0, x1, 6, "下", 38),
      ];
    }
    if (/2DE|221|321|521|131|\bDI\b|输入/.test(tagText) && !/DO|DQ|2DR|2QR|输出/.test(tagText)) {
      return [
        ...row(["L+", "M", "I1.0", "I1.1", "I1.2", "I1.3"], x0, x1, h - 6, "上", 38),
        ...row(["1M", "I1.4", "I1.5", "I1.6", "I1.7"], x0, x1, 6, "下", 38),
      ];
    }
    if (/2DR|2QR|222|322|522|132|\bDO\b|\bDQ\b|输出/.test(tagText) && !/DI|2DE|输入/.test(tagText)) {
      return [
        ...row(["1L+", "1M", "Q1.0", "Q1.1", "Q1.2", "Q1.3"], x0, x1, h - 6, "上", 38),
        ...row(["2L+", "Q1.4", "Q1.5", "Q1.6", "Q1.7"], x0, x1, 6, "下", 38),
      ];
    }
    if (w >= 45) {
      return [
        ...row(["L+", "M", "I0.0", "I0.1", "I0.2", "I0.3"], 6, w - 6, h - 6, "上", 38),
        ...row(["Q0.0", "Q0.1", "Q0.2", "Q0.3"], 8, w - 8, 6, "下", 38),
      ];
    }
    return [
      ...row(["L+", "M", "I1.0", "I1.1", "I1.2", "I1.3"], x0, x1, h - 6, "上", 36),
      ...row(["1L+", "Q1.0", "Q1.1", "Q1.2", "Q1.3"], x0, x1, 6, "下", 36),
    ];
  }

  if (cat === "浪涌保护") {
    return [
      ...row(["L", "N"], 6, Math.max(10, w - 6), h - 6, "上", 32, w, h),
      ["PE", r1(w / 2), Math.min(h - 1, 6), "下", 32],
    ];
  }

  if (cat === "伺服步进") {
    const xPad = Math.min(8, Math.max(3, w * 0.1));
    const topNames = w >= 42 ? ["L1", "L2", "L3", "PE"] : ["L1", "L2", "PE"];
    const botNames = w >= 55 ? ["U", "V", "W", "24V", "0V", "DI1"] : ["U", "V", "W"];
    return [
      ...row(topNames, xPad, Math.max(xPad + 4, w - xPad), h - 8, "上", 46, w, h),
      ...row(botNames, xPad, Math.max(xPad + 4, w - xPad), 8, "下", 46, w, h),
    ];
  }

  if (cat === "变压器") {
    const xPad = Math.min(18, Math.max(6, w * 0.16));
    return [
      ...row(["L1", "L2"], xPad, Math.max(xPad + 6, w - xPad), h - 8, "上", 42, w, h),
      ...row(["U", "V", "PE"], xPad, Math.max(xPad + 6, w - xPad), 8, "下", 42, w, h),
    ];
  }

  if (cat === "端子") {
    const cnt = Math.max(1, Math.min(24, Math.round(w / 5.5)));
    const stepX = w / cnt;
    const out = [];
    for (let i = 0; i < cnt; i++) {
      const cx = r1(Math.max(0.5, Math.min(w - 0.5, (i + 0.5) * stepX)));
      out.push([`上${i + 1}`, cx, r1(Math.max(1, h - 5.5)), "上", 28]);
      out.push([`下${i + 1}`, cx, r1(Math.min(h - 1, 5.5)), "下", 28]);
    }
    return out;
  }

  if (cat === "HMI触摸屏") {
    const xPad = Math.min(24, Math.max(8, w * 0.18));
    return row(["24V+", "0V", "PE", "LAN"], xPad, Math.max(xPad + 8, w - xPad), 10, "下", 12, w, h);
  }

  if (cat === "插座") {
    const xPad = Math.min(8, Math.max(4, w * 0.15));
    return row(["L", "N", "PE"], xPad, Math.max(xPad + 4, w - xPad), 8, "下", 24, w, h);
  }

  if (cat === "安全隔离") {
    const xPad = Math.min(5, Math.max(2.5, w * 0.12));
    return [
      ...row(w >= 22 ? ["A1", "A2", "S11", "S12"] : ["A1", "A2"], xPad, Math.max(xPad + 4, w - xPad), h - 6, "上", 38, w, h),
      ...row(w >= 22 ? ["13", "14", "23", "24"] : ["13", "14"], xPad, Math.max(xPad + 4, w - xPad), 6, "下", 38, w, h),
    ];
  }

  if (cat === "通信网络") {
    const xPad = Math.min(8, Math.max(3, w * 0.15));
    return row(["L+", "M", "PE"], xPad, Math.max(xPad + 4, w - xPad), h - 6, "上", 28, w, h);
  }

  if (cat === "散热温控") {
    const xPad = Math.min(12, Math.max(3, w * 0.2));
    return row(["L", "N"], xPad, Math.max(xPad + 4, w - xPad), Math.min(12, h * 0.25), "下", 16, w, h);
  }

  if (cat === "附件") {
    if (/VIGI|漏电/i.test(m + name) && w >= 30) {
      return [
        ...row(["1", "3", "5"], 6, Math.max(10, w - 6), h - 6, "上", 36, w, h),
        ...row(["2", "4", "6"], 6, Math.max(10, w - 6), 6, "下", 36, w, h),
      ];
    }
    if (w < 14) {
      return [
        ["11", r1(w / 2), r1(Math.max(1, h - 6)), "上", 28],
        ["12", r1(w / 2), r1(Math.min(h - 1, 6)), "下", 28],
      ];
    }
    return [
      ...row(["11", "12"], 3, Math.max(5, w - 3), h - 6, "上", 28, w, h),
      ...row(["13", "14"], 3, Math.max(5, w - 3), 6, "下", 28, w, h),
    ];
  }

  if (cat === "其他") {
    const xPad = Math.min(10, Math.max(2, w * 0.18));
    if (w >= 28) {
      return [
        ...row(["1", "3"], xPad, Math.max(xPad + 4, w - xPad), h - 7, "上", 32, w, h),
        ...row(["2", "4"], xPad, Math.max(xPad + 4, w - xPad), 7, "下", 32, w, h),
      ];
    }
    return [
      ["1", r1(w / 2), r1(Math.max(1, h - 6)), "上", 28],
      ["2", r1(w / 2), r1(Math.min(h - 1, 6)), "下", 28],
    ];
  }

  return null;
}

const BAD_3D_IDS = new Set([
  "RXM2LB2BD",
  "RXM2LB2P7",
  "SCH.RXM2AB2BD",
]);

export function isBad3D(r, cat = r.cat) {
  const id = r.id || "";
  if (BAD_3D_IDS.has(id) && r.mesh) return true;
  if (r.mesh && r.axes && r.axes !== "012" && r.review) return true;
  if (cat === "变频器" && r.axes && r.axes !== "012") return true;
  return false;
}

export function hasHealthy3D(r, cat = r.cat) {
  if (isBad3D(r, cat)) return false;
  return Boolean(
    r.mesh ||
      r.libPath ||
      r.kind === "terminal" ||
      (Number(r.w) > 0 && Number(r.h) > 0 && (Number(r.d) > 0 || (Array.isArray(r.pins) && r.pins.length > 0))),
  );
}

export function classify(r) {
  const m = (r.model || "").toUpperCase();
  const entry = classes.find(([rx]) => rx.test(m));
  const brand =
    brandMap[r.brand?.toUpperCase()] ||
    r.brand ||
    "待核实";
  const cat = r.cat || entry?.[1] || "其他";
  const series =
    r.seriesRaw ||
    entry?.[2] ||
    m.match(entry?.[0] || /^[A-Z]+\d*/)?.[0] ||
    "未分组";
  const prefix = prefixes[cat] || "K";

  const rawName = (r.name || "").trim();
  const hasBrandPrefix = rawName.startsWith(brand);
  const label =
    cat === "PLC" && m.startsWith("6ES7288")
      ? m.includes("-1SR")
        ? rawName
        : "扩展模块 " + m.split("-")[1]
      : rawName && rawName.toUpperCase() !== m
        ? rawName
        : cat === "其他" || cat === "按钮指示"
          ? rawName || r.model
          : cat === "电源"
            ? "开关电源"
            : cat;

  const fullName = hasBrandPrefix || brand === "待核实" || brand === "通用" ? label : brand + " " + label;
  const inferred = inferPins(r, cat);
  const pins = Array.isArray(r.pins) && r.pins.length ? r.pins : inferred || [];
  const bad3d = isBad3D(r, cat);
  const healthy3d = hasHealthy3D(r, cat);
  const pinSource =
    r.pinSource ||
    (Array.isArray(r.pins) && r.pins.length
      ? r.source === "本机西门子 EDZ"
        ? "厂家宏"
        : "已定义"
      : inferred
        ? "自动推算(待复核)"
        : "");

  return {
    ...r,
    brand,
    cat,
    series: series.replace(/-$/, ""),
    prefix,
    name: fullName,
    pins,
    pinSource,
    bad3d,
    healthy3d,
    kind: cat === "端子" ? r.kind || "part" : "part",
  };
}

export function reviewProject(p, parts) {
  const catalog = new Map(parts.map((o) => [o.id, o]));
  const notes = [];
  for (const o of p.items) {
    if (o.kind !== "part") continue;
    const ref = catalog.get(o.id) || o;
    if (ref.review)
      notes.push(o.tag + " 库尺寸与 CAD 包络存在差异，请核对安装尺寸");
    else if (ref.cadOnly) notes.push(o.tag + " 使用 STEP 包络，安装尺寸待核对");
    if (o.cat === "铭牌" || /SK 3238\.200/.test(o.model || "")) continue;
    if (!o.pins.length) notes.push(o.tag + " 尚无接线点，请核对是否需要补点");
    else if (/待复核/.test(o.pinSource || ref.pinSource || ""))
      notes.push(o.tag + " 端子采用标准模板/推算，施工前请按实物复核");
  }
  const n = p.lines.filter((l) => !l.role || l.role === "none").length;
  if (n) notes.push(n + " 条线未指定回路用途，请从下方接线表选择并设置");
  return notes;
}

export function trustBadge(o) {
  if (!o || o.kind === "rail" || o.kind === "duct") {
    return { level: "verified", icon: "🟢", label: "已验证", color: "#15803d" };
  }
  const cat = o.cat || "";
  const has3d = hasHealthy3D(o, cat);
  const hasPins = Array.isArray(o.pins) && o.pins.length > 0;
  if (cat === "铭牌" || /SK 3238\.200/.test(o.model || "")) {
    return has3d
      ? { level: "verified", icon: "🟢", label: "已验证", color: "#15803d" }
      : { level: "review", icon: "🟡", label: "待复核", color: "#b45309" };
  }
  if (!hasPins && !has3d) {
    return { level: "missing", icon: "🔴", label: "资料缺失", color: "#dc2626" };
  }
  if (!hasPins) {
    return { level: "missing", icon: "🔴", label: "缺接线点", color: "#dc2626" };
  }
  if (has3d && !o.review && !o.cadOnly && !/待复核/.test(o.pinSource || "")) {
    return { level: "verified", icon: "🟢", label: "已验证", color: "#15803d" };
  }
  if (has3d && (o.mesh || o.libPath)) {
    return { level: "factory", icon: "🔵", label: "原厂模型", color: "#1d4ed8" };
  }
  return { level: "review", icon: "🟡", label: "待复核", color: "#b45309" };
}

export function inferWireRole(itemA, pinA, itemB, pinB) {
  const nA = String(pinA?.[0] || "").trim().toUpperCase();
  const nB = String(pinB?.[0] || "").trim().toUpperCase();
  const names = [nA, nB];
  const cats = [itemA?.cat || "", itemB?.cat || ""];

  const pick = (role, gauge) => ({
    role,
    color: wiring[role][2],
    gauge,
    label: wiring[role][0],
  });

  if (names.some((n) => /^(PE\d*'?|FG|GND_PE)$/.test(n)) || cats.includes("汇流排")) {
    if (names.some((n) => /^N\d*$/.test(n))) return pick("neutral", "2.5 mm²");
    return pick("earth", "2.5 mm²");
  }
  if (names.some((n) => /^([12]\/?L1|[12]\/?T1|L1|U|U\/T1|R\/L1)$/.test(n))) return pick("l1", "2.5 mm²");
  if (names.some((n) => /^([34]\/?L2|[34]\/?T2|L2|V|V\/T2|S\/L2)$/.test(n))) return pick("l2", "2.5 mm²");
  if (names.some((n) => /^([56]\/?L3|[56]\/?T3|L3|W|W\/T3|T\/L3)$/.test(n))) return pick("l3", "2.5 mm²");
  if (names.some((n) => /^(N\d*|零)$/.test(n))) return pick("neutral", "1.5 mm²");
  if (names.some((n) => /^(\+24V|\+V\d*|24\+|L\+|1L\+|V\+|V1\+)$/.test(n))) return pick("plus", "1.0 mm²");
  if (names.some((n) => /^(0V|-V\d*|M|1M|V-|V1-)$/.test(n))) return pick("zero", "1.0 mm²");
  if (
    names.some((n) => /^(A1|A2|11|12|13|14|21|22|95|96|97|98|I\d+\.\d+|Q\d+\.\d+|DI\d*|DO\d*|X\d+|Y\d+)$/.test(n)) ||
    cats.some((c) => ["按钮指示", "继电器", "继电器底座", "PLC", "通信网络", "安全隔离"].includes(c))
  ) {
    return pick("control", "1.0 mm²");
  }
  if (
    names.some((n) => /^(L|1|2|3|4|5|6)$/.test(n)) &&
    cats.some((c) => ["断路器", "接触器", "熔断器", "电源", "变频器", "软启动器"].includes(c))
  ) {
    return pick("power", "2.5 mm²");
  }
  return pick("none", "1.0 mm²");
}


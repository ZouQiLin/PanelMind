import { uid } from "../core/model.js";
import { downloadText } from "./export.js";

const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

export const NAMEPLATE_STYLES = {
  black: {
    label: "黑底白字（亚克力/双色板）",
    bg: "#181d22",
    bg1: "#2b323a",
    bg2: "#171b20",
    bg3: "#111418",
    fg: "#f8fafc",
    sub: "#cbd5e1",
    border: "#94a3b8",
    accent: "#14b8a6",
    headBg: "rgba(255,255,255,0.06)",
  },
  silver: {
    label: "拉丝银铝（阳极氧化/丝印）",
    bg: "#d9dfe5",
    bg1: "#f3f6f8",
    bg2: "#dce2e8",
    bg3: "#c9d2db",
    fg: "#0f172a",
    sub: "#334155",
    border: "#475569",
    accent: "#007d78",
    headBg: "rgba(15,23,42,0.06)",
  },
  stainless: {
    label: "304不锈钢拉丝（黑字腐蚀）",
    bg: "#cfd6dd",
    bg1: "#e5eaef",
    bg2: "#c6cfd8",
    bg3: "#adb8c3",
    fg: "#0f172a",
    sub: "#1e293b",
    border: "#334155",
    accent: "#0f172a",
    headBg: "rgba(15,23,42,0.08)",
  },
  blue: {
    label: "工业蓝底白字（双色板）",
    bg: "#0f4c81",
    bg1: "#145ea0",
    bg2: "#0d4477",
    bg3: "#082e54",
    fg: "#ffffff",
    sub: "#dbeafe",
    border: "#cbd5e1",
    accent: "#38bdf8",
    headBg: "rgba(255,255,255,0.09)",
  },
  red: {
    label: "警示红底白字（高压/消防警示）",
    bg: "#b91c1c",
    bg1: "#dc2626",
    bg2: "#b91c1c",
    bg3: "#881313",
    fg: "#ffffff",
    sub: "#fee2e2",
    border: "#fecaca",
    accent: "#facc15",
    headBg: "rgba(255,255,255,0.12)",
  },
  yellow: {
    label: "黄底黑字（急停/安全警示）",
    bg: "#facc15",
    bg1: "#fde047",
    bg2: "#facc15",
    bg3: "#eab308",
    fg: "#111827",
    sub: "#1f2937",
    border: "#1e293b",
    accent: "#b91c1c",
    headBg: "rgba(0,0,0,0.07)",
  },
  gold: {
    label: "拉丝香槟金（铝牌黑字）",
    bg: "#d8bd7b",
    bg1: "#ebd8a2",
    bg2: "#d6b974",
    bg3: "#b8974c",
    fg: "#1c1917",
    sub: "#292524",
    border: "#57431f",
    accent: "#78350f",
    headBg: "rgba(28,25,23,0.08)",
  },
  white: {
    label: "白底黑字（标准PVC/铝塑牌）",
    bg: "#f8fafc",
    bg1: "#ffffff",
    bg2: "#f1f5f9",
    bg3: "#e2e8f0",
    fg: "#0f172a",
    sub: "#334155",
    border: "#475569",
    accent: "#0f4c81",
    headBg: "rgba(15,76,129,0.07)",
  },
};

export const NAMEPLATE_SPECS = [
  { id: "180x90", label: "180×90 mm（大型总控柜主铭牌）", w: 180, h: 90, holes: 4, defaultTemplate: "gb_table" },
  { id: "160x80", label: "160×80 mm（国标表格主铭牌）", w: 160, h: 80, holes: 4, defaultTemplate: "gb_table" },
  { id: "150x75", label: "150×75 mm（经典 2:1 控制柜主牌）", w: 150, h: 75, holes: 4, defaultTemplate: "classic_center" },
  { id: "120x60", label: "120×60 mm（中型配电箱主铭牌）", w: 120, h: 60, holes: 4, defaultTemplate: "modern_left" },
  { id: "100x50", label: "100×50 mm（小型控制箱主牌）", w: 100, h: 50, holes: 4, defaultTemplate: "classic_center" },
  { id: "80x40", label: "80×40 mm（分回路/功能区标识牌）", w: 80, h: 40, holes: 2, defaultTemplate: "small_tag" },
  { id: "80x30", label: "80×30 mm（柜号/回路长条牌）", w: 80, h: 30, holes: 2, defaultTemplate: "small_tag" },
  { id: "60x25", label: "60×25 mm（按钮/仪表标牌·背胶）", w: 60, h: 25, holes: 0, defaultTemplate: "small_tag" },
  { id: "50x20", label: "50×20 mm（小型开关标牌·背胶）", w: 50, h: 20, holes: 0, defaultTemplate: "small_tag" },
];

export const NAMEPLATE_TEMPLATES = [
  { id: "gb_table", label: "国标表格铭牌（双列参数表）", recommendedStyle: "silver", recommendedSpec: "160x80" },
  { id: "classic_center", label: "经典居中成套铭牌", recommendedStyle: "black", recommendedSpec: "150x75" },
  { id: "modern_left", label: "现代左对齐工程牌（带徽标）", recommendedStyle: "blue", recommendedSpec: "160x80" },
  { id: "equipment_spec", label: "机电设备总牌（抬头栏+底栏）", recommendedStyle: "stainless", recommendedSpec: "180x90" },
  { id: "warning_plate", label: "安全警示/带电操作牌", recommendedStyle: "yellow", recommendedSpec: "120x60" },
  { id: "small_tag", label: "小型设备/回路标牌", recommendedStyle: "black", recommendedSpec: "80x30" },
];

export function createDefaultNameplateFields(p) {
  const ym = new Date().toISOString().slice(0, 7);
  const sn = `SN-${ym.replace("-", "")}-001`;
  const dims = `${p?.width || 800}×${p?.height || 2000}×${p?.depth || 600}mm`;
  return [
    {
      key: "deviceName",
      label: "设备名称",
      value: p?.name || "PLC 自动控制柜",
      enabled: true,
      role: "title",
      presets: ["PLC 自动控制柜", "变频调速控制柜", "低压动力配电柜", "恒压供水控制柜", "消防泵控制柜"],
    },
    {
      key: "model",
      label: "型号规格",
      value: "GGD-PLC-01",
      enabled: true,
      role: "param",
      presets: ["GGD-PLC-01", "XL-21", "MNS-2.0", "GCS-380", "PM-800"],
    },
    {
      key: "voltage",
      label: "额定电压",
      value: "AC380V",
      enabled: true,
      role: "param",
      presets: ["AC380V", "AC220V", "AC400V", "AC380V / 220V", "AC690V", "DC24V"],
    },
    {
      key: "ctrlVoltage",
      label: "控制电压",
      value: "DC24V",
      enabled: true,
      role: "param",
      presets: ["DC24V", "AC220V", "AC24V", "AC110V"],
    },
    {
      key: "freq",
      label: "额定频率",
      value: "50Hz",
      enabled: true,
      role: "param",
      presets: ["50Hz", "60Hz", "50/60Hz"],
    },
    {
      key: "current",
      label: "额定电流",
      value: "32A",
      enabled: true,
      role: "param",
      presets: ["16A", "32A", "63A", "100A", "160A", "250A", "400A"],
    },
    {
      key: "power",
      label: "额定功率",
      value: "15kW",
      enabled: false,
      role: "param",
      presets: ["5.5kW", "7.5kW", "15kW", "22kW", "30kW", "55kW", "75kW"],
    },
    {
      key: "ip",
      label: "防护等级",
      value: "IP54",
      enabled: true,
      role: "param",
      presets: ["IP30", "IP42", "IP54", "IP55", "IP65"],
    },
    {
      key: "standard",
      label: "执行标准",
      value: "GB/T 7251.1",
      enabled: true,
      role: "param",
      presets: ["GB/T 7251.1", "GB 5226.1", "GB/T 7251.12", "IEC 61439-1"],
    },
    {
      key: "size",
      label: "外形尺寸",
      value: dims,
      enabled: false,
      role: "param",
      presets: [dims, "800×2000×600mm", "600×1800×500mm", "1000×2200×800mm"],
    },
    {
      key: "serial",
      label: "出厂编号",
      value: sn,
      enabled: true,
      role: "param",
      presets: [sn],
    },
    {
      key: "date",
      label: "生产日期",
      value: ym,
      enabled: false,
      role: "param",
      presets: [ym],
    },
    {
      key: "maker",
      label: "制造厂商",
      value: "PanelMind 智能电气有限公司",
      enabled: true,
      role: "footer",
      presets: ["PanelMind 智能电气有限公司"],
    },
    {
      key: "phone",
      label: "联系电话",
      value: "400-800-0000",
      enabled: false,
      role: "footer",
      presets: ["400-800-0000"],
    },
  ];
}

export function buildNameplateElements({
  templateId = "gb_table",
  w = 160,
  h = 80,
  fields = [],
  mountHoles = 4,
} = {}) {
  const pw = Math.max(30, Number(w) || 160);
  const ph = Math.max(14, Number(h) || 80);
  const holes = mountHoles === undefined ? (ph >= 36 ? 4 : ph >= 28 ? 2 : 0) : Number(mountHoles);
  const enabled = (fields || []).filter((f) => f && f.enabled);
  const titleField = enabled.find((f) => f.role === "title");
  const paramFields = enabled.filter((f) => f.role === "param");
  const footerFields = enabled.filter((f) => f.role === "footer");
  const stdField = enabled.find((f) => f.key === "standard");
  const modelField = enabled.find((f) => f.key === "model");

  const padX = holes === 2 ? 9.5 : 6.5;
  const innerW = Math.max(20, r1(pw - padX * 2));
  const topY = holes === 4 ? 6.5 : 4;
  const botLimit = holes === 4 ? ph - 5.5 : ph - 3.5;
  const footerText = footerFields
    .map((f) => (f.key === "phone" ? `Tel:${f.value}` : f.value))
    .filter(Boolean)
    .join("   ");

  const els = [];
  let seq = 1;
  const nextId = () => "np_" + seq++;

  const addGridRows = (startY, endY, cols) => {
    if (!paramFields.length || endY - startY < 5) return;
    const rows = Math.ceil(paramFields.length / cols);
    const rowH = (endY - startY) / rows;
    const colW = innerW / cols;
    const fs = r1(Math.max(2.6, Math.min(4.2, rowH * 0.44)));
    for (let i = 0; i < paramFields.length; i++) {
      const f = paramFields[i];
      const rIdx = Math.floor(i / cols);
      const cIdx = i % cols;
      const cellX = padX + cIdx * colW;
      const cellY = startY + rIdx * rowH;
      const cy = r1(cellY + rowH * 0.5 + fs * 0.35);
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: f.key,
        type: "text",
        text: `${f.label}：${f.value}`,
        x: r1(cellX + 2),
        y: cy,
        fontSize: fs,
        align: "left",
        bold: false,
        tone: "sub",
        color: "",
      });
    }
  };

  if (templateId === "gb_table") {
    const hasTitle = !!titleField;
    const hasFooter = !!footerText;
    const headerH = hasTitle ? Math.max(9, Math.min(18, r1(ph * 0.22))) : 0;
    const footH = hasFooter ? Math.max(6.5, Math.min(10.5, r1(ph * 0.13))) : 0;

    if (hasTitle) {
      els.push({
        id: nextId(),
        auto: true,
        type: "rect",
        x: r1(padX),
        y: r1(topY),
        w: innerW,
        h: headerH,
        rx: 0.5,
        fillToken: "headBg",
        strokeToken: "border",
        strokeWidth: 0.45,
      });
      const titleFs = r1(Math.max(3.6, Math.min(8.2, headerH * 0.46)));
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: titleField.key,
        type: "text",
        text: titleField.value,
        x: r1(pw / 2),
        y: r1(topY + headerH * 0.5 + titleFs * 0.36),
        fontSize: titleFs,
        align: "center",
        bold: true,
        tone: "fg",
        color: "",
      });
    }

    const tableY = r1(topY + headerH);
    const tableBot = r1(botLimit - (hasFooter ? footH + 1.2 : 0.4));
    const tableH = Math.max(8, r1(tableBot - tableY));

    if (paramFields.length > 0 && tableH >= 8) {
      els.push({
        id: nextId(),
        auto: true,
        type: "rect",
        x: r1(padX),
        y: tableY,
        w: innerW,
        h: tableH,
        rx: 0,
        fillToken: "",
        strokeToken: "border",
        strokeWidth: 0.45,
      });
      const cols = pw >= 110 && paramFields.length >= 3 ? 2 : 1;
      const rows = Math.ceil(paramFields.length / cols);
      const rowH = tableH / rows;
      const colW = innerW / cols;
      const labelW = r1(Math.max(15, Math.min(28, colW * 0.4)));
      const fs = r1(Math.max(2.5, Math.min(4.0, rowH * 0.44)));

      for (let r = 1; r < rows; r++) {
        els.push({
          id: nextId(),
          auto: true,
          type: "divider",
          x: r1(padX),
          y: r1(tableY + r * rowH),
          w: innerW,
          h: 0.35,
          tone: "border",
          color: "",
        });
      }
      if (cols === 2) {
        els.push({
          id: nextId(),
          auto: true,
          type: "vline",
          x: r1(padX + colW),
          y: tableY,
          w: 0.4,
          h: tableH,
          tone: "border",
          color: "",
        });
      }
      for (let c = 0; c < cols; c++) {
        els.push({
          id: nextId(),
          auto: true,
          type: "vline",
          x: r1(padX + c * colW + labelW),
          y: tableY,
          w: 0.32,
          h: tableH,
          tone: "border",
          color: "",
        });
      }
      for (let i = 0; i < paramFields.length; i++) {
        const f = paramFields[i];
        const rIdx = Math.floor(i / cols);
        const cIdx = i % cols;
        const cx = padX + cIdx * colW;
        const cy = r1(tableY + rIdx * rowH + rowH * 0.5 + fs * 0.35);
        els.push({
          id: nextId(),
          auto: true,
          fieldKey: `${f.key}_lbl`,
          type: "text",
          text: f.label,
          x: r1(cx + labelW / 2),
          y: cy,
          fontSize: fs,
          align: "center",
          bold: false,
          tone: "sub",
          color: "",
        });
        els.push({
          id: nextId(),
          auto: true,
          fieldKey: f.key,
          type: "text",
          text: f.value,
          x: r1(cx + labelW + 2.2),
          y: cy,
          fontSize: fs,
          align: "left",
          bold: true,
          tone: "fg",
          color: "",
        });
      }
    }

    if (hasFooter) {
      const fFs = r1(Math.max(2.6, Math.min(3.8, footH * 0.48)));
      els.push({
        id: nextId(),
        auto: true,
        type: "text",
        text: footerText,
        x: r1(pw / 2),
        y: r1(botLimit - 1.2),
        fontSize: fFs,
        align: "center",
        bold: false,
        tone: "sub",
        color: "",
      });
    }
    return els;
  }

  if (templateId === "classic_center") {
    const titleFs = r1(Math.max(3.8, Math.min(8.2, ph * 0.11)));
    let curY = topY + titleFs + 1.5;
    if (titleField) {
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: titleField.key,
        type: "text",
        text: titleField.value,
        x: r1(pw / 2),
        y: r1(curY),
        fontSize: titleFs,
        align: "center",
        bold: true,
        tone: "fg",
        color: "",
      });
      curY += 3.5;
      els.push({
        id: nextId(),
        auto: true,
        type: "divider",
        x: r1(padX + 4),
        y: r1(curY),
        w: Math.max(20, r1(innerW - 8)),
        h: 0.9,
        color: "",
      });
      curY += 4.5;
    }

    if (pw >= 120 && ph >= 55 && stdField) {
      els.push({
        id: nextId(),
        auto: true,
        type: "badge",
        text: stdField.value,
        x: r1(pw - padX - 24),
        y: r1(topY),
        w: 24,
        h: 7,
        fontSize: 2.9,
        color: "",
      });
    }

    const endY = botLimit - (footerText ? 7.5 : 1.5);
    const perLine = pw >= 115 && paramFields.length >= 3 ? 2 : 1;
    const linesTxt = [];
    for (let i = 0; i < paramFields.length; i += perLine) {
      linesTxt.push(
        paramFields
          .slice(i, i + perLine)
          .map((f) => `${f.label}：${f.value}`)
          .join("    "),
      );
    }
    if (linesTxt.length) {
      const span = Math.max(8, endY - curY);
      const step = span / linesTxt.length;
      const fs = r1(Math.max(2.7, Math.min(4.4, step * 0.48)));
      linesTxt.forEach((txt, idx) => {
        els.push({
          id: nextId(),
          auto: true,
          type: "text",
          text: txt,
          x: r1(pw / 2),
          y: r1(curY + step * (idx + 0.52)),
          fontSize: fs,
          align: "center",
          bold: false,
          tone: "sub",
          color: "",
        });
      });
    }

    if (footerText) {
      els.push({
        id: nextId(),
        auto: true,
        type: "text",
        text: footerText,
        x: r1(pw / 2),
        y: r1(botLimit - 1.5),
        fontSize: r1(Math.max(2.7, Math.min(3.8, ph * 0.05))),
        align: "center",
        bold: false,
        tone: "sub",
        color: "",
      });
    }
    return els;
  }

  if (templateId === "modern_left") {
    els.push({
      id: nextId(),
      auto: true,
      type: "rect",
      x: r1(padX),
      y: r1(topY),
      w: 2.2,
      h: Math.max(10, r1(botLimit - topY)),
      rx: 0.6,
      fillToken: "accent",
      strokeToken: "none",
    });

    const cx = r1(padX + 5.5);
    const cw = Math.max(20, r1(pw - cx - padX));
    const titleFs = r1(Math.max(3.8, Math.min(7.8, ph * 0.105)));
    let curY = topY + titleFs + 1;

    if (titleField) {
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: titleField.key,
        type: "text",
        text: titleField.value,
        x: cx,
        y: r1(curY),
        fontSize: titleFs,
        align: "left",
        bold: true,
        tone: "fg",
        color: "",
      });
      curY += 3.2;
      els.push({
        id: nextId(),
        auto: true,
        type: "divider",
        x: cx,
        y: r1(curY),
        w: cw,
        h: 0.8,
        color: "",
      });
      curY += 3.2;
    }

    if (pw >= 100 && stdField) {
      els.push({
        id: nextId(),
        auto: true,
        type: "badge",
        text: stdField.value,
        x: r1(pw - padX - 24),
        y: r1(topY),
        w: 24,
        h: 7,
        fontSize: 2.9,
        color: "",
      });
    }

    const endY = botLimit - (footerText ? 8 : 1.5);
    if (paramFields.length) {
      const cols = pw >= 110 && paramFields.length >= 3 ? 2 : 1;
      const rows = Math.ceil(paramFields.length / cols);
      const rowH = Math.max(4, (endY - curY) / rows);
      const colW = cw / cols;
      const fs = r1(Math.max(2.6, Math.min(4.1, rowH * 0.45)));
      paramFields.forEach((f, i) => {
        const rIdx = Math.floor(i / cols);
        const cIdx = i % cols;
        els.push({
          id: nextId(),
          auto: true,
          fieldKey: f.key,
          type: "text",
          text: `${f.label}：${f.value}`,
          x: r1(cx + cIdx * colW),
          y: r1(curY + rIdx * rowH + rowH * 0.52),
          fontSize: fs,
          align: "left",
          bold: false,
          tone: "sub",
          color: "",
        });
      });
    }

    if (footerText) {
      els.push({
        id: nextId(),
        auto: true,
        type: "divider",
        x: cx,
        y: r1(botLimit - 6),
        w: cw,
        h: 0.35,
        tone: "border",
        color: "",
      });
      els.push({
        id: nextId(),
        auto: true,
        type: "text",
        text: footerText,
        x: cx,
        y: r1(botLimit - 1.5),
        fontSize: r1(Math.max(2.7, Math.min(3.8, ph * 0.048))),
        align: "left",
        bold: false,
        tone: "sub",
        color: "",
      });
    }
    return els;
  }

  if (templateId === "equipment_spec") {
    const headerH = Math.max(10, Math.min(20, r1(ph * 0.24)));
    const footH = footerText ? Math.max(7.5, Math.min(12, r1(ph * 0.14))) : 0;
    els.push({
      id: nextId(),
      auto: true,
      type: "rect",
      x: r1(padX),
      y: r1(topY),
      w: innerW,
      h: headerH,
      rx: 0.6,
      fillToken: "headBg",
      strokeToken: "border",
      strokeWidth: 0.45,
    });
    if (titleField) {
      const titleFs = r1(Math.max(3.8, Math.min(8.4, headerH * 0.44)));
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: titleField.key,
        type: "text",
        text: titleField.value,
        x: r1(pw / 2),
        y: r1(topY + headerH * (modelField ? 0.46 : 0.62)),
        fontSize: titleFs,
        align: "center",
        bold: true,
        tone: "fg",
        color: "",
      });
      if (modelField) {
        els.push({
          id: nextId(),
          auto: true,
          type: "text",
          text: `${modelField.label}：${modelField.value}`,
          x: r1(pw / 2),
          y: r1(topY + headerH * 0.84),
          fontSize: r1(Math.max(2.6, Math.min(3.6, headerH * 0.22))),
          align: "center",
          bold: false,
          tone: "sub",
          color: "",
        });
      }
    }

    const bodyY = r1(topY + headerH + 1.5);
    const bodyBot = r1(botLimit - (footerText ? footH + 1.5 : 0.5));
    if (bodyBot - bodyY >= 8) {
      els.push({
        id: nextId(),
        auto: true,
        type: "rect",
        x: r1(padX),
        y: bodyY,
        w: innerW,
        h: r1(bodyBot - bodyY),
        rx: 0.4,
        fillToken: "",
        strokeToken: "border",
        strokeWidth: 0.35,
      });
      addGridRows(bodyY + 0.5, bodyBot - 0.5, pw >= 110 && paramFields.length >= 3 ? 2 : 1);
    }

    if (footerText) {
      const fy = r1(botLimit - footH);
      els.push({
        id: nextId(),
        auto: true,
        type: "rect",
        x: r1(padX),
        y: fy,
        w: innerW,
        h: footH,
        rx: 0.5,
        fillToken: "headBg",
        strokeToken: "border",
        strokeWidth: 0.4,
      });
      const fFs = r1(Math.max(2.7, Math.min(3.9, footH * 0.44)));
      els.push({
        id: nextId(),
        auto: true,
        type: "text",
        text: footerText,
        x: r1(pw / 2),
        y: r1(fy + footH * 0.5 + fFs * 0.35),
        fontSize: fFs,
        align: "center",
        bold: true,
        tone: "fg",
        color: "",
      });
    }
    return els;
  }

  if (templateId === "warning_plate") {
    els.push({
      id: nextId(),
      auto: true,
      type: "rect",
      x: r1(padX),
      y: r1(topY),
      w: innerW,
      h: 4.5,
      rx: 0.4,
      fillToken: "accent",
      strokeToken: "none",
    });
    const titleFs = r1(Math.max(4.0, Math.min(8.0, ph * 0.125)));
    let curY = topY + 7 + titleFs;
    if (titleField) {
      const raw = titleField.value || "安全操作警示";
      els.push({
        id: nextId(),
        auto: true,
        fieldKey: titleField.key,
        type: "text",
        text: raw.startsWith("⚠") ? raw : `⚠ ${raw}`,
        x: r1(pw / 2),
        y: r1(curY),
        fontSize: titleFs,
        align: "center",
        bold: true,
        tone: "fg",
        color: "",
      });
      curY += 3.5;
      els.push({
        id: nextId(),
        auto: true,
        type: "divider",
        x: r1(padX),
        y: r1(curY),
        w: innerW,
        h: 0.9,
        color: "",
      });
      curY += 4;
    }

    const endY = botLimit - (footerText ? 7.5 : 1.5);
    const keyParams = paramFields.slice(0, 4);
    if (keyParams.length) {
      const step = Math.max(5, (endY - curY) / keyParams.length);
      const fs = r1(Math.max(2.8, Math.min(4.4, step * 0.46)));
      keyParams.forEach((f, idx) => {
        els.push({
          id: nextId(),
          auto: true,
          fieldKey: f.key,
          type: "text",
          text: `${f.label}：${f.value}`,
          x: r1(pw / 2),
          y: r1(curY + step * (idx + 0.52)),
          fontSize: fs,
          align: "center",
          bold: idx === 0,
          tone: idx === 0 ? "fg" : "sub",
          color: "",
        });
      });
    }
    if (footerText) {
      els.push({
        id: nextId(),
        auto: true,
        type: "text",
        text: footerText,
        x: r1(pw / 2),
        y: r1(botLimit - 1.5),
        fontSize: r1(Math.max(2.6, Math.min(3.6, ph * 0.05))),
        align: "center",
        bold: false,
        tone: "sub",
        color: "",
      });
    }
    return els;
  }

  // small_tag (compact industrial device / circuit tag)
  els.push({
    id: nextId(),
    auto: true,
    type: "rect",
    x: r1(padX),
    y: r1(Math.max(2.2, topY - 1)),
    w: innerW,
    h: 1.5,
    rx: 0.3,
    fillToken: "accent",
    strokeToken: "none",
  });
  const subParts = paramFields
    .slice(0, 2)
    .map((f) => f.value)
    .filter(Boolean);
  const subText = subParts.join("  ·  ");
  if (titleField) {
    const tFs = r1(Math.max(3.6, Math.min(7.4, ph * (subText ? 0.28 : 0.36))));
    els.push({
      id: nextId(),
      auto: true,
      fieldKey: titleField.key,
      type: "text",
      text: titleField.value,
      x: r1(pw / 2),
      y: r1(ph * (subText ? 0.52 : 0.62)),
      fontSize: tFs,
      align: "center",
      bold: true,
      tone: "fg",
      color: "",
    });
  }
  if (subText) {
    const sFs = r1(Math.max(2.4, Math.min(4.2, ph * 0.16)));
    els.push({
      id: nextId(),
      auto: true,
      type: "text",
      text: subText,
      x: r1(pw / 2),
      y: r1(ph * 0.83),
      fontSize: sFs,
      align: "center",
      bold: false,
      tone: "sub",
      color: "",
    });
  }
  return els;
}

function nextNpTag(items) {
  let i = 1;
  while (items.some((o) => o.tag === "NP" + i)) i++;
  return "NP" + i;
}

export function createMainNameplate(p, cfg = {}) {
  const w = Math.max(30, Math.min(p.width - 20, Number(cfg.w) || 160));
  const h = Math.max(14, Math.min(p.height - 20, Number(cfg.h) || 80));
  const x = r1((p.width - w) / 2);
  const y = 24;
  const tag = nextNpTag(p.items);

  const item = {
    key: uid(),
    id: "NP.MAIN." + tag,
    kind: "part",
    cat: "铭牌",
    brand: cfg.maker || "PanelMind",
    series: "铭牌",
    model: cfg.code || "GB/T 7251",
    name: cfg.title || p.name || "电气控制柜",
    tag,
    face: 1,
    x,
    y,
    w,
    h,
    d: 2,
    pins: [],
    pinSource: "铭牌",
    plateMeta: {
      variant: "main",
      style: cfg.style || "black",
      templateId: cfg.templateId || "gb_table",
      specId: cfg.specId || `${w}x${h}`,
      mountHoles: cfg.mountHoles !== undefined ? Number(cfg.mountHoles) : 4,
      title: cfg.title || p.name || "电气控制柜",
      voltage: cfg.voltage || "AC380V / 50Hz / DC24V",
      power: cfg.power || "额定电流 32A  IP54",
      serial: cfg.serial || `SN-${new Date().toISOString().slice(0, 7).replace("-", "")}-001`,
      maker: cfg.maker || "智能电气成套",
      ...(cfg.fields ? { fields: cfg.fields } : {}),
      ...(cfg.elements ? { elements: cfg.elements } : {}),
    },
  };
  return { ...p, items: [...p.items, item] };
}

export function autoGenerateButtonPlates(p, style = "black") {
  const items = [...p.items];
  const doorButtons = items.filter((o) => o.face === 1 && o.cat === "按钮指示");
  const existingPlates = items.filter((o) => o.face === 1 && o.cat === "铭牌");
  let created = 0;

  for (const b of doorButtons) {
    const pw = Math.max(32, Math.min(54, b.w + 10));
    const ph = 14;
    const px = r1(Math.max(4, Math.min(p.width - pw - 4, b.x + (b.w - pw) / 2)));
    const py = r1(Math.max(4, b.y - ph - 3));
    const already = existingPlates.some(
      (np) =>
        (np.ownerKey && np.ownerKey === b.key) ||
        (Math.abs(np.x + np.w / 2 - (b.x + b.w / 2)) < 16 &&
          Math.abs(np.y + np.h - b.y) < 22),
    );
    if (already) continue;

    const isEstop = /急停|542/.test((b.model || "") + (b.name || ""));
    const isStart = /绿|31|启动/.test((b.model || "") + (b.name || ""));
    const isStop = /红|42|停止/.test((b.model || "") + (b.name || ""));
    const isLamp = /灯|BVB|ND16/.test((b.model || "") + (b.name || ""));
    const title = isEstop
      ? "急 停"
      : isStart
        ? "启 动"
        : isStop
          ? "停 止"
          : isLamp
            ? "运行指示"
            : b.tag;

    const tag = nextNpTag(items);
    const npItem = {
      key: uid(),
      ownerKey: b.key,
      id: "NP.BTN." + tag,
      kind: "part",
      cat: "铭牌",
      brand: "标牌",
      series: "按钮铭牌",
      model: b.tag,
      name: title,
      tag,
      face: 1,
      x: px,
      y: py,
      w: pw,
      h: ph,
      d: 2,
      pins: [],
      pinSource: "铭牌",
      plateMeta: {
        variant: "small",
        ownerKey: b.key,
        style: isEstop ? "yellow" : style,
        title,
        subtitle: b.tag,
      },
    };
    items.push(npItem);
    existingPlates.push(npItem);
    created++;
  }

  return { project: { ...p, items }, created };
}

export function syncLinkedPlates(items, pWidth = 800) {
  const byKey = new Map(items.map((o) => [o.key, o]));
  return items.map((o) => {
    const ownerKey = o.ownerKey || o.plateMeta?.ownerKey;
    if (!ownerKey) return o;
    const owner = byKey.get(ownerKey);
    if (!owner) return o;
    const nx = r1(Math.max(4, Math.min(pWidth - o.w - 4, owner.x + (owner.w - o.w) / 2)));
    const ny = r1(Math.max(4, owner.y - o.h - 3));
    if (Math.abs(o.x - nx) < 0.05 && Math.abs(o.y - ny) < 0.05) return o;
    return { ...o, x: nx, y: ny };
  });
}

export function generateNameplateDxf(p) {
  const plates = p.items.filter((o) => o.cat === "铭牌");
  const lines = [
    "0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "LAYER", "70", "3",
    "0", "LAYER", "2", "CUT", "70", "0", "62", "1", "6", "CONTINUOUS",
    "0", "LAYER", "2", "HOLE", "70", "0", "62", "3", "6", "CONTINUOUS",
    "0", "LAYER", "2", "ENGRAVE", "70", "0", "62", "7", "6", "CONTINUOUS",
    "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
  ];

  const safeNum = (v, fb = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fb;
  };
  const pushLine = (x1, y1, x2, y2, layer) => {
    lines.push("0", "LINE", "8", layer, "10", r1(x1), "20", r1(y1), "11", r1(x2), "21", r1(y2));
  };
  const pushRect = (x, y, w, h, layer) => {
    const sx = safeNum(x);
    const sy = safeNum(y);
    const sw = safeNum(w);
    const sh = safeNum(h);
    const segs = [
      [sx, sy, sx + sw, sy],
      [sx + sw, sy, sx + sw, sy + sh],
      [sx + sw, sy + sh, sx, sy + sh],
      [sx, sy + sh, sx, sy],
    ];
    for (const [x1, y1, x2, y2] of segs) pushLine(x1, y1, x2, y2, layer);
  };
  const pushText = (x, y, txt, h, layer) => {
    lines.push("0", "TEXT", "8", layer, "10", r1(safeNum(x)), "20", r1(safeNum(y)), "40", r1(Math.max(1.5, safeNum(h, 4))), "1", String(txt || ""));
  };
  const pushCircle = (cx, cy, r, layer) => {
    lines.push("0", "CIRCLE", "8", layer, "10", r1(safeNum(cx)), "20", r1(safeNum(cy)), "40", r1(safeNum(r, 1.5)));
  };

  let curX = 10;
  let curY = 10;
  let rowMaxH = 0;
  const maxRowW = 420;

  for (const np of plates) {
    const nw = Math.max(10, safeNum(np.w, 60));
    const nh = Math.max(10, safeNum(np.h, 30));
    if (curX + nw > maxRowW) {
      curX = 10;
      curY += rowMaxH + 10;
      rowMaxH = 0;
    }
    pushRect(curX, curY, nw, nh, "CUT");
    pushRect(curX + 2, curY + 2, nw - 4, nh - 4, "ENGRAVE");
    const meta = np.plateMeta || {};
    const holeCount = meta.mountHoles !== undefined ? Number(meta.mountHoles) : (meta.variant === "main" || nh >= 36 ? 4 : 0);

    if (holeCount === 4) {
      for (const hx of [curX + 4.2, curX + nw - 4.2]) {
        for (const hy of [curY + 4.2, curY + nh - 4.2]) pushCircle(hx, hy, 1.5, "HOLE");
      }
    } else if (holeCount === 2) {
      pushCircle(curX + 3.5, curY + nh / 2, 1.3, "HOLE");
      pushCircle(curX + nw - 3.5, curY + nh / 2, 1.3, "HOLE");
    }

    if (Array.isArray(meta.elements) && meta.elements.length) {
      for (const el of meta.elements) {
        const ex = safeNum(el.x);
        const ey = safeNum(el.y);
        if (el.type === "rect") {
          const ew = safeNum(el.w, 10);
          const eh = safeNum(el.h, 6);
          if (el.strokeToken !== "none") {
            pushRect(curX + ex, curY + nh - ey - eh, ew, eh, "ENGRAVE");
          }
        } else if (el.type === "divider") {
          const ew = safeNum(el.w, nw - 16);
          const dy = curY + nh - ey;
          pushLine(curX + ex, dy, curX + ex + ew, dy, "ENGRAVE");
        } else if (el.type === "vline") {
          const eh = safeNum(el.h, 10);
          const dx = curX + ex;
          pushLine(dx, curY + nh - ey, dx, curY + nh - (ey + eh), "ENGRAVE");
        } else if (el.type === "badge") {
          const bw = safeNum(el.w, 22);
          const bh = safeNum(el.h, 8);
          const dy = curY + nh - ey - bh;
          pushRect(curX + ex, dy, bw, bh, "ENGRAVE");
          pushText(curX + ex + 2, dy + bh * 0.28, el.text || "", safeNum(el.fontSize, 3.2), "ENGRAVE");
        } else if (el.type === "text" && el.text) {
          const fs = safeNum(el.fontSize, 4.5);
          const str = String(el.text);
          const approxW = str.length * fs * 0.62;
          const xOffset = el.align === "center" ? -approxW / 2 : el.align === "right" ? -approxW : 0;
          const tx = Math.max(curX + 3, Math.min(curX + nw - 4, curX + ex + xOffset));
          const ty = curY + nh - ey;
          pushText(tx, ty, str, fs, "ENGRAVE");
        }
      }
    } else if (meta.variant === "main" || nh >= 36) {
      pushText(curX + 10, curY + nh - 16, meta.title || np.name, 7, "ENGRAVE");
      pushText(curX + 10, curY + nh - 28, meta.voltage || "", 4, "ENGRAVE");
      pushText(curX + 10, curY + nh - 38, meta.power || "", 4, "ENGRAVE");
      pushText(curX + 10, curY + 8, `${meta.serial || ""}  ${meta.maker || ""}`, 3.5, "ENGRAVE");
    } else {
      pushText(curX + 4, curY + nh / 2 - 2, `${meta.title || np.name} (${meta.subtitle || np.tag})`, 4.5, "ENGRAVE");
    }
    curX += nw + 8;
    rowMaxH = Math.max(rowMaxH, nh);
  }

  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n") + "\n";
}

export function exportNameplateCsv(p) {
  const plates = p.items.filter((o) => o.cat === "铭牌");
  const cell = (v) => '"' + String(v ?? "").replace(/^[=+@\-]/, "'$&").replaceAll('"', '""') + '"';
  const rows = [
    ["序号", "位号", "类型", "工艺风格", "安装孔", "尺寸(W×H mm)", "主标题", "明细/参数内容"],
    ...plates.map((np, i) => {
      const m = np.plateMeta || {};
      const holeStr = m.mountHoles === 0 ? "无孔背胶" : m.mountHoles === 2 ? "2孔" : m.variant === "small" ? "2孔/背胶" : "4孔";
      const detail = Array.isArray(m.fields)
        ? m.fields
            .filter((f) => f.enabled && f.role !== "title")
            .map((f) => `${f.label}:${f.value}`)
            .join(" / ")
        : m.variant === "main"
          ? `${m.voltage || ""} / ${m.power || ""} / ${m.serial || ""}`
          : m.subtitle || "";
      return [
        i + 1,
        np.tag,
        m.variant === "main" ? "柜门主铭牌" : "按钮/设备小铭牌",
        NAMEPLATE_STYLES[m.style]?.label || "黑底白字",
        holeStr,
        `${np.w}×${np.h}`,
        m.title || np.name,
        detail,
      ];
    }),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  downloadText(`${p.name}_铭牌加工清单.csv`, csv, "text/csv;charset=utf-8");
}

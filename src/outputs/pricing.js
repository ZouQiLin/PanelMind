import { real } from "../engine/route.js";
import { downloadText } from "./export.js";

const DEFAULT_PRICES = {
  "6ES7288-1SR40-0AA1": 1480,
  "6ES7288-1SR30-0AA1": 1260,
  "6ES7288-1SR60-0AA1": 1850,
  "6ES7288-2DE16-0AA0": 640,
  "6ES7288-2DR16-0AA0": 690,
  "6ES7214-1AG40-0XB0": 2450,
  "6ES7212-1AE40-0XB0": 1780,
  "6AV2123-2GB03-0AX0": 2850,
  A9F18110: 38,
  A9F18106: 38,
  A9F18216: 78,
  A9F74116: 46,
  A9F74332: 165,
  LC1D09BD: 118,
  LC1D18BD: 155,
  LC1D25M7C: 175,
  LRD08: 98,
  LRD16: 105,
  RXM2AB2BD: 42,
  RXM4AB2BD: 48,
  "NDR-75-24": 105,
  "NDR-120-24": 135,
  "NDR-240-24": 245,
  "NDR-480-24": 460,
  XB2BA31C: 22,
  XB2BA42C: 22,
  XB2BS542C: 45,
  "SK 3238.100": 680,
};

const CAT_FALLBACK = {
  PLC: 1100,
  HMI触摸屏: 2400,
  变频器: 1800,
  软启动器: 2100,
  伺服步进: 1650,
  断路器: 85,
  接触器: 135,
  热继电器: 95,
  继电器: 40,
  电源: 180,
  端子: 60,
  汇流排: 45,
  按钮指示: 25,
  通信网络: 650,
  安全隔离: 420,
  浪涌保护: 280,
  熔断器: 25,
  互感器: 65,
  仪表: 140,
  散热温控: 260,
};

export function parsePriceCsv(text) {
  const map = {};
  for (const line of String(text || "").split(/\r?\n/)) {
    const cols = line.split(/[,，\t]+/).map((c) => c.trim());
    if (cols.length >= 3 && !isNaN(Number(cols[2]))) {
      map[cols[0].toUpperCase()] = Number(cols[2]);
    }
  }
  return map;
}

export function unitPriceOf(o, customMap = {}) {
  const m = (o.model || "").toUpperCase();
  if (customMap[m] != null) return customMap[m];
  if (DEFAULT_PRICES[m] != null) return DEFAULT_PRICES[m];
  for (const [k, v] of Object.entries(DEFAULT_PRICES)) {
    if (m.startsWith(k.toUpperCase())) return v;
  }
  return CAT_FALLBACK[o.cat] || 60;
}

export function calculatePricing(p, routes = [], customMap = {}) {
  const grouped = new Map();
  let railMeters = 0;
  let ductMeters = 0;

  for (const o of p.items) {
    if (!real(o)) {
      const lenM = Math.max(o.w, o.h) / 1000;
      if (o.kind === "rail") railMeters += lenM;
      else ductMeters += lenM;
      continue;
    }
    const key = `${o.brand || ""}|${o.model || o.name}`;
    const price = unitPriceOf(o, customMap);
    if (!grouped.has(key)) {
      grouped.set(key, {
        brand: o.brand || "",
        cat: o.cat || "",
        model: o.model || o.name,
        name: o.name,
        unitPrice: price,
        qty: 0,
        subtotal: 0,
      });
    }
    const g = grouped.get(key);
    g.qty += 1;
    g.subtotal = Math.round(g.qty * g.unitPrice);
  }

  const rows = [...grouped.values()];
  const itemsCost = rows.reduce((s, r) => s + r.subtotal, 0);
  const cabinetCost = Math.round(
    260 + ((p.width * p.height * p.depth) / 1e8) * 1650,
  );
  const wireMeters = Math.round(
    routes.reduce((s, r) => s + (r.path ? r.length + 90 : 300), 0) / 1000,
  );
  const materialCost = Math.round(
    railMeters * 28 + ductMeters * 24 + Math.max(5, wireMeters) * 2.5 + 80,
  );
  const laborCost = Math.round(280 + p.items.filter(real).length * 22 + routes.length * 6);
  const totalCost = itemsCost + cabinetCost + materialCost + laborCost;
  const quoteWithTax = Math.round(totalCost * 1.18);

  return {
    rows,
    itemsCost,
    cabinetCost,
    materialCost,
    laborCost,
    totalCost,
    quoteWithTax,
    railMeters: Math.round(railMeters * 10) / 10,
    ductMeters: Math.round(ductMeters * 10) / 10,
    wireMeters,
  };
}

export function exportQuoteCsv(p, routes = [], customMap = {}) {
  const res = calculatePricing(p, routes, customMap);
  const cell = (v) => '"' + String(v ?? "").replace(/^[=+@\-]/, "'$&").replaceAll('"', '""') + '"';
  const rows = [
    ["序号", "品牌", "类别", "型号", "名称", "数量", "参考单价(元)", "小计(元)"],
    ...res.rows.map((r, i) => [i + 1, r.brand, r.cat, r.model, r.name, r.qty, r.unitPrice, r.subtotal]),
    ["", "辅材", "柜体", `${p.width}×${p.height}×${p.depth}`, "控制柜空箱及安装板", 1, res.cabinetCost, res.cabinetCost],
    ["", "辅材", "耗材", "导轨/线槽/导线/线号管", `导轨${res.railMeters}m 线槽${res.ductMeters}m`, 1, res.materialCost, res.materialCost],
    ["", "服务", "成套", "装配接线调试", "成套人工装配与出厂检验", 1, res.laborCost, res.laborCost],
    ["", "", "", "", "内部成本合计(元)", "", "", res.totalCost],
    ["", "", "", "", "参考对外报价(含税及毛利 18%)", "", "", res.quoteWithTax],
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  downloadText(`${p.name}_核价与报价单.csv`, csv, "text/csv;charset=utf-8");
}

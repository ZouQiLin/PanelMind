import { Filters, match, Presets, WireChoice } from "./ui/options";
import {
  reviewProject,
  trustBadge,
  inferWireRole,
  gridSteps,
  step,
  wireInfo,
  wiring,
} from "./core/engineering";
import { wiredDemo } from "./core/model";
import Cabinet from "./ui/Cabinet";
import Schematic from "./ui/Schematic";
import NameplateStudio from "./ui/NameplateStudio";
import { OnboardingWizard, HelpModal } from "./ui/GuideModals";
import Front, { Photo, Thumb } from "./ui/face";
import { inspect, colors, auditElectrical } from "./engine/route";
import {
  autoLayout,
  analyzeDucts,
  analyzeClearance,
  analyzeLayoutWarnings,
  analyzeThermal,
  autoWireByPotential,
} from "./engine/auto";
import {
  buildTerminalStrip,
  resizeTerminalStrip,
  placeTerminalStrip,
  TERMINAL_SERIES,
} from "./core/terminals";
import {
  CIRCUIT_PRESETS,
  insertCircuit,
  assignWireNumbers,
  loadCustomCircuits,
  saveCustomCircuit,
  deleteCustomCircuit,
  insertCustomCircuit,
} from "./engine/circuits";
import {
  parseIoCsv,
  parsePromptToSpec,
  generateCabinetFromIO,
  SAMPLE_IO_CSV,
} from "./engine/io_generator";
import { calculatePricing, exportQuoteCsv } from "./outputs/pricing";
import { createSnapshot, diffProjects, restoreSnapshot } from "./core/versions";
import {
  NAMEPLATE_STYLES,
  createMainNameplate,
  autoGenerateButtonPlates,
  syncLinkedPlates,
  generateNameplateDxf,
  exportNameplateCsv,
} from "./outputs/nameplate";
import {
  downloadText,
  generateLayoutDxf,
  generateSchematicDxf,
  generatePdfReportHtml,
  exportBomCsv,
  exportMultiCabinetBomCsv,
  exportCutListCsv,
  buildStockCutPlan,
} from "./outputs/export";
import React, { useState as state, useRef, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  FilePlus,
  FolderOpen,
  Save,
  Undo2,
  Redo2,
  MousePointer2,
  Hand,
  BringToFront,
  Route,
  Dot,
  Search,
  Upload,
  RefreshCw,
  BookmarkPlus,
  Sparkles,
  Layers,
  FileDown,
  Wand2,
  BadgeDollarSign,
  Tag,
  Lock,
  Unlock,
  Minus,
  Plus,
  Maximize,
  Settings2,
  Trash2,
  Copy,
  ChevronRight,
  CircleDot,
  PanelTop,
  Sun,
  Moon,
  Magnet,
  SquareDashed,
  Hexagon,
  HelpCircle,
  ListOrdered,
} from "lucide-react";
import { uid, faces, sizes, blank, prep, demo, valid } from "./core/model";
import "./ui/style.css";
const rails = (o) => ["rail", "duct"].includes(o?.kind);
const round = (n) => Math.round(n * 10) / 10;
function Btn({ icon: I, label, onClick, active, title, disabled }) {
  return (
    <button
      className={active ? "active" : ""}
      {...{ onClick, disabled }}
      title={title || label}
    >
      <I size={17} />
      {label}
    </button>
  );
}
function Field({ label, v, set, type = "number" }) {
  return (
    <label>
      {label}
      <input
        key={v}
        type={type}
        step="any"
        defaultValue={v}
        readOnly={!set}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
        }}
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (set && t) set(type === "number" ? Number(t) : t);
          e.target.value = v;
        }}
      />
    </label>
  );
}
function enrich(v, parts) {
  const byId = new Map(parts.map((o) => [o.id, o]));
  return {
    ...v,
    items: v.items.map((o) => {
      const n = byId.get(o.id);
      return n
        ? {
            ...o,
            brand: n.brand,
            series: n.series,
            cat: n.cat,
            mesh: n.mesh,
            axes: n.axes,
            projection: n.projection,
            pinSource: o.pinSource || n.pinSource,
            libPath: n.libPath,
          }
        : o;
    }),
  };
}
function parseWorkspace(raw, parts) {
  if (
    raw &&
    Array.isArray(raw.cabinets) &&
    raw.cabinets.length &&
    raw.cabinets.every(valid)
  ) {
    return {
      projectName: raw.projectName || raw.cabinets[0].name || "成套控制柜项目",
      cabinets: raw.cabinets.map((c) => enrich(c, parts)),
      activeCabIdx: Math.max(
        0,
        Math.min(raw.activeIdx || 0, raw.cabinets.length - 1),
      ),
    };
  }
  if (valid(raw)) {
    const one = enrich(raw, parts);
    return {
      projectName: one.name || "控制柜工程",
      cabinets: [one],
      activeCabIdx: 0,
    };
  }
  return null;
}

function App({ initial }) {
  const [parts, library] = state(initial);
  const initialWs = useMemo(() => {
    try {
      const parsed = parseWorkspace(JSON.parse(localStorage.panelmind), initial);
      if (parsed) return parsed;
    } catch {}
    const d = demo(initial);
    return { projectName: d.name || "控制柜工程", cabinets: [d], activeCabIdx: 0 };
  }, []);
  const [projectName, setProjectName] = state(initialWs.projectName),
    [cabinets, setCabinets] = state(initialWs.cabinets),
    [activeCabIdx, setActiveCabIdx] = state(initialWs.activeCabIdx),
    [p, update] = state(() => initialWs.cabinets[initialWs.activeCabIdx]);
  const [key, select] = state(p.items.find((o) => o.tag === "A1")?.key),
    [face, faceSet] = state(0),
    [mode, tool] = state("选择"),
    [show, toggle] = state(false),
    [snap, mag] = state(true),
    [dark, theme] = state(false),
    [outline, style] = state(0);
  const [q, query] = state(""),
    [filters, filterSet] = state({}),
    [role, setRole] = state("none"),
    [view, pan] = state({ x: 0, y: 0, z: 1 }),
    [wh, resize] = state([800, 650]),
    [start, pin] = state(null),
    [msg, tell] = state(""),
    [cursor, track] = state(""),
    [line, wire] = state(null),
    [wireModal, setWireModal] = state(null);
  const [panel, panelSet] = state(false);
  const [layout, setLayout] = state("2D"),
    [audit, check] = state(false),
    [optOpen, setOptOpen] = state(false),
    [circuitOpen, setCircuitOpen] = state(false),
    [exportOpen, setExportOpen] = state(false),
    [aiOpen, setAiOpen] = state(false),
    [priceOpen, setPriceOpen] = state(false),
    [termOpen, setTermOpen] = state(false),
    [termCfg, setTermCfg] = state({
      seriesId: "uk25",
      tag: "X1",
      count: 16,
      startNo: 1,
      presetType: "io",
      endClamps: true,
      endCover: true,
      markerHolder: true,
    }),
    [wizardOpen, setWizardOpen] = state(() => {
      try {
        return !localStorage.getItem("panelmind_onboarded_v1");
      } catch {
        return false;
      }
    }),
    [helpOpen, setHelpOpen] = state(false),
    [cursorPt, setCursorPt] = state(null),
    [dimEdit, setDimEdit] = state(null),
    [propModalKey, setPropModalKey] = state(null),
    [npOpen, setNpOpen] = state(false),
    [npCfg, setNpCfg] = state({
      style: "black",
      title: "PLC 自动控制柜",
      voltage: "AC380V / 50Hz / DC24V",
      power: "额定电流 32A  防护等级 IP54",
      serial: "SN-202612-001",
      maker: "智能电气成套",
      w: 160,
      h: 70,
      align: "center",
    }),
    [multiKeys, setMultiKeys] = state([]),
    [marquee, setMarquee] = state(null),
    [layers, setLayers] = state({ rail: true, duct: true, wire: true, tag: true, dim: true }),
    [libLimit, setLibLimit] = state(60),
    [motorKw, setMotorKw] = state(2.2),
    [customCircuits, setCustomCircuits] = state(loadCustomCircuits),
    [promptText, setPromptText] = state("3台 2.2kW 水泵电机，16路DI，12路DO，4路AI，带7寸触摸屏和工业交换机"),
    [ioText, setIoText] = state(SAMPLE_IO_CSV),
    [snapLabel, setSnapLabel] = state(""),
    [compareSnapId, setCompareSnapId] = state(""),
    [wide, expand] = state(false);
  const { issues: geometric, routes } = useMemo(() => inspect(p), [p]);
  const electrical = useMemo(() => auditElectrical(p, routes), [p, routes]);
  const issues = [...geometric, ...electrical, ...reviewProject(p, parts)];
  const ductStats = useMemo(() => analyzeDucts(p, routes), [p, routes]);
  const clearanceTips = useMemo(() => analyzeClearance(p), [p]);
  const layoutWarn = useMemo(() => analyzeLayoutWarnings(p, face), [p, face]);
  const thermalInfo = useMemo(() => analyzeThermal(p), [p]);
  const layoutPlan = useMemo(() => (optOpen ? autoLayout(p) : null), [p, optOpen]);
  const stockPlan = useMemo(() => (exportOpen ? buildStockCutPlan(p, 2000) : []), [p, exportOpen]);
  const pricingInfo = useMemo(() => calculatePricing(p, routes), [p, routes]);
  const stack = useRef([]),
    next = useRef([]),
    drag = useRef(),
    stage = useRef(),
    file = useRef(),
    edz = useRef(),
    cad3d = useRef(),
    addRef = useRef(),
    timer = useRef(),
    clip = useRef();
  const [W, H] = sizes(p, face),
    baseScale = Math.max(0.08, Math.min((wh[0] - 95) / W, (wh[1] - 110) / H)),
    s = Math.max(0.04, baseScale * view.z),
    ox = (wh[0] - W * s) / 2 + view.x + 8,
    oy = (wh[1] - H * s) / 2 + view.y - 2;
  const elements = p.items.filter((o) => o.face === face),
    obj = elements.find((o) => o.key === key),
    get = (k) => p.items.find((o) => o.key === k);
  const grid = p.grid || 5;
  const filtered = useMemo(
    () => parts.filter((o) => match(o, filters, q)),
    [parts, filters, q],
  );
  const info = parts.find((o) => o.id === obj?.id) || obj;
  function editLine(n) {
    commit({ ...p, lines: p.lines.map((l) => (l === line ? n : l)) });
    wire(n);
  }
  useEffect(() => {
    if (!stage.current) return;
    const r = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 120 && height > 120) resize([width, height]);
    });
    r.observe(stage.current);
    return () => r.disconnect();
  }, [layout]);
  useEffect(() => {
    if (!drag.current)
      try {
        const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
        localStorage.panelmind = JSON.stringify({
          version: 2,
          projectName,
          activeIdx: activeCabIdx,
          cabinets: allCabs,
        });
      } catch {
        notice("本地草稿写入失败，请保存文件");
      }
  }, [p, cabinets, activeCabIdx, projectName]);
  function notice(t) {
    clearTimeout(timer.current);
    tell(t);
    timer.current = setTimeout(() => tell(""), 3500);
  }
  function remember(v) {
    stack.current = [...stack.current.slice(-59), v];
    next.current = [];
  }
  function commit(v) {
    remember(p);
    update(v);
  }
  function history(back) {
    const a = back ? stack : next,
      b = back ? next : stack;
    if (a.current.length) {
      b.current.push(p);
      update(a.current.pop());
      pin(null);
      wire(null);
    }
  }
  function fit() {
    pan({ x: 0, y: 0, z: 1 });
  }
  function zoom(k, x = wh[0] / 2, y = wh[1] / 2) {
    const z = Math.min(7, Math.max(0.25, view.z * k));
    pan({
      z,
      x: view.x + (x - ox - (W * s) / 2) * (1 - z / view.z),
      y: view.y + (y - oy - (H * s) / 2) * (1 - z / view.z),
    });
  }
  function change(m) {
    tool(m);
    pin(null);
    setCursorPt(null);
    wire(null);
  }
  function focus(k, multi = false) {
    select(k);
    if (!multi) setMultiKeys(k ? [k] : []);
    wire(null);
  }
  function alignSelected(modeAlign) {
    const sel = elements.filter((o) => multiKeys.includes(o.key));
    if (sel.length < 2) return;
    const minX = Math.min(...sel.map((o) => o.x));
    const minY = Math.min(...sel.map((o) => o.y));
    const maxBot = Math.max(...sel.map((o) => o.y + o.h));
    let items = p.items;
    if (modeAlign === "left") {
      items = p.items.map((o) => (multiKeys.includes(o.key) ? { ...o, x: minX } : o));
    } else if (modeAlign === "top") {
      items = p.items.map((o) => (multiKeys.includes(o.key) ? { ...o, y: minY } : o));
    } else if (modeAlign === "bottom") {
      items = p.items.map((o) => (multiKeys.includes(o.key) ? { ...o, y: round(maxBot - o.h) } : o));
    } else if (modeAlign === "dist") {
      const sorted = [...sel].sort((a, b) => a.x - b.x);
      let curX = sorted[0].x;
      const mapX = new Map();
      for (const sItem of sorted) {
        mapX.set(sItem.key, round(curX));
        curX += sItem.w + 8;
      }
      items = p.items.map((o) => (mapX.has(o.key) ? { ...o, x: Math.min(W - o.w, mapX.get(o.key)) } : o));
    } else if (modeAlign === "vdist") {
      const sorted = [...sel].sort((a, b) => a.y - b.y);
      let curY = sorted[0].y;
      const mapY = new Map();
      for (const sItem of sorted) {
        mapY.set(sItem.key, round(curY));
        curY += sItem.h + 10;
      }
      items = p.items.map((o) => (mapY.has(o.key) ? { ...o, y: Math.min(H - o.h, mapY.get(o.key)) } : o));
    }
    commit({ ...p, items: syncLinkedPlates(items, W) });
  }
  function swap(i) {
    faceSet(i);
    fit();
    if (!(mode === "接线" && start)) {
      focus(null);
      change("选择");
    } else {
      setCursorPt(null);
    }
  }
  function switchCabinet(nextIdx) {
    if (nextIdx === activeCabIdx || nextIdx < 0 || nextIdx >= cabinets.length) return;
    const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
    setCabinets(allCabs);
    setActiveCabIdx(nextIdx);
    update(allCabs[nextIdx]);
    stack.current = [];
    next.current = [];
    swap(0);
    notice(`已切换至机柜：${allCabs[nextIdx].name}`);
  }
  function addCabinet() {
    const name = prompt("新增机柜名称（同一项目内协同管理）", `副控柜-${cabinets.length + 1}`);
    if (!name?.trim()) return;
    const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
    const nextCab = blank(name.trim());
    const nextList = [...allCabs, nextCab];
    setCabinets(nextList);
    setActiveCabIdx(nextList.length - 1);
    update(nextCab);
    stack.current = [];
    next.current = [];
    swap(0);
    notice(`已为项目「${projectName}」新增机柜：${nextCab.name}`);
  }
  function removeCabinet() {
    if (cabinets.length <= 1) return;
    if (!confirm(`确定从项目「${projectName}」移除机柜「${p.name}」？`)) return;
    const allCabs = cabinets.filter((_, idx) => idx !== activeCabIdx);
    const nextIdx = Math.min(activeCabIdx, allCabs.length - 1);
    setCabinets(allCabs);
    setActiveCabIdx(nextIdx);
    update(allCabs[nextIdx]);
    stack.current = [];
    next.current = [];
    swap(0);
    notice("已移除当前机柜");
  }
  function open(v) {
    const ws = parseWorkspace(v, parts);
    if (!ws) return notice("无法识别工程文件");
    setProjectName(ws.projectName);
    setCabinets(ws.cabinets);
    setActiveCabIdx(ws.activeCabIdx);
    update(ws.cabinets[ws.activeCabIdx]);
    stack.current = [];
    next.current = [];
    swap(0);
  }
  function exportList(bom) {
    const rows = bom
      ? [
          [
            "位号",
            "安装面",
            "类别",
            "品牌",
            "系列",
            "型号",
            "宽 mm",
            "高 mm",
            "深 mm",
          ],
          ...p.items.map((o) => [
            o.tag,
            faces[o.face],
            o.cat || o.name,
            o.brand || "",
            o.series || "",
            o.model || "",
            o.w,
            o.h,
            o.d || "",
          ]),
        ]
      : [
          [
            "起点",
            "终点",
            "安装面",
            "用途",
            "线色",
            "色值",
            "路径状态",
            "平面长度 mm",
          ],
          ...routes.map((r) => [
            desc(r.l.a),
            desc(r.l.b),
            faces[r.face],
            ...wireInfo(r.l),
            r.path ? "已入槽" : "未入槽",
            r.path ? r.length : "",
          ]),
        ];
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^[=+@\-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n")],
        { type: "text/csv" },
      ),
    );
    a.download = p.name + (bom ? "_物料明细" : "_接线表") + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  function save() {
    const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
    const isMulti = allCabs.length > 1;
    const payload = isMulti
      ? { version: 2, projectName, activeIdx: activeCabIdx, cabinets: allCabs }
      : p;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload)], { type: "application/json" }),
    );
    a.download = (isMulti ? `${projectName}_多柜工程` : p.name) + ".panelmind";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  async function reloadLibrary() {
    try {
      const rows = await (await fetch("/parts")).json();
      const nextParts = prep(rows);
      library(nextParts);
      notice("已刷新器件库，共 " + nextParts.length + " 项");
    } catch {
      notice("刷新器件库失败，请确认服务正在运行");
    }
  }
  async function saveToLibrary() {
    if (!obj || rails(obj)) return;
    try {
      const r = await fetch("/library/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: obj.id || obj.model,
          brand: obj.brand,
          seriesRaw: obj.series,
          model: obj.model || obj.name,
          name: obj.name,
          cat: obj.cat,
          w: obj.w,
          h: obj.h,
          d: obj.d || 0,
          pins: obj.pins,
          source: info?.source,
          mount: info?.mount,
        }),
      });
      if (!r.ok) throw Error();
      const res = await r.json();
      const rows = await (await fetch("/parts")).json();
      library(prep(rows));
      patch({ pinSource: "人工核定", libPath: res.libPath });
      notice("已保存到 元器件库/" + res.libPath);
    } catch {
      notice("保存失败，请确认已重启最新服务");
    }
  }
  async function upload(e) {
    const files = [...e.target.files];
    e.target.value = "";
    let n = 0,
      fail = 0;
    for (const f of files) {
      notice("正在导入 " + f.name);
      try {
        const r = await fetch("/import", { method: "POST", body: f });
        if (!r.ok) throw Error();
        n += await r.json();
      } catch {
        fail++;
      }
    }
    library(prep(await (await fetch("/parts")).json()));
    notice("导入或更新 " + n + " 条记录，失败 " + fail + " 个包");
    query("");
    filterSet({});
  }
  async function upload3d(e) {
    const files = [...e.target.files];
    e.target.value = "";
    let ok = 0,
      fail = 0;
    for (const f of files) {
      notice("正在解析 3D 模型 " + f.name + "...");
      try {
        const r = await fetch("/import3d", {
          method: "POST",
          headers: {
            "X-Filename": encodeURIComponent(f.name),
            "X-Cat": encodeURIComponent(filters.cat || "其他"),
            "X-Brand": encodeURIComponent(filters.brand || "导入3D"),
          },
          body: f,
        });
        if (!r.ok) throw Error();
        await r.json();
        ok++;
      } catch {
        fail++;
      }
    }
    library(prep(await (await fetch("/parts")).json()));
    notice(`3D 模型导入成功 ${ok} 个${fail ? `，失败 ${fail} 个` : ""}`);
    query("");
    filterSet({});
  }
  function patch(data) {
    const o = { ...obj, ...data };
    if (
      o.w <= 0 ||
      o.h <= 0 ||
      p.items.some((i) => i.key !== key && i.tag === o.tag)
    )
      return notice("检查尺寸或重复位号");
    commit({
      ...p,
      items: syncLinkedPlates(
        p.items.map((i) => (i.key === key ? o : i)),
        p.width,
      ),
    });
  }
  function remove() {
    if (line) commit({ ...p, lines: p.lines.filter((l) => l !== line) });
    else if (multiKeys.length > 1) {
      const drop = new Set(multiKeys);
      commit({
        ...p,
        items: p.items.filter(
          (i) => !drop.has(i.key) && !drop.has(i.ownerKey || i.plateMeta?.ownerKey),
        ),
        lines: p.lines.filter((l) => !drop.has(l.a.key) && !drop.has(l.b.key)),
      });
    } else if (obj)
      commit({
        ...p,
        items: p.items.filter(
          (i) => i.key !== key && (i.ownerKey || i.plateMeta?.ownerKey) !== key,
        ),
        lines: p.lines.filter((l) => l.a.key !== key && l.b.key !== key),
      });
    focus(null);
    pin(null);
  }
  function position(o, x, y) {
    if (snap) {
      x = step(x, grid);
      y = step(y, grid);
      if (!rails(o)) {
        const rail = elements.find(
          (r) =>
            r.kind === "rail" &&
            x + o.w > r.x &&
            x < r.x + r.w &&
            Math.abs(y + o.h / 2 - r.y - r.h / 2) < 14 / s,
        );
        if (rail) y = rail.y + (rail.h - o.h) / 2;
      }
    }
    return {
      x: round(Math.max(0, Math.min(W - o.w, x))),
      y: round(Math.max(0, Math.min(H - o.h, y))),
    };
  }
  function add(o, x = (W - o.w) / 2, y = (H - o.h) / 2) {
    if (o.w > W || o.h > H) return notice("器件超出板面尺寸");
    let i = 1,
      pre = o.prefix || o.tag?.replace(/\d+$/, "") || "K";
    while (p.items.some((b) => b.tag === pre + i)) i++;
    const item = {
      ...o,
      pins: structuredClone(o.pins),
      ...position(o, x, y),
      face,
      key: uid(),
      tag: pre + i,
    };
    commit({ ...p, items: [...p.items, item] });
    focus(item.key);
    change("选择");
  }
  addRef.current = add;
  useEffect(() => {
    setLibLimit(60);
  }, [filters, q]);
  function point(e) {
    const b = stage.current.getBoundingClientRect();
    return [(e.clientX - b.left - ox) / s, (e.clientY - b.top - oy) / s];
  }
  function down(e, o) {
    if (e.button === 2) return;
    e.stopPropagation();
    const [x, y] = point(e);
    if (mode === "平移" || e.button === 1)
      drag.current = { type: "pan", x: e.clientX, y: e.clientY, view };
    else if (["导轨", "线槽"].includes(mode))
      drag.current = { type: "draw", x, y, p, key: uid() };
    else if (mode === "补点" && o && !rails(o)) {
      const name = prompt("新接线点名称", "P" + (o.pins.length + 1));
      if (name) {
        commit({
          ...p,
          items: p.items.map((i) =>
            i === o
              ? {
                  ...o,
                  pins: [
                    ...o.pins,
                    [name, round(x - o.x), round(o.h - y + o.y)],
                  ],
                }
              : i,
          ),
        });
        focus(o.key);
        toggle(true);
      }
      return;
    } else {
      if (!o && mode === "接线") {
        pin(null);
        setCursorPt(null);
        return;
      }
      if (!o && mode === "选择") {
        focus(null);
        drag.current = { type: "marquee", x, y };
        setMarquee({ x1: x, y1: y, x2: x, y2: y });
        stage.current.setPointerCapture(e.pointerId);
        return;
      }
      if (e.shiftKey && o) {
        const nextMulti = multiKeys.includes(o.key)
          ? multiKeys.filter((k) => k !== o.key)
          : [...multiKeys, o.key];
        setMultiKeys(nextMulti);
        select(nextMulti[0] || null);
        return;
      }
      const activeGroup = multiKeys.includes(o?.key) ? multiKeys : o ? [o.key] : [];
      if (o && !multiKeys.includes(o.key)) focus(o.key);
      else select(o?.key || null);
      if (!o || mode !== "选择") return;
      drag.current = { type: "move", x, y, p, o, keys: activeGroup.length ? activeGroup : [o.key] };
    }
    stage.current.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const [x, y] = point(e);
    track(round(x) + ", " + round(y));
    if (mode === "接线" && start) setCursorPt([round(x), round(y)]);
    const d = drag.current;
    if (!d) return;
    if (d.type === "pan")
      pan({
        ...d.view,
        x: d.view.x + e.clientX - d.x,
        y: d.view.y + e.clientY - d.y,
      });
    else if (d.type === "marquee") {
      setMarquee({ x1: d.x, y1: d.y, x2: x, y2: y });
    } else if (d.type === "move") {
      const moveSet = new Set(d.keys || [d.o.key]);
      update({
        ...d.p,
        items: syncLinkedPlates(
          d.p.items.map((i) =>
            moveSet.has(i.key)
              ? { ...i, ...position(i, i.x + x - d.x, i.y + y - d.y) }
              : i,
          ),
          d.p.width,
        ),
      });
    } else {
      const hor = Math.abs(x - d.x) >= Math.abs(y - d.y),
        len = step(Math.abs(hor ? x - d.x : y - d.y), snap ? grid : 0.1),
        rail = mode === "导轨",
        th = rail ? 35 : 50;
      if (len < 15 || len > (hor ? W : H)) return;
      const i = {
        key: d.key,
        kind: rail ? "rail" : "duct",
        name: rail ? "导轨" : "线槽 50×50",
        tag: (rail ? "R" : "D") + "-" + d.key.slice(0, 4),
        face,
        w: hor ? len : th,
        h: hor ? th : len,
        d: rail ? 8 : 50,
        pins: [],
      };
      update({
        ...d.p,
        items: [
          ...d.p.items,
          {
            ...i,
            ...position(
              i,
              hor ? Math.min(d.x, x) : d.x - th / 2,
              hor ? d.y - th / 2 : Math.min(d.y, y),
            ),
          },
        ],
      });
      focus(i.key);
    }
  }
  function up() {
    const d = drag.current;
    drag.current = null;
    if (d?.type === "marquee") {
      if (marquee) {
        const minX = Math.min(marquee.x1, marquee.x2),
          maxX = Math.max(marquee.x1, marquee.x2),
          minY = Math.min(marquee.y1, marquee.y2),
          maxY = Math.max(marquee.y1, marquee.y2);
        if (maxX - minX > 4 && maxY - minY > 4) {
          const hit = elements
            .filter((o) => !rails(o) && o.x + o.w >= minX && o.x <= maxX && o.y + o.h >= minY && o.y <= maxY)
            .map((o) => o.key);
          setMultiKeys(hit);
          select(hit[0] || null);
        }
      }
      setMarquee(null);
      return;
    }
    if (d?.p && d.p !== p) {
      remember(d.p);
      update({ ...p });
      if (d.type === "draw") change("选择");
      if (d.type === "move") {
        const wNow = analyzeLayoutWarnings(p, face);
        const movedKeys = new Set(d.keys || [d.o.key]);
        const ov = wNow.overlapList.find((x) => movedKeys.has(x.aKey) || movedKeys.has(x.bKey));
        const td = wNow.tightDucts.find((x) => movedKeys.has(x.key));
        if (ov) notice(`⚠ 位置重叠：${ov.message}`);
        else if (td) notice(`⚠ ${td.message}`);
      }
    }
  }
  function connect(o, i) {
    focus(o.key);
    const b = { key: o.key, i };
    if (!start) {
      pin(b);
      tool("接线");
      return;
    }
    const eq = (a, b) => a.key === b.key && a.i === b.i;
    if (
      !eq(start, b) &&
      !p.lines.some(
        (l) => (eq(l.a, start) && eq(l.b, b)) || (eq(l.b, start) && eq(l.a, b)),
      )
    ) {
      const srcObj = get(start.key);
      const inferred = inferWireRole(
        srcObj,
        srcObj?.pins?.[start.i],
        o,
        o?.pins?.[i],
      );
      const chosenRole = inferred.role !== "none" ? inferred.role : role;
      let wNum = 101 + p.lines.length;
      while (p.lines.some((l) => l.wireNo === "W" + wNum)) wNum++;
      const newLine = {
        a: start,
        b,
        id: uid(),
        role: chosenRole,
        color: wiring[chosenRole]?.[2] || inferred.color,
        gauge: inferred.gauge,
        wireNo: "W" + wNum,
      };
      const v = {
        ...p,
        lines: [...p.lines, newLine],
      };
      commit(v);
      select(null);
      wire(newLine);
      setWireModal({ id: newLine.id, detectedLabel: inferred.label });
      if (!inspect(v).routes.at(-1).path)
        notice("已生成直连虚线（未入槽，布置或靠近线槽后自动入槽）");
    }
    pin(null);
    setCursorPt(null);
  }
  function applyDimEdit(dl, rawVal) {
    const val = round(Number(rawVal));
    if (!Number.isFinite(val) || val < 0 || val > 1000) {
      notice("请输入 0 ～ 1000 mm 的有效间距");
      return;
    }
    const moveRailAndParts = (items, railKey, deltaY) => {
      const rObj = items.find((o) => o.key === railKey);
      if (!rObj || !deltaY) return items;
      const rMidY = rObj.y + rObj.h / 2;
      const onRail = new Set([railKey]);
      for (const o of items) {
        if (
          o.face === rObj.face &&
          !rails(o) &&
          !o.locked &&
          o.y + o.h / 2 >= rMidY - Math.max(24, o.h * 0.55) &&
          o.y + o.h / 2 <= rMidY + Math.max(24, o.h * 0.55) &&
          Math.min(o.x + o.w, rObj.x + rObj.w) > Math.max(o.x, rObj.x)
        ) {
          onRail.add(o.key);
        }
      }
      return syncLinkedPlates(
        items.map((o) =>
          onRail.has(o.key)
            ? { ...o, y: round(Math.max(0, Math.min(H - o.h, o.y + deltaY))) }
            : o,
        ),
        p.width,
      );
    };

    let nextItems = p.items;
    if (dl.type === "ra") {
      const rObj = p.items.find((o) => o.key === dl.railKey);
      const dObj = p.items.find((o) => o.key === dl.ductKey);
      if (rObj && dObj) {
        nextItems = moveRailAndParts(p.items, dl.railKey, round(dObj.y + dObj.h + val - rObj.y));
      }
    } else if (dl.type === "rb") {
      const rObj = p.items.find((o) => o.key === dl.railKey);
      const dObj = p.items.find((o) => o.key === dl.ductKey);
      if (rObj && dObj) {
        const ny = round(Math.max(0, Math.min(H - dObj.h, rObj.y + rObj.h + val)));
        nextItems = p.items.map((o) => (o.key === dl.ductKey ? { ...o, y: ny } : o));
      }
    } else if (dl.type === "rr") {
      const r1 = p.items.find((o) => o.key === dl.r1Key);
      const r2 = p.items.find((o) => o.key === dl.r2Key);
      if (r1 && r2) {
        const deltaY = round(r1.y + r1.h / 2 + val - (r2.y + r2.h / 2));
        nextItems = moveRailAndParts(p.items, dl.r2Key, deltaY);
      }
    } else if (dl.type === "ml") {
      nextItems = p.items.map((o) => (o.key === dl.ductKey ? { ...o, x: round(Math.min(W - o.w, val)) } : o));
    } else if (dl.type === "mr") {
      const dObj = p.items.find((o) => o.key === dl.ductKey);
      if (dObj) nextItems = p.items.map((o) => (o.key === dl.ductKey ? { ...o, x: round(Math.max(0, W - dObj.w - val)) } : o));
    } else if (dl.type === "mt") {
      nextItems = p.items.map((o) => (o.key === dl.ductKey ? { ...o, y: round(Math.min(H - o.h, val)) } : o));
    }
    commit({ ...p, items: nextItems });
    setDimEdit(null);
    notice(`已调整尺寸为 ${val} mm`);
  }
  const xy = (a) => {
    const o = get(a.key),
      t = o.pins[a.i];
    return [o.x + t[1], o.y + o.h - t[2]];
  };
  const desc = (a) => get(a.key).tag + " / " + get(a.key).pins[a.i][0];
  useEffect(() => {
    const normalizeKey = (e) => {
      const code = e.code || "";
      if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
      if (/^Digit[0-9]$/.test(code)) return code.slice(5);
      if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
      if (code === "Escape") return "escape";
      if (code === "Delete" || code === "Backspace") return code.toLowerCase();
      if (code === "Enter" || code === "NumpadEnter") return "enter";
      if (code.startsWith("Arrow")) return code.toLowerCase();
      return (e.key || "").toLowerCase();
    };
    const isTextTarget = (el) => {
      if (!el) return false;
      if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
      if (el.tagName === "INPUT") {
        const t = (el.type || "text").toLowerCase();
        return !["checkbox", "radio", "range", "button", "submit", "reset", "color"].includes(t);
      }
      return false;
    };
    function keys(e) {
      if (e.code === "F1") {
        e.preventDefault();
        setHelpOpen((v) => !v);
        return;
      }
      if (isTextTarget(e.target)) return;
      const k = normalizeKey(e);
      if (e.ctrlKey || e.metaKey) {
        if (["s", "z", "y", "c", "v", "d"].includes(k)) {
          e.preventDefault();
          e.stopPropagation();
          if (k === "s") save();
          if (k === "z" || k === "y") history(k === "z" && !e.shiftKey);
          if (k === "c") clip.current = obj;
          const a = k === "d" ? obj : clip.current;
          if (a && ["v", "d"].includes(k)) add(a, a.x + 15, a.y + 15);
          return;
        }
      }
      if (e.target?.tagName === "SELECT" && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        return;
      }
      if (k === "delete" && e.target?.tagName !== "SELECT") {
        e.preventDefault();
        remove();
        return;
      }
      if (k === "escape") {
        if (dimEdit) setDimEdit(null);
        else if (propModalKey) setPropModalKey(null);
        else if (helpOpen) setHelpOpen(false);
        else if (wizardOpen) setWizardOpen(false);
        else if (termOpen) setTermOpen(false);
        else if (wireModal) setWireModal(null);
        else {
          pin(null);
          setCursorPt(null);
          change("选择");
        }
        return;
      }
      if (k === "enter" && wireModal) {
        e.preventDefault();
        setWireModal(null);
        return;
      }
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        const toolKeys = { v: "选择", h: "平移", r: "导轨", d: "线槽", w: "接线" };
        if (toolKeys[k]) {
          e.preventDefault();
          if (e.target?.tagName === "SELECT") e.target.blur();
          if (layout === "3D" || layout === "原理图" || layout === "铭牌设计") setLayout("分屏");
          change(toolKeys[k]);
          notice(`工具切换：${toolKeys[k]} (${k.toUpperCase()})`);
          return;
        }
        if (k === "p") {
          e.preventDefault();
          if (e.target?.tagName === "SELECT") e.target.blur();
          if (mode === "接线") {
            change("选择");
            toggle(false);
          } else toggle(!show);
          return;
        }
        if (["1", "2", "3", "4", "5"].includes(k)) {
          e.preventDefault();
          if (e.target?.tagName === "SELECT") e.target.blur();
          const nextView = ["2D", "分屏", "3D", "原理图", "铭牌设计"][+k - 1];
          setLayout(nextView);
          fit();
          change("选择");
          notice(`视图切换：${nextView} (${k})`);
          return;
        }
      }
      if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k) && obj && !obj.locked) {
        e.preventDefault();
        const delta = e.shiftKey ? 0.5 : 1;
        const dx = k === "arrowleft" ? -delta : k === "arrowright" ? delta : 0;
        const dy = k === "arrowup" ? -delta : k === "arrowdown" ? delta : 0;
        patch({
          x: round(Math.max(0, Math.min(W - obj.w, obj.x + dx))),
          y: round(Math.max(0, Math.min(H - obj.h, obj.y + dy))),
        });
      }
    }
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  });
  const hdr = rails(obj);
  return (
    <main
      className={
        (dark ? "dark " : "") +
        (wide ? "wide " : "") +
        (layout === "分屏" ? "split " + (panel ? "properties " : "") : "") +
        (layout === "3D" ? "solo" : "")
      }
    >
      <header>
        <b className="logo">
          <img src="/favicon.svg" className="brand-logo" alt="PanelMind" />
          <span>PanelMind</span>
        </b>
        <i />
        <div className="proj-bar">
          <select
            className="proj-select"
            aria-label="项目下拉选择"
            value=""
            onChange={(e) => {
              const act = e.target.value;
              if (act === "rename") {
                const n = prompt("重命名当前项目", projectName);
                if (n?.trim()) setProjectName(n.trim());
              } else if (act === "renameCab") {
                const n = prompt("重命名当前机柜", p.name);
                if (n?.trim()) commit({ ...p, name: n.trim() });
              } else if (act === "demo") {
                if (confirm("载入沿槽走线演示工程？")) {
                  open(wiredDemo(parts));
                  setLayout("分屏");
                }
              } else if (act === "sample") {
                if (confirm("重置为标准 PLC 示例控制柜？")) {
                  open(demo(parts));
                }
              } else if (act === "blank") {
                const n = prompt("新建项目名称", "未命名成套项目");
                if (n?.trim()) open(blank(n.trim()));
              }
            }}
          >
            <option value="">项目：{projectName} ▾</option>
            <option value="rename">重命名当前项目...</option>
            <option value="renameCab">重命名当前机柜 ({p.name})...</option>
            <option value="sample">载入标准 PLC 示例柜</option>
            <option value="demo">载入沿槽走线演示工程</option>
            <option value="blank">新建空白工程...</option>
          </select>
          <select
            className="cab-select"
            aria-label="多柜切换"
            value={activeCabIdx}
            onChange={(e) => switchCabinet(+e.target.value)}
          >
            {cabinets.map((c, idx) => (
              <option key={idx} value={idx}>
                {idx === activeCabIdx ? p.name : c.name} ({(idx === activeCabIdx ? p : c).width}×{(idx === activeCabIdx ? p : c).height})
              </option>
            ))}
          </select>
          <button
            className="cab-add"
            title="在同一项目下新增一台控制柜"
            onClick={addCabinet}
          >
            + 加柜
          </button>
          {cabinets.length > 1 && (
            <button
              className="cab-del"
              title="移除当前机柜"
              onClick={removeCabinet}
            >
              删柜
            </button>
          )}
        </div>
        <span />
        <div className="switch">
          {["2D", "分屏", "3D", "原理图", "铭牌设计"].map((n, idx) => (
            <button
              key={n}
              title={`切换至 ${n} 视图（快捷键 ${idx + 1}）`}
              className={layout === n ? "active" : ""}
              onClick={() => {
                setLayout(n);
                fit();
                change("选择");
              }}
            >
              {n}
            </button>
          ))}
        </div>
        <span />
        <Btn
          icon={dark ? Sun : Moon}
          title="切换主题"
          onClick={() => theme(!dark)}
        />
        <Btn
          icon={FilePlus}
          label="新建"
          title="启动新建控制柜模板向导"
          onClick={() => setWizardOpen(true)}
        />
        <Btn
          icon={HelpCircle}
          label="帮助"
          title="操作帮助与快捷键 (F1)"
          active={helpOpen}
          onClick={() => setHelpOpen(!helpOpen)}
        />
        <Btn
          icon={FolderOpen}
          label="打开"
          onClick={() => file.current.click()}
        />
        <Btn
          icon={FileDown}
          label="导出"
          active={exportOpen}
          onClick={() => {
            setExportOpen(!exportOpen);
            setOptOpen(false);
            setCircuitOpen(false);
            setAiOpen(false);
            setPriceOpen(false);
            setNpOpen(false);
            check(false);
          }}
        />
        <button className="save" onClick={save}>
          <Save size={17} />
          保存
        </button>
        <input
          hidden
          ref={file}
          type="file"
          accept=".panelmind,.json"
          onChange={async (e) => {
            try {
              open(JSON.parse(await e.target.files[0].text()));
            } catch {
              notice("文件读取失败");
            }
            e.target.value = "";
          }}
        />
      </header>
      <nav>
        {layout === "分屏" && !wide && (
          <button className="active" onClick={() => panelSet(!panel)}>
            {panel ? "器件库" : "属性"}
          </button>
        )}
        <div className="tool-group">
          <Btn
            icon={Undo2}
            label="撤销"
            title="撤销上一步 (Ctrl+Z)"
            disabled={!stack.current.length}
            onClick={() => history(true)}
          />
          <Btn
            icon={Redo2}
            label="重做"
            title="重做 (Ctrl+Y)"
            disabled={!next.current.length}
            onClick={() => history(false)}
          />
        </div>
        <div className="tool-group">
          {["选择", "平移", "导轨", "线槽", "接线"].map((m, i) => {
            const hk = ["V", "H", "R", "D", "W"][i];
            return (
              <Btn
                key={m}
                icon={[MousePointer2, Hand, PanelTop, BringToFront, Route][i]}
                label={`${m}(${hk})`}
                title={`${m}工具（快捷键 ${hk}）`}
                active={m === mode}
                onClick={() => {
                  if (layout === "3D" || layout === "原理图" || layout === "铭牌设计") setLayout("分屏");
                  change(m);
                }}
              />
            );
          })}
          <Btn
            icon={CircleDot}
            label="接线点(P)"
            title="显示/隐藏全部端子接线点（快捷键 P）"
            active={show || mode === "接线"}
            onClick={() => {
              if (mode === "接线") {
                change("选择");
                toggle(false);
              } else toggle(!show);
            }}
          />
          <Btn
            icon={SquareDashed}
            label={["示意图", "产品图", "工程图"][outline]}
            title="切换示意图、产品图、工程图"
            active={outline !== 0}
            onClick={() => style((outline + 1) % 3)}
          />
        </div>
        <div className="tool-group">
          <Btn
            icon={Sparkles}
            label="智能优化"
            title="自动分区布局、线槽推荐、间距与散热分析"
            active={optOpen}
            onClick={() => {
              setOptOpen(!optOpen);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setPriceOpen(false);
              check(false);
            }}
          />
          <Btn
            icon={Layers}
            label="标准回路"
            title="一键插入常用控制柜回路与自动线号"
            active={circuitOpen}
            onClick={() => {
              setCircuitOpen(!circuitOpen);
              setOptOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setPriceOpen(false);
              setTermOpen(false);
              check(false);
            }}
          />
          <Btn
            icon={ListOrdered}
            label="端子排"
            title="一键批量生成端子排（含固定端挡 EW35、端板与 KLM 标记座）"
            active={termOpen}
            onClick={() => {
              setTermOpen(!termOpen);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setPriceOpen(false);
              setNpOpen(false);
              check(false);
            }}
          />
          <Btn
            icon={Wand2}
            label="AI/IO成柜"
            title="输入I/O表或自然语言描述，自动选型生成整柜"
            active={aiOpen}
            onClick={() => {
              setAiOpen(!aiOpen);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setPriceOpen(false);
              check(false);
            }}
          />
          <Btn
            icon={BadgeDollarSign}
            label="核价/版本"
            title="整柜BOM实时核价报价与版本变更对比"
            active={priceOpen}
            onClick={() => {
              setPriceOpen(!priceOpen);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setNpOpen(false);
              check(false);
            }}
          />
          <Btn
            icon={Tag}
            label="铭牌工作台"
            title="独立铭牌可视化排版设计，并直接插入到前柜门"
            active={layout === "铭牌设计"}
            onClick={() => {
              setLayout(layout === "铭牌设计" ? "分屏" : "铭牌设计");
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setPriceOpen(false);
              setNpOpen(false);
              check(false);
            }}
          />
        </div>
        <span />
        <div className="tool-group">
          <Btn
            icon={Settings2}
            label="柜体配置"
            onClick={() => {
              focus(null);
              expand(false);
              if (layout === "分屏") setLayout("2D");
              change("选择");
            }}
          />
          <button onClick={() => expand(!wide)}>
            {wide ? "显示面板" : "全画布"}
          </button>
        </div>
      </nav>
      <aside>
        <h3>
          器件库
          <span />
          <Btn
            icon={RefreshCw}
            title="扫描并刷新 元器件库/ 目录"
            onClick={reloadLibrary}
          />
          <Btn
            icon={Upload}
            label="EDZ"
            title="导入原厂 .edz 器件数据包"
            onClick={() => edz.current.click()}
          />
          <Btn
            icon={Upload}
            label="导入3D"
            title="导入 .step / .stp / .iges / .brep / .stl / .obj 3D 模型"
            onClick={() => cad3d.current.click()}
          />
        </h3>
        <input
          type="file"
          hidden
          multiple
          accept=".edz"
          ref={edz}
          onChange={upload}
        />
        <input
          type="file"
          hidden
          multiple
          accept=".step,.stp,.iges,.igs,.brep,.stl,.obj"
          ref={cad3d}
          onChange={upload3d}
        />
        <div className="search">
          <Search size={16} />
          <input
            value={q}
            type="search"
            onChange={(e) => query(e.target.value)}
            placeholder="品牌、系列或型号"
          />
        </div>
        <Filters
          parts={parts}
          filtered={filtered}
          f={filters}
          set={filterSet}
          reset={() => {
            query("");
            filterSet({});
          }}
        />
        <section
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.scrollTop + el.clientHeight >= el.scrollHeight - 160 && libLimit < filtered.length) {
              setLibLimit((n) => Math.min(filtered.length, n + 60));
            }
          }}
        >
          {useMemo(
            () =>
              filtered.slice(0, libLimit).map((o) => {
                const badge = trustBadge(o);
                return (
                <button
                  className="part"
                  draggable
                  key={o.id}
                  title={o.id + " · " + badge.label + " · 拖至画布或点击放置"}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", o.id)
                  }
                  onClick={() => addRef.current(o)}
                >
                  {o.pic || o.projection ? (
                    <img
                      draggable={false}
                      loading="lazy"
                      src={o.pic || o.projection}
                    />
                  ) : (
                    <Thumb o={o} />
                  )}
                  <div>
                    <div className="part-head">
                      <span>{o.model}</span>
                      <span className={"trust-badge " + badge.level}>
                        {badge.icon} {badge.label}
                      </span>
                    </div>
                    <small>
                      {o.brand} · {o.cat}
                    </small>
                    <small className="resources">
                      {[
                        o.libPath ? "标准库" : "",
                        o.mesh ? "3D" : "",
                        o.cad2d ? "CAD" : "",
                        o.pic ? "产品图" : "",
                        o.pdf ? "PDF" : "",
                        o.pins.length ? "端子 " + o.pins.length : "",
                      ]
                        .filter(Boolean)
                        .join(" · ") || "尺寸"}
                    </small>
                  </div>
                  <ChevronRight size={14} />
                </button>
                );
              }),
            [filtered, libLimit],
          )}
          {libLimit < filtered.length && (
            <button
              className="opt-apply"
              style={{ margin: "6px 0", width: "100%" }}
              onClick={() => setLibLimit((n) => Math.min(filtered.length, n + 100))}
            >
              加载更多（已显示 {Math.min(libLimit, filtered.length)} / {filtered.length} 项）
            </button>
          )}
          {!filtered.length && <p>没有匹配的器件</p>}
        </section>
      </aside>
      <div className="workspace">
        {layout === "铭牌设计" ? (
          <NameplateStudio
            p={p}
            onInsertMain={(spec) => {
              let nextP;
              if (spec.editingKey) {
                nextP = {
                  ...p,
                  items: p.items.map((o) =>
                    o.key === spec.editingKey
                      ? {
                          ...o,
                          w: spec.w,
                          h: spec.h,
                          name: spec.title || o.name,
                          plateMeta: { ...o.plateMeta, ...spec },
                        }
                      : o,
                  ),
                };
              } else {
                const created = createMainNameplate(p, {
                  style: spec.style,
                  templateId: spec.templateId,
                  specId: spec.specId,
                  mountHoles: spec.mountHoles,
                  w: spec.w,
                  h: spec.h,
                  title: spec.title,
                  voltage: spec.voltage,
                  power: spec.power,
                  serial: spec.serial,
                  maker: spec.maker,
                  fields: spec.fields,
                  elements: spec.elements,
                });
                nextP = created;
              }
              commit(nextP);
              setLayout("分屏");
              swap(1);
              notice("铭牌已插入前柜门（2D/3D 已同步显示）");
            }}
            onAutoBtnPlates={(styleChoice) => {
              const res = autoGenerateButtonPlates(p, styleChoice || "black");
              commit(res.project);
              setLayout("分屏");
              swap(1);
              notice(`已为前门按钮自动生成 ${res.created} 个配套小铭牌`);
            }}
            onExportDxf={() => {
              downloadText(`${p.name}_铭牌雕刻图.dxf`, generateNameplateDxf(p), "application/dxf");
              notice("已导出铭牌矢量雕刻 DXF 图纸");
            }}
            onExportCsv={() => {
              exportNameplateCsv(p);
              notice("已导出铭牌制作清单 CSV");
            }}
          />
        ) : layout === "原理图" ? (
          <Schematic
            p={p}
            routes={routes}
            selectedKey={key}
            selectedLine={line}
            pickItem={(k) => focus(k)}
            pickLine={(l) => {
              select(null);
              wire(l);
            }}
          />
        ) : (
          <>
            <article>
              <div className="faces">
                {faces.map((t, i) => (
                  <button
                    key={i}
                    className={i === face ? "on" : ""}
                    onClick={() => swap(i)}
                  >
                    {t}
                    {face === i ? "  (" + W + " × " + H + " mm)" : ""}
                  </button>
                ))}
                <span />
                <div className="layers-bar">
                  {[
                    ["rail", "导轨"],
                    ["duct", "线槽"],
                    ["wire", "走线"],
                    ["tag", "位号"],
                    ["dim", "标注"],
                  ].map(([lk, ll]) => (
                    <label key={lk}>
                      <input
                        type="checkbox"
                        checked={layers[lk]}
                        onChange={(e) => setLayers({ ...layers, [lk]: e.target.checked })}
                      />
                      {ll}
                    </label>
                  ))}
                </div>
              </div>
              {multiKeys.length > 1 && (
                <div className="align-bar">
                  <span>已框选 {multiKeys.length} 项：</span>
                  <button onClick={() => alignSelected("left")}>左对齐</button>
                  <button onClick={() => alignSelected("top")}>顶对齐</button>
                  <button onClick={() => alignSelected("bottom")}>底对齐</button>
                  <button onClick={() => alignSelected("dist")}>水平等距</button>
                  <button onClick={() => alignSelected("vdist")}>垂直等距</button>
                  <button
                    onClick={() => {
                      const title = prompt("自定义标准回路名称", "我的标准回路");
                      if (!title?.trim()) return;
                      const sel = elements.filter((o) => multiKeys.includes(o.key) && !rails(o));
                      if (!sel.length) return;
                      setCustomCircuits(saveCustomCircuit(title.trim(), sel, p.lines));
                      notice(`已保存标准回路「${title.trim()}」`);
                    }}
                  >
                    存为标准回路
                  </button>
                  <button onClick={remove}>删除所选</button>
                </div>
              )}
              <div
                className={
                  "stage " +
                  (mode === "平移" ? "hand" : mode === "选择" ? "" : "cross")
                }
                ref={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const a = parts.find(
                    (o) => o.id === e.dataTransfer.getData("text/plain"),
                  );
                  if (a) {
                    const [x, y] = point(e);
                    add(a, x - a.w / 2, y - a.h / 2);
                  }
                }}
                onWheel={(e) => {
                  let b = stage.current.getBoundingClientRect();
                  zoom(
                    e.deltaY > 0 ? 0.88 : 1 / 0.88,
                    e.clientX - b.left,
                    e.clientY - b.top,
                  );
                }}
                onPointerDown={(e) => down(e)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
              >
                <div
                  className="plate"
                  style={{
                    width: W,
                    height: H,
                    transform:
                      "translate(" + ox + "px," + oy + "px) scale(" + s + ")",
                  }}
                >
                  {snap && (
                    <div
                      className="marks"
                      style={{
                        backgroundSize:
                          grid * Math.ceil(7 / (s * grid)) +
                          "px " +
                          grid * Math.ceil(7 / (s * grid)) +
                          "px",
                        backgroundPosition:
                          (-grid * Math.ceil(7 / (s * grid))) / 2 +
                          "px " +
                          (-grid * Math.ceil(7 / (s * grid))) / 2 +
                          "px",
                      }}
                    />
                  )}
                  <div className="dim">{W} mm</div>
                  <div className="dim vert" style={{ width: H }}>
                    {H} mm
                  </div>
                  {face === 0 &&
                    [0, 1, 2, 3].map((i) => (
                      <em
                        key={i}
                        style={{ left: i % 2 ? W - 17 : 7, top: i > 1 ? H - 17 : 7 }}
                      />
                    ))}
                  {elements
                    .filter((o) => (o.kind === "rail" ? layers.rail : o.kind === "duct" ? layers.duct : true))
                    .slice()
                    .sort((a, b) => Number(rails(b)) - Number(rails(a)))
                    .map((o) => (
                      <div
                        key={o.key}
                        className={
                          "item " +
                          o.kind +
                          (o.key === key || multiKeys.includes(o.key) ? " selected" : "") +
                          (layoutWarn.overlapKeys.has(o.key) ? " item-overlap" : "") +
                          (!layoutWarn.overlapKeys.has(o.key) && layoutWarn.tightKeys.has(o.key) ? " item-tight-duct" : "") +
                          (o.h > o.w && rails(o) ? " vertical" : "") +
                          (o.kind === "duct" && o.ductType && o.ductType !== "mixed" ? " duct-" + o.ductType : "")
                        }
                        title={o.kind === "duct" ? `${o.tag} (${o.ductType === "power" ? "强电槽" : o.ductType === "signal" ? "弱电槽" : "混合槽"})` : undefined}
                        style={{ left: o.x, top: o.y, width: o.w, height: o.h }}
                        onPointerDown={(e) => down(e, o)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          focus(o.key);
                          setPropModalKey(o.key);
                        }}
                      >
                        {!rails(o) && (
                          <>
                            {layoutWarn.overlapKeys.has(o.key) ? (
                              <em className="warn-badge overlap">重叠</em>
                            ) : layoutWarn.tightKeys.has(o.key) ? (
                              <em className="warn-badge tight">
                                距槽{layoutWarn.tightDucts.find((t) => t.key === o.key)?.gap}
                              </em>
                            ) : null}
                            {layers.tag && (
                              <b>
                                {o.locked ? "🔒" : ""}
                                {o.tag}
                              </b>
                            )}
                        {outline === 0 ? (
                          <Front o={o} />
                        ) : outline === 1 ? (
                          o.pic ? (
                            <Photo src={o.pic} />
                          ) : o.projection ? (
                            <img draggable={false} src={o.projection} />
                          ) : (
                            <Front o={o} />
                          )
                        ) : o.projection ? (
                          <img draggable={false} src={o.projection} />
                        ) : (
                          <small>
                            {o.model}
                            <br />
                            {o.w}×{o.h}
                          </small>
                        )}
                      </>
                    )}
                  </div>
                ))}
              {layers.wire && (
                <svg width={W} height={H}>
                  {routes
                    .filter((r) => r.face === face || (face === 1 && r.crossDoor && r.path))
                    .map(({ l, path, doorPath, crossDoor, color, title }) => {
                      const dPath =
                        face === 1 && crossDoor
                          ? doorPath || (() => {
                              const end = get(l.a.key)?.face === 1 ? l.a : l.b;
                              const o = get(end.key);
                              const pin = o?.pins?.[end.i] || ["", o.w / 2, o.h / 2];
                              const dx = o.x + pin[1];
                              const dy = o.y + o.h - pin[2];
                              return [[26, dy], [dx, dy]];
                            })()
                          : path;
                      return dPath ? (
                        <g key={l.id}>
                          <path
                            key={l.id}
                            d={"M" + dPath.map((v) => v.join(",")).join(" L")}
                            stroke={color}
                            style={
                              line === l
                                ? { filter: "drop-shadow(0 0 2px #ff9800)" }
                                : {}
                            }
                            strokeWidth={line === l ? 3.8 : 2.3}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            fill="none"
                            onPointerDown={(ev) => {
                              ev.stopPropagation();
                              select(null);
                              wire(l);
                            }}
                          >
                            <title>
                              {title +
                                " · " +
                                wireInfo(l).slice(0, 2).join(" · ")}
                            </title>
                          </path>
                          {(l.role === "plus" || l.role === "zero") && (
                            <text
                              x={dPath[0][0] + 3}
                              y={dPath[0][1] - 3}
                              style={{
                                pointerEvents: "none",
                                paintOrder: "stroke",
                                stroke: "white",
                                strokeWidth: 2,
                                fontSize: 9,
                                fontWeight: 700,
                                fill: color,
                              }}
                            >
                              {l.role === "plus" ? "+24V" : "0V"}
                            </text>
                          )}
                          {l.role === "earth" && (
                            <path
                              style={{ pointerEvents: "none" }}
                              d={"M" + dPath.map((v) => v.join(",")).join(" L")}
                              stroke="#ffdf30"
                              strokeDasharray="6 5"
                              strokeWidth="2.3"
                              fill="none"
                            />
                          )}
                        </g>
                      ) : (
                        (() => {
                          const [x1, y1] = xy(l.a);
                          const [x2, y2] = xy(l.b);
                          const midY = round((y1 + y2) / 2);
                          const previewPath = `M${x1},${y1} L${x1},${midY} L${x2},${midY} L${x2},${y2}`;
                          return (
                            <g key={l.id}>
                              <path
                                d={previewPath}
                                stroke={color}
                                strokeWidth={line === l ? 3.4 : 2.1}
                                strokeDasharray="5 4"
                                strokeLinejoin="round"
                                fill="none"
                                style={{ pointerEvents: "stroke", cursor: "pointer", opacity: 0.88 }}
                                onPointerDown={(ev) => {
                                  ev.stopPropagation();
                                  select(null);
                                  wire(l);
                                }}
                              >
                                <title>{title + "（未入槽直连，布置或靠近线槽后自动入槽）"}</title>
                              </path>
                              {[
                                [x1, y1],
                                [x2, y2],
                              ].map(([px, py], i) => (
                                <circle
                                  key={i}
                                  cx={px}
                                  cy={py}
                                  r={3.5}
                                  stroke="#ea580c"
                                  strokeWidth={1.6}
                                  fill="#ffffff"
                                  style={{ pointerEvents: "none" }}
                                />
                              ))}
                            </g>
                          );
                        })()
                      );
                    })}
                  {mode === "接线" && start && get(start.key)?.face === face && cursorPt && (
                    <line
                      x1={xy(start)[0]}
                      y1={xy(start)[1]}
                      x2={cursorPt[0]}
                      y2={cursorPt[1]}
                      stroke="#f97316"
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                </svg>
              )}
              {layers.dim && face === 0 && (() => {
                    const rails0 = elements.filter((o) => o.kind === "rail").sort((a, b) => a.y - b.y);
                    const hDucts = elements.filter((o) => o.kind === "duct" && o.w > o.h).sort((a, b) => a.y - b.y);
                    const vDucts = elements.filter((o) => o.kind === "duct" && o.h >= o.w).sort((a, b) => a.x - b.x);
                    const dimLines = [];
                    rails0.forEach((r, idx) => {
                      const above = hDucts
                        .filter((d) => d.y + d.h <= r.y + 1 && Math.min(r.x + r.w, d.x + d.w) > Math.max(r.x, d.x))
                        .sort((a, b) => b.y - a.y)[0];
                      if (above) {
                        const y1 = above.y + above.h;
                        const gap = round(r.y - y1);
                        if (gap >= 2) {
                          dimLines.push({
                            key: `ra-${idx}`,
                            type: "ra",
                            railKey: r.key,
                            ductKey: above.key,
                            value: gap,
                            x1: r.x + Math.min(48, r.w * 0.2),
                            y1,
                            x2: r.x + Math.min(48, r.w * 0.2),
                            y2: r.y,
                            label: `槽轨 ${gap}`,
                            warn: gap < 25,
                          });
                        }
                      }
                      const below = hDucts
                        .filter((d) => d.y >= r.y + r.h - 1 && Math.min(r.x + r.w, d.x + d.w) > Math.max(r.x, d.x))
                        .sort((a, b) => a.y - b.y)[0];
                      if (below) {
                        const y1 = r.y + r.h;
                        const gap = round(below.y - y1);
                        if (gap >= 2) {
                          dimLines.push({
                            key: `rb-${idx}`,
                            type: "rb",
                            railKey: r.key,
                            ductKey: below.key,
                            value: gap,
                            x1: r.x + r.w - Math.min(48, r.w * 0.2),
                            y1,
                            x2: r.x + r.w - Math.min(48, r.w * 0.2),
                            y2: below.y,
                            label: `槽轨 ${gap}`,
                            warn: gap < 25,
                          });
                        }
                      }
                      if (idx + 1 < rails0.length) {
                        const nr = rails0[idx + 1];
                        const cy1 = r.y + r.h / 2;
                        const cy2 = nr.y + nr.h / 2;
                        const pitch = round(cy2 - cy1);
                        dimLines.push({
                          key: `rr-${idx}`,
                          type: "rr",
                          r1Key: r.key,
                          r2Key: nr.key,
                          value: pitch,
                          x1: W / 2,
                          y1: cy1,
                          x2: W / 2,
                          y2: cy2,
                          label: `轨距 ${pitch}`,
                          warn: false,
                          subtle: true,
                        });
                      }
                    });
                    if (vDucts.length) {
                      const ld = vDucts[0];
                      if (ld.x >= 4) {
                        dimLines.push({ key: "ml", type: "ml", ductKey: ld.key, value: round(ld.x), x1: 0, y1: ld.y + 40, x2: ld.x, y2: ld.y + 40, label: `边${round(ld.x)}`, horiz: true });
                      }
                      const rd = vDucts[vDucts.length - 1];
                      const rGap = round(W - (rd.x + rd.w));
                      if (rGap >= 4) {
                        dimLines.push({ key: "mr", type: "mr", ductKey: rd.key, value: rGap, x1: rd.x + rd.w, y1: rd.y + 40, x2: W, y2: rd.y + 40, label: `边${rGap}`, horiz: true });
                      }
                    }
                    if (hDucts.length && hDucts[0].y >= 4) {
                      const td = hDucts[0];
                      dimLines.push({ key: "mt", type: "mt", ductKey: td.key, value: round(td.y), x1: td.x + td.w * 0.5, y1: 0, x2: td.x + td.w * 0.5, y2: td.y, label: `顶${round(td.y)}` });
                    }
                    if (!dimLines.length) return null;
                    return (
                      <svg width={W} height={H} style={{ pointerEvents: "none", zIndex: 4 }}>
                        {dimLines.map((dl) => {
                          const col = dl.warn ? "#dc2626" : dl.subtle ? "#0284c7" : "#007d78";
                          const mx = (dl.x1 + dl.x2) / 2;
                          const my = (dl.y1 + dl.y2) / 2;
                          return (
                            <g key={dl.key}>
                              <line
                                x1={dl.x1}
                                y1={dl.y1}
                                x2={dl.x2}
                                y2={dl.y2}
                                stroke={col}
                                strokeWidth="1"
                                strokeDasharray={dl.subtle ? "3 3" : "2 2"}
                              />
                              {dl.horiz ? (
                                <>
                                  <line x1={dl.x1} y1={dl.y1 - 4} x2={dl.x1} y2={dl.y1 + 4} stroke={col} strokeWidth="1" />
                                  <line x1={dl.x2} y1={dl.y2 - 4} x2={dl.x2} y2={dl.y2 + 4} stroke={col} strokeWidth="1" />
                                </>
                              ) : (
                                <>
                                  <line x1={dl.x1 - 5} y1={dl.y1} x2={dl.x1 + 5} y2={dl.y1} stroke={col} strokeWidth="1" />
                                  <line x1={dl.x2 - 5} y1={dl.y2} x2={dl.x2 + 5} y2={dl.y2} stroke={col} strokeWidth="1" />
                                </>
                              )}
                              <g
                                className="dim-badge-edit"
                                style={{ pointerEvents: "auto", cursor: "pointer" }}
                                onPointerDown={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setDimEdit({ ...dl, inputVal: String(dl.value) });
                                }}
                              >
                                <title>双击手动修改尺寸 (mm)</title>
                                <rect x={mx - 23} y={my - 6.5} width="46" height="13" rx="2.5" fill="rgba(255,255,255,0.95)" stroke={col} strokeWidth="0.8" />
                                <text x={mx} y={my + 2.8} textAnchor="middle" fontSize="7.5" fontWeight="bold" fill={col}>
                                  {dl.label}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
              {marquee && (
                <div
                  className="marquee"
                  style={{
                    left: Math.min(marquee.x1, marquee.x2),
                    top: Math.min(marquee.y1, marquee.y2),
                    width: Math.abs(marquee.x2 - marquee.x1),
                    height: Math.abs(marquee.y2 - marquee.y1),
                  }}
                />
              )}
              {drag.current?.type === "move" && obj && !rails(obj) && (() => {
                const leftNeigh = elements
                  .filter((o) => o !== obj && !rails(o) && Math.min(obj.y + obj.h, o.y + o.h) > Math.max(obj.y, o.y) && o.x + o.w <= obj.x + 0.5)
                  .sort((a, b) => b.x + b.w - (a.x + a.w))[0];
                const leftX = leftNeigh ? leftNeigh.x + leftNeigh.w : 0;
                const topNeigh = elements
                  .filter((o) => o !== obj && Math.min(obj.x + obj.w, o.x + o.w) > Math.max(obj.x, o.x) && o.y + o.h <= obj.y + 0.5)
                  .sort((a, b) => b.y + b.h - (a.y + a.h))[0];
                const topY = topNeigh ? topNeigh.y + topNeigh.h : 0;
                return (
                  <>
                    {obj.x - leftX > 0.5 && (
                      <div className="guide-dim h" style={{ left: leftX, top: obj.y + obj.h / 2, width: obj.x - leftX }}>
                        <span>{round(obj.x - leftX)} mm</span>
                      </div>
                    )}
                    {obj.y - topY > 0.5 && (
                      <div className="guide-dim v" style={{ left: obj.x + obj.w / 2, top: topY, height: obj.y - topY }}>
                        <span>{round(obj.y - topY)} mm</span>
                      </div>
                    )}
                  </>
                );
              })()}
              {(show || mode === "接线") &&
                elements.map((o) =>
                  o.pins.map(([n, x, y], i) => (
                    <button
                      className={
                        "pin " +
                        (start?.key === o.key && start.i === i ? "lit" : "")
                      }
                      key={o.key + i}
                      style={{ left: o.x + x, top: o.y + o.h - y }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        connect(o, i);
                      }}
                      onPointerUp={(e) => {
                        if (mode === "接线" && start && (start.key !== o.key || start.i !== i)) {
                          e.stopPropagation();
                          connect(o, i);
                        }
                      }}
                      title={o.tag + " · " + n}
                    />
                  )),
                )}
              {layoutWarn.tightDucts.length > 0 && (
                <svg width={W} height={H} style={{ pointerEvents: "none", zIndex: 5 }}>
                  {layoutWarn.tightDucts.map((td) => {
                    const my = (td.y1 + td.y2) / 2;
                    return (
                      <g key={td.key + "-td"}>
                        <line x1={td.x} y1={td.y1} x2={td.x} y2={td.y2} stroke="#ea580c" strokeWidth="1.5" strokeDasharray="2 2" />
                        <line x1={td.x - 6} y1={td.y1} x2={td.x + 6} y2={td.y1} stroke="#ea580c" strokeWidth="1.4" />
                        <line x1={td.x - 6} y1={td.y2} x2={td.x + 6} y2={td.y2} stroke="#ea580c" strokeWidth="1.4" />
                        <rect x={td.x - 24} y={my - 6} width="48" height="12" rx="2.5" fill="#fff7ed" stroke="#ea580c" strokeWidth="0.8" />
                        <text x={td.x} y={my + 2.8} textAnchor="middle" fontSize="7.2" fontWeight="bold" fill="#c2410c">
                          距槽{td.gap}mm
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          </div>
          {(layoutWarn.overlapList.length > 0 || layoutWarn.tightDucts.length > 0) && (
            <div className="stage-warn-bar">
              {layoutWarn.overlapList.length > 0 && (
                <button
                  className="warn-pill red"
                  onClick={() => focus(layoutWarn.overlapList[0].aKey)}
                  title={layoutWarn.overlapList.map((x) => x.message).join("\n")}
                >
                  重叠 {layoutWarn.overlapList.length} 处（{layoutWarn.overlapList[0].aTag}）
                </button>
              )}
              {layoutWarn.tightDucts.length > 0 && (
                <button
                  className="warn-pill amber"
                  onClick={() => focus(layoutWarn.tightDucts[0].key)}
                  title={layoutWarn.tightDucts.map((x) => x.message).join("\n")}
                >
                  近槽影响接线 {layoutWarn.tightDucts.length} 处（{layoutWarn.tightDucts[0].gap}mm）
                </button>
              )}
              <button
                className="warn-fix-btn"
                onClick={() => {
                  const res = autoLayout(p);
                  commit(res.project);
                  fit();
                  notice("已自动重新避让排布并优化槽轨间距");
                }}
              >
                自动避让重排
              </button>
            </div>
          )}
          {mode === "接线" && (
            <div className="wirebar">
              <WireChoice value={role} set={setRole} label="新线" />
            </div>
          )}
          <div className="zoom">
            <Btn icon={Minus} title="缩小" onClick={() => zoom(0.8)} />
            {Math.round(view.z * 100)}%
            <Btn icon={Plus} title="放大" onClick={() => zoom(1.25)} />
            <i />
            <Btn icon={Maximize} title="适应画布" onClick={fit} />
          </div>
          {(msg || mode !== "选择") && (
            <div className="hint">
              {msg ||
                (mode === "接线"
                  ? start
                    ? desc(start) + " → 请选择终点"
                    : "点击两个接线点，Esc 退出"
                  : mode === "补点"
                    ? "在器件上点击新增端子，Esc 退出"
                    : "拖动鼠标" +
                      (mode === "平移" ? "平移画布" : "绘制" + mode) +
                      "，Esc 退出")}
            </div>
          )}
        </article>
        {layout !== "2D" && (
          <Cabinet
            p={p}
            routes={routes}
            selected={key}
            selectedLineId={line?.id || null}
            pick={(id) => {
              if (get(id).face !== face) swap(get(id).face);
              focus(id);
            }}
          />
        )}
          </>
        )}
      </div>
      <aside className="right">
        <h3>
          属性
          <span />
          {obj && (
            <Btn
              icon={Copy}
              title="复制副本"
              onClick={() => add(obj, obj.x + 15, obj.y + 15)}
            />
          )}
          {(obj || line) && <Btn icon={Trash2} title="删除" onClick={remove} />}
        </h3>
        {obj ? (
          <>
            <h4 className="sel">
              {obj.cat || obj.name}　({obj.tag})
            </h4>
            {!hdr && (
              <div className="identity">
                {(obj.pic || obj.projection) && (
                  <img src={obj.pic || obj.projection} />
                )}
                <div>
                  {obj.name}
                  <small>{obj.model}</small>
                  <small>
                    {obj.w} × {obj.h} {obj.d ? "× " + obj.d : ""} mm
                  </small>
                </div>
              </div>
            )}
            {!hdr && (
              <div className="meta">
                {info.brand} · {info.series}
                <small>
                  {info.mesh ? "三维实体" : "近似外形"}
                  {info.cad2d ? " · DWG / DXF" : ""}
                  {info.cadOnly ? " · STEP 包络尺寸" : ""}
                  {(obj.pinSource || info.pinSource) &&
                    " · 端子：" + (obj.pinSource || info.pinSource)}
                </small>
                {info.libPath && <small>库文件：元器件库/{info.libPath}</small>}
                {info.review && Array.isArray(info.cadSize) && (
                  <small className="warning">
                    CAD 包络 {info.cadSize.join(" × ")}{" "}
                    mm，与库尺寸有差异，请复核
                  </small>
                )}
                {typeof info.source === "string" &&
                  info.source.startsWith("https://") && (
                    <a href={info.source} target="_blank" rel="noreferrer">
                      厂家页面 ↗
                    </a>
                  )}{" "}
                {info.pdf && (
                  <a href={info.pdf} target="_blank" rel="noreferrer">
                    规格书 ↗
                  </a>
                )}
              </div>
            )}
            <h4>基本属性</h4>
            <Field
              label="位号（标识）"
              type="text"
              v={obj.tag}
              set={(tag) => patch({ tag })}
            />
            {!hdr && (
              <div style={{ margin: "6px 0" }}>
                <Btn
                  icon={obj.locked ? Lock : Unlock}
                  label={obj.locked ? "位置已锁定（自动布局保留）" : "锁定当前位置"}
                  active={!!obj.locked}
                  onClick={() => patch({ locked: !obj.locked })}
                />
              </div>
            )}
            {obj.kind === "duct" && (
              <label>
                线槽用途（强弱电隔离）
                <select
                  value={obj.ductType || "mixed"}
                  onChange={(e) => patch({ ductType: e.target.value })}
                >
                  <option value="mixed">混合通用槽</option>
                  <option value="power">强电动力专用槽</option>
                  <option value="signal">弱电信号/控制专用槽</option>
                </select>
              </label>
            )}
            <div className="fields">
              {["x", "y", "w", "h"].map((k, i) => (
                <Field
                  key={k}
                  label={["X 坐标", "Y 坐标", "宽度 W", "高度 H"][i] + " (mm)"}
                  v={obj[k]}
                  set={i < 2 || hdr ? (v) => patch({ [k]: v }) : null}
                />
              ))}
            </div>
            {(obj.kind === "terminal" || obj.cat === "端子") && (
              <div className="term-inline-box">
                <b>端子排位数与附件配置</b>
                <div className="fields">
                  <label>
                    位数 (1~64)
                    <input
                      type="number"
                      min="1"
                      max="64"
                      value={obj.terminalMeta?.count ?? Math.max(1, Math.round((obj.pins?.length || 20) / 2))}
                      onChange={(e) => {
                        const c = Math.max(1, Math.min(64, Math.round(+e.target.value || 10)));
                        patch(resizeTerminalStrip(obj, { count: c }));
                      }}
                    />
                  </label>
                  <label>
                    排位号
                    <input
                      value={obj.terminalMeta?.stripTag ?? obj.tag}
                      onChange={(e) => patch(resizeTerminalStrip(obj, { tag: e.target.value }))}
                    />
                  </label>
                </div>
                <div className="acc-list">
                  {[
                    ["endClamps", "左右固定端挡 (EW35)"],
                    ["endCover", "右侧绝缘端板 (D-UK)"],
                    ["markerHolder", "分组标记座 (KLM 牌)"],
                  ].map(([ak, lbl]) => {
                    const checked = obj.terminalMeta?.[ak] ?? true;
                    return (
                      <label key={ak}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => patch(resizeTerminalStrip(obj, { [ak]: e.target.checked }))}
                        />
                        {lbl}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            {!hdr && (
              <>
                <h4>
                  端子列表 · {obj.pins.length}
                  <span />
                  <Btn
                    icon={BookmarkPlus}
                    label="存回库"
                    title="将当前尺寸和端子保存到 元器件库/自定义补充"
                    onClick={saveToLibrary}
                  />
                  <Btn
                    icon={Plus}
                    label="补点"
                    active={mode === "补点"}
                    onClick={() => change(mode === "补点" ? "选择" : "补点")}
                  />
                </h4>
                <table>
                  <thead>
                    <tr>
                      <th>端子号</th>
                      <th>X (mm)</th>
                      <th>Y (mm)</th>
                      <th>出线</th>
                    </tr>
                  </thead>
                  <tbody>
                    {obj.pins.map(([n, x, y], i) => (
                      <tr key={i} onClick={() => connect(obj, i)}>
                        <td>{n}</td>
                        <td>{round(obj.x + x)}</td>
                        <td>{round(obj.y + obj.h - y)}</td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <select
                            aria-label={n + " 出线方向"}
                            value={
                              obj.pins[i][3] || (y >= obj.h / 2 ? "上" : "下")
                            }
                            onChange={(e) =>
                              patch({
                                pins: obj.pins.map((v, j) =>
                                  i === j ? [n, x, y, e.target.value, v[4]] : v,
                                ),
                              })
                            }
                          >
                            {["上", "下", "左", "右"].map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!obj.pins.length && (
                  <p>未读取到坐标，可点击「补点」手动标记。</p>
                )}
              </>
            )}
          </>
        ) : line ? (
          <>
            <h4>连接关系</h4>
            {(() => {
              const curRoute = routes.find((r) => r.l === line);
              return (
                <>
                  <p>
                    {curRoute?.length
                      ? `三维实算净长 ${curRoute.length} mm${curRoute.crossDoor ? "（含跨门活动段 120mm 与门内走线）" : ""}`
                      : "未入槽"}
                  </p>
                  {curRoute?.segregationWarning && (
                    <p className="warning">
                      ⚠ 强弱电混槽告警：经过不匹配的线槽，建议独立分配动力/信号槽
                    </p>
                  )}
                </>
              );
            })()}
            <Field
              label="线号 / 号码管"
              type="text"
              v={line.wireNo || ""}
              set={(wireNo) => editLine({ ...line, wireNo })}
            />
            <label>
              线径规格 (mm²)
              <select
                value={line.gauge || ""}
                onChange={(e) => editLine({ ...line, gauge: e.target.value })}
              >
                <option value="">自动按回路匹配 (1.0 / 2.5 mm²)</option>
                {["0.5 mm²", "0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²", "10.0 mm²"].map(
                  (g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ),
                )}
              </select>
            </label>
            <WireChoice
              value={line.role}
              set={(r) => editLine({ ...line, role: r, color: wiring[r][2] })}
            />
            <p>
              机械电气回路配色参考 IEC 60204-1 §13.2。+24 V 与 0 V
              靠标识区分。红色相线属于项目约定。
            </p>
            {!line.role && <small>原线色 {wireInfo(line)[1]}</small>}
            {(!line.role || line.role === "none") && (
              <div className="colors">
                {colors.map((c) => (
                  <button
                    key={c}
                    title={"线色 " + c}
                    style={{ background: c }}
                    onClick={() => {
                      const n = { ...line, role: undefined, color: c };
                      commit({
                        ...p,
                        lines: p.lines.map((l) => (l === line ? n : l)),
                      });
                      wire(n);
                    }}
                  />
                ))}
              </div>
            )}
            <p>
              {desc(line.a)} → {desc(line.b)}
            </p>
          </>
        ) : (
          <>
            <h4>柜体尺寸 · mm</h4>
            <Presets
              p={p}
              apply={(v) => {
                commit(v);
                fit();
              }}
            />
            {["width", "height", "depth", "w", "h"].map((k, i) => (
              <Field
                key={k}
                label={["柜宽", "柜高", "柜深", "安装板宽", "安装板高"][i]}
                v={p[k]}
                set={(v) => {
                  if (v >= 50 && v <= 10000) {
                    commit({ ...p, box: "", [k]: v });
                    fit();
                  } else notice("请输入 50～10000 mm");
                }}
              />
            ))}
            <p>调整尺寸保留器件原坐标，请复核边界。</p>
            <h4>柜体必备附件（3D 实时显示）</h4>
            <div className="acc-list">
              {[
                ["docPocket", "前门内侧图纸文件夹（A4 资料袋）"],
                ["cabinetLight", "顶部柜内 LED 照明灯与开关"],
                ["coolingFan", "侧板散热风机与百叶滤网"],
                ["groundingBar", "底部接地铜汇流排"],
              ].map(([ak, label]) => {
                const checked = p.accessories?.[ak] ?? true;
                return (
                  <label key={ak}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        commit({
                          ...p,
                          accessories: {
                            docPocket: true,
                            cabinetLight: true,
                            coolingFan: true,
                            groundingBar: true,
                            ...(p.accessories || {}),
                            [ak]: e.target.checked,
                          },
                        })
                      }
                    />
                    {label}
                  </label>
                );
              })}
            </div>
          </>
        )}
      </aside>
      <footer>
        <Dot color="#0ca94e" size={30} strokeWidth={6} />
        {(() => {
          const modalLine = wireModal ? p.lines.find((l) => l.id === wireModal.id) : null;
          if (!modalLine) return null;
          const quickRoles = [
            ["l1", "L1 黄相"],
            ["l2", "L2 绿相"],
            ["l3", "L3 红相"],
            ["power", "主动力 黑"],
            ["plus", "+24V 蓝"],
            ["zero", "0V 蓝"],
            ["neutral", "N 零线"],
            ["earth", "PE 接地"],
            ["control", "控制信号"],
            ["ac", "交流控制 红"],
          ];
          const updateModalLine = (patchObj) => {
            const nextL = { ...modalLine, ...patchObj };
            commit({ ...p, lines: p.lines.map((l) => (l.id === modalLine.id ? nextL : l)) });
            wire(nextL);
          };
          return (
            <div className="wire-modal" onClick={(e) => e.stopPropagation()}>
              <div className="wire-modal-hdr">
                <b>线缆功能确认</b>
                <span className="wire-auto-tag">已自动识别：{wireModal.detectedLabel}</span>
                <button onClick={() => setWireModal(null)}>×</button>
              </div>
              <div className="wire-modal-end">
                {desc(modalLine.a)} → {desc(modalLine.b)}
              </div>
              <div className="wire-role-chips">
                {quickRoles.map(([rk, rlbl]) => (
                  <button
                    key={rk}
                    className={modalLine.role === rk ? "active" : ""}
                    onClick={() =>
                      updateModalLine({
                        role: rk,
                        color: wiring[rk]?.[2] || modalLine.color,
                        gauge:
                          ["l1", "l2", "l3", "power", "earth", "redL"].includes(rk)
                            ? "2.5 mm²"
                            : rk === "neutral"
                              ? "1.5 mm²"
                              : "1.0 mm²",
                      })
                    }
                  >
                    <em
                      style={{
                        background:
                          rk === "earth"
                            ? "repeating-linear-gradient(45deg,#008545 0 3px,#ffdf30 3px 6px)"
                            : wiring[rk]?.[2],
                      }}
                    />
                    {rlbl}
                  </button>
                ))}
              </div>
              <div className="fields">
                <label>
                  线号 / 号码管
                  <input
                    value={modalLine.wireNo || ""}
                    onChange={(e) => updateModalLine({ wireNo: e.target.value })}
                  />
                </label>
                <label>
                  线径规格
                  <select
                    value={modalLine.gauge || "1.0 mm²"}
                    onChange={(e) => updateModalLine({ gauge: e.target.value })}
                  >
                    {["0.5 mm²", "0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²", "10.0 mm²"].map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10 }}>
                <button
                  className="cab-del"
                  onClick={() => {
                    commit({ ...p, lines: p.lines.filter((l) => l.id !== modalLine.id) });
                    wire(null);
                    setWireModal(null);
                  }}
                >
                  撤销此线
                </button>
                <button className="save" onClick={() => setWireModal(null)}>
                  确定 (Enter)
                </button>
              </div>
            </div>
          );
        })()}
        <button
          className={issues.length ? "warning" : ""}
          onClick={() => check(!audit)}
        >
          工程检查 {issues.length || "✓"} · 接线表 {routes.length}
        </button>
        {audit && (
          <div className="audit">
            <h3>
              工程检查与车间施工接线表（已接 {p.lines.filter((l) => l.done).length} / {p.lines.length} 根 · {p.lines.length ? Math.round((p.lines.filter((l) => l.done).length / p.lines.length) * 100) : 0}%）
              <span />
              <button onClick={() => exportList(true)}>物料表</button>
              <button onClick={() => exportList(false)}>接线表</button>
              <button onClick={() => check(false)}>关闭</button>
            </h3>
            {issues.length ? (
              issues.map((t, i) => (
                <p className="warning" key={i}>
                  {t}
                </p>
              ))
            ) : (
              <p>未发现越界、器件重叠或断槽。未校验电气逻辑。</p>
            )}
            {routes.map((r) => (
              <button
                key={r.l.id}
                className={line === r.l ? "active" : ""}
                onClick={() => {
                  swap(r.face);
                  wire(r.l);
                  check(false);
                  expand(false);
                  if (layout === "原理图" || layout === "铭牌设计") setLayout("分屏");
                }}
              >
                <input
                  type="checkbox"
                  checked={!!r.l.done}
                  title="标记该线已施工压接完成"
                  style={{ width: "auto", margin: 0 }}
                  onClick={(ev) => ev.stopPropagation()}
                  onChange={(ev) => {
                    const nextDone = ev.target.checked;
                    commit({
                      ...p,
                      lines: p.lines.map((l) =>
                        l.id === r.l.id ? { ...l, done: nextDone } : l,
                      ),
                    });
                  }}
                />
                <b style={{ color: r.color }}>●</b>
                {r.l.wireNo ? `[${r.l.wireNo}] ` : ""}
                {r.title} · {wireInfo(r.l)[0]}
                <span />
                {r.path ? r.length + " mm" : "未入槽"}
              </button>
            ))}
            <p>
              长度为三维实算净长；点击导线可在 2D/3D 中高亮追踪，勾选复选框可记录车间施工进度。
            </p>
          </div>
        )}
        {optOpen && (
          <div className="audit opt-panel">
            <h3>
              智能优化与工程分析
              <span />
              <button
                className="save"
                onClick={() => {
                  const res = autoLayout(p);
                  commit(res.project);
                  swap(0);
                  notice(
                    `已自动分区排布 ${res.summary.placed} 件器件（${res.summary.rows} 排，可 Ctrl+Z 撤销）`,
                  );
                }}
              >
                一键自动布局
              </button>
              <button
                className="opt-apply"
                onClick={() => {
                  const res = autoWireByPotential(p);
                  commit(res.project);
                  notice(`已自动连接 ${res.addedCount} 条同电位及主回路导线`);
                }}
              >
                一键自动连线
              </button>
              <button onClick={() => setOptOpen(false)}>关闭</button>
            </h3>
            <div className="opt-card">
              <b>空间与柜体建议</b>
              <p>
                当前安装板 {p.w} × {p.h} mm（柜深 {p.depth} mm）；自动分区需{" "}
                {layoutPlan.summary.requiredW} × {layoutPlan.summary.requiredH}{" "}
                mm，最小柜深 {layoutPlan.summary.requiredD} mm。
              </p>
              {(!layoutPlan.summary.fitsWidth ||
                !layoutPlan.summary.fitsHeight ||
                !layoutPlan.summary.fitsDepth) &&
                layoutPlan.summary.recommendedTemplate && (
                  <button
                    className="opt-apply"
                    onClick={() => {
                      const t = layoutPlan.summary.recommendedTemplate;
                      const sized = {
                        ...p,
                        width: t.width,
                        height: t.height,
                        depth: t.depth,
                        w: t.w,
                        h: t.h,
                        box: t.id,
                      };
                      commit(autoLayout(sized).project);
                      fit();
                      notice(`已切换推荐柜体 ${t.id} 并自动布局`);
                    }}
                  >
                    一键适配推荐柜体：{layoutPlan.summary.recommendedTemplate.id}
                  </button>
                )}
            </div>
            <div className="opt-card">
              <b>散热与温升评估（环境 {thermalInfo.ambientC}℃）</b>
              <p>
                估算总发热量 {thermalInfo.totalWatts} W · 有效散热面积{" "}
                {thermalInfo.areaM2} m² · 预计自然温升 +{thermalInfo.deltaT} K
                （柜内约 {thermalInfo.internalC}℃）
              </p>
              <p className={thermalInfo.needFan ? "warning" : ""}>
                {thermalInfo.needFan
                  ? `建议风量 ≥ ${thermalInfo.requiredAirflow} m³/h：${thermalInfo.fanRecommendation}`
                  : thermalInfo.fanRecommendation}
              </p>
            </div>
            <div className="opt-card">
              <b>线槽规格推荐与槽满率</b>
              {ductStats.length ? (
                <>
                  {ductStats.map((d) => (
                    <p key={d.tag} className={d.overload ? "warning" : ""}>
                      {d.tag}（当前 {d.size}）：经过 {d.wireCount} 根导线 · 占用率{" "}
                      {d.fillPct}% → 推荐 {d.recommended}
                    </p>
                  ))}
                  {ductStats.some((d) => d.overload) && (
                    <button
                      className="opt-apply"
                      onClick={() => {
                        const upgraded = {
                          ...p,
                          items: p.items.map((o) =>
                            o.kind === "duct"
                              ? o.w >= o.h
                                ? { ...o, h: 40 }
                                : { ...o, w: 40 }
                              : o,
                          ),
                        };
                        commit(upgraded);
                        notice("已将线槽一键加宽至 40 mm");
                      }}
                    >
                      一键加宽全部线槽至 40 mm
                    </button>
                  )}
                </>
              ) : (
                <p>当前安装板暂无线槽，可点击上方「一键自动布局」生成。</p>
              )}
            </div>
            <div className="opt-card">
              <b>间隔与散热净距检查</b>
              {clearanceTips.length ? (
                clearanceTips.map((t, i) => (
                  <p key={i} className="warning">
                    {t}
                  </p>
                ))
              ) : (
                <p>安装板器件边距、横向及散热净距均满足基础要求。</p>
              )}
            </div>
          </div>
        )}
        {termOpen && (
          <div className="audit opt-panel">
            <h3>
              端子排批量自动生成
              <span />
              <button onClick={() => setTermOpen(false)}>关闭</button>
            </h3>
            <div className="opt-card">
              <b>选择端子系列、数量与附件（自动落位导轨）</b>
              <div className="fields">
                <label>
                  端子型号系列
                  <select
                    value={termCfg.seriesId}
                    onChange={(e) => setTermCfg({ ...termCfg, seriesId: e.target.value })}
                  >
                    {Object.values(TERMINAL_SERIES).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.brand} {s.model} ({s.pitch}mm/位)
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  端子排位号
                  <input
                    value={termCfg.tag}
                    onChange={(e) => setTermCfg({ ...termCfg, tag: e.target.value })}
                    placeholder="如 X1 / X2"
                  />
                </label>
                <label>
                  端子位数 (1~64)
                  <input
                    type="number"
                    min="1"
                    max="64"
                    value={termCfg.count}
                    onChange={(e) => setTermCfg({ ...termCfg, count: Math.max(1, Math.min(64, +e.target.value || 10)) })}
                  />
                </label>
                <label>
                  编号预设格式
                  <select
                    value={termCfg.presetType}
                    onChange={(e) => setTermCfg({ ...termCfg, presetType: e.target.value })}
                  >
                    <option value="io">IO端子 (24V, 0V, 1..N)</option>
                    <option value="power">动力端子 (L1, L2, L3, N, PE..)</option>
                    <option value="generic">纯数字 (1..N)</option>
                  </select>
                </label>
              </div>
              <div className="np-spec-pills" style={{ marginTop: 8 }}>
                {[10, 16, 20, 24, 32].map((cnt) => (
                  <button
                    key={cnt}
                    className={termCfg.count === cnt ? "active" : ""}
                    onClick={() => setTermCfg({ ...termCfg, count: cnt })}
                  >
                    {cnt} 位
                  </button>
                ))}
              </div>
              <div className="acc-list" style={{ marginTop: 8 }}>
                {[
                  ["endClamps", "左右配齐 EW35 金属固定端挡（含安装螺丝）"],
                  ["endCover", "右侧配齐 D-UK 绝缘端盖挡板"],
                  ["markerHolder", "左侧端挡上方配 KLM 分组标记座（显式位号）"],
                ].map(([ak, lbl]) => (
                  <label key={ak}>
                    <input
                      type="checkbox"
                      checked={!!termCfg[ak]}
                      onChange={(e) => setTermCfg({ ...termCfg, [ak]: e.target.checked })}
                    />
                    {lbl}
                  </label>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button
                  className="save"
                  onClick={() => {
                    const res = placeTerminalStrip(p, termCfg);
                    commit(res.project);
                    focus(res.item.key);
                    swap(0);
                    setTermOpen(false);
                    notice(`已生成 ${res.item.tag} (${termCfg.count}位端子排) 并安装到导轨`);
                  }}
                >
                  一键生成到安装板导轨
                </button>
                <button
                  className="opt-apply"
                  onClick={() => {
                    const res = placeTerminalStrip(p, termCfg);
                    const wired = autoWireByPotential(res.project);
                    commit(wired.project);
                    focus(res.item.key);
                    swap(0);
                    setTermOpen(false);
                    notice(`已生成 ${res.item.tag} 并自动接入 ${wired.addedCount} 条连线`);
                  }}
                >
                  生成并一键自动连线
                </button>
              </div>
            </div>
          </div>
        )}
        {circuitOpen && (
          <div className="audit opt-panel">
            <h3>
              标准控制回路与自动线号
              <span />
              <button
                className="save"
                onClick={() => {
                  commit(assignWireNumbers(p));
                  notice("已为全部连接自动生成规范线号");
                }}
              >
                一键生成线号
              </button>
              <button
                className="opt-apply"
                onClick={() => {
                  const title = prompt("保存当前安装板回路为标准模板", p.name + " 回路");
                  if (!title?.trim()) return;
                  const sel = p.items.filter((o) => !rails(o));
                  if (!sel.length) return notice("当前暂无元件可保存");
                  setCustomCircuits(saveCustomCircuit(title.trim(), sel, p.lines));
                  notice(`已保存标准回路模板「${title.trim()}」`);
                }}
              >
                新建/保存模板
              </button>
              <button onClick={() => setCircuitOpen(false)}>关闭</button>
            </h3>
            <label className="gridchoice" style={{ marginBottom: 8 }}>
              电机回路功率选型：
              <select value={motorKw} onChange={(e) => setMotorKw(+e.target.value)}>
                {[0.75, 1.5, 2.2, 4.0, 7.5, 11, 15].map((kw) => (
                  <option key={kw} value={kw}>
                    {kw} kW
                  </option>
                ))}
              </select>
            </label>
            <div className="action-grid">
              {CIRCUIT_PRESETS.map((c) => (
                <button
                  key={c.id}
                  className="opt-card"
                  onClick={() => {
                    const nextP = insertCircuit(p, parts, c.id, { kw: motorKw });
                    const warn = nextP._warning;
                    delete nextP._warning;
                    commit(nextP);
                    if (c.id === "door") swap(1);
                    else swap(0);
                    notice(warn || `已插入「${c.title}」（已自动避让不重叠）`);
                  }}
                >
                  <b>+ {c.title}{c.id === "motor" || c.id === "motor_rev" ? ` (${motorKw} kW)` : ""}</b>
                  <p>{c.desc}</p>
                </button>
              ))}
              {customCircuits.map((m) => (
                <div key={m.id} className="opt-card" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <button
                    style={{ flex: 1, textAlign: "left", padding: 0 }}
                    onClick={() => {
                      const nextP = insertCustomCircuit(p, m);
                      const warn = nextP._warning;
                      delete nextP._warning;
                      commit(nextP);
                      swap(0);
                      notice(warn || `已插入自定义回路「${m.title}」`);
                    }}
                  >
                    <b>★ {m.title}（自定义模板）</b>
                    <p>包含 {m.items.length} 件元件 · {m.lines.length} 条连线</p>
                  </button>
                  <button
                    title="删除该模板"
                    onClick={() => setCustomCircuits(deleteCustomCircuit(m.id))}
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {aiOpen && (
          <div className="audit opt-panel">
            <h3>
              AI / I/O 表一键自动成柜
              <span />
              <button onClick={() => setAiOpen(false)}>关闭</button>
            </h3>
            <div className="opt-card">
              <b>方式一：一句话描述需求（本地智能解析）</b>
              <textarea
                rows={2}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                style={{ width: "100%", marginTop: 6, fontSize: 12 }}
              />
              <button
                className="save"
                style={{ marginTop: 6 }}
                onClick={() => {
                  const spec = parsePromptToSpec(promptText);
                  const res = generateCabinetFromIO(spec, parts);
                  open(res.project);
                  setLayout("分屏");
                  setAiOpen(false);
                  notice(res.report.join(" ｜ "));
                }}
              >
                按自然语言一键生成整柜
              </button>
            </div>
            <div className="opt-card">
              <b>方式二：粘贴 / 导入 Excel I/O 与设备清单 CSV</b>
              <textarea
                rows={6}
                value={ioText}
                onChange={(e) => setIoText(e.target.value)}
                style={{ width: "100%", marginTop: 6, fontSize: 11, fontFamily: "Consolas, monospace" }}
              />
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <button
                  className="save"
                  onClick={() => {
                    const spec = parseIoCsv(ioText);
                    const res = generateCabinetFromIO(spec, parts);
                    open(res.project);
                    setLayout("分屏");
                    setAiOpen(false);
                    notice(res.report.join(" ｜ "));
                  }}
                >
                  按 I/O 表一键生成整柜
                </button>
                <button
                  className="opt-apply"
                  onClick={() => downloadText("PanelMind_IO表模板.csv", "\uFEFF" + SAMPLE_IO_CSV, "text/csv;charset=utf-8")}
                >
                  下载 CSV 模板
                </button>
              </div>
            </div>
          </div>
        )}
        {priceOpen && (
          <div className="audit opt-panel">
            <h3>
              整柜核价报价与版本变更对比
              <span />
              <button onClick={() => setPriceOpen(false)}>关闭</button>
            </h3>
            <div className="opt-card">
              <b>实时成本与报价汇总（参考人民币）</b>
              <p>
                元器件合计：¥{pricingInfo.itemsCost} ｜ 柜体空箱：¥{pricingInfo.cabinetCost} ｜ 导轨线槽线材：¥{pricingInfo.materialCost} ｜ 成套人工：¥{pricingInfo.laborCost}
              </p>
              <p style={{ fontWeight: 700, color: "var(--act)" }}>
                内部成本合计：¥{pricingInfo.totalCost} ｜ 建议对外含税报价（+18%）：¥{pricingInfo.quoteWithTax}
              </p>
              <button
                className="opt-apply"
                onClick={() => exportQuoteCsv(p, routes)}
              >
                导出核价与对外报价单 (.csv)
              </button>
            </div>
            <div className="opt-card">
              <b>工程版本快照与 Diff 变更对比</b>
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <input
                  placeholder="版本备注（如 V1.0 初稿）"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                />
                <button
                  className="save"
                  onClick={() => {
                    const nextP = createSnapshot(p, snapLabel.trim());
                    update(nextP);
                    setSnapLabel("");
                    notice("已保存工程版本快照");
                  }}
                >
                  保存快照
                </button>
              </div>
              {(p.snapshots || []).length > 0 && (
                <>
                  <label style={{ marginTop: 8 }}>
                    选择历史快照进行对比：
                    <select
                      value={compareSnapId}
                      onChange={(e) => setCompareSnapId(e.target.value)}
                    >
                      <option value="">-- 请选择版本 --</option>
                      {p.snapshots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label} ({s.time})
                        </option>
                      ))}
                    </select>
                  </label>
                  {(() => {
                    const snapObj = p.snapshots.find((s) => s.id === compareSnapId);
                    if (!snapObj) return null;
                    const diff = diffProjects(snapObj, p);
                    return (
                      <div style={{ marginTop: 6, fontSize: 12 }}>
                        {!diff.hasChanges ? (
                          <p>与「{snapObj.label}」相比无结构、坐标或接线变更。</p>
                        ) : (
                          <>
                            {diff.sizeChanged && <p className="warning">尺寸变更：{diff.sizeChanged}</p>}
                            {diff.addedItems.length > 0 && <p>新增器件：{diff.addedItems.join("、")}</p>}
                            {diff.removedItems.length > 0 && <p className="warning">删除器件：{diff.removedItems.join("、")}</p>}
                            {diff.changedItems.length > 0 && <p>替换型号：{diff.changedItems.join("、")}</p>}
                            {diff.movedItems?.length > 0 && <p>位置调整：{diff.movedItems.join("；")}</p>}
                            {diff.railDuctChanges?.length > 0 && <p>导轨/线槽变更：{diff.railDuctChanges.join("；")}</p>}
                            {diff.wireChanges?.length > 0 && (
                              <div className="warning">
                                接线变更 ({diff.wireChanges.length})：
                                {diff.wireChanges.map((wc, idx) => (
                                  <div key={idx}>• {wc}</div>
                                ))}
                              </div>
                            )}
                            {diff.lineDiff !== 0 && <p>连线数量变化：{diff.lineDiff > 0 ? `+${diff.lineDiff}` : diff.lineDiff} 条</p>}
                          </>
                        )}
                        <button
                          className="opt-apply"
                          style={{ marginTop: 8 }}
                          onClick={() => {
                            if (confirm(`确认将当前机柜恢复到快照「${snapObj.label}」？（恢复操作支持撤销）`)) {
                              commit(restoreSnapshot(p, snapObj.id));
                              notice(`已恢复至版本「${snapObj.label}」`);
                            }
                          }}
                        >
                          恢复此版本
                        </button>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        )}
        {npOpen && (
          <div className="audit opt-panel">
            <h3>
              工业铭牌设计与雕刻导出
              <span />
              <button onClick={() => setNpOpen(false)}>关闭</button>
            </h3>
            <div className="opt-card">
              <b>主铭牌参数设置（将放置于前柜门）</b>
              <div className="fields">
                <label>
                  底色工艺风格
                  <select
                    value={npCfg.style}
                    onChange={(e) => setNpCfg({ ...npCfg, style: e.target.value })}
                  >
                    {Object.entries(NAMEPLATE_STYLES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  排版对齐方式
                  <select
                    value={npCfg.align || "center"}
                    onChange={(e) => setNpCfg({ ...npCfg, align: e.target.value })}
                  >
                    <option value="center">经典居中排版</option>
                    <option value="left">工程左对齐列表</option>
                  </select>
                </label>
                <label>
                  设备主标题
                  <input
                    value={npCfg.title}
                    onChange={(e) => setNpCfg({ ...npCfg, title: e.target.value })}
                  />
                </label>
                <label>
                  额定电压/频率
                  <input
                    value={npCfg.voltage}
                    onChange={(e) => setNpCfg({ ...npCfg, voltage: e.target.value })}
                  />
                </label>
                <label>
                  电流/防护等级
                  <input
                    value={npCfg.power}
                    onChange={(e) => setNpCfg({ ...npCfg, power: e.target.value })}
                  />
                </label>
                <label>
                  出厂编号
                  <input
                    value={npCfg.serial}
                    onChange={(e) => setNpCfg({ ...npCfg, serial: e.target.value })}
                  />
                </label>
                <label>
                  制造厂商
                  <input
                    value={npCfg.maker}
                    onChange={(e) => setNpCfg({ ...npCfg, maker: e.target.value })}
                  />
                </label>
                <label>
                  铭牌宽 (mm)
                  <input
                    type="number"
                    value={npCfg.w}
                    onChange={(e) => setNpCfg({ ...npCfg, w: +e.target.value || 160 })}
                  />
                </label>
                <label>
                  铭牌高 (mm)
                  <input
                    type="number"
                    value={npCfg.h}
                    onChange={(e) => setNpCfg({ ...npCfg, h: +e.target.value || 70 })}
                  />
                </label>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <button
                  className="save"
                  onClick={() => {
                    commit(createMainNameplate(p, npCfg));
                    swap(1);
                    notice("已将主铭牌放置到前柜门顶部（2D/3D 已同步）");
                  }}
                >
                  放置主铭牌到前门
                </button>
                <button
                  className="opt-apply"
                  onClick={() => {
                    const res = autoGenerateButtonPlates(p, npCfg.style);
                    commit(res.project);
                    swap(1);
                    notice(`已为前门按钮自动生成 ${res.created} 个配套小铭牌`);
                  }}
                >
                  一键为前门按钮配小铭牌
                </button>
              </div>
            </div>
            <div className="opt-card">
              <b>铭牌雕刻排版与加工导出（当前共 {p.items.filter((o) => o.cat === "铭牌").length} 块）</b>
              <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                <button
                  className="opt-apply"
                  onClick={() => {
                    downloadText(`${p.name}_铭牌激光雕刻排版.dxf`, generateNameplateDxf(p), "application/dxf");
                    notice("已导出 1:1 铭牌激光雕刻排版 CAD (.dxf)");
                  }}
                >
                  导出铭牌雕刻 CAD (.dxf)
                </button>
                <button
                  className="opt-apply"
                  onClick={() => {
                    exportNameplateCsv(p);
                    notice("已导出铭牌加工清单 (.csv)");
                  }}
                >
                  导出铭牌清单 (.csv)
                </button>
              </div>
            </div>
          </div>
        )}
        {exportOpen && (
          <div className="audit opt-panel">
            <h3>
              一键工程交付中心
              <span />
              <button onClick={() => setExportOpen(false)}>关闭</button>
            </h3>
            <div className="action-grid">
              <button
                className="opt-card"
                onClick={() => {
                  downloadText(
                    `${p.name}_安装板与柜门开孔图.dxf`,
                    generateLayoutDxf(p, routes),
                    "application/dxf",
                  );
                  notice("已导出 CAD 安装板布置与柜门开孔图 (.dxf)");
                }}
              >
                <b>安装板与柜门开孔图 (CAD .dxf)</b>
                <p>含柜体轮廓、安装板安装孔、导轨、线槽、器件及门开孔尺寸</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  const numbered = assignWireNumbers(p);
                  downloadText(
                    `${p.name}_电气原理图.dxf`,
                    generateSchematicDxf(numbered, inspect(numbered).routes),
                    "application/dxf",
                  );
                  notice("已导出 CAD 电气原理图 (.dxf)");
                }}
              >
                <b>电气原理图 (CAD .dxf)</b>
                <p>含电源母线、IEC 器件符号框、端子编号与自动线号标注</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  const numbered = assignWireNumbers(p);
                  const html = generatePdfReportHtml(
                    numbered,
                    inspect(numbered).routes,
                  );
                  const win = window.open("", "_blank");
                  if (!win) return notice("请允许浏览器弹出打印窗口");
                  win.document.write(html);
                  win.document.close();
                  setTimeout(() => win.print(), 300);
                }}
              >
                <b>全套工程图纸与原理图 (PDF 打印)</b>
                <p>包含 BOM 汇总、矢量安装板/门开孔图、原理图与接线表</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  exportBomCsv(p);
                  notice("已导出按型号汇总的元器件采购清单");
                }}
              >
                <b>本柜元器件采购清单 (BOM .csv)</b>
                <p>按品牌与型号合并统计当前机柜数量、导轨线槽总长及位号</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
                  exportMultiCabinetBomCsv(projectName, allCabs);
                  notice(`已导出整项目 ${allCabs.length} 台柜体合并采购清单`);
                }}
              >
                <b>整项目多柜合并 BOM (.csv)</b>
                <p>合并当前项目全部 {cabinets.length} 台控制柜物料采购总数与 2m 辅材根数</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  const numbered = assignWireNumbers(p);
                  exportCutListCsv(numbered, inspect(numbered).routes);
                  notice("已导出加工下料与号码管接线表");
                }}
              >
                <b>加工下料与号码管表 (.csv)</b>
                <p>含自动线号、建议线径、三维净长及参考下料总长</p>
              </button>
              <button
                className="opt-card"
                onClick={() => {
                  exportQuoteCsv(p, routes);
                  notice("已导出核价与对外正式报价单");
                }}
              >
                <b>核价与对外正式报价单 (.csv)</b>
                <p>含器件成本、柜体辅材、成套人工与含税对外报价</p>
              </button>
            </div>
            {stockPlan.length > 0 && (
              <div className="opt-card" style={{ marginTop: 10 }}>
                <b>导轨与线槽 2000mm 标准定长套裁优化（锯缝 5mm）</b>
                {stockPlan.map((s) => (
                  <p key={s.keyLabel} style={{ fontSize: 12, marginTop: 4 }}>
                    <b>{s.keyLabel}</b>：需 <b>{s.barsNeeded}</b> 根（利用率 {s.utilizationPct}%）—{" "}
                    {s.schedule.map((b) => `#${b.barNo}[${b.cuts.join("+")}]余${b.scrap}`).join("，")}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
        <i />
        器件库 {parts.length}
        <i />
        {faces[face]}　{W} × {H} mm
        <i />
        器件 {elements.filter((o) => !rails(o)).length}　连线{" "}
        {p.lines.filter((l) => get(l.a.key).face === face).length}
        <span />
        {cursor && cursor + " mm"}
        <i />
        <label className="gridchoice">
          网格
          <select
            aria-label="吸附网格"
            value={grid}
            onChange={(e) => commit({ ...p, grid: +e.target.value })}
          >
            {gridSteps.map((n) => (
              <option key={n} value={n}>
                {n} mm
              </option>
            ))}
          </select>
        </label>
        <Btn
          icon={Magnet}
          label={"吸附 " + (snap ? "开" : "关")}
          onClick={() => mag(!snap)}
        />
      </footer>
      <OnboardingWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        parts={parts}
        onCreate={(proj) => {
          open(proj);
          fit();
          notice(`已新建工程「${proj.name}」`);
        }}
      />
      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onRestartWizard={() => setWizardOpen(true)}
      />
      {dimEdit && (
        <div className="guide-backdrop" onClick={() => setDimEdit(null)}>
          <div className="dim-edit-popover" onClick={(e) => e.stopPropagation()}>
            <h4>修改尺寸间距 ({dimEdit.label})</h4>
            <p className="muted" style={{ margin: "0 0 10px", fontSize: 12 }}>
              {dimEdit.type === "ra"
                ? "调整线槽与下方导轨之间的净距离（导轨及其上的元件将同步移动）"
                : dimEdit.type === "rb"
                  ? "调整导轨与下方线槽之间的净距离（线槽将同步移动）"
                  : dimEdit.type === "rr"
                    ? "调整上下两条导轨的中心轨距（下方导轨及元件同步移动）"
                    : "调整线槽到安装板边缘的距离 (mm)"}
            </p>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="number"
                autoFocus
                min="0"
                max="1000"
                step="1"
                value={dimEdit.inputVal}
                onChange={(e) => setDimEdit({ ...dimEdit, inputVal: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyDimEdit(dimEdit, dimEdit.inputVal);
                  if (e.key === "Escape") setDimEdit(null);
                }}
              />
              <span>mm</span>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {[25, 30, 35, 40, 50].map((v) => (
                <button key={v} onClick={() => applyDimEdit(dimEdit, v)}>
                  {v} mm
                </button>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button onClick={() => setDimEdit(null)}>取消</button>
              <button className="save" onClick={() => applyDimEdit(dimEdit, dimEdit.inputVal)}>
                确定应用 (Enter)
              </button>
            </div>
          </div>
        </div>
      )}
      {propModalKey && (() => {
        const mo = p.items.find((o) => o.key === propModalKey);
        if (!mo) return null;
        const mRails = rails(mo);
        const patchMo = (changes) => {
          const next = changes.key ? changes : { ...mo, ...changes };
          commit({
            ...p,
            items: syncLinkedPlates(
              p.items.map((o) => (o.key === mo.key ? next : o)),
              p.width,
            ),
          });
        };
        return (
          <div className="guide-backdrop" onClick={() => setPropModalKey(null)}>
            <div className="prop-modal" onClick={(e) => e.stopPropagation()}>
              <div className="guide-hdr">
                <div>
                  <h3>元件属性设置 · {mo.tag}</h3>
                  <p className="muted">
                    {mo.cat || mo.kind} {mo.model ? `· ${mo.model}` : ""} {mo.brand ? `· ${mo.brand}` : ""}
                  </p>
                </div>
                <button onClick={() => setPropModalKey(null)}>关闭 (Esc)</button>
              </div>
              <div className="guide-body">
                <div className="fields">
                  <label>
                    位号 (Tag)
                    <input
                      value={mo.tag || ""}
                      onChange={(e) => patchMo({ tag: e.target.value })}
                    />
                  </label>
                  <label>
                    安装面
                    <select
                      value={mo.face}
                      onChange={(e) => {
                        const nf = +e.target.value;
                        patchMo({ face: nf });
                        swap(nf);
                      }}
                    >
                      {faces.map((fn, fi) => (
                        <option key={fi} value={fi}>
                          {fn}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    名称
                    <input
                      value={mo.name || ""}
                      onChange={(e) => patchMo({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    型号
                    <input
                      value={mo.model || ""}
                      onChange={(e) => patchMo({ model: e.target.value })}
                    />
                  </label>
                </div>
                <div className="fields" style={{ marginTop: 8 }}>
                  {["x", "y", "w", "h"].map((k, idx) => (
                    <label key={k}>
                      {["X 坐标", "Y 坐标", "宽度 W", "高度 H"][idx]} (mm)
                      <input
                        type="number"
                        step="0.5"
                        value={mo[k]}
                        readOnly={idx >= 2 && !mRails}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v)) patchMo({ [k]: round(v) });
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 8 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      style={{ width: "auto" }}
                      checked={!!mo.locked}
                      onChange={(e) => patchMo({ locked: e.target.checked })}
                    />
                    锁定位置防止误拖
                  </label>
                  <label style={{ flex: 1, display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
                    备注
                    <input
                      value={mo.note || ""}
                      onChange={(e) => patchMo({ note: e.target.value })}
                      placeholder="选填施工/接线说明"
                    />
                  </label>
                </div>

                {mo.kind === "duct" && (
                  <div className="term-inline-box" style={{ marginTop: 10 }}>
                    <b>线槽参数快捷配置</b>
                    <div className="fields">
                      <label>
                        线槽用途（强弱电隔离）
                        <select
                          value={mo.ductType || "mixed"}
                          onChange={(e) => patchMo({ ductType: e.target.value })}
                        >
                          <option value="mixed">混合通用槽</option>
                          <option value="power">强电动力专用槽</option>
                          <option value="signal">弱电信号/控制专用槽</option>
                        </select>
                      </label>
                      <label>
                        线槽深度 (mm)
                        <input
                          type="number"
                          value={mo.d || 50}
                          onChange={(e) => patchMo({ d: Math.max(15, +e.target.value || 50) })}
                        />
                      </label>
                    </div>
                    <div className="np-spec-pills" style={{ marginTop: 6 }}>
                      {[25, 35, 40, 50, 60].map((sw) => (
                        <button
                          key={sw}
                          onClick={() =>
                            patchMo(
                              mo.w >= mo.h
                                ? { h: sw, name: `线槽 ${sw}×${mo.d || 50}` }
                                : { w: sw, name: `线槽 ${sw}×${mo.d || 50}` },
                            )
                          }
                        >
                          槽宽 {sw}mm
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {mo.kind === "rail" && (
                  <div className="term-inline-box" style={{ marginTop: 10 }}>
                    <b>DIN 导轨定位</b>
                    <button
                      onClick={() => patchMo({ x: round((W - mo.w) / 2) })}
                    >
                      在安装板上水平居中
                    </button>
                  </div>
                )}

                {(mo.kind === "terminal" || mo.cat === "端子") && (
                  <div className="term-inline-box" style={{ marginTop: 10 }}>
                    <b>端子排位数与附件配置</b>
                    <div className="fields">
                      <label>
                        位数 (1~64)
                        <input
                          type="number"
                          min="1"
                          max="64"
                          value={mo.terminalMeta?.count ?? Math.max(1, Math.round((mo.pins?.length || 20) / 2))}
                          onChange={(e) => {
                            const c = Math.max(1, Math.min(64, Math.round(+e.target.value || 10)));
                            patchMo(resizeTerminalStrip(mo, { count: c }));
                          }}
                        />
                      </label>
                      <label>
                        排位号
                        <input
                          value={mo.terminalMeta?.stripTag ?? mo.tag}
                          onChange={(e) => patchMo(resizeTerminalStrip(mo, { tag: e.target.value }))}
                        />
                      </label>
                    </div>
                    <div className="acc-list">
                      {[
                        ["endClamps", "左右固定端挡 (EW35)"],
                        ["endCover", "右侧绝缘端板 (D-UK)"],
                        ["markerHolder", "分组标记座 (KLM 牌)"],
                      ].map(([ak, lbl]) => (
                        <label key={ak}>
                          <input
                            type="checkbox"
                            checked={mo.terminalMeta?.[ak] ?? true}
                            onChange={(e) => patchMo(resizeTerminalStrip(mo, { [ak]: e.target.checked }))}
                          />
                          {lbl}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {mo.cat === "铭牌" && (
                  <div className="term-inline-box" style={{ marginTop: 10 }}>
                    <b>铭牌排版</b>
                    <button
                      className="opt-apply"
                      onClick={() => {
                        setPropModalKey(null);
                        setLayout("铭牌设计");
                      }}
                    >
                      打开铭牌排版工作台修改内容与样式
                    </button>
                  </div>
                )}

                {!mRails && (mo.pins?.length > 0) && (
                  <div style={{ marginTop: 10 }}>
                    <b className="guide-sec-lbl">接线端子出线方向 ({mo.pins.length} 个接线点)</b>
                    <div className="prop-pins-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>端子号</th>
                            <th>X</th>
                            <th>Y</th>
                            <th>出线方向</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mo.pins.map(([pn, px, py], idx) => (
                            <tr key={idx}>
                              <td>{pn}</td>
                              <td>{round(mo.x + px)}</td>
                              <td>{round(mo.y + mo.h - py)}</td>
                              <td>
                                <select
                                  value={mo.pins[idx][3] || (py >= mo.h / 2 ? "上" : "下")}
                                  onChange={(e) =>
                                    patchMo({
                                      pins: mo.pins.map((v, j) =>
                                        j === idx ? [pn, px, py, e.target.value, v[4]] : v,
                                      ),
                                    })
                                  }
                                >
                                  {["上", "下", "左", "右"].map((t) => (
                                    <option key={t}>{t}</option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
              <div className="guide-ftr">
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => {
                      add(mo, mo.x + 15, mo.y + 15);
                      setPropModalKey(null);
                    }}
                  >
                    复制一份
                  </button>
                  <button
                    className="cab-del"
                    onClick={() => {
                      commit({
                        ...p,
                        items: p.items.filter(
                          (i) => i.key !== mo.key && (i.ownerKey || i.plateMeta?.ownerKey) !== mo.key,
                        ),
                        lines: p.lines.filter((l) => l.a.key !== mo.key && l.b.key !== mo.key),
                      });
                      setPropModalKey(null);
                      focus(null);
                    }}
                  >
                    删除元件
                  </button>
                </div>
                <button className="save" onClick={() => setPropModalKey(null)}>
                  完成
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
fetch("/parts")
  .then((r) => r.json())
  .then((rows) =>
    createRoot(document.querySelector("#root")).render(
      <App initial={prep(rows)} />,
    ),
  )
  .catch(
    () =>
      (document.querySelector("#root").textContent =
        "器件库加载失败，请通过 PanelMind.cmd 启动。"),
  );

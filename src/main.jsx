import { Filters, match, WireChoice } from "./ui/options";
import {
  reviewProject,
  trustBadge,
  inferWireRole,
  gridSteps,
  step,
  wireInfo,
  wiring,
  suggestWireGauge,
} from "./core/engineering";
import { wiredDemo } from "./core/model";
import { OnboardingWizard, HelpModal } from "./ui/GuideModals";
import { Thumb } from "./ui/face";
import {
  StageItemsLayer,
  StageWiresLayer,
  StageDimsLayer,
  StagePinsLayer,
} from "./ui/Stage2D";
import { inspect, auditElectrical } from "./engine/route";
import {
  autoLayout,
  analyzeDucts,
  analyzeClearance,
  analyzeLayoutWarnings,
  analyzeThermal,
  analyzePowerBudget,
  analyzeDoorSwingCollision,
  autoWireByPotential,
} from "./engine/auto";
import { placeTerminalStrip } from "./core/terminals";
import { syncEquipotentialWireNo } from "./core/schematic_model";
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
  buildStockCutPlan,
} from "./outputs/export";
import ExportCenterModal from "./ui/ExportCenterModal";
import OptimizeModal from "./ui/OptimizeModal";
import TerminalModal from "./ui/TerminalModal";
import ProjectManagerModal from "./ui/ProjectManagerModal";
import PropertyPanel from "./ui/PropertyPanel";
import React, { useState as state, useRef, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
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
  Ruler,
  Dot,
  Search,
  Upload,
  RefreshCw,
  Sparkles,
  Layers,
  FileDown,
  Wand2,
  Tag,
  Minus,
  Plus,
  Maximize,
  Settings2,
  ChevronRight,
  ChevronLeft,
  CircleDot,
  PanelTop,
  Sun,
  Moon,
  Magnet,
  SquareDashed,
  Hexagon,
  HelpCircle,
  ListOrdered,
  Database,
} from "lucide-react";
import { uid, faces, sizes, blank, prep, demo, valid } from "./core/model";
import "./ui/style.css";

const Cabinet = lazy(() => import("./ui/Cabinet"));
const Schematic = lazy(() => import("./ui/Schematic"));
const NameplateStudio = lazy(() => import("./ui/NameplateStudio"));
const rails = (o) => ["rail", "duct"].includes(o?.kind);
const round = (n) => Math.round(n * 10) / 10;
function usePausableMemo(fn, deps, paused) {
  const cache = useRef({ init: false, val: undefined });
  return useMemo(() => {
    if (paused && cache.current.init) return cache.current.val;
    const next = fn();
    cache.current = { init: true, val: next };
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, paused]);
}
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
  const wiredKeys = new Set((v.lines || []).flatMap((l) => [l.a?.key, l.b?.key]));
  return {
    ...v,
    items: v.items.map((o) => {
      const n = byId.get(o.id);
      if (!n) return o;
      const shouldUpgradeBtnPins =
        n.cat === "按钮指示" &&
        (o.pins?.length || 0) < 4 &&
        (n.pins?.length || 0) === 4 &&
        !wiredKeys.has(o.key);
      return {
        ...o,
        brand: n.brand,
        series: n.series,
        cat: n.cat,
        mesh: n.mesh,
        axes: n.axes,
        projection: n.projection,
        pinSource: o.pinSource || n.pinSource,
        libPath: n.libPath,
        ...(shouldUpgradeBtnPins ? { pins: structuredClone(n.pins) } : {}),
      };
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
    [line, wire] = state(null),
    [wireModal, setWireModal] = state(null);
  const [panel, panelSet] = state(false);
  const [layout, setLayout] = state("2D"),
    [audit, check] = state(false),
    [optOpen, setOptOpen] = state(false),
    [circuitOpen, setCircuitOpen] = state(false),
    [exportOpen, setExportOpen] = state(false),
    [aiOpen, setAiOpen] = state(false),
    [termOpen, setTermOpen] = state(false),
    [projOpen, setProjOpen] = state(false),
    [projectId, setProjectId] = state(() => initialWs.projectName || "default_project"),
    [diskStatus, setDiskStatus] = state(""),
    [libOpen, setLibOpen] = state(true),
    [rapidWire, setRapidWire] = state(true),
    [chainWire, setChainWire] = state(false),
    [threePhaseWire, setThreePhaseWire] = state(false),
    [hoverDevKey, setHoverDevKey] = state(null),
    [hoverPinKey, setHoverPinKey] = state(null),
    [draftRuler, setDraftRuler] = state(null),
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
    [dragging, setDragging] = state(false),
    [dimEdit, setDimEdit] = state(null),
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
    [circuitGroup, setCircuitGroup] = state("全部"),
    [customCircuits, setCustomCircuits] = state(loadCustomCircuits),
    [promptText, setPromptText] = state("3台 2.2kW 水泵电机，16路DI，12路DO，4路AI，带7寸触摸屏和工业交换机"),
    [ioText, setIoText] = state(SAMPLE_IO_CSV),
    [wide, expand] = state(false);
  const { issues: geometric, routes } = useMemo(() => inspect(p), [p]);
  const electrical = usePausableMemo(() => auditElectrical(p, routes), [p, routes], dragging);
  const powerBudget = usePausableMemo(() => analyzePowerBudget(p), [p], dragging);
  const swingReport = usePausableMemo(() => analyzeDoorSwingCollision(p), [p], dragging);
  const gaugeWarnings = usePausableMemo(() => {
    const out = [];
    const byKey = new Map(p.items.map((i) => [i.key, i]));
    for (const l of p.lines || []) {
      const chk = suggestWireGauge(l, byKey.get(l.a?.key), byKey.get(l.b?.key));
      if (chk.mismatch) out.push(`线号 ${l.wireNo || "未编号"} 线径偏小：${chk.reason}`);
    }
    return out;
  }, [p.items, p.lines], dragging);
  const reviewIssues = usePausableMemo(() => reviewProject(p, parts), [p, parts], dragging);
  const issues = useMemo(
    () => [
      ...geometric,
      ...electrical,
      ...(powerBudget.overload ? [powerBudget.recommendation] : []),
      ...swingReport.collisions.map((c) => c.message),
      ...gaugeWarnings,
      ...reviewIssues,
    ],
    [geometric, electrical, powerBudget, swingReport, gaugeWarnings, reviewIssues],
  );
  const ductStats = usePausableMemo(() => analyzeDucts(p, routes), [p, routes], dragging);
  const clearanceTips = usePausableMemo(() => analyzeClearance(p), [p], dragging);
  const layoutWarn = useMemo(() => analyzeLayoutWarnings(p, face), [p, face]);
  const thermalInfo = usePausableMemo(() => analyzeThermal(p), [p], dragging);
  const layoutPlan = useMemo(() => (optOpen ? autoLayout(p) : null), [p, optOpen]);
  const stockPlan = useMemo(() => (exportOpen ? buildStockCutPlan(p, 2000) : []), [p, exportOpen]);
  const { wiredPinSet, pinWireMap } = useMemo(() => {
    const wired = new Set();
    const byPin = new Map();
    for (const l of p.lines || []) {
      const ka = `${l.a?.key}:${l.a?.i}`;
      const kb = `${l.b?.key}:${l.b?.i}`;
      wired.add(ka);
      wired.add(kb);
      if (!byPin.has(ka)) byPin.set(ka, l);
      if (!byPin.has(kb)) byPin.set(kb, l);
    }
    return { wiredPinSet: wired, pinWireMap: byPin };
  }, [p.lines]);
  const activeNetWireNo = line?.wireNo || null;
  const stack = useRef([]),
    next = useRef([]),
    drag = useRef(),
    stage = useRef(),
    file = useRef(),
    edz = useRef(),
    cad3d = useRef(),
    addRef = useRef(),
    timer = useRef(),
    clip = useRef(),
    cursorRef = useRef(null),
    rubberLineRef = useRef(null),
    moveRafRef = useRef(0),
    pendingMoveRef = useRef(null),
    latestWsRef = useRef(null),
    downRef = useRef(null),
    focusRef = useRef(null),
    connectRef = useRef(null),
    modeRef = useRef(mode),
    startRef = useRef(start);
  modeRef.current = mode;
  startRef.current = start;
  const clearRubberLine = () => {
    if (rubberLineRef.current) rubberLineRef.current.style.display = "none";
  };
  useEffect(() => {
    if (!start || mode !== "接线") clearRubberLine();
  }, [start, mode]);
  const [W, H] = sizes(p, face),
    baseScale = Math.max(0.08, Math.min((wh[0] - 95) / W, (wh[1] - 110) / H)),
    s = Math.max(0.04, baseScale * view.z),
    ox = (wh[0] - W * s) / 2 + view.x + 8,
    oy = (wh[1] - H * s) / 2 + view.y - 2;
  const byKeyMap = useMemo(() => new Map(p.items.map((o) => [o.key, o])), [p.items]);
  const elements = useMemo(() => p.items.filter((o) => o.face === face), [p.items, face]);
  const multiSet = useMemo(() => new Set(multiKeys), [multiKeys]);
  const obj = byKeyMap.get(key),
    get = useCallback((k) => byKeyMap.get(k), [byKeyMap]);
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
  async function saveProjectToDisk(auto = true) {
    try {
      const allCabs = cabinets.map((c, idx) => (idx === activeCabIdx ? p : c));
      if (!auto) setDiskStatus("落盘中...");
      const r = await fetch("/projects/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: projectId || projectName || "default_project",
          projectName,
          activeIdx: activeCabIdx,
          cabinets: allCabs,
          auto,
        }),
      });
      if (r.ok) {
        const res = await r.json();
        setDiskStatus(res.backupCreated ? "已落盘+备份" : "已落盘");
        if (!auto) notice(`已保存至本机工程库 projects/${res.id}.panelmind.json`);
      }
    } catch {}
  }
  useEffect(() => {
    if (drag.current) return;
    latestWsRef.current = { projectName, cabinets, activeCabIdx, p };
    const lsTimer = setTimeout(() => {
      try {
        const ws = latestWsRef.current;
        const allCabs = ws.cabinets.map((c, idx) => (idx === ws.activeCabIdx ? ws.p : c));
        localStorage.panelmind = JSON.stringify({
          version: 2,
          projectName: ws.projectName,
          activeIdx: ws.activeCabIdx,
          cabinets: allCabs,
        });
      } catch {
        notice("本地草稿写入失败，请保存文件");
      }
    }, 450);
    const diskTimer = setTimeout(() => {
      saveProjectToDisk(true);
    }, 1500);
    return () => {
      clearTimeout(lsTimer);
      clearTimeout(diskTimer);
    };
  }, [p, cabinets, activeCabIdx, projectName]);
  useEffect(() => {
    const flushLocal = () => {
      const ws = latestWsRef.current;
      if (!ws) return;
      try {
        const allCabs = ws.cabinets.map((c, idx) => (idx === ws.activeCabIdx ? ws.p : c));
        localStorage.panelmind = JSON.stringify({
          version: 2,
          projectName: ws.projectName,
          activeIdx: ws.activeCabIdx,
          cabinets: allCabs,
        });
      } catch {}
    };
    window.addEventListener("beforeunload", flushLocal);
    return () => window.removeEventListener("beforeunload", flushLocal);
  }, []);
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
    clearRubberLine();
    wire(null);
  }
  function focus(k, multi = false) {
    select(k);
    if (!multi) setMultiKeys(k ? [k] : []);
    wire(null);
  }
  focusRef.current = focus;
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
      clearRubberLine();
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
    setProjectId(v?.id || ws.projectName || "default_project");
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
    saveProjectToDisk(false);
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
    else if (mode === "标尺") {
      const sx = snap ? step(x, grid) : round(x);
      const sy = snap ? step(y, grid) : round(y);
      drag.current = { type: "ruler", x1: sx, y1: sy };
      setDraftRuler({ face, x1: sx, y1: sy, x2: sx, y2: sy });
      try { stage.current.setPointerCapture(e.pointerId); } catch {}
      return;
    } else if (["导轨", "线槽"].includes(mode))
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
        clearRubberLine();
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
      drag.current = { type: "move", x, y, p, o, keys: activeGroup.length ? activeGroup : [o.key], captured: false };
      return;
    }
    stage.current.setPointerCapture(e.pointerId);
  }
  downRef.current = down;
  function move(e) {
    const [x, y] = point(e);
    if (cursorRef.current) {
      cursorRef.current.textContent = round(x) + ", " + round(y) + " mm";
    }
    if (mode === "接线" && start && rubberLineRef.current) {
      const sObj = get(start.key);
      const x1 = sObj?.face === face ? xy(start)[0] : face === 1 ? 26 : 18;
      const y1 = sObj?.face === face ? xy(start)[1] : round(y);
      const rl = rubberLineRef.current;
      rl.setAttribute("x1", x1);
      rl.setAttribute("y1", y1);
      rl.setAttribute("x2", round(x));
      rl.setAttribute("y2", round(y));
      rl.setAttribute("stroke", sObj?.face === face ? "#f97316" : "#0d9488");
      rl.style.display = "";
    }
    const d = drag.current;
    if (!d) return;
    if (d.type === "move" && !d.captured) {
      if (Math.hypot(x - d.x, y - d.y) < 3) return;
      d.captured = true;
      setDragging(true);
      try { stage.current.setPointerCapture(e.pointerId); } catch {}
    }
    if (d.type === "pan")
      pan({
        ...d.view,
        x: d.view.x + e.clientX - d.x,
        y: d.view.y + e.clientY - d.y,
      });
    else if (d.type === "marquee") {
      setMarquee({ x1: d.x, y1: d.y, x2: x, y2: y });
    } else if (d.type === "ruler") {
      const ex = snap ? step(x, grid) : round(x);
      const ey = snap ? step(y, grid) : round(y);
      setDraftRuler({ face, x1: d.x1, y1: d.y1, x2: ex, y2: ey });
      return;
    } else if (d.type === "move") {
      pendingMoveRef.current = { x, y, d };
      if (!moveRafRef.current) {
        moveRafRef.current = requestAnimationFrame(() => {
          moveRafRef.current = 0;
          const pm = pendingMoveRef.current;
          if (!pm || !drag.current) return;
          pendingMoveRef.current = null;
          const { x: mx, y: my, d: md } = pm;
          const moveSet = new Set(md.keys || [md.o.key]);
          update({
            ...md.p,
            items: syncLinkedPlates(
              md.p.items.map((i) =>
                moveSet.has(i.key)
                  ? { ...i, ...position(i, i.x + mx - md.x, i.y + my - md.y) }
                  : i,
              ),
              md.p.width,
            ),
          });
        });
      }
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
    if (moveRafRef.current) {
      cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = 0;
    }
    let latestP = p;
    const pm = pendingMoveRef.current;
    pendingMoveRef.current = null;
    if (pm && drag.current?.type === "move" && drag.current.captured) {
      const { x: mx, y: my, d: md } = pm;
      const moveSet = new Set(md.keys || [md.o.key]);
      latestP = {
        ...md.p,
        items: syncLinkedPlates(
          md.p.items.map((i) =>
            moveSet.has(i.key)
              ? { ...i, ...position(i, i.x + mx - md.x, i.y + my - md.y) }
              : i,
          ),
          md.p.width,
        ),
      };
    }
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (d?.type === "ruler") {
      if (draftRuler && Math.hypot(draftRuler.x2 - draftRuler.x1, draftRuler.y2 - draftRuler.y1) >= 5) {
        const nextRuler = { ...draftRuler, id: uid() };
        commit({ ...p, rulers: [...(p.rulers || []), nextRuler] });
        notice(`已添加自定义标尺：${round(Math.hypot(nextRuler.x2 - nextRuler.x1, nextRuler.y2 - nextRuler.y1))} mm`);
      }
      setDraftRuler(null);
      return;
    }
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
    if (d?.p && (d.p !== latestP || d.captured)) {
      remember(d.p);
      update({ ...latestP });
      if (d.type === "draw") change("选择");
      if (d.type === "move") {
        const wNow = analyzeLayoutWarnings(latestP, face);
        const movedKeys = new Set(d.keys || [d.o.key]);
        const ov = wNow.overlapList.find((x) => movedKeys.has(x.aKey) || movedKeys.has(x.bKey));
        const td = wNow.tightDucts.find((x) => movedKeys.has(x.key));
        if (ov) notice(`⚠ 位置重叠：${ov.message}`);
        else if (td) notice(`⚠ ${td.message}`);
      }
    }
  }
  function connect(o, i, ev) {
    focus(o.key);
    const b = { key: o.key, i };
    if (!start) {
      pin(b);
      tool("接线");
      return;
    }
    const eq = (a, c) => a.key === c.key && a.i === c.i;
    const existsBetween = (a, c) =>
      p.lines.some(
        (l) => (eq(l.a, a) && eq(l.b, c)) || (eq(l.b, a) && eq(l.a, c)),
      );

    if (!eq(start, b) && !existsBetween(start, b)) {
      const srcObj = get(start.key);

      // Try 3-phase L1/L2/L3 batch wiring if threePhaseWire toggle is enabled
      const findTriple = (dev, pinIdx) => {
        if (!dev?.pins?.length) return null;
        const pName = String(dev.pins[pinIdx]?.[0] || "").trim();
        const gIn = [
          ["1/L1", "3/L2", "5/L3"],
          ["L1/R", "L2/S", "L3/T"],
          ["L1", "L2", "L3"],
          ["1", "3", "5"],
        ];
        const gOut = [
          ["2/T1", "4/T2", "6/T3"],
          ["U/T1", "V/T2", "W/T3"],
          ["U", "V", "W"],
          ["2", "4", "6"],
        ];
        for (const group of [...gIn, ...gOut]) {
          if (group.some((t) => t.toUpperCase() === pName.toUpperCase())) {
            const idxs = group.map((t) =>
              dev.pins.findIndex(([nm]) => String(nm).trim().toUpperCase() === t.toUpperCase()),
            );
            if (idxs.every((k) => k >= 0)) return idxs;
          }
        }
        return null;
      };

      const srcTriple = threePhaseWire ? findTriple(srcObj, start.i) : null;
      const dstTriple = threePhaseWire ? findTriple(o, i) : null;

      if (srcTriple && dstTriple) {
        const phaseRoles = ["l1", "l2", "l3"];
        const added = [];
        let batchIdx = Math.floor(p.lines.length / 3) + 1;
        for (let k = 0; k < 3; k++) {
          const sa = { key: srcObj.key, i: srcTriple[k] };
          const sb = { key: o.key, i: dstTriple[k] };
          if (!eq(sa, sb) && !existsBetween(sa, sb)) {
            const rKey = phaseRoles[k];
            added.push({
              a: sa,
              b: sb,
              id: uid(),
              role: rKey,
              color: wiring[rKey]?.[2] || "#171c21",
              gauge: "2.5 mm²",
              wireNo: `L${k + 1}-${batchIdx}`,
            });
          }
        }
        if (added.length) {
          const v = { ...p, lines: [...p.lines, ...added] };
          commit(v);
          select(null);
          wire(added[0]);
          notice(`已完成三相批量接线（黄L1 / 绿L2 / 红L3 共 ${added.length} 根）`);
          pin(null);
          clearRubberLine();
          return;
        }
      }

      // Inherit equipotential wireNo/role/gauge if either endpoint already belongs to an existing net
      const existingNet =
        pinWireMap.get(`${start.key}:${start.i}`) ||
        pinWireMap.get(`${b.key}:${b.i}`);
      const inferred = inferWireRole(
        srcObj,
        srcObj?.pins?.[start.i],
        o,
        o?.pins?.[i],
      );
      const chosenRole =
        existingNet?.role && existingNet.role !== "none"
          ? existingNet.role
          : inferred.role !== "none"
            ? inferred.role
            : role;
      let wNum = 101 + p.lines.length;
      while (p.lines.some((l) => l.wireNo === "W" + wNum)) wNum++;
      const newLine = {
        a: start,
        b,
        id: uid(),
        role: chosenRole,
        color:
          existingNet?.color ||
          wiring[chosenRole]?.[2] ||
          inferred.color,
        gauge: existingNet?.gauge || inferred.gauge,
        wireNo: existingNet?.wireNo || "W" + wNum,
      };
      const v = {
        ...p,
        lines: [...p.lines, newLine],
      };
      commit(v);
      select(null);
      wire(newLine);
      if (!rapidWire) {
        setWireModal({ id: newLine.id, detectedLabel: inferred.label });
      }
      if (!inspect(v).routes.at(-1).path) {
        notice(
          existingNet?.wireNo
            ? `已继承等电位线号 ${newLine.wireNo}（直连虚线，靠近线槽自动入槽）`
            : "已生成直连虚线（未入槽，布置或靠近线槽后自动入槽）",
        );
      } else if (existingNet?.wireNo) {
        notice(`已按等电位线号 ${newLine.wireNo} 接入线槽`);
      }
    }
    if (chainWire || ev?.shiftKey) {
      pin(b);
    } else {
      pin(null);
      clearRubberLine();
    }
  }
  connectRef.current = connect;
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
        else if (helpOpen) setHelpOpen(false);
        else if (wizardOpen) setWizardOpen(false);
        else if (termOpen) setTermOpen(false);
        else if (wireModal) setWireModal(null);
        else {
          pin(null);
          clearRubberLine();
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
        const toolKeys = { v: "选择", h: "平移", r: "导轨", d: "线槽", w: "接线", m: "标尺" };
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
        if (k === "b") {
          e.preventDefault();
          if (e.target?.tagName === "SELECT") e.target.blur();
          setLibOpen((v) => !v);
          return;
        }
        if (["1", "2", "3", "4"].includes(k)) {
          e.preventDefault();
          if (e.target?.tagName === "SELECT") e.target.blur();
          const nextView = ["2D", "分屏", "3D", "铭牌设计"][+k - 1];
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
  const onItemDown = useCallback((e, o) => downRef.current(e, o), []);
  const onItemHover = useCallback((k) => {
    if (modeRef.current === "接线") setHoverDevKey(k);
  }, []);
  const onItemLeave = useCallback((k) => {
    if (modeRef.current === "接线") setHoverDevKey((prev) => (prev === k ? null : prev));
  }, []);
  const onItemDblClick = useCallback((e, o) => {
    e.stopPropagation();
    focusRef.current(o.key);
    expand(false);
    panelSet(true);
  }, []);
  const onPickWire = useCallback((ev, l) => {
    ev.stopPropagation();
    select(null);
    wire(l);
  }, []);
  const onEditDim = useCallback((dl) => {
    setDimEdit({ ...dl, inputVal: String(dl.value) });
  }, []);
  const onHoverPin = useCallback((pk) => setHoverPinKey(pk), []);
  const onLeavePin = useCallback((pk) => setHoverPinKey((prev) => (prev === pk ? null : prev)), []);
  const onPinDown = useCallback((e, o, i) => {
    e.stopPropagation();
    connectRef.current(o, i, e);
  }, []);
  const onPinUp = useCallback((e, o, i) => {
    if (modeRef.current === "接线" && startRef.current && (startRef.current.key !== o.key || startRef.current.i !== i)) {
      e.stopPropagation();
      connectRef.current(o, i, e);
    }
  }, []);
  const hdr = rails(obj);
  return (
    <main
      className={
        (dark ? "dark " : "") +
        (!libOpen ? "lib-collapsed " : "") +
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
          {["2D", "分屏", "3D", "铭牌设计"].map((n, idx) => (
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
          icon={Database}
          label={diskStatus ? `工程库·${diskStatus}` : "工程库"}
          title="打开本机磁盘工程库（自动保存至工作区 projects/ 目录）"
          active={projOpen}
          onClick={() => {
            setProjOpen(!projOpen);
            setExportOpen(false);
            setOptOpen(false);
            setCircuitOpen(false);
            setAiOpen(false);
            setTermOpen(false);
            setNpOpen(false);
            check(false);
          }}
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
            setProjOpen(false);
            setOptOpen(false);
            setCircuitOpen(false);
            setAiOpen(false);
            setTermOpen(false);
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
          {["选择", "平移", "导轨", "线槽", "接线", "标尺"].map((m, i) => {
            const hk = ["V", "H", "R", "D", "W", "M"][i];
            return (
              <Btn
                key={m}
                icon={[MousePointer2, Hand, PanelTop, BringToFront, Route, Ruler][i]}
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
            title="自动分区布局、线槽推荐、24V预算、动态干涉与散热分析"
            active={optOpen}
            onClick={() => {
              setOptOpen(!optOpen);
              setProjOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setTermOpen(false);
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
              setProjOpen(false);
              setOptOpen(false);
              setExportOpen(false);
              setAiOpen(false);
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
              setProjOpen(false);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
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
              setProjOpen(false);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setTermOpen(false);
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
              setProjOpen(false);
              setOptOpen(false);
              setCircuitOpen(false);
              setExportOpen(false);
              setAiOpen(false);
              setTermOpen(false);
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
          <Btn
            icon={ChevronLeft}
            title="隐藏左侧器件库 (快捷键 B)"
            onClick={() => setLibOpen(false)}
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
        <div className="schematic-wrap" style={{display:layout === "原理图" ? "flex":"none"}}>
          {layout === "原理图" && (
            <Suspense fallback={<div style={{ padding: 24 }}>原理图引擎加载中...</div>}>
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
                onLocateIn2D={(k) => {
                  const target = get(k);
                  if (target) {
                    swap(target.face);
                    focus(k);
                    setLayout("分屏");
                  }
                }}
                onAddLine={(newLine) => {
                  const nextP = assignWireNumbers({ ...p, lines: [...p.lines, newLine] });
                  commit(nextP);
                  wire(nextP.lines.at(-1));
                  notice("已在原理图新增连线并同步至 2D/3D");
                }}
                onUpdateLine={(lineId, patchObj) => {
                  commit({
                    ...p,
                    lines: p.lines.map((l) => (l.id === lineId ? { ...l, ...patchObj } : l)),
                  });
                }}
                onSyncWireNo={(lineId, wn) => {
                  const res = syncEquipotentialWireNo(p, lineId, wn);
                  commit(res.project);
                  notice(`已同步同电位网络 ${res.updatedCount} 条连线为「${wn}」`);
                }}
                onDeleteLine={(lineId) => {
                  commit({ ...p, lines: p.lines.filter((l) => l.id !== lineId) });
                  wire(null);
                  notice("已删除连线并同步至 2D/3D");
                }}
                onUpdatePotentials={(pots) => {
                  commit({ ...p, potentials: pots });
                  notice("已更新原理图电位点定义");
                }}
              />
            </Suspense>
          )}
        </div>
        {layout === "铭牌设计" ? (
          <Suspense fallback={<div style={{ padding: 24 }}>铭牌工作台加载中...</div>}>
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
          </Suspense>
        ) : layout === "原理图" ? null : (
          <>
            <article>
              <div className="faces">
                {faces.map((t, i) => {
                  const startFace = start ? get(start.key)?.face : null;
                  const isCrossTarget = Boolean(mode === "接线" && start && startFace !== i && (i === 0 || i === 1));
                  return (
                    <button
                      key={i}
                      className={(i === face ? "on " : "") + (isCrossTarget ? "cross-hint" : "")}
                      onClick={() => swap(i)}
                      title={isCrossTarget ? `点击切换到${t}，完成跨门连线` : undefined}
                    >
                      {t}
                      {face === i ? "  (" + W + " × " + H + " mm)" : ""}
                      {isCrossTarget ? " ⇄ 跨门点此" : ""}
                    </button>
                  );
                })}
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
                  <StageItemsLayer
                    elements={elements}
                    selectedKey={key}
                    multiSet={multiSet}
                    layoutWarn={layoutWarn}
                    showRail={layers.rail}
                    showDuct={layers.duct}
                    showTag={layers.tag}
                    outline={outline}
                    onItemDown={onItemDown}
                    onItemHover={onItemHover}
                    onItemLeave={onItemLeave}
                    onItemDblClick={onItemDblClick}
                  />
                  {layers.wire && (
                    <StageWiresLayer
                      W={W}
                      H={H}
                      face={face}
                      routes={routes}
                      doorGround={p.accessories?.doorGround !== false}
                      byKeyMap={byKeyMap}
                      selectedLine={line}
                      activeNetWireNo={activeNetWireNo}
                      isWireMode={mode === "接线"}
                      zoomShowTags={view.z >= 1.2}
                      rubberLineRef={rubberLineRef}
                      onPickWire={onPickWire}
                      wireInfo={wireInfo}
                    />
                  )}
                  {(layers.dim || (p.rulers?.length > 0) || draftRuler) && (
                    <StageDimsLayer
                      W={W}
                      H={H}
                      face={face}
                      elements={elements}
                      rulers={p.rulers || []}
                      draftRuler={draftRuler}
                      onEditDim={onEditDim}
                      onDeleteRuler={(rid) => {
                        commit({ ...p, rulers: (p.rulers || []).filter((x) => x.id !== rid) });
                        notice("已删除自定义标尺");
                      }}
                    />
                  )}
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
              {(show || mode === "接线") && (
                <StagePinsLayer
                  elements={elements}
                  selectedKey={key}
                  start={start}
                  hoverDevKey={hoverDevKey}
                  hoverPinKey={hoverPinKey}
                  isWireMode={mode === "接线"}
                  wiredPinSet={wiredPinSet}
                  pinWireMap={pinWireMap}
                  activeNetWireNo={activeNetWireNo}
                  onHoverPin={onHoverPin}
                  onLeavePin={onLeavePin}
                  onPinDown={onPinDown}
                  onPinUp={onPinUp}
                />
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
              <div className="wirebar-tools">
                <label title="开启后连续点击两端点直接连线，不弹出模态窗口阻断操作">
                  <input type="checkbox" checked={rapidWire} onChange={(e) => setRapidWire(e.target.checked)} />
                  连续快接
                </label>
                <label title="开启后（或按住 Shift）连续等电位串联：自动延续上一终点作为下一条起点并继承线号">
                  <input type="checkbox" checked={chainWire} onChange={(e) => setChainWire(e.target.checked)} />
                  等电位串联
                </label>
                <label title="点击接触器/断路器/热继任一主相脚，一次性自动完成黄/绿/红三相接线">
                  <input type="checkbox" checked={threePhaseWire} onChange={(e) => setThreePhaseWire(e.target.checked)} />
                  三相一键
                </label>
                {start && (() => {
                  const sObj = get(start.key);
                  if (!sObj) return null;
                  const targetFace = sObj.face === 1 ? 0 : 1;
                  const oppDevs = p.items.filter(
                    (d) => d.face === targetFace && !rails(d) && (d.pins?.length || 0) > 0,
                  );
                  return (
                    <div className="wire-cross-bar">
                      <span className="wire-start-pill">
                        起点：[{faces[sObj.face]}] {sObj.tag}/{sObj.pins?.[start.i]?.[0]}
                      </span>
                      {(sObj.face === 0 || sObj.face === 1) && (
                        <>
                          <button
                            className="opt-apply"
                            style={{ margin: 0, padding: "2px 8px" }}
                            onClick={() => swap(targetFace)}
                            title={`保持起点，切换到${faces[targetFace]}点击目标端子完成跨门连线`}
                          >
                            ⇄ 切到{faces[targetFace]}选终点
                          </button>
                          {oppDevs.length > 0 && (
                            <select
                              value=""
                              aria-label="跨面直连目标端子"
                              style={{ width: 175, height: 24, fontSize: 11.5 }}
                              onChange={(e) => {
                                const [dk, di] = e.target.value.split("::");
                                const td = get(dk);
                                if (td) connect(td, Number(di));
                              }}
                            >
                              <option value="">跨面直连到{faces[targetFace]}端子...</option>
                              {oppDevs.map((td) => (
                                <optgroup key={td.key} label={`${td.tag} · ${td.model || td.cat}`}>
                                  {td.pins.map(([pn], pi) => (
                                    <option key={`${td.key}:${pi}`} value={`${td.key}::${pi}`}>
                                      {td.tag} / {pn}
                                    </option>
                                  ))}
                                </optgroup>
                              ))}
                            </select>
                          )}
                        </>
                      )}
                      <button
                        style={{ padding: "2px 6px", fontSize: 11.5 }}
                        onClick={() => {
                          pin(null);
                          clearRubberLine();
                        }}
                      >
                        取消起点
                      </button>
                    </div>
                  );
                })()}
                {line && (
                  <div className="wire-quick-edit">
                    <span>当前线号</span>
                    <input
                      value={line.wireNo || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const upd = { ...line, wireNo: val };
                        commit({ ...p, lines: p.lines.map((x) => (x.id === line.id ? upd : x)) });
                        wire(upd);
                      }}
                    />
                    <select
                      value={line.gauge || "1.0 mm²"}
                      onChange={(e) => {
                        const val = e.target.value;
                        const upd = { ...line, gauge: val };
                        commit({ ...p, lines: p.lines.map((x) => (x.id === line.id ? upd : x)) });
                        wire(upd);
                      }}
                    >
                      {["0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²"].map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                    <button
                      className="cab-del"
                      onClick={() => {
                        commit({ ...p, lines: p.lines.filter((x) => x.id !== line.id) });
                        wire(null);
                      }}
                    >
                      删线
                    </button>
                  </div>
                )}
              </div>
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
          <Suspense fallback={<div className="three" style={{ display: "grid", placeItems: "center" }}>3D 视图加载中...</div>}>
            <Cabinet
              p={p}
              routes={routes}
              selected={key}
              selectedLineId={line?.id || null}
              dragging={dragging}
              pick={(id) => {
                if (get(id).face !== face) swap(get(id).face);
                focus(id);
              }}
            />
          </Suspense>
        )}
          </>
        )}
      </div>
      <PropertyPanel
        p={p}
        parts={parts}
        obj={obj}
        info={info}
        hdr={hdr}
        line={line}
        routes={routes}
        mode={mode}
        layout={layout}
        panel={panel}
        panelSet={panelSet}
        patch={patch}
        commit={commit}
        add={add}
        remove={remove}
        editLine={editLine}
        wire={wire}
        connect={connect}
        desc={desc}
        change={change}
        fit={fit}
        notice={notice}
        saveToLibrary={saveToLibrary}
      />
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
          <OptimizeModal
            p={p}
            layoutPlan={layoutPlan}
            thermalInfo={thermalInfo}
            powerBudget={powerBudget}
            swingReport={swingReport}
            ductStats={ductStats}
            clearanceTips={clearanceTips}
            commit={commit}
            swap={swap}
            fit={fit}
            notice={notice}
            onClose={() => setOptOpen(false)}
          />
        )}
        {termOpen && (
          <TerminalModal
            p={p}
            termCfg={termCfg}
            setTermCfg={setTermCfg}
            commit={commit}
            focus={focus}
            swap={swap}
            notice={notice}
            onClose={() => setTermOpen(false)}
          />
        )}
        {projOpen && (
          <ProjectManagerModal
            projectName={projectName}
            cabinets={cabinets}
            activeCabIdx={activeCabIdx}
            p={p}
            onSaveToDisk={saveProjectToDisk}
            onLoadProjectData={(raw) => open(raw)}
            onImportFileClick={() => file.current.click()}
            onExportFile={save}
            onNewBlank={() => {
              const n = prompt("新建项目名称", "未命名成套项目");
              if (n?.trim()) {
                open(blank(n.trim()));
                setProjOpen(false);
              }
            }}
            notice={notice}
            onClose={() => setProjOpen(false)}
          />
        )}
        {circuitOpen && (
          <div className="audit opt-panel">
            <div className="modal-head">
              <div className="modal-title-row">
                <h3>标准控制回路与自动线号（{CIRCUIT_PRESETS.length} 套预置）</h3>
                <button className="modal-close" onClick={() => setCircuitOpen(false)}>关闭</button>
              </div>
              <div className="modal-actions">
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
                <label className="gridchoice" style={{ marginLeft: "auto" }}>
                  功率选型：
                  <select value={motorKw} onChange={(e) => setMotorKw(+e.target.value)}>
                    {[0.75, 1.5, 2.2, 4.0, 5.5, 7.5, 11, 15, 22, 30].map((kw) => (
                      <option key={kw} value={kw}>
                        {kw} kW
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className="circuit-tabs">
              {["全部", "电源配电", "电机驱动", "PLC与控制", "安全与辅电", "柜门操作"].map((grp) => (
                <button
                  key={grp}
                  className={circuitGroup === grp ? "active" : ""}
                  onClick={() => setCircuitGroup(grp)}
                >
                  {grp}
                </button>
              ))}
            </div>
            <div className="action-grid two-col">
              {CIRCUIT_PRESETS.filter((c) => circuitGroup === "全部" || c.group === circuitGroup).map((c) => (
                <button
                  key={c.id}
                  className="opt-card"
                  onClick={() => {
                    const nextP = insertCircuit(p, parts, c.id, { kw: motorKw });
                    const warn = nextP._warning;
                    delete nextP._warning;
                    commit(nextP);
                    if (c.id === "door" || c.id === "door_full") swap(1);
                    else swap(0);
                    notice(warn || `已插入「${c.title}」（已自动避让不重叠）`);
                  }}
                >
                  <b>
                    + {c.title}
                    {c.kwAware ? ` (${motorKw} kW)` : ""}
                  </b>
                  <p style={{ opacity: 0.72, fontSize: 11 }}>{c.group}</p>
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
            <div className="modal-head">
              <div className="modal-title-row">
                <h3>AI / I/O 表一键自动成柜</h3>
                <button className="modal-close" onClick={() => setAiOpen(false)}>关闭</button>
              </div>
            </div>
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
          <ExportCenterModal
            p={p}
            routes={routes}
            cabinets={cabinets}
            activeCabIdx={activeCabIdx}
            projectName={projectName}
            stockPlan={stockPlan}
            notice={notice}
            onClose={() => setExportOpen(false)}
          />
        )}
        <i />
        器件库 {parts.length}
        <i />
        {faces[face]}　{W} × {H} mm
        <i />
        器件 {elements.filter((o) => !rails(o)).length}　连线{" "}
        {p.lines.filter((l) => get(l.a.key)?.face === face).length}
        <span />
        <span ref={cursorRef} className="cursor-hud" />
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
      {!libOpen && !wide && layout !== "3D" && !(layout === "分屏" && panel) && (
        <button
          className="lib-pop-tab"
          title="展开左侧器件库 (快捷键 B)"
          onClick={() => setLibOpen(true)}
        >
          » 器件库
        </button>
      )}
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

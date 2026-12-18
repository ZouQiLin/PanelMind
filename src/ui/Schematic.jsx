import React, { useState, useRef } from "react";
import { real } from "../engine/route";
import { wireInfo } from "../core/engineering";
import { downloadText } from "../outputs/export";

const PAGES = [
  { id: "motor", label: "01 主控电路图 (EPLAN)" },
  { id: "power", label: "02 电源与配电" },
  { id: "ctrl", label: "03 多路控制展开" },
  { id: "plc", label: "04 PLC 硬件与 I/O" },
  { id: "terminal", label: "05 端子排与短接片" },
  { id: "layout", label: "06 布局接线实时图" },
];

const W = 1080;
const H = 640;
const MX = 38;
const MY = 28;
const PW = W - MX * 2;
const PH = H - 82;

function EplanFrame({ p, pageNo, pageTitle, svgRef, zoom = 1, children }) {
  const cols = [1, 2, 3, 4, 5, 6, 7, 8];
  const rows = ["A", "B", "C", "D", "E", "F"];
  const colW = PW / cols.length;
  const rowH = (PH - MY) / rows.length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="sch-svg"
      style={{ width: `${Math.round(zoom * 100)}%`, minWidth: zoom > 1 ? `${Math.round(W * zoom)}px` : undefined }}
    >
      <rect x="0" y="0" width={W} height={H} fill="#ffffff" />
      <rect x="8" y="8" width={W - 16} height={H - 16} fill="none" stroke="#0f172a" strokeWidth="1.5" />
      <rect x={MX} y={MY} width={PW} height={PH - MY} fill="none" stroke="#0f172a" strokeWidth="1.1" />

      {/* EPLAN 8-Column Path Grid */}
      {cols.map((c, i) => {
        const x = MX + i * colW;
        return (
          <g key={c}>
            <line x1={x} y1="8" x2={x} y2={MY} stroke="#334155" strokeWidth="0.9" />
            <line x1={x} y1={MY} x2={x} y2={PH} stroke="#cbd5e1" strokeWidth="0.45" strokeDasharray="3 4" />
            <text x={x + colW / 2} y="22" textAnchor="middle" fontSize="10" fontWeight="bold" fill="#1e293b">
              {c}
            </text>
          </g>
        );
      })}

      {/* EPLAN Row Markers A..F */}
      {rows.map((r, i) => {
        const y = MY + i * rowH;
        return (
          <g key={r}>
            <line x1="8" y1={y} x2={MX} y2={y} stroke="#334155" strokeWidth="0.9" />
            <line x1={MX} y1={y} x2={MX + PW} y2={y} stroke="#cbd5e1" strokeWidth="0.45" strokeDasharray="3 4" />
            <text x="23" y={y + rowH / 2 + 3} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#1e293b">
              {r}
            </text>
          </g>
        );
      })}

      {children}

      {/* Authentic EPLAN FN1_001_01 Multi-Column Title Block */}
      <g transform={`translate(${MX}, ${PH + 2})`}>
        <rect x="0" y="0" width={PW} height="44" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.1" />
        <line x1="0" y1="22" x2={PW} y2="22" stroke="#64748b" strokeWidth="0.6" />
        <line x1="230" y1="0" x2="230" y2="44" stroke="#0f172a" strokeWidth="0.9" />
        <line x1="560" y1="0" x2="560" y2="44" stroke="#0f172a" strokeWidth="0.9" />
        <line x1="770" y1="0" x2="770" y2="44" stroke="#0f172a" strokeWidth="0.9" />
        <line x1="890" y1="0" x2="890" y2="44" stroke="#0f172a" strokeWidth="0.9" />

        <text x="8" y="14" fontSize="7.5" fill="#64748b">工程项目 / PROJECT</text>
        <text x="8" y="36" fontSize="11" fontWeight="bold" fill="#0f172a">{p.name}</text>

        <text x="240" y="14" fontSize="7.5" fill="#64748b">图纸名称 / PAGE DESCRIPTION</text>
        <text x="240" y="36" fontSize="10.5" fontWeight="bold" fill="#007d78">{pageTitle}</text>

        <text x="570" y="14" fontSize="7.5" fill="#64748b">柜体参数：{(p.width || 800)}×{(p.height || 2000)}×{(p.depth || 600)} mm</text>
        <text x="570" y="36" fontSize="9.5" fill="#0f172a">标准：GB/T 4728 / EPLAN P8</text>

        <text x="780" y="14" fontSize="7.5" fill="#64748b">设计：PanelMind</text>
        <text x="780" y="36" fontSize="9" fill="#0f172a">日期：{today}</text>

        <text x="900" y="14" fontSize="7.5" fill="#64748b">高层代号：=A1+PCC</text>
        <text x="900" y="36" fontSize="10.5" fontWeight="bold" fill="#0f172a">页 ={pageNo} / 6</text>
      </g>
    </svg>
  );
}

// EPLAN Interruption Point Arrowhead
function EplanArrow({ x, y, dir = "right", label, xref, color = "#0f172a" }) {
  const s = dir === "left" ? -1 : 1;
  return (
    <g>
      <polygon points={`${x},${y - 4} ${x + s * 8},${y} ${x},${y + 4}`} fill={color} />
      <text x={x + s * 11} y={y + 3} textAnchor={dir === "left" ? "end" : "start"} fontSize="8" fontWeight="bold" fill={color}>
        {label} {xref ? `/${xref}` : ""}
      </text>
    </g>
  );
}

// EPLAN Inline Wire Number Callout
function WireLabel({ x, y, text, color = "#0f172a" }) {
  return (
    <g>
      <rect x={x - 11} y={y - 5.5} width="22" height="10" rx="1.5" fill="#ffffff" stroke={color} strokeWidth="0.6" />
      <text x={x} y={y + 2} textAnchor="middle" fontSize="6.5" fontWeight="bold" fill={color}>
        {text}
      </text>
    </g>
  );
}

// EPLAN Cable Definition Symbol (diagonal line + circle + cable spec)
function CableDef({ x1, x2, y, label, spec, color = "#0f172a" }) {
  const cx = (x1 + x2) / 2;
  return (
    <g>
      <line x1={x1 - 8} y1={y + 3} x2={x2 + 12} y2={y - 3} stroke={color} strokeWidth="1.2" />
      <ellipse cx={cx} cy={y} rx="14" ry="4.5" fill="none" stroke={color} strokeWidth="1" />
      <text x={x2 + 16} y={y - 2} fontSize="7.5" fontWeight="bold" fill="#0f172a">{label}</text>
      <text x={x2 + 16} y={y + 8} fontSize="6.8" fill="#475569">{spec}</text>
    </g>
  );
}

// EPLAN Graphic Contact Mirror below Coil
function ContactMirror({ x, y, entries }) {
  return (
    <g transform={`translate(${x - 32}, ${y})`}>
      <rect x="0" y="0" width="68" height={entries.length * 14 + 4} fill="#f8fafc" stroke="#64748b" strokeWidth="0.7" />
      {entries.map(([type, pins, loc], idx) => {
        const ry = 10 + idx * 14;
        return (
          <g key={idx}>
            {idx > 0 && <line x1="0" y1={ry - 8} x2="68" y2={ry - 8} stroke="#cbd5e1" strokeWidth="0.5" />}
            {/* Miniature NO or NC icon */}
            <line x1="5" y1={ry} x2="9" y2={ry} stroke="#0f172a" strokeWidth="1" />
            {type === "NC" ? (
              <>
                <line x1="9" y1={ry - 3} x2="9" y2={ry + 1} stroke="#0f172a" strokeWidth="1" />
                <line x1="8" y1={ry + 2} x2="14" y2={ry - 3} stroke="#0f172a" strokeWidth="1.1" />
              </>
            ) : (
              <line x1="9" y1={ry + 3} x2="14" y2={ry - 2} stroke="#0f172a" strokeWidth="1.1" />
            )}
            <line x1="14" y1={ry} x2="18" y2={ry} stroke="#0f172a" strokeWidth="1" />
            <text x="22" y={ry + 2.5} fontSize="6.6" fill="#0f172a">{pins}</text>
            <text x="64" y={ry + 2.5} textAnchor="end" fontSize="6.6" fontWeight="bold" fill="#0369a1">{loc}</text>
          </g>
        );
      })}
    </g>
  );
}

// GB/T 4728 Circuit Breaker (QF)
function BreakerSymbol({ x, y, poles = 3, tag, model, selected, onClick }) {
  const dx = 22;
  const h = 44;
  return (
    <g style={{ cursor: "pointer" }} onClick={onClick}>
      {selected && <rect x={x - 16} y={y - 6} width={poles * dx + 14} height={h + 12} fill="none" stroke="#00beac" strokeWidth="2" />}
      {Array.from({ length: poles }, (_, i) => {
        const px = x + i * dx;
        return (
          <g key={i}>
            <line x1={px} y1={y} x2={px} y2={y + 11} stroke="#0f172a" strokeWidth="1.5" />
            <line x1={px - 2.6} y1={y + 8.4} x2={px + 2.6} y2={y + 13.6} stroke="#0f172a" strokeWidth="1.2" />
            <line x1={px + 2.6} y1={y + 8.4} x2={px - 2.6} y2={y + 13.6} stroke="#0f172a" strokeWidth="1.2" />
            <line x1={px - 6} y1={y + 12} x2={px} y2={y + 30} stroke="#0f172a" strokeWidth="1.7" />
            <line x1={px} y1={y + 30} x2={px} y2={y + h} stroke="#0f172a" strokeWidth="1.5" />
            <text x={px + 4} y={y + 8} fontSize="7" fill="#64748b">{i * 2 + 1}</text>
            <text x={px + 4} y={y + h - 2} fontSize="7" fill="#64748b">{i * 2 + 2}</text>
          </g>
        );
      })}
      <line x1={x - 10} y1={y + 21} x2={x + (poles - 1) * dx - 3} y2={y + 21} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 2.5" />
      <polyline points={`${x - 10},${y + 15} ${x - 14},${y + 15} ${x - 14},${y + 21} ${x - 10},${y + 21}`} fill="none" stroke="#0f172a" strokeWidth="1.1" />
      <polyline points={`${x - 10},${y + 23} ${x - 14},${y + 26} ${x - 10},${y + 29}`} fill="none" stroke="#0f172a" strokeWidth="1.1" />
      <text x={x - 17} y={y + 19} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#b91c1c">{tag}</text>
      <text x={x - 17} y={y + 31} textAnchor="end" fontSize="7" fill="#475569">{(model || "").slice(0, 12)}</text>
    </g>
  );
}

// GB/T 4728 Contactor Main Contacts (KM)
function ContactorContacts({ x, y, tag, model, xref, selected, onClick }) {
  const dx = 22;
  const h = 40;
  return (
    <g style={{ cursor: "pointer" }} onClick={onClick}>
      {selected && <rect x={x - 14} y={y - 4} width={3 * dx + 12} height={h + 8} fill="none" stroke="#00beac" strokeWidth="2" />}
      {[0, 1, 2].map((i) => {
        const px = x + i * dx;
        return (
          <g key={i}>
            <line x1={px} y1={y} x2={px} y2={y + 9} stroke="#0f172a" strokeWidth="1.5" />
            <path d={`M ${px - 2.8} ${y + 11.5} A 2.8 2.8 0 0 1 ${px + 2.8} ${y + 11.5}`} fill="none" stroke="#0f172a" strokeWidth="1.3" />
            <line x1={px - 6} y1={y + 12} x2={px} y2={y + 29} stroke="#0f172a" strokeWidth="1.7" />
            <line x1={px} y1={y + 29} x2={px} y2={y + h} stroke="#0f172a" strokeWidth="1.5" />
            <text x={px + 4} y={y + 8} fontSize="7" fill="#64748b">{i * 2 + 1}</text>
            <text x={px + 4} y={y + h - 2} fontSize="7" fill="#64748b">{i * 2 + 2}</text>
          </g>
        );
      })}
      <line x1={x - 3} y1={y + 20} x2={x + 2 * dx - 3} y2={y + 20} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 2.5" />
      <text x={x - 10} y={y + 18} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#007d78">{tag}</text>
      <text x={x - 10} y={y + 28} textAnchor="end" fontSize="7" fill="#475569">{(model || "").slice(0, 10)}</text>
      {xref && <text x={x - 10} y={y + 38} textAnchor="end" fontSize="7" fill="#0369a1">{xref}</text>}
    </g>
  );
}

// GB/T 4728 Thermal Overload Relay (FR)
function ThermalRelaySymbol({ x, y, tag, model, selected, onClick }) {
  const dx = 22;
  const h = 38;
  return (
    <g style={{ cursor: "pointer" }} onClick={onClick}>
      {selected && <rect x={x - 14} y={y - 4} width={3 * dx + 12} height={h + 8} fill="none" stroke="#00beac" strokeWidth="2" />}
      {[0, 1, 2].map((i) => {
        const px = x + i * dx;
        return (
          <polyline
            key={i}
            points={`${px},${y} ${px},${y + 12} ${px - 6},${y + 12} ${px - 6},${y + 24} ${px},${y + 24} ${px},${y + h}`}
            fill="none"
            stroke="#0f172a"
            strokeWidth="1.5"
          />
        );
      })}
      <text x={x - 10} y={y + 18} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#b45309">{tag}</text>
      <text x={x - 10} y={y + 28} textAnchor="end" fontSize="7" fill="#475569">{(model || "").slice(0, 10)}</text>
    </g>
  );
}

function ContactSymbol({
  x,
  y1,
  y2,
  nc = false,
  actuator = "",
  tag,
  pinsLabel,
  subLabel,
  tagSide = "right",
  color = "#0f172a",
  selected,
  onClick,
}) {
  const mid = (y1 + y2) / 2;
  const tx = tagSide === "left" ? x - 12 : x + 12;
  const anchor = tagSide === "left" ? "end" : "start";
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 16} y={y1 - 2} width="32" height={y2 - y1 + 4} fill="none" stroke="#00beac" strokeWidth="1.8" />}
      {nc ? (
        <>
          <line x1={x} y1={y1} x2={x + 6} y2={y1} stroke="#0f172a" strokeWidth="1.4" />
          <line x1={x + 5} y1={y1 - 3} x2={x} y2={y2} stroke="#0f172a" strokeWidth="1.7" />
        </>
      ) : (
        <line x1={x - 6} y1={y1 + 2} x2={x} y2={y2} stroke="#0f172a" strokeWidth="1.7" />
      )}
      {actuator === "push" && (
        <>
          <line x1={x - 12} y1={mid} x2={nc ? x + 2 : x - 3} y2={mid} stroke="#0f172a" strokeWidth="1" strokeDasharray="2.5 2" />
          <polyline points={`${x - 15},${mid - 5} ${x - 12},${mid - 5} ${x - 12},${mid + 5} ${x - 15},${mid + 5}`} fill="none" stroke="#0f172a" strokeWidth="1.3" />
        </>
      )}
      {actuator === "estop" && (
        <>
          <line x1={x - 11} y1={mid} x2={nc ? x + 2 : x - 3} y2={mid} stroke="#0f172a" strokeWidth="1" strokeDasharray="2.5 2" />
          <path d={`M ${x - 11} ${mid - 6} A 6 6 0 0 0 ${x - 11} ${mid + 6} Z`} fill="#dc2626" stroke="#7f1d1d" strokeWidth="0.8" />
        </>
      )}
      {actuator === "thermal" && (
        <polyline points={`${x - 11},${mid - 4} ${x - 14},${mid - 4} ${x - 14},${mid + 4} ${x - 11},${mid + 4}`} fill="none" stroke="#b45309" strokeWidth="1.1" />
      )}
      {tag && <text x={tx} y={mid - 1} textAnchor={anchor} fontSize="8" fontWeight="bold" fill={color}>{tag}</text>}
      {(pinsLabel || subLabel) && (
        <text x={tx} y={mid + 9} textAnchor={anchor} fontSize="6.8" fill="#64748b">
          {[pinsLabel, subLabel].filter(Boolean).join(" ")}
        </text>
      )}
    </g>
  );
}

function CoilSymbol({ x, y, tag, color = "#007d78", selected, onClick }) {
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 18} y={y - 3} width="36" height="28" fill="none" stroke="#00beac" strokeWidth="2" />}
      <rect x={x - 14} y={y} width="28" height="22" fill="#ffffff" stroke="#0f172a" strokeWidth="1.5" />
      <text x={x - 16} y={y - 2} textAnchor="end" fontSize="6.8" fill="#64748b">A1</text>
      <text x={x - 16} y={y + 28} textAnchor="end" fontSize="6.8" fill="#64748b">A2</text>
      <text x={x + 18} y={y + 14} fontSize="9.5" fontWeight="bold" fill={color}>{tag}</text>
    </g>
  );
}

function TerminalCircle({ x, y, label }) {
  return (
    <g>
      <circle cx={x} cy={y} r="3.8" fill="#ffffff" stroke="#0f172a" strokeWidth="1.3" />
      <text x={x + 6} y={y + 3} fontSize="7.2" fontWeight="bold" fill="#334155">{label}</text>
    </g>
  );
}

function MotorSymbol({ x, y, tag, label }) {
  return (
    <g>
      <circle cx={x} cy={y} r="19" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.6" />
      <text x={x} y={y - 1} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">M</text>
      <text x={x} y={y + 11} textAnchor="middle" fontSize="7.8" fill="#334155">3~</text>
      <text x={x + 24} y={y + 2} fontSize="9" fontWeight="bold" fill="#0f172a">{tag}</text>
      <text x={x + 24} y={y + 12} fontSize="7.2" fill="#64748b">{label}</text>
    </g>
  );
}

function PowerSupplySymbol({ x, y, o, selected, onClick }) {
  const w = 96;
  const h = 68;
  return (
    <g style={{ cursor: "pointer" }} onClick={onClick}>
      {selected && <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} fill="none" stroke="#00beac" strokeWidth="2" />}
      <rect x={x} y={y} width={w} height={h} fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
      <line x1={x} y1={y + h} x2={x + w} y2={y} stroke="#475569" strokeWidth="1.1" />
      <text x={x + 10} y={y + 18} fontSize="11" fontWeight="bold" fill="#0f172a">~</text>
      <line x1={x + w - 24} y1={y + h - 14} x2={x + w - 8} y2={y + h - 14} stroke="#1541b5" strokeWidth="1.5" />
      <line x1={x + w - 24} y1={y + h - 10} x2={x + w - 8} y2={y + h - 10} stroke="#1541b5" strokeWidth="1.2" strokeDasharray="3 2" />
      <text x={x - 8} y={y + 30} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#007d78">{o.tag}</text>
      <text x={x - 8} y={y + 42} textAnchor="end" fontSize="7.5" fill="#475569">{o.model}</text>
    </g>
  );
}

export default function Schematic({ p, routes, selectedKey, selectedLine, pickItem, pickLine }) {
  const [page, setPage] = useState("motor");
  const [circuitMode, setCircuitMode] = useState("auto");
  const [schZoom, setSchZoom] = useState(1);
  const svgRef = useRef(null);

  const realItems = p.items.filter(real);
  const byKey = new Map(p.items.map((o) => [o.key, o]));

  const breakers = realItems.filter((o) => o.cat === "断路器");
  const psus = realItems.filter((o) => o.cat === "电源");
  const contactors = realItems.filter((o) => o.cat === "接触器");
  const thermals = realItems.filter((o) => o.cat === "热继电器");
  const plcs = realItems.filter((o) => o.cat === "PLC");
  const buttons = realItems.filter((o) => o.cat === "按钮指示");
  const terminals = realItems.filter((o) => o.kind === "terminal" || o.cat === "端子" || o.cat === "汇流排");

  const stopBtn = buttons.find((b) => /停|42|542/.test((b.model || "") + (b.name || "")));
  const startBtns = buttons.filter((b) => /启|31/.test((b.model || "") + (b.name || "")));
  const lamps = buttons.filter((b) => /灯|BVB|ND16/.test((b.model || "") + (b.name || "")));

  const renderPage = () => {
    if (page === "power") {
      const mainQf = breakers[0];
      const ctrlQf = breakers[1] || mainQf;
      const psu = psus[0];
      const busY = [64, 80, 96, 112, 128];
      const busLbl = [
        ["L1", "#d4a008"],
        ["L2", "#009944"],
        ["L3", "#d51e26"],
        ["N", "#0284c7"],
        ["PE", "#16a34a"],
      ];
      return (
        <EplanFrame svgRef={svgRef} zoom={schZoom} p={p} pageNo="2" pageTitle="02 电源进线与直流 24V 分配图">
          {busLbl.map(([lbl, col], i) => (
            <g key={lbl}>
              <line x1={MX + 22} y1={busY[i]} x2={MX + PW - 64} y2={busY[i]} stroke={col} strokeWidth="1.6" strokeDasharray={lbl === "PE" ? "6 4" : undefined} />
              <EplanArrow x={MX + PW - 64} y={busY[i]} label={lbl} xref="1.1" color={col} />
            </g>
          ))}

          {mainQf ? (
            <g>
              {[0, 1, 2].map((i) => (
                <g key={i}>
                  <circle cx={200 + i * 22} cy={busY[i]} r="2.5" fill={busLbl[i][1]} />
                  <line x1={200 + i * 22} y1={busY[i]} x2={200 + i * 22} y2={170} stroke={busLbl[i][1]} strokeWidth="1.5" />
                  <line x1={200 + i * 22} y1={214} x2={200 + i * 22} y2={265} stroke={busLbl[i][1]} strokeWidth="1.5" />
                  <WireLabel x={200 + i * 22} y={240} text={`L${i + 1}1`} color={busLbl[i][1]} />
                  <TerminalCircle x={200 + i * 22} y={265} label={`X0:${i + 1}`} />
                </g>
              ))}
              <BreakerSymbol x={200} y={170} poles={Math.min(3, Math.max(1, Math.round(mainQf.w / 18)))} tag={mainQf.tag} model={mainQf.model} selected={selectedKey === mainQf.key} onClick={() => pickItem(mainQf.key)} />
            </g>
          ) : (
            <text x={150} y={210} fontSize="11" fill="#64748b">请在工程中添加总断路器</text>
          )}

          {psu && (
            <g>
              <line x1={500} y1={busY[0]} x2={500} y2={170} stroke="#d51e26" strokeWidth="1.5" />
              <circle cx={500} cy={busY[0]} r="2.5" fill="#d51e26" />
              <line x1={522} y1={busY[3]} x2={522} y2={170} stroke="#0284c7" strokeWidth="1.5" />
              <circle cx={522} cy={busY[3]} r="2.5" fill="#0284c7" />
              {ctrlQf && (
                <BreakerSymbol x={500} y={170} poles={2} tag={ctrlQf.tag} model={ctrlQf.model} selected={selectedKey === ctrlQf.key} onClick={() => pickItem(ctrlQf.key)} />
              )}
              <line x1={500} y1={214} x2={500} y2={260} stroke="#d51e26" strokeWidth="1.5" />
              <line x1={522} y1={214} x2={522} y2={260} stroke="#0284c7" strokeWidth="1.5" />
              <line x1={568} y1={busY[4]} x2={568} y2={260} stroke="#16a34a" strokeWidth="1.4" strokeDasharray="5 3" />
              <WireLabel x={500} y={238} text="AC_L" color="#d51e26" />
              <WireLabel x={522} y={238} text="N" color="#0284c7" />
              <PowerSupplySymbol x={486} y={260} o={psu} selected={selectedKey === psu.key} onClick={() => pickItem(psu.key)} />

              <line x1={510} y1={328} x2={510} y2={420} stroke="#1541b5" strokeWidth="1.7" />
              <line x1={558} y1={328} x2={558} y2={450} stroke="#2563eb" strokeWidth="1.7" />
              <line x1={510} y1={420} x2={MX + PW - 68} y2={420} stroke="#1541b5" strokeWidth="1.8" />
              <line x1={558} y1={450} x2={MX + PW - 68} y2={450} stroke="#2563eb" strokeWidth="1.8" />
              <EplanArrow x={MX + PW - 68} y={420} label="+24V" xref="3.1" color="#1541b5" />
              <EplanArrow x={MX + PW - 68} y={450} label="0V" xref="3.1" color="#2563eb" />
            </g>
          )}
        </EplanFrame>
      );
    }

    // 01 EPLAN Main + Control Circuit
    if (page === "motor") {
      const busY = [60, 76, 92, 108];
      const isReverse = circuitMode === "rev" || (circuitMode === "auto" && contactors.length >= 2);
      const qf = breakers.find((b) => b.w >= 50) || breakers[0];
      const km1 = contactors[0];
      const km2 = isReverse ? contactors[1] || { key: "km2-demo", tag: "KM2", model: "反转接触器" } : null;
      const fr = thermals[0];
      const xt = terminals[0];
      const sb1 = stopBtn || buttons[0];
      const sb2 = startBtns[0] || buttons[1];
      const sb3 = startBtns[1] || buttons[2];
      const hl1 = lamps[0];
      const phaseCols = ["#d4a008", "#009944", "#d51e26"];

      return (
        <EplanFrame
          svgRef={svgRef}
          zoom={schZoom}
          p={p}
          pageNo="1"
          pageTitle={isReverse ? "01 三相异步电机正反转互锁原理图（EPLAN GB/T 4728）" : "01 三相异步电机起保停原理图（EPLAN GB/T 4728）"}
        >
          <text x={MX + 18} y={44} fontSize="9.5" fontWeight="bold" fill="#0f172a">主回路 / Main Circuit 3~380V 50Hz (BVR 2.5mm²)</text>
          {[
            ["L1", phaseCols[0]],
            ["L2", phaseCols[1]],
            ["L3", phaseCols[2]],
            ["PE", "#16a34a"],
          ].map(([lbl, col], i) => (
            <g key={lbl}>
              <line x1={MX + 20} y1={busY[i]} x2={492} y2={busY[i]} stroke={col} strokeWidth="1.8" strokeDasharray={lbl === "PE" ? "6 4" : undefined} />
              <text x={MX + 6} y={busY[i] + 3} fontSize="9" fontWeight="bold" fill={col}>{lbl}</text>
              <EplanArrow x={492} y={busY[i]} label={lbl} xref="2.1" color={col} />
            </g>
          ))}

          {[0, 1, 2].map((i) => {
            const px = 148 + i * 26;
            const col = phaseCols[i];
            const outCol = isReverse ? phaseCols[2 - i] : col;
            return (
              <g key={i}>
                <circle cx={px} cy={busY[i]} r="2.6" fill={col} />
                {/* EPLAN 45° corner tap from busbar */}
                <polyline points={`${px - 4},${busY[i]} ${px},${busY[i] + 4} ${px},144`} fill="none" stroke={col} strokeWidth="1.6" />
                <line x1={px} y1={188} x2={px} y2={224} stroke={col} strokeWidth="1.6" />
                <WireLabel x={px} y={206} text={`L${i + 1}1`} color={col} />
                <line x1={px} y1={264} x2={px} y2={306} stroke={col} strokeWidth="1.6" />
                <line x1={px} y1={344} x2={px} y2={376} stroke={col} strokeWidth="1.6" />
                <WireLabel x={px} y={360} text={["U1", "V1", "W1"][i]} color={col} />
                <TerminalCircle x={px} y={376} label={`${xt?.tag || "X1"}:${i + 1}`} />
                <line x1={px} y1={380} x2={px} y2={446} stroke={col} strokeWidth="1.6" />
                {isReverse && (
                  <>
                    <circle cx={px} cy={204} r="2.2" fill={col} />
                    <polyline points={`${px},204 ${px + 135},204 ${px + 135},224`} fill="none" stroke={col} strokeWidth="1.4" />
                    <line x1={px + 135} y1={264} x2={px + 135} y2={288} stroke={outCol} strokeWidth="1.4" />
                    <polyline points={`${px + 135},288 ${148 + (2 - i) * 26},288`} fill="none" stroke={outCol} strokeWidth="1.4" />
                    <circle cx={148 + (2 - i) * 26} cy={288} r="2.2" fill={outCol} />
                  </>
                )}
              </g>
            );
          })}
          <BreakerSymbol x={148} y={144} poles={3} tag={qf?.tag || "QF1"} model={qf?.model || "3P 断路器"} selected={selectedKey === qf?.key} onClick={() => qf && pickItem(qf.key)} />
          <ContactorContacts x={148} y={224} tag={km1?.tag || "KM1"} model={km1?.model || ""} xref={isReverse ? "/1.6" : "/1.6"} selected={selectedKey === km1?.key} onClick={() => km1 && pickItem(km1.key)} />
          {isReverse && (
            <ContactorContacts x={283} y={224} tag={km2.tag} model={km2.model || ""} xref="/1.7" selected={selectedKey === km2.key} onClick={() => km2.x != null && pickItem(km2.key)} />
          )}
          <ThermalRelaySymbol x={148} y={306} tag={fr?.tag || "FR1"} model={fr?.model || ""} selected={selectedKey === fr?.key} onClick={() => fr && pickItem(fr.key)} />

          <CableDef x1={148} x2={200} y={412} label="-W1" spec="YJV 4×2.5mm²" />
          <polyline points={`234,${busY[3]} 234,464 196,464`} fill="none" stroke="#16a34a" strokeWidth="1.4" strokeDasharray="5 3" />
          <MotorSymbol x={174} y={464} tag="M1" label="三相异步电机 3~" />

          <line x1={538} y1={MY + 10} x2={538} y2={PH - 10} stroke="#94a3b8" strokeWidth="1" strokeDasharray="6 4" />

          {/* Right Zone: EPLAN Control Circuit + Contact Mirror */}
          <text x={556} y={44} fontSize="9.5" fontWeight="bold" fill="#1541b5">控制回路 / Control AC220V / DC24V (BVR 1.0mm²)</text>
          <line x1={556} y1={68} x2={1010} y2={68} stroke="#d51e26" strokeWidth="1.8" />
          <text x={552} y={71} textAnchor="end" fontSize="9" fontWeight="bold" fill="#d51e26">L11</text>
          <line x1={556} y1={454} x2={1010} y2={454} stroke="#0284c7" strokeWidth="1.8" />
          <text x={552} y={457} textAnchor="end" fontSize="9" fontWeight="bold" fill="#0284c7">N/0V</text>

          <line x1={648} y1={68} x2={648} y2={94} stroke="#d51e26" strokeWidth="1.4" />
          <rect x={642} y={94} width="12" height="22" fill="#fff" stroke="#0f172a" strokeWidth="1.3" />
          <line x1={648} y1={94} x2={648} y2={116} stroke="#0f172a" strokeWidth="1.1" />
          <text x={660} y={108} fontSize="8" fontWeight="bold">FU1</text>
          <WireLabel x={648} y={128} text="1" color="#d51e26" />

          <line x1={648} y1={116} x2={648} y2={140} stroke="#d51e26" strokeWidth="1.4" />
          <ContactSymbol
            x={648}
            y1={140}
            y2={166}
            nc
            actuator="thermal"
            tag={fr?.tag || "FR1"}
            pinsLabel="95-96"
            color="#b45309"
            selected={selectedKey === fr?.key}
            onClick={fr ? () => pickItem(fr.key) : undefined}
          />
          <WireLabel x={648} y={177} text="3" color="#d51e26" />

          <line x1={648} y1={166} x2={648} y2={188} stroke="#d51e26" strokeWidth="1.4" />
          <ContactSymbol
            x={648}
            y1={188}
            y2={214}
            nc
            actuator={/急停|542/.test(sb1?.model || "") ? "estop" : "push"}
            tag={sb1?.tag || "SB1"}
            pinsLabel="11-12"
            subLabel="停止"
            selected={selectedKey === sb1?.key}
            onClick={sb1 ? () => pickItem(sb1.key) : undefined}
          />
          <WireLabel x={648} y={226} text="5" color="#d51e26" />

          <line x1={648} y1={214} x2={648} y2={244} stroke="#d51e26" strokeWidth="1.4" />
          <ContactSymbol
            x={648}
            y1={244}
            y2={272}
            actuator="push"
            tag={sb2?.tag || "SB2"}
            pinsLabel="13-14"
            subLabel={isReverse ? "正启" : "启动"}
            tagSide="left"
            selected={selectedKey === sb2?.key}
            onClick={sb2 ? () => pickItem(sb2.key) : undefined}
          />
          <polyline points="648,236 714,236 714,244" fill="none" stroke="#d51e26" strokeWidth="1.2" />
          <ContactSymbol
            x={714}
            y1={244}
            y2={272}
            tag={km1?.tag || "KM1"}
            pinsLabel="13-14"
            color="#007d78"
            selected={selectedKey === km1?.key}
            onClick={km1 ? () => pickItem(km1.key) : undefined}
          />
          <polyline points="714,272 714,286 648,286" fill="none" stroke="#d51e26" strokeWidth="1.2" />
          <WireLabel x={648} y={298} text="7" color="#d51e26" />

          <line x1={648} y1={272} x2={648} y2={314} stroke="#d51e26" strokeWidth="1.4" />
          {isReverse ? (
            <>
              <ContactSymbol
                x={648}
                y1={314}
                y2={340}
                nc
                tag={km2.tag}
                pinsLabel="21-22"
                subLabel="互锁"
                color="#b91c1c"
                selected={selectedKey === km2.key}
                onClick={() => km2.x != null && pickItem(km2.key)}
              />
              <line x1={648} y1={340} x2={648} y2={372} stroke="#d51e26" strokeWidth="1.4" />
            </>
          ) : (
            <line x1={648} y1={314} x2={648} y2={372} stroke="#d51e26" strokeWidth="1.4" />
          )}

          <CoilSymbol x={648} y={372} tag={km1?.tag || "KM1"} selected={selectedKey === km1?.key} onClick={km1 ? () => pickItem(km1.key) : undefined} />
          <line x1={648} y1={394} x2={648} y2={454} stroke="#0284c7" strokeWidth="1.4" />
          <ContactMirror
            x={648}
            y={464}
            entries={[
              ["NO", "1-2 / 3-4 / 5-6", "/1.2"],
              ["NO", "13-14 (自锁)", "/1.6"],
              ...(isReverse ? [["NC", "21-22 (互锁)", "/1.7"]] : []),
            ]}
          />

          <polyline points="648,358 748,358 748,372" fill="none" stroke="#d51e26" strokeWidth="1.1" />
          <g style={{ cursor: hl1 ? "pointer" : "default" }} onClick={() => hl1 && pickItem(hl1.key)}>
            {selectedKey === hl1?.key && <circle cx={748} cy={383} r="14" fill="none" stroke="#00beac" strokeWidth="2" />}
            <circle cx={748} cy={383} r="11" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.4" />
            <line x1={740} y1={375} x2={756} y2={391} stroke="#16a34a" strokeWidth="1.2" />
            <line x1={756} y1={375} x2={740} y2={391} stroke="#16a34a" strokeWidth="1.2" />
            <text x={763} y={386} fontSize="8" fontWeight="bold" fill="#16a34a">{hl1?.tag || "HL1"}</text>
          </g>
          <polyline points="748,394 748,454" fill="none" stroke="#0284c7" strokeWidth="1.1" />

          {isReverse && (
            <g>
              <polyline points="648,230 854,230 854,244" fill="none" stroke="#d51e26" strokeWidth="1.4" />
              <ContactSymbol
                x={854}
                y1={244}
                y2={272}
                actuator="push"
                tag={sb3?.tag || "SB3"}
                pinsLabel="13-14"
                subLabel="反启"
                tagSide="left"
                selected={selectedKey === sb3?.key}
                onClick={sb3 ? () => pickItem(sb3.key) : undefined}
              />
              <polyline points="854,236 914,236 914,244" fill="none" stroke="#d51e26" strokeWidth="1.2" />
              <ContactSymbol x={914} y1={244} y2={272} tag={km2.tag} pinsLabel="13-14" color="#007d78" />
              <polyline points="914,272 914,286 854,286" fill="none" stroke="#d51e26" strokeWidth="1.2" />
              <line x1={854} y1={272} x2={854} y2={314} stroke="#d51e26" strokeWidth="1.4" />
              <ContactSymbol
                x={854}
                y1={314}
                y2={340}
                nc
                tag={km1?.tag || "KM1"}
                pinsLabel="21-22"
                subLabel="互锁"
                color="#b91c1c"
                selected={selectedKey === km1?.key}
                onClick={km1 ? () => pickItem(km1.key) : undefined}
              />
              <line x1={854} y1={340} x2={854} y2={372} stroke="#d51e26" strokeWidth="1.4" />
              <CoilSymbol x={854} y={372} tag={km2.tag} selected={selectedKey === km2.key} onClick={() => km2.x != null && pickItem(km2.key)} />
              <line x1={854} y1={394} x2={854} y2={454} stroke="#0284c7" strokeWidth="1.4" />
              <ContactMirror
                x={854}
                y={464}
                entries={[
                  ["NO", "1-2 / 3-4 / 5-6", "/1.3"],
                  ["NO", "13-14 (自锁)", "/1.7"],
                  ["NC", "21-22 (互锁)", "/1.6"],
                ]}
              />
            </g>
          )}
        </EplanFrame>
      );
    }

    // 03 Multi-Branch Control Logic Ladder
    if (page === "ctrl") {
      const branches = contactors.length ? contactors : [{ key: "demo-km", tag: "KM1", model: "控制线圈" }];
      const stepX = Math.min(185, Math.floor((PW - 80) / branches.length));
      return (
        <EplanFrame svgRef={svgRef} zoom={schZoom} p={p} pageNo="3" pageTitle="03 多路控制回路展开图（+24V / 0V · EPLAN 触点镜像）">
          <line x1={MX + 20} y1={68} x2={MX + PW - 68} y2={68} stroke="#1541b5" strokeWidth="1.8" />
          <text x={MX + 8} y={62} fontSize="9.5" fontWeight="bold" fill="#1541b5">+24V</text>
          <EplanArrow x={MX + PW - 68} y={68} label="+24V" xref="2.5" color="#1541b5" />
          <line x1={MX + 20} y1={454} x2={MX + PW - 68} y2={454} stroke="#2563eb" strokeWidth="1.8" />
          <text x={MX + 8} y={448} fontSize="9.5" fontWeight="bold" fill="#2563eb">0V</text>
          <EplanArrow x={MX + PW - 68} y={454} label="0V" xref="2.5" color="#2563eb" />

          {branches.map((km, idx) => {
            const cx = MX + 98 + idx * stepX;
            const fr = thermals[idx];
            const sbStop = stopBtn || buttons[0];
            const sbStart = startBtns[idx] || startBtns[0];
            return (
              <g key={km.key}>
                <line x1={cx} y1={68} x2={cx} y2={110} stroke="#1541b5" strokeWidth="1.4" />
                <ContactSymbol
                  x={cx}
                  y1={110}
                  y2={136}
                  nc
                  actuator="estop"
                  tag={sbStop?.tag || `SB${idx * 2 + 1}`}
                  pinsLabel="11-12"
                  subLabel="停止"
                  selected={selectedKey === sbStop?.key}
                  onClick={sbStop ? () => pickItem(sbStop.key) : undefined}
                />
                <line x1={cx} y1={136} x2={cx} y2={176} stroke="#1541b5" strokeWidth="1.4" />
                <ContactSymbol
                  x={cx}
                  y1={176}
                  y2={204}
                  actuator="push"
                  tag={sbStart?.tag || `SB${idx * 2 + 2}`}
                  pinsLabel="13-14"
                  subLabel="启动"
                  tagSide="left"
                  selected={selectedKey === sbStart?.key}
                  onClick={sbStart ? () => pickItem(sbStart.key) : undefined}
                />
                <polyline points={`${cx},162 ${cx + 58},162 ${cx + 58},176`} fill="none" stroke="#1541b5" strokeWidth="1.2" />
                <ContactSymbol x={cx + 58} y1={176} y2={204} tag={km.tag} pinsLabel="13-14" color="#007d78" />
                <polyline points={`${cx + 58},204 ${cx + 58},220 ${cx},220`} fill="none" stroke="#1541b5" strokeWidth="1.2" />

                <line x1={cx} y1={204} x2={cx} y2={264} stroke="#1541b5" strokeWidth="1.4" />
                <ContactSymbol
                  x={cx}
                  y1={264}
                  y2={290}
                  nc
                  actuator="thermal"
                  tag={fr?.tag || `FR${idx + 1}`}
                  pinsLabel="95-96"
                  color="#b45309"
                  selected={selectedKey === fr?.key}
                  onClick={fr ? () => pickItem(fr.key) : undefined}
                />
                <line x1={cx} y1={290} x2={cx} y2={350} stroke="#1541b5" strokeWidth="1.4" />
                <CoilSymbol
                  x={cx}
                  y={350}
                  tag={km.tag}
                  selected={selectedKey === km.key}
                  onClick={km.x != null ? () => pickItem(km.key) : undefined}
                />
                <line x1={cx} y1={372} x2={cx} y2={454} stroke="#2563eb" strokeWidth="1.4" />

                <ContactMirror
                  x={cx}
                  y={464}
                  entries={[
                    ["NO", "1-2 / 3-4 / 5-6", `/1.${idx + 1}`],
                    ["NO", "13-14 (自锁)", `/3.${idx + 1}`],
                  ]}
                />
              </g>
            );
          })}
        </EplanFrame>
      );
    }

    // 04 PLC Hardware & I/O Channels
    if (page === "plc") {
      const cpu = plcs[0];
      return (
        <EplanFrame svgRef={svgRef} zoom={schZoom} p={p} pageNo="4" pageTitle="04 PLC 硬件与 I/O 通道总览图（绑定实际连线）">
          <line x1={MX + 20} y1={72} x2={MX + PW - 68} y2={72} stroke="#1541b5" strokeWidth="1.6" />
          <EplanArrow x={MX + PW - 68} y={72} label="+24V" xref="2.6" color="#1541b5" />
          <line x1={MX + 20} y1={485} x2={MX + PW - 68} y2={485} stroke="#2563eb" strokeWidth="1.6" />
          <EplanArrow x={MX + PW - 68} y={485} label="0V" xref="2.6" color="#2563eb" />

          {!cpu ? (
            <text x={W / 2} y={280} textAnchor="middle" fontSize="13" fill="#64748b">
              当前工程暂无 PLC 模块
            </text>
          ) : (
            <g>
              <g style={{ cursor: "pointer" }} onClick={() => pickItem(cpu.key)}>
                <rect x={MX + 50} y={195} width={PW - 100} height={150} fill="#f8fafc" stroke={selectedKey === cpu.key ? "#00beac" : "#0f172a"} strokeWidth={selectedKey === cpu.key ? 2.4 : 1.8} />
                <rect x={MX + 54} y={199} width={PW - 108} height={142} fill="none" stroke="#94a3b8" strokeWidth="0.7" />
                <text x={MX + 70} y={266} fontSize="14" fontWeight="bold" fill="#007d78">{cpu.tag} · {cpu.model}</text>
                <text x={MX + 70} y={286} fontSize="10" fill="#475569">{cpu.name}</text>
              </g>

              {Array.from({ length: 8 }, (_, i) => {
                const px = MX + 115 + i * 102;
                const pinName = `I0.${i}`;
                const matchedRoute = routes.find((r) => {
                  const a = byKey.get(r.l.a.key), b = byKey.get(r.l.b.key);
                  return (a?.key === cpu.key && a.pins?.[r.l.a.i]?.[0]?.includes(pinName)) ||
                         (b?.key === cpu.key && b.pins?.[r.l.b.i]?.[0]?.includes(pinName));
                });
                const otherObj = matchedRoute
                  ? byKey.get(matchedRoute.l.a.key === cpu.key ? matchedRoute.l.b.key : matchedRoute.l.a.key)
                  : null;
                return (
                  <g key={"di" + i} style={{ cursor: matchedRoute ? "pointer" : "default" }} onClick={() => matchedRoute && pickLine(matchedRoute.l)}>
                    <line x1={px} y1={72} x2={px} y2={115} stroke="#1541b5" strokeWidth="1.2" />
                    <ContactSymbol x={px} y1={115} y2={140} actuator="push" tag={otherObj?.tag} color="#007d78" />
                    <line x1={px} y1={140} x2={px} y2={195} stroke={matchedRoute ? matchedRoute.color : "#1541b5"} strokeWidth={matchedRoute ? 1.8 : 1.2} />
                    <TerminalCircle x={px} y={168} label={matchedRoute?.l?.wireNo || `X:${i + 1}`} />
                    <text x={px} y={214} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#0f172a">{pinName}</text>
                  </g>
                );
              })}

              {Array.from({ length: 8 }, (_, i) => {
                const px = MX + 115 + i * 102;
                const pinName = `Q0.${i}`;
                const matchedRoute = routes.find((r) => {
                  const a = byKey.get(r.l.a.key), b = byKey.get(r.l.b.key);
                  return (a?.key === cpu.key && a.pins?.[r.l.a.i]?.[0]?.includes(pinName)) ||
                         (b?.key === cpu.key && b.pins?.[r.l.b.i]?.[0]?.includes(pinName));
                });
                const otherObj = matchedRoute
                  ? byKey.get(matchedRoute.l.a.key === cpu.key ? matchedRoute.l.b.key : matchedRoute.l.a.key)
                  : null;
                return (
                  <g key={"do" + i} style={{ cursor: matchedRoute ? "pointer" : "default" }} onClick={() => matchedRoute && pickLine(matchedRoute.l)}>
                    <text x={px} y={336} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#0f172a">{pinName}</text>
                    <line x1={px} y1={345} x2={px} y2={415} stroke={matchedRoute ? matchedRoute.color : "#1541b5"} strokeWidth={matchedRoute ? 1.8 : 1.2} />
                    <TerminalCircle x={px} y={376} label={matchedRoute?.l?.wireNo || `X:${i + 11}`} />
                    <rect x={px - 12} y={415} width="24" height="16" fill="#fff" stroke="#0f172a" strokeWidth="1.3" />
                    <text x={px} y={426} textAnchor="middle" fontSize="7" fill="#0f172a">{otherObj?.tag || `KA${i + 1}`}</text>
                    <line x1={px} y1={431} x2={px} y2={485} stroke="#2563eb" strokeWidth="1.2" />
                  </g>
                );
              })}
            </g>
          )}
        </EplanFrame>
      );
    }

    // 06 Live Layout-Bound Netlist & Block Schematic
    if (page === "layout") {
      const devices = realItems.slice(0, 14);
      const cols = Math.min(7, Math.max(1, Math.ceil(devices.length / 2)));
      const boxW = Math.min(130, Math.floor((PW - 60) / cols) - 12);
      const nodePos = new Map();
      devices.forEach((d, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const bx = MX + 30 + col * (boxW + 14);
        const by = row === 0 ? 70 : 344;
        nodePos.set(d.key, { bx, by, d });
      });

      return (
        <EplanFrame svgRef={svgRef} zoom={schZoom} p={p} pageNo="6" pageTitle="06 柜内元器件与实际接线实时关联图（随布局联动更新）">
          {!devices.length ? (
            <text x={W / 2} y={280} textAnchor="middle" fontSize="13" fill="#64748b">
              请在 2D/分屏视图中添加元器件并连线，本图页将实时映射更新
            </text>
          ) : (
            <>
              {devices.map((d) => {
                const { bx, by } = nodePos.get(d.key);
                const isSel = selectedKey === d.key;
                const bh = 96;
                return (
                  <g key={d.key} style={{ cursor: "pointer" }} onClick={() => pickItem(d.key)}>
                    <rect
                      x={bx}
                      y={by}
                      width={boxW}
                      height={bh}
                      rx="3"
                      fill={d.face === 1 ? "#eff6ff" : "#f8fafc"}
                      stroke={isSel ? "#00beac" : "#0f172a"}
                      strokeWidth={isSel ? 2.2 : 1.3}
                    />
                    <rect x={bx} y={by} width={boxW} height="18" rx="2" fill={d.face === 1 ? "#1d4ed8" : "#007d78"} />
                    <text x={bx + 6} y={by + 12} fontSize="9" fontWeight="bold" fill="#fff">
                      {d.tag} {d.face === 1 ? "[门]" : ""}
                    </text>
                    <text x={bx + 6} y={by + 33} fontSize="7.5" fill="#0f172a">
                      {(d.model || d.name || "").slice(0, 15)}
                    </text>
                    <text x={bx + 6} y={by + 46} fontSize="7" fill="#64748b">
                      {d.cat} · 端子 {d.pins?.length || 0}
                    </text>
                    <text x={bx + 6} y={by + 60} fontSize="6.8" fill="#475569">
                      坐标 ({Math.round(d.x)}, {Math.round(d.y)})
                    </text>
                  </g>
                );
              })}

              {routes.slice(0, 28).map((r, idx) => {
                const pA = nodePos.get(r.l.a.key);
                const pB = nodePos.get(r.l.b.key);
                if (!pA || !pB) return null;
                const startY = pA.by < 200 ? pA.by + 96 : pA.by;
                const endY = pB.by < 200 ? pB.by + 96 : pB.by;
                const x1 = pA.bx + 14 + ((idx * 13) % Math.max(20, boxW - 24));
                const x2 = pB.bx + 14 + (((idx + 3) * 13) % Math.max(20, boxW - 24));
                const midY = 192 + (idx % 12) * 11;
                const isSel = selectedLine === r.l;
                return (
                  <g key={r.l.id || idx} style={{ cursor: "pointer" }} onClick={() => pickLine(r.l)}>
                    <polyline
                      points={`${x1},${startY} ${x1},${midY} ${x2},${midY} ${x2},${endY}`}
                      fill="none"
                      stroke={r.color}
                      strokeWidth={isSel ? 2.6 : 1.3}
                      strokeDasharray={r.crossDoor ? "4 2" : undefined}
                    />
                    <rect x={(x1 + x2) / 2 - 14} y={midY - 5.5} width="28" height="10" rx="2" fill="#fff" stroke={r.color} strokeWidth="0.7" />
                    <text x={(x1 + x2) / 2} y={midY + 2.2} textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#0f172a">
                      {r.l.wireNo || `W${101 + idx}`}
                    </text>
                  </g>
                );
              })}
            </>
          )}
        </EplanFrame>
      );
    }

    // 05 Terminal Strip Diagram
    const rows = [];
    for (const t of terminals) {
      (t.pins || []).forEach(([pinName], idx) => {
        const linked = routes.filter(
          (r) => (r.l.a.key === t.key && r.l.a.i === idx) || (r.l.b.key === t.key && r.l.b.i === idx),
        );
        const r = linked[0];
        const otherEnd = r ? (r.l.a.key === t.key && r.l.a.i === idx ? r.l.b : r.l.a) : null;
        const otherObj = otherEnd ? byKey.get(otherEnd.key) : null;
        const otherPin = otherObj?.pins?.[otherEnd.i]?.[0] || "";
        const wireNo = r ? r.l.wireNo || "-" : "备用";
        rows.push({
          key: `${t.key}:${idx}`,
          termObj: t,
          tag: t.tag,
          pinName,
          wireNo,
          from: otherObj ? `${otherObj.tag}/${otherPin}` : "-",
          role: r ? wireInfo(r.l)[0] : "-",
          color: r ? r.color : "#94a3b8",
          extCable: r ? `EXT-${t.tag}-${pinName}` : "现场预留接线",
          route: r,
        });
      });
    }
    return (
      <div className="sch-body">
        {rows.length ? (
          <table className="term-table">
            <thead>
              <tr>
                <th>端子排位号</th>
                <th>内部来源 (器件/端子)</th>
                <th>线号 / 回路用途</th>
                <th>短接片</th>
                <th>端子号</th>
                <th>外部现场电缆去向</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const prev = rows[i - 1];
                const bridged =
                  prev &&
                  prev.tag === r.tag &&
                  ["+24V", "0V", "PE", "N"].includes(r.wireNo) &&
                  prev.wireNo === r.wireNo;
                return (
                  <tr
                    key={r.key}
                    className={selectedKey === r.termObj.key ? "active" : ""}
                    onClick={() => (r.route ? pickLine(r.route.l) : pickItem(r.termObj.key))}
                  >
                    <td><b>{r.tag}</b></td>
                    <td>{r.from}</td>
                    <td style={{ color: r.color, fontWeight: 600 }}>{r.wireNo} · {r.role}</td>
                    <td>{bridged ? <span className="bridge-tag">●═● 短接</span> : "-"}</td>
                    <td><span className="term-dot">{r.pinName}</span></td>
                    <td>{r.extCable}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p style={{ padding: 20 }}>当前工程暂无端子排。</p>
        )}
      </div>
    );
  };

  return (
    <div className="schematic-wrap">
      <div className="sch-tabs">
        {PAGES.map((t) => (
          <button key={t.id} className={page === t.id ? "on" : ""} onClick={() => setPage(t.id)}>
            {t.label}
          </button>
        ))}
        <span />
        {page === "motor" && (
          <label className="gridchoice" style={{ paddingRight: 8 }}>
            电路模式：
            <select value={circuitMode} onChange={(e) => setCircuitMode(e.target.value)}>
              <option value="auto">自动识别 (起保停/正反转)</option>
              <option value="startstop">标准起保停主控图</option>
              <option value="rev">标准正反转互锁主控图</option>
            </select>
          </label>
        )}
        {page !== "terminal" && (
          <div className="tool-group" style={{ paddingRight: 8 }}>
            <button onClick={() => setSchZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}>-</button>
            <button onClick={() => setSchZoom(1)}>{Math.round(schZoom * 100)}%</button>
            <button onClick={() => setSchZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))}>+</button>
            <button
              className="opt-apply"
              onClick={() => {
                if (!svgRef.current) return;
                const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + svgRef.current.outerHTML;
                downloadText(`${p.name}_原理图_P${page}.svg`, xml, "image/svg+xml;charset=utf-8");
              }}
            >
              导出 SVG
            </button>
          </div>
        )}
      </div>
      <div className="sch-body">{renderPage()}</div>
    </div>
  );
}

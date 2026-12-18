import React from "react";

// A3 Landscape 420mm x 297mm exact ratio (1188 x 840)
export const SCH_W = 1188;
export const SCH_H = 840;
export const SCH_MX = 46;
export const SCH_MY = 30;
export const SCH_PW = SCH_W - SCH_MX - 16;
export const SCH_PH = SCH_H - 72;

export function A3EplanFrame({
  p,
  sheetNo,
  totalPages,
  pageCode,
  pageTitle,
  funcDesc,
  svgRef,
  zoom = 1,
  children,
}) {
  const cols = [1, 2, 3, 4, 5, 6, 7, 8];
  const rows = ["A", "B", "C", "D", "E", "F"];
  const colW = SCH_PW / cols.length;
  const rowH = (SCH_PH - SCH_MY) / rows.length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${SCH_W} ${SCH_H}`}
      className="sch-svg"
      style={{
        width: `${Math.round(zoom * 100)}%`,
        minWidth: zoom > 1 ? `${Math.round(SCH_W * zoom)}px` : undefined,
      }}
    >
      <rect x="0" y="0" width={SCH_W} height={SCH_H} fill="#ffffff" />
      <rect x="10" y="10" width={SCH_W - 20} height={SCH_H - 20} fill="none" stroke="#0f172a" strokeWidth="1.6" />
      <rect x={SCH_MX} y={SCH_MY} width={SCH_PW} height={SCH_PH - SCH_MY} fill="none" stroke="#0f172a" strokeWidth="1.15" />

      {cols.map((c, i) => {
        const x = SCH_MX + i * colW;
        return (
          <g key={c}>
            <line x1={x} y1="10" x2={x} y2={SCH_MY} stroke="#334155" strokeWidth="0.9" />
            <line x1={x} y1={SCH_MY} x2={x} y2={SCH_PH} stroke="#cbd5e1" strokeWidth="0.45" strokeDasharray="3 4" />
            <text x={x + colW / 2} y="24" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#1e293b">
              {c}
            </text>
          </g>
        );
      })}

      {rows.map((r, i) => {
        const y = SCH_MY + i * rowH;
        return (
          <g key={r}>
            <line x1="10" y1={y} x2={SCH_MX} y2={y} stroke="#334155" strokeWidth="0.9" />
            <line x1={SCH_MX} y1={y} x2={SCH_MX + SCH_PW} y2={y} stroke="#cbd5e1" strokeWidth="0.45" strokeDasharray="3 4" />
            <text x="28" y={y + rowH / 2 + 3.5} textAnchor="middle" fontSize="10.5" fontWeight="bold" fill="#1e293b">
              {r}
            </text>
          </g>
        );
      })}

      {children}

      {funcDesc && (
        <g transform={`translate(${SCH_MX + 8}, ${SCH_PH - 26})`}>
          <rect x="0" y="0" width={SCH_PW - 16} height="22" rx="3" fill="#f0fdfa" stroke="#99f6e4" strokeWidth="0.85" />
          <text x="9" y="14.5" fontSize="8.4" fill="#0f766e" fontWeight="bold">
            功能说明：{funcDesc.length > 108 ? funcDesc.slice(0, 108) + "..." : funcDesc}
          </text>
        </g>
      )}

      <g transform={`translate(${SCH_MX}, ${SCH_PH + 2})`}>
        <rect x="0" y="0" width={SCH_PW} height="48" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.15" />
        <line x1="0" y1="24" x2={SCH_PW} y2="24" stroke="#64748b" strokeWidth="0.65" />
        <line x1="250" y1="0" x2="250" y2="48" stroke="#0f172a" strokeWidth="0.95" />
        <line x1="630" y1="0" x2="630" y2="48" stroke="#0f172a" strokeWidth="0.95" />
        <line x1="860" y1="0" x2="860" y2="48" stroke="#0f172a" strokeWidth="0.95" />
        <line x1="990" y1="0" x2="990" y2="48" stroke="#0f172a" strokeWidth="0.95" />

        <text x="10" y="15" fontSize="8" fill="#64748b">工程项目 / PROJECT</text>
        <text x="10" y="40" fontSize="11.5" fontWeight="bold" fill="#0f172a">{p?.name || "控制柜工程"}</text>

        <text x="262" y="15" fontSize="8" fill="#64748b">图纸名称 / PAGE DESCRIPTION</text>
        <text x="262" y="40" fontSize="11" fontWeight="bold" fill="#0d9488">{pageTitle}</text>

        <text x="642" y="15" fontSize="8" fill="#64748b">柜体规格：{(p?.width || 800)}×{(p?.height || 1800)}×{(p?.depth || 600)} mm</text>
        <text x="642" y="40" fontSize="9.2" fill="#0f172a">标准：GB/T 4728 · GB/T 5094 · GB 14048</text>

        <text x="872" y="15" fontSize="8" fill="#64748b">设计：PanelMind</text>
        <text x="872" y="40" fontSize="9.5" fill="#0f172a">日期：{today}</text>

        <text x="1002" y="15" fontSize="8" fill="#64748b">页标识：{pageCode}</text>
        <text x="1002" y="40" fontSize="11" fontWeight="bold" fill="#0f172a">第 {sheetNo} / {totalPages} 页</text>
      </g>
    </svg>
  );
}

export function EplanArrow({ x, y, dir = "right", label, xref, color = "#0f172a", onClick }) {
  const s = dir === "left" ? -1 : 1;
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      <polygon points={`${x},${y - 4.2} ${x + s * 9},${y} ${x},${y + 4.2}`} fill={color} />
      <text x={x + s * 12} y={y + 3} textAnchor={dir === "left" ? "end" : "start"} fontSize="8.2" fontWeight="bold" fill={color}>
        {label} {xref ? `/${xref}` : ""}
      </text>
    </g>
  );
}

export function WireLabel({ x, y, text, color = "#0f172a" }) {
  const w = Math.max(22, String(text || "").length * 5.4 + 8);
  return (
    <g>
      <rect x={x - w / 2} y={y - 6} width={w} height="12" rx="2" fill="#ffffff" stroke={color} strokeWidth="0.75" />
      <text x={x} y={y + 2.5} textAnchor="middle" fontSize="7" fontWeight="bold" fill={color}>
        {text}
      </text>
    </g>
  );
}

export function PotentialMarker({ x, y, name, color = "#0d9488" }) {
  return (
    <g>
      <polygon points={`${x},${y - 5.5} ${x + 5.5},${y} ${x},${y + 5.5} ${x - 5.5},${y}`} fill="#ffffff" stroke={color} strokeWidth="1.4" />
      <text x={x + 9} y={y + 3} fontSize="7.2" fontWeight="bold" fill={color}>◆ {name}</text>
    </g>
  );
}

export function JunctionDot({ x, y, color = "#0f172a" }) {
  return <circle cx={x} cy={y} r="2.8" fill={color} />;
}

export function PeGroundSymbol({ x, y, label = "PE" }) {
  return (
    <g>
      <line x1={x} y1={y - 10} x2={x} y2={y} stroke="#008545" strokeWidth="1.5" />
      <line x1={x - 9} y1={y} x2={x + 9} y2={y} stroke="#008545" strokeWidth="1.7" />
      <line x1={x - 5.5} y1={y + 4} x2={x + 5.5} y2={y + 4} stroke="#008545" strokeWidth="1.5" />
      <line x1={x - 2.5} y1={y + 8} x2={x + 2.5} y2={y + 8} stroke="#008545" strokeWidth="1.3" />
      {label && <text x={x + 12} y={y + 3} fontSize="7.5" fontWeight="bold" fill="#008545">{label}</text>}
    </g>
  );
}

export function ContactSymbol({ x, y, kind = "contact_no", tag, pins = "", note, selected, onClick }) {
  const isNC = kind === "contact_nc" || kind === "button_nc" || kind === "thermal_nc";
  const isBtn = kind === "button_nc" || kind === "button_no";
  const isThermal = kind === "thermal_nc" || kind === "thermal_no";
  const isPlc = kind === "plc_out";
  const isTerm = kind === "terminal" || kind === "supply";
  const pArr = String(pins || "").split("-");

  if (isPlc || isTerm) {
    return (
      <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
        <rect
          x={x - 26}
          y={y + 6}
          width="52"
          height="26"
          rx="3"
          fill={isPlc ? "#ecfeff" : "#f8fafc"}
          stroke={selected ? "#00beac" : isPlc ? "#0369a1" : "#475569"}
          strokeWidth={selected ? 2 : 1.3}
        />
        <line x1={x} y1={y} x2={x} y2={y + 6} stroke="#0f172a" strokeWidth="1.3" />
        <line x1={x} y1={y + 32} x2={x} y2={y + 40} stroke="#0f172a" strokeWidth="1.3" />
        <text x={x} y={y + 18} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#0f172a">
          {tag}
        </text>
        <text x={x} y={y + 28} textAnchor="middle" fontSize="6.8" fill="#0369a1">
          {pins || note || ""}
        </text>
      </g>
    );
  }

  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 18} y={y - 2} width="54" height="44" fill="none" stroke="#00beac" strokeWidth="1.8" />}
      <line x1={x} y1={y} x2={x} y2={y + 11} stroke="#0f172a" strokeWidth="1.5" />
      {isNC ? (
        <>
          <line x1={x} y1={y + 11} x2={x + 6} y2={y + 11} stroke="#0f172a" strokeWidth="1.4" />
          <line x1={x + 7} y1={y + 10} x2={x} y2={y + 28} stroke="#0f172a" strokeWidth="1.7" />
        </>
      ) : (
        <line x1={x - 7} y1={y + 12} x2={x} y2={y + 28} stroke="#0f172a" strokeWidth="1.7" />
      )}
      <line x1={x} y1={y + 28} x2={x} y2={y + 40} stroke="#0f172a" strokeWidth="1.5" />

      {isBtn && (
        <>
          <line x1={x - 12} y1={y + 20} x2={x + 2} y2={y + 20} stroke={isNC ? "#dc2626" : "#059669"} strokeWidth="1" strokeDasharray="2 1.5" />
          <polyline
            points={`${x - 15},${y + 14} ${x - 12},${y + 14} ${x - 12},${y + 26} ${x - 15},${y + 26}`}
            fill="none"
            stroke={isNC ? "#dc2626" : "#059669"}
            strokeWidth="1.3"
          />
        </>
      )}
      {isThermal && (
        <polyline
          points={`${x - 15},${y + 14} ${x - 10},${y + 14} ${x - 10},${y + 20} ${x - 14},${y + 20} ${x - 14},${y + 26} ${x - 9},${y + 26}`}
          fill="none"
          stroke="#b45309"
          strokeWidth="1.15"
        />
      )}

      {pArr[0] && <text x={x + 6} y={y + 9} fontSize="7" fill="#64748b">{pArr[0]}</text>}
      {pArr[1] && <text x={x + 6} y={y + 38} fontSize="7" fill="#64748b">{pArr[1]}</text>}
      <text x={x + 11} y={y + 22} fontSize="8.5" fontWeight="bold" fill={isNC ? "#b45309" : "#0f172a"}>{tag}</text>
      {note && <text x={x + 11} y={y + 31} fontSize="6.5" fill="#0369a1">{note}</text>}
    </g>
  );
}

export function ContactMirror({ x, y, entries }) {
  return (
    <g transform={`translate(${x - 40}, ${y})`}>
      <rect x="0" y="0" width="84" height={entries.length * 15 + 5} fill="#f8fafc" stroke="#64748b" strokeWidth="0.75" />
      {entries.map(([type, pins, loc], idx) => {
        const ry = 11 + idx * 15;
        return (
          <g key={idx}>
            {idx > 0 && <line x1="0" y1={ry - 8.5} x2="84" y2={ry - 8.5} stroke="#cbd5e1" strokeWidth="0.5" />}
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
            <text x="21" y={ry + 2.5} fontSize="6.6" fill="#0f172a">{pins}</text>
            <text x="80" y={ry + 2.5} textAnchor="end" fontSize="6.6" fontWeight="bold" fill="#0369a1">{loc}</text>
          </g>
        );
      })}
    </g>
  );
}

export function BreakerSymbol({ x, y, poles = 3, tag, model, pinInLabels = ["1", "3", "5"], pinOutLabels = ["2", "4", "6"], selected, onClick }) {
  const dx = 26;
  const h = 50;
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 18} y={y - 6} width={poles * dx + 16} height={h + 12} fill="none" stroke="#00beac" strokeWidth="2.2" />}
      {Array.from({ length: poles }, (_, i) => {
        const px = x + i * dx;
        return (
          <g key={i}>
            <line x1={px} y1={y} x2={px} y2={y + 13} stroke="#0f172a" strokeWidth="1.6" />
            <line x1={px - 2.8} y1={y + 10.2} x2={px + 2.8} y2={y + 15.8} stroke="#0f172a" strokeWidth="1.25" />
            <line x1={px + 2.8} y1={y + 10.2} x2={px - 2.8} y2={y + 15.8} stroke="#0f172a" strokeWidth="1.25" />
            <line x1={px - 7} y1={y + 14} x2={px} y2={y + 34} stroke="#0f172a" strokeWidth="1.8" />
            <line x1={px} y1={y + 34} x2={px} y2={y + h} stroke="#0f172a" strokeWidth="1.6" />
            <text x={px + 4} y={y + 9} fontSize="7" fill="#64748b">{pinInLabels[i] || i * 2 + 1}</text>
            <text x={px + 4} y={y + h - 2} fontSize="7" fill="#64748b">{pinOutLabels[i] || i * 2 + 2}</text>
          </g>
        );
      })}
      <line x1={x - 10} y1={y + 24} x2={x + (poles - 1) * dx - 3} y2={y + 24} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 2.5" />
      <text x={x - 14} y={y + 22} textAnchor="end" fontSize="10" fontWeight="bold" fill="#b91c1c">{tag}</text>
      <text x={x - 14} y={y + 34} textAnchor="end" fontSize="7.2" fill="#475569">{(model || "").slice(0, 14)}</text>
    </g>
  );
}

export function ContactorContacts({ x, y, tag, model, pinInLabels = ["1/L1", "3/L2", "5/L3"], pinOutLabels = ["2/T1", "4/T2", "6/T3"], selected, onClick }) {
  const dx = 26;
  const h = 46;
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 16} y={y - 4} width={3 * dx + 14} height={h + 8} fill="none" stroke="#00beac" strokeWidth="2.2" />}
      {[0, 1, 2].map((i) => {
        const px = x + i * dx;
        return (
          <g key={i}>
            <line x1={px} y1={y} x2={px} y2={y + 11} stroke="#0f172a" strokeWidth="1.6" />
            <path d={`M ${px - 3} ${y + 13.5} A 3 3 0 0 1 ${px + 3} ${y + 13.5}`} fill="none" stroke="#0f172a" strokeWidth="1.3" />
            <line x1={px - 7} y1={y + 14} x2={px} y2={y + 33} stroke="#0f172a" strokeWidth="1.8" />
            <line x1={px} y1={y + 33} x2={px} y2={y + h} stroke="#0f172a" strokeWidth="1.6" />
            <text x={px + 4} y={y + 9} fontSize="6.8" fill="#64748b">{pinInLabels[i]}</text>
            <text x={px + 4} y={y + h - 2} fontSize="6.8" fill="#64748b">{pinOutLabels[i]}</text>
          </g>
        );
      })}
      <line x1={x - 4} y1={y + 23} x2={x + 2 * dx - 3} y2={y + 23} stroke="#0f172a" strokeWidth="1" strokeDasharray="3 2.5" />
      <text x={x - 10} y={y + 20} textAnchor="end" fontSize="10" fontWeight="bold" fill="#0d9488">{tag}</text>
      <text x={x - 10} y={y + 31} textAnchor="end" fontSize="7.2" fill="#475569">{(model || "").slice(0, 13)}</text>
    </g>
  );
}

export function ThermalRelaySymbol({ x, y, tag, model, selected, onClick }) {
  const dx = 26;
  const h = 42;
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 16} y={y - 4} width={3 * dx + 14} height={h + 8} fill="none" stroke="#00beac" strokeWidth="2.2" />}
      {[0, 1, 2].map((i) => {
        const px = x + i * dx;
        return (
          <polyline
            key={i}
            points={`${px},${y} ${px},${y + 13} ${px - 6.5},${y + 13} ${px - 6.5},${y + 27} ${px},${y + 27} ${px},${y + h}`}
            fill="none"
            stroke="#0f172a"
            strokeWidth="1.6"
          />
        );
      })}
      <text x={x - 10} y={y + 20} textAnchor="end" fontSize="10" fontWeight="bold" fill="#b45309">{tag}</text>
      <text x={x - 10} y={y + 31} textAnchor="end" fontSize="7.2" fill="#475569">{(model || "").slice(0, 12)}</text>
    </g>
  );
}

export function DriveBoxSymbol({ x, y, tag, model, kind = "vfd", selected, onClick }) {
  const w = 104;
  const h = 92;
  const isVfd = kind === "vfd";
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      <rect
        x={x - 18}
        y={y}
        width={w}
        height={h}
        rx="3"
        fill="#f8fafc"
        stroke={selected ? "#00beac" : "#0f172a"}
        strokeWidth={selected ? 2.2 : 1.5}
      />
      <rect x={x - 18} y={y} width={w} height="17" fill={isVfd ? "#0369a1" : "#7c3aed"} />
      <text x={x - 12} y={y + 12} fontSize="8.5" fontWeight="bold" fill="#fff">
        {tag} · {isVfd ? "变频器 U" : "软启动 ATS"}
      </text>
      <text x={x + 34} y={y + 36} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">
        {isVfd ? "AC / DC / AC" : "SCR 内置旁路"}
      </text>
      <text x={x + 34} y={y + 52} textAnchor="middle" fontSize="7.5" fill="#475569">
        {(model || (isVfd ? "ATV320" : "ATS22")).slice(0, 16)}
      </text>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <text x={x + i * 26} y={y + 26} textAnchor="middle" fontSize="6.5" fill="#64748b">
            {isVfd ? ["L1/R", "L2/S", "L3/T"][i] : ["1/L1", "3/L2", "5/L3"][i]}
          </text>
          <text x={x + i * 26} y={y + h - 4} textAnchor="middle" fontSize="6.5" fill="#0f172a">
            {isVfd ? ["U/T1", "V/T2", "W/T3"][i] : ["2/T1", "4/T2", "6/T3"][i]}
          </text>
        </g>
      ))}
    </g>
  );
}

export function CoilSymbol({ x, y, tag, a1Pin = "A1", a2Pin = "A2", cat = "接触器", selected, onClick }) {
  const isLamp = cat === "指示灯" || cat === "蜂鸣器";
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      {selected && <rect x={x - 20} y={y - 4} width="40" height="32" fill="none" stroke="#00beac" strokeWidth="2.2" />}
      {isLamp ? (
        <>
          <circle cx={x} cy={y + 12} r="13" fill="#ecfdf5" stroke="#059669" strokeWidth="1.6" />
          <line x1={x - 9} y1={y + 3} x2={x + 9} y2={y + 21} stroke="#059669" strokeWidth="1.2" />
          <line x1={x + 9} y1={y + 3} x2={x - 9} y2={y + 21} stroke="#059669" strokeWidth="1.2" />
        </>
      ) : (
        <rect x={x - 16} y={y} width="32" height="24" fill="#ffffff" stroke="#0f172a" strokeWidth="1.6" />
      )}
      <text x={x - 19} y={y - 2} textAnchor="end" fontSize="7" fill="#64748b">{a1Pin}</text>
      <text x={x - 19} y={y + 30} textAnchor="end" fontSize="7" fill="#64748b">{a2Pin}</text>
      <text x={x + 20} y={y + 14} fontSize="10" fontWeight="bold" fill="#0d9488">{tag}</text>
    </g>
  );
}

export function SwitchPowerSupplySymbol({ x, y, w = 160, h = 88, tag = "PS1", model = "HDR-60-24", selected, onClick }) {
  return (
    <g style={{ cursor: onClick ? "pointer" : "default" }} onClick={onClick}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="4"
        fill="#f8fafc"
        stroke={selected ? "#00beac" : "#0f172a"}
        strokeWidth={selected ? 2.2 : 1.5}
      />
      <rect x={x} y={y} width={w} height="18" fill="#0f766e" />
      <text x={x + 7} y={y + 13} fontSize="8.8" fontWeight="bold" fill="#fff">{tag} · {(model || "").slice(0, 14)}</text>
      <line x1={x + 18} y1={y + h - 8} x2={x + w - 18} y2={y + 25} stroke="#94a3b8" strokeWidth="0.9" strokeDasharray="3 2" />
      <text x={x + 12} y={y + 35} fontSize="7.4" fill="#0f172a">AC 220V ~</text>
      <text x={x + w - 10} y={y + h - 14} textAnchor="end" fontSize="7.4" fontWeight="bold" fill="#1541b5">DC 24V ⎓</text>
    </g>
  );
}

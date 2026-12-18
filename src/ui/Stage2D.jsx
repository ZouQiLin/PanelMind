import React, { memo, useMemo } from "react";
import Front, { Photo } from "./face";
import { getPartCutout } from "../core/engineering";

const rails = (o) => o?.kind === "rail" || o?.kind === "duct";
const round = (n) => Math.round(n * 10) / 10;
const PIN_PITCH_CACHE = new WeakMap();

function getMinPinPitch(pins) {
  if (!pins || pins.length < 2) return 99;
  let cached = PIN_PITCH_CACHE.get(pins);
  if (cached !== undefined) return cached;
  let minPitch = 99;
  for (let a = 0; a < pins.length; a++) {
    for (let b = a + 1; b < pins.length; b++) {
      const d = Math.hypot(pins[a][1] - pins[b][1], pins[a][2] - pins[b][2]);
      if (d > 0.1 && d < minPitch) minPitch = d;
    }
  }
  PIN_PITCH_CACHE.set(pins, minPitch);
  return minPitch;
}

export const StageItemsLayer = memo(function StageItemsLayer({
  elements,
  selectedKey,
  multiSet,
  layoutWarn,
  showRail,
  showDuct,
  showTag,
  outline,
  onItemDown,
  onItemHover,
  onItemLeave,
  onItemDblClick,
}) {
  const sorted = useMemo(
    () =>
      elements
        .filter((o) => (o.kind === "rail" ? showRail : o.kind === "duct" ? showDuct : true))
        .sort((a, b) => Number(rails(b)) - Number(rails(a))),
    [elements, showRail, showDuct],
  );
  return sorted.map((o) => (
    <div
      key={o.key}
      className={
        "item " +
        o.kind +
        (o.key === selectedKey || multiSet.has(o.key) ? " selected" : "") +
        (layoutWarn.overlapKeys.has(o.key) ? " item-overlap" : "") +
        (!layoutWarn.overlapKeys.has(o.key) && layoutWarn.tightKeys.has(o.key) ? " item-tight-duct" : "") +
        (o.h > o.w && rails(o) ? " vertical" : "") +
        (o.kind === "duct" && o.ductType && o.ductType !== "mixed" ? " duct-" + o.ductType : "")
      }
      title={
        o.kind === "duct"
          ? `${o.tag} (${o.ductType === "power" ? "强电槽" : o.ductType === "signal" ? "弱电槽" : "混合槽"})`
          : undefined
      }
      style={{ left: o.x, top: o.y, width: o.w, height: o.h }}
      onPointerDown={(e) => onItemDown(e, o)}
      onPointerEnter={onItemHover ? () => !rails(o) && onItemHover(o.key) : undefined}
      onPointerLeave={onItemLeave ? () => !rails(o) && onItemLeave(o.key) : undefined}
      onDoubleClick={(e) => onItemDblClick(e, o)}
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
          {showTag && (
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
  ));
});

export const StageWiresLayer = memo(function StageWiresLayer({
  W,
  H,
  face,
  routes,
  doorGround,
  byKeyMap,
  selectedLine,
  activeNetWireNo,
  isWireMode,
  zoomShowTags,
  rubberLineRef,
  onPickWire,
  wireInfo,
}) {
  const xy = (a) => {
    const o = byKeyMap.get(a.key);
    const t = o.pins[a.i];
    return [o.x + t[1], o.y + o.h - t[2]];
  };

  const crossHinge = useMemo(() => routes.find((r) => r.crossDoor), [routes]);
  const visibleRoutes = useMemo(
    () => routes.filter((r) => (r.crossDoor ? face === 0 || face === 1 : r.face === face)),
    [routes, face],
  );
  const hingeYVal = crossHinge?.hingeY;
  const hx = face === 1 ? 26 : 18;

  return (
    <svg width={W} height={H}>
      {hingeYVal != null && (face === 0 || face === 1) && (
        <g style={{ pointerEvents: "none" }}>
          <circle cx={hx} cy={hingeYVal} r="6.5" fill="#1e293b" stroke="#0d9488" strokeWidth="1.6" />
          <circle cx={hx} cy={hingeYVal} r="2.6" fill="#2dd4bf" />
          <text
            x={hx + 9}
            y={hingeYVal + 3}
            style={{
              paintOrder: "stroke",
              stroke: "white",
              strokeWidth: 2.4,
              fontSize: 7.5,
              fontWeight: 700,
              fill: "#0f766e",
            }}
          >
            护套管汇线口
          </text>
        </g>
      )}
      {doorGround && (face === 0 || face === 1) && (
        <g style={{ pointerEvents: "none" }}>
          <line
            x1={face === 1 ? 22 : 16}
            y1={Math.round(H * 0.86)}
            x2={face === 1 ? 8 : 6}
            y2={Math.round(H * 0.86)}
            stroke="#008545"
            strokeWidth="2.4"
          />
          <line
            x1={face === 1 ? 22 : 16}
            y1={Math.round(H * 0.86)}
            x2={face === 1 ? 8 : 6}
            y2={Math.round(H * 0.86)}
            stroke="#ffdf30"
            strokeWidth="2.4"
            strokeDasharray="3 3"
          />
          <circle cx={face === 1 ? 22 : 16} cy={Math.round(H * 0.86)} r="2.8" fill="#d97706" stroke="#fff" strokeWidth="0.7" />
          <text
            x={(face === 1 ? 22 : 16) + 6}
            y={Math.round(H * 0.86) + 2.5}
            style={{
              paintOrder: "stroke",
              stroke: "white",
              strokeWidth: 2.2,
              fontSize: 7,
              fontWeight: 700,
              fill: "#008545",
            }}
          >
            ⏚ 门跨接地线(PE)
          </text>
        </g>
      )}
      {visibleRoutes.map(({ l, path, doorPath, crossDoor, hingeY, color, title }) => {
        const dPath =
          face === 1 && crossDoor
            ? doorPath ||
              (path
                ? (() => {
                    const end = byKeyMap.get(l.a.key)?.face === 1 ? l.a : l.b;
                    const o = byKeyMap.get(end.key);
                    const pin = o?.pins?.[end.i] || ["", o.w / 2, o.h / 2];
                    const dx = o.x + pin[1];
                    const dy = o.y + o.h - pin[2];
                    return [
                      [26, dy],
                      [dx, dy],
                    ];
                  })()
                : null)
            : path;
        const isSelWire = selectedLine === l;
        const isSameNet = !isSelWire && activeNetWireNo && l.wireNo === activeNetWireNo;
        const showWireTag = Boolean(l.wireNo && (isSelWire || isSameNet || isWireMode || zoomShowTags));
        const labelPt = dPath && dPath.length >= 2 ? dPath[Math.floor(dPath.length / 2)] : null;
        return dPath ? (
          <g key={l.id}>
            <path
              key={l.id}
              d={"M" + dPath.map((v) => v.join(",")).join(" L")}
              stroke={color}
              style={
                isSelWire
                  ? { filter: "drop-shadow(0 0 3px #ff9800)" }
                  : isSameNet
                    ? { filter: "drop-shadow(0 0 2px #0ea5e9)" }
                    : undefined
              }
              strokeWidth={isSelWire ? 3.8 : isSameNet ? 3.1 : 2.3}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
              onPointerDown={(ev) => onPickWire(ev, l)}
            >
              <title>
                {`${l.wireNo || ""} · ` + title + " · " + wireInfo(l).slice(0, 2).join(" · ")}
              </title>
            </path>
            {showWireTag && labelPt && (
              <text
                x={labelPt[0]}
                y={labelPt[1] - 3}
                textAnchor="middle"
                style={{
                  pointerEvents: "none",
                  paintOrder: "stroke",
                  stroke: "white",
                  strokeWidth: 2.4,
                  fontSize: 7.5,
                  fontWeight: 700,
                  fill: color,
                }}
              >
                {l.wireNo}
              </text>
            )}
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
        ) : crossDoor ? (
          (() => {
            const localEnd = byKeyMap.get(l.a.key)?.face === face ? l.a : l.b;
            const otherEnd = localEnd === l.a ? l.b : l.a;
            const otherObj = byKeyMap.get(otherEnd.key);
            const otherPin = otherObj?.pins?.[otherEnd.i]?.[0] || "";
            const [lx, ly] = xy(localEnd);
            const hingeX = face === 1 ? 26 : 18;
            const hy = hingeY ?? ly;
            const midX = round((hingeX + lx) / 2);
            const previewPath = `M${hingeX},${hy} L${hingeX},${ly} L${lx},${ly}`;
            return (
              <g key={l.id}>
                <path
                  d={previewPath}
                  stroke={color}
                  strokeWidth={isSelWire ? 3.4 : isSameNet ? 2.8 : 2.1}
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                  fill="none"
                  style={{ pointerEvents: "stroke", cursor: "pointer", opacity: 0.92 }}
                  onPointerDown={(ev) => onPickWire(ev, l)}
                >
                  <title>{`${l.wireNo || ""} · 跨门连线 ↔ ${otherObj?.tag}/${otherPin}（布置线槽后自动穿管入槽）`}</title>
                </path>
                <text
                  x={midX}
                  y={ly - 4}
                  textAnchor="middle"
                  style={{
                    pointerEvents: "none",
                    paintOrder: "stroke",
                    stroke: "white",
                    strokeWidth: 2.3,
                    fontSize: 7.4,
                    fontWeight: 700,
                    fill: color,
                  }}
                >
                  {`${l.wireNo ? l.wireNo + " " : ""}跨门↔${otherObj?.tag}/${otherPin}`}
                </text>
                <circle cx={hingeX} cy={ly} r={3.5} stroke="#0d9488" strokeWidth={1.6} fill="#ffffff" style={{ pointerEvents: "none" }} />
                <circle cx={lx} cy={ly} r={3.5} stroke="#ea580c" strokeWidth={1.6} fill="#ffffff" style={{ pointerEvents: "none" }} />
              </g>
            );
          })()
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
                  strokeWidth={isSelWire ? 3.4 : isSameNet ? 2.8 : 2.1}
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                  fill="none"
                  style={{ pointerEvents: "stroke", cursor: "pointer", opacity: 0.88 }}
                  onPointerDown={(ev) => onPickWire(ev, l)}
                >
                  <title>{`${l.wireNo || ""} · ` + title + "（未入槽直连，布置或靠近线槽后自动入槽）"}</title>
                </path>
                {showWireTag && (
                  <text
                    x={(x1 + x2) / 2}
                    y={midY - 3}
                    textAnchor="middle"
                    style={{
                      pointerEvents: "none",
                      paintOrder: "stroke",
                      stroke: "white",
                      strokeWidth: 2.2,
                      fontSize: 7.2,
                      fontWeight: 700,
                      fill: color,
                    }}
                  >
                    {l.wireNo}
                  </text>
                )}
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
      <line
        ref={rubberLineRef}
        strokeWidth="2.2"
        strokeDasharray="4 3"
        style={{ display: "none", pointerEvents: "none" }}
      />
    </svg>
  );
});

export const StageDimsLayer = memo(function StageDimsLayer({
  W,
  H,
  face = 0,
  elements,
  rulers = [],
  draftRuler = null,
  onEditDim,
  onDeleteRuler,
}) {
  const dimLines = useMemo(() => {
    const rails0 = elements.filter((o) => o.kind === "rail").sort((a, b) => a.y - b.y);
    const hDucts = elements.filter((o) => o.kind === "duct" && o.w > o.h).sort((a, b) => a.y - b.y);
    const vDucts = elements.filter((o) => o.kind === "duct" && o.h >= o.w).sort((a, b) => a.x - b.x);
    const out = [];
    rails0.forEach((r, idx) => {
      const above = hDucts
        .filter((d) => d.y + d.h <= r.y + 1 && Math.min(r.x + r.w, d.x + d.w) > Math.max(r.x, d.x))
        .sort((a, b) => b.y - a.y)[0];
      if (above) {
        const y1 = above.y + above.h;
        const gap = round(r.y - y1);
        if (gap >= 2) {
          out.push({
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
          out.push({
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
        out.push({
          key: `rr-${idx}`,
          type: "rr",
          r1Key: r.key,
          r2Key: nr.key,
          value: pitch,
          x1: -16,
          y1: cy1,
          x2: -16,
          y2: cy2,
          label: `轨距 ${pitch}`,
          warn: false,
          subtle: true,
        });
      }
    });
    if (rails0.length) {
      const cy0 = round(rails0[0].y + rails0[0].h / 2);
      out.push({
        key: "r0-top",
        type: "r0",
        value: cy0,
        x1: -16,
        y1: 0,
        x2: -16,
        y2: cy0,
        label: `R1 ${cy0}`,
        subtle: true,
        readOnly: true,
      });
    }
    if (vDucts.length) {
      const ld = vDucts[0];
      if (ld.x >= 4) {
        out.push({ key: "ml", type: "ml", ductKey: ld.key, value: round(ld.x), x1: 0, y1: ld.y + 40, x2: ld.x, y2: ld.y + 40, label: `边${round(ld.x)}`, horiz: true });
      }
      const rd = vDucts[vDucts.length - 1];
      const rGap = round(W - (rd.x + rd.w));
      if (rGap >= 4) {
        out.push({ key: "mr", type: "mr", ductKey: rd.key, value: rGap, x1: rd.x + rd.w, y1: rd.y + 40, x2: W, y2: rd.y + 40, label: `边${rGap}`, horiz: true });
      }
    }
    if (hDucts.length && hDucts[0].y >= 4) {
      const td = hDucts[0];
      out.push({ key: "mt", type: "mt", ductKey: td.key, value: round(td.y), x1: td.x + td.w * 0.5, y1: 0, x2: td.x + td.w * 0.5, y2: td.y, label: `顶${round(td.y)}` });
    }
    return out;
  }, [elements, W, H]);

  const doorCutouts = useMemo(() => {
    if (face !== 1) return [];
    const list = [];
    for (const o of elements) {
      if (rails(o)) continue;
      const cut = getPartCutout(o);
      if (!cut) continue;
      const cx = round(o.x + o.w / 2);
      const cy = round(o.y + o.h / 2);
      list.push({
        key: o.key,
        tag: o.tag,
        cx,
        cy,
        cut,
        label: cut.shape === "circle" ? `${o.tag} Ø${cut.dia}` : `${o.tag} ${cut.w}×${cut.h}`,
        coord: `X=${cx} Y=${cy}`,
      });
    }
    return list;
  }, [elements, face]);

  const activeRulers = useMemo(() => {
    const arr = (rulers || []).filter((r) => (r.face ?? 0) === face);
    return draftRuler ? [...arr, { ...draftRuler, id: "__draft__", isDraft: true }] : arr;
  }, [rulers, draftRuler, face]);

  return (
    <svg width={W} height={H} style={{ pointerEvents: "none", zIndex: 4, overflow: "visible" }}>
      {/* Overall Board / Door Outer Dimension Chain */}
      <g opacity="0.9">
        {/* Top overall width */}
        <line x1={0} y1={-16} x2={W} y2={-16} stroke="#334155" strokeWidth="0.9" />
        <line x1={0} y1={-20} x2={0} y2={-4} stroke="#334155" strokeWidth="0.7" />
        <line x1={W} y1={-20} x2={W} y2={-4} stroke="#334155" strokeWidth="0.7" />
        <rect x={W / 2 - 28} y={-23} width="56" height="13" rx="2.5" fill="rgba(255,255,255,0.95)" stroke="#334155" strokeWidth="0.7" />
        <text x={W / 2} y={-13.8} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#0f172a">
          {round(W)} mm
        </text>
        {/* Right overall height */}
        <line x1={W + 16} y1={0} x2={W + 16} y2={H} stroke="#334155" strokeWidth="0.9" />
        <line x1={W + 4} y1={0} x2={W + 20} y2={0} stroke="#334155" strokeWidth="0.7" />
        <line x1={W + 4} y1={H} x2={W + 20} y2={H} stroke="#334155" strokeWidth="0.7" />
        <g transform={`translate(${W + 16}, ${H / 2}) rotate(90)`}>
          <rect x={-28} y={-7} width="56" height="13" rx="2.5" fill="rgba(255,255,255,0.95)" stroke="#334155" strokeWidth="0.7" />
          <text x={0} y={2.5} textAnchor="middle" fontSize="8" fontWeight="bold" fill="#0f172a">
            {round(H)} mm
          </text>
        </g>
      </g>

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
              style={{ pointerEvents: dl.readOnly ? "none" : "auto", cursor: dl.readOnly ? "default" : "pointer" }}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => {
                if (dl.readOnly) return;
                e.stopPropagation();
                onEditDim(dl);
              }}
            >
              {!dl.readOnly && <title>双击手动修改尺寸 (mm)</title>}
              <rect x={mx - 23} y={my - 6.5} width="46" height="13" rx="2.5" fill="rgba(255,255,255,0.95)" stroke={col} strokeWidth="0.8" />
              <text x={mx} y={my + 2.8} textAnchor="middle" fontSize="7.5" fontWeight="bold" fill={col}>
                {dl.label}
              </text>
            </g>
          </g>
        );
      })}

      {/* Front Door Cutout Outlines & Center Coordinate Callouts */}
      {doorCutouts.map((c) => (
        <g key={"cut-" + c.key}>
          {c.cut.shape === "circle" ? (
            <circle cx={c.cx} cy={c.cy} r={c.cut.dia / 2} fill="none" stroke="#dc2626" strokeWidth="1.1" strokeDasharray="3 2" />
          ) : (
            <rect
              x={c.cx - c.cut.w / 2}
              y={c.cy - c.cut.h / 2}
              width={c.cut.w}
              height={c.cut.h}
              fill="none"
              stroke="#dc2626"
              strokeWidth="1.2"
              strokeDasharray="4 2"
            />
          )}
          <line x1={c.cx - 8} y1={c.cy} x2={c.cx + 8} y2={c.cy} stroke="#dc2626" strokeWidth="0.8" />
          <line x1={c.cx} y1={c.cy - 8} x2={c.cx} y2={c.cy + 8} stroke="#dc2626" strokeWidth="0.8" />
          <line x1={0} y1={c.cy} x2={c.cx} y2={c.cy} stroke="#ef4444" strokeWidth="0.55" strokeDasharray="2 3" opacity="0.65" />
          <line x1={c.cx} y1={0} x2={c.cx} y2={c.cy} stroke="#ef4444" strokeWidth="0.55" strokeDasharray="2 3" opacity="0.65" />
          <rect
            x={c.cx - 34}
            y={c.cy + (c.cut.shape === "circle" ? c.cut.dia / 2 + 4 : c.cut.h / 2 + 4)}
            width="68"
            height="20"
            rx="2.5"
            fill="rgba(255,255,255,0.95)"
            stroke="#dc2626"
            strokeWidth="0.7"
          />
          <text
            x={c.cx}
            y={c.cy + (c.cut.shape === "circle" ? c.cut.dia / 2 + 12.5 : c.cut.h / 2 + 12.5)}
            textAnchor="middle"
            fontSize="6.8"
            fontWeight="bold"
            fill="#b91c1c"
          >
            {c.label}
          </text>
          <text
            x={c.cx}
            y={c.cy + (c.cut.shape === "circle" ? c.cut.dia / 2 + 20.5 : c.cut.h / 2 + 20.5)}
            textAnchor="middle"
            fontSize="6.4"
            fill="#475569"
          >
            {c.coord}
          </text>
        </g>
      ))}

      {/* Custom Interactive Rulers (标尺工具) */}
      {activeRulers.map((rl) => {
        const dx = round(Math.abs(rl.x2 - rl.x1));
        const dy = round(Math.abs(rl.y2 - rl.y1));
        const dist = round(Math.hypot(dx, dy));
        const mx = (rl.x1 + rl.x2) / 2;
        const my = (rl.y1 + rl.y2) / 2;
        const txt = dx > 1 && dy > 1 ? `${dist}mm (${dx}×${dy})` : `${dist} mm`;
        const bw = Math.max(46, txt.length * 4.5 + 12);
        return (
          <g key={rl.id}>
            <line
              x1={rl.x1}
              y1={rl.y1}
              x2={rl.x2}
              y2={rl.y2}
              stroke="#d97706"
              strokeWidth="1.4"
              strokeDasharray={rl.isDraft ? "4 2" : undefined}
            />
            <circle cx={rl.x1} cy={rl.y1} r="2.6" fill="#d97706" stroke="#fff" strokeWidth="0.7" />
            <circle cx={rl.x2} cy={rl.y2} r="2.6" fill="#d97706" stroke="#fff" strokeWidth="0.7" />
            <g
              style={{ pointerEvents: rl.isDraft ? "none" : "auto", cursor: rl.isDraft ? "default" : "pointer" }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                if (rl.isDraft || !onDeleteRuler) return;
                e.stopPropagation();
                onDeleteRuler(rl.id);
              }}
            >
              {!rl.isDraft && <title>点击删除此自定义标尺</title>}
              <rect x={mx - bw / 2} y={my - 7} width={bw} height="14" rx="3" fill="#fffbeb" stroke="#d97706" strokeWidth="0.9" />
              <text x={mx} y={my + 2.8} textAnchor="middle" fontSize="7.4" fontWeight="bold" fill="#b45309">
                {txt}{rl.isDraft ? "" : " ×"}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
});

export const StagePinsLayer = memo(function StagePinsLayer({
  elements,
  selectedKey,
  start,
  hoverDevKey,
  hoverPinKey,
  isWireMode,
  wiredPinSet,
  pinWireMap,
  activeNetWireNo,
  onHoverPin,
  onLeavePin,
  onPinDown,
  onPinUp,
}) {
  return elements.map((o) => {
    if (!o.pins?.length) return null;
    const minPitch = getMinPinPitch(o.pins);
    const isDense = minPitch < 7.5 || o.pins.length > 14;
    const pinPx = isDense ? Math.max(2.6, Math.min(5.2, round(minPitch * 0.62))) : undefined;
    return o.pins.map(([n, x, y], i) => {
      const pKey = `${o.key}:${i}`;
      const pWire = pinWireMap.get(pKey);
      const isLit = start?.key === o.key && start.i === i;
      const isWired = wiredPinSet.has(pKey);
      const isNetHit = Boolean(activeNetWireNo && pWire?.wireNo === activeNetWireNo);
      const showPinLbl =
        isWireMode &&
        (o.pins.length > 10
          ? hoverPinKey === pKey || isLit
          : o.key === hoverDevKey || o.key === selectedKey || o.key === start?.key || o.pins.length <= 8);
      return (
        <button
          className={
            "pin " +
            (isDense ? "dense " : "") +
            (isLit ? "lit " : "") +
            (isWired ? "wired " : "") +
            (isNetHit ? "same-net " : "")
          }
          key={o.key + i}
          style={{
            left: o.x + x,
            top: o.y + o.h - y,
            ...(pinPx ? { width: pinPx, height: pinPx } : {}),
          }}
          onPointerEnter={() => onHoverPin(pKey)}
          onPointerLeave={() => onLeavePin(pKey)}
          onPointerDown={(e) => onPinDown(e, o, i)}
          onPointerUp={(e) => onPinUp(e, o, i)}
          title={`${o.tag} · ${n}${pWire?.wireNo ? ` [${pWire.wireNo}]` : ""}`}
        >
          {showPinLbl && <span className="pin-lbl">{n}</span>}
        </button>
      );
    });
  });
});

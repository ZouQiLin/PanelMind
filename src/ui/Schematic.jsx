import React, { useState, useRef, useMemo } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { buildSchematicModel, syncEquipotentialWireNo } from "../core/schematic_model";
import { wiring } from "../core/engineering";
import { downloadText } from "../outputs/export";
import { openSchematicPdfPrint } from "../outputs/schematic_pdf";
import { uid } from "../core/model";
import {
  SCH_W as W,
  SCH_H as H,
  SCH_MX as MX,
  SCH_MY as MY,
  SCH_PW as PW,
  SCH_PH as PH,
  A3EplanFrame,
  EplanArrow,
  WireLabel,
  PotentialMarker,
  JunctionDot,
  PeGroundSymbol,
  ContactSymbol,
  ContactMirror,
  BreakerSymbol,
  ContactorContacts,
  ThermalRelaySymbol,
  DriveBoxSymbol,
  CoilSymbol,
  SwitchPowerSupplySymbol,
} from "./schematic_symbols";

/**
 * Pure renderer for any single sheet in `model.sheets` (used both live in UI and by A3 Vector PDF exporter).
 */
export function SheetSvg({
  p,
  model,
  sheet,
  selectedKey,
  selectedLine,
  pickItem,
  pickLine,
  onJumpSheet,
  svgRef,
  zoom = 1,
}) {
  const noop = () => {};
  const onPickItem = pickItem || noop;
  const onPickLine = pickLine || noop;
  const onJump = onJumpSheet || noop;

  const frameProps = {
    p,
    sheetNo: sheet.sheetNo,
    totalPages: sheet.totalPages,
    pageCode: sheet.pageCode,
    pageTitle: sheet.title,
    funcDesc: sheet.funcDesc,
    svgRef,
    zoom,
  };

  // 1. Index / Cover Sheet (=AA)
  if (sheet.kind === "index") {
    const comp = model.compliance;
    return (
      <A3EplanFrame {...frameProps}>
        <text x={MX + 22} y={62} fontSize="15" fontWeight="bold" fill="#0f172a">
          {p?.name || "控制柜工程"} · 电气原理图成套目录与合规门禁总览
        </text>
        <text x={MX + 22} y={82} fontSize="9.5" fill="#475569">
          全部图纸由当前 2D 布局器件与连线自动合成（在图器件 {model.audit.totalDevices} 台 · 实配导线 {model.audit.totalLines} 条 · 原理图覆盖率 {model.audit.coveredLines}/{model.audit.totalLines}）
        </text>

        {/* G1-G5 Gate Pills */}
        {comp.gates.map((g, gi) => {
          const gx = MX + 22 + gi * 212;
          return (
            <g key={g.id} transform={`translate(${gx}, 98)`}>
              <rect
                x="0"
                y="0"
                width="202"
                height="44"
                rx="4"
                fill={g.passed ? "#f0fdf4" : "#fef2f2"}
                stroke={g.passed ? "#86efac" : "#fca5a5"}
                strokeWidth="1.2"
              />
              <text x="10" y="18" fontSize="9.5" fontWeight="bold" fill={g.passed ? "#166534" : "#b91c1c"}>
                {g.id} {g.name}
              </text>
              <text x="10" y="34" fontSize="8.5" fill={g.passed ? "#15803d" : "#991b1b"}>
                {g.passed ? "✓ 合规通过" : `✕ ${g.detail}`}
              </text>
            </g>
          );
        })}

        {/* Sheet Directory Table */}
        <rect x={MX + 22} y={160} width={PW - 44} height="24" fill="#0f766e" />
        <text x={MX + 34} y={176} fontSize="9.5" fontWeight="bold" fill="#fff">页号</text>
        <text x={MX + 95} y={176} fontSize="9.5" fontWeight="bold" fill="#fff">EPLAN 页标识</text>
        <text x={MX + 260} y={176} fontSize="9.5" fontWeight="bold" fill="#fff">图纸名称与内容描述</text>
        <text x={MX + 860} y={176} fontSize="9.5" fontWeight="bold" fill="#fff">涵盖连线数</text>

        {model.sheets.slice(0, 14).map((sh, idx) => {
          const ry = 184 + idx * 28;
          return (
            <g key={sh.pageCode} style={{ cursor: "pointer" }} onClick={() => onJump(idx)}>
              <rect
                x={MX + 22}
                y={ry}
                width={PW - 44}
                height="28"
                fill={idx % 2 === 0 ? "#ffffff" : "#f8fafc"}
                stroke="#cbd5e1"
                strokeWidth="0.6"
              />
              <text x={MX + 36} y={ry + 18} fontSize="9.5" fontWeight="bold" fill="#0f172a">P{sh.sheetNo}</text>
              <text x={MX + 95} y={ry + 18} fontSize="9.5" fontWeight="bold" fill="#0d9488">{sh.pageCode}</text>
              <text x={MX + 260} y={ry + 18} fontSize="9.5" fill="#0f172a">{sh.title}</text>
              <text x={MX + 875} y={ry + 18} fontSize="9.5" fill="#334155">{sh.wireIds.length} 条</text>
            </g>
          );
        })}

        {/* Calibration Notes */}
        {comp.toBeCalibrated.length > 0 && (
          <g transform={`translate(${MX + 22}, 596)`}>
            <rect x="0" y="0" width={PW - 44} height={Math.min(126, 26 + comp.toBeCalibrated.length * 18)} rx="4" fill="#eff6ff" stroke="#93c5fd" strokeWidth="1" />
            <text x="12" y="18" fontSize="9.5" fontWeight="bold" fill="#1e40af">【整定】现场工艺参数待整定项（未提供实测值时以占位提示，不臆造数值）：</text>
            {comp.toBeCalibrated.slice(0, 5).map((t, i) => (
              <text key={i} x="14" y={36 + i * 17} fontSize="8.5" fill="#1e3a8a">• {t}</text>
            ))}
          </g>
        )}
      </A3EplanFrame>
    );
  }

  // 2. Power & Distribution (=DY) - Orthogonal bus-to-device wiring
  if (sheet.kind === "power") {
    const devs = sheet.data.devices || [];
    const upperDevs = devs.filter((d) => ["断路器", "熔断器", "浪涌保护", "互感器"].includes(d.cat));
    const lowerDevs = devs.filter((d) => !["断路器", "熔断器", "浪涌保护", "互感器"].includes(d.cat));
    const topCols = Math.max(1, upperDevs.length);
    const botCols = Math.max(1, lowerDevs.length);
    const topSlotW = Math.min(200, (PW - 100) / topCols);
    const botSlotW = Math.min(210, (PW - 100) / botCols);

    const busColors = [
      ["L1", 62, "#e5b80b"],
      ["L2", 78, "#009944"],
      ["L3", 94, "#d51e26"],
      ["N", 110, "#0284c7"],
      ["PE", 126, "#008545"],
    ];
    const dcBus = [
      ["+24V", 535, "#1541b5"],
      ["0V", 555, "#265ec3"],
    ];
    const mainSheet = model.sheets.find((s) => s.kind === "main");
    const ctrlSheet = model.sheets.find((s) => s.kind === "control");
    const plcSheet = model.sheets.find((s) => s.kind === "plc");

    // Compute exact device anchor boxes for orthogonal wire routing
    const posMap = new Map();
    upperDevs.slice(0, 6).forEach((d, idx) => {
      const bx = MX + 56 + idx * (topSlotW + 14);
      const by = 200;
      const sx = ["断路器", "熔断器"].includes(d.cat) ? bx + topSlotW / 2 - 26 : bx + 20;
      posMap.set(d.key, {
        dev: d,
        bx,
        by,
        w: topSlotW - 14,
        h: 50,
        sx,
        inY: by,
        outY: by + 50,
      });
    });
    lowerDevs.slice(0, 6).forEach((d, idx) => {
      const bx = MX + 56 + idx * (botSlotW + 14);
      const by = 365;
      posMap.set(d.key, {
        dev: d,
        bx,
        by,
        w: botSlotW - 14,
        h: 92,
        sx: bx + 26,
        inY: by,
        outY: by + 92,
      });
    });

    return (
      <A3EplanFrame {...frameProps}>
        {busColors.map(([lbl, y, col]) => (
          <g key={lbl}>
            <line
              x1={MX + 46}
              y1={y}
              x2={MX + PW - 96}
              y2={y}
              stroke={col}
              strokeWidth="2.3"
              strokeDasharray={lbl === "PE" ? "8 3.5" : undefined}
            />
            <text x={MX + 38} y={y + 3.5} textAnchor="end" fontSize="10" fontWeight="bold" fill={col}>{lbl}</text>
            {mainSheet && (
              <EplanArrow
                x={MX + PW - 96}
                y={y}
                label={lbl}
                xref={mainSheet.pageCode}
                color={col}
                onClick={() => onJump(model.sheets.indexOf(mainSheet))}
              />
            )}
          </g>
        ))}

        {/* Bottom DC24V & 0V Busbars */}
        {dcBus.map(([lbl, y, col]) => (
          <g key={lbl}>
            <line x1={MX + 46} y1={y} x2={MX + PW - 110} y2={y} stroke={col} strokeWidth="2.1" />
            <text x={MX + 38} y={y + 3.5} textAnchor="end" fontSize="9.5" fontWeight="bold" fill={col}>{lbl}</text>
            {(ctrlSheet || plcSheet) && (
              <EplanArrow
                x={MX + PW - 110}
                y={y}
                label={lbl}
                xref={(ctrlSheet || plcSheet).pageCode}
                color={col}
                onClick={() => onJump(model.sheets.indexOf(ctrlSheet || plcSheet))}
              />
            )}
          </g>
        ))}

        {/* Orthogonal bus feeds & real device-to-device connections */}
        {[...posMap.values()].map((box, bIdx) => {
          const d = box.dev;
          const isBreaker = ["断路器", "熔断器"].includes(d.cat);
          const isPsu = d.cat === "电源";
          if (isBreaker) {
            return [0, 1, 2].map((pi) => {
              const px = box.sx + pi * 26;
              const by = busColors[pi][1];
              const col = busColors[pi][2];
              return (
                <g key={`${d.key}-feed-${pi}`}>
                  <JunctionDot x={px} y={by} color={col} />
                  <line x1={px} y1={by} x2={px} y2={box.inY} stroke={col} strokeWidth="1.5" />
                </g>
              );
            });
          }
          if (isPsu) {
            const pX1 = box.bx + 28;
            const pX2 = box.bx + 54;
            const dX1 = box.bx + box.w - 46;
            const dX2 = box.bx + box.w - 22;
            return (
              <g key={`${d.key}-dc`}>
                <line x1={pX1} y1={busColors[0][1]} x2={pX1} y2={box.inY} stroke="#d51e26" strokeWidth="1.3" strokeDasharray="3 2" />
                <JunctionDot x={pX1} y={busColors[0][1]} color="#d51e26" />
                <line x1={pX2} y1={busColors[3][1]} x2={pX2} y2={box.inY} stroke="#0284c7" strokeWidth="1.3" strokeDasharray="3 2" />
                <JunctionDot x={pX2} y={busColors[3][1]} color="#0284c7" />
                <line x1={dX1} y1={box.outY} x2={dX1} y2={dcBus[0][1]} stroke="#1541b5" strokeWidth="1.8" />
                <JunctionDot x={dX1} y={dcBus[0][1]} color="#1541b5" />
                <WireLabel x={dX1 - 2} y={(box.outY + dcBus[0][1]) / 2 - 4} text="+24V" color="#1541b5" />
                <line x1={dX2} y1={box.outY} x2={dX2} y2={dcBus[1][1]} stroke="#265ec3" strokeWidth="1.8" />
                <JunctionDot x={dX2} y={dcBus[1][1]} color="#265ec3" />
                <WireLabel x={dX2 + 12} y={(box.outY + dcBus[1][1]) / 2 + 8} text="0V" color="#265ec3" />
              </g>
            );
          }
          return null;
        })}

        {/* Real orthogonal device-to-device lines on =DY */}
        {(sheet.data.conns || []).slice(0, 14).map((c, ci) => {
          const pA = posMap.get(c.fromKey);
          const pB = posMap.get(c.toKey);
          if (!pA || !pB || pA === pB) return null;
          const x1 = pA.bx + 26 + ((ci % 3) * 18);
          const y1 = pA.outY;
          const x2 = pB.bx + 26 + ((ci % 3) * 18);
          const y2 = pB.inY > pA.outY ? pB.inY : pB.outY;
          const midY = pB.inY > pA.outY ? 286 + (ci % 4) * 12 : 480 + (ci % 4) * 10;
          const isSel = selectedLine === c.line;
          return (
            <g key={c.id} style={{ cursor: "pointer" }} onClick={() => onPickLine(c.line)}>
              <polyline
                points={`${x1},${y1} ${x1},${midY} ${x2},${midY} ${x2},${y2}`}
                fill="none"
                stroke={isSel ? "#00beac" : c.color}
                strokeWidth={isSel ? 2.4 : 1.5}
              />
              <WireLabel x={(x1 + x2) / 2} y={midY} text={`${c.wireNo} (${c.gauge})`} color={c.color} />
            </g>
          );
        })}

        {/* Upper & Lower Device Symbols */}
        {[...posMap.values()].map((box) => {
          const d = box.dev;
          const isSel = selectedKey === d.key;
          const devConns = (sheet.data.conns || []).filter((c) => c.fromKey === d.key || c.toKey === d.key);
          return (
            <g key={d.key} style={{ cursor: "pointer" }} onClick={() => onPickItem(d.key)}>
              {["断路器", "熔断器"].includes(d.cat) ? (
                <BreakerSymbol x={box.sx} y={box.by} poles={3} tag={d.tag} model={d.model} selected={isSel} />
              ) : d.cat === "电源" ? (
                <SwitchPowerSupplySymbol x={box.bx} y={box.by} w={box.w} h={92} tag={d.tag} model={d.model} selected={isSel} />
              ) : (
                <g>
                  <rect
                    x={box.bx}
                    y={box.by}
                    width={box.w}
                    height={92}
                    rx="3"
                    fill="#f8fafc"
                    stroke={isSel ? "#00beac" : "#0f172a"}
                    strokeWidth={isSel ? 2.2 : 1.4}
                  />
                  <rect x={box.bx} y={box.by} width={box.w} height="20" fill="#0f766e" />
                  <text x={box.bx + 7} y={box.by + 13.5} fontSize="8.8" fontWeight="bold" fill="#fff">{d.fullTag}</text>
                  <text x={box.bx + 7} y={box.by + 36} fontSize="7.6" fontWeight="bold" fill="#0f172a">{(d.model || d.name).slice(0, 18)}</text>
                  {devConns.slice(0, 4).map((c, ci) => (
                    <text key={c.id} x={box.bx + 7} y={box.by + 52 + ci * 10} fontSize="6.8" fill={c.color}>
                      {c.wireNo}: {c.fromTag}/{c.fromPin}→{c.toTag}/{c.toPin}
                    </text>
                  ))}
                </g>
              )}
            </g>
          );
        })}

        {/* Door PE Earthing Strap Symbol */}
        {p?.accessories?.doorGround !== false && (
          <g transform={`translate(${MX + 60}, 605)`}>
            <line x1="0" y1="-480" x2="0" y2="0" stroke="#008545" strokeWidth="1.5" strokeDasharray="6 3" />
            <JunctionDot x={0} y={-479} color="#008545" />
            <PeGroundSymbol x={0} y={10} label="PE_DOOR (柜门默认保护跨接地线 ≥2.5mm²)" />
          </g>
        )}

        {/* Compact connection table at bottom */}
        {(sheet.data.conns || []).length > 0 && (
          <g transform={`translate(${MX + 46}, 648)`}>
            <text x="0" y="-6" fontSize="9" fontWeight="bold" fill="#0f172a">实配配电连接明细 ({sheet.data.conns.length} 条)：</text>
            {sheet.data.conns.slice(0, 8).map((c, ci) => {
              const cx = (ci % 2) * 510;
              const cy = Math.floor(ci / 2) * 16;
              return (
                <g key={c.id} style={{ cursor: "pointer" }} onClick={() => onPickLine(c.line)}>
                  <circle cx={cx + 5} cy={cy + 6} r="3.5" fill={c.color} />
                  <text x={cx + 14} y={cy + 9.5} fontSize="8" fill="#0f172a">
                    <tspan fontWeight="bold">{c.wireNo}</tspan> ({c.gauge}) : {c.fromTag}/{c.fromPin} → {c.toTag}/{c.toPin}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </A3EplanFrame>
    );
  }

  // 3. Real Main Motor/Drive Feeders (=DJ) - ZERO fabricated wires!
  if (sheet.kind === "main") {
    const feeders = sheet.data.feeders || [];
    return (
      <A3EplanFrame {...frameProps}>
        {[["L1", 62, "#e5b80b"], ["L2", 78, "#009944"], ["L3", 94, "#d51e26"], ["PE", 110, "#008545"]].map(([lbl, y, col]) => (
          <g key={lbl}>
            <line x1={MX + 42} y1={y} x2={MX + PW - 40} y2={y} stroke={col} strokeWidth="2.1" strokeDasharray={lbl === "PE" ? "8 3.5" : undefined} />
            <text x={MX + 34} y={y + 3.5} textAnchor="end" fontSize="9.5" fontWeight="bold" fill={col}>{lbl}</text>
          </g>
        ))}

        {feeders.map((f, fIdx) => {
          const baseX = MX + 160 + fIdx * 340;
          const isVfd = f.drv.cat === "变频器";
          const isSs = f.drv.cat === "软启动器";
          const ctrlRef = model.deviceRefs?.get(f.drv.key)?.controlSheets?.[0] || "";
          const ctrlIdx = model.sheets.findIndex((s) => s.pageCode === ctrlRef);

          return (
            <g key={f.drv.key}>
              {/* Breaker (only if physically wired to this drive) */}
              {f.qf && (
                <BreakerSymbol
                  x={baseX}
                  y={150}
                  poles={3}
                  tag={f.qf.tag}
                  model={f.qf.model}
                  pinInLabels={f.phases.map((ph) => ph.qfInPin || "1")}
                  pinOutLabels={f.phases.map((ph) => ph.qfOutPin || "2")}
                  selected={selectedKey === f.qf.key}
                  onClick={() => onPickItem(f.qf.key)}
                />
              )}

              {/* Contactor / VFD / SoftStarter */}
              {isVfd || isSs ? (
                <DriveBoxSymbol
                  x={baseX}
                  y={260}
                  tag={f.drv.tag}
                  model={f.drv.model}
                  kind={isVfd ? "vfd" : "softstarter"}
                  selected={selectedKey === f.drv.key}
                  onClick={() => onPickItem(f.drv.key)}
                />
              ) : (
                <ContactorContacts
                  x={baseX}
                  y={270}
                  tag={f.drv.raw?.auxModule ? `${f.drv.tag}+${f.drv.raw.auxModule}` : f.drv.tag}
                  model={f.drv.model}
                  pinInLabels={f.phases.map((ph) => ph.inPin)}
                  pinOutLabels={f.phases.map((ph) => ph.outPin)}
                  selected={selectedKey === f.drv.key}
                  onClick={() => onPickItem(f.drv.key)}
                />
              )}

              {/* Thermal Relay (only if physically wired) */}
              {f.fr && (
                <ThermalRelaySymbol
                  x={baseX}
                  y={390}
                  tag={f.fr.tag}
                  model={f.fr.model}
                  selected={selectedKey === f.fr.key}
                  onClick={() => onPickItem(f.fr.key)}
                />
              )}

              {/* Real Phase Wires ONLY */}
              {f.phases.map((ph, pi) => {
                const lx = baseX + pi * 26;
                const busY = [62, 78, 94][pi];
                const drvTop = isVfd || isSs ? 260 : 270;
                const drvBot = isVfd || isSs ? 352 : 316;
                const termY = f.fr ? 505 : 465;

                return (
                  <g key={pi}>
                    {ph.qfSupplyWire && (
                      <g style={{ cursor: "pointer" }} onClick={() => onPickLine(ph.qfSupplyWire.line)}>
                        <JunctionDot x={lx} y={busY} color={ph.qfSupplyWire.color} />
                        <line x1={lx} y1={busY} x2={lx} y2={150} stroke={ph.qfSupplyWire.color} strokeWidth="1.7" />
                        <WireLabel x={lx} y={128} text={ph.qfSupplyWire.wireNo} color={ph.qfSupplyWire.color} />
                      </g>
                    )}

                    {ph.upWire ? (
                      <g style={{ cursor: "pointer" }} onClick={() => onPickLine(ph.upWire.line)}>
                        <line
                          x1={lx}
                          y1={f.qf ? 200 : busY}
                          x2={lx}
                          y2={drvTop}
                          stroke={ph.upWire.color}
                          strokeWidth="1.7"
                        />
                        <WireLabel x={lx} y={232} text={ph.upWire.wireNo} color={ph.upWire.color} />
                      </g>
                    ) : (
                      <text x={lx} y={drvTop - 8} textAnchor="middle" fontSize="6.5" fill="#94a3b8">未接</text>
                    )}

                    {ph.midWire && f.fr && (
                      <g style={{ cursor: "pointer" }} onClick={() => onPickLine(ph.midWire.line)}>
                        <line x1={lx} y1={drvBot} x2={lx} y2={390} stroke={ph.midWire.color} strokeWidth="1.7" />
                        <WireLabel x={lx} y={370} text={ph.midWire.wireNo} color={ph.midWire.color} />
                      </g>
                    )}

                    {ph.downWire && (
                      <g style={{ cursor: "pointer" }} onClick={() => onPickLine(ph.downWire.line)}>
                        <line
                          x1={lx}
                          y1={f.fr ? 432 : drvBot}
                          x2={lx}
                          y2={termY}
                          stroke={ph.downWire.color}
                          strokeWidth="1.7"
                        />
                        <WireLabel x={lx} y={(f.fr ? 432 : drvBot) + 26} text={ph.downWire.wireNo} color={ph.downWire.color} />
                        <circle cx={lx} cy={termY} r="4" fill="#fff" stroke="#0f172a" strokeWidth="1.4" />
                        <text x={lx} y={termY + 15} textAnchor="middle" fontSize="7" fontWeight="bold" fill="#0f172a">
                          {ph.xt ? `${ph.xt.tag}:${ph.xtPin}` : ph.phaseLabel}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              <PeGroundSymbol x={baseX + 86} y={505} label="PE" />
              {ctrlRef && (
                <EplanArrow
                  x={baseX + 52}
                  y={558}
                  dir="right"
                  label={`线圈 ${f.drv.tag}`}
                  xref={ctrlRef}
                  color="#0d9488"
                  onClick={() => ctrlIdx >= 0 && onJump(ctrlIdx)}
                />
              )}
            </g>
          );
        })}
      </A3EplanFrame>
    );
  }

  // 4. Real Secondary Control Ladder (=KZ) - Traced directly from 2D layout & wiring
  if (sheet.kind === "control") {
    const rungs = sheet.data.rungs || [];
    return (
      <A3EplanFrame {...frameProps}>
        <line x1={MX + 48} y1={72} x2={MX + PW - 48} y2={72} stroke="#d51e26" strokeWidth="2.1" />
        <text x={MX + 40} y={76} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#d51e26">L / +24V</text>
        <line x1={MX + 48} y1={612} x2={MX + PW - 48} y2={612} stroke="#0284c7" strokeWidth="2.1" />
        <text x={MX + 40} y={616} textAnchor="end" fontSize="9.5" fontWeight="bold" fill="#0284c7">N / 0V</text>

        {rungs.map((r, rIdx) => {
          const rx = MX + 125 + rIdx * 205;
          const topBranches = r.a1Tree || [];
          const hasParallel = topBranches.length > 1;
          const coilY = 485;

          const renderVerticalChain = (branchNode, bx, startY, endY) => {
            // Flatten up to 3 upstream hops in a branch for clean ladder stacking
            const chain = [];
            let cur = branchNode;
            let guard = 0;
            while (cur && guard < 4) {
              chain.unshift(cur);
              cur = cur.upstream?.[0] || null;
              guard++;
            }
            const stepH = Math.min(82, Math.floor((endY - startY) / Math.max(1, chain.length)));
            return (
              <g key={`${bx}-${branchNode.dev.key}-${branchNode.exitPin}`}>
                {chain.map((node, ni) => {
                  const cy = startY + ni * stepH;
                  const nextY = ni === chain.length - 1 ? endY : startY + (ni + 1) * stepH;
                  const wColor = node.wireAfter?.color || "#d51e26";
                  return (
                    <g key={`${node.dev.key}-${ni}`}>
                      <ContactSymbol
                        x={bx}
                        y={cy}
                        kind={node.kind}
                        tag={node.dev.tag}
                        pins={node.enterPin ? `${node.enterPin}-${node.exitPin}` : node.exitPin}
                        selected={selectedKey === node.dev.key}
                        onClick={() => onPickItem(node.dev.key)}
                      />
                      <line
                        x1={bx}
                        y1={cy + 40}
                        x2={bx}
                        y2={nextY}
                        stroke={wColor}
                        strokeWidth="1.5"
                      />
                      {node.wireAfter && (
                        <g style={{ cursor: "pointer" }} onClick={() => onPickLine(node.wireAfter.line)}>
                          <WireLabel x={bx} y={(cy + 40 + nextY) / 2} text={node.wireAfter.wireNo} color={wColor} />
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          };

          return (
            <g key={r.coil.key}>
              {topBranches.length === 0 ? (
                /* Real coil has no upstream wire connected yet -> mark explicitly, do NOT fake wire */
                <text x={rx} y={coilY - 18} textAnchor="middle" fontSize="8" fill="#94a3b8">
                  {r.a1Pin} 悬空待接
                </text>
              ) : hasParallel ? (
                <>
                  {topBranches.slice(0, 2).map((br, bi) => {
                    const bx = bi === 0 ? rx : rx + 82;
                    return (
                      <g key={bi}>
                        <JunctionDot x={bx} y={72} color="#d51e26" />
                        <line x1={bx} y1={72} x2={bx} y2={110} stroke="#d51e26" strokeWidth="1.5" />
                        {renderVerticalChain(br, bx, 110, coilY - 30)}
                        {bi === 1 && (
                          <>
                            <line x1={bx} y1={coilY - 30} x2={rx} y2={coilY - 30} stroke="#d51e26" strokeWidth="1.5" />
                            <JunctionDot x={rx} y={coilY - 30} color="#d51e26" />
                          </>
                        )}
                      </g>
                    );
                  })}
                  <line x1={rx} y1={coilY - 30} x2={rx} y2={coilY} stroke="#d51e26" strokeWidth="1.5" />
                </>
              ) : (
                <>
                  <JunctionDot x={rx} y={72} color="#d51e26" />
                  <line x1={rx} y1={72} x2={rx} y2={110} stroke="#d51e26" strokeWidth="1.5" />
                  {renderVerticalChain(topBranches[0], rx, 110, coilY)}
                </>
              )}

              <CoilSymbol
                x={rx}
                y={coilY}
                tag={r.coil.tag}
                a1Pin={r.a1Pin}
                a2Pin={r.a2Pin}
                cat={r.coil.cat}
                selected={selectedKey === r.coil.key}
                onClick={() => onPickItem(r.coil.key)}
              />

              {r.a2Return ? (
                <g style={{ cursor: "pointer" }} onClick={() => onPickLine(r.a2Return.wire.line)}>
                  <line x1={rx} y1={coilY + 24} x2={rx} y2={612} stroke={r.a2Return.wire.color} strokeWidth="1.6" />
                  <WireLabel x={rx} y={562} text={r.a2Return.wire.wireNo} color={r.a2Return.wire.color} />
                  <JunctionDot x={rx} y={612} color={r.a2Return.wire.color} />
                </g>
              ) : (
                <text x={rx} y={coilY + 42} textAnchor="middle" fontSize="8" fill="#dc2626">
                  {r.a2Pin} 悬空
                </text>
              )}

              <ContactMirror x={rx} y={626} entries={r.mirrorEntries || [["CO", "线圈", sheet.pageCode]]} />
            </g>
          );
        })}
      </A3EplanFrame>
    );
  }

  // 5. PLC I/O Sheet (=PLC)
  if (sheet.kind === "plc") {
    const mod = sheet.data.mod;
    const chs = mod.channels || [];
    const topCh = chs.slice(0, Math.ceil(chs.length / 2));
    const botCh = chs.slice(Math.ceil(chs.length / 2));
    const span = PW - 160;

    return (
      <A3EplanFrame {...frameProps}>
        <g style={{ cursor: "pointer" }} onClick={() => onPickItem(mod.device.key)}>
          <rect
            x={MX + 55}
            y={270}
            width={PW - 110}
            height={160}
            rx="5"
            fill="#f8fafc"
            stroke={selectedKey === mod.device.key ? "#00beac" : "#0f172a"}
            strokeWidth={selectedKey === mod.device.key ? 2.4 : 1.7}
          />
          <rect x={MX + 55} y={270} width={PW - 110} height="26" fill="#0d9488" />
          <text x={MX + 74} y={288} fontSize="11.5" fontWeight="bold" fill="#fff">
            {mod.device.fullTag} · {mod.device.model}
          </text>
          <text x={MX + 74} y={356} fontSize="12" fontWeight="bold" fill="#0f172a">
            {mod.device.name}（共 {chs.length} 个实测接线端子 · 公共端 1M/2M/1L/2L 同组统一极性）
          </text>
        </g>

        {topCh.map((ch, idx) => {
          const px = MX + 80 + (topCh.length === 1 ? span / 2 : (idx * span) / (topCh.length - 1));
          const w0 = ch.wires[0];
          const isCommon = /^(1M|2M|1L|2L|3L|1L\+|2L\+|M|L\+)$/i.test(ch.name);
          const other = w0 ? (w0.fromKey === mod.device.key ? `${w0.toTag}/${w0.toPin}` : `${w0.fromTag}/${w0.fromPin}`) : "备用";
          return (
            <g key={ch.pinId} style={{ cursor: w0 ? "pointer" : "default" }} onClick={() => w0 && onPickLine(w0.line)}>
              <line x1={px} y1={96} x2={px} y2={270} stroke={w0 ? w0.color : "#cbd5e1"} strokeWidth={w0 ? 1.8 : 1} strokeDasharray={w0 ? undefined : "3 3"} />
              {w0 && <WireLabel x={px} y={182} text={w0.wireNo} color={w0.color} />}
              <text x={px} y={84} textAnchor="middle" fontSize="7.5" fontWeight="bold" fill={w0 ? "#0f172a" : "#94a3b8"}>
                {other}{ch.wires.length > 1 ? `(+${ch.wires.length - 1})` : ""}
              </text>
              <circle cx={px} cy={270} r="3.6" fill={isCommon ? "#fef3c7" : "#fff"} stroke={isCommon ? "#d97706" : "#0f172a"} strokeWidth="1.3" />
              <text x={px} y={310} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill={isCommon ? "#b45309" : "#0f172a"}>{ch.name}</text>
            </g>
          );
        })}

        {botCh.map((ch, idx) => {
          const px = MX + 80 + (botCh.length === 1 ? span / 2 : (idx * span) / (botCh.length - 1));
          const w0 = ch.wires[0];
          const isCommon = /^(1M|2M|1L|2L|3L|1L\+|2L\+|M|L\+)$/i.test(ch.name);
          const other = w0 ? (w0.fromKey === mod.device.key ? `${w0.toTag}/${w0.toPin}` : `${w0.fromTag}/${w0.fromPin}`) : "备用";
          return (
            <g key={ch.pinId} style={{ cursor: w0 ? "pointer" : "default" }} onClick={() => w0 && onPickLine(w0.line)}>
              <text x={px} y={415} textAnchor="middle" fontSize="8.5" fontWeight="bold" fill={isCommon ? "#b45309" : "#0f172a"}>{ch.name}</text>
              <circle cx={px} cy={430} r="3.6" fill={isCommon ? "#fef3c7" : "#fff"} stroke={isCommon ? "#d97706" : "#0f172a"} strokeWidth="1.3" />
              <line x1={px} y1={430} x2={px} y2={605} stroke={w0 ? w0.color : "#cbd5e1"} strokeWidth={w0 ? 1.8 : 1} strokeDasharray={w0 ? undefined : "3 3"} />
              {w0 && <WireLabel x={px} y={518} text={w0.wireNo} color={w0.color} />}
              <text x={px} y={622} textAnchor="middle" fontSize="7.5" fontWeight="bold" fill={w0 ? "#0f172a" : "#94a3b8"}>
                {other}{ch.wires.length > 1 ? `(+${ch.wires.length - 1})` : ""}
              </text>
            </g>
          );
        })}
      </A3EplanFrame>
    );
  }

  // 6. Graphic Terminal Strip Diagram (=XT)
  if (sheet.kind === "terminal") {
    const { strip, rows } = sheet.data;
    const tb = strip.device;
    const xDev = MX + 120;
    const xTerm = MX + 540;
    const xExt = MX + 860;

    return (
      <A3EplanFrame {...frameProps}>
        <text x={MX + 34} y={58} fontSize="12" fontWeight="bold" fill="#0d9488">
          {tb.fullTag} · {tb.model}（矢量端子排接线图）
        </text>
        <text x={xDev} y={84} fontSize="9.5" fontWeight="bold" fill="#475569">柜内来源器件 / 端子</text>
        <text x={xTerm + 18} y={84} textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#0f172a">端子排位</text>
        <text x={xExt} y={84} fontSize="9.5" fontWeight="bold" fill="#475569">外部现场去向 / 电缆号</text>

        {rows.map((r, ri) => {
          const ry = 104 + ri * 32;
          const w0 = r.wires[0];
          const wCol = w0?.color || "#94a3b8";
          const allOther = r.wires.map((w) =>
            w.fromKey === tb.key ? `${w.toTag}/${w.toPin}` : `${w.fromTag}/${w.fromPin}`,
          );
          return (
            <g key={r.pinId} style={{ cursor: w0 ? "pointer" : "default" }} onClick={() => (w0 ? onPickLine(w0.line) : onPickItem(tb.key))}>
              {/* Internal wires */}
              {w0 ? (
                <>
                  <line x1={xDev + 150} y1={ry + 12} x2={xTerm} y2={ry + 12} stroke={wCol} strokeWidth="1.7" />
                  <WireLabel x={(xDev + 150 + xTerm) / 2} y={ry + 12} text={`${w0.wireNo} (${w0.gauge})`} color={wCol} />
                  <text x={xDev + 142} y={ry + 15} textAnchor="end" fontSize="8.8" fontWeight="bold" fill="#0f172a">
                    {allOther.join(", ")}
                  </text>
                </>
              ) : (
                <text x={xDev + 142} y={ry + 15} textAnchor="end" fontSize="8.2" fill="#94a3b8">备用空位</text>
              )}

              {/* Terminal block symbol */}
              <rect x={xTerm} y={ry} width="44" height="24" fill="#ffffff" stroke="#0f172a" strokeWidth="1.4" />
              <circle cx={xTerm + 7} cy={ry + 12} r="2.2" fill="#0f172a" />
              <circle cx={xTerm + 37} cy={ry + 12} r="2.2" fill="#0f172a" />
              <text x={xTerm + 22} y={ry + 15} textAnchor="middle" fontSize="8.8" fontWeight="bold" fill="#0f172a">{r.pinName}</text>

              {/* Jumper bar if bridged with previous */}
              {r.bridgedWithPrev && ri > 0 && (
                <g>
                  <line x1={xTerm + 22} y1={ry - 20} x2={xTerm + 22} y2={ry + 12} stroke="#0d9488" strokeWidth="2.2" />
                  <circle cx={xTerm + 22} cy={ry + 12} r="3" fill="#0d9488" />
                </g>
              )}

              {/* External side */}
              <line x1={xTerm + 44} y1={ry + 12} x2={xExt - 12} y2={ry + 12} stroke={w0 ? "#334155" : "#cbd5e1"} strokeWidth="1.2" strokeDasharray={r.extCable ? undefined : "4 3"} />
              <text x={xExt} y={ry + 15} fontSize="8.8" fill={r.extCable ? "#0369a1" : "#94a3b8"}>
                {r.extCable || (w0 ? "<待核定:现场电缆>" : "-")}
              </text>
            </g>
          );
        })}
      </A3EplanFrame>
    );
  }

  // 6B. Dedicated Ethernet / RS485 Communication Topology Sheet (=NET)
  if (sheet.kind === "network") {
    const devs = sheet.data.devices || [];
    const netConns = sheet.data.conns || [];
    const cols = Math.max(1, Math.min(4, devs.length));
    const cardW = 210;
    const cardH = 92;
    const nodePos = new Map();
    devs.forEach((d, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = MX + 46 + col * 270;
      const by = 104 + row * 320;
      nodePos.set(d.key, { bx, by, d });
    });

    return (
      <A3EplanFrame {...frameProps}>
        <text x={MX + 36} y={58} fontSize="12" fontWeight="bold" fill="#059669">
          以太网 PROFINET / 工业 RS485 通讯连接图（含设备 IP 地址与网口端口）
        </text>
        {devs.map((d) => {
          const { bx, by } = nodePos.get(d.key);
          const isSel = selectedKey === d.key;
          const ip = d.raw?.elecParams?.ip || "DHCP / <待设IP>";
          const proto = d.raw?.elecParams?.commMode || (d.cat === "PLC" ? "PROFINET" : "Ethernet/485");
          return (
            <g key={d.key} style={{ cursor: "pointer" }} onClick={() => onPickItem(d.key)}>
              <rect
                x={bx}
                y={by}
                width={cardW}
                height={cardH}
                rx="4"
                fill="#f0fdf4"
                stroke={isSel ? "#00beac" : "#059669"}
                strokeWidth={isSel ? 2.4 : 1.5}
              />
              <rect x={bx} y={by} width={cardW} height="22" rx="2" fill="#059669" />
              <text x={bx + 8} y={by + 14.5} fontSize="9.2" fontWeight="bold" fill="#ffffff">
                {d.fullTag} · {d.cat}
              </text>
              <text x={bx + 8} y={by + 39} fontSize="8.2" fontWeight="bold" fill="#0f172a">
                {(d.model || d.name).slice(0, 22)}
              </text>
              <text x={bx + 8} y={by + 56} fontSize="8" fill="#0369a1" fontWeight="bold">
                IP: {ip}
              </text>
              <text x={bx + 8} y={by + 74} fontSize="7.6" fill="#475569">
                协议: {proto}
              </text>
            </g>
          );
        })}

        {netConns.map((c, idx) => {
          const pA = nodePos.get(c.fromKey);
          const pB = nodePos.get(c.toKey);
          if (!pA || !pB) return null;
          const x1 = pA.bx + cardW / 2;
          const y1 = pA.by < 260 ? pA.by + cardH : pA.by;
          const x2 = pB.bx + cardW / 2;
          const y2 = pB.by < 260 ? pB.by + cardH : pB.by;
          const midY = 230 + (idx % 6) * 26;
          const col = c.role === "comm" ? "#7c3aed" : "#10b981";
          return (
            <g key={c.id} style={{ cursor: "pointer" }} onClick={() => onPickLine(c.line)}>
              <polyline
                points={`${x1},${y1} ${x1},${midY} ${x2},${midY} ${x2},${y2}`}
                fill="none"
                stroke={col}
                strokeWidth="2.1"
              />
              <WireLabel
                x={(x1 + x2) / 2}
                y={midY}
                text={`${c.wireNo} (${c.gauge}): ${c.fromPin} ↔ ${c.toPin}`}
                color={col}
              />
            </g>
          );
        })}
      </A3EplanFrame>
    );
  }

  // 7. Signal / Residual Connections (=WL) - Ensures 100% of wires appear on vector sheets
  const conns = sheet.data.conns || [];
  return (
    <A3EplanFrame {...frameProps}>
      <text x={MX + 34} y={58} fontSize="11.5" fontWeight="bold" fill="#0d9488">
        柜内点对点补充互联原理图（保障 100% 导线入图）
      </text>
      {conns.map((c, idx) => {
        const y = 96 + idx * 52;
        const x1 = MX + 250;
        const x2 = MX + PW - 250;
        const isSel = selectedLine === c.line;
        return (
          <g key={c.id} style={{ cursor: "pointer" }} onClick={() => onPickLine(c.line)}>
            <rect x={MX + 34} y={y - 16} width="216" height="32" rx="3" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
            <text x={MX + 44} y={y + 4} fontSize="9.2" fontWeight="bold" fill="#0f172a">
              {c.fromFullTag} / {c.fromPin}
            </text>

            <line x1={x1} y1={y} x2={x2} y2={y} stroke={c.color} strokeWidth={isSel ? 3 : 1.9} />
            <WireLabel x={(x1 + x2) / 2} y={y} text={`${c.wireNo} · ${c.roleLabel} · ${c.gauge}`} color={c.color} />
            {c.potentialDef && <PotentialMarker x={x1 + 26} y={y - 14} name={c.potentialDef.name} color={c.potentialDef.color} />}

            <rect x={x2} y={y - 16} width="216" height="32" rx="3" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.2" />
            <text x={x2 + 10} y={y + 4} fontSize="9.2" fontWeight="bold" fill="#0f172a">
              {c.toFullTag} / {c.toPin}
            </text>
          </g>
        );
      })}
    </A3EplanFrame>
  );
}

/**
 * Render the entire generated EPLAN drawing book to an array of `{ pageCode, title, svgMarkup }`.
 * Used both inside Schematic UI and from the top Export Center.
 */
export function renderSchematicBookSvgs(p, routes = []) {
  const model = buildSchematicModel(p, routes);
  const svgPages = model.sheets.map((sheet) => ({
    pageCode: sheet.pageCode,
    title: sheet.title,
    svgMarkup: renderToStaticMarkup(<SheetSvg p={p} model={model} sheet={sheet} zoom={1} />),
  }));
  return { model, svgPages };
}

export default function Schematic({
  p,
  routes = [],
  selectedKey,
  selectedLine,
  pickItem,
  pickLine,
  onLocateIn2D,
  onAddLine,
  onUpdateLine,
  onSyncWireNo,
  onDeleteLine,
  onUpdatePotentials,
}) {
  const [viewMode, setViewMode] = useState("sheets"); // "sheets" | "netlist"
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [schZoom, setSchZoom] = useState(1);
  const [netQuery, setNetQuery] = useState("");
  const [potOpen, setPotOpen] = useState(false);
  const [newPot, setNewPot] = useState({ name: "24V_EXT", label: "外部传感器电源", color: "#0284c7", gauge: "1.0 mm²" });
  const svgRef = useRef(null);

  const model = useMemo(() => buildSchematicModel(p, routes), [p, routes]);
  const locCode = model.locationCode || "EC00";
  const safeSheetIdx = Math.min(activeSheetIdx, Math.max(0, model.sheets.length - 1));
  const activeSheet = model.sheets[safeSheetIdx] || model.sheets[0];

  const [addAKey, setAddAKey] = useState("");
  const [addAIdx, setAddAIdx] = useState(0);
  const [addBKey, setAddBKey] = useState("");
  const [addBIdx, setAddBIdx] = useState(0);
  const [addRole, setAddRole] = useState("control");
  const [addGauge, setAddGauge] = useState("1.0 mm²");

  const wiredDevices = model.devices.filter((d) => d.ports.length > 0);
  const devA = model.byKey.get(addAKey) || wiredDevices[0] || null;
  const devB = model.byKey.get(addBKey) || wiredDevices[Math.min(1, wiredDevices.length - 1)] || null;

  const handleQuickAddWire = () => {
    if (!devA || !devB || !onAddLine) return;
    const ia = Math.min(addAIdx, Math.max(0, devA.ports.length - 1));
    const ib = Math.min(addBIdx, Math.max(0, devB.ports.length - 1));
    if (devA.key === devB.key && ia === ib) return;
    onAddLine({
      id: uid(),
      a: { key: devA.key, i: ia },
      b: { key: devB.key, i: ib },
      role: addRole,
      color: wiring[addRole]?.[2] || "#1d4ed8",
      gauge: addGauge,
    });
  };

  const handleExportPdf = () => {
    const { svgPages } = renderSchematicBookSvgs(p, routes);
    openSchematicPdfPrint(p, svgPages, {
      allGatesPassed: model.compliance.allGatesPassed,
      errorCount: model.compliance.errorCount,
    });
  };

  const nq = netQuery.trim().toLowerCase();
  const filteredConns = model.connections.filter(
    (c) =>
      !nq ||
      [c.wireNo, c.netName, c.fromTag, c.fromPin, c.toTag, c.toPin, c.roleLabel, c.gauge]
        .join(" ")
        .toLowerCase()
        .includes(nq),
  );
  const comp = model.compliance;

  return (
    <div className="schematic-wrap" style={{ flex: 1, minHeight: 0 }}>
      <div className="sch-tabs">
        <button className={viewMode === "sheets" ? "on" : ""} onClick={() => setViewMode("sheets")}>
          📐 自动合成原理图册 ({model.sheets.length} 页)
        </button>
        <button className={viewMode === "netlist" ? "on" : ""} onClick={() => setViewMode("netlist")}>
          🔍 接线校核与门禁 ({comp.errorCount ? `${comp.errorCount} 告警` : "门禁通过"})
        </button>
        <button className={potOpen ? "on" : ""} onClick={() => setPotOpen((v) => !v)}>
          ⚡ 电位点定义 ({model.potentials.length})
        </button>
        <span />
        {selectedKey && onLocateIn2D && (
          <button className="opt-apply" onClick={() => onLocateIn2D(selectedKey)}>
            定位所选器件到 2D/3D ↗
          </button>
        )}
        {viewMode === "sheets" && (
          <div className="tool-group" style={{ paddingRight: 8 }}>
            <button onClick={() => setSchZoom((z) => Math.max(0.65, +(z - 0.15).toFixed(2)))}>-</button>
            <button onClick={() => setSchZoom(1)}>{Math.round(schZoom * 100)}%</button>
            <button onClick={() => setSchZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))}>+</button>
            <button
              onClick={() => {
                if (!svgRef.current || !activeSheet) return;
                const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + svgRef.current.outerHTML;
                downloadText(`${p.name}_${activeSheet.pageCode.replace(/[=/+]/g, "_")}.svg`, xml, "image/svg+xml;charset=utf-8");
              }}
            >
              导出当前页 SVG
            </button>
            <button className="save" onClick={handleExportPdf}>
              导出整套原理图 PDF (A3 矢量)
            </button>
          </div>
        )}
      </div>
      {potOpen && (
        <div className="sch-pot-bar">
          <div className="sch-pot-list">
            <strong>当前可用电位点：</strong>
            {model.potentials.map((pt) => (
              <span key={pt.id || pt.name} className="sch-pot-chip" style={{ borderColor: pt.color }}>
                <i style={{ background: pt.color }} />
                <b>{pt.name}</b>
                <small>{pt.label}</small>
                {!pt.builtin && onUpdatePotentials && (
                  <button
                    title="移除自定义电位"
                    onClick={() =>
                      onUpdatePotentials((p.potentials || []).filter((x) => x.name !== pt.name))
                    }
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          {onUpdatePotentials && (
            <div className="sch-pot-add">
              <input
                value={newPot.name}
                placeholder="电位名称 (如 DC24+)"
                onChange={(e) => setNewPot({ ...newPot, name: e.target.value })}
              />
              <input
                value={newPot.label}
                placeholder="电压/用途说明"
                onChange={(e) => setNewPot({ ...newPot, label: e.target.value })}
              />
              <input
                type="color"
                value={newPot.color}
                style={{ width: 32, padding: 2 }}
                onChange={(e) => setNewPot({ ...newPot, color: e.target.value })}
              />
              <select
                value={newPot.gauge}
                onChange={(e) => setNewPot({ ...newPot, gauge: e.target.value })}
              >
                {["0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "Cat5e 网线"].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <button
                className="save"
                onClick={() => {
                  const nm = newPot.name.trim();
                  if (!nm) return;
                  const next = [
                    ...(p.potentials || []).filter((x) => x.name !== nm),
                    { id: "pot-" + uid(), ...newPot, name: nm, role: "control", builtin: false },
                  ];
                  onUpdatePotentials(next);
                  setNewPot({ ...newPot, name: "", label: "" });
                }}
              >
                + 添加电位点
              </button>
            </div>
          )}
        </div>
      )}

      {viewMode === "sheets" ? (
        <div className="sch-layout">
          <aside className="sch-sheet-nav">
            <div className="sch-nav-hdr">
              <b>图纸目录 ({model.sheets.length})</b>
              <span className={comp.allGatesPassed ? "badge-ok" : "badge-err"}>
                {comp.allGatesPassed ? "G1–G5✓" : `${comp.errorCount}异常`}
              </span>
            </div>
            <div className="sch-nav-list">
              {model.sheets.map((sh, idx) => (
                <button
                  key={sh.pageCode}
                  className={`sch-sheet-btn ${idx === safeSheetIdx ? "active" : ""}`}
                  onClick={() => setActiveSheetIdx(idx)}
                >
                  <div className="sch-sheet-top">
                    <b>P{sh.sheetNo}</b>
                    <span>{sh.pageCode}</span>
                  </div>
                  <div className="sch-sheet-ttl">{sh.title}</div>
                  <small>{sh.wireIds.length} 条连线</small>
                </button>
              ))}
            </div>
          </aside>
          <div className="sch-body">
            {activeSheet && (
              <SheetSvg
                svgRef={svgRef}
                p={p}
                model={model}
                sheet={activeSheet}
                selectedKey={selectedKey}
                selectedLine={selectedLine}
                pickItem={pickItem}
                pickLine={pickLine}
                onJumpSheet={(idx) => setActiveSheetIdx(idx)}
                zoom={schZoom}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="sch-body">
          <div style={{ width: "100%", maxWidth: 1180, alignSelf: "flex-start" }}>
            <div className="sch-gate-bar">
              {comp.gates.map((g) => (
                <div key={g.id} className={`sch-gate-pill ${g.passed ? "ok" : "fail"}`}>
                  <strong>{g.id} {g.name}</strong>
                  <span>{g.passed ? "✓ 通过" : `✕ ${g.detail}`}</span>
                </div>
              ))}
            </div>

            {(comp.issues.length > 0 || comp.toBeCalibrated.length > 0) && (
              <div className="sch-issue-panel">
                {comp.issues.map((iss, idx) => (
                  <div
                    key={`${iss.code}-${idx}`}
                    className={`sch-issue-row ${iss.level}`}
                    onClick={() => iss.deviceKey && pickItem && pickItem(iss.deviceKey)}
                  >
                    <b>[{iss.code}] {iss.title}</b>
                    <span>{iss.detail}</span>
                  </div>
                ))}
                {comp.toBeCalibrated.length > 0 && (
                  <div className="sch-calib-bar">
                    <strong>【整定】现场待整定项（未提供实测值时保持占位提示）：</strong>
                    {comp.toBeCalibrated.map((txt, idx) => (
                      <span key={idx}>{txt}</span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="sch-kpi-bar">
              <div className="sch-kpi-card">
                <b>{model.audit.totalDevices}</b>
                <span>在图元器件（=+{locCode}-*）</span>
              </div>
              <div className="sch-kpi-card">
                <b>{model.audit.coveredLines} / {model.audit.totalLines}</b>
                <span>原理图矢量覆盖（100%）</span>
              </div>
              <div className="sch-kpi-card">
                <b>{model.nets.length}</b>
                <span>等电位网络总数</span>
              </div>
              <div className={`sch-kpi-card ${model.audit.unroutedLines ? "warn" : ""}`}>
                <b>{model.audit.unroutedLines}</b>
                <span>未入槽（待布槽/调整）</span>
              </div>
              <div className={`sch-kpi-card ${model.audit.overloadedPins.length ? "warn" : ""}`}>
                <b>{model.audit.overloadedPins.length}</b>
                <span>单端子超2线告警</span>
              </div>
            </div>

            {onAddLine && wiredDevices.length >= 1 && (
              <div className="sch-add-wire">
                <strong>+ 原理图加线：</strong>
                <select
                  value={devA?.key || ""}
                  onChange={(e) => {
                    setAddAKey(e.target.value);
                    setAddAIdx(0);
                  }}
                >
                  {wiredDevices.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.fullTag} ({d.cat})
                    </option>
                  ))}
                </select>
                <select value={addAIdx} onChange={(e) => setAddAIdx(+e.target.value)}>
                  {(devA?.ports || []).map((pt) => (
                    <option key={pt.idx} value={pt.idx}>
                      {pt.name}
                    </option>
                  ))}
                </select>
                <span>→</span>
                <select
                  value={devB?.key || ""}
                  onChange={(e) => {
                    setAddBKey(e.target.value);
                    setAddBIdx(0);
                  }}
                >
                  {wiredDevices.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.fullTag} ({d.cat})
                    </option>
                  ))}
                </select>
                <select value={addBIdx} onChange={(e) => setAddBIdx(+e.target.value)}>
                  {(devB?.ports || []).map((pt) => (
                    <option key={pt.idx} value={pt.idx}>
                      {pt.name}
                    </option>
                  ))}
                </select>
                <select value={addRole} onChange={(e) => setAddRole(e.target.value)}>
                  {Object.entries(wiring).map(([rk, [rlbl]]) => (
                    <option key={rk} value={rk}>
                      {rlbl}
                    </option>
                  ))}
                </select>
                <select value={addGauge} onChange={(e) => setAddGauge(e.target.value)}>
                  {["0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²"].map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <button className="save" onClick={handleQuickAddWire}>
                  添加连线（同步 2D/3D）
                </button>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <input
                type="search"
                placeholder="按线号 / 电位 / 位号 / 端子 / 用途筛选..."
                value={netQuery}
                onChange={(e) => setNetQuery(e.target.value)}
                style={{ maxWidth: 320 }}
              />
              <span className="muted" style={{ fontSize: 12 }}>
                显示 {filteredConns.length} / {model.connections.length} 条电气连接（修改线号、线径或删线将实时重绘原理图并同步 2D/3D）
              </span>
            </div>

            <table className="sch-net-table">
              <thead>
                <tr>
                  <th>线号 / 等电位</th>
                  <th>源器件 (=+-) / 端子</th>
                  <th>目标器件 (=+-) / 端子</th>
                  <th>回路用途</th>
                  <th>线径</th>
                  <th>入槽路径</th>
                  <th>所在图页</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filteredConns.map((c) => {
                  const dA = model.byKey.get(c.fromKey);
                  const dB = model.byKey.get(c.toKey);
                  return (
                    <tr
                      key={c.id}
                      className={selectedLine === c.line ? "active" : ""}
                      onClick={() => pickLine && pickLine(c.line)}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          <input
                            value={c.line.wireNo || ""}
                            placeholder={c.wireNo}
                            style={{ width: 62, padding: "2px 5px", height: 24 }}
                            onChange={(e) => onUpdateLine && onUpdateLine(c.line.id, { wireNo: e.target.value })}
                          />
                          {(onSyncWireNo || onUpdateLine) && (
                            <button
                              title="将该等电位网络的所有连线统一同步为此线号"
                              style={{ padding: "2px 5px", fontSize: 10.5, height: 24 }}
                              onClick={() => {
                                const wn = c.line.wireNo || c.wireNo;
                                if (onSyncWireNo) onSyncWireNo(c.line.id, wn);
                                else {
                                  const res = syncEquipotentialWireNo(p, c.line.id, wn);
                                  onUpdateLine(c.line.id, { wireNo: wn });
                                }
                              }}
                            >
                              同电位
                            </button>
                          )}
                          {onUpdateLine && (
                            <select
                              title="一键绑定已定义的电位点"
                              value=""
                              style={{ width: 76, height: 24, fontSize: 11 }}
                              onChange={(e) => {
                                const pt = model.potentials.find((x) => x.name === e.target.value);
                                if (!pt) return;
                                onUpdateLine(c.line.id, {
                                  wireNo: pt.name,
                                  color: pt.color,
                                  role: pt.role || c.line.role,
                                  gauge: pt.gauge || c.line.gauge,
                                });
                              }}
                            >
                              <option value="">电位...</option>
                              {model.potentials.map((pt) => (
                                <option key={pt.name} value={pt.name}>{pt.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          style={{ padding: "2px 6px", fontWeight: 700, color: "var(--act)" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            pickItem && pickItem(c.fromKey);
                          }}
                        >
                          {dA?.fullTag || c.fromTag}
                        </button>
                        <span>/{c.fromPin}</span>
                      </td>
                      <td>
                        <button
                          style={{ padding: "2px 6px", fontWeight: 700, color: "var(--act)" }}
                          onClick={(e) => {
                            e.stopPropagation();
                            pickItem && pickItem(c.toKey);
                          }}
                        >
                          {dB?.fullTag || c.toTag}
                        </button>
                        <span>/{c.toPin}</span>
                      </td>
                      <td style={{ color: c.color, fontWeight: 600 }}>{c.roleLabel}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select
                          value={c.line.gauge || c.gauge}
                          style={{ height: 24, padding: "0 4px" }}
                          onChange={(e) => onUpdateLine && onUpdateLine(c.line.id, { gauge: e.target.value })}
                        >
                          {["0.5 mm²", "0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²", "10.0 mm²"].map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {c.routed ? (
                          <span style={{ color: "#059669", fontWeight: 600 }}>已入槽 {c.length}mm</span>
                        ) : (
                          <span style={{ color: "#dc2626", fontWeight: 600 }}>未入槽</span>
                        )}
                      </td>
                      <td>
                        {[...c.drawnOnSheets].map((code) => {
                          const sIdx = model.sheets.findIndex((s) => s.pageCode === code);
                          return (
                            <button
                              key={code}
                              style={{ padding: "1px 5px", fontSize: 11, marginRight: 3 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (sIdx >= 0) {
                                  setActiveSheetIdx(sIdx);
                                  setViewMode("sheets");
                                }
                              }}
                            >
                              {code}
                            </button>
                          );
                        })}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: 4 }}>
                          {onLocateIn2D && (
                            <button style={{ padding: "2px 6px", fontSize: 11 }} onClick={() => onLocateIn2D(c.fromKey)}>
                              2D定位
                            </button>
                          )}
                          {onDeleteLine && (
                            <button
                              className="cab-del"
                              style={{ padding: "2px 6px", fontSize: 11 }}
                              onClick={() => onDeleteLine(c.line.id)}
                            >
                              删线
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useRef } from "react";
import {
  NAMEPLATE_STYLES,
  NAMEPLATE_SPECS,
  NAMEPLATE_TEMPLATES,
  createDefaultNameplateFields,
  buildNameplateElements,
} from "../outputs/nameplate";

function resolveColor(token, pal, fallback) {
  if (!token) return fallback;
  if (token === "headBg") return pal.headBg;
  if (token === "accent") return pal.accent;
  if (token === "border") return pal.border;
  if (token === "fg") return pal.fg;
  if (token === "sub") return pal.sub;
  return token;
}

export default function NameplateStudio({
  p,
  onInsertMain,
  onAutoBtnPlates,
  onExportDxf,
  onExportCsv,
}) {
  const [leftTab, setLeftTab] = useState("fields"); // "fields" | "style"
  const [templateId, setTemplateId] = useState("gb_table");
  const [specId, setSpecId] = useState("160x80");
  const [style, setStyle] = useState("silver");
  const [styleTouched, setStyleTouched] = useState(false);
  const [pw, setPw] = useState(160);
  const [ph, setPh] = useState(80);
  const [mountHoles, setMountHoles] = useState(4);
  const [fields, setFields] = useState(() => createDefaultNameplateFields(p));
  const [elements, setElements] = useState(() =>
    buildNameplateElements({
      templateId: "gb_table",
      w: 160,
      h: 80,
      fields: createDefaultNameplateFields(p),
      mountHoles: 4,
    }),
  );
  const [selId, setSelId] = useState(() => elements[1]?.id || "");
  const [editingKey, setEditingKey] = useState(null);
  const svgRef = useRef(null);
  const dragRef = useRef(null);

  const pal = NAMEPLATE_STYLES[style] || NAMEPLATE_STYLES.black;
  const sel = elements.find((el) => el.id === selId) || null;
  const existingPlates = p.items.filter((o) => o.face === 1 && o.cat === "铭牌");
  const tplMeta = NAMEPLATE_TEMPLATES.find((t) => t.id === templateId);

  const rebuild = (nextTpl, nextW, nextH, nextFields, nextHoles) => {
    setElements((prev) => {
      const manuals = prev.filter((el) => el.manual);
      const autos = buildNameplateElements({
        templateId: nextTpl,
        w: nextW,
        h: nextH,
        fields: nextFields,
        mountHoles: nextHoles,
      });
      return [...autos, ...manuals];
    });
  };

  const toPlateCoords = (e) => {
    const rect = svgRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * pw,
      y: ((e.clientY - rect.top) / rect.height) * ph,
    };
  };

  const updateEl = (id, patch) => {
    setElements((prev) => prev.map((el) => (el.id === id ? { ...el, ...patch } : el)));
  };

  const handleTemplateChange = (nextTpl) => {
    setTemplateId(nextTpl);
    const meta = NAMEPLATE_TEMPLATES.find((t) => t.id === nextTpl);
    if (!styleTouched && meta?.recommendedStyle) {
      setStyle(meta.recommendedStyle);
    }
    rebuild(nextTpl, pw, ph, fields, mountHoles);
  };

  const handleSpecChange = (nextSpecId) => {
    setSpecId(nextSpecId);
    const sp = NAMEPLATE_SPECS.find((s) => s.id === nextSpecId);
    if (!sp) return;
    setPw(sp.w);
    setPh(sp.h);
    setMountHoles(sp.holes);
    rebuild(templateId, sp.w, sp.h, fields, sp.holes);
  };

  const handleSizeChange = (nextW, nextH) => {
    const cw = Math.max(30, Math.min(400, Number(nextW) || 160));
    const ch = Math.max(14, Math.min(300, Number(nextH) || 80));
    setSpecId("custom");
    setPw(cw);
    setPh(ch);
    rebuild(templateId, cw, ch, fields, mountHoles);
  };

  const handleHolesChange = (nextHoles) => {
    const nh = Number(nextHoles);
    setMountHoles(nh);
    rebuild(templateId, pw, ph, fields, nh);
  };

  const updateField = (key, patch) => {
    const nextFields = fields.map((f) => (f.key === key ? { ...f, ...patch } : f));
    setFields(nextFields);
    rebuild(templateId, pw, ph, nextFields, mountHoles);
  };

  const addCustomField = () => {
    const k = "custom_" + Date.now().toString(36).slice(-4);
    const nextFields = [
      ...fields,
      {
        key: k,
        label: "自定义项",
        value: "参数值",
        enabled: true,
        role: "param",
        custom: true,
        presets: [],
      },
    ];
    setFields(nextFields);
    rebuild(templateId, pw, ph, nextFields, mountHoles);
  };

  const removeCustomField = (key) => {
    const nextFields = fields.filter((f) => f.key !== key);
    setFields(nextFields);
    rebuild(templateId, pw, ph, nextFields, mountHoles);
  };

  const addElement = (type) => {
    const id = "el_" + Date.now().toString(36).slice(-4);
    const nextEl =
      type === "divider"
        ? { id, manual: true, type: "divider", x: 10, y: Math.round(ph / 2), w: Math.max(24, pw - 20), h: 0.9, color: "" }
        : type === "badge"
          ? { id, manual: true, type: "badge", text: "IP54", x: 10, y: 8, w: 20, h: 7.5, fontSize: 3.2, color: "" }
          : { id, manual: true, type: "text", text: "新增标注文字", x: pw / 2, y: Math.round(ph * 0.6), fontSize: 4.8, align: "center", bold: false, color: "" };
    setElements((prev) => [...prev, nextEl]);
    setSelId(id);
  };

  const resetTemplate = () => {
    setEditingKey(null);
    const defFields = createDefaultNameplateFields(p);
    setFields(defFields);
    const autos = buildNameplateElements({
      templateId,
      w: pw,
      h: ph,
      fields: defFields,
      mountHoles,
    });
    setElements(autos);
    setSelId(autos[1]?.id || autos[0]?.id || "");
  };

  const loadExisting = (np) => {
    setEditingKey(np.key);
    setPw(np.w);
    setPh(np.h);
    const m = np.plateMeta || {};
    if (m.style) {
      setStyle(m.style);
      setStyleTouched(true);
    }
    if (m.templateId) setTemplateId(m.templateId);
    if (m.specId) setSpecId(m.specId);
    else {
      const matched = NAMEPLATE_SPECS.find((s) => s.w === np.w && s.h === np.h);
      setSpecId(matched ? matched.id : "custom");
    }
    if (m.mountHoles !== undefined) setMountHoles(Number(m.mountHoles));
    else setMountHoles(m.variant === "main" || np.h >= 32 ? 4 : 2);

    if (Array.isArray(m.fields) && m.fields.length) {
      setFields(JSON.parse(JSON.stringify(m.fields)));
    } else {
      const migrated = createDefaultNameplateFields(p).map((f) => {
        if (f.key === "deviceName" && (m.title || np.name)) return { ...f, value: m.title || np.name };
        if (f.key === "voltage" && m.voltage) return { ...f, value: m.voltage };
        if (f.key === "serial" && m.serial) return { ...f, value: m.serial };
        if (f.key === "maker" && m.maker) return { ...f, value: m.maker };
        return f;
      });
      setFields(migrated);
    }

    if (Array.isArray(m.elements) && m.elements.length) {
      const cloned = JSON.parse(JSON.stringify(m.elements));
      setElements(cloned);
      setSelId(cloned[0].id);
    } else {
      const autos = buildNameplateElements({
        templateId: m.templateId || "classic_center",
        w: np.w,
        h: np.h,
        fields: createDefaultNameplateFields(p),
        mountHoles: m.variant === "main" || np.h >= 32 ? 4 : 2,
      });
      setElements(autos);
      setSelId(autos[0]?.id || "");
    }
  };

  const scalePx = Math.min(4.8, Math.max(2.4, 540 / Math.max(80, pw)));
  const titleValue =
    fields.find((f) => f.key === "deviceName")?.value ||
    elements.find((el) => el.type === "text")?.text ||
    p.name;
  const makerValue = fields.find((f) => f.key === "maker")?.value || "PanelMind";
  const voltageValue = fields.find((f) => f.key === "voltage")?.value || "AC380V";
  const serialValue = fields.find((f) => f.key === "serial")?.value || "";
  const currentValue = fields.find((f) => f.key === "current")?.value || "";
  const ipValue = fields.find((f) => f.key === "ip")?.value || "";

  const holePoints =
    mountHoles === 4
      ? [
          [4.2, 4.2],
          [pw - 4.2, 4.2],
          [4.2, ph - 4.2],
          [pw - 4.2, ph - 4.2],
        ]
      : mountHoles === 2
        ? [
            [3.2, ph / 2],
            [pw - 3.2, ph / 2],
          ]
        : [];

  return (
    <div className="np-studio">
      <div className="np-topbar">
        <div className="np-group">
          <strong>铭牌排版工作台</strong>
          <span className="np-status-pill">
            {tplMeta?.label.split("（")[0]} · {pw}×{ph} mm · {pal.label.split("（")[0]} ·{" "}
            {mountHoles === 0 ? "背胶" : `${mountHoles}孔`}
          </span>
        </div>
        <div className="np-group">
          <button
            className="save"
            onClick={() =>
              onInsertMain({
                editingKey,
                style,
                templateId,
                specId,
                mountHoles,
                w: pw,
                h: ph,
                title: titleValue,
                voltage: voltageValue,
                power: `${currentValue} ${ipValue}`.trim(),
                serial: serialValue,
                maker: makerValue,
                fields,
                elements,
              })
            }
          >
            {editingKey ? "更新柜门铭牌" : "插入到前柜门"}
          </button>
          <button className="opt-apply" onClick={() => onAutoBtnPlates(style)}>
            一键配按钮小铭牌
          </button>
          <button onClick={onExportDxf}>雕刻 DXF</button>
          <button onClick={onExportCsv}>铭牌 CSV</button>
        </div>
      </div>

      <div className="np-body">
        <div className="np-left-panel">
          <div className="np-tabs">
            <button className={leftTab === "fields" ? "active" : ""} onClick={() => setLeftTab("fields")}>
              常用内容 ({fields.filter((f) => f.enabled).length})
            </button>
            <button className={leftTab === "style" ? "active" : ""} onClick={() => setLeftTab("style")}>
              样式与规格
            </button>
          </div>

          {leftTab === "fields" ? (
            <div className="np-fields-panel">
              <div className="np-fields-head">
                <span className="muted" style={{ fontSize: 11.5 }}>
                  勾选即显示，右侧参数可直接修改
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button onClick={() => rebuild(templateId, pw, ph, fields, mountHoles)}>重排</button>
                  <button onClick={addCustomField}>+ 自定义</button>
                  <button onClick={resetTemplate}>重置</button>
                </div>
              </div>
              <div className="np-fields-list">
                {fields.map((f) => (
                  <div key={f.key} className={`np-field-row ${f.enabled ? "" : "disabled"}`}>
                    <input
                      type="checkbox"
                      checked={!!f.enabled}
                      onChange={(e) => updateField(f.key, { enabled: e.target.checked })}
                      title="勾选显示在铭牌上"
                    />
                    {f.custom ? (
                      <input
                        className="np-field-custom-lbl"
                        value={f.label}
                        onChange={(e) => updateField(f.key, { label: e.target.value })}
                      />
                    ) : (
                      <span className="np-field-lbl" title={f.label}>
                        {f.label}
                      </span>
                    )}
                    <input
                      className="np-field-val"
                      value={f.value}
                      list={f.presets?.length ? `np-p-${f.key}` : undefined}
                      placeholder={`输入${f.label}`}
                      onChange={(e) => updateField(f.key, { value: e.target.value })}
                    />
                    {f.presets?.length > 0 && (
                      <datalist id={`np-p-${f.key}`}>
                        {f.presets.map((pv) => (
                          <option key={pv} value={pv} />
                        ))}
                      </datalist>
                    )}
                    {f.custom && (
                      <button className="np-field-del" title="删除自定义项" onClick={() => removeCustomField(f.key)}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="np-style-panel">
              <div className="np-sec">
                <h5>1. 铭牌排版样式</h5>
                <div className="np-tpl-grid">
                  {NAMEPLATE_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      className={`np-tpl-card ${templateId === t.id ? "active" : ""}`}
                      onClick={() => handleTemplateChange(t.id)}
                    >
                      <b>{t.label.split("（")[0]}</b>
                      <span>{t.label.includes("（") ? t.label.split("（")[1].replace("）", "") : "标准排版"}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="np-sec">
                <h5>2. 常用物理规格 (mm)</h5>
                <div className="np-spec-pills">
                  {NAMEPLATE_SPECS.map((sp) => (
                    <button
                      key={sp.id}
                      className={specId === sp.id ? "active" : ""}
                      title={sp.label}
                      onClick={() => handleSpecChange(sp.id)}
                    >
                      {sp.w}×{sp.h}
                    </button>
                  ))}
                </div>
                <div className="fields" style={{ marginTop: 6 }}>
                  <label>
                    自定义宽
                    <input type="number" min="30" max="400" value={pw} onChange={(e) => handleSizeChange(e.target.value, ph)} />
                  </label>
                  <label>
                    自定义高
                    <input type="number" min="14" max="300" value={ph} onChange={(e) => handleSizeChange(pw, e.target.value)} />
                  </label>
                </div>
              </div>

              <div className="np-sec">
                <h5>3. 材质与工艺底色</h5>
                <div className="np-swatch-grid">
                  {Object.entries(NAMEPLATE_STYLES).map(([k, v]) => (
                    <button
                      key={k}
                      className={`np-swatch-btn ${style === k ? "active" : ""}`}
                      onClick={() => {
                        setStyle(k);
                        setStyleTouched(true);
                      }}
                    >
                      <em style={{ background: v.bg, color: v.fg, borderColor: v.border }}>Aa</em>
                      <span>{v.label.split("（")[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="np-sec">
                <h5>4. 固定安装孔</h5>
                <div className="np-hole-seg">
                  {[
                    [4, "四角 4 孔"],
                    [2, "左右 2 孔"],
                    [0, "无孔背胶"],
                  ].map(([hc, lbl]) => (
                    <button key={hc} className={mountHoles === hc ? "active" : ""} onClick={() => handleHolesChange(hc)}>
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="np-canvas-wrap">
          <div className="np-canvas-tools">
            <span className="np-hint" style={{ margin: 0 }}>
              1:1 比例实时预览（点击或拖拽画布元素调整位置）
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={() => addElement("text")}>+ 自由文字</button>
              <button onClick={() => addElement("divider")}>+ 分割线</button>
              <button onClick={() => addElement("badge")}>+ 徽标</button>
              <button onClick={() => rebuild(templateId, pw, ph, fields, mountHoles)}>自动对齐</button>
            </div>
          </div>

          <svg
            ref={svgRef}
            width={pw * scalePx}
            height={ph * scalePx}
            viewBox={`0 0 ${pw} ${ph}`}
            className="np-canvas"
            onPointerMove={(e) => {
              if (!dragRef.current) return;
              const pt = toPlateCoords(e);
              const d = dragRef.current;
              updateEl(d.id, {
                x: Math.round((d.origX + (pt.x - d.startX)) * 10) / 10,
                y: Math.round((d.origY + (pt.y - d.startY)) * 10) / 10,
              });
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerLeave={() => {
              dragRef.current = null;
            }}
          >
            <defs>
              <linearGradient id="npGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={pal.bg1} />
                <stop offset="55%" stopColor={pal.bg2} />
                <stop offset="100%" stopColor={pal.bg3 || pal.bg2} />
              </linearGradient>
            </defs>
            <rect x="0" y="0" width={pw} height={ph} rx="2" fill="url(#npGrad)" stroke={pal.border} strokeWidth="0.8" />
            <rect x="1.8" y="1.8" width={pw - 3.6} height={ph - 3.6} rx="1.2" fill="none" stroke={pal.border} strokeWidth="0.35" strokeOpacity="0.7" />
            {holePoints.map(([rx, ry], idx) => (
              <g key={idx}>
                <circle cx={rx} cy={ry} r="1.45" fill="#cbd5e1" stroke="#475569" strokeWidth="0.3" />
                <line x1={rx - 0.8} y1={ry} x2={rx + 0.8} y2={ry} stroke="#334155" strokeWidth="0.3" />
              </g>
            ))}

            {elements.map((el) => {
              const active = el.id === selId;
              const startDrag = (e) => {
                e.stopPropagation();
                setSelId(el.id);
                const pt = toPlateCoords(e);
                dragRef.current = { id: el.id, startX: pt.x, startY: pt.y, origX: el.x, origY: el.y };
              };
              if (el.type === "rect") {
                const fillCol = resolveColor(el.fill || el.fillToken, pal, "none");
                const strokeCol =
                  el.strokeToken === "none" ? "none" : resolveColor(el.stroke || el.strokeToken, pal, pal.border);
                return (
                  <g key={el.id} style={{ cursor: "move" }} onPointerDown={startDrag}>
                    <rect
                      x={el.x}
                      y={el.y}
                      width={el.w || 20}
                      height={el.h || 10}
                      rx={el.rx || 0}
                      fill={fillCol}
                      stroke={strokeCol}
                      strokeWidth={el.strokeWidth || 0.4}
                    />
                    {active && (
                      <rect
                        x={el.x - 0.8}
                        y={el.y - 0.8}
                        width={(el.w || 20) + 1.6}
                        height={(el.h || 10) + 1.6}
                        fill="none"
                        stroke="#00e5cf"
                        strokeWidth="0.45"
                        strokeDasharray="1.5 1.5"
                      />
                    )}
                  </g>
                );
              }
              if (el.type === "vline") {
                const vCol = el.color || resolveColor(el.tone, pal, pal.border);
                return (
                  <g key={el.id} style={{ cursor: "move" }} onPointerDown={startDrag}>
                    <rect x={el.x} y={el.y} width={Math.max(0.35, el.w || 0.4)} height={el.h || 10} fill={vCol} />
                    {active && (
                      <rect
                        x={el.x - 1}
                        y={el.y - 0.5}
                        width={2.4}
                        height={(el.h || 10) + 1}
                        fill="none"
                        stroke="#00e5cf"
                        strokeWidth="0.45"
                        strokeDasharray="1.2 1.2"
                      />
                    )}
                  </g>
                );
              }
              if (el.type === "divider") {
                const divCol = el.color || (el.tone === "border" ? pal.border : pal.accent);
                return (
                  <g key={el.id} style={{ cursor: "move" }} onPointerDown={startDrag}>
                    <rect
                      x={el.x}
                      y={el.y}
                      width={el.w || pw - 20}
                      height={Math.max(0.35, el.h || 0.9)}
                      fill={divCol}
                    />
                    {active && (
                      <rect
                        x={el.x - 1}
                        y={el.y - 1.2}
                        width={(el.w || pw - 20) + 2}
                        height={Math.max(2.4, (el.h || 1) + 2.4)}
                        fill="none"
                        stroke="#00e5cf"
                        strokeWidth="0.45"
                        strokeDasharray="1.5 1.5"
                      />
                    )}
                  </g>
                );
              }
              if (el.type === "badge") {
                const bw = el.w || 24;
                const bh = el.h || 8;
                return (
                  <g key={el.id} style={{ cursor: "move" }} onPointerDown={startDrag}>
                    <rect
                      x={el.x}
                      y={el.y}
                      width={bw}
                      height={bh}
                      rx="1"
                      fill={pal.headBg}
                      stroke={el.color || pal.accent}
                      strokeWidth="0.45"
                    />
                    <text
                      x={el.x + bw / 2}
                      y={el.y + bh * 0.7}
                      textAnchor="middle"
                      fontSize={el.fontSize || 3.4}
                      fontWeight="bold"
                      fill={el.color || pal.accent}
                    >
                      {el.text}
                    </text>
                    {active && (
                      <rect
                        x={el.x - 1}
                        y={el.y - 1}
                        width={bw + 2}
                        height={bh + 2}
                        fill="none"
                        stroke="#00e5cf"
                        strokeWidth="0.45"
                        strokeDasharray="1.5 1.5"
                      />
                    )}
                  </g>
                );
              }
              const anchor = el.align === "left" ? "start" : el.align === "right" ? "end" : "middle";
              const txtCol = el.color || (el.tone === "sub" ? pal.sub : el.tone === "accent" ? pal.accent : pal.fg);
              return (
                <g key={el.id} style={{ cursor: "move" }} onPointerDown={startDrag}>
                  <text
                    x={el.x}
                    y={el.y}
                    textAnchor={anchor}
                    fontSize={el.fontSize || 5}
                    fontWeight={el.bold === false ? "normal" : "bold"}
                    fill={txtCol}
                  >
                    {el.text}
                  </text>
                  {active && (
                    <circle cx={el.x} cy={el.y - (el.fontSize || 5) * 0.35} r="2.0" fill="none" stroke="#00e5cf" strokeWidth="0.55" />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="np-props">
          <h4>元素属性微调</h4>
          {sel ? (
            <div className="np-prop-form">
              {(sel.type === "text" || sel.type === "badge") && (
                <label>
                  内容文本
                  <input value={sel.text || ""} onChange={(e) => updateEl(sel.id, { text: e.target.value })} />
                </label>
              )}
              <div className="fields">
                <label>
                  X (mm)
                  <input type="number" step="0.5" value={sel.x} onChange={(e) => updateEl(sel.id, { x: +e.target.value || 0 })} />
                </label>
                <label>
                  Y (mm)
                  <input type="number" step="0.5" value={sel.y} onChange={(e) => updateEl(sel.id, { y: +e.target.value || 0 })} />
                </label>
                {sel.type === "divider" || sel.type === "rect" ? (
                  <label>
                    宽 W (mm)
                    <input type="number" step="0.5" value={sel.w || 20} onChange={(e) => updateEl(sel.id, { w: +e.target.value || 10 })} />
                  </label>
                ) : sel.type === "vline" ? (
                  <label>
                    高 H (mm)
                    <input type="number" step="0.5" value={sel.h || 10} onChange={(e) => updateEl(sel.id, { h: +e.target.value || 10 })} />
                  </label>
                ) : (
                  <label>
                    字号 (mm)
                    <input type="number" step="0.2" min="2" max="24" value={sel.fontSize || 5} onChange={(e) => updateEl(sel.id, { fontSize: +e.target.value || 4 })} />
                  </label>
                )}
                <label>
                  自定义颜色
                  <select value={sel.color || ""} onChange={(e) => updateEl(sel.id, { color: e.target.value })}>
                    <option value="">随底板自动配色</option>
                    <option value="#f8fafc">纯白</option>
                    <option value="#14b8a6">工业青</option>
                    <option value="#facc15">警示黄</option>
                    <option value="#ef4444">警示红</option>
                    <option value="#0f172a">深炭黑</option>
                  </select>
                </label>
              </div>
              {sel.type === "text" && (
                <div className="fields">
                  <label>
                    对齐方式
                    <select value={sel.align || "center"} onChange={(e) => updateEl(sel.id, { align: e.target.value })}>
                      <option value="center">居中</option>
                      <option value="left">左对齐</option>
                      <option value="right">右对齐</option>
                    </select>
                  </label>
                  <label style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14 }}>
                    <input type="checkbox" style={{ width: "auto" }} checked={sel.bold !== false} onChange={(e) => updateEl(sel.id, { bold: e.target.checked })} />
                    加粗字体
                  </label>
                </div>
              )}
              <button
                className="cab-del"
                style={{ marginTop: 8, width: "100%" }}
                onClick={() => {
                  setElements((prev) => prev.filter((el) => el.id !== sel.id));
                  setSelId("");
                }}
              >
                删除当前元素
              </button>
            </div>
          ) : (
            <p className="muted">点击画布中的元素进行微调，或切换左侧「常用内容 / 样式与规格」。</p>
          )}

          {existingPlates.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <h4>已放置在前门的铭牌 ({existingPlates.length})</h4>
              <div className="np-placed-list">
                {existingPlates.map((np) => (
                  <button
                    key={np.key}
                    className={editingKey === np.key ? "active" : ""}
                    onClick={() => loadExisting(np)}
                  >
                    {np.tag} · {np.plateMeta?.title || np.name} ({np.w}×{np.h})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState } from "react";
import { templates } from "../core/engineering";
import { blank } from "../core/model";
import { insertCircuit } from "../engine/circuits";
import { autoLayout, autoWireByPotential, syncCabinetDefaults } from "../engine/auto";
import { buildTerminalStrip, findTerminalRailSpot } from "../core/terminals";

const POPULAR_CABINETS = [
  { id: "标准控制柜 · 1800 系列 800×1800×600", badge: "推荐标准", desc: "最常用 1800 落地控制柜" },
  { id: "标准控制柜 · 1800 系列 600×1800×500", badge: "1800紧凑", desc: "单门小型 PLC 落地柜" },
  { id: "威图柜 · VX25 800×2000×600", badge: "2000标准", desc: "2000mm 高容量自动化柜" },
  { id: "标准控制柜 · 1800 系列 1200×1800×600", badge: "双门宽柜", desc: "多轴变频/大功率控制柜" },
  { id: "GGD 柜 800×2200×800", badge: "配电型", desc: "2200mm GGD 动力配电柜" },
  { id: "基业箱 · JXF 参考 600×800×250", badge: "壁挂箱", desc: "现场小型控制/接线箱" },
];

export function OnboardingWizard({ open, onClose, onCreate, parts }) {
  const [name, setName] = useState("1# PLC 控制柜");
  const [tplId, setTplId] = useState("标准控制柜 · 1800 系列 800×1800×600");
  const [customDims, setCustomDims] = useState({ width: 800, height: 1800, depth: 600, w: 700, h: 1680 });
  const [preset, setPreset] = useState("plc_demo");
  const [defPeN, setDefPeN] = useState(true);
  const [defRelays, setDefRelays] = useState(false);

  if (!open) return null;

  const isCustom = tplId === "__custom__";
  const chosen = isCustom
    ? { id: "自定义尺寸", ...customDims }
    : templates.find((t) => t.id === tplId) || templates[0];

  const handleCreate = () => {
    let proj = {
      ...blank(name.trim() || "未命名控制柜"),
      box: isCustom ? "" : chosen.id,
      width: Math.max(200, Number(chosen.width) || 800),
      height: Math.max(200, Number(chosen.height) || 1800),
      depth: Math.max(120, Number(chosen.depth) || 600),
      w: Math.max(150, Number(chosen.w) || 700),
      h: Math.max(150, Number(chosen.h) || 1680),
    };

    if (preset !== "blank") {
      proj = insertCircuit(proj, parts, "power");
      if (preset === "plc_demo") {
        const plcMain = parts.find((o) => o.cat === "PLC" && o.w >= 70 && o.pins?.length >= 8);
        const plcExp = parts.find((o) => o.cat === "PLC" && o.w <= 48 && o.pins?.length >= 6);
        if (plcMain) proj.items.push({ ...plcMain, key: `${Date.now()}_plc`, tag: "A1", face: 0, x: 40, y: 260 });
        if (plcExp) proj.items.push({ ...plcExp, key: `${Date.now()}_plce`, tag: "A2", face: 0, x: 140, y: 260 });
      }
      proj = insertCircuit(proj, parts, "motor");
      proj = insertCircuit(proj, parts, "door");
      proj = autoLayout(proj).project;
      const stripProbe = buildTerminalStrip({
        tag: "X1",
        seriesId: "uk25",
        count: 16,
        endClamps: true,
        endCover: true,
        markerHolder: true,
        presetType: "io",
      });
      const pos = findTerminalRailSpot(proj, stripProbe.w, stripProbe.h);
      proj.items.push({ ...stripProbe, x: pos.x, y: pos.y });
      proj = autoWireByPotential(proj).project;
    }

    proj = syncCabinetDefaults(proj, parts, {
      peBar: defPeN,
      nBar: defPeN,
      relayBank: defRelays,
    });

    try {
      localStorage.setItem("panelmind_onboarded_v1", "1");
    } catch {}
    onCreate(proj);
    onClose();
  };

  return (
    <div className="guide-backdrop" onClick={onClose}>
      <div className="guide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guide-hdr">
          <div>
            <h3>新建控制柜工程向导</h3>
            <p className="muted">选择标准柜体规格与起步模板，一键完成 2D 布局、3D 装配与自动布线</p>
          </div>
          <button
            onClick={() => {
              try {
                localStorage.setItem("panelmind_onboarded_v1", "1");
              } catch {}
              onClose();
            }}
          >
            跳过 / 关闭
          </button>
        </div>

        <div className="guide-body">
          <div className="wizard-top-grid">
            <label>
              工程 / 柜体名称
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：1# 恒压供水控制柜" />
            </label>
            <label>
              全部标准柜体模板（宽×高×深）
              <select value={tplId} onChange={(e) => setTplId(e.target.value)}>
                <option value="__custom__">自定义柜体尺寸...</option>
                {[...new Set(templates.map((t) => t.group))].map((g) => (
                  <optgroup key={g} label={g}>
                    {templates
                      .filter((t) => t.group === g)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.width}×{t.height}×{t.depth}（板 {t.w}×{t.h}）
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
          {isCustom && (
            <div className="wizard-custom-dims">
              {[
                ["width", "柜宽(mm)"],
                ["height", "柜高(mm)"],
                ["depth", "柜深(mm)"],
                ["w", "板宽(mm)"],
                ["h", "板高(mm)"],
              ].map(([k, lbl]) => (
                <label key={k}>
                  {lbl}
                  <input
                    type="number"
                    min="120"
                    max="4000"
                    value={customDims[k]}
                    onChange={(e) => setCustomDims({ ...customDims, [k]: +e.target.value || 600 })}
                  />
                </label>
              ))}
            </div>
          )}

          <b className="guide-sec-lbl">1. 常用标准控制柜快选（含 1800 系列）</b>
          <div className="wizard-cards">
            {POPULAR_CABINETS.map((c) => {
              const t = templates.find((item) => item.id === c.id);
              if (!t) return null;
              return (
                <button
                  key={c.id}
                  className={`wizard-card ${tplId === c.id ? "active" : ""}`}
                  onClick={() => setTplId(c.id)}
                >
                  <div className="wizard-card-top">
                    <strong>{t.width}×{t.height}×{t.depth}</strong>
                    <span>{c.badge}</span>
                  </div>
                  <small>{c.desc} · 安装板 {t.w}×{t.h} mm</small>
                </button>
              );
            })}
          </div>

          <b className="guide-sec-lbl">2. 起步配置方案</b>
          <div className="wizard-presets">
            {[
              ["plc_demo", "PLC 控制柜标准起步（推荐）", "预置电源 + PLC CPU/扩展模块 + 电机回路 + 16位端子排 + 门板按钮并自动布线"],
              ["motor_demo", "起保停控制柜起步", "预置总进线电源 + 电机起保停回路 + 前门控制按钮并自动布局"],
              ["blank", "空白标准柜", "仅初始化 1800/2000 标准柜体与安装板尺寸，自由拖拽元器件"],
            ].map(([id, title, desc]) => (
              <button key={id} className={`wizard-preset ${preset === id ? "active" : ""}`} onClick={() => setPreset(id)}>
                <b>{title}</b>
                <span>{desc}</span>
              </button>
            ))}
          </div>

          <b className="guide-sec-lbl">3. 柜体默认配电排与控制继电器（可在右侧属性面板随时增减）</b>
          <div className="acc-list" style={{ marginTop: 6 }}>
            <label>
              <input type="checkbox" checked={defPeN} onChange={(e) => setDefPeN(e.target.checked)} />
              默认配置 PE 接地铜排 + N 零线铜排（星形接零/接地）
            </label>
            <label>
              <input type="checkbox" checked={defRelays} onChange={(e) => setDefRelays(e.target.checked)} />
              默认配置 4 路中间继电器控制组（施耐德 RXM2LB2BD 24VDC）
            </label>
          </div>
        </div>

        <div className="guide-ftr">
          <span className="muted">
            当前选定：{chosen.id} · 安装板 {chosen.w}×{chosen.h} mm
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={onClose}>取消</button>
            <button className="save" onClick={handleCreate}>
              创建控制柜工程
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HelpModal({ open, onClose, onRestartWizard }) {
  const [tab, setTab] = useState("workflow");
  if (!open) return null;

  return (
    <div className="guide-backdrop" onClick={onClose}>
      <div className="guide-modal help-modal" onClick={(e) => e.stopPropagation()}>
        <div className="guide-hdr">
          <div>
            <h3>PanelMind 操作帮助与设计规范（F1）</h3>
            <p className="muted">控制柜 2D 排布 · 3D 立体装配 · 端子排自动生成 · EPLAN/GB 原理图</p>
          </div>
          <button onClick={onClose}>关闭 (Esc)</button>
        </div>

        <div className="np-tabs" style={{ padding: "0 16px" }}>
          <button className={tab === "workflow" ? "active" : ""} onClick={() => setTab("workflow")}>
            设计流程引导
          </button>
          <button className={tab === "shortcuts" ? "active" : ""} onClick={() => setTab("shortcuts")}>
            快捷键与工具
          </button>
          <button className={tab === "gb" ? "active" : ""} onClick={() => setTab("gb")}>
            国标与防错校验
          </button>
        </div>

        <div className="guide-body">
          {tab === "workflow" && (
            <div className="help-steps">
              <div><b>① 选型建柜：</b>点击顶部「新建」或「柜体配置」选择 1800 / VX25 / GGD / AE 等标准控制柜模板。</div>
              <div><b>② 器件选型与端子排：</b>从左侧器件库拖入 PLC、断路器、接触器等；点击工具栏「端子排」一键生成带固定端挡（EW35）、端板（D-UK）与标记座（KLM）的完整端子排。</div>
              <div><b>③ 智能布局与防重叠：</b>点击「智能优化 → 一键自动分区布局」；2D 中若出现元件重叠将自动标红，元件距横线槽 &lt; 20 mm 会标注橙红告警。</div>
              <div><b>④ 自动布线（含 PLC I/O）：</b>点击「智能优化 → 一键自动连线」，自动连接主回路三相、+24V/0V 电源、PE/N 汇流排以及 PLC 主机/扩展模块到端子排的全部 I/O 线，2D 与 3D 同步展示。</div>
              <div><b>⑤ 原理图与铭牌加工：</b>切换「原理图」查看 EPLAN 风格多页图纸或导出 SVG；切换「铭牌工作台」勾选常用字段与样式模板生成雕刻 DXF 与清单。</div>
            </div>
          )}

          {tab === "shortcuts" && (
            <div className="help-grid">
              <div><kbd>V</kbd><span>选择工具（拖拽/框选/对齐）</span></div>
              <div><kbd>H</kbd><span>平移画布（也可用鼠标中键）</span></div>
              <div><kbd>R</kbd><span>绘制 35mm DIN 导轨</span></div>
              <div><kbd>D</kbd><span>绘制 50×50mm 线槽</span></div>
              <div><kbd>W</kbd><span>手动接线（自动识别线径与颜色）</span></div>
              <div><kbd>P</kbd><span>显示/隐藏全部端子接线点</span></div>
              <div><kbd>1 ~ 5</kbd><span>切换 2D / 分屏 / 3D / 原理图 / 铭牌</span></div>
              <div><kbd>B</kbd><span>隐藏 / 弹出左侧器件库面板</span></div>
              <div><kbd>Ctrl+Z / Y</kbd><span>撤销 / 重做上一步</span></div>
              <div><kbd>Ctrl+C / V / D</kbd><span>复制 / 粘贴 / 原位复刻器件</span></div>
              <div><kbd>方向键</kbd><span>1mm 微移器件（Shift+方向 0.5mm）</span></div>
              <div><kbd>Delete</kbd><span>删除选中器件或连线</span></div>
              <div><kbd>F1 / Esc</kbd><span>打开帮助 / 退出当前模式或弹窗</span></div>
            </div>
          )}

          {tab === "gb" && (
            <div className="help-steps">
              <div><b>GB 5226.1 槽轨净距 ≥ 25 mm：</b>导轨与相邻横线槽净距建议不小于 25 mm；有接线端子器件距横线槽 &lt; 20 mm 时，2D 界面实时橙红预警，确保打线与号牌穿套操作空间。</div>
              <div><b>2D 零重叠防呆：</b>安装板或前门上任意器件之间、器件与线槽之间若发生几何重叠，2D 图元立即高亮红框并提示「重叠」。</div>
              <div><b>GB 5226.1 §12.2 线径校核：</b>动力及 PE 地线 ≥ 1.5 mm²，跨门活动软线 ≥ 1.0 mm²，控制线 ≥ 0.75 mm²。</div>
              <div><b>GB/T 7251.1 单端子压接：</b>同一端子最多压接 2 根导线，超额自动告警提示转接端子排。</div>
            </div>
          )}
        </div>

        <div className="guide-ftr">
          <button
            className="opt-apply"
            onClick={() => {
              onClose();
              onRestartWizard();
            }}
          >
            启动新建柜体引导向导
          </button>
          <button className="save" onClick={onClose}>
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}

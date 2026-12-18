import React from "react";
import { TERMINAL_SERIES, placeTerminalStrip } from "../core/terminals";
import { autoWireByPotential } from "../engine/auto";

export default function TerminalModal({
  p,
  termCfg,
  setTermCfg,
  commit,
  focus,
  swap,
  notice,
  onClose,
}) {
  const applyQuickGroup = (preset) => {
    setTermCfg({ ...termCfg, ...preset });
  };

  return (
    <div className="audit opt-panel">
      <div className="modal-head">
        <div className="modal-title-row">
          <h3>端子排批量自动生成</h3>
          <button className="modal-close" onClick={onClose}>关闭</button>
        </div>
      </div>
      <div className="opt-card">
        <b>常用工程分组快捷模板（自动匹配系列与短接片）</b>
        <div className="np-spec-pills" style={{ marginTop: 6 }}>
          <button onClick={() => applyQuickGroup({ tag: "XT1", seriesId: "uk4", count: 8, presetType: "power" })}>
            XT1 动力出线 (L1/L2/L3/N/PE)
          </button>
          <button onClick={() => applyQuickGroup({ tag: "XT2", seriesId: "pt25", count: 12, presetType: "dc24" })}>
            XT2 24V配电 (含+24V/0V短接片)
          </button>
          <button onClick={() => applyQuickGroup({ tag: "XT3", seriesId: "uk25", count: 16, presetType: "io" })}>
            XT3 PLC I/O 现场排
          </button>
          <button onClick={() => applyQuickGroup({ tag: "XPE", seriesId: "uslkg", count: 8, presetType: "pe" })}>
            XPE 保护接地端子组
          </button>
        </div>
      </div>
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
              placeholder="如 XT1 / X1"
            />
          </label>
          <label>
            端子位数 (1~64)
            <input
              type="number"
              min="1"
              max="64"
              value={termCfg.count}
              onChange={(e) =>
                setTermCfg({
                  ...termCfg,
                  count: Math.max(1, Math.min(64, +e.target.value || 10)),
                })
              }
            />
          </label>
          <label>
            编号预设格式
            <select
              value={termCfg.presetType}
              onChange={(e) => setTermCfg({ ...termCfg, presetType: e.target.value })}
            >
              <option value="io">IO端子 (24V, 0V, 1..N)</option>
              <option value="dc24">24V配电 (4×24V桥接, 4×0V桥接)</option>
              <option value="power">动力端子 (L1, L2, L3, N, PE..)</option>
              <option value="pe">接地端子 (PE1..PEN)</option>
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
              onClose();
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
              onClose();
              notice(`已生成 ${res.item.tag} 并自动接入 ${wired.addedCount} 条连线`);
            }}
          >
            生成并一键自动连线
          </button>
        </div>
      </div>
    </div>
  );
}

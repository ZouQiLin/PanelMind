import React from "react";
import { autoLayout, autoWireByPotential } from "../engine/auto";

export default function OptimizeModal({
  p,
  layoutPlan,
  thermalInfo,
  powerBudget,
  swingReport,
  ductStats,
  clearanceTips,
  commit,
  swap,
  fit,
  notice,
  onClose,
}) {
  return (
    <div className="audit opt-panel">
      <div className="modal-head">
        <div className="modal-title-row">
          <h3>智能优化与工程分析</h3>
          <button className="modal-close" onClick={onClose}>关闭</button>
        </div>
        <div className="modal-actions">
          <button
            className="save"
            onClick={() => {
              const res = autoLayout(p);
              commit(res.project);
              swap(0);
              notice(`已自动分区排布 ${res.summary.placed} 件器件（${res.summary.rows} 排，可 Ctrl+Z 撤销）`);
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
        </div>
      </div>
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
        <b>24V DC 开关电源容量预算校核</b>
        <p>
          实配开关电源：{powerBudget.hasPsu ? `${powerBudget.capacityA} A` : "未配置"} ｜ 统计 24V 负载（{powerBudget.loads.length} 项）：
          {powerBudget.totalA} A（含 20% 工程余量需 {powerBudget.designA} A · 占用率 {powerBudget.loadPct}%）
        </p>
        <p className={powerBudget.overload ? "warning" : ""}>{powerBudget.recommendation}</p>
      </div>
      <div className="opt-card">
        <b>散热与强迫风冷闭环（环境 {thermalInfo.ambientC}℃）</b>
        <p>
          估算总发热量 {thermalInfo.totalWatts} W · 有效散热面积 {thermalInfo.areaM2} m² · 自然温升 +{thermalInfo.deltaT} K
          （自然内部 {thermalInfo.internalC}℃）
          {thermalInfo.installedAirflowM3h > 0 &&
            ` · 已配风机 ${thermalInfo.installedAirflowM3h} m³/h（风冷后约 ${thermalInfo.withFanInternalC}℃）`}
        </p>
        <p className={thermalInfo.needFan && !thermalInfo.fanSufficient ? "warning" : ""}>
          {thermalInfo.needFan
            ? `需求风量 ≥ ${thermalInfo.requiredAirflow} m³/h：${thermalInfo.fanRecommendation}`
            : thermalInfo.fanRecommendation}
        </p>
      </div>
      <div className="opt-card">
        <b>3D 柜门开合动态扫掠干涉检查（0°–100°）</b>
        {swingReport?.collisions?.length ? (
          swingReport.collisions.map((c, idx) => (
            <p key={idx} className="warning">
              {c.message}
            </p>
          ))
        ) : (
          <p>前门器件在 0°~100° 开关门扫掠范围内与安装板器件无机械碰撞。</p>
        )}
      </div>
      <div className="opt-card">
        <b>线槽规格推荐与槽满率</b>
        {ductStats.length ? (
          <>
            {ductStats.map((d) => (
              <p key={d.tag} className={d.overload ? "warning" : ""}>
                {d.tag}（当前 {d.size}）：经过 {d.wireCount} 根导线 · 占用率 {d.fillPct}% → 推荐 {d.recommended}
              </p>
            ))}
            {ductStats.some((d) => d.overload) && (() => {
              const overloadTags = new Set(ductStats.filter((d) => d.overload).map((d) => d.tag));
              const maxCur = Math.max(
                50,
                ...p.items
                  .filter((o) => o.kind === "duct" && overloadTags.has(o.tag))
                  .map((o) => (o.w >= o.h ? o.h : o.w)),
              );
              const nextW = Math.max(60, maxCur + 10);
              return (
                <button
                  className="opt-apply"
                  onClick={() => {
                    const upgraded = {
                      ...p,
                      items: p.items.map((o) => {
                        if (o.kind !== "duct" || !overloadTags.has(o.tag)) return o;
                        return o.w >= o.h
                          ? { ...o, h: Math.max(o.h, nextW), d: Math.max(o.d || 50, nextW) }
                          : { ...o, w: Math.max(o.w, nextW), d: Math.max(o.d || 50, nextW) };
                      }),
                    };
                    commit(upgraded);
                    notice(`已将超载线槽一键加宽至 ${nextW} mm`);
                  }}
                >
                  一键加宽超载线槽至 {nextW} mm
                </button>
              );
            })()}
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
  );
}

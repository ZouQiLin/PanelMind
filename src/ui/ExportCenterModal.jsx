import React from "react";
import { assignWireNumbers } from "../engine/circuits";
import { inspect } from "../engine/route";
import {
  downloadText,
  generateLayoutDxf,
  generatePdfReportHtml,
  exportBomCsv,
  exportMultiCabinetBomCsv,
  exportCutListCsv,
  buildDoorCutoutSvg,
  exportDoorCutoutCsv,
  exportFerruleCsv,
} from "../outputs/export";

export default function ExportCenterModal({
  p,
  routes,
  cabinets,
  activeCabIdx,
  projectName,
  stockPlan,
  notice,
  onClose,
}) {
  return (
    <div className="audit opt-panel">
      <div className="modal-head">
        <div className="modal-title-row">
          <h3>成套加工与开孔交付中心</h3>
          <button className="modal-close" onClick={onClose}>关闭</button>
        </div>
      </div>
      <div className="action-grid">
        <button
          className="opt-card"
          style={{ borderColor: "#0d9488", background: "#f0fdfa" }}
          onClick={() => {
            const numbered = assignWireNumbers(p);
            const html = generatePdfReportHtml(numbered, inspect(numbered).routes);
            const win = window.open("", "_blank");
            if (!win) return notice("请允许浏览器弹出打印窗口");
            win.document.write(html);
            win.document.close();
            setTimeout(() => win.print(), 300);
          }}
        >
          <b>⭐ 全套成套加工生产包 (BOM / 钻孔 / 门开孔 / 套裁 PDF)</b>
          <p>一键打印：BOM 汇总、安装板布置与钻孔坐标、前柜门开孔图、2m 导轨线槽套裁表与接线清单</p>
        </button>
        <button
          className="opt-card"
          style={{ borderColor: "#0d9488", background: "#f0fdfa" }}
          onClick={() => {
            downloadText(
              `${p.name}_安装板与柜门开孔图.dxf`,
              generateLayoutDxf(p, routes),
              "application/dxf",
            );
            notice("已导出 CAD 安装板布置与柜门开孔图 (.dxf)");
          }}
        >
          <b>⭐ 安装板布置与柜门开孔尺寸图 (CAD .dxf)</b>
          <p>含柜体轮廓、安装板安装孔、导轨、线槽、器件排布及精确门开孔尺寸，直接导入 AutoCAD</p>
        </button>
        <button
          className="opt-card"
          onClick={() => {
            downloadText(
              `${p.name}_前柜门开孔图.svg`,
              '<?xml version="1.0" encoding="UTF-8"?>\n' + buildDoorCutoutSvg(p),
              "image/svg+xml;charset=utf-8",
            );
            notice("已导出前柜门精确开孔矢量图 (.svg)");
          }}
        >
          <b>前柜门开孔矢量图 (.svg)</b>
          <p>标注按钮 Ø22.5 圆孔、HMI 原厂矩形开孔及中心坐标尺寸，可直接下发钣金厂</p>
        </button>
        <button
          className="opt-card"
          onClick={() => {
            exportDoorCutoutCsv(p);
            notice("已导出前柜门 CNC 开孔坐标表 (.csv)");
          }}
        >
          <b>前柜门开孔 CNC 坐标表 (.csv)</b>
          <p>含孔型尺寸、左距 X / 下距 Y / 上距 Y 精确中心坐标与核验状态</p>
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
            notice("已导出导线长度下料与接线工艺表");
          }}
        >
          <b>导线长度下料与接线工艺表 (.csv)</b>
          <p>含自动线号、建议线径校核、三维净长及参考下料总长</p>
        </button>
        <button
          className="opt-card"
          onClick={() => {
            const numbered = assignWireNumbers(p);
            exportFerruleCsv(numbered, inspect(numbered).routes);
            notice("已导出号码管打号机清单（含A/B双端头成对排布）");
          }}
        >
          <b>号码管打号机清单 (.csv)</b>
          <p>适配硕方/兄弟/佳能打号机，每根导线自动拆分为 A/B 两端头套管标签</p>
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
  );
}

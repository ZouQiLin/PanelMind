import React from "react";
import { assignWireNumbers } from "../engine/circuits";
import { inspect } from "../engine/route";
import {
  downloadText,
  generateLayoutDxf,
  generateSchematicDxf,
  generatePdfReportHtml,
  exportBomCsv,
  exportMultiCabinetBomCsv,
  exportCutListCsv,
  buildDoorCutoutSvg,
  exportDoorCutoutCsv,
  exportFerruleCsv,
} from "../outputs/export";
import { openSchematicPdfPrint, openFullDeliveryBookPrint } from "../outputs/schematic_pdf";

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
          <h3>一键工程交付中心</h3>
          <button className="modal-close" onClick={onClose}>关闭</button>
        </div>
      </div>
      <div className="action-grid">
        <button
          className="opt-card"
          style={{ borderColor: "#0d9488", background: "#f0fdfa" }}
          onClick={async () => {
            const { renderSchematicBookSvgs } = await import("./Schematic");
            const { model, svgPages } = renderSchematicBookSvgs(p, routes);
            openFullDeliveryBookPrint(p, routes, svgPages, model.compliance);
            notice(`已生成 ${5 + svgPages.length} 页整柜完整工程交付图册 (A3 PDF)`);
          }}
        >
          <b>⭐ 整柜完整交付图册 (A3 矢量 PDF)</b>
          <p>一键合订：封面与24V/热校核 → BOM套裁 → 安装板钻孔 → 柜门开孔图 → 全套原理图 → 接线与号码管</p>
        </button>
        <button
          className="opt-card"
          onClick={async () => {
            const { renderSchematicBookSvgs } = await import("./Schematic");
            const { model, svgPages } = renderSchematicBookSvgs(p, routes);
            openSchematicPdfPrint(p, svgPages, model.compliance);
            notice(`已生成 ${svgPages.length} 页标准 A3 矢量原理图 PDF 打印文档`);
          }}
        >
          <b>全套标准原理图 (A3 矢量 PDF)</b>
          <p>由当前 2D 布局与连线自动合成目录/配电/主回路/控制/PLC/端子矢量图册，一键打印 A3 PDF</p>
        </button>
        <button
          className="opt-card"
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
          <b>全套工程生产包 (BOM/钻孔/下料 PDF)</b>
          <p>包含 BOM 汇总、矢量安装板/门开孔图、钻孔坐标与 2m 定长套裁表</p>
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
            const numbered = assignWireNumbers(p);
            exportFerruleCsv(numbered, inspect(numbered).routes);
            notice("已导出号码管打号机清单（含A/B双端头成对排布）");
          }}
        >
          <b>号码管打号机清单 (.csv)</b>
          <p>适配硕方/兄弟/佳能打号机，每根导线自动拆分为 A/B 两端头套管标签</p>
        </button>
        <button
          className="opt-card"
          onClick={() => {
            downloadText(
              `${p.name}_安装板与柜门开孔图.dxf`,
              generateLayoutDxf(p, routes),
              "application/dxf",
            );
            notice("已导出 CAD 安装板布置与柜门开孔图 (.dxf)");
          }}
        >
          <b>安装板与柜门开孔图 (CAD .dxf)</b>
          <p>含柜体轮廓、安装板安装孔、导轨、线槽、器件及精确门开孔尺寸</p>
        </button>
        <button
          className="opt-card"
          onClick={() => {
            const numbered = assignWireNumbers(p);
            downloadText(
              `${p.name}_电气原理图.dxf`,
              generateSchematicDxf(numbered, inspect(numbered).routes),
              "application/dxf",
            );
            notice("已导出 CAD 电气原理图 (.dxf)");
          }}
        >
          <b>电气原理图 (CAD .dxf)</b>
          <p>含电源母线、IEC 器件符号框、端子编号与自动线号标注</p>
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
            notice("已导出加工下料与号码管接线表");
          }}
        >
          <b>加工下料与号码管表 (.csv)</b>
          <p>含自动线号、建议线径校核、三维净长及参考下料总长</p>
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

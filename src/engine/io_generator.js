import { uid, blank } from "../core/model.js";
import { wiring } from "../core/engineering.js";
import { autoLayout } from "./auto.js";
import { assignWireNumbers } from "./circuits.js";

export const SAMPLE_IO_CSV = `类型,名称,数量或功率kW,备注
电机,1#循环水泵,2.2,直接启停
电机,2#循环水泵,2.2,直接启停
电机,3#排污泵,4.0,直接启停
DI,运行/故障/手自动信号,16,DC24V
DO,水泵与阀门控制,12,继电器/晶体管
AI,液位与压力变送器,4,4-20mA
HMI,7寸触摸屏,1,前柜门
交换机,工业以太网交换机,1,8口`;

export function parseIoCsv(text) {
  const spec = {
    name: "自动生成控制柜",
    motors: [],
    di: 0,
    do: 0,
    ai: 0,
    ao: 0,
    hmi: false,
    switchNeeded: false,
    brandPref: "西门子/施耐德",
  };
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const cols = line.split(/[,，\t]+/).map((c) => c.trim());
    if (cols.length < 2 || cols[0] === "类型") continue;
    const type = cols[0].toUpperCase();
    const label = cols[1] || "";
    const val = parseFloat(cols[2]) || 1;
    if (/电机|泵|风机/.test(type) || /MOTOR/i.test(type)) {
      spec.motors.push({ name: label || `电机${spec.motors.length + 1}`, kw: val });
    } else if (type === "DI") spec.di += Math.round(val);
    else if (type === "DO") spec.do += Math.round(val);
    else if (type === "AI") spec.ai += Math.round(val);
    else if (type === "AO") spec.ao += Math.round(val);
    else if (type.includes("HMI") || /屏/.test(type)) spec.hmi = true;
    else if (/交换机|网/.test(type)) spec.switchNeeded = true;
  }
  return spec;
}

export function parsePromptToSpec(text) {
  const s = String(text || "");
  const spec = {
    name: "智能配柜方案",
    motors: [],
    di: 0,
    do: 0,
    ai: 0,
    ao: 0,
    hmi: /屏|HMI|KTP|TP|MT807/i.test(s),
    switchNeeded: /交换机|网口|以太网|SCALANCE/i.test(s),
    brandPref: /正泰/.test(s) ? "正泰" : "西门子/施耐德",
  };

  // Match patterns like "3台 2.2kW" or "2台4kW风机"
  const motorMatches = [...s.matchAll(/(\d+)\s*台\s*(\d+(?:\.\d+)?)\s*(?:kW|千瓦)/gi)];
  for (const m of motorMatches) {
    const count = Math.min(12, Math.max(1, parseInt(m[1], 10)));
    const kw = parseFloat(m[2]);
    for (let i = 0; i < count; i++) {
      spec.motors.push({ name: `M${spec.motors.length + 1} (${kw}kW)`, kw });
    }
  }
  if (!spec.motors.length) {
    const singleMotor = s.match(/(\d+)\s*台\s*(?:电机|水泵|风机|泵)/);
    if (singleMotor) {
      const count = Math.min(12, parseInt(singleMotor[1], 10));
      for (let i = 0; i < count; i++) spec.motors.push({ name: `M${i + 1}`, kw: 2.2 });
    }
  }

  const diM = s.match(/(\d+)\s*(?:路|点)?\s*DI/i);
  const doM = s.match(/(\d+)\s*(?:路|点)?\s*DO/i);
  const aiM = s.match(/(\d+)\s*(?:路|点)?\s*AI/i);
  const aoM = s.match(/(\d+)\s*(?:路|点)?\s*AO/i);
  if (diM) spec.di = parseInt(diM[1], 10);
  if (doM) spec.do = parseInt(doM[1], 10);
  if (aiM) spec.ai = parseInt(aiM[1], 10);
  if (aoM) spec.ao = parseInt(aoM[1], 10);

  if (!spec.di && !spec.do && spec.motors.length) {
    spec.di = spec.motors.length * 3 + 4;
    spec.do = spec.motors.length * 2 + 2;
  }
  return spec;
}

function findPart(parts, preds) {
  for (const fn of preds) {
    const hit = parts.find((o) => o.healthy3d && fn(o)) || parts.find(fn);
    if (hit) return hit;
  }
  return null;
}

export function generateCabinetFromIO(spec, parts) {
  let p = blank(spec.name || "自动生成控制柜");
  p.width = 800;
  p.height = 1000;
  p.depth = 300;
  p.w = 740;
  p.h = 920;

  const report = [];
  const nextTag = (pre) => {
    let i = 1;
    while (p.items.some((o) => o.tag === pre + i)) i++;
    return pre + i;
  };
  const place = (proto, face = 0, x = 40, y = 40, preOverride) => {
    if (!proto) return null;
    const item = {
      ...proto,
      pins: structuredClone(proto.pins || []),
      key: uid(),
      face,
      tag: nextTag(preOverride || proto.prefix || "K"),
      x,
      y,
    };
    p.items.push(item);
    return item;
  };
  const wire = (a, ia, b, ib, role = "none") => {
    if (!a?.pins?.[ia] || !b?.pins?.[ib]) return;
    p.lines.push({
      id: uid(),
      a: { key: a.key, i: ia },
      b: { key: b.key, i: ib },
      role,
      color: wiring[role]?.[2] || wiring.none[2],
    });
  };

  // 1. Main incoming breaker + Control MCB + 24V PSU sized to load
  const totalIO = (spec.di || 0) + (spec.do || 0) + (spec.ai || 0) + (spec.ao || 0);
  const est24VCurrent = 1.2 + totalIO * 0.04 + spec.motors.length * 0.15 + (spec.hmi ? 0.5 : 0);
  const need240W = est24VCurrent > 4.2;

  const mainQf = place(
    findPart(parts, [(o) => o.cat === "断路器" && o.w >= 50 && o.w <= 75, (o) => o.cat === "断路器"]),
    0,
  );
  const ctrlQf = place(
    findPart(parts, [(o) => o.model === "A9F18216", (o) => o.cat === "断路器" && o.w <= 40]),
    0,
  );
  const psu = place(
    findPart(parts, [
      (o) => o.cat === "电源" && (need240W ? /240|10A|480/.test(o.model) : /120|5A/.test(o.model)),
      (o) => o.cat === "电源",
    ]),
    0,
  );
  report.push(`电源选型：估算 24VDC 负载 ${est24VCurrent.toFixed(1)}A → 匹配 ${psu?.model || "24V电源"}`);

  // 2. PLC CPU + Extension Modules
  const cpu = place(
    findPart(parts, [
      (o) => (totalIO > 30 ? /1214C|SR40|SR60/.test(o.model) : /1212C|SR30|SR40/.test(o.model)) && o.cat === "PLC",
      (o) => o.cat === "PLC" && o.w >= 85,
    ]),
    0,
  );
  const remDI = Math.max(0, (spec.di || 0) - 14);
  const remDO = Math.max(0, (spec.do || 0) - 10);
  const diModules = Math.ceil(remDI / 16);
  const doModules = Math.ceil(remDO / 16);
  const aiModules = Math.ceil((spec.ai || 0) / 4);

  const diProto = findPart(parts, [(o) => /2DE16|1221/.test(o.model), (o) => o.cat === "PLC" && o.w <= 50]);
  const doProto = findPart(parts, [(o) => /2DR16|1222/.test(o.model), (o) => o.cat === "PLC" && o.w <= 50]);
  const aiProto = findPart(parts, [(o) => /3AE04|1231/.test(o.model), (o) => o.cat === "PLC" && o.w <= 50]);

  const extPlcs = [];
  for (let i = 0; i < diModules; i++) extPlcs.push(place(diProto, 0));
  for (let i = 0; i < doModules; i++) extPlcs.push(place(doProto, 0));
  for (let i = 0; i < aiModules; i++) extPlcs.push(place(aiProto, 0));
  report.push(`PLC 选型：${cpu?.model || "PLC"} + ${diModules}×DI + ${doModules}×DO + ${aiModules}×AI`);

  if (spec.switchNeeded) {
    place(findPart(parts, [(o) => o.cat === "通信网络"]), 0);
    report.push("通信网络：已配置工业以太网交换机");
  }

  // 3. Motor starter branches (Breaker + Contactor + Thermal Overload + Relay)
  const xtPower = place(findPart(parts, [(o) => o.cat === "端子" && o.w >= 55, (o) => o.kind === "terminal"]), 0);
  const xtCtrl = place(findPart(parts, [(o) => o.cat === "端子" && o.w >= 55, (o) => o.kind === "terminal"]), 0);

  for (const m of spec.motors) {
    const qf = place(findPart(parts, [(o) => o.cat === "断路器" && o.w >= 50 && o.w <= 60]), 0);
    const km = place(
      findPart(parts, [
        (o) => o.cat === "接触器" && (m.kw >= 7.5 ? /25|38/.test(o.model) : /09|18/.test(o.model)),
        (o) => o.cat === "接触器",
      ]),
      0,
    );
    const fr = place(findPart(parts, [(o) => o.cat === "热继电器"]), 0);
    if (qf && km) {
      wire(qf, 1, km, 0, "l1");
      wire(qf, 3, km, 1, "l2");
      wire(qf, 5, km, 2, "l3");
    }
    if (km && fr) {
      wire(km, Math.min(5, km.pins.length - 1), fr, 0, "l1");
      wire(km, Math.min(6, km.pins.length - 1), fr, 1, "l2");
      wire(km, Math.min(7, km.pins.length - 1), fr, 2, "l3");
    }
    if (fr && xtPower) {
      wire(fr, Math.min(3, fr.pins.length - 1), xtPower, 0, "l1");
    }
  }
  if (spec.motors.length) {
    report.push(`动力回路：已自动生成 ${spec.motors.length} 组电机启保停回路并完成主回路连线`);
  }

  // 4. Power & PLC basic wiring
  if (ctrlQf && psu) {
    wire(ctrlQf, 1, psu, Math.max(0, psu.pins.length - 1), "ac");
    wire(ctrlQf, Math.min(3, ctrlQf.pins.length - 1), psu, Math.max(0, psu.pins.length - 2), "neutral");
  }
  if (psu && xtCtrl) {
    wire(psu, 0, xtCtrl, 0, "plus");
    wire(psu, Math.min(2, psu.pins.length - 1), xtCtrl, Math.min(2, xtCtrl.pins.length - 1), "zero");
  }
  if (cpu && xtCtrl) {
    wire(cpu, 0, xtCtrl, Math.min(4, xtCtrl.pins.length - 1), "plus");
    wire(cpu, Math.min(28, cpu.pins.length - 1), xtCtrl, Math.min(6, xtCtrl.pins.length - 1), "plus");
  }
  if (mainQf && ctrlQf) {
    wire(mainQf, 1, ctrlQf, 0, "redL");
  }

  // 5. Front door HMI & start/stop/estop buttons
  if (spec.hmi) {
    place(findPart(parts, [(o) => o.cat === "HMI触摸屏"]), 1, 290, 120);
    report.push("前柜门：已配置 7 寸工业触摸屏");
  }
  const b1 = place(findPart(parts, [(o) => /XB2BA31C/.test(o.model)]), 1, 220, 420);
  const b2 = place(findPart(parts, [(o) => /XB2BA42C/.test(o.model)]), 1, 360, 420);
  place(findPart(parts, [(o) => /XB2BS542C/.test(o.model)]), 1, 500, 405);
  if (b1 && xtCtrl) wire(b1, 0, xtCtrl, Math.min(8, xtCtrl.pins.length - 1), "plus");
  if (b2 && xtCtrl) wire(b2, 0, xtCtrl, Math.min(9, xtCtrl.pins.length - 1), "plus");

  // 6. Auto-layout & auto-fit recommended cabinet template
  let laid = autoLayout(p);
  if ((!laid.summary.fitsWidth || !laid.summary.fitsHeight || !laid.summary.fitsDepth) && laid.summary.recommendedTemplate) {
    const t = laid.summary.recommendedTemplate;
    p = {
      ...laid.project,
      width: t.width,
      height: t.height,
      depth: t.depth,
      w: t.w,
      h: t.h,
      box: t.id,
    };
    laid = autoLayout(p);
    report.push(`柜体自动适配：${t.id}（安装板 ${t.w}×${t.h} mm）`);
  } else {
    report.push(`柜体尺寸：${p.width}×${p.height}×${p.depth} mm（安装板 ${p.w}×${p.h} mm）`);
  }

  return {
    project: assignWireNumbers(laid.project),
    report,
  };
}

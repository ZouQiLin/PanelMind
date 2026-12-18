import React, { useState } from "react";
import { templates, wiring } from "../core/engineering";
const values = (rows, key) =>
  [...new Set(rows.map((o) => o[key]).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "zh", { numeric: true }),
  );
export function Filters({ parts, filtered, f, set, reset }) {
  const onlyHealthy = f.healthy !== false;
  const onlyCurated = !!f.curated;
  const base = parts.filter((o) => {
    if (onlyHealthy && !(o.healthy3d && (o.pins?.length > 0 || /SK 3238\.200/.test(o.model || "")))) {
      return false;
    }
    if (onlyCurated && !o.curated) return false;
    if (o.cat === "箱体") return false;
    return true;
  });
  const group = base.filter((o) => !f.cat || o.cat === f.cat);
  const series = group.filter((o) => !f.brand || o.brand === f.brand);
  return (
    <div className="filters">
      <label className="healthy-toggle">
        <input
          type="checkbox"
          checked={onlyHealthy}
          onChange={(e) => set({ ...f, healthy: e.target.checked })}
        />
        仅显示 3D 健全件（含完整接线点）
      </label>
      <label className="healthy-toggle">
        <input
          type="checkbox"
          checked={onlyCurated}
          onChange={(e) => set({ ...f, curated: e.target.checked })}
        />
        仅显示精选核验件（🟢 主流品牌）
      </label>
      {[
        [base, "cat", "类型"],
        [group, "brand", "品牌"],
        [series, "series", "系列"],
      ].map(([rows, k, title]) => (
        <label key={k}>
          {title}
          <select
            aria-label={title}
            value={f[k] || ""}
            onChange={(e) =>
              set({
                ...f,
                ...(k === "cat"
                  ? { brand: "", series: "" }
                  : k === "brand"
                    ? { series: "" }
                    : {}),
                [k]: e.target.value,
              })
            }
          >
            <option value="">全部{title}</option>
            {values(rows, k).map((t) => (
              <option key={t} value={t}>
                {t} · {rows.filter((r) => r[k] === t).length}
              </option>
            ))}
          </select>
        </label>
      ))}
      <label>
        资料
        <select
          aria-label="资料"
          value={f.file || ""}
          onChange={(e) => set({ ...f, file: e.target.value })}
        >
          <option value="">全部资料</option>
          <option value="mesh">有三维实体</option>
          <option value="cad2d">有 DWG / DXF</option>
          <option value="pic">有产品图</option>
          <option value="pdf">有 PDF</option>
          <option value="pins">有接线点</option>
          <option value="libPath">工控标准库</option>
          <option value="missing">缺三维实体</option>
        </select>
      </label>
      <div>
        {filtered.length} 项 · {filtered.filter((o) => o.mesh).length} 有三维
        <span />
        <button onClick={reset}>清除筛选</button>
      </div>
    </div>
  );
}
const NO_PIN_OK_CATS = new Set(["汇流排", "辅材", "散热温控", "铭牌", "附件"]);

export function match(o, f, q) {
  const onlyHealthy = f.healthy !== false;
  const onlyCurated = !!f.curated;
  return (
    (f.cat === "箱体" || o.cat !== "箱体") &&
    (!onlyCurated || !!o.curated) &&
    (!onlyHealthy ||
      (o.healthy3d &&
        (o.pins?.length > 0 || Boolean(o.mesh) || NO_PIN_OK_CATS.has(o.cat) || /SK 3238\.200/.test(o.model || "")))) &&
    (!f.cat || f.cat === o.cat) &&
    (!f.brand || o.brand === f.brand) &&
    (!f.series || o.series === f.series) &&
    (!f.file ||
      (f.file === "missing"
        ? !o.mesh
        : f.file === "pins"
          ? o.pins.length
          : f.file === "libPath"
            ? !!o.libPath
            : !!o[f.file])) &&
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((t) =>
        [o.model, o.name, o.id, o.brand, o.cat, o.series, o.order]
          .join(" ")
          .toLowerCase()
          .includes(t),
      )
  );
}
export function Presets({ p, apply }) {
  const [saved, save] = useState(() => {
    try {
      return JSON.parse(localStorage.pmBoxes || "[]");
    } catch {
      return [];
    }
  });
  const all = [...templates, ...saved],
    chosen = all.find((t) => t.id === p.box);
  function choose(t) {
    if (!t) return apply({ ...p, box: "" });
    const { width, height, depth, w, h, id } = t;
    apply({ ...p, width, height, depth, w, h, box: id });
  }
  function store() {
    const name = prompt("模板名称");
    if (!name?.trim()) return;
    const { width, height, depth, w, h } = p;
    const id = "自定义 · " + name.trim();
    if (saved.some((t) => t.id === id) && !confirm("覆盖本机同名模板？"))
      return;
    const t = {
      width,
      height,
      depth,
      w,
      h,
      group: "我的模板",
      id,
      note: "本机自定义",
    };
    const next = [...saved.filter((b) => b.id !== id), t];
    localStorage.pmBoxes = JSON.stringify(next);
    save(next);
    choose(t);
  }
  return (
    <div className="presets">
      <label>
        柜体模板 · 宽 × 高 × 深
        <select
          aria-label="柜体模板"
          value={chosen?.id || ""}
          onChange={(e) => choose(all.find((t) => t.id === e.target.value))}
        >
          <option value="">自定义尺寸</option>
          {[...new Set(all.map((t) => t.group))].map((g) => (
            <optgroup key={g} label={g}>
              {all
                .filter((t) => t.group === g)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      {chosen && (
        <small>
          {chosen.note} · 板 {p.w} × {p.h}
        </small>
      )}
      <button onClick={store}>将当前尺寸保存为模板</button>
    </div>
  );
}
export function WireChoice({ value, set, label = "回路用途" }) {
  return (
    <label className="wchoice">
      <b
        style={{
          background:
            value === "earth"
              ? "repeating-linear-gradient(45deg,#008545 0 4px,#ffdf30 4px 8px)"
              : wiring[value]?.[2] || "#777",
        }}
      />
      {label}
      <select
        aria-label={label}
        value={value || "none"}
        onChange={(e) => set(e.target.value)}
      >
        {Object.entries(wiring).map(([k, [n, c]]) => (
          <option key={k} value={k}>
            {n} · {c}
          </option>
        ))}
      </select>
    </label>
  );
}

import React, { memo } from "react";
import { BookmarkPlus, Copy, Lock, Plus, Trash2, Unlock } from "lucide-react";
import { Presets, WireChoice } from "./options";
import {
  AUX_CONTACT_MODULES,
  applyContactorAuxModule,
  suggestWireGauge,
  wireInfo,
  wiring,
} from "../core/engineering";
import { resizeTerminalStrip, toggleTerminalBridge } from "../core/terminals";
import { syncCabinetDefaults } from "../engine/auto";
import { syncEquipotentialWireNo } from "../core/schematic_model";
import { colors, getPlateDepthOffset } from "../engine/route";

const round = (n) => Math.round(n * 10) / 10;

function Btn({ icon: I, label, onClick, active, title, disabled }) {
  return (
    <button
      className={active ? "active" : ""}
      {...{ onClick, disabled }}
      title={title || label}
    >
      <I size={17} />
      {label}
    </button>
  );
}

function Field({ label, v, set, type = "number" }) {
  return (
    <label>
      {label}
      <input
        key={v}
        type={type}
        step="any"
        defaultValue={v}
        readOnly={!set}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
        }}
        onBlur={(e) => {
          const t = e.target.value.trim();
          if (set && t) set(type === "number" ? Number(t) : t);
          e.target.value = v;
        }}
      />
    </label>
  );
}

export default memo(function PropertyPanel({
  p,
  parts,
  obj,
  info,
  hdr,
  line,
  routes,
  mode,
  layout,
  panel,
  panelSet,
  patch,
  commit,
  add,
  remove,
  editLine,
  wire,
  connect,
  desc,
  change,
  fit,
  notice,
  saveToLibrary,
}) {
  return (
    <aside className="right">
      <h3>
        属性
        <span />
        {layout === "分屏" && panel && (
          <button title="收起右侧属性栏" onClick={() => panelSet(false)}>
            收起
          </button>
        )}
        {obj && (
          <Btn
            icon={Copy}
            title="复制副本"
            onClick={() => add(obj, obj.x + 15, obj.y + 15)}
          />
        )}
        {(obj || line) && <Btn icon={Trash2} title="删除" onClick={remove} />}
      </h3>
      {obj ? (
        <>
          <h4 className="sel">
            {obj.cat || obj.name}　({obj.tag})
          </h4>
          {!hdr && (
            <div className="identity">
              {(obj.pic || obj.projection) && (
                <img src={obj.pic || obj.projection} />
              )}
              <div>
                {obj.name}
                <small>{obj.model}</small>
                <small>
                  {obj.w} × {obj.h} {obj.d ? "× " + obj.d : ""} mm
                </small>
              </div>
            </div>
          )}
          {!hdr && (
            <div className="meta">
              {info.brand} · {info.series}
              <small>
                {info.mesh ? "三维实体" : "近似外形"}
                {info.cad2d ? " · DWG / DXF" : ""}
                {info.cadOnly ? " · STEP 包络尺寸" : ""}
                {(obj.pinSource || info.pinSource) &&
                  " · 端子：" + (obj.pinSource || info.pinSource)}
              </small>
              {info.libPath && <small>库文件：元器件库/{info.libPath}</small>}
              {info.review && Array.isArray(info.cadSize) && (
                <small className="warning">
                  CAD 包络 {info.cadSize.join(" × ")} mm，与库尺寸有差异，请复核
                </small>
              )}
              {typeof info.source === "string" &&
                info.source.startsWith("https://") && (
                  <a href={info.source} target="_blank" rel="noreferrer">
                    厂家页面 ↗
                  </a>
                )}{" "}
              {info.pdf && (
                <a href={info.pdf} target="_blank" rel="noreferrer">
                  规格书 ↗
                </a>
              )}
            </div>
          )}
          <h4>基本属性</h4>
          <Field
            label="位号（标识）"
            type="text"
            v={obj.tag}
            set={(tag) => patch({ tag })}
          />
          {!hdr && (
            <div style={{ margin: "6px 0" }}>
              <Btn
                icon={obj.locked ? Lock : Unlock}
                label={obj.locked ? "位置已锁定（自动布局保留）" : "锁定当前位置"}
                active={!!obj.locked}
                onClick={() => patch({ locked: !obj.locked })}
              />
            </div>
          )}
          {obj.kind === "duct" && (
            <label>
              线槽用途（强弱电隔离）
              <select
                value={obj.ductType || "mixed"}
                onChange={(e) => patch({ ductType: e.target.value })}
              >
                <option value="mixed">混合通用槽</option>
                <option value="power">强电动力专用槽</option>
                <option value="signal">弱电信号/控制专用槽</option>
              </select>
            </label>
          )}
          <div className="fields">
            {["x", "y", "w", "h"].map((k, i) => (
              <Field
                key={k}
                label={["X 坐标", "Y 坐标", "宽度 W", "高度 H"][i] + " (mm)"}
                v={obj[k]}
                set={i < 2 || hdr ? (v) => patch({ [k]: v }) : null}
              />
            ))}
          </div>
          {!hdr && (
            <div className="elec-param-box">
              <b>电气工艺参数与配件</b>
              {obj.cat === "接触器" && (
                <label>
                  前置辅助触点模块（2D/3D/BOM 同步）
                  <select
                    value={obj.auxModule || "none"}
                    onChange={(e) => {
                      const updated = applyContactorAuxModule(obj, e.target.value);
                      const validCount = updated.pins.length;
                      commit({
                        ...p,
                        items: p.items.map((x) => (x.key === obj.key ? updated : x)),
                        lines: p.lines.filter(
                          (l) =>
                            (l.a.key !== obj.key || l.a.i < validCount) &&
                            (l.b.key !== obj.key || l.b.i < validCount),
                        ),
                      });
                      notice(
                        e.target.value === "none"
                          ? `已移除 ${obj.tag} 辅助触点模块`
                          : `已为 ${obj.tag} 装配 ${e.target.value} 辅助触点模块`,
                      );
                    }}
                  >
                    {Object.values(AUX_CONTACT_MODULES).map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(obj.cat === "接触器" || obj.cat === "继电器") && (
                <div className="fields">
                  <label>
                    线圈电压
                    <select
                      value={obj.elecParams?.coilVoltage || (obj.cat === "继电器" ? "DC24V" : "AC220V")}
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), coilVoltage: e.target.value } })
                      }
                    >
                      {["DC24V", "AC220V", "AC380V", "AC110V"].map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    额定电流 (A)
                    <input
                      value={obj.elecParams?.ratedCurrent || ""}
                      placeholder="如 18A"
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), ratedCurrent: e.target.value } })
                      }
                    />
                  </label>
                </div>
              )}
              {obj.cat === "热继电器" && (
                <div className="fields">
                  <label>
                    过载整定电流 (A)
                    <input
                      value={obj.elecParams?.tripCurrent || ""}
                      placeholder="如 5.5A"
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), tripCurrent: e.target.value } })
                      }
                    />
                  </label>
                  <label>
                    脱扣等级
                    <select
                      value={obj.elecParams?.tripClass || "10A"}
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), tripClass: e.target.value } })
                      }
                    >
                      {["10A", "10", "20", "30"].map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {(obj.cat === "断路器" || obj.cat === "电源") && (
                <div className="fields">
                  {obj.cat === "断路器" && (
                    <label>
                      脱扣曲线
                      <select
                        value={obj.elecParams?.curve || "C型"}
                        onChange={(e) =>
                          patch({ elecParams: { ...(obj.elecParams || {}), curve: e.target.value } })
                        }
                      >
                        {["C型 (配电)", "D型 (动力电机)", "B型 (照明)", "电子脱扣"].map((v) => (
                          <option key={v} value={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    额定电流 (A)
                    <input
                      value={obj.elecParams?.ratedCurrent || ""}
                      placeholder={obj.cat === "电源" ? "如 5A / 10A" : "如 32A"}
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), ratedCurrent: e.target.value } })
                      }
                    />
                  </label>
                </div>
              )}
              {(obj.cat === "PLC" || obj.cat === "HMI触摸屏" || obj.cat === "通信网络") && (
                <div className="fields">
                  <label>
                    IP 地址 (以太网)
                    <input
                      value={obj.elecParams?.ip || ""}
                      placeholder="192.168.2.1"
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), ip: e.target.value } })
                      }
                    />
                  </label>
                  <label>
                    {obj.cat === "PLC" ? "DI 接线极性" : "通讯协议"}
                    <select
                      value={obj.elecParams?.commMode || (obj.cat === "PLC" ? "PNP 源型" : "PROFINET / S7")}
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), commMode: e.target.value } })
                      }
                    >
                      {(obj.cat === "PLC"
                        ? ["PNP 源型 (1M→0V)", "NPN 漏型 (1M→+24V)"]
                        : ["PROFINET / S7", "Modbus TCP", "Modbus RTU (RS485)"]
                      ).map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {(obj.cat === "变频器" || obj.cat === "软启动器") && (
                <div className="fields">
                  <label>
                    电机功率 (kW)
                    <input
                      value={obj.elecParams?.motorKw || ""}
                      placeholder="如 4.0 kW"
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), motorKw: e.target.value } })
                      }
                    />
                  </label>
                  <label>
                    通讯站号 / 宏
                    <input
                      value={obj.elecParams?.commAddr || ""}
                      placeholder="站号1 / tcc=2C"
                      onChange={(e) =>
                        patch({ elecParams: { ...(obj.elecParams || {}), commAddr: e.target.value } })
                      }
                    />
                  </label>
                </div>
              )}
              {obj.cat === "按钮指示" && (
                <label>
                  功能语义标签（原理图/铭牌同步）
                  <input
                    value={obj.elecParams?.funcLabel || ""}
                    placeholder="如：系统启动 / 急停复位"
                    onChange={(e) =>
                      patch({ elecParams: { ...(obj.elecParams || {}), funcLabel: e.target.value } })
                    }
                  />
                </label>
              )}
            </div>
          )}
          {(obj.kind === "terminal" || obj.cat === "端子") && (
            <div className="term-inline-box">
              <b>端子排位数、附件与物理短接片 (FBS)</b>
              <div className="fields">
                <label>
                  位数 (1~64)
                  <input
                    type="number"
                    min="1"
                    max="64"
                    value={obj.terminalMeta?.count ?? Math.max(1, Math.round((obj.pins?.length || 20) / 2))}
                    onChange={(e) => {
                      const c = Math.max(1, Math.min(64, Math.round(+e.target.value || 10)));
                      patch(resizeTerminalStrip(obj, { count: c }));
                    }}
                  />
                </label>
                <label>
                  排位号
                  <input
                    value={obj.terminalMeta?.stripTag ?? obj.tag}
                    onChange={(e) => patch(resizeTerminalStrip(obj, { tag: e.target.value }))}
                  />
                </label>
              </div>
              <div className="acc-list">
                {[
                  ["endClamps", "左右固定端挡 (EW35)"],
                  ["endCover", "右侧绝缘端板 (D-UK)"],
                  ["markerHolder", "分组标记座 (KLM 牌)"],
                ].map(([ak, lbl]) => {
                  const checked = obj.terminalMeta?.[ak] ?? true;
                  return (
                    <label key={ak}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => patch(resizeTerminalStrip(obj, { [ak]: e.target.checked }))}
                      />
                      {lbl}
                    </label>
                  );
                })}
              </div>
              {(() => {
                const count = obj.terminalMeta?.count ?? Math.max(1, Math.round((obj.pins?.length || 2) / 2));
                const labels = obj.terminalMeta?.labels || Array.from({ length: count }, (_, i) => String(i + 1));
                const bridges = obj.terminalMeta?.bridges || [];
                if (count < 2) return null;
                return (
                  <div style={{ marginTop: 6 }}>
                    <small style={{ display: "block", marginBottom: 4 }}>相邻电位短接片（2D/3D/原理图同步）：</small>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {Array.from({ length: Math.min(18, count - 1) }, (_, bi) => {
                        const on = bridges.includes(bi);
                        return (
                          <button
                            key={bi}
                            className={on ? "active" : ""}
                            style={{ padding: "2px 6px", fontSize: 11, borderColor: on ? "#dc2626" : undefined }}
                            onClick={() => patch(toggleTerminalBridge(obj, bi))}
                            title={`切换第 ${labels[bi]} 与 ${labels[bi + 1]} 位短接片`}
                          >
                            {labels[bi]}═{labels[bi + 1]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
          {!hdr && (
            <>
              <h4>
                端子列表 · {obj.pins.length}
                <span />
                <Btn
                  icon={BookmarkPlus}
                  label="存回库"
                  title="将当前尺寸和端子保存到 元器件库/自定义补充"
                  onClick={saveToLibrary}
                />
                <Btn
                  icon={Plus}
                  label="补点"
                  active={mode === "补点"}
                  onClick={() => change(mode === "补点" ? "选择" : "补点")}
                />
              </h4>
              <table>
                <thead>
                  <tr>
                    <th>端子号</th>
                    <th>X (mm)</th>
                    <th>Y (mm)</th>
                    <th>出线</th>
                  </tr>
                </thead>
                <tbody>
                  {obj.pins.map(([n, x, y], i) => (
                    <tr key={i} onClick={() => connect(obj, i)}>
                      <td>{n}</td>
                      <td>{round(obj.x + x)}</td>
                      <td>{round(obj.y + obj.h - y)}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <select
                          aria-label={n + " 出线方向"}
                          value={obj.pins[i][3] || (y >= obj.h / 2 ? "上" : "下")}
                          onChange={(e) =>
                            patch({
                              pins: obj.pins.map((v, j) =>
                                i === j ? [n, x, y, e.target.value, v[4]] : v,
                              ),
                            })
                          }
                        >
                          {["上", "下", "左", "右"].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!obj.pins.length && <p>未读取到坐标，可点击「补点」手动标记。</p>}
            </>
          )}
        </>
      ) : line ? (
        <>
          <h4>连接关系</h4>
          {(() => {
            const curRoute = routes.find((r) => r.l === line);
            const itemA = p.items.find((o) => o.key === line.a?.key);
            const itemB = p.items.find((o) => o.key === line.b?.key);
            const gaugeCheck = suggestWireGauge(line, itemA, itemB);
            return (
              <>
                <p>
                  {curRoute?.length
                    ? `三维实算净长 ${curRoute.length} mm${curRoute.crossDoor ? "（含跨门活动段 120mm 与门内走线）" : ""}`
                    : "未入槽"}
                </p>
                {curRoute?.segregationWarning && (
                  <p className="warning">
                    ⚠ 强弱电混槽告警：经过不匹配的线槽，建议独立分配动力/信号槽
                  </p>
                )}
                {gaugeCheck.mismatch && (
                  <p className="warning">⚠ 线径校核告警：{gaugeCheck.reason}</p>
                )}
              </>
            );
          })()}
          <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}>
              <Field
                label="线号 / 号码管"
                type="text"
                v={line.wireNo || ""}
                set={(wireNo) => editLine({ ...line, wireNo })}
              />
            </div>
            <button
              style={{ marginBottom: 4, padding: "5px 8px", fontSize: 11.5 }}
              title="将同一等电位网络（所有相连支路）统一同步为当前线号"
              onClick={() => {
                const wn = (line.wireNo || "").trim();
                if (!wn) return notice("请先填写目标线号");
                const res = syncEquipotentialWireNo(p, line.id, wn);
                commit(res.project);
                notice(`已将同电位网络 ${res.updatedCount} 条连接同步为线号「${wn}」`);
              }}
            >
              同步同电位
            </button>
          </div>
          <label>
            线径规格 (mm²)
            <select
              value={line.gauge || ""}
              onChange={(e) => editLine({ ...line, gauge: e.target.value })}
            >
              <option value="">自动按回路匹配 (1.0 / 2.5 mm²)</option>
              {["0.5 mm²", "0.75 mm²", "1.0 mm²", "1.5 mm²", "2.5 mm²", "4.0 mm²", "6.0 mm²", "10.0 mm²", "16.0 mm²"].map(
                (g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ),
              )}
            </select>
          </label>
          <WireChoice
            value={line.role}
            set={(r) => editLine({ ...line, role: r, color: wiring[r][2] })}
          />
          <p>
            机械电气回路配色参考 IEC 60204-1 §13.2。+24 V 与 0 V
            靠标识区分。红色相线属于项目约定。
          </p>
          {!line.role && <small>原线色 {wireInfo(line)[1]}</small>}
          {(!line.role || line.role === "none") && (
            <div className="colors">
              {colors.map((c) => (
                <button
                  key={c}
                  title={"线色 " + c}
                  style={{ background: c }}
                  onClick={() => {
                    const n = { ...line, role: undefined, color: c };
                    commit({
                      ...p,
                      lines: p.lines.map((l) => (l === line ? n : l)),
                    });
                    wire(n);
                  }}
                />
              ))}
            </div>
          )}
          <p>
            {desc(line.a)} → {desc(line.b)}
          </p>
        </>
      ) : (
        <>
          <h4>柜体尺寸 · mm</h4>
          <Presets
            p={p}
            apply={(v) => {
              commit(v);
              fit();
            }}
          />
          {["width", "height", "depth", "w", "h"].map((k, i) => (
            <Field
              key={k}
              label={["柜宽", "柜高", "柜深", "安装板宽", "安装板高"][i] + " (mm)"}
              v={p[k]}
              set={(v) => {
                if (v >= 50 && v <= 10000) {
                  commit({ ...p, box: "", [k]: v });
                  fit();
                } else notice("请输入 50～10000 mm");
              }}
            />
          ))}
          <label>
            安装板前后安装位 (3D 深度)
            <select
              value={p.platePos || "auto"}
              onChange={(e) => commit({ ...p, platePos: e.target.value })}
            >
              <option value="auto">自动（深柜 ≥500mm 居中 / 浅箱靠后）</option>
              <option value="center">柜体中部居中安装</option>
              <option value="back">紧贴后背板安装 (距后 19mm)</option>
              <option value="custom">自定义距后背板距离</option>
            </select>
          </label>
          {(p.platePos || "auto") === "custom" && (
            <Field
              label="安装板距后背距离 (mm)"
              v={p.plateOffsetMm ?? getPlateDepthOffset(p)}
              set={(v) => {
                const maxOff = Math.max(19, (p.depth || 250) - 120);
                if (v >= 19 && v <= maxOff) {
                  commit({ ...p, plateOffsetMm: Math.round(v) });
                } else notice(`请输入 19～${maxOff} mm`);
              }}
            />
          )}
          <small style={{ color: "#64748b", display: "block", marginTop: -2, marginBottom: 6 }}>
            当前安装板距后背 {getPlateDepthOffset(p)} mm · 前方可用深度 {Math.max(0, (p.depth || 250) - getPlateDepthOffset(p) - 7)} mm
          </small>
          <p>调整尺寸保留器件原坐标，请复核边界。</p>
          <h4>默认零地排与继电器配置（2D/3D/原理图联动）</h4>
          <div className="acc-list">
            {[
              ["peBar", "默认配置 12 孔 PE 接地铜排"],
              ["nBar", "默认配置 12 孔 N 零线铜排"],
              ["relayBank", "默认配置 4 路中间继电器控制组 (RXM2LB2BD)"],
            ].map(([dk, label]) => {
              const checked =
                dk === "peBar"
                  ? p.items.some((o) => o.cat === "汇流排" && /PE/i.test(`${o.tag} ${o.model}`))
                  : dk === "nBar"
                    ? p.items.some((o) => o.cat === "汇流排" && /^N\b|N-BAR/i.test(`${o.tag} ${o.model}`))
                    : p.items.filter((o) => o.cat === "继电器").length >= 2;
              return (
                <label key={dk}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const nextP = syncCabinetDefaults(p, parts, { [dk]: e.target.checked });
                      commit(nextP);
                      notice(e.target.checked ? `已启用${label.replace("默认配置 ", "")}` : `已移除默认${dk}`);
                    }}
                  />
                  {label}
                </label>
              );
            })}
          </div>
          <h4>柜体必备附件（3D 实时显示）</h4>
          <div className="acc-list">
            {[
              ["docPocket", "前门内侧图纸文件夹（A4 资料袋）"],
              ["cabinetLight", "顶部柜内 LED 照明灯与开关"],
              ["coolingFan", "侧板散热风机与百叶滤网"],
              ["groundingBar", "底部接地铜汇流排"],
              ["doorGround", "柜体与柜门跨接保护地线（黄绿软连接，默认）"],
            ].map(([ak, label]) => {
              const checked = p.accessories?.[ak] ?? true;
              return (
                <label key={ak}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      commit({
                        ...p,
                        accessories: {
                          docPocket: true,
                          cabinetLight: true,
                          coolingFan: true,
                          groundingBar: true,
                          doorGround: true,
                          ...(p.accessories || {}),
                          [ak]: e.target.checked,
                        },
                      })
                    }
                  />
                  {label}
                </label>
              );
            })}
          </div>
        </>
      )}
    </aside>
  );
});

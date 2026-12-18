import React, { memo, useLayoutEffect, useRef } from "react";
import { NAMEPLATE_STYLES } from "../outputs/nameplate";
import { AUX_CONTACT_MODULES } from "../core/engineering";

const PAINT_CACHE = new Map();
const PAINT_CACHE_LIMIT = 240;

export function paintCacheKey(o, maxPixels = 512) {
  const needsTag = o.cat === "铭牌" || o.kind === "terminal" || o.cat === "端子" || !o.model;
  const pinsKey = (o.pins || []).map((x) => x[0]).join(",");
  return [
    o.model || "",
    o.brand || "",
    o.cat || "",
    o.name || "",
    needsTag ? o.tag || "" : "",
    o.w || 0,
    o.h || 0,
    maxPixels,
    o.auxModule || "",
    o.plateMeta ? JSON.stringify(o.plateMeta) : "",
    o.terminalMeta ? JSON.stringify(o.terminalMeta) : "",
    o.pins?.length || 0,
    pinsKey,
  ].join("|");
}

const BRAND_PALETTE = {
  西门子: { accent: "#009999", dark: "#273136", light: "#eef2f3", text: "#007c80" },
  施耐德: { accent: "#009e4d", dark: "#2c3439", light: "#f7f8f7", text: "#00823e" },
  正泰: { accent: "#005bac", dark: "#293542", light: "#f6f8fa", text: "#005199" },
  德力西: { accent: "#d71920", dark: "#30343a", light: "#f7f7f8", text: "#c4161c" },
  ABB: { accent: "#e1001a", dark: "#2f3337", light: "#f2f3f5", text: "#c90016" },
  明纬: { accent: "#154863", dark: "#2b363d", light: "#d3d9dd", text: "#ffffff" },
  三菱: { accent: "#e65c00", dark: "#22262b", light: "#373d44", text: "#f2f5f7" },
  汇川: { accent: "#f07c00", dark: "#252b31", light: "#eceff2", text: "#d96e00" },
  欧姆龙: { accent: "#005eb8", dark: "#242c35", light: "#e8edf2", text: "#004c97" },
  菲尼克斯: { accent: "#009682", dark: "#3a4046", light: "#dfe4e8", text: "#007968" },
  皮尔兹: { accent: "#f2c200", dark: "#313639", light: "#f6da3a", text: "#1d2226" },
  摩莎: { accent: "#006fb9", dark: "#1d3a4f", light: "#d2dade", text: "#005792" },
  威图: { accent: "#78838c", dark: "#2b333a", light: "#dde2e6", text: "#2b333a" },
  台达: { accent: "#0077c8", dark: "#282e34", light: "#dce2e8", text: "#0061a6" },
  威纶通: { accent: "#0093d0", dark: "#2d353c", light: "#dfe4e8", text: "#0073a8" },
  步科: { accent: "#1082c5", dark: "#213342", light: "#dce3e8", text: "#0d6aa3" },
  昆仑通态: { accent: "#00a0e9", dark: "#1f2429", light: "#d5dce2", text: "#0077b3" },
  STEGO: { accent: "#e35205", dark: "#2f353b", light: "#e4e7ea", text: "#c94700" },
};

export function getPaintedCanvas(o, maxPixels = 512) {
  const k = paintCacheKey(o, maxPixels);
  let cv = PAINT_CACHE.get(k);
  if (cv) {
    PAINT_CACHE.delete(k);
    PAINT_CACHE.set(k, cv);
    return cv;
  }
  cv = document.createElement("canvas");
  drawFaceToCanvas(cv, o, maxPixels);
  if (PAINT_CACHE.size >= PAINT_CACHE_LIMIT) {
    const oldest = PAINT_CACHE.keys().next().value;
    if (oldest !== undefined) PAINT_CACHE.delete(oldest);
  }
  PAINT_CACHE.set(k, cv);
  return cv;
}

export function paint(canvas, o, maxPixels = 512) {
  const cached = getPaintedCanvas(o, maxPixels);
  if (canvas === cached) return;
  if (canvas.width !== cached.width) canvas.width = cached.width;
  if (canvas.height !== cached.height) canvas.height = cached.height;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(cached, 0, 0);
}

function drawFaceToCanvas(canvas, o, maxPixels = 512) {
  const w = Math.max(1, Number(o.w) || 40);
  const h = Math.max(1, Number(o.h) || 60);
  const ratio = Math.min(4, Math.max(2, maxPixels / Math.max(w, h)));
  canvas.width = Math.ceil(w * ratio);
  canvas.height = Math.ceil(h * ratio);
  const c = canvas.getContext("2d");
  c.scale(ratio, ratio);

  const pal = BRAND_PALETTE[o.brand] || {
    accent: "#00827d",
    dark: "#2d353b",
    light: "#eef1f3",
    text: "#1c2b33",
  };
  const m = (o.model || "").toUpperCase();
  const cat = o.cat || "";
  const nm = o.name || "";

  function rect(x, y, rw, rh, ...cols) {
    if (cols.length === 1) {
      c.fillStyle = cols[0];
    } else {
      const g = c.createLinearGradient(x, y, x + rw, y + rh);
      cols.forEach((v, i) => g.addColorStop(i / Math.max(1, cols.length - 1), v));
      c.fillStyle = g;
    }
    c.fillRect(x, y, rw, rh);
  }

  function rrect(x, y, rw, rh, rad, fill, stroke, lw = 0.4) {
    if (!(rw > 0 && rh > 0)) return;
    const r = Math.max(0, Math.min(rad, rw / 2, rh / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + rw, y, x + rw, y + rh, r);
    c.arcTo(x + rw, y + rh, x, y + rh, r);
    c.arcTo(x, y + rh, x, y, r);
    c.arcTo(x, y, x + rw, y, r);
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.lineWidth = lw;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }

  function grad(x, y, rw, rh, ...cols) {
    const g = c.createLinearGradient(x, y, x + rw, y + rh);
    cols.forEach((v, i) => g.addColorStop(i / Math.max(1, cols.length - 1), v));
    return g;
  }

  function vgrad(x, y, rh, ...cols) {
    const g = c.createLinearGradient(x, y, x, y + rh);
    cols.forEach((v, i) => g.addColorStop(i / Math.max(1, cols.length - 1), v));
    return g;
  }

  function hgrad(x, y, rw, ...cols) {
    const g = c.createLinearGradient(x, y, x + rw, y);
    cols.forEach((v, i) => g.addColorStop(i / Math.max(1, cols.length - 1), v));
    return g;
  }

  function label(txt, x, y, size, color = "#182a2c", max = w - 4, align = "left", bold = true) {
    c.fillStyle = color;
    c.font = `${bold ? "bold " : ""}${size}px Arial, "Microsoft YaHei UI", sans-serif`;
    c.textAlign = align;
    c.fillText(String(txt ?? ""), x, y, max);
    c.textAlign = "left";
  }

  function screw(x, y, r = 2.4, phillips = true) {
    // Recessed socket shadow
    c.fillStyle = "#1d2226";
    c.beginPath();
    c.arc(x, y, r * 1.18, 0, Math.PI * 2);
    c.fill();
    // Metallic head
    const g = c.createRadialGradient(x - r * 0.28, y - r * 0.28, 0, x, y, r);
    g.addColorStop(0, "#fdfdf7");
    g.addColorStop(0.55, "#b7bab6");
    g.addColorStop(0.82, "#62676b");
    g.addColorStop(1, "#2a2e30");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    // Slot
    c.fillStyle = "#2d3134";
    c.fillRect(x - r * 0.62, y - r * 0.14, r * 1.24, r * 0.28);
    if (phillips) {
      c.fillRect(x - r * 0.14, y - r * 0.56, r * 0.28, r * 1.12);
    }
  }

  function led(x, y, r, color, on = true) {
    c.fillStyle = "#1a2024";
    c.beginPath();
    c.arc(x, y, r * 1.35, 0, Math.PI * 2);
    c.fill();
    if (on) {
      const glow = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
      glow.addColorStop(0, color + "aa");
      glow.addColorStop(1, color + "00");
      c.fillStyle = glow;
      c.beginPath();
      c.arc(x, y, r * 2.4, 0, Math.PI * 2);
      c.fill();
    }
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
    g.addColorStop(0, on ? "#ffffff" : "#444c52");
    g.addColorStop(0.45, on ? color : "#262b2f");
    g.addColorStop(1, on ? color : "#121618");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  function dot(x, y, r, color = "#fecaca") {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, Math.max(0.2, r), 0, Math.PI * 2);
    c.fill();
  }

  function grille(x, y, gw, gh, pitch = 3.2, col = "#1e2428") {
    for (let yy = y; yy < y + gh - 0.8; yy += pitch) {
      rect(x, yy, gw, Math.max(0.9, pitch * 0.48), col, "#3a4248");
    }
  }

  function segDisplay(x, y, sw, sh, txt, fg = "#ff3b2f", bg = "#140909") {
    rrect(x, y, sw, sh, 1.2, bg, "#4b5258", 0.5);
    c.fillStyle = fg;
    c.font = `bold ${Math.max(4, sh * 0.72)}px "Consolas", "Courier New", monospace`;
    c.textAlign = "center";
    c.fillText(txt, x + sw / 2, y + sh * 0.76, sw - 2);
    c.textAlign = "left";
  }

  function rj45(x, y, rw, rh) {
    rrect(x, y, rw, rh, 0.8, "#b8c0c6", "#586066", 0.5);
    rrect(x + rw * 0.14, y + rh * 0.16, rw * 0.72, rh * 0.68, 0.4, "#15191d");
    rect(x + rw * 0.3, y + rh * 0.1, rw * 0.4, rh * 0.16, "#15191d");
    // Gold pins
    for (let i = 0; i < 4; i++) {
      rect(x + rw * (0.26 + i * 0.13), y + rh * 0.62, rw * 0.06, rh * 0.2, "#d8a838");
    }
    // Tiny link LEDs
    rect(x + 0.8, y + 0.8, rw * 0.18, rh * 0.15, "#4ade80");
    rect(x + rw * 0.82 - 0.8, y + 0.8, rw * 0.18, rh * 0.15, "#facc15");
  }

  // 1. Pushbuttons, Emergency Stops, Selector Switches, Pilot Lamps
  if (cat === "按钮指示" || /^XB2B|^LAY5|^NP2|^ND16/.test(m)) {
    const stop = /急停|542/.test(m + nm);
    const knob = /旋钮|BD\d|选择/.test(m + nm);
    const lamp = /指示灯|BVB|ND16/.test(m + nm);
    const cx = w / 2,
      cy = h / 2,
      R = Math.min(w, h) * 0.48;
    const capCol = /绿|31|B3/.test(m + nm)
      ? ["#49e091", "#00a65a", "#006938"]
      : /黄|5LC/.test(m + nm)
        ? ["#ffe866", "#f2b705", "#b07c00"]
        : /蓝/.test(m + nm)
          ? ["#5cb8ff", "#0074d9", "#004785"]
          : /红|急停|42|542|B4/.test(m + nm)
            ? ["#ff6b60", "#dc2626", "#881313"]
            : ["#ffffff", "#d8dee2", "#9ba3a9"];

    if (stop) {
      // Yellow legend plate
      rrect(1, 1, w - 2, h - 2, w * 0.15, "#ffd21f", "#b88a00", 0.8);
      c.strokeStyle = "#222";
      c.lineWidth = 0.6;
      c.beginPath();
      c.arc(cx, cy, R * 0.88, 0, Math.PI * 2);
      c.stroke();
      // Mushroom cap
      const g = c.createRadialGradient(cx - R * 0.25, cy - R * 0.25, 1, cx, cy, R * 0.72);
      g.addColorStop(0, "#ff7b72");
      g.addColorStop(0.55, "#dc2626");
      g.addColorStop(1, "#7f1d1d");
      c.fillStyle = g;
      c.beginPath();
      c.arc(cx, cy, R * 0.72, 0, Math.PI * 2);
      c.fill();
      // White reset arrows
      c.strokeStyle = "#fff";
      c.lineWidth = Math.max(0.9, R * 0.07);
      for (const a0 of [0.3, Math.PI + 0.3]) {
        c.beginPath();
        c.arc(cx, cy, R * 0.44, a0, a0 + 1.5);
        c.stroke();
      }
    } else {
      // Outer metallic bezel
      const bezel = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      bezel.addColorStop(0, "#eef2f4");
      bezel.addColorStop(0.5, "#8d969d");
      bezel.addColorStop(1, "#dce1e5");
      c.fillStyle = bezel;
      c.beginPath();
      c.arc(cx, cy, R, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#262d33";
      c.beginPath();
      c.arc(cx, cy, R * 0.82, 0, Math.PI * 2);
      c.fill();
      if (knob) {
        c.fillStyle = "#191f24";
        c.beginPath();
        c.arc(cx, cy, R * 0.72, 0, Math.PI * 2);
        c.fill();
        c.save();
        c.translate(cx, cy);
        c.rotate(-0.45);
        rrect(-R * 0.16, -R * 0.72, R * 0.32, R * 1.44, R * 0.12, "#2f363c", "#6c767f", 0.5);
        rect(-R * 0.05, -R * 0.65, R * 0.1, R * 0.48, "#f4f6f7");
        c.restore();
      } else {
        const g = c.createRadialGradient(
          cx - R * (lamp ? 0.12 : 0.22),
          cy - R * (lamp ? 0.12 : 0.22),
          0,
          cx,
          cy,
          R * 0.68,
        );
        g.addColorStop(0, lamp ? "#ffffff" : capCol[0]);
        g.addColorStop(0.55, capCol[1]);
        g.addColorStop(1, capCol[2]);
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, R * 0.68, 0, Math.PI * 2);
        c.fill();
        if (lamp) {
          c.strokeStyle = "#ffffff55";
          c.lineWidth = 0.7;
          c.beginPath();
          c.arc(cx, cy, R * 0.46, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }
    return;
  }

  // 2. PLC & IO Modules (accurately differentiate CPUs from I/O expansion modules)
  if (cat === "PLC") {
    const isMit = /FX|三菱|Q0|A6TBX/.test(m + o.brand);
    const is1500 = /6ES75|6ES715/.test(m);
    const is200Smart = /6ES7288/i.test(m);
    const is1200 = /^6ES72[1-4]|121[12457]C|SM\s*12[23]/i.test(m + " " + nm);
    const isInov = /EASY|H5U|AM4\d|汇川/.test(m + o.brand);
    const isExpansion =
      /-(2DE|2DR|2QR|2DT|3AE|3AQ|3AM|3AR|3AT|5AE|5AQ)|6ES722[123]|6ES723[124]|6ES713[1245]|6ES752[12]|6ES753[12]|扩展|EM\s*(DI|DQ|DE|DR|AE|AQ|AM|AT|AR)|SM\s*12[23]|FX\d+U?-\d+E|FX5-\d+E|DVP\d+(XM|XN|XP|XA)|173[48]-I|173[48]-O/i.test(
        m + " " + nm,
      );
    const isCpu = !isExpansion && (/CPU|1SR|1ST|1CR|6ES721|6ES751|FX5U|H5U|AM4|EASY|XC|XD|AENTR/i.test(m + " " + nm) || w >= 85);

    if (is200Smart) {
      const midTop = h * 0.352;
      const midBot = h * 0.602;
      const drawBevel = (x, y, rw, col) => rect(x, y, rw, 0.45, col);
      const drawIoBank = (gx, gy, gw, cnt, tag, ledsOnTop) => {
        const pitch = Math.max(1.45, Math.min(2.4, (gw - 9.0) / 8));
        const boxW = Math.min(gw, 8 * pitch + 8.6);
        const ledY = ledsOnTop ? gy : gy + 4.35;
        const txtY = ledsOnTop ? gy + 2.0 : gy;
        const ledW = Math.max(0.9, pitch * 0.56);
        const ledH = 1.45;
        // LED lens strip groove
        rect(gx + 0.45, ledY - 0.15, 8 * pitch + 0.4, ledH + 0.4, "#1e2428");
        for (let b = 0; b < cnt; b++) {
          const lx = gx + 0.8 + b * pitch;
          const lit = b < 2 && /DIa|DQa/i.test(tag);
          rect(lx, ledY, ledW, ledH, lit ? "#4ade80" : "#252b30");
          if (lit) {
            c.fillStyle = "rgba(74, 222, 128, 0.25)";
            c.fillRect(lx - 0.25, ledY - 0.2, ledW + 0.5, ledH + 0.4);
          }
        }
        // Thin Siemens etched border around .0..7 and group tag
        rrect(gx, txtY, boxW, 3.6, 0.5, "#343b40", "#8d969e", 0.26);
        const fz = Math.min(2.1, Math.max(1.5, pitch * 0.9));
        for (let b = 0; b < 8; b++) {
          label(`.${b}`, gx + 0.8 + (b + 0.5) * pitch, txtY + 2.65, fz, b < cnt ? "#d7dfe5" : "#778087", pitch + 0.4, "center", false);
        }
        rect(gx + 8 * pitch + 1.0, txtY + 0.3, 0.25, 3.0, "#6d767e");
        label(tag, gx + 8 * pitch + 1.6, txtY + 2.65, fz, "#e2e8ed", Math.max(4, boxW - 8 * pitch - 2.2), "left", false);
      };

      if (isCpu) {
        const codeMatch = m.match(/-(1(?:SR|ST|CR|CT)\d{2})/i);
        const cpuCode = codeMatch ? codeMatch[1].slice(1).toUpperCase() : "SR40";
        const pts = Number(cpuCode.slice(2)) || 40;
        const diTop =
          pts === 20
            ? [{ tag: "DIa", cnt: 8 }, { tag: "DIb", cnt: 4 }]
            : pts === 60
              ? [{ tag: "DIa", cnt: 8 }, { tag: "DIb", cnt: 8 }, { tag: "DIc", cnt: 8 }]
              : [{ tag: "DIa", cnt: 8 }, { tag: "DIb", cnt: 8 }];
        const diMid =
          pts === 20
            ? []
            : pts === 30
              ? [{ tag: "DIc", cnt: 2 }]
              : pts === 60
                ? [{ tag: "DId", cnt: 8 }, { tag: "DIe", cnt: 4 }]
                : [{ tag: "DIc", cnt: 8 }];
        const dqBot =
          pts === 20
            ? [{ tag: "DQa", cnt: 8 }]
            : pts === 30
              ? [{ tag: "DQa", cnt: 8 }, { tag: "DQb", cnt: 4 }]
              : pts === 60
                ? [{ tag: "DQa", cnt: 8 }, { tag: "DQb", cnt: 8 }, { tag: "DQc", cnt: 8 }]
                : [{ tag: "DQa", cnt: 8 }, { tag: "DQb", cnt: 8 }];

        const bayLeft = Math.max(3.4, Math.min(4.8, w * 0.036));
        const dbCx = Math.max(10.5, Math.min(20.0, w * 0.115));
        const bayRight = Math.min(w * 0.25, dbCx + 6.4);
        const statusRight = Math.min(27, Math.max(21, w * 0.21));
        const sbRight = Math.min(62, Math.max(statusRight + 15, w * 0.478));
        const ioLeft = sbRight + 1.2;
        const ioW = Math.max(24, w - 2.6 - ioLeft);

        // 1. Stepped matte Siemens charcoal housing silhouette
        rrect(0, 0, w, midBot, 1.0, vgrad(0, 0, midBot, "#4b5358", "#3e454a", "#353c41"), "#1b2024", 0.55);
        rrect(bayLeft, midBot - 1, bayRight - bayLeft + 1, h * 0.955 - midBot + 1, 0.8, vgrad(0, midBot, h * 0.36, "#2c3237", "#21262a"), "#14181c", 0.5);
        rrect(bayRight, midBot, w - bayRight, h - midBot, 0.9, vgrad(0, midBot, h - midBot, "#3e454a", "#33393e", "#2b3136"), "#181d21", 0.55);

        // 2. Top closed terminal flip cover + barrel hinge
        rect(0.4, 0.4, w - 0.8, midTop - 2.4, "#4b5358", "#434a4f", "#3a4045");
        drawBevel(0.6, 0.6, w - 1.2, "#626b72");
        rect(0.4, midTop - 2.2, w - 0.8, 2.2, "#22282c");
        rrect(2.2, midTop - 1.9, w - 4.4, 1.6, 0.7, vgrad(0, midTop - 2, 1.8, "#565f66", "#2a3034"));
        rect(1.0, midTop - 2.4, 1.1, 2.5, "#15191c");
        rect(w - 2.1, midTop - 2.4, 1.1, 2.5, "#15191c");

        // Top-left SIEMENS badge
        const badgeW = Math.max(16, Math.min(22, w * 0.175));
        rrect(w * 0.056, h * 0.044, badgeW + 1.0, 6.8, 0.6, "#1f2529");
        rrect(w * 0.056 + 0.5, h * 0.044 + 0.5, badgeW, 5.8, 0.4, "#009999");
        label("SIEMENS", w * 0.056 + 0.5 + badgeW / 2, h * 0.044 + 4.7, 3.55, "#ffffff", badgeW - 1.6, "center", true);

        // Top-right SIMATIC S7-200 / SMART
        label("SIMATIC S7-200", w - 4.5, h * 0.095, Math.min(4.3, w * 0.036), "#cfd7dc", w * 0.46, "right", false);
        label("SMART", w - 4.5, h * 0.146, Math.min(4.3, w * 0.036), "#cfd7dc", w * 0.35, "right", false);

        // 3. Middle band: Status LEDs + Signal Board Bay + I/O Matrix
        rect(0.4, midTop + 0.2, w - 0.8, midBot - midTop - 0.4, "#3a4146");
        // Left RUN / STOP / ERROR LEDs + rotated labels
        const stLabels = [
          ["RUN", "#4ade80", true],
          ["STOP", "#252c30", false],
          ["ERROR", "#252c30", false],
        ];
        const stPitch = Math.max(2.9, Math.min(3.8, (statusRight - 5) / 3));
        const stX0 = Math.max(6.2, statusRight * 0.34);
        stLabels.forEach(([txt, col, on], idx) => {
          const lx = stX0 + idx * stPitch;
          rect(lx - 0.9, midTop + 1.1, 1.8, 1.35, "#191e22");
          rect(lx - 0.7, midTop + 1.25, 1.4, 1.05, col);
          if (on) {
            c.fillStyle = "rgba(74, 222, 128, 0.28)";
            c.fillRect(lx - 1.2, midTop + 0.9, 2.4, 1.8);
          }
          c.save();
          c.translate(lx + 0.8, midTop + 4.3);
          c.rotate(-Math.PI / 2);
          c.fillStyle = "#c5cdd3";
          c.font = `2.35px Arial, sans-serif`;
          c.textAlign = "right";
          c.fillText(txt, 0, 0);
          c.restore();
        });

        // Signal Board blank tile
        rect(statusRight, midTop + 0.3, 0.65, midBot - midTop - 0.6, "#171b1f");
        rect(sbRight, midTop + 0.3, 0.65, midBot - midTop - 0.6, "#171b1f");
        rrect(statusRight + 0.8, midTop + 1.0, sbRight - statusRight - 1.0, midBot - midTop - 2.2, 0.6, vgrad(0, midTop, midBot - midTop, "#383f44", "#2f353a"), "#22282c", 0.35);
        drawBevel(statusRight + 1.0, midTop + 1.2, sbRight - statusRight - 1.4, "#4b5359");

        // Right I/O LEDs + Legend Matrix + CPU designation
        const topCols = Math.max(2, diTop.length);
        const topGrpW = (ioW - (topCols - 1) * 1.4) / topCols;
        diTop.forEach((g, idx) => {
          drawIoBank(ioLeft + idx * (topGrpW + 1.4), midTop + 1.0, topGrpW, g.cnt, g.tag, true);
        });
        // Horizontal separator rib across I/O zone
        rect(ioLeft - 0.6, midTop + 7.7, w - ioLeft, 0.55, "#191e22");
        drawBevel(ioLeft - 0.6, midTop + 8.25, w - ioLeft, "#525b61");

        diMid.forEach((g, idx) => {
          drawIoBank(ioLeft + idx * (topGrpW + 1.4), midTop + 9.2, topGrpW, g.cnt, g.tag, true);
        });
        label(`CPU ${cpuCode}`, w - 4.2, midTop + 14.8, Math.min(4.0, w * 0.032), "#cfd7dc", w * 0.25, "right", false);

        const botCols = Math.max(2, dqBot.length);
        const botGrpW = (ioW - (botCols - 1) * 1.4) / botCols;
        dqBot.forEach((g, idx) => {
          drawIoBank(ioLeft + idx * (botGrpW + 1.4), midBot - 7.6, botGrpW, g.cnt, g.tag, false);
        });

        // 4. Bottom-left RS485 X20 DB9 port bay
        const dbCy = h * 0.775;
        const dbBayH = h * 0.952 - midBot;
        rrect(bayLeft + 0.6, midBot + 0.6, bayRight - bayLeft - 1.2, dbBayH - 1.2, 0.6, "#22272c", "#14181b", 0.4);
        // Rotated "RS485 X20" legend
        c.save();
        c.translate(bayLeft + 2.8, dbCy);
        c.rotate(-Math.PI / 2);
        c.fillStyle = "#b5bec4";
        c.font = `2.25px Arial, sans-serif`;
        c.textAlign = "center";
        c.fillText("RS485 X20", 0, 0);
        c.restore();

        // Metallic hex jackscrews (top & bottom) + vertical DB9 female connector
        const dbW = Math.min(7.4, bayRight - dbCx + 3.2);
        const screwDy = Math.min(11.0, dbBayH * 0.31);
        for (const sy of [dbCy - screwDy, dbCy + screwDy]) {
          const sr = 2.05;
          c.fillStyle = "#101417";
          c.beginPath();
          c.arc(dbCx, sy, sr * 1.25, 0, Math.PI * 2);
          c.fill();
          const sg = c.createRadialGradient(dbCx - 0.6, sy - 0.6, 0, dbCx, sy, sr);
          sg.addColorStop(0, "#f5f1e2");
          sg.addColorStop(0.55, "#b3ab96");
          sg.addColorStop(0.85, "#6b6659");
          sg.addColorStop(1, "#33302b");
          c.fillStyle = sg;
          c.beginPath();
          c.arc(dbCx, sy, sr, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = "#202428";
          c.beginPath();
          c.arc(dbCx, sy, sr * 0.46, 0, Math.PI * 2);
          c.fill();
        }
        // DB9 Flange & D-shell shield
        rrect(dbCx - dbW * 0.48, dbCy - screwDy + 2.4, dbW * 0.96, (screwDy - 2.4) * 2, 1.0, hgrad(dbCx - dbW * 0.5, 0, dbW, "#c6cdd2", "#8e969c", "#545b61"), "#22272b", 0.4);
        rrect(dbCx - dbW * 0.42, dbCy - 7.4, dbW * 0.84, 14.8, 1.5, hgrad(dbCx - dbW * 0.4, 0, dbW * 0.84, "#dce2e6", "#9ba3a9", "#5c646a"), "#2b3136", 0.45);
        rrect(dbCx - dbW * 0.28, dbCy - 6.1, dbW * 0.56, 12.2, 1.0, "#182028", "#485159", 0.35);
        // 5 left + 4 right pin sockets
        for (let i = 0; i < 5; i++) {
          dot(dbCx - dbW * 0.11, dbCy - 4.2 + i * 2.1, 0.55, "#b7bec4");
          dot(dbCx - dbW * 0.11, dbCy - 4.2 + i * 2.1, 0.35, "#0b0f13");
        }
        for (let i = 0; i < 4; i++) {
          dot(dbCx + dbW * 0.11, dbCy - 3.15 + i * 2.1, 0.55, "#b7bec4");
          dot(dbCx + dbW * 0.11, dbCy - 3.15 + i * 2.1, 0.35, "#0b0f13");
        }

        // 5. Bottom-right closed terminal flip cover + barrel hinge
        rect(bayRight + 0.2, midBot + 0.2, w - bayRight - 0.6, 2.3, "#202529");
        rrect(bayRight + 1.4, midBot + 0.5, w - bayRight - 3.4, 1.6, 0.7, vgrad(0, midBot, 2.0, "#545d64", "#2a3034"));
        drawBevel(bayRight + 0.4, midBot + 2.6, w - bayRight - 0.8, "#565f66");
        rect(bayRight + 0.4, h - 1.2, w - bayRight - 0.8, 0.8, "#22282c");
      } else {
        // S7-200 SMART EM/SM Expansion Module (matching matte charcoal housing, NO DB9/RJ45)
        rrect(0, 0, w, h, 1.2, vgrad(0, 0, h, "#4b5358", "#3a4146", "#2c3237"), "#181d21", 0.55);
        rect(0.4, 0.4, w - 0.8, midTop - 2.2, "#4b5358", "#3d4449");
        drawBevel(0.6, 0.6, w - 1.2, "#626b72");
        rect(0.4, midTop - 2.0, w - 0.8, 2.0, "#202529");
        rrect(1.8, midTop - 1.7, w - 3.6, 1.4, 0.6, "#4d555c");
        rect(0.4, midBot + 0.2, w - 0.8, 2.0, "#202529");
        rrect(1.8, midBot + 0.5, w - 3.6, 1.4, 0.6, "#4d555c");

        const bw = Math.min(20, w - 6);
        rrect(3, h * 0.045, bw, 5.5, 0.4, "#009999");
        label("SIEMENS", 3 + bw / 2, h * 0.045 + 4.1, 3.2, "#fff", bw - 1.4, "center", true);
        label("SIMATIC", w - 3, h * 0.145, 2.7, "#cfd7dc", w - 6, "right", false);

        led(5.5, midTop + 3.2, 0.9, "#4ade80", true);
        label("DIAG", 8.5, midTop + 4.1, 2.2, "#c8d0d6", w - 11, "left", false);
        const ioTag = m.split("-")[1] || "EM";
        drawIoBank(3.5, midTop + 7.5, w - 7, 8, ioTag.slice(0, 5), true);
        label(ioTag, w - 3, midBot - 2.8, 2.8, "#cfd7dc", w - 6, "right", false);
      }
      return;
    }

    if (is1200) {
      const midTop = h * 0.378;
      const midBot = h * 0.658;
      const drawS1200Bracket = (gx, gy, gw, cnt, slots, tag, isDI, activeOn = false) => {
        const pitch = Math.max(1.4, Math.min(2.25, (gw - 0.8) / Math.max(4, slots)));
        const spanW = slots * pitch;
        const ledSize = Math.max(0.95, pitch * 0.52);
        const ledY = isDI ? gy : gy + 6.9;
        // Row of tiny square recessed LEDs
        for (let b = 0; b < cnt; b++) {
          const lx = gx + (b + 0.5) * pitch - ledSize / 2;
          const lit = activeOn && b < 2;
          rect(lx - 0.15, ledY - 0.15, ledSize + 0.3, ledSize + 0.3, "#36404a");
          rect(lx, ledY, ledSize, ledSize, lit ? "#4ade80" : "#4b5662");
          if (lit) {
            c.fillStyle = "rgba(74, 222, 128, 0.28)";
            c.fillRect(lx - 0.35, ledY - 0.35, ledSize + 0.7, ledSize + 0.7);
          }
        }
        const fz = Math.min(1.95, Math.max(1.4, pitch * 0.88));
        if (isDI) {
          // .0 .1 ... above open-top U-bracket, then DI a / DI b below
          for (let b = 0; b < cnt; b++) {
            label(`.${b}`, gx + (b + 0.5) * pitch, gy + 3.6, fz, "#eef3f8", pitch + 0.4, "center", false);
          }
          c.strokeStyle = "#d0dae3";
          c.lineWidth = 0.26;
          c.beginPath();
          c.moveTo(gx + 0.15, gy + 3.1);
          c.lineTo(gx + 0.15, gy + 4.35);
          c.lineTo(gx + spanW - 0.15, gy + 4.35);
          c.lineTo(gx + spanW - 0.15, gy + 3.1);
          c.stroke();
          label(tag, gx + 0.2, gy + 6.6, fz + 0.15, "#e6edf3", spanW, "left", false);
        } else {
          // DQ a / DQ b on top, then open-bottom bracket around .0 .1 ..., then LEDs at bottom
          label(tag, gx + 0.2, gy + 1.6, fz + 0.15, "#e6edf3", spanW, "left", false);
          c.strokeStyle = "#d0dae3";
          c.lineWidth = 0.26;
          c.beginPath();
          c.moveTo(gx + 0.15, gy + 3.7);
          c.lineTo(gx + 0.15, gy + 2.45);
          c.lineTo(gx + spanW - 0.15, gy + 2.45);
          c.lineTo(gx + spanW - 0.15, gy + 3.7);
          c.stroke();
          for (let b = 0; b < cnt; b++) {
            label(`.${b}`, gx + (b + 0.5) * pitch, gy + 5.1, fz, "#eef3f8", pitch + 0.4, "center", false);
          }
        }
      };

      const drawContouredBody = (hasCurves) => {
        if (!hasCurves) {
          rrect(0.5, 0.5, w - 1, h - 1, 1.0, vgrad(0, 0, h, "#8b99a9", "#7b899a", "#6b798a"), "#3d4854", 0.55);
          return;
        }
        // Iconic S7-1200 contoured front face: clean top-right crest + bottom-left curved chin (no dark top vent bar in 2D front elevation)
        c.beginPath();
        c.moveTo(1.2, 2.6);
        c.lineTo(w * 0.74, 2.6);
        c.quadraticCurveTo(w * 0.88, 1.1, w - 1.0, 1.0);
        c.lineTo(w - 1.0, h - 3.6);
        c.lineTo(w * 0.24, h - 3.6);
        c.quadraticCurveTo(w * 0.14, h - 0.8, w * 0.08, h - 0.6);
        c.lineTo(1.2, h - 0.6);
        c.closePath();
        c.fillStyle = vgrad(0, 0, h, "#8b99a9", "#7b899a", "#6c7a8b");
        c.fill();
        c.lineWidth = 0.55;
        c.strokeStyle = "#3c4753";
        c.stroke();
        // Crisp top specular edge
        c.beginPath();
        c.moveTo(1.4, 2.9);
        c.lineTo(w * 0.74, 2.9);
        c.quadraticCurveTo(w * 0.88, 1.4, w - 1.2, 1.3);
        c.lineWidth = 0.45;
        c.strokeStyle = "#b0bcc8";
        c.stroke();
      };

      if (isCpu) {
        const cpuMatch = m.match(/6ES721([12457])|121([12457])C/i);
        const cpuDigit = cpuMatch ? (cpuMatch[1] || cpuMatch[2]) : "5";
        const cpuNum = `121${cpuDigit}C`;
        const ioType = /-1B[EG]/i.test(m) ? "AC/DC/RLY" : /-1H[EG]/i.test(m) ? "DC/DC/RLY" : "DC/DC/DC";
        const diGroups =
          cpuDigit === "1"
            ? [{ tag: "DI a", cnt: 6, slots: 6 }]
            : cpuDigit === "2"
              ? [{ tag: "DI a", cnt: 8, slots: 8 }]
              : [
                  { tag: "DI a", cnt: 8, slots: 8 },
                  { tag: "DI b", cnt: 6, slots: 6 },
                ];
        const dqGroups =
          cpuDigit === "1"
            ? [{ tag: "DQ a", cnt: 4, slots: 4 }]
            : cpuDigit === "2"
              ? [{ tag: "DQ a", cnt: 6, slots: 6 }]
              : [
                  { tag: "DQ a", cnt: 8, slots: 8 },
                  { tag: "DQ b", cnt: 2, slots: 6 },
                ];

        drawContouredBody(true);

        // Top & bottom closed door seams + hinge pivot notches
        rect(1.4, midTop - 0.35, w - 2.8, 0.7, "#2e3741");
        rect(1.4, midTop + 0.35, w - 2.8, 0.45, "#a3b0bd");
        rect(1.4, midBot - 0.35, w - 2.8, 0.7, "#2e3741");
        rect(1.4, midBot + 0.35, w - 2.8, 0.45, "#a3b0bd");
        for (const hx of [2.5, w - 3.3]) {
          rect(hx, midTop - 2.4, 0.9, 4.6, "#2c353e");
          rect(hx, midBot - 2.2, 0.9, 4.6, "#2c353e");
        }

        // Top-left SIEMENS badge
        const badgeW = Math.max(16, Math.min(22, w * 0.175));
        const bx = Math.max(5.5, w * 0.068);
        const by = h * 0.088;
        rrect(bx - 0.5, by - 0.5, badgeW + 1.0, 6.8, 0.5, "#323c46");
        rrect(bx, by, badgeW, 5.8, 0.35, "#009999");
        label("SIEMENS", bx + badgeW / 2, by + 4.2, 3.45, "#ffffff", badgeW - 1.4, "center", true);

        // Top-right SIMATIC / S7-1200
        label("SIMATIC", w - 4.8, h * 0.132, Math.min(4.1, w * 0.033), "#e5ecf2", w * 0.36, "right", false);
        label("S7-1200", w - 4.8, h * 0.182, Math.min(4.1, w * 0.033), "#e5ecf2", w * 0.36, "right", false);

        // Middle vertical divider seams (Status | Signal Board | I/O)
        const statusRight = Math.min(31, Math.max(19, w * 0.24));
        const sbRight = Math.min(68, Math.max(statusRight + 15, w * 0.525));
        rect(statusRight, midTop + 0.5, 0.65, midBot - midTop - 1.0, "#2f3842");
        rect(sbRight, midTop + 0.5, 0.65, midBot - midTop - 1.0, "#2f3842");

        // Recessed Signal Board tile contour
        rrect(statusRight + 0.8, midTop + 1.4, sbRight - statusRight - 1.4, midBot - midTop - 2.8, 0.7, vgrad(0, midTop, midBot - midTop, "#818f9f", "#738192"), "#53606e", 0.35);

        // Status LEDs (RUN/STOP, ERROR, MAINT) + vertical rotated labels
        const stInfo = [
          ["RUN / STOP", "#4ade80", true],
          ["ERROR", "#46515d", false],
          ["MAINT", "#46515d", false],
        ];
        const stPitch = Math.max(2.9, Math.min(3.8, (statusRight - 5.5) / 3));
        const stX0 = Math.max(6.2, statusRight * 0.34);
        stInfo.forEach(([txt, col, on], idx) => {
          const lx = stX0 + idx * stPitch;
          rect(lx - 0.85, midTop + 1.5, 1.7, 1.7, "#313a44");
          rect(lx - 0.65, midTop + 1.7, 1.3, 1.3, col);
          if (on) {
            c.fillStyle = "rgba(74, 222, 128, 0.3)";
            c.fillRect(lx - 1.1, midTop + 1.3, 2.2, 2.1);
          }
          c.save();
          c.translate(lx + 0.7, midTop + 4.8);
          c.rotate(-Math.PI / 2);
          c.fillStyle = "#e6edf3";
          c.font = `2.15px Arial, sans-serif`;
          c.textAlign = "right";
          c.fillText(txt, 0, 0);
          c.restore();
        });

        // Right I/O zone: DI top, CPU xxx + DC/DC/DC middle, DQ bottom
        const ioLeft = sbRight + 2.2;
        const ioW = Math.max(24, w - 3.8 - ioLeft);
        const totalDiSlots = diGroups.reduce((s, g) => s + g.slots, 0);
        const gapX = 2.6;
        let curX = ioLeft;
        diGroups.forEach((g, idx) => {
          const gw = ((ioW - (diGroups.length - 1) * gapX) * g.slots) / totalDiSlots;
          drawS1200Bracket(curX, midTop + 1.6, gw, g.cnt, g.slots, g.tag, true, idx === 0);
          curX += gw + gapX;
        });

        label(`CPU ${cpuNum}`, w - 4.2, midTop + 13.7, Math.min(3.55, w * 0.03), "#eef3f8", ioW, "right", false);
        label(ioType, w - 4.2, midTop + 17.2, Math.min(3.1, w * 0.026), "#dde5ed", ioW, "right", false);

        const totalDqSlots = dqGroups.reduce((s, g) => s + g.slots, 0);
        curX = ioLeft;
        dqGroups.forEach((g, idx) => {
          const gw = ((ioW - (dqGroups.length - 1) * gapX) * g.slots) / totalDqSlots;
          drawS1200Bracket(curX, midBot - 9.2, gw, g.cnt, g.slots, g.tag, false, idx === 0);
          curX += gw + gapX;
        });
      } else {
        // S7-1200 SM Expansion Module (blue-slate housing, closed covers, DIAG + I/O brackets)
        drawContouredBody(false);
        rect(1.0, midTop - 0.35, w - 2.0, 0.7, "#2e3741");
        rect(1.0, midBot - 0.35, w - 2.0, 0.7, "#2e3741");
        const bw = Math.min(20, w - 6);
        rrect(3.5, h * 0.075, bw, 5.5, 0.35, "#009999");
        label("SIEMENS", 3.5 + bw / 2, h * 0.075 + 4.0, 3.1, "#ffffff", bw - 1.4, "center", true);
        label("SIMATIC", w - 3.5, h * 0.16, 2.7, "#e5ecf2", w - 7, "right", false);

        rect(5.0, midTop + 1.8, 1.6, 1.6, "#313a44");
        rect(5.2, midTop + 2.0, 1.2, 1.2, "#4ade80");
        label("DIAG", 8.2, midTop + 3.4, 2.1, "#e6edf3", w - 11, "left", false);

        const smMatch = m.match(/6ES72(2[123]|3[124])|SM\s*(12\d{2})/i);
        const smTag = smMatch ? (smMatch[2] ? `SM ${smMatch[2]}` : `SM 12${smMatch[1]}`) : "SM 1200";
        drawS1200Bracket(3.5, midTop + 6.5, w - 7, 8, 8, /222|232/.test(m) ? "DQ a" : "DI a", !/222|232/.test(m), true);
        label(smTag, w - 3.5, midBot - 2.8, 2.7, "#e5ecf2", w - 7, "right", false);
      }
      return;
    }

    const bodyGrad = isMit
      ? vgrad(0, 0, h, "#3a4046", "#23272c", "#191c20")
      : isInov
        ? vgrad(0, 0, h, "#eceff2", "#d8dde2", "#c8cfd6")
        : vgrad(0, 0, h, "#525a60", "#32393e", "#262c31");
    rrect(0, 0, w, h, 1.5, bodyGrad, "#1a2024", 0.6);

    // Top & bottom ventilation slots
    for (const y of [1, h - Math.max(8, h * 0.11)]) {
      const gh = Math.max(7, h * 0.1);
      rect(1, y, w - 2, gh, "#23292d", "#181d20");
      for (let x = 2.5; x < w - 3; x += 3.2) {
        rect(x, y + 1, 1.7, gh - 2, "#0d1114");
      }
    }

    if (is1500) {
      rect(1, h * 0.13, w - 2, h * 0.74, "#2d3439", "#242a2e");
      rect(2.5, h * 0.15, w - 5, 6, "#009999");
      label("SIEMENS", 3.5, h * 0.15 + 4.5, 3.6, "#fff", w - 7);
      if (isCpu) {
        rrect(3, h * 0.24, w - 6, h * 0.26, 1, "#142634", "#667680", 0.5);
        rect(4.5, h * 0.26, w - 9, 4, "#009999");
        label("RUN", 5.5, h * 0.35, 3.8, "#4ade80", w - 10);
        label("CPU", 5.5, h * 0.43, 3.5, "#dbeafe", w - 10);
        rj45(w * 0.25, h * 0.72, Math.min(12, w * 0.42), 10);
      } else {
        for (let i = 0; i < 16; i++) {
          led(6 + (i % 2) * 8, h * 0.25 + Math.floor(i / 2) * 6, 0.85, "#4ade80", i < 4);
        }
        rect(2, h * 0.55, w - 4, h * 0.28, "#3e464d", "#2c3339");
      }
      label(m.slice(0, 12), 3, h * 0.84, 2.7, "#cfd6dc", w - 6);
    } else if (isMit) {
      rect(1, h * 0.14, w - 2, h * 0.22, "#191c20");
      rect(3, h * 0.16, Math.min(28, w * 0.35), 6, "#e65c00");
      label("MITSUBISHI", 4.5, h * 0.16 + 4.6, 3.8, "#fff", Math.max(10, w - 10));
      if (w > 65) label("MELSEC", w - 4, h * 0.22, 3.6, "#cbd5e1", w * 0.4, "right");
      rect(3, h * 0.12, w - 6, 10, "#15181b");
      rect(3, h * 0.76, w - 6, 10, "#15181b");
      for (let x = 7; x < w - 5; x += 6) {
        screw(x, h * 0.12 + 5, 1.5);
        screw(x, h * 0.76 + 5, 1.5);
      }
      if (isCpu) {
        for (let i = 0; i < 4; i++) {
          led(6 + i * 7, h * 0.44, 1.1, i === 0 ? "#4ade80" : i === 3 ? "#ef4444" : "#facc15", i < 2);
        }
        if (w >= 65) rj45(w - 22, h * 0.42, 14, 12);
      } else {
        led(6, h * 0.42, 1.0, "#4ade80", true);
        label("POWER", 10, h * 0.43, 2.6, "#cbd5e1", w - 12);
      }
      for (let x = Math.min(36, w * 0.45); x < w - 10; x += 5) {
        led(x, h * 0.48, 0.8, "#22c55e", x < w * 0.7);
      }
      label(o.model, 4, h * 0.68, 3.8, "#e2e8f0", w - 8);
    } else {
      // Siemens S7-200 SMART / S7-1200 / ET200 / Inovance
      const flap = isInov ? "#d0d7dd" : "#242a2e";
      rect(1, h * 0.12, w - 2, 12, flap, "#1a1f23");
      rect(1, h * 0.76, w - 2, 12, flap, "#1a1f23");
      rect(1, h * 0.24, w - 2, 0.7, "#111619");
      rect(1, h * 0.76, w - 2, 0.7, "#768087");

      if (o.pins?.length) {
        for (const [, px, py] of o.pins) {
          screw(px, h - py, 1.35);
        }
      } else {
        for (let x = 7; x < w - 5; x += 4.8) {
          screw(x, h * 0.18, 1.25);
          screw(x, h * 0.82, 1.25);
        }
      }

      const bw = Math.min(30, w - 8);
      rect(3, h * 0.28, bw, 6.5, pal.accent);
      label(o.brand === "西门子" ? "SIEMENS" : o.brand || "PLC", 4.5, h * 0.28 + 5, 4.0, "#fff", bw - 2);
      if (w > 65) {
        label(o.series || "SIMATIC", w - 3, h * 0.34, 3.6, isInov ? "#1e293b" : "#eef2f4", w - bw - 8, "right");
      }

      if (isCpu) {
        // Real CPU status LEDs + SD card slot + bottom-left PROFINET RJ45 (no RJ45 on expansions!)
        const leds = ["RUN", "STOP", "ERR"];
        for (let i = 0; i < 3; i++) {
          led(5, h * 0.43 + i * 5.2, 1.05, i === 0 ? "#84cc16" : i === 1 ? "#f59e0b" : "#ef4444", i === 0);
          label(leds[i], 8.5, h * 0.43 + 1.2 + i * 5.2, 2.5, isInov ? "#334155" : "#d8dfe4", 16);
        }
        if (w > 55) {
          rrect(26, h * 0.41, w - 32, 16, 1, "#1a2024", "#475159", 0.4);
          for (let r = 0; r < 2; r++) {
            for (let col = 0; col < Math.floor((w - 38) / 5); col++) {
              led(30 + col * 5, h * 0.45 + r * 7, 0.75, "#4ade80", col < 3);
            }
          }
        }
        // Bottom-left recessed RJ45 PROFINET port + optional RS485 for S7-200 SMART
        if (w >= 48) {
          rj45(6, h * 0.61, 11, 10);
          if (/6ES7288/.test(m) && w >= 75) {
            rrect(22, h * 0.62, 14, 8, 1, "#0f172a", "#94a3b8", 0.5);
            label("RS485", 29, h * 0.68, 2.2, "#cbd5e1", 12, "center");
          }
        }
      } else {
        // Pure I/O Expansion Module: single DIAG LED + clean I/O channel LED bank, NO RJ45 port!
        led(6, h * 0.42, 1.0, "#4ade80", true);
        label("DIAG", 10, h * 0.43, 2.5, isInov ? "#334155" : "#d8dfe4", Math.max(8, w - 12));
        rrect(4, h * 0.48, w - 8, 18, 1, "#1a2024", "#475159", 0.4);
        const cols = Math.max(2, Math.floor((w - 14) / 5));
        for (let r = 0; r < 2; r++) {
          for (let col = 0; col < cols; col++) {
            led(7 + col * 5, h * 0.52 + r * 7.5, 0.75, r === 0 ? "#4ade80" : "#f59e0b", col < 2);
          }
        }
        // Left-side expansion bus ribbon connector notch
        rect(0, h * 0.46, 2.2, 12, "#0f172a");
      }
      label(o.model, 4, h * 0.73, 3.2, isInov ? "#1e293b" : "#cfd7dc", w - 8);
    }
    return;
  }

  // 3. Circuit Breakers (MCB, MCCB, Motor Protection GV2)
  if (cat === "断路器") {
    const isGV2 = /^(GV2|NS2|CDV2)/.test(m);
    const isMCCB = !isGV2 && (w >= 70 && h >= 120 || /^(NXM|NM\d|NSX|EZD|CDM)/.test(m));

    if (isMCCB) {
      // Molded Case Circuit Breaker
      rrect(0, 0, w, h, 3, vgrad(0, 0, h, "#e2e6e9", "#eef1f3", "#cfd5da"), "#69737b", 0.7);
      // Top & bottom arc chambers / terminal bays
      const poles = 3;
      const pw = (w - 10) / poles;
      for (let i = 0; i < poles; i++) {
        const tx = 5 + i * pw;
        rrect(tx + 2, 2, pw - 4, 18, 1.2, "#242a2e");
        rrect(tx + 2, h - 20, pw - 4, 18, 1.2, "#242a2e");
        screw(tx + pw / 2, 11, 4.2);
        screw(tx + pw / 2, h - 11, 4.2);
      }
      // Central molded cover
      rrect(4, 24, w - 8, h - 48, 2, vgrad(0, 24, h - 48, "#f7f9fa", "#e3e7ea"), "#8b959d", 0.5);
      rect(4, 28, w - 8, 5, pal.accent);
      label(o.brand || "MCCB", 8, 42, 6, pal.text, w * 0.5);
      label(o.model, 8, 50, 4.4, "#334155", w - 16);
      // Operating toggle recess
      rrect(w * 0.3, h * 0.44, w * 0.4, h * 0.24, 2.5, "#252b30", "#646d75", 0.6);
      rrect(w * 0.34, h * 0.47, w * 0.32, h * 0.09, 1.5, pal.dark, "#0f1417", 0.5);
      // Trip button
      rrect(w * 0.74, h * 0.6, 8, 8, 4, "#dc2626", "#7f1d1d", 0.5);
      label("T", w * 0.74 + 4, h * 0.6 + 6, 4.5, "#fff", 8, "center");
      return;
    }

    if (isGV2) {
      // Motor Protection Circuit Breaker (GV2ME)
      rrect(0, 0, w, h, 2, vgrad(0, 0, h, "#f1f3f5", "#e1e5e8"), "#737d85", 0.6);
      for (let i = 0; i < 3; i++) {
        const cx = ((i + 0.5) * w) / 3;
        screw(cx, 7, 3.2);
        screw(cx, h - 7, 3.2);
      }
      rrect(2, 16, w - 4, h - 32, 1.5, "#f8fafb", "#9ca6ae", 0.5);
      rect(2, 19, w - 4, 3.5, pal.accent);
      label(o.model, 4, 29, 3.8, "#1e293b", w - 8);
      // Start / Stop push buttons
      rrect(w * 0.14, h * 0.38, w * 0.32, 15, 2, "#374151", "#111827", 0.5);
      label("STOP", w * 0.3, h * 0.38 + 10, 3.2, "#ef4444", 12, "center");
      rrect(w * 0.54, h * 0.38, w * 0.32, 15, 2, "#eef2f4", "#64748b", 0.5);
      label("START", w * 0.7, h * 0.38 + 10, 3.0, "#16a34a", 12, "center");
      // Thermal dial
      c.fillStyle = "#e2e8f0";
      c.beginPath();
      c.arc(w * 0.36, h * 0.68, 6.5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#475569";
      c.lineWidth = 0.6;
      c.stroke();
      rect(w * 0.36 - 0.8, h * 0.68 - 5, 1.6, 10, "#1e293b");
      return;
    }

    // Standard Modular MCB (1P..4P)
    const N = Math.min(4, Math.max(1, Math.round(w / 18)));
    const a = w / N;
    const handleCol =
      o.brand === "正泰"
        ? "#0062b8"
        : o.brand === "施耐德"
          ? "#1e293b"
          : o.brand === "ABB"
            ? "#262b30"
            : "#272d32";

    for (let j = 0; j < N; j++) {
      const x = j * a;
      rect(x, 0, a, h, "#d5dad8", "#f7f8f8", "#c5cbca");
      rect(x, 0, 0.55, h, "#8b9499");
      screw(x + a / 2, 7.2, Math.min(3.8, a * 0.22));
      screw(x + a / 2, h - 7.2, Math.min(3.8, a * 0.22));

      // Raised front body
      rrect(x + 0.7, 15, a - 1.4, h - 30, 1, vgrad(0, 15, h - 30, "#ffffff", "#eef2f1", "#d2d8d5"), "#aeb7bc", 0.4);
      // Brand stripe
      rect(x + 0.8, 24, a - 1.6, 2.8, pal.accent);
      if (j === 0) {
        label(o.brand === "施耐德" ? "Schneider" : o.brand || "MCB", x + 1.5, 22, 2.8, pal.text, a - 3);
      }
      label(o.model.slice(-5), x + 1.5, 32, 2.7, "#334155", a - 3);

      // Toggle bay
      rrect(x + 2, 37, a - 4, 23, 1.2, "#798186", "#464d52", 0.4);
      rrect(x + 3.2, 39, a - 6.4, 15, 0.8, "#1e2428");
      // Green/Red status window
      rect(x + 4.5, 62, a - 9, 2.5, "#16a34a");
    }
    // Linked operating toggle handle across all poles
    rrect(1.2, 46, w - 2.4, 8.2, 1.4, vgrad(0, 46, 8.2, "#4b5563", handleCol, "#0f172a"), "#090d16", 0.5);
    rect(2.5, 47, w - 5, 1.3, "#ffffff44");
    return;
  }

  // 4. Contactors
  if (cat === "接触器") {
    rrect(0, 0, w, h, 2, vgrad(0, 0, h, "#e6eaed", "#d3d9de", "#bec6cc"), "#6d777f", 0.6);
    // Upper and lower terminal decks
    rect(1, 1, w - 2, 15, "#23292e", "#181d20");
    rect(1, h - 16, w - 2, 15, "#23292e", "#181d20");
    for (let i = 0; i < 4; i++) {
      const sx = 6 + (i * (w - 12)) / 3;
      screw(sx, 8, 2.8);
      screw(sx, h - 8, 2.8);
    }
    // Center arc chute housing
    rrect(2.5, 18, w - 5, h - 36, 1.8, vgrad(0, 18, h - 36, "#f8fafb", "#e3e8ec"), "#8c969e", 0.5);
    rect(2.5, 22, w - 5, 3.8, pal.accent);
    label(o.brand || "KM", 5, 32, 3.6, pal.text, w * 0.5);
    label(o.model, 5, 39, 3.4, "#1e293b", w - 10);
    // Mechanical state plunger window
    rrect(w * 0.34, h * 0.54, w * 0.32, 11, 1, "#23292e", "#64748b", 0.4);
    rect(w * 0.38, h * 0.54 + 2, w * 0.24, 5, "#f8fafc");
    // Coil voltage tag
    rrect(w * 0.14, h * 0.72, w * 0.72, 6, 0.8, "#e2e8f0", "#94a3b8", 0.3);
    label("1/L1  3/L2  5/L3  13NO  A1", w / 2, 15.2, 2.1, "#cbd5e1", w - 4, "center");
    label("2/T1  4/T2  6/T3  14NO  A2", w / 2, h - 1.5, 2.1, "#cbd5e1", w - 4, "center");
    if (o.auxModule && AUX_CONTACT_MODULES[o.auxModule] && o.auxModule !== "none") {
      const aux = AUX_CONTACT_MODULES[o.auxModule];
      const ax = 3;
      const ay = h * 0.27;
      const aw = w - 6;
      const ah = h * 0.46;
      rrect(ax, ay, aw, ah, 1.5, vgrad(0, ay, ah, "#e2e8f0", "#cbd5e1"), "#334155", 0.7);
      rect(ax + 1, ay + 1, aw - 2, 8.5, "#1e293b");
      rect(ax + 1, ay + ah - 9.5, aw - 2, 8.5, "#1e293b");
      const nTop = aux.top.length;
      for (let i = 0; i < nTop; i++) {
        const sx = ax + 5 + (nTop === 1 ? (aw - 10) / 2 : (i * (aw - 10)) / (nTop - 1));
        screw(sx, ay + 5.2, 2.1);
        screw(sx, ay + ah - 5.2, 2.1);
        label(aux.top[i], sx, ay + 13.5, 2.2, "#0f172a", aw / Math.max(2, nTop), "center");
        label(aux.bot[i], sx, ay + ah - 11, 2.2, "#0f172a", aw / Math.max(2, nTop), "center");
      }
      rrect(ax + 4, ay + ah * 0.4, aw - 8, ah * 0.22, 1, pal.accent);
      label(o.auxModule, w / 2, ay + ah * 0.55, 2.8, "#ffffff", aw - 10, "center");
    }
    return;
  }

  // 5. Thermal Overload Relays
  if (cat === "热继电器") {
    rrect(0, 0, w, h, 2, vgrad(0, 0, h, "#3a4248", "#252b30"), "#161a1d", 0.6);
    // Top copper bus stabs
    for (let i = 0; i < 3; i++) {
      rect(7 + (i * (w - 18)) / 2, 0, 4, 6, "#d97706", "#b45309");
    }
    rrect(3, 10, w - 6, h - 26, 1.5, "#2f363c", "#525b63", 0.5);
    rect(3, 12, w - 6, 3, pal.accent);
    label(o.model, 5, 22, 3.6, "#f1f5f9", w - 10);
    // Current adjustment dial
    c.fillStyle = "#e2e8f0";
    c.beginPath();
    c.arc(w * 0.32, h * 0.5, 7, 0, Math.PI * 2);
    c.fill();
    rect(w * 0.32 - 0.8, h * 0.5 - 5, 1.6, 10, "#1e293b");
    // Blue RESET & Red STOP buttons
    rrect(w * 0.58, h * 0.38, 10, 8, 1.5, "#2563eb", "#1d4ed8", 0.4);
    label("R", w * 0.58 + 5, h * 0.38 + 6, 3.8, "#fff", 8, "center");
    rrect(w * 0.58, h * 0.54, 10, 7, 1.5, "#dc2626", "#991b1b", 0.4);
    // Bottom terminal row
    rect(2, h - 14, w - 4, 13, "#1a1f23");
    for (let i = 0; i < 5; i++) {
      screw(6 + (i * (w - 12)) / 4, h - 7, 2.2);
    }
    return;
  }

  // 6. Relays & Relay Sockets (ultra-thin 6.2mm vs plug-in transparent)
  if (cat === "继电器" || cat === "继电器底座") {
    if (w <= 15) {
      // Ultra-thin 6.2mm or 14mm PLC interface relay
      rrect(0, 0, w, h, 0.8, hgrad(0, 0, w, "#d6dce0", "#eef1f4", "#c5ccd2"), "#737d85", 0.5);
      rect(0.5, 1, w - 1, 14, "#2c3338");
      rect(0.5, h - 15, w - 1, 14, "#2c3338");
      screw(w / 2, 8, Math.min(2, w * 0.32));
      screw(w / 2, h - 8, Math.min(2, w * 0.32));
      // Ejector lever (Phoenix orange or green)
      rrect(w * 0.18, h * 0.24, w * 0.64, 8, 0.8, pal.accent);
      led(w / 2, h * 0.42, Math.min(1.3, w * 0.22), "#22c55e", true);
      label(o.model.slice(0, 8), w / 2, h * 0.62, Math.min(2.6, w * 0.36), "#1e293b", w - 1, "center");
      return;
    }
    // Plug-in relay + socket (OMRON MY / Schneider RXM / Chint NXJ)
    rrect(0, 0, w, h, 1.5, vgrad(0, 0, h, "#3a4147", "#23282d"), "#15181b", 0.6);
    // Socket top & bottom screw banks
    for (let i = 0; i < 4; i++) {
      const sx = 4 + (i * (w - 8)) / 3;
      screw(sx, 5.5, 1.8);
      screw(sx, 12.5, 1.8);
      screw(sx, h - 12.5, 1.8);
      screw(sx, h - 5.5, 1.8);
    }
    // Transparent polycarbonate relay housing in middle
    const rx = 2.5,
      ry = 18,
      rw = w - 5,
      rh = h - 36;
    rrect(rx, ry, rw, rh, 1.5, grad(rx, ry, rw, rh, "#d9ecfa", "#a8cde8", "#cce3f5"), "#688ca6", 0.6);
    // Internal copper coil winding!
    rrect(rx + 3, ry + rh * 0.42, rw - 6, rh * 0.46, 1, hgrad(rx + 3, 0, rw - 6, "#9a4b1f", "#e08742", "#873e16"), "#5c290d", 0.4);
    // Internal armature yoke
    rect(rx + 4, ry + rh * 0.14, rw - 8, rh * 0.22, "#cbd5e1", "#94a3b8");
    // Internal status LED
    led(rx + rw * 0.72, ry + rh * 0.24, 1.3, "#ef4444", true);
    // Side metal retaining clips
    rect(0.5, ry + 4, 1.6, rh - 8, "#d1d5db");
    rect(w - 2.1, ry + 4, 1.6, rh - 8, "#d1d5db");
    label(o.model.split("+")[0], w / 2, ry + rh - 2, 2.5, "#0f172a", rw - 2, "center");
    return;
  }

  // 7. Power Supplies (Rail Metal NDR/SITOP, Step HDR, Flat Cage LRS)
  if (cat === "电源") {
    if (/^HDR/.test(m)) {
      // Modular white plastic rail PSU
      rrect(0, 0, w, h, 2, vgrad(0, 0, h, "#f8fafc", "#e2e8f0"), "#94a3b8", 0.6);
      rect(1, 2, w - 2, 12, "#1e293b");
      rect(1, h - 14, w - 2, 12, "#1e293b");
      for (let i = 0; i < 4; i++) {
        screw(8 + (i * (w - 16)) / 3, 8, 2.3);
        screw(8 + (i * (w - 16)) / 3, h - 8, 2.3);
      }
      rect(2, h * 0.34, w - 4, 4, "#154863");
      rect(4, h * 0.44, 14, 6, "#c03936");
      label("MW", 5, h * 0.44 + 4.8, 4.4, "#fff");
      label(o.model, 4, h * 0.62, 4, "#1e293b", w - 8);
      led(w - 8, h * 0.72, 1.5, "#22c55e", true);
      return;
    }

    if (/^(LRS|NES|S-)/.test(m)) {
      // Flat perforated metal enclosure (LRS)
      rrect(0, 0, w, h, 2, grad(0, 0, w, h, "#d8dee3", "#eef2f5", "#b8c0c7"), "#6e7780", 0.7);
      // Perforated honeycomb mesh
      for (let y = 10; y < h - 24; y += 5) {
        for (let x = 8 + ((y / 5) % 2) * 2.5; x < w - 6; x += 5.5) {
          c.fillStyle = "#2b3237";
          c.beginPath();
          c.arc(x, y, 1.8, 0, Math.PI * 2);
          c.fill();
        }
      }
      // Label plate
      rrect(6, h * 0.36, w - 12, 26, 1.2, "#f8fafc", "#94a3b8", 0.4);
      rect(9, h * 0.36 + 3, 15, 7, "#c03936");
      label("MW", 10.5, h * 0.36 + 8.3, 4.8, "#fff");
      label(o.model, 28, h * 0.36 + 9, 5.2, "#154863", w - 38);
      label("SWITCHING POWER SUPPLY", 10, h * 0.36 + 20, 3.2, "#475569", w - 20);
      // Bottom barrier terminal block
      rect(4, h - 18, w - 8, 16, "#1a1f24");
      const count = 7;
      for (let i = 0; i < count; i++) {
        const sx = 10 + (i * (w - 20)) / (count - 1);
        screw(sx, h - 10, 3);
        rect(sx + (w - 20) / (count - 1) / 2, h - 18, 1.2, 16, "#374151");
      }
      led(w - 10, h - 24, 1.5, "#22c55e", true);
      return;
    }

    // DIN-rail metal PSU (NDR / EDR / SITOP / ABL)
    const isSie = o.brand === "西门子";
    const isSch = o.brand === "施耐德";
    rrect(
      0,
      0,
      w,
      h,
      2,
      hgrad(0, 0, w, isSie ? "#4a5359" : "#b8c0c6", isSie ? "#5a646b" : "#eef2f4", isSie ? "#394146" : "#a8b0b6"),
      "#5b646b",
      0.6,
    );
    // Cooling vents top & bottom
    for (let y = 14; y < h * 0.45; y += 4.2) {
      for (let x = 4 + ((Math.round(y) % 2) * 1.4); x < w - 3; x += 4.8) {
        c.fillStyle = "#22282c";
        c.beginPath();
        c.arc(x, y, 1.55, 0, Math.PI * 2);
        c.fill();
      }
    }
    // Brand nameplate
    const py = h * 0.47;
    rect(1, py, w - 2, h * 0.36, isSie ? "#2c3439" : isSch ? "#f8fafc" : "#1d4f69", isSie ? "#1f262a" : isSch ? "#e2e8f0" : "#123447");
    if (isSie) {
      rect(3, py + 3, Math.min(26, w - 6), 6, "#009999");
      label("SIEMENS", 4, py + 7.5, 4, "#fff", w - 8);
      label("SITOP PSU", 3, py + 16, 3.6, "#cbd5e1", w - 6);
    } else if (isSch) {
      rect(3, py + 3, Math.min(28, w - 6), 5.5, "#009e4d");
      label("Schneider", 4, py + 7.2, 3.5, "#fff", w - 8);
      label("Phaseo", 3, py + 16, 4.2, "#1e293b", w - 6);
    } else {
      rect(3, py + 3, 14, 6, "#c03936");
      label("MW", 4, py + 7.8, 4.5, "#fff");
    }
    label(o.model, 3, py + 24, 4.1, isSch ? "#0f172a" : "#ffffff", w - 6);
    label("24V DC  DC OK", 3, py + 31, 2.7, isSch ? "#475569" : "#cde4ec", w - 16);
    // DC OK LED + V.ADJ pot
    led(w - 7, py + 29, 1.6, "#22c55e", true);
    c.fillStyle = "#f59e0b";
    c.beginPath();
    c.arc(w - 13, py + 29, 2.2, 0, Math.PI * 2);
    c.fill();
    rect(w - 14.4, py + 28.5, 2.8, 1, "#78350f");

    // Top DC & Bottom AC terminal blocks
    for (const [ty, cnt] of [
      [1, 4],
      [h - 11, 3],
    ]) {
      rect(2, ty, w - 4, 10, "#1c2226", "#31393e");
      for (let i = 0; i < cnt; i++) {
        screw(6 + (i * (w - 12)) / Math.max(1, cnt - 1), ty + 5, 2.5);
      }
    }
    return;
  }

  // 8. VFDs & Soft Starters
  if (cat === "变频器" || cat === "软启动器") {
    const isABB = o.brand === "ABB";
    const isSch = o.brand === "施耐德";
    rrect(
      0,
      0,
      w,
      h,
      3,
      vgrad(0, 0, h, isABB ? "#f1f4f6" : "#444c52", isABB ? "#dfe4e8" : "#2f363b"),
      "#1f2529",
      0.8,
    );
    // Top & bottom cooling louvers
    grille(4, 3, w - 8, Math.min(18, h * 0.1), 2.8, "#161a1e");
    grille(4, h - Math.min(20, h * 0.11), w - 8, Math.min(17, h * 0.1), 2.8, "#161a1e");

    // Brand stripe
    rect(2, h * 0.12, w - 4, 5, pal.accent);
    label(o.brand || cat, 5, h * 0.12 + 4, 3.8, "#fff", w - 10);

    // Embedded Operator Keypad (BOP)
    const kx = w * 0.14,
      ky = h * 0.2,
      kw = w * 0.72,
      kh = Math.min(72, h * 0.36);
    rrect(kx, ky, kw, kh, 2.5, "#1d2328", "#69737b", 0.6);
    segDisplay(kx + 4, ky + 5, kw - 8, kh * 0.34, "50.00", "#ff3b2f", "#140707");
    // Status LEDs
    for (let i = 0; i < 3; i++) {
      led(kx + 8 + i * 8, ky + kh * 0.48, 1.3, i === 0 ? "#22c55e" : "#facc15", i === 0);
    }
    // Speed pot
    c.fillStyle = "#4b5563";
    c.beginPath();
    c.arc(kx + kw - 11, ky + kh * 0.52, 4.5, 0, Math.PI * 2);
    c.fill();
    rect(kx + kw - 11.6, ky + kh * 0.52 - 3.5, 1.2, 3.5, "#f8fafc");
    // RUN / STOP buttons
    rrect(kx + 5, ky + kh * 0.7, kw * 0.36, kh * 0.2, 1.5, "#16a34a", "#14532d", 0.4);
    label("RUN", kx + 5 + kw * 0.18, ky + kh * 0.84, 3.2, "#fff", kw * 0.34, "center");
    rrect(kx + kw * 0.56, ky + kh * 0.7, kw * 0.36, kh * 0.2, 1.5, "#dc2626", "#7f1d1d", 0.4);
    label("STOP", kx + kw * 0.56 + kw * 0.18, ky + kh * 0.84, 3.2, "#fff", kw * 0.34, "center");

    // Lower terminal cover & power ratings
    rrect(4, h * 0.62, w - 8, h * 0.24, 1.5, isSch ? "#eef2f4" : "#272d32", "#4b5563", 0.5);
    label(o.model, w / 2, h * 0.71, 4.2, isSch ? "#1e293b" : "#e2e8f0", w - 12, "center");
    label(cat === "软启动器" ? "SOFT STARTER" : "AC DRIVE", w / 2, h * 0.78, 3.1, "#94a3b8", w - 12, "center");
    return;
  }

  // 9. Servo & Stepper Drives
  if (cat === "伺服步进") {
    const isStep = /DM\d/.test(m);
    rrect(0, 0, w, h, 1.5, hgrad(0, 0, w, "#3a4046", "#262b30", "#1e2226"), "#14171a", 0.6);
    rect(1, 2, w - 2, 4, pal.accent);
    label(o.brand || "SERVO", 3, 12, 3.4, "#e2e8f0", w - 6);
    if (!isStep) {
      // 5-digit green LED + 4 keypad buttons
      segDisplay(3, 16, w - 6, 14, "r-000", "#4ade80", "#09180d");
      for (let i = 0; i < 4; i++) {
        rrect(3.5 + (i * (w - 9)) / 4, 33, (w - 11) / 4, 4.5, 0.8, "#475569");
      }
      // CN1/CN2 metal D-sub connectors
      for (const cy of [46, 76, 102]) {
        rrect(w * 0.22, cy, w * 0.56, 20, 1.5, "#b8c0c8", "#475569", 0.5);
        rect(w * 0.32, cy + 3, w * 0.36, 14, "#1e293b");
      }
    } else {
      // Stepper DIP switches
      rrect(4, 24, w - 8, 28, 1, "#dc2626", "#7f1d1d", 0.4);
      for (let i = 0; i < 8; i++) {
        rect(6, 27 + i * 3, w - 12, 1.6, "#f8fafc");
      }
      led(w * 0.35, 62, 1.5, "#22c55e", true);
      led(w * 0.65, 62, 1.5, "#ef4444", false);
    }
    // Bottom green/orange terminal strip
    rrect(2, h - 18, w - 4, 15, 1, "#15803d", "#052e16", 0.4);
    for (let x = 5; x < w - 4; x += 5) {
      screw(x, h - 10, 1.4);
    }
    label(o.model, w / 2, h - 24, 2.8, "#cbd5e1", w - 4, "center");
    return;
  }

  // 10. HMI Touchscreens
  if (cat === "HMI触摸屏") {
    const bezel =
      o.brand === "昆仑通态"
        ? ["#394149", "#1f252b", "#2d3339"]
        : o.brand === "步科"
          ? ["#3d5163", "#233442", "#2d3e4d"]
          : o.brand === "威纶通"
            ? ["#d8dee3", "#adb7bf", "#c5cdd4"]
            : ["#d5dce0", "#9ba5ad", "#bcc5cc"];
    const brandTag =
      o.brand === "西门子"
        ? "SIEMENS"
        : o.brand === "昆仑通态"
          ? "MCGS 昆仑通态"
          : o.brand === "步科"
            ? "Kinco 步科"
            : o.brand === "威纶通"
              ? "WEINVIEW 威纶通"
              : o.brand || "HMI";
    rrect(0, 0, w, h, 4, vgrad(0, 0, h, ...bezel), "#475569", 1);
    rrect(3, 3, w - 6, h - 6, 3, "#252b30", "#64748b", 0.6);
    rect(8, 3.5, Math.min(62, w * 0.35), 2, pal.accent);
    label(brandTag, 10, 11.2, 4.4, "#e2e8f0", 72);
    label(o.model, w - 10, 11.2, 3.8, "#94a3b8", 80, "right");
    // Screen area
    const sx = 12,
      sy = 14,
      sw = w - 24,
      sh = h - 28;
    rrect(sx, sy, sw, sh, 2, vgrad(sx, sy, sh, "#0f2537", "#143752"), "#38bdf8", 0.5);
    // Simulated SCADA UI on screen
    rect(sx, sy, sw, 11, "#0b1926");
    label("PanelMind SCADA · RUN", sx + 5, sy + 7.8, 4.2, "#38bdf8", sw - 30);
    led(sx + sw - 7, sy + 5.5, 1.8, "#22c55e", true);
    // Tank & trend card
    rrect(sx + 6, sy + 16, sw * 0.42, sh - 34, 1.5, "#163b57", "#2d6a96", 0.4);
    rect(sx + 10, sy + 24, sw * 0.14, sh - 52, "#0d2233");
    rect(sx + 10, sy + 38, sw * 0.14, sh - 66, "#06b6d4");
    label("24.0V", sx + sw * 0.24, sy + 34, 5, "#4ade80", 40);
    label("50.0Hz", sx + sw * 0.24, sy + 48, 5, "#facc15", 40);
    // Trend graph
    rrect(sx + sw * 0.52, sy + 16, sw * 0.44, sh - 34, 1.5, "#0d2436", "#2d6a96", 0.4);
    c.strokeStyle = "#22d3ee";
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= 8; i++) {
      const px = sx + sw * 0.54 + (i * sw * 0.4) / 8;
      const py = sy + 28 + Math.sin(i * 1.1) * 10 + (sh - 56) * 0.4;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    // Bottom soft buttons
    rrect(sx + 6, sy + sh - 13, 28, 9, 1, "#16a34a");
    label("START", sx + 20, sy + sh - 6.5, 3.6, "#fff", 24, "center");
    rrect(sx + 38, sy + sh - 13, 28, 9, 1, "#dc2626");
    label("STOP", sx + 52, sy + sh - 6.5, 3.6, "#fff", 24, "center");
    return;
  }

  // 11. Terminal Blocks & Copper Busbars
  if (o.kind === "terminal" || cat === "端子") {
    const tm = o.terminalMeta || null;
    const isPE = /PE|USLKG|黄绿/.test(m + nm);
    const isN = /BU|中性线|\(N\)/.test(m + nm);
    const isPT = tm ? tm.styleType === "pushin" : /^PT/.test(m);
    const count = tm ? Math.max(1, tm.count) : Math.max(2, Math.round((o.pins?.length || 20) / 2));
    const leftClampW = tm ? tm.leftClampW || 0 : 2.5;
    const rightClampW = tm ? tm.rightClampW || 0 : 2.5;
    const coverW = tm ? tm.coverW || 0 : 0;
    const slicesW = Math.max(4, w - leftClampW - rightClampW - coverW);
    const stepX = slicesW / count;

    const drawClamp = (cx, cw) => {
      if (cw <= 0.5) return;
      rrect(cx, 1, cw, h - 2, 0.8, vgrad(cx, 1, h - 2, "#3f4750", "#222830", "#333b44"), "#111827", 0.45);
      rect(cx + 0.6, h * 0.25, cw - 1.2, h * 0.5, "#1f2937");
      screw(cx + cw / 2, h / 2, Math.min(2.1, cw * 0.28));
    };

    drawClamp(0, leftClampW);

    for (let i = 0; i < count; i++) {
      const x = leftClampW + i * stepX;
      const lbl = tm?.labels?.[i] || String(i + 1);
      const slicePE = isPE || tm?.colorMode === "pe" || lbl === "PE";
      const sliceN = isN || tm?.colorMode === "blue" || lbl === "N" || lbl === "0V";
      const bodyCols = slicePE
        ? ["#facc15", "#22c55e", "#eab308"]
        : sliceN
          ? ["#3b82f6", "#60a5fa", "#2563eb"]
          : ["#9ca3af", "#f3f4f6", "#9ca3af"];
      rect(x, 0.5, stepX, h - 1, ...bodyCols);
      rect(x, 0.5, 0.45, h - 1, "#6b7280");
      // Center jumper/marker bridge
      rect(x, h * 0.39, stepX, h * 0.22, "#475569");
      rrect(x + 0.45, h * 0.41, Math.max(1.2, stepX - 0.9), h * 0.18, 0.35, "#ffffff", "#cbd5e1", 0.3);
      label(lbl, x + stepX / 2, h * 0.535, Math.min(3.3, stepX * 0.5), "#0f172a", Math.max(2, stepX - 0.6), "center");
      // Top & bottom clamps / push-in release buttons
      if (isPT) {
        rrect(x + stepX * 0.24, 4, stepX * 0.52, 4, 0.5, "#f97316");
        rrect(x + stepX * 0.24, h - 8, stepX * 0.52, 4, 0.5, "#f97316");
      } else {
        screw(x + stepX / 2, 5.8, Math.min(2.2, stepX * 0.31));
        screw(x + stepX / 2, h - 5.8, Math.min(2.2, stepX * 0.31));
      }
    }

    if (coverW > 0.4) {
      rect(leftClampW + slicesW, 0.5, coverW, h - 1, "#64748b");
      rect(leftClampW + slicesW, 0.5, 0.5, h - 1, "#334155");
    }
    drawClamp(w - rightClampW, rightClampW);

    // Physical FBS jumper bridges across adjacent terminal blocks
    const bridges = Array.isArray(tm?.bridges) ? tm.bridges : [];
    for (const bi of bridges) {
      if (bi < 0 || bi >= count - 1) continue;
      const bx0 = leftClampW + (bi + 0.5) * stepX;
      const bx1 = bx0 + stepX;
      rrect(bx0 - 1.2, h * 0.25, stepX + 2.4, 3.2, 0.8, "#ef4444", "#991b1b", 0.35);
      dot(bx0, h * 0.25 + 1.6, 1.15, "#fecaca");
      dot(bx1, h * 0.25 + 1.6, 1.15, "#fecaca");
    }

    if (tm?.markerHolder && leftClampW >= 6) {
      rrect(0.8, 2.2, Math.min(w - 2, leftClampW + 4.5), 11, 1, "#f8fafc", "#0f766e", 0.5);
      label(tm.stripTag || o.tag || "X1", (leftClampW + 4.5) / 2 + 0.8, 9.6, 4.4, "#0f172a", leftClampW + 3, "center");
    }
    return;
  }

  if (cat === "汇流排") {
    const isN = /N-BAR|零/.test(m + nm);
    rrect(0, 0, w, h, 2, isN ? "#1d4ed8" : "#16a34a", "#0f172a", 0.5);
    // Copper/brass bar
    rect(8, 3.5, w - 16, h - 7, vgrad(8, 3.5, h - 7, "#fcd34d", "#d97706", "#b45309"));
    const holes = Math.max(4, o.pins?.length || 12);
    for (let i = 0; i < holes; i++) {
      screw(11 + (i * (w - 22)) / Math.max(1, holes - 1), h / 2, 1.9);
    }
    label(isN ? "N" : "PE", 4, h * 0.68, 4.2, "#ffffff", 6, "center");
    label(isN ? "零排" : "地排", w - 4, h * 0.68, 3.3, "#ffffff", 7, "center");
    return;
  }

  // 12. Industrial Ethernet Switches & Gateways
  if (cat === "通信网络") {
    rrect(0, 0, w, h, 1.8, hgrad(0, 0, w, "#324959", "#4f6d80", "#293d4b"), "#1a2833", 0.6);
    rect(1, 2, w - 2, 4, pal.accent);
    label(o.brand || "SWITCH", 3, 12, 3.3, "#f8fafc", w - 6);
    // Top power terminal
    rect(4, 15, w - 8, 8, "#15803d");
    for (let x = 8; x < w - 6; x += 6) screw(x, 19, 1.3);
    led(6, 28, 1.3, "#22c55e", true);
    led(14, 28, 1.3, "#f59e0b", false);
    // RJ45 ports
    const ports = /8|6508/.test(m) ? 8 : 5;
    if (w >= 40) {
      for (let i = 0; i < ports; i++) {
        const col = i % 2,
          rowIdx = Math.floor(i / 2);
        rj45(6 + col * ((w - 16) / 2 + 2), 36 + rowIdx * 15, (w - 18) / 2, 12);
      }
    } else {
      for (let i = 0; i < ports; i++) {
        rj45(w * 0.25, 34 + i * 14, w * 0.5, 11);
      }
    }
    label(o.model, w / 2, h - 4, 2.7, "#e2e8f0", w - 4, "center");
    return;
  }

  // 13. Safety Relays, Signal Isolators, SPD, Fuses, CTs
  if (cat === "安全隔离") {
    const isPilz = o.brand === "皮尔兹";
    if (w <= 12) {
      rrect(0, 0, w, h, 0.8, "#e2e8f0", "#64748b", 0.5);
      rect(0.5, 1, w - 1, 14, "#1e293b");
      rect(0.5, h - 15, w - 1, 14, "#1e293b");
      led(w / 2, h * 0.25, 1.2, "#22c55e", true);
      label("MCR", w / 2, h * 0.5, 2.4, "#007968", w - 1, "center");
      return;
    }
    rrect(
      0,
      0,
      w,
      h,
      1.5,
      vgrad(0, 0, h, isPilz ? "#fde047" : "#f1f5f9", isPilz ? "#eab308" : "#cbd5e1"),
      "#475569",
      0.6,
    );
    rect(1, 1, w - 2, 12, "#1e293b");
    rect(1, h - 13, w - 2, 12, "#1e293b");
    for (let x = 4; x < w - 3; x += 5) {
      screw(x, 7, 1.4);
      screw(x, h - 7, 1.4);
    }
    label(isPilz ? "PILZ" : o.brand || "SAFETY", 3, 21, 3.6, "#111827", w - 6);
    for (let i = 0; i < 4; i++) {
      led(5, 29 + i * 6, 1.2, i < 2 ? "#22c55e" : "#f59e0b", i < 2);
      label(["PWR", "CH1", "CH2", "OUT"][i], 9, 30.2 + i * 6, 2.5, "#1f2937", w - 11);
    }
    label(o.model.slice(0, 10), 2, h - 16, 2.5, "#1f2937", w - 4);
    return;
  }

  if (cat === "浪涌保护") {
    const N = Math.max(1, Math.round(w / 18));
    const a = w / N;
    for (let i = 0; i < N; i++) {
      const x = i * a;
      rrect(x + 0.5, 0, a - 1, h, 1, "#e2e8f0", "#64748b", 0.5);
      screw(x + a / 2, 7, 2.8);
      screw(x + a / 2, h - 7, 2.8);
      rrect(x + 2, 16, a - 4, h - 32, 1.2, "#f8fafc", "#94a3b8", 0.4);
      rect(x + 3, 20, a - 6, 4, i === N - 1 && N === 4 ? "#2563eb" : "#dc2626");
      rrect(x + 4, 34, a - 8, 8, 1, "#22c55e", "#166534", 0.4);
      label(i === N - 1 && N === 4 ? "NPE" : "40kA", x + a / 2, 54, 2.7, "#334155", a - 4, "center");
    }
    return;
  }

  if (cat === "熔断器") {
    const N = Math.max(1, Math.round(w / 18));
    const a = w / N;
    for (let i = 0; i < N; i++) {
      const x = i * a;
      rrect(x + 0.5, 0, a - 1, h, 1, "#f1f5f9", "#64748b", 0.5);
      screw(x + a / 2, 6, 2.6);
      screw(x + a / 2, h - 6, 2.6);
      rrect(x + 2, 15, a - 4, h - 30, 1, "#e2e8f0", "#94a3b8", 0.4);
      rrect(x + 3.5, 25, a - 7, 26, 1, "#cbd5e1", "#64748b", 0.4);
      led(x + a / 2, 20, 1.2, "#ef4444", false);
    }
    return;
  }

  if (cat === "互感器") {
    rrect(0, 0, w, h, 3, "#272d33", "#111827", 0.8);
    screw(w * 0.25, 7, 2.4);
    screw(w * 0.75, 7, 2.4);
    label("S1", w * 0.25, 14, 3.2, "#e2e8f0", 12, "center");
    label("S2", w * 0.75, 14, 3.2, "#e2e8f0", 12, "center");
    c.fillStyle = "#f1f5f9";
    c.beginPath();
    c.arc(w / 2, h * 0.56, Math.min(w, h) * 0.25, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d97706";
    c.lineWidth = 2;
    c.stroke();
    label(o.model, w / 2, h - 5, 3, "#cbd5e1", w - 6, "center");
    return;
  }

  // 14. Meters & Temperature Controllers
  if (cat === "仪表") {
    if (/6L2/.test(m)) {
      rrect(0, 0, w, h, 2, "#1f2428", "#0f1418", 0.8);
      rrect(5, 5, w - 10, h - 10, 1.5, "#f8fafc", "#64748b", 0.6);
      c.strokeStyle = "#1e293b";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(w * 0.28, h * 0.72, w * 0.52, -Math.PI * 0.48, -0.05);
      c.stroke();
      // Pointer
      c.strokeStyle = "#dc2626";
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(w * 0.28, h * 0.72);
      c.lineTo(w * 0.66, h * 0.34);
      c.stroke();
      label(/V/.test(m) ? "V" : "A", w * 0.3, h * 0.5, 9, "#0f172a");
      return;
    }
    rrect(0, 0, w, h, 2, "#1e2428", "#475569", 0.8);
    rrect(3, 3, w - 6, h - 6, 1.5, "#14181c", "#334155", 0.5);
    segDisplay(6, 7, w - 12, h * 0.28, /E5CC/.test(m) ? "24.5" : "380.2", "#ef4444", "#0d0606");
    segDisplay(6, h * 0.4, w - 12, h * 0.24, /E5CC/.test(m) ? "25.0" : "50.00", "#4ade80", "#061209");
    for (let i = 0; i < 4; i++) {
      rrect(6 + (i * (w - 14)) / 4, h * 0.74, (w - 18) / 4, h * 0.14, 1, "#475569");
    }
    return;
  }

  // 15. Cooling Fans, Heaters, Thermostats, Cabinet LED Lamps, Sockets
  if (cat === "散热温控") {
    if (/SK/.test(m) || w >= 100) {
      // Cabinet filter fan
      rrect(0, 0, w, h, 4, vgrad(0, 0, h, "#e5e9ec", "#cfd5da"), "#6e7780", 0.8);
      rrect(6, 6, w - 12, h - 12, 2, "#cbd2d9", "#8c969e", 0.5);
      // Fan circle silhouette behind louvers
      c.fillStyle = "#33415544";
      c.beginPath();
      c.arc(w / 2, h / 2, (w - 22) / 2, 0, Math.PI * 2);
      c.fill();
      grille(9, 10, w - 18, h - 20, 6.5, "#7b858e");
      label("RITTAL", w / 2, h - 8, 4.5, "#475569", 40, "center");
      return;
    }
    if (/KT[OS]/.test(m)) {
      // Stego mechanical thermostat
      rrect(0, 0, w, h, 2, "#e2e8f0", "#64748b", 0.6);
      c.fillStyle = /KTO/.test(m) ? "#dc2626" : "#2563eb";
      c.beginPath();
      c.arc(w / 2, h * 0.42, w * 0.34, 0, Math.PI * 2);
      c.fill();
      rect(w / 2 - 1, h * 0.42 - w * 0.3, 2, w * 0.6, "#f8fafc");
      label(o.model, w / 2, h - 6, 3, "#1e293b", w - 4, "center");
      return;
    }
    // Enclosure heater
    rrect(0, 0, w, h, 2, hgrad(0, 0, w, "#94a3b8", "#e2e8f0", "#64748b"), "#475569", 0.6);
    for (let x = 6; x < w - 5; x += 6) {
      rect(x, 6, 2.2, h - 18, "#334155");
    }
    label("HEATER", w / 2, h - 5, 3.6, "#dc2626", w - 6, "center");
    return;
  }

  if (cat === "辅材" && /SZ 4127|门控/.test(m + nm)) {
    rrect(0, 0, w, h, 2, "#334155", "#0f172a", 0.6);
    rrect(w * 0.25, 4, w * 0.5, 14, 2, "#e2e8f0", "#475569", 0.5);
    label("SW", w / 2, h * 0.68, 4.5, "#f8fafc", w - 4, "center");
    return;
  }

  if (cat === "辅材" && /EW\s*35|端头/.test(m + nm)) {
    rrect(0, 0, w, h, 1, "#475569", "#1e293b", 0.5);
    screw(w / 2, h * 0.3, Math.min(2.2, w * 0.3));
    screw(w / 2, h * 0.7, Math.min(2.2, w * 0.3));
    return;
  }

  if (cat === "辅材" && /CLAMP|固定座|格兰|GLAND|M25/.test(m + nm)) {
    rrect(0, 0, w, h, 3, "#cbd5e1", "#475569", 0.6);
    c.fillStyle = "#1e293b";
    c.beginPath();
    c.arc(w / 2, h / 2, Math.min(w, h) * 0.34, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#94a3b8";
    c.lineWidth = 1.2;
    c.stroke();
    label(/GLAND|格兰/.test(m + nm) ? "M25" : "FIX", w / 2, h - 2.5, 3, "#0f172a", w - 4, "center");
    return;
  }

  if (cat === "辅材" && /SZ|灯/.test(m + nm)) {
    rrect(0, 0, w, h, 3, "#334155", "#1e293b", 0.6);
    rrect(16, 6, w - 32, h - 12, 2, vgrad(16, 6, h - 12, "#ffffff", "#e0f2fe", "#ffffff"), "#94a3b8", 0.4);
    rrect(w - 14, h * 0.3, 8, h * 0.4, 1, "#1e293b");
    return;
  }

  if (cat === "插座" || /AC30|DZ47X/.test(m)) {
    rrect(0, 0, w, h, 2, "#f8fafc", "#64748b", 0.6);
    rrect(5, 14, w - 10, h - 28, 3, "#e2e8f0", "#94a3b8", 0.5);
    // 5-pin socket holes
    for (const [hx, hy] of [
      [w / 2, h * 0.34],
      [w * 0.36, h * 0.46],
      [w * 0.64, h * 0.46],
      [w * 0.36, h * 0.64],
      [w * 0.64, h * 0.64],
    ]) {
      rect(hx - 1.5, hy - 3, 3, 6, "#1e293b");
    }
    return;
  }

  // 15.5 Industrial Nameplates (Anodized / brushed metal laser-engraved plates)
  if (cat === "铭牌") {
    const meta = o.plateMeta || {};
    const st = meta.style || "black";
    const np = NAMEPLATE_STYLES[st] || NAMEPLATE_STYLES.black;
    const align = meta.align === "left" ? "left" : "center";
    const tx = align === "left" ? 8 : w / 2;
    const maxW = align === "left" ? w - 16 : w - 14;
    rrect(0, 0, w, h, 2, grad(0, 0, w, h, np.bg1, np.bg2, np.bg3), np.border, 0.7);
    rrect(1.8, 1.8, w - 3.6, h - 3.6, 1.2, null, np.border, 0.35);

    const holes =
      meta.mountHoles !== undefined
        ? Number(meta.mountHoles)
        : Array.isArray(meta.elements) || meta.variant === "main" || h >= 32
          ? 4
          : 2;
    const drawHoles = () => {
      if (holes === 4) {
        for (const rx of [4.2, w - 4.2]) {
          for (const ry of [4.2, h - 4.2]) screw(rx, ry, 1.4, false);
        }
      } else if (holes === 2) {
        screw(3.2, h / 2, 1.2, false);
        screw(w - 3.2, h / 2, 1.2, false);
      }
    };

    if (Array.isArray(meta.elements) && meta.elements.length) {
      drawHoles();
      for (const el of meta.elements) {
        if (el.type === "rect") {
          const fillCol =
            el.fill || (el.fillToken === "headBg" ? np.headBg : el.fillToken === "accent" ? np.accent : null);
          const strokeCol =
            el.strokeToken === "none"
              ? null
              : el.stroke || (el.strokeToken === "accent" ? np.accent : np.border);
          rrect(el.x, el.y, el.w || 20, el.h || 10, el.rx || 0, fillCol, strokeCol, el.strokeWidth || 0.4);
        } else if (el.type === "divider") {
          const divCol = el.color || (el.tone === "border" ? np.border : np.accent);
          rect(el.x, el.y, el.w || w - 16, Math.max(0.35, el.h || 0.9), divCol);
        } else if (el.type === "vline") {
          const vCol = el.color || (el.tone === "accent" ? np.accent : np.border);
          rect(el.x, el.y, Math.max(0.32, el.w || 0.4), el.h || 10, vCol);
        } else if (el.type === "badge") {
          const bw = el.w || 22;
          const bh = el.h || 8;
          rrect(el.x, el.y, bw, bh, 1, np.headBg, el.color || np.accent, 0.45);
          label(el.text || "", el.x + bw / 2, el.y + bh * 0.7, el.fontSize || 3.4, el.color || np.accent, bw - 2, "center", true);
        } else if (el.type === "text") {
          const txtCol = el.color || (el.tone === "sub" ? np.sub : el.tone === "accent" ? np.accent : np.fg);
          label(el.text || "", el.x, el.y, el.fontSize || 4.8, txtCol, w - 10, el.align || "center", el.bold !== false);
        }
      }
      return;
    }
    if (meta.variant === "main" || h >= 32) {
      drawHoles();
      const headH = Math.max(12, h * 0.31);
      rrect(2.5, 2.5, w - 5, headH, 0.8, np.headBg);
      rect(6, 2.5 + headH, w - 12, 0.9, np.accent);
      label(meta.title || o.name || "电气控制柜", tx, 2.5 + headH * 0.68, Math.min(8.5, h * 0.16), np.fg, maxW - 4, align);
      const y1 = h * 0.52;
      const y2 = h * 0.7;
      const y3 = h * 0.87;
      const fs = Math.min(4.6, h * 0.088);
      if (align === "left") {
        label(`电源规格：${meta.voltage || "AC380V / 50Hz / DC24V"}`, 8, y1, fs, np.sub, w - 16, "left", false);
        label(`额定参数：${meta.power || "32A  IP54"}`, 8, y2, fs, np.sub, w - 16, "left", false);
        label(`${meta.serial || "SN-2026-001"}  |  ${meta.maker || "PanelMind"}`, 8, y3, Math.min(4.0, h * 0.074), np.sub, w - 16, "left", false);
      } else {
        label(meta.voltage || "AC380V / 50Hz / DC24V", w / 2, y1, fs, np.sub, w - 14, "center", false);
        label(meta.power || "额定电流 32A  IP54", w / 2, y2, fs, np.sub, w - 14, "center", false);
        label(`${meta.serial || ""}  ${meta.maker || ""}`, w / 2, y3, Math.min(4.0, h * 0.074), np.sub, w - 14, "center", false);
      }
    } else {
      drawHoles();
      rect(6, 1.6, w - 12, 1.2, np.accent);
      label(meta.title || o.name || o.tag, w / 2, h * 0.67, Math.min(6.2, h * 0.45), np.fg, w - 10, "center");
    }
    return;
  }

  // 16. Fallback polished industrial module (never a plain dull rectangle)
  rrect(0, 0, w, h, 2, vgrad(0, 0, h, "#eef2f4", "#d6dde2"), "#68747c", 0.7);
  rect(1, 2, w - 2, 5, pal.accent);
  label(o.brand || cat || "PART", 4, 14, Math.min(4.5, w * 0.12), pal.text, w - 8);
  rrect(3, 18, w - 6, Math.max(12, h - 24), 1.5, "#f8fafc", "#aeb8c0", 0.4);
  label(o.model || o.tag || "", w / 2, h * 0.54, Math.min(5.5, w * 0.14), "#1e293b", w - 10, "center");
  if (h > 40) {
    label(`${o.w}×${o.h}`, w / 2, h - 5, 3, "#64748b", w - 8, "center");
  }
}

const Front = memo(
  function Front({ o }) {
    const ref = useRef();
    useLayoutEffect(
      () => paint(ref.current, o),
      [o.model, o.brand, o.cat, o.name, o.tag, o.w, o.h, o.pins, o.plateMeta, o.terminalMeta, o.auxModule],
    );
    return <canvas ref={ref} />;
  },
  (prev, next) => {
    const a = prev.o;
    const b = next.o;
    if (a === b) return true;
    return (
      a.model === b.model &&
      a.brand === b.brand &&
      a.cat === b.cat &&
      a.name === b.name &&
      a.tag === b.tag &&
      a.w === b.w &&
      a.h === b.h &&
      a.pins === b.pins &&
      a.plateMeta === b.plateMeta &&
      a.terminalMeta === b.terminalMeta &&
      a.auxModule === b.auxModule
    );
  },
);
export default Front;

export const Thumb = memo(function Thumb({ o }) {
  const ref = useRef();
  useLayoutEffect(
    () => paint(ref.current, o, 140),
    [o.model, o.brand, o.cat, o.name, o.w, o.h],
  );
  return <canvas ref={ref} className="thumb" />;
});

// Only remove the light backdrop connected to the edges at display time.
export const Photo = memo(function Photo({ src }) {
  const ref = useRef();
  useLayoutEffect(() => {
    let active = true;
    const im = new Image();
    im.onload = () => {
      if (!active) return;
      const cv = ref.current,
        k = Math.min(1, 720 / Math.max(im.width, im.height)),
        w = (cv.width = Math.ceil(im.width * k)),
        h = (cv.height = Math.ceil(im.height * k)),
        c = cv.getContext("2d");
      c.drawImage(im, 0, 0, w, h);
      const img = c.getImageData(0, 0, w, h),
        a = img.data,
        seen = new Uint8Array(w * h),
        queue = [];
      function push(i) {
        if (!seen[i] && i >= 0 && i < w * h) {
          seen[i] = 1;
          const j = i * 4;
          if (a[j + 3] < 10 || Math.min(a[j], a[j + 1], a[j + 2]) > 244) {
            a[j + 3] = 0;
            queue.push(i);
          }
        }
      }
      for (let x = 0; x < w; x++) {
        push(x);
        push((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        push(y * w);
        push(y * w + w - 1);
      }
      for (let i = 0; i < queue.length; i++) {
        const n = queue[i];
        if (n % w) push(n - 1);
        if (n % w < w - 1) push(n + 1);
        push(n - w);
        push(n + w);
      }
      let l = w,
        r = 0,
        t = h,
        b = 0;
      for (let i = 0; i < w * h; i++)
        if (a[i * 4 + 3] > 40) {
          l = Math.min(l, i % w);
          r = Math.max(r, i % w);
          t = Math.min(t, Math.floor(i / w));
          b = Math.max(b, Math.floor(i / w));
        }
      if (r > l && b > t) {
        cv.width = r - l + 1;
        cv.height = b - t + 1;
        c.putImageData(img, -l, -t);
      }
    };
    im.src = src;
    return () => {
      active = false;
    };
  }, [src]);
  return <canvas ref={ref} />;
});

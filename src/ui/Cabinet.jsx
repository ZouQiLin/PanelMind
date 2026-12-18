import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { getPaintedCanvas, paintCacheKey } from "./face";
import { sizes } from "../core/model";
import { real, depth, checkDoorCollision, getPlateDepthOffset } from "../engine/route";
import { analyzeDoorSwingCollision } from "../engine/auto";

const FRONT_TEX_CACHE = new Map();
const FRONT_TEX_LIMIT = 240;
function getSharedFrontMaterial(o) {
  const key = paintCacheKey(o, 512);
  let entry = FRONT_TEX_CACHE.get(key);
  if (entry) {
    FRONT_TEX_CACHE.delete(key);
    FRONT_TEX_CACHE.set(key, entry);
    return entry.mat;
  }
  const cv = getPaintedCanvas(o, 512);
  const map = new T.CanvasTexture(cv);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.userData.shared = true;
  const mat = new T.MeshBasicMaterial({
    map,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.userData.shared = true;
  entry = { map, mat };
  if (FRONT_TEX_CACHE.size >= FRONT_TEX_LIMIT) {
    const oldest = FRONT_TEX_CACHE.entries().next().value;
    if (oldest) {
      FRONT_TEX_CACHE.delete(oldest[0]);
      oldest[1].map.dispose();
      oldest[1].mat.dispose();
    }
  }
  FRONT_TEX_CACHE.set(key, entry);
  return mat;
}

const WIRE_TAG_MAT_CACHE = new Map();
const WIRE_TAG_LIMIT = 360;
function getSharedWireTagMaterial(text, accentColor) {
  const label = String(text).slice(0, 7);
  const col = accentColor || "#334155";
  const key = `${label}|${col}`;
  let mat = WIRE_TAG_MAT_CACHE.get(key);
  if (mat) {
    WIRE_TAG_MAT_CACHE.delete(key);
    WIRE_TAG_MAT_CACHE.set(key, mat);
    return mat;
  }
  const cv = document.createElement("canvas");
  cv.width = 128;
  cv.height = 48;
  const c = cv.getContext("2d");
  c.fillStyle = "#fffef2";
  c.fillRect(2, 2, 124, 44);
  c.strokeStyle = col;
  c.lineWidth = 4;
  c.strokeRect(2, 2, 124, 44);
  c.fillStyle = "#111827";
  c.font = "bold 26px Consolas, Arial, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(label, 64, 25);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.userData.shared = true;
  mat = new T.SpriteMaterial({ map: tex, depthTest: true });
  mat.userData.shared = true;
  if (WIRE_TAG_MAT_CACHE.size >= WIRE_TAG_LIMIT) {
    const oldest = WIRE_TAG_MAT_CACHE.entries().next().value;
    if (oldest) {
      WIRE_TAG_MAT_CACHE.delete(oldest[0]);
      oldest[1].map?.dispose();
      oldest[1].dispose();
    }
  }
  WIRE_TAG_MAT_CACHE.set(key, mat);
  return mat;
}

let SHARED_EARTH_TEX = null;
function getSharedEarthTex() {
  if (SHARED_EARTH_TEX) return SHARED_EARTH_TEX;
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 8;
  const c = cv.getContext("2d");
  c.fillStyle = "#008545";
  c.fillRect(0, 0, 64, 8);
  c.fillStyle = "#ffdf30";
  c.fillRect(0, 0, 32, 8);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.RepeatWrapping;
  tex.repeat.x = 12;
  tex.userData.shared = true;
  SHARED_EARTH_TEX = tex;
  return tex;
}

const cache = new Map();
function loadBody(model, axes = "012") {
  const key = model + axes;
  if (!cache.has(key))
    cache.set(
      key,
      import(/* @vite-ignore */ "/assets/" + model + ".js").then(
        ({ default: [vertices, indices] }) => {
          const unpack = (s) =>
            Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
          const pos = Float32Array.from(
            new Uint16Array(unpack(vertices)),
            (v) => v / 65535 - 0.5,
          );
          if (axes !== "012")
            for (let i = 0; i < pos.length; i += 3) {
              const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
              const v = [x, y, z];
              pos[i] = v[+axes[0]] * (axes.endsWith("R") ? -1 : 1);
              pos[i + 1] = v[+axes[1]];
              pos[i + 2] =
                v[+axes[2]] *
                (["021", "102", "210"].includes(axes.slice(0, 3)) !==
                axes.endsWith("R")
                  ? -1
                  : 1);
            }
          const geo = new T.BufferGeometry();
          geo.setAttribute("position", new T.BufferAttribute(pos, 3));
          geo.setIndex(
            new T.BufferAttribute(new Uint32Array(unpack(indices)), 1),
          );
          geo.computeVertexNormals();
          geo.userData.shared = true;
          const edges = new T.EdgesGeometry(geo, 28);
          edges.userData.shared = true;
          return { geo, edges };
        },
      ),
    );
  return cache.get(key);
}

function clear(root) {
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && !o.isSprite && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material) {
      for (const m of [o.material].flat()) {
        if (m.userData?.shared) continue;
        if (m.map && !m.map.userData?.shared) m.map.dispose();
        m.dispose();
      }
    }
  });
  root.clear();
}

function makeWireTag(text, accentColor) {
  const mat = getSharedWireTagMaterial(text, accentColor);
  const sp = new T.Sprite(mat);
  sp.scale.set(14, 5.2, 1);
  sp.userData.cable = true;
  sp.userData.noShadow = true;
  return sp;
}

function meshColorFor(o) {
  if (o.cat === "PLC") return 0x384147;
  if (o.cat === "电源") return 0xc8d0d8;
  if (o.cat === "变频器" || o.cat === "软启动器") return 0x3a4248;
  if (o.cat === "接触器") return o.brand === "西门子" ? 0x3d464c : 0xd3dae0;
  if (o.cat === "热继电器") return 0x2f363c;
  if (o.cat === "断路器") return 0xdce2e7;
  return 0xd0d7dd;
}

function construct(p, routes, selected, draw, showCovers, initialLineId = null, initialShowWireTags = false) {
  const root = new T.Group(),
    offsets = [],
    ductCovers = [],
    W = p.width,
    H = p.height,
    D = p.depth;
  let disposed = false;
  const matPool = new Map();
  function getStdMat(color, metal = 0.22, rough = 0.52, extra = {}) {
    const hasExtra = extra && (extra.transparent || extra.emissive || extra.opacity !== undefined || extra.uniqueMat);
    if (hasExtra && extra.uniqueMat) {
      const { uniqueMat, ...rest } = extra;
      return new T.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...rest });
    }
    const key = `${color}|${metal}|${rough}|${extra?.transparent ? 1 : 0}|${extra?.opacity ?? 1}|${extra?.emissive ?? 0}`;
    let m = matPool.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color, metalness: metal, roughness: rough, ...extra });
      m.userData.shared = true;
      matPool.set(key, m);
    }
    return m;
  }

  const group = (base, x, y, z, dx = 0, dy = 0, dz = 0) => {
    const g = new T.Group();
    base.add(g);
    g.position.set(x, y, z);
    offsets.push((e) => g.position.set(x + e * dx, y + e * dy, z + e * dz));
    return g;
  };

  function solid(base, geom, x, y, z, color, metal = 0.22, rough = 0.52, extra = {}) {
    const m = new T.Mesh(geom, getStdMat(color, metal, rough, extra));
    base.add(m);
    m.position.set(x, y, z);
    return m;
  }

  const box = (g, x, y, z, w, h, d, col, r = 0, metal = 0.2, rough = 0.52, extra = {}) =>
    solid(
      g,
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      x,
      y,
      z,
      col,
      metal,
      rough,
      extra,
    );

  const steel = 0xcfd6db,
    edge = 0x7b8892,
    light = 0xdce2e6,
    black = 0x20272c,
    copper = 0xd07d32;

  const acc = {
    docPocket: true,
    cabinetLight: true,
    coolingFan: true,
    groundingBar: true,
    doorGround: true,
    ...(p.accessories || {}),
  };

  const back = group(root, 0, 0, -D / 2, 0, 0, -W * 0.32);
  box(back, 0, 0, 0, W, H, 5, steel, 0, 0.25, 0.48);

  // 100mm plinth base for floor-standing cabinets (height >= 1600)
  if (H >= 1600) {
    const plinth = group(root, 0, -H / 2 - 50, 0, 0, -60, 0);
    box(plinth, 0, 0, 0, W - 4, 100, D - 4, 0x2c3338, 1, 0.2, 0.6);
  }

  const sides = [];
  for (const i of [-1, 1]) {
    const side = group(root, i * (W / 2 - 2), 0, 0, i * W * 0.39);
    sides.push(side);
    box(side, 0, 0, 0, 4, H, D, steel, 1, 0.2, 0.48);
    box(side, -i * 7, 0, D / 2 - 4, 14, H, 8, light, 1, 0.14, 0.48);
    box(side, -i * 9, 0, D / 2, 4, H - 16, 2, edge, 0, 0.3, 0.45);
    const top = group(root, 0, i * (H / 2 - 2), 0, 0, i * H * 0.29);
    box(top, 0, 0, 0, W, 4, D, light, 1, 0.16, 0.48);
    box(top, 0, -i * 7, D / 2 - 4, W - 7, 14, 8, steel, 1, 0.2, 0.48);
  }

  const doubleDoor = W >= 1000;
  const hinge = group(root, -W / 2, 0, D / 2 + 7, -W * 0.36, 0, W * 0.28);
  let door;
  let rightHinge = null;
  if (doubleDoor) {
    const dw = W / 2 - 2;
    const leftDoor = group(hinge, dw / 2, 0, 0);
    box(leftDoor, 0, 0, 0, dw, H, 8, light, 3, 0.14, 0.46);
    rightHinge = group(root, W / 2, 0, D / 2 + 7, W * 0.36, 0, W * 0.28);
    const rightDoor = group(rightHinge, -dw / 2, 0, 0);
    box(rightDoor, 0, 0, 0, dw, H, 8, light, 3, 0.14, 0.46);
    box(rightDoor, -dw / 2 + 28, 0, 6, 20, 96, 6, edge, 2, 0.55, 0.35);
    box(rightDoor, -dw / 2 + 28, 0, 13, 14, 81, 11, black, 3, 0.1, 0.6);
    // Center mullion post
    box(root, 0, 0, D / 2 - 6, 22, H - 16, 12, steel, 1, 0.25, 0.5);
    // Door mounting base covers full W for face===1 items
    door = group(hinge, W / 2, 0, 0);
    for (const i of [-1, 1]) {
      solid(hinge, new T.CylinderGeometry(6, 6, 55, 16), 0, i * H * 0.33, 0, edge, 0.65, 0.35);
      solid(rightHinge, new T.CylinderGeometry(6, 6, 55, 16), 0, i * H * 0.33, 0, edge, 0.65, 0.35);
    }
  } else {
    door = group(hinge, W / 2, 0, 0);
    box(door, 0, 0, 0, W, H, 8, light, 3, 0.14, 0.46);
    for (const i of [-1, 1]) {
      box(door, i * (W / 2 - 16), 0, -7, 7, H - 27, 5, black, 2, 0.05, 0.8);
      box(door, 0, i * (H / 2 - 16), -7, W - 26, 7, 5, black, 2, 0.05, 0.8);
      solid(hinge, new T.CylinderGeometry(6, 6, 55, 16), 0, i * H * 0.33, 0, edge, 0.65, 0.35);
      box(door, -W / 2 + 12, i * H * 0.33, -6, 23, 40, 5, edge, 0, 0.6, 0.35);
    }
    box(door, W / 2 - 32, 0, 6, 23, 96, 6, edge, 2, 0.55, 0.35);
    box(door, W / 2 - 32, 0, 13, 15, 81, 11, black, 3, 0.1, 0.6);
  }

  // 1. Inside-door A4 schematic document pocket (前门内侧图纸文件夹)
  if (acc.docPocket && H >= 450 && W >= 320) {
    const px = doubleDoor ? -W / 4 : 0;
    const py = -H * 0.27;
    const pw = Math.min(250, (doubleDoor ? W * 0.42 : W * 0.62));
    const ph = Math.min(210, H * 0.22);
    const pocketCol = 0x255b8f;
    // Back plate & mounting rivets
    box(door, px, py, -6, pw, ph, 2.5, pocketCol, 1, 0.12, 0.52);
    // Side walls & bottom tray
    box(door, px - pw / 2 + 3, py - ph * 0.08, -14, 5, ph * 0.84, 16, pocketCol, 0.8, 0.12, 0.52);
    box(door, px + pw / 2 - 3, py - ph * 0.08, -14, 5, ph * 0.84, 16, pocketCol, 0.8, 0.12, 0.52);
    box(door, px, py - ph / 2 + 3, -14, pw, 6, 16, pocketCol, 0.8, 0.12, 0.52);
    // Front angled face & white label strip
    box(door, px, py - ph * 0.08, -22, pw, ph * 0.84, 3.5, 0x2d6da8, 1.5, 0.12, 0.48);
    box(door, px, py - ph * 0.08, -24.2, pw * 0.56, 22, 1, 0xf8fafc, 0.5, 0.05, 0.4);
    // Folded A4 schematic booklet inside pocket
    box(door, px - 6, py + ph * 0.06, -13, pw * 0.78, ph * 0.86, 5, 0xfcfcfd, 0.5, 0.02, 0.7);
    box(door, px - 6, py + ph * 0.44, -13, pw * 0.74, 2, 5.5, 0x007d78, 0, 0.05, 0.5);
  }

  // 2. Top-mounted LED cabinet light (顶部柜内照明灯)
  if (acc.cabinetLight && W >= 300 && D >= 180) {
    const lw = Math.min(340, W * 0.48);
    const ly = H / 2 - 14;
    const lz = D / 2 - 52;
    const lampBody = group(root, 0, ly, lz, 0, H * 0.25, 0);
    box(lampBody, 0, 0, 0, lw, 16, 30, 0x94a3b8, 1.2, 0.65, 0.32);
    box(lampBody, -lw * 0.38, -2, 12, 14, 10, 8, 0xd93829, 0.6, 0.1, 0.5);
    const diffuser = new T.Mesh(
      new T.BoxGeometry(lw - 28, 4, 20),
      new T.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff7d6,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      }),
    );
    diffuser.position.set(8, -8.5, 0);
    lampBody.add(diffuser);
    const ptLight = new T.PointLight(0xfffbeb, 0.75, Math.max(W, H) * 1.15);
    ptLight.position.set(0, -28, -12);
    lampBody.add(ptLight);
  }

  // 3. Side-panel cooling fan & exhaust filter grille (侧板散热风机与滤网)
  if (acc.coolingFan && H >= 450 && D >= 220) {
    const fanSize = Math.min(180, Math.max(108, Math.min(D * 0.42, H * 0.18)));
    const addSideFan = (sideGroup, outwardSign, yPos, activeFan) => {
      const fg = group(sideGroup, 0, yPos, 0);
      // Outer louvered grille frame
      box(fg, outwardSign * 6, 0, 0, 10, fanSize, fanSize, 0xd2dae1, 2, 0.15, 0.5);
      box(fg, outwardSign * 8, 0, 0, 6, fanSize - 18, fanSize - 18, 0x38434c, 0.8, 0.15, 0.6);
      for (let li = -2; li <= 2; li++) {
        box(fg, outwardSign * 11, (li * (fanSize - 26)) / 5, 0, 3, 7, fanSize - 24, 0xc3ccd4, 0.4, 0.18, 0.48);
      }
      if (activeFan) {
        // Inner axial fan frame + hub + blades
        box(fg, -outwardSign * 13, 0, 0, 22, fanSize * 0.82, fanSize * 0.82, 0x1e252b, 1.5, 0.25, 0.55);
        const hub = solid(
          fg,
          new T.CylinderGeometry(fanSize * 0.16, fanSize * 0.16, 16, 20),
          -outwardSign * 14,
          0,
          0,
          0x475569,
          0.4,
          0.45,
        );
        hub.rotation.z = Math.PI / 2;
        for (let b = 0; b < 5; b++) {
          const blade = box(fg, -outwardSign * 14, 0, 0, 4, fanSize * 0.34, fanSize * 0.11, 0x64748b, 0.5, 0.3, 0.4);
          blade.rotation.x = (b * Math.PI * 2) / 5;
        }
      }
    };
    addSideFan(sides[0], -1, -H * 0.26, true);
    addSideFan(sides[1], 1, H * 0.26, false);
  }

  // Galvanized steel mounting plate (auto-centered in deep cabinets >= 500mm, or user-configured)
  const plateOff = getPlateDepthOffset(p);
  const plate = group(root, 0, 0, -D / 2 + plateOff, 0, 0, W * 0.15);
  box(plate, 0, 0, -2, p.w, p.h, 4, 0xc2cbd2, 1.6, 0.58, 0.34);
  // Structural depth-support C-rails when mounting plate sits mid-cabinet
  if (plateOff > 40) {
    const railLen = Math.max(20, plateOff - 6);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        box(
          root,
          sx * (W / 2 - 14),
          sy * (p.h / 2 - 22),
          -D / 2 + 4 + railLen / 2,
          14,
          24,
          railLen,
          0x8f9aa3,
          0.6,
          0.55,
          0.4,
        );
      }
    }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const bolt = solid(
        plate,
        new T.CylinderGeometry(4, 4, 4, 12),
        x * (p.w / 2 - 10),
        y * (p.h / 2 - 10),
        2,
        edge,
        0.7,
        0.3,
      );
      bolt.rotation.x = Math.PI / 2;
    }

  // Decorative grounding copper bar on backplate bottom
  if (acc.groundingBar && p.w > 180 && p.h > 180) {
    const barW = Math.min(120, p.w * 0.32);
    box(plate, 0, -p.h / 2 + 12, 4, barW, 10, 4, copper, 0.5, 0.78, 0.28);
    for (const sx of [-barW * 0.4, barW * 0.4]) {
      box(plate, sx, -p.h / 2 + 12, 1.5, 8, 12, 3, 0xb91c1c, 0.5, 0.1, 0.6);
    }
  }

  const mounts = [
    plate,
    group(door, 0, 0, 4),
    ...sides.map((g, i) => {
      const m = group(g, i ? 2 : -2, 0, 0);
      m.rotation.y = i ? Math.PI / 2 : -Math.PI / 2;
      return m;
    }),
  ];
  const bases = mounts.map((g, i) => {
    let [w, h] = sizes(p, i);
    return group(g, -w / 2, h / 2, 0);
  });

  const collisionKeys = new Set();
  for (const c of checkDoorCollision(p)) {
    collisionKeys.add(c.doorKey);
    collisionKeys.add(c.plateKey);
  }
  const swingResult = analyzeDoorSwingCollision(p);
  for (const k of swingResult.collisionKeys) collisionKeys.add(k);

  // Default Cabinet-to-Door PE earthing bonding strap (柜体与柜门保护接地跨接线)
  let updateDoorGround = null;
  if (acc.doorGround !== false && H >= 300) {
    const gndY = -H * 0.36;
    const bodyGndPos = new T.Vector3(-W / 2 + 16, gndY, D / 2 - 14);
    const doorGndLocal = new T.Vector3(22, H * 0.86 * -1, -9);
    const bStud = solid(root, new T.CylinderGeometry(3.2, 3.2, 7, 12), bodyGndPos.x, bodyGndPos.y, bodyGndPos.z, 0xd97706, 0.85, 0.25);
    bStud.rotation.x = Math.PI / 2;
    const dStud = solid(bases[1], new T.CylinderGeometry(3.2, 3.2, 6, 12), doorGndLocal.x, doorGndLocal.y, doorGndLocal.z, 0xd97706, 0.85, 0.25);
    dStud.rotation.x = Math.PI / 2;
    const doorGroundMesh = solid(root, new T.BufferGeometry(), 0, 0, 0, 0xffffff, 0.1, 0.45, { uniqueMat: true });
    doorGroundMesh.material.map = getSharedEarthTex();
    doorGroundMesh.userData.noShadow = true;
    updateDoorGround = () => {
      const dW = bases[1].localToWorld(doorGndLocal.clone());
      const midPt = new T.Vector3(
        Math.max(-W / 2 + 12, (bodyGndPos.x + dW.x) * 0.5 + 8),
        (bodyGndPos.y + dW.y) * 0.5 - 12,
        Math.min(D / 2 + 4, (bodyGndPos.z + dW.z) * 0.5 - 5),
      );
      const gCurve = new T.CatmullRomCurve3([bodyGndPos.clone(), midPt, dW]);
      doorGroundMesh.geometry.dispose();
      doorGroundMesh.geometry = new T.TubeGeometry(gCurve, 22, 2.2, 8, false);
    };
  }

  // Cross-door corrugated conduit near left hinge if any cross-door wires exist
  let flexCables = [];
  if (routes.some((r) => r.crossDoor)) {
    // Kept dynamic via hinge flex wires inside makeCables()
  }

  const groups = new Map();
  for (const o of p.items) {
    const { w, h } = o,
      d = o.face === 1 && !real(o) ? Math.min(24, depth(o)) : depth(o),
      isPart = real(o);
    const zCenter =
      o.face === 1 && !isPart
        ? -6 - d / 2
        : (isPart && o.face === 0 ? 8 : 0) + d / 2;
    const g = group(
      bases[o.face],
      o.x + w / 2,
      -o.y - h / 2,
      zCenter,
      0,
      0,
      isPart ? W * 0.4 : W * 0.14,
    );
    if (o.face === 1 && !isPart) g.rotation.x = Math.PI;
    g.userData.id = o.key;
    groups.set(o.key, g);

    if (o.kind === "duct" || o.kind === "rail") {
      const hor = w >= h,
        len = hor ? w : h,
        th = hor ? h : w,
        duct = o.kind === "duct";
      if (!hor) g.rotation.z = Math.PI / 2;
      box(
        g,
        0,
        0,
        -d / 2 + 1.2,
        len,
        th,
        2.4,
        duct ? 0x8697a8 : 0xc8cdd2,
        0,
        duct ? 0.08 : 0.78,
        duct ? 0.56 : 0.24,
      );
      for (const i of [-1, 1]) {
        if (duct) {
          const count = Math.max(2, Math.floor(len / 8)),
            pitch = len / count,
            teeth = new T.InstancedMesh(
              new T.BoxGeometry(pitch * 0.56, 2.2, d - 3),
              new T.MeshStandardMaterial({ color: 0x9aaaba, roughness: 0.52, metalness: 0.06 }),
              count,
            );
          for (let j = 0; j < count; j++)
            teeth.setMatrixAt(
              j,
              new T.Matrix4().makeTranslation(
                -len / 2 + (j + 0.5) * pitch,
                i * (th / 2 - 1.1),
                0,
              ),
            );
          g.add(teeth);
          // Snap-on finger lips & chamfered rail base
          box(g, 0, i * (th / 2 - 1.2), d / 2 - 1.2, len, 2.6, 2.4, 0xb1c0cf, 0.3, 0.08, 0.5);
          box(g, 0, i * (th / 2 - 1.2), -d / 2 + 3, len, 2.4, 3, 0x738496, 0, 0.08, 0.6);
        } else {
          // Galvanized TS35 DIN rail profile with folded outer lips
          box(g, 0, i * th * 0.36, 0, len, 1.6, d, 0xb4bcc4, 0, 0.8, 0.25);
          box(g, 0, i * th * 0.44, d / 2 - 0.6, len, 5.2, 1.4, 0xdce2e8, 0, 0.82, 0.22);
        }
      }
      if (!duct) {
        // Stamped oblong mounting slots along rail center (single InstancedMesh)
        const slotXs = [];
        for (let x = -len / 2 + 16; x < len / 2 - 14; x += 24) slotXs.push(x);
        if (slotXs.length) {
          const slots = new T.InstancedMesh(
            new T.BoxGeometry(12, 4.5, 1),
            getStdMat(0x4b5563, 0.3, 0.6),
            slotXs.length,
          );
          const mtx = new T.Matrix4();
          for (let si = 0; si < slotXs.length; si++) {
            mtx.makeTranslation(slotXs[si], 0, -d / 2 + 2.5);
            slots.setMatrixAt(si, mtx);
          }
          g.add(slots);
        }
        // Black industrial end-stop clamps at both ends
        for (const sx of [-len / 2 + 4, len / 2 - 4]) {
          box(g, sx, 0, d * 0.5 + 3, 6.5, th + 3, 10, 0x1f262c, 0.8, 0.1, 0.65);
        }
      } else {
        // Duct base mounting holes (single InstancedMesh) + snap-on cover
        const holeXs = [];
        for (let x = -len / 2 + 20; x < len / 2 - 16; x += 50) holeXs.push(x);
        if (holeXs.length) {
          const holes = new T.InstancedMesh(
            new T.BoxGeometry(9, 4, 0.8),
            getStdMat(0x334155, 0.2, 0.52),
            holeXs.length,
          );
          const mtx = new T.Matrix4();
          for (let hi = 0; hi < holeXs.length; hi++) {
            mtx.makeTranslation(holeXs[hi], 0, -d / 2 + 2.5);
            holes.setMatrixAt(hi, mtx);
          }
          g.add(holes);
        }
        const cov = box(g, 0, 0, d / 2 + 0.8, len, th + 1.2, 2.0, 0xa2b2c2, 0.5, 0.08, 0.45);
        cov.visible = !!showCovers;
        ductCovers.push(cov);
      }
    } else if (o.cat === "按钮指示" || /^XB2B/.test(o.model)) {
      const stop = /急停|542/.test(o.model + o.name),
        knob = /旋钮|BD\d|选择/.test(o.model + o.name),
        lamp = /指示灯|BVB|ND16/.test(o.model + o.name),
        radius = Math.min(w, h) / 2;
      const cyl = (r, z, len, color, metal = 0.25, rough = 0.45) => {
        const c = solid(
          g,
          new T.CylinderGeometry(r, r, len, 36),
          0,
          0,
          z - d / 2,
          color,
          metal,
          rough,
        );
        c.rotation.x = Math.PI / 2;
        return c;
      };
      // Behind-door contact block
      box(g, 0, 0, -d * 0.78, 22, 24, d * 0.56, black, 1);
      box(g, 0, 0, -d, 24, 19, 9, 0x404d56, 1);
      // Front bezel
      cyl(radius, 2, 5, stop ? 0xffc62a : 0xa0aab2, stop ? 0.15 : 0.72, 0.3);
      cyl(stop ? 11 : radius * 0.87, 7, 9, black, 0.1, 0.6);
      const capCol = /绿|31|B3/.test(o.model + o.name)
        ? 0x00a65a
        : /黄|5LC/.test(o.model + o.name)
          ? 0xf2b705
          : /蓝/.test(o.model + o.name)
            ? 0x0074d9
            : /红|急停|42|542|B4/.test(o.model + o.name)
              ? 0xdc2626
              : 0xeeeeee;
      if (knob) {
        const bar = box(g, 0, 0, 12 - d / 2, 7, radius * 1.4, 10, black, 1);
        bar.rotation.z = -0.45;
      } else {
        cyl(
          radius * 0.73,
          stop ? 18 : 12,
          stop ? 14 : 5,
          capCol,
          0.1,
          lamp ? 0.25 : 0.45,
          lamp ? { emissive: capCol, emissiveIntensity: 0.35 } : {},
        );
      }
    } else if (o.cat === "铭牌") {
      g.position.z = 5.2;
      const st = o.plateMeta?.style || "black";
      const npColMap = {
        silver: 0xd2d8de,
        stainless: 0xc8d0d8,
        blue: 0x0f4c81,
        red: 0xb91c1c,
        yellow: 0xfacc15,
        gold: 0xd8bd7b,
        white: 0xf8fafc,
        black: 0x1a2026,
      };
      const npCol = npColMap[st] ?? 0x1a2026;
      const isMetal = st === "silver" || st === "stainless" || st === "gold";
      box(g, 0, 0, 0, w, h, 2, npCol, 0.6, isMetal ? 0.72 : 0.25, isMetal ? 0.3 : 0.38);
      const front = new T.Mesh(
        new T.PlaneGeometry(w, h),
        getSharedFrontMaterial(o),
      );
      front.position.z = 1.15;
      front.userData.noShadow = true;
      g.add(front);
    } else if (o.cat === "HMI触摸屏") {
      // Door cutout flush bezel + rear chassis behind door
      g.position.z = 3;
      box(g, 0, 0, 0, w, h, 7, 0x363e45, 2, 0.45, 0.38);
      box(g, 0, 0, -d / 2 - 2, w - 24, h - 24, d, 0x262c31, 1, 0.3, 0.5);
      const front = new T.Mesh(
        new T.PlaneGeometry(w - 2, h - 2),
        getSharedFrontMaterial(o),
      );
      front.position.z = 3.7;
      front.userData.noShadow = true;
      g.add(front);
    } else if (o.cat === "散热温控" && w >= 100) {
      g.position.z = 5;
      box(g, 0, 0, 0, w, h, 10, 0xd8dee3, 3, 0.15, 0.5);
      box(g, 0, 0, -d / 2, w - 22, h - 22, d - 6, 0x2a3137, 1);
      const front = new T.Mesh(
        new T.PlaneGeometry(w - 2, h - 2),
        getSharedFrontMaterial(o),
      );
      front.position.z = 5.2;
      front.userData.noShadow = true;
      g.add(front);
    } else if (o.kind === "terminal" || o.cat === "端子") {
      const tm = o.terminalMeta || null;
      const leftClampW = tm ? tm.leftClampW || 0 : 2.5;
      const rightClampW = tm ? tm.rightClampW || 0 : 2.5;
      const coverW = tm ? tm.coverW || 0 : 0;
      const bodyW = Math.max(4, w - leftClampW - rightClampW - coverW);
      const bodyCenterX = -w / 2 + leftClampW + bodyW / 2;
      const mainCol = tm?.colorMode === "pe" ? 0x22c55e : tm?.colorMode === "blue" ? 0x2563eb : 0xcfd5dc;
      // Lower & raised stepped DIN terminal profile
      box(g, bodyCenterX, 0, -d * 0.14, bodyW, h * 0.94, d * 0.72, mainCol, 0.8, 0.12, 0.56);
      box(g, bodyCenterX, 0, d * 0.24, bodyW, h * 0.62, d * 0.52, mainCol, 0.6, 0.1, 0.52);

      // Front CanvasTexture (individual terminal blocks, push-in/screw, marker labels)
      const front = new T.Mesh(
        new T.PlaneGeometry(w, h),
        getSharedFrontMaterial(o),
      );
      front.position.z = d / 2 + 0.4;
      front.userData.noShadow = true;
      g.add(front);

      // EW35 heavy-duty end-stop clamps
      if (leftClampW > 1) {
        const lx = -w / 2 + leftClampW / 2;
        box(g, lx, 0, 2, leftClampW, h * 0.96, d + 4, 0x2b323a, 0.8, 0.15, 0.62);
        solid(g, new T.CylinderGeometry(2.1, 2.1, 4, 14), lx, 0, d / 2 + 4, 0xcbd5e1, 0.85, 0.22);
      }
      if (rightClampW > 1) {
        const rx = w / 2 - rightClampW / 2;
        box(g, rx, 0, 2, rightClampW, h * 0.96, d + 4, 0x2b323a, 0.8, 0.15, 0.62);
        solid(g, new T.CylinderGeometry(2.1, 2.1, 4, 14), rx, 0, d / 2 + 4, 0xcbd5e1, 0.85, 0.22);
      }
      // D-UK insulating end cover plate
      if (coverW > 0.5) {
        const covX = -w / 2 + leftClampW + bodyW + coverW / 2;
        box(g, covX, 0, 0, coverW, h * 0.98, d + 0.6, 0x64748b, 0.3, 0.12, 0.58);
      }
      // Physical FBS red jumper bars across adjacent terminal blocks
      const bridges = Array.isArray(tm?.bridges) ? tm.bridges : [];
      if (bridges.length) {
        const count = tm?.count || Math.max(1, Math.round((o.pins?.length || 2) / 2));
        const pitch = bodyW / count;
        for (const bi of bridges) {
          if (bi < 0 || bi >= count - 1) continue;
          const bx = -w / 2 + leftClampW + (bi + 1) * pitch;
          box(g, bx, h * 0.24, d * 0.51, pitch + 1.8, 3.2, 5.2, 0xdc2626, 0.4, 0.2, 0.45);
        }
      }
      // KLM group marker holder on left clamp
      if (tm?.markerHolder !== false && leftClampW >= 6) {
        const mhX = -w / 2 + leftClampW / 2 + 2;
        box(g, mhX, h * 0.32, d / 2 + 6.5, Math.max(11, leftClampW + 4), 10, 7, 0x334155, 0.5, 0.15, 0.55);
        const tagCv = document.createElement("canvas");
        tagCv.width = 160;
        tagCv.height = 96;
        const tc = tagCv.getContext("2d");
        tc.fillStyle = "#ffffff";
        tc.fillRect(0, 0, 160, 96);
        tc.strokeStyle = "#0f766e";
        tc.lineWidth = 6;
        tc.strokeRect(3, 3, 154, 90);
        tc.fillStyle = "#0f172a";
        tc.font = "bold 46px Arial, sans-serif";
        tc.textAlign = "center";
        tc.fillText(tm?.stripTag || o.tag || "X1", 80, 56);
        tc.fillStyle = "#475569";
        tc.font = "bold 22px Arial, sans-serif";
        tc.fillText(`1-${tm?.count || Math.round((o.pins?.length || 10) / 2)}`, 80, 84);
        const tagTex = new T.CanvasTexture(tagCv);
        tagTex.colorSpace = T.SRGBColorSpace;
        const tagFace = new T.Mesh(
          new T.PlaneGeometry(Math.max(10.5, leftClampW + 3.5), 9.2),
          new T.MeshBasicMaterial({ map: tagTex }),
        );
        tagFace.position.set(mhX, h * 0.32, d / 2 + 10.2);
        g.add(tagFace);
      }
    } else {
      const plc = o.cat === "PLC",
        breaker = o.cat === "断路器",
        psu = o.cat === "电源",
        contactor = o.cat === "接触器",
        relay = (o.cat === "继电器" || o.cat === "继电器底座") && w > 15,
        drive = ["变频器", "软启动器", "伺服步进"].includes(o.cat),
        busbar = o.cat === "汇流排";

      const body = solid(
        g,
        new RoundedBoxGeometry(w, h, d, 1, 1.2),
        0,
        0,
        0,
        meshColorFor(o),
        psu || busbar ? 0.55 : 0.2,
        psu || busbar ? 0.35 : 0.52,
        { uniqueMat: true },
      );

      const approxGroup = new T.Group();
      g.add(approxGroup);

      const native = /^cad[a-f0-9]{12}$/.test(o.mesh);
      const front = new T.Mesh(
        new T.PlaneGeometry(w, h),
        getSharedFrontMaterial(o),
      );
      front.position.z = native ? d * 0.42 : d / 2 + 0.35;
      front.userData.noShadow = true;
      g.add(front);

      if (native || /^6ES7288-[A-Z0-9]+-[A-Z0-9]+$/.test(o.model)) {
        loadBody(native ? o.mesh : o.model, native ? o.axes : "012")
          .then(({ geo, edges }) => {
            if (disposed) return;
            body.geometry.dispose();
            body.geometry = geo;
            body.scale.set(w, h, d);
            body.material.side = T.DoubleSide;
            body.material.color.setHex(meshColorFor(o));
            body.material.metalness = psu ? 0.45 : 0.16;
            body.material.roughness = psu ? 0.38 : 0.48;
            body.add(
              new T.LineSegments(
                edges,
                new T.LineBasicMaterial({
                  color: 0x263138,
                  transparent: true,
                  opacity: 0.32,
                }),
              ),
            );
            approxGroup.visible = false;
            draw();
          })
          .catch(() => {});
      }

      if (!native) {
        if (breaker) {
          const toggleCol =
            o.brand === "正泰" ? 0x0062b8 : o.brand === "施耐德" ? 0x1e293b : black;
          box(approxGroup, 0, 0, d * 0.16, w * 0.96, h * 0.56, d * 0.48, 0xeef2f4, 1);
          box(approxGroup, 0, -h * 0.08, d / 2 + 3.2, w * 0.92, 8.5, 6.5, toggleCol, 1);
        } else if (psu) {
          for (const i of [-1, 1])
            for (let y = -h * 0.36; y < h * 0.35; y += 6)
              box(approxGroup, (i * w) / 2, y, 0, 1.2, 2.2, d * 0.65, black);
          for (const ty of [h / 2 - 6, -h / 2 + 6])
            box(approxGroup, 0, ty, d * 0.28, w * 0.92, 10, d * 0.44, black, 0.5);
        } else if (contactor) {
          box(approxGroup, 0, 0, d * 0.22, w * 0.9, h * 0.58, d * 0.55, 0xf2f5f7, 1);
          box(approxGroup, 0, h * 0.4, -d * 0.15, w * 0.98, h * 0.18, d * 0.65, black, 0.6);
          box(approxGroup, 0, -h * 0.4, -d * 0.15, w * 0.98, h * 0.18, d * 0.65, black, 0.6);
        } else if (relay) {
          body.scale.set(1, 1, 0.45);
          body.position.z = -d * 0.27;
          // Translucent polycarbonate cap + copper winding core
          box(approxGroup, 0, 0, d * 0.16, w * 0.84, h * 0.56, d * 0.55, 0xa8d4f0, 1, 0.1, 0.18, {
            transparent: true,
            opacity: 0.42,
          });
          box(approxGroup, 0, -h * 0.06, d * 0.14, w * 0.54, h * 0.24, d * 0.32, copper, 0.5, 0.72, 0.3);
          front.position.z = d * 0.44;
        } else if (drive) {
          const finCount = Math.max(4, Math.floor(w / 9));
          for (let i = 0; i < finCount; i++) {
            const fx = -w * 0.42 + (i * w * 0.84) / Math.max(1, finCount - 1);
            box(approxGroup, fx, 0, -d * 0.38, 2.5, h * 0.94, d * 0.24, 0x1a1e22, 0, 0.6, 0.4);
          }
          box(approxGroup, 0, h * 0.12, d * 0.5 + 1.5, w * 0.68, h * 0.34, 4, 0x1b2126, 1);
        } else if (busbar) {
          body.scale.set(0.84, 0.45, 0.32);
          body.material.color.setHex(copper);
          const isN = /N-BAR|零/i.test((o.model || "") + (o.name || ""));
          for (const sx of [-w * 0.45, w * 0.45]) {
            box(approxGroup, sx, 0, -d * 0.12, 11, h * 0.95, d * 0.72, isN ? 0x1d4ed8 : 0x16a34a, 1);
          }
          const screws = Math.min(12, Math.max(4, o.pins?.length || 10));
          for (let si = 0; si < screws; si++) {
            const sx = -w * 0.36 + (si * w * 0.72) / Math.max(1, screws - 1);
            const sb = solid(approxGroup, new T.CylinderGeometry(1.8, 1.8, 4, 10), sx, 0, d * 0.18, 0xe2e8f0, 0.8, 0.25);
            sb.rotation.x = Math.PI / 2;
          }
        }
      }
      if (o.cat === "其他" && o.pic)
        new T.TextureLoader().load(o.pic, (t) => {
          if (disposed) {
            t.dispose();
            return;
          }
          t.colorSpace = T.SRGBColorSpace;
          front.material = new T.MeshBasicMaterial({ map: t });
          draw();
        });
      if (o.cat === "接触器" && o.auxModule && o.auxModule !== "none") {
        const auxW = w * 0.86;
        const auxH = h * 0.46;
        const auxD = 24;
        const auxZ = d / 2 + auxD / 2;
        box(g, 0, 0, auxZ, auxW, auxH, auxD, 0xd8dee4, 0.8, 0.15, 0.52);
        box(g, 0, auxH * 0.34, auxZ + 1, auxW - 2, auxH * 0.24, auxD - 2, 0x1e2429, 0.5);
        box(g, 0, -auxH * 0.34, auxZ + 1, auxW - 2, auxH * 0.24, auxD - 2, 0x1e2429, 0.5);
        const acv = document.createElement("canvas");
        acv.width = 160;
        acv.height = 64;
        const ac = acv.getContext("2d");
        ac.fillStyle = "#009e4d";
        ac.fillRect(0, 0, 160, 64);
        ac.fillStyle = "#ffffff";
        ac.font = "bold 28px Arial, sans-serif";
        ac.textAlign = "center";
        ac.fillText(o.auxModule, 80, 42);
        const amap = new T.CanvasTexture(acv);
        amap.colorSpace = T.SRGBColorSpace;
        const auxLbl = new T.Mesh(
          new T.PlaneGeometry(auxW * 0.82, auxH * 0.24),
          new T.MeshBasicMaterial({ map: amap }),
        );
        auxLbl.position.set(0, 0, d / 2 + auxD + 0.4);
        g.add(auxLbl);
      }
    }

    if (collisionKeys.has(o.key)) {
      const edges = new T.EdgesGeometry(new T.BoxGeometry(w + 3, h + 3, d + 3));
      const colBox = new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0xef4444 }));
      colBox.userData.noShadow = true;
      g.add(colBox);
    }
  }

  const selectionBox = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)),
    new T.LineBasicMaterial({ color: 0x00beac }),
  );
  selectionBox.userData.noShadow = true;
  selectionBox.visible = false;
  function setSelected(id) {
    const g = id ? groups.get(id) : null;
    const item = id ? current.items.find((x) => x.key === id) : null;
    if (!g || !item || collisionKeys.has(id)) {
      selectionBox.visible = false;
      return;
    }
    const d = item.face === 1 && !real(item) ? Math.min(24, depth(item)) : depth(item);
    selectionBox.scale.set(item.w + 1, item.h + 1, d + 1);
    g.add(selectionBox);
    selectionBox.visible = true;
  }

  let cables = [];
  let activeLineId = initialLineId;
  let showAllWireTags = initialShowWireTags;
  let lastRoutes = routes;
  let current = p;
  let explosion = -1;
  const initial = p;
  setSelected(selected);

  function makeCables(nextRoutes) {
    lastRoutes = nextRoutes;
    cables = [];
    flexCables = [];
    for (const g of [...bases, root])
      for (const child of [...g.children])
        if (child.userData.cable) {
          if (!child.isSprite && child.geometry) child.geometry.dispose();
          if (child.material && !child.material.userData?.shared) {
            if (child.material.map && !child.material.map.userData?.shared) child.material.map.dispose();
            child.material.dispose();
          }
          g.remove(child);
        }

    const byKey = new Map(current.items.map((i) => [i.key, i]));

    // Cross-door single-point body clamp, door-side clamp & protective sleeve
    const crossRoutes = nextRoutes.filter((r) => r.crossDoor && r.path);
    let unifiedAvgDy = -Math.round((current.h || 500) * 0.55);
    let unifiedBodyClamp = new T.Vector3(-W / 2 + 20, H / 2 + unifiedAvgDy, D / 2 - 28);
    if (crossRoutes.length) {
      const hingeY = crossRoutes[0].hingeY ?? Math.round((current.h || 500) * 0.55);
      unifiedAvgDy = -hingeY;
      const clampRootY = Math.max(-H / 2 + 60, Math.min(H / 2 - 60, H / 2 + unifiedAvgDy));
      unifiedBodyClamp = new T.Vector3(-W / 2 + 20, clampRootY, D / 2 - 28);

      const bClamp = box(root, unifiedBodyClamp.x - 3, unifiedBodyClamp.y, unifiedBodyClamp.z, 12, 24, 16, 0x1e242a, 1.5, 0.15, 0.6);
      bClamp.userData.cable = true;
      const bStrap = box(root, unifiedBodyClamp.x + 3, unifiedBodyClamp.y, unifiedBodyClamp.z, 4, 20, 18, 0x94a3b8, 0.5, 0.65, 0.3);
      bStrap.userData.cable = true;

      const dClamp = box(bases[1], 26, unifiedAvgDy, -11, 14, 24, 12, 0x1e242a, 1.5, 0.15, 0.6);
      dClamp.userData.cable = true;
      for (let ty = -H * 0.35; ty <= H * 0.35; ty += 70) {
        const tie = box(bases[1], 26, -H / 2 + ty, -9, 10, 10, 5, 0x1e242a, 0.8);
        tie.userData.cable = true;
      }

      const scv = document.createElement("canvas");
      scv.width = 64;
      scv.height = 8;
      const sc = scv.getContext("2d");
      sc.fillStyle = "#181d22";
      sc.fillRect(0, 0, 64, 8);
      sc.fillStyle = "#3a444e";
      sc.fillRect(0, 0, 28, 8);
      const stex = new T.CanvasTexture(scv);
      stex.colorSpace = T.SRGBColorSpace;
      stex.wrapS = T.RepeatWrapping;
      stex.repeat.x = 18;
      const sleeveMesh = solid(root, new T.BufferGeometry(), 0, 0, 0, 0xffffff, 0.05, 0.55, { uniqueMat: true });
      sleeveMesh.material.map = stex;
      sleeveMesh.userData.cable = true;
      sleeveMesh.userData.noShadow = true;

      flexCables.push(() => {
        const dClampWorld = bases[1].localToWorld(new T.Vector3(26, unifiedAvgDy, -11));
        const bendX = Math.max(-W / 2 + 16, (unifiedBodyClamp.x + dClampWorld.x) * 0.5 + 10);
        const bendZ = Math.min(D / 2 + 2, (unifiedBodyClamp.z + dClampWorld.z) * 0.5 - 6);
        const innerBend = new T.Vector3(bendX, (unifiedBodyClamp.y + dClampWorld.y) * 0.5, bendZ);
        const sCurve = new T.CatmullRomCurve3([unifiedBodyClamp.clone(), innerBend, dClampWorld]);
        sleeveMesh.geometry.dispose();
        sleeveMesh.geometry = new T.TubeGeometry(sCurve, 22, 5.8, 8, false);
      });
    }

    const focusRoute = activeLineId ? nextRoutes.find((rt) => rt.l.id === activeLineId) : null;
    const hasFocusLine = Boolean(focusRoute);
    const focusWireNo = focusRoute?.l?.wireNo || null;
    const dense = nextRoutes.length > 80;
    const radialSegs = dense ? 5 : 7;
    const segMult = dense ? 4 : 7;
    const segCap = dense ? 40 : 64;
    const renderAllTags = showAllWireTags || nextRoutes.length <= 60;

    const makeTubeMesh = (parent, color, role, isMatch, dimmed, lengthHint = 100) => {
      const mat = new T.MeshStandardMaterial({
        color: role === "earth" ? 0xffffff : color,
        metalness: 0.05,
        roughness: 0.48,
      });
      if (role === "earth") {
        const tex = getSharedEarthTex().clone();
        tex.needsUpdate = true;
        tex.repeat.x = Math.max(1, lengthHint / 13);
        mat.map = tex;
      }
      if (isMatch) {
        mat.emissive = new T.Color(0xffb703);
        mat.emissiveIntensity = 0.85;
      } else if (dimmed) {
        mat.transparent = true;
        mat.opacity = 0.28;
      }
      const m = new T.Mesh(new T.BufferGeometry(), mat);
      m.userData.cable = true;
      m.userData.noShadow = true;
      m.castShadow = false;
      m.receiveShadow = false;
      parent.add(m);
      return m;
    };

    const staticWireSpecs = [];
    const mergedMeshes = [];

    nextRoutes.forEach((r, idx) => {
      if (!r.path) return;
      const itemA = byKey.get(r.l.a.key);
      const itemB = byKey.get(r.l.b.key);
      const b = groups.get(r.l.b.key);
      const isMatch = Boolean(activeLineId && r.l.id === activeLineId);
      const isSameNet = Boolean(!isMatch && focusWireNo && r.l.wireNo === focusWireNo);
      const dimmed = hasFocusLine && !isMatch && !isSameNet;

      let wireRadius = ["power", "redL", "l1", "l2", "l3"].includes(r.l.role) ? 2.0 : 1.35;
      if (isMatch) wireRadius *= 1.55;
      const layerZ = r.face === 1 ? -14 - (idx % 3) * 2 : 14 + (idx % 4) * 3.2;

      const doorTube = r.crossDoor ? makeTubeMesh(bases[1], r.color, r.l.role, isMatch, dimmed, r.length) : null;
      const flexTube = r.crossDoor ? makeTubeMesh(root, r.color, r.l.role, isMatch, dimmed, r.length) : null;
      const wireLbl = r.l.wireNo || "";
      const shouldTag = Boolean(wireLbl && (renderAllTags || isMatch || isSameNet));
      const tagA = shouldTag ? makeWireTag(wireLbl, r.color) : null;
      const tagB = shouldTag && !r.crossDoor ? makeWireTag(wireLbl, r.color) : null;
      if (tagA) bases[r.face].add(tagA);
      if (tagB) bases[r.face].add(tagB);

      staticWireSpecs.push({
        r,
        itemA,
        itemB,
        b,
        isMatch,
        dimmed,
        wireRadius,
        layerZ,
        doorTube,
        tagA,
        tagB,
      });

      if (r.crossDoor && flexTube) {
        const plateEnd = r.path[r.path.length - 1];
        const coreOffY = ((idx % 5) - 2) * 0.55;
        flexCables.push(() => {
          const pLocal = new T.Vector3(plateEnd[0], -plateEnd[1], layerZ + W * 0.14 * explosion);
          const dLocal = new T.Vector3(26, unifiedAvgDy, -11);
          const pWorld = bases[0].localToWorld(pLocal.clone());
          const dWorld = bases[1].localToWorld(dLocal.clone());
          const bPt = unifiedBodyClamp.clone().add(new T.Vector3(0, coreOffY, 0));
          const bendX = Math.max(-W / 2 + 16, (bPt.x + dWorld.x) * 0.5 + 10);
          const bendZ = Math.min(D / 2 + 2, (bPt.z + dWorld.z) * 0.5 - 6);
          const innerBend = new T.Vector3(bendX, (bPt.y + dWorld.y) * 0.5, bendZ);
          const curve = new T.CatmullRomCurve3([pWorld, bPt, innerBend, dWorld]);
          flexTube.geometry.dispose();
          flexTube.geometry = new T.TubeGeometry(curve, 22, wireRadius, radialSegs, false);
        });
      }
    });

    cables.push(() => {
      for (const mm of mergedMeshes) {
        mm.geometry?.dispose();
        if (mm.material && !mm.material.userData?.shared) {
          if (mm.material.map && !mm.material.map.userData?.shared) mm.material.map.dispose();
          mm.material.dispose();
        }
        mm.parent?.remove(mm);
      }
      mergedMeshes.length = 0;

      const buckets = new Map();
      const terminalZ = (g, ref) => {
        const obj = byKey.get(ref.key);
        const z = obj.pins[ref.i][4];
        return g.position.z - depth(obj) / 2 + (z > 0 ? z : depth(obj) + 2);
      };

      for (const sp of staticWireSpecs) {
        const { r, itemA, itemB, b, isMatch, dimmed, wireRadius, layerZ, doorTube, tagA, tagB } = sp;
        const pts = r.path.map(([x, y], i) => {
          let z = layerZ + W * 0.14 * explosion;
          if (i === 0) {
            const firstRef = r.crossDoor && itemA.face === 1 ? r.l.b : r.l.a;
            const firstG = groups.get(firstRef.key);
            z = terminalZ(firstG, firstRef);
          } else if (i === r.path.length - 1 && !r.crossDoor) {
            z = terminalZ(b, r.l.b);
          }
          return new T.Vector3(x, -y, z);
        });
        for (const reverse of [false, true]) {
          if (reverse) pts.reverse();
          const first = pts[0],
            dir = pts[1].clone().sub(first);
          dir.z = 0;
          const lead = first.clone().addScaledVector(dir, 0.5);
          const turn = pts[1].clone().addScaledVector(dir, -0.22);
          pts.splice(1, 0, lead, turn);
          if (reverse) pts.reverse();
        }
        const path = new T.CurvePath();
        let prev = pts[0];
        for (let i = 1; i < pts.length; i++) {
          const pt = pts[i],
            next = pts[i + 1];
          const len = prev.distanceTo(pt);
          if (len < 0.01) continue;
          const radius = next
            ? Math.min(3.5, len * 0.35, pt.distanceTo(next) * 0.35)
            : 0;
          if (radius < 0.01) {
            path.add(new T.LineCurve3(prev, pt));
            prev = pt;
            continue;
          }
          const before = pt.clone().lerp(prev, radius / len);
          const after = pt.clone().lerp(next, radius / pt.distanceTo(next));
          path.add(new T.LineCurve3(prev, before));
          path.add(new T.QuadraticBezierCurve3(before, pt, after));
          prev = after;
        }
        if (path.curves.length) {
          const tGeo = new T.TubeGeometry(
            path,
            Math.min(segCap, Math.max(10, pts.length * segMult)),
            wireRadius,
            radialSegs,
            false,
          );
          const bKey = `${r.face}|${r.color}|${r.l.role === "earth" ? 1 : 0}|${isMatch ? 1 : 0}|${dimmed ? 1 : 0}`;
          let bucket = buckets.get(bKey);
          if (!bucket) {
            bucket = { face: r.face, color: r.color, role: r.l.role, isMatch, dimmed, lengthHint: r.length, geos: [] };
            buckets.set(bKey, bucket);
          }
          bucket.geos.push(tGeo);
        }
        if (tagA && pts.length >= 2) {
          tagA.position.copy(pts[0]).lerp(pts[1], 0.55);
          tagA.position.z += 5;
        }
        if (tagB && pts.length >= 2) {
          tagB.position.copy(pts[pts.length - 1]).lerp(pts[pts.length - 2], 0.55);
          tagB.position.z += 5;
        }

        if (r.crossDoor && doorTube) {
          const doorIsA = itemA.face === 1;
          const doorItem = doorIsA ? itemA : itemB;
          const doorPinIdx = doorIsA ? r.l.a.i : r.l.b.i;
          const pin = doorItem.pins[doorPinIdx];
          const dx = doorItem.x + pin[1];
          const dy = -(doorItem.y + doorItem.h - pin[2]);
          const busY = dy - 18;
          const doorZ = -11;
          const rearContactZ = -Math.min(34, Math.max(18, depth(doorItem) * 0.56));
          const dPts =
            Array.isArray(r.doorPath) && r.doorPath.length >= 2
              ? [
                  ...r.doorPath.map(([px, py]) => new T.Vector3(px, -py, doorZ - 3)),
                  new T.Vector3(dx, dy - 6, rearContactZ),
                  new T.Vector3(dx, dy, rearContactZ),
                ]
              : [
                  new T.Vector3(26, dy, doorZ),
                  new T.Vector3(26, busY, doorZ),
                  new T.Vector3(dx, busY, doorZ),
                  new T.Vector3(dx, dy - 6, rearContactZ),
                  new T.Vector3(dx, dy, rearContactZ),
                ];
          const dCurve = new T.CurvePath();
          let prevD = dPts[0];
          for (let i = 1; i < dPts.length; i++) {
            const cur = dPts[i],
              nxt = dPts[i + 1];
            const len = prevD.distanceTo(cur);
            if (len < 0.01) continue;
            const rad = nxt ? Math.min(8, len * 0.4, cur.distanceTo(nxt) * 0.4) : 0;
            if (rad < 0.1) {
              dCurve.add(new T.LineCurve3(prevD, cur));
              prevD = cur;
            } else {
              const p1 = cur.clone().lerp(prevD, rad / len);
              const p2 = cur.clone().lerp(nxt, rad / cur.distanceTo(nxt));
              dCurve.add(new T.LineCurve3(prevD, p1));
              dCurve.add(new T.QuadraticBezierCurve3(p1, cur, p2));
              prevD = p2;
            }
          }
          doorTube.geometry.dispose();
          if (dCurve.curves.length)
            doorTube.geometry = new T.TubeGeometry(dCurve, 28, wireRadius, radialSegs, false);
        }
      }

      for (const bucket of buckets.values()) {
        if (!bucket.geos.length) continue;
        const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
        if (merged) {
          if (bucket.geos.length > 1) {
            for (const g of bucket.geos) g.dispose();
          }
          const mat = new T.MeshStandardMaterial({
            color: bucket.role === "earth" ? 0xffffff : bucket.color,
            metalness: 0.05,
            roughness: 0.48,
          });
          if (bucket.role === "earth") {
            const tex = getSharedEarthTex().clone();
            tex.needsUpdate = true;
            tex.repeat.x = Math.max(1, bucket.lengthHint / 13);
            mat.map = tex;
          }
          if (bucket.isMatch) {
            mat.emissive = new T.Color(0xffb703);
            mat.emissiveIntensity = 0.85;
          } else if (bucket.dimmed) {
            mat.transparent = true;
            mat.opacity = 0.28;
          }
          const mesh = new T.Mesh(merged, mat);
          mesh.userData.cable = true;
          mesh.userData.noShadow = true;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          bases[bucket.face].add(mesh);
          mergedMeshes.push(mesh);
        } else {
          for (const g of bucket.geos) {
            const m = makeTubeMesh(bases[bucket.face], bucket.color, bucket.role, bucket.isMatch, bucket.dimmed, bucket.lengthHint);
            m.geometry.dispose();
            m.geometry = g;
            mergedMeshes.push(m);
          }
        }
      }
    });
  }

  makeCables(routes);
  return {
    root,
    setCovers(v) {
      for (const c of ductCovers) c.visible = !!v;
    },
    sync(q, paths, id, lineId = null, nextShowTags = false) {
      if (
        JSON.stringify(q.accessories || {}) !== JSON.stringify(initial.accessories || {}) ||
        ["width", "height", "depth", "w", "h", "platePos", "plateOffsetMm"].some(
          (k) => q[k] !== initial[k],
        ) ||
        q.items.length !== current.items.length
      )
        return false;
      let posChanged = false;
      for (let i = 0; i < q.items.length; i++) {
        const x = q.items[i],
          y = current.items[i];
        if (x === y) continue;
        if (
          ["key", "model", "face", "w", "h", "d", "kind", "pins", "pic", "auxModule"].some(
            (k) => x[k] !== y[k],
          )
        )
          return false;
        if (x.x !== y.x || x.y !== y.y) posChanged = true;
      }
      current = q;
      setSelected(id);
      const cablesNeedRebuild =
        posChanged ||
        paths !== lastRoutes ||
        lineId !== activeLineId ||
        nextShowTags !== showAllWireTags;
      if (cablesNeedRebuild) {
        activeLineId = lineId;
        showAllWireTags = nextShowTags;
        makeCables(paths);
        explosion = -1;
      }
      return true;
    },
    pose(angle, e) {
      hinge.rotation.y = (-angle * Math.PI) / 180;
      if (rightHinge) rightHinge.rotation.y = (angle * Math.PI) / 180;
      if (explosion !== e) {
        explosion = e;
        offsets.forEach((f) => f(e));
        for (const o of current.items) {
          const g = groups.get(o.key);
          g.position.x = o.x + o.w / 2;
          g.position.y = -o.y - o.h / 2;
        }
        cables.forEach((f) => f());
      }
      root.updateMatrixWorld(true);
      flexCables.forEach((f) => f());
      if (updateDoorGround) updateDoorGround();
    },
    dispose() {
      disposed = true;
      clear(root);
      for (const m of matPool.values()) m.dispose();
      matPool.clear();
    },
  };
}

function viewer(el, pick) {
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    renderer = new T.WebGLRenderer({ antialias: false, alpha: true });
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = T.SRGBColorSpace;
  el.append(renderer.domElement);

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100000);
  const scene = new T.Scene(),
    controls = new OrbitControls(camera, renderer.domElement);
  controls.minZoom = 0.25;
  controls.maxZoom = 12;

  let envRT = null;
  try {
    const pmrem = new T.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.65;
    pmrem.dispose();
  } catch (envErr) {
    console.warn("RoomEnvironment skipped:", envErr);
  }

  scene.add(new T.HemisphereLight(0xffffff, 0xcdd4e0, 1.15));
  const sun = new T.DirectionalLight(0xfff9e9, 1.85);
  sun.position.set(400, 700, 900);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 1.2;
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  window.__PANELMIND_3D_INFO = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  });

  const rim = new T.DirectionalLight(0xe5f3ff, 1.05);
  rim.position.set(-400, 100, -100);
  scene.add(rim);

  let model,
    p,
    angle = 115,
    e = 0,
    target = 115,
    spread = 0,
    covers = false,
    frame,
    anim,
    view = "轴测";

  const draw = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
      });
  };

  function size() {
    if (!p || !el.clientWidth) return;
    const w = el.clientWidth,
      h = el.clientHeight,
      aspect = w / h;
    model.root.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const bounds = new T.Box3(),
      mat = new T.Matrix4(),
      tmp = new T.Box3();
    model.root.traverse((obj) => {
      if (!obj.isMesh || obj.isInstancedMesh) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      mat.multiplyMatrices(camera.matrixWorldInverse, obj.matrixWorld);
      bounds.union(tmp.copy(obj.geometry.boundingBox).applyMatrix4(mat));
    });
    const center = bounds.getCenter(new T.Vector3()),
      dim = bounds.getSize(new T.Vector3());
    const extent = Math.max(
      (dim.y * h) / Math.max(80, h - 120),
      (dim.x * 1.1) / aspect,
    );
    const delta = new T.Vector3(center.x, center.y, 0).applyQuaternion(
      camera.quaternion,
    );
    camera.position.add(delta);
    controls.target.add(delta);
    Object.assign(camera, {
      left: (-extent * aspect) / 2,
      right: (extent * aspect) / 2,
      top: extent / 2,
      bottom: -extent / 2,
    });
    camera.updateProjectionMatrix();
    if (
      renderer.domElement.clientWidth !== w ||
      renderer.domElement.clientHeight !== h
    )
      renderer.setSize(w, h);
    draw();
  }

  const obs = new ResizeObserver(() => {
    camera.zoom = 1;
    size();
  });
  obs.observe(el);
  controls.addEventListener("change", draw);

  function reset(v = "轴测") {
    view = v;
    camera.zoom = 1;
    camera.up.set(0, 1, 0);
    const pos = { 正面: [0, 0, 1], 侧面: [1, 0, 0], 俯视: [0, 1, 0.001] }[
      v
    ] || [0.36, 0.23, 1];
    camera.position
      .set(...pos)
      .normalize()
      .multiplyScalar(35000);
    controls.target.set(0, 0, 0);
    controls.update();
    size();
  }
  reset();

  let mouse;
  renderer.domElement.onpointerdown = (ev) => {
    mouse = [ev.clientX, ev.clientY];
  };
  renderer.domElement.onpointerup = (ev) => {
    if (!mouse || Math.hypot(ev.clientX - mouse[0], ev.clientY - mouse[1]) > 4)
      return;
    const rect = el.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      {
        x: ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        y: 1 - ((ev.clientY - rect.top) / rect.height) * 2,
      },
      camera,
    );
    let ob = ray.intersectObject(model.root)[0]?.object;
    while (ob && !ob.userData.id) ob = ob.parent;
    if (ob) pick(ob.userData.id);
  };

  function tick() {
    const smooth = (x, y) => (Math.abs(x - y) < 0.003 ? y : x + (y - x) * 0.18);
    const prevE = e;
    angle = smooth(angle, target);
    e = smooth(e, spread);
    model.pose(angle, e);
    if (e !== prevE) size();
    else draw();
    if (angle !== target || e !== spread) anim = requestAnimationFrame(tick);
  }

  return {
    load(project, routes, id, lineId = null, showAllWireTags = false) {
      p = project;
      if (model?.sync(project, routes, id, lineId, showAllWireTags)) {
        model.setCovers(covers);
        model.pose(angle, e);
        draw();
        return;
      }
      if (model) {
        scene.remove(model.root);
        model.dispose();
      }
      model = construct(p, routes, id, draw, covers, lineId, showAllWireTags);
      scene.add(model.root);
      const span = Math.max(p.width, p.height, p.depth) * 1.1;
      sun.position.set(0.45, 0.7, 1).multiplyScalar(span * 2);
      Object.assign(sun.shadow.camera, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 1,
        far: span * 6,
      });
      sun.shadow.camera.updateProjectionMatrix();
      model.root.traverse((n) => {
        if (n.isMesh) {
          const skipShadow = n.isInstancedMesh || n.userData.noShadow || n.userData.cable;
          n.receiveShadow = !skipShadow;
          n.castShadow = !skipShadow;
        }
      });
      model.pose(angle, e);
      size();
    },
    pose(a, b) {
      camera.zoom = 1;
      target = a;
      spread = b;
      cancelAnimationFrame(anim);
      tick();
    },
    setCovers(v) {
      covers = v;
      model?.setCovers(v);
      draw();
    },
    snapshot() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    },
    exportGlb(filename) {
      if (!model?.root) return;
      const exporter = new GLTFExporter();
      exporter.parse(
        model.root,
        (result) => {
          const blob =
            result instanceof ArrayBuffer
              ? new Blob([result], { type: "model/gltf-binary" })
              : new Blob([JSON.stringify(result)], { type: "model/gltf+json" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = filename || "cabinet.glb";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        },
        (err) => console.error("GLB export failed:", err),
        { binary: true },
      );
    },
    reset,
    dispose() {
      if (window.__PANELMIND_3D_INFO) delete window.__PANELMIND_3D_INFO;
      obs.disconnect();
      controls.dispose();
      cancelAnimationFrame(anim);
      cancelAnimationFrame(frame);
      model?.dispose();
      envRT?.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export default memo(function Cabinet({ p, routes, selected, selectedLineId, dragging, pick }) {
  const ref = useRef(),
    api = useRef(),
    fn = useRef();
  fn.current = pick;
  const [angle, door] = useState(115),
    [e, explode] = useState(0),
    [covers, setCovers] = useState(false),
    [showWireTags, setShowWireTags] = useState(false),
    [failed, fail] = useState("");
  const swingCollisions = useMemo(() => analyzeDoorSwingCollision(p).collisions, [p]);

  useEffect(() => {
    try {
      api.current = viewer(ref.current, (k) => fn.current(k));
    } catch (err) {
      console.error("3D init error:", err);
      fail(err?.message || "WebGL 初始化失败");
    }
    return () => api.current?.dispose();
  }, []);

  const lastPreview = useRef(0);
  useEffect(() => {
    // Limit cable rebuilds during pointer moves. Always commit the release immediately.
    const render = () => {
      lastPreview.current = performance.now();
      api.current?.load(p, routes, selected, selectedLineId, showWireTags);
    };
    const delay = dragging ? lastPreview.current + 50 - performance.now() : 0;
    if (delay <= 0) {
      render();
      return;
    }
    const timer = setTimeout(render, delay);
    return () => clearTimeout(timer);
  }, [p, routes, selected, selectedLineId, showWireTags, dragging]);

  useEffect(() => api.current?.pose(angle, e), [angle, e]);
  useEffect(() => api.current?.setCovers(covers), [covers]);

  return (
    <div className="three">
      <div ref={ref} className="gl" />
      {failed && (
        <p style={{ padding: 16 }}>
          3D 初始化失败（{failed}）。如确认使用 Chrome，请检查设置「使用图形加速功能（硬件加速）」是否开启并重启浏览器。
        </p>
      )}
      {swingCollisions.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            zIndex: 8,
            background: "rgba(254, 242, 242, 0.94)",
            border: "1px solid #f87171",
            color: "#991b1b",
            borderRadius: 6,
            padding: "5px 10px",
            fontSize: 12,
            fontWeight: 600,
            maxWidth: 360,
          }}
          title={swingCollisions.map((c) => c.message).join("\n")}
        >
          ⚠ 关门扫掠干涉 {swingCollisions.length} 处：{swingCollisions[0].doorTag} ↔ {swingCollisions[0].plateTag} ({swingCollisions[0].angleDeg}°)
        </div>
      )}
      <div className="views">
        {["轴测", "正面", "侧面", "俯视"].map((v) => (
          <button key={v} onClick={() => api.current?.reset(v)}>
            {v}
          </button>
        ))}
        <button
          title="导出高清 3D 效果图 PNG"
          onClick={() => {
            const url = api.current?.snapshot();
            if (!url) return;
            const a = document.createElement("a");
            a.href = url;
            a.download = `${p.name}_3D效果图.png`;
            a.click();
          }}
        >
          导出3D图
        </button>
        <button
          title="导出标准三维总装模型 (.glb，可直接用 Blender / 机械 CAD 打开)"
          onClick={() => api.current?.exportGlb(`${p.name || "cabinet"}_三维总装.glb`)}
        >
          导出 3D (.glb)
        </button>
      </div>
      <div className="motion">
        <button onClick={() => door(angle ? 0 : 115)}>
          {angle ? "关门" : "开门"}
        </button>
        <input
          aria-label="开门角度"
          type="range"
          min="0"
          max="165"
          value={angle}
          onChange={(ev) => door(+ev.target.value)}
        />
        {angle}°
        <button
          className={e ? "active" : ""}
          onClick={() => explode(e ? 0 : 1)}
        >
          {e ? "合拢" : "爆炸视图"}
        </button>
        <input
          aria-label="爆炸距离"
          type="range"
          step=".01"
          min="0"
          max="1"
          value={e}
          onChange={(ev) => explode(+ev.target.value)}
        />
        <button
          className={covers ? "active" : ""}
          onClick={() => setCovers(!covers)}
          title="显示或隐藏线槽盖板"
        >
          {covers ? "槽盖合" : "槽盖开"}
        </button>
        <button
          className={showWireTags ? "active" : ""}
          onClick={() => setShowWireTags(!showWireTags)}
          title="密集线束默认仅显示选中回路线号以保持流畅，点击可强制显示全柜 3D 线号牌"
        >
          3D线号
        </button>
      </div>
    </div>
  );
});

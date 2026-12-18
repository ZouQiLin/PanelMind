const fs = require("fs");
const path = require("path");

function computeBounds(vertices) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = vertices[i + a];
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  return { min, max };
}

function parseBinaryStl(buf) {
  const triCount = buf.readUInt32LE(80);
  if (84 + triCount * 50 > buf.length) return null;
  const vertices = [];
  const indices = [];
  let vi = 0;
  for (let t = 0; t < triCount; t++) {
    const off = 84 + t * 50 + 12;
    for (let k = 0; k < 3; k++) {
      vertices.push(
        buf.readFloatLE(off + k * 12),
        buf.readFloatLE(off + k * 12 + 4),
        buf.readFloatLE(off + k * 12 + 8),
      );
      indices.push(vi++);
    }
  }
  return { vertices, indices };
}

function parseAsciiStl(text) {
  const vertices = [];
  const indices = [];
  const rx = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
  let m;
  let vi = 0;
  while ((m = rx.exec(text)) !== null) {
    vertices.push(parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]));
    indices.push(vi++);
  }
  if (!vertices.length || vertices.length % 9 !== 0) {
    throw new Error("Invalid ASCII STL geometry");
  }
  return { vertices, indices };
}

function parseStl(buf) {
  const head = buf.subarray(0, Math.min(256, buf.length)).toString("utf8");
  if (/^\s*solid\b/i.test(head) && /facet\s+normal/i.test(buf.toString("utf8", 0, Math.min(4096, buf.length)))) {
    return parseAsciiStl(buf.toString("utf8"));
  }
  const bin = buf.length >= 84 ? parseBinaryStl(buf) : null;
  if (bin && bin.vertices.length) return bin;
  return parseAsciiStl(buf.toString("utf8"));
}

function parseObj(text) {
  const pos = [];
  const vertices = [];
  const indices = [];
  const vertMap = new Map();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === "v" && parts.length >= 4) {
      pos.push([parseFloat(parts[1]), parseFloat(parts[2]), parseFloat(parts[3])]);
    } else if (parts[0] === "f" && parts.length >= 4) {
      const faceIdx = [];
      for (let i = 1; i < parts.length; i++) {
        const idxStr = parts[i].split("/")[0];
        let pIdx = parseInt(idxStr, 10);
        if (Number.isNaN(pIdx)) continue;
        pIdx = pIdx < 0 ? pos.length + pIdx : pIdx - 1;
        if (pIdx < 0 || pIdx >= pos.length) continue;
        if (!vertMap.has(pIdx)) {
          vertMap.set(pIdx, vertices.length / 3);
          vertices.push(pos[pIdx][0], pos[pIdx][1], pos[pIdx][2]);
        }
        faceIdx.push(vertMap.get(pIdx));
      }
      for (let i = 1; i + 1 < faceIdx.length; i++) {
        indices.push(faceIdx[0], faceIdx[i], faceIdx[i + 1]);
      }
    }
  }
  if (!vertices.length || !indices.length) throw new Error("Invalid OBJ geometry");
  return { vertices, indices };
}

async function parseWithOcct(buf, ext) {
  const occt = await require("occt-import-js")();
  const params = {
    linearDeflectionType: "absolute_value",
    linearDeflection: 0.2,
    angularDeflection: 0.65,
  };
  let res;
  if (ext === ".step" || ext === ".stp") {
    res = occt.ReadStepFile(buf, params);
  } else if (ext === ".iges" || ext === ".igs") {
    res = occt.ReadIgesFile(buf, params);
  } else if (ext === ".brep") {
    res = occt.ReadBrepFile(buf, params);
  } else {
    throw new Error("Unsupported OCCT extension: " + ext);
  }
  if (!res || !res.success) throw new Error("CAD file decode failed");
  const vertices = [];
  const indices = [];
  for (const m of res.meshes || []) {
    const offset = vertices.length / 3;
    const arr = m.attributes?.position?.array;
    const idx = m.index?.array;
    if (!arr || !idx) continue;
    for (let i = 0; i < arr.length; i++) vertices.push(arr[i]);
    for (let i = 0; i < idx.length; i++) indices.push(idx[i] + offset);
  }
  return { vertices, indices };
}

async function main() {
  const [, , inPath, outPath] = process.argv;
  if (!inPath || !outPath) {
    console.error("Usage: node scripts/import_3d.cjs <input> <output.js>");
    process.exit(1);
  }
  const ext = path.extname(inPath).toLowerCase();
  const buf = fs.readFileSync(inPath);

  let mesh;
  if (ext === ".stl") mesh = parseStl(buf);
  else if (ext === ".obj") mesh = parseObj(buf.toString("utf8"));
  else mesh = await parseWithOcct(buf, ext);

  if (!mesh.vertices.length || !mesh.indices.length) {
    throw new Error("Empty 3D mesh");
  }

  const { min, max } = computeBounds(mesh.vertices);
  const dims = max.map((x, i) => +Math.max(0.1, x - min[i]).toFixed(2));
  const pack = (a) => Buffer.from(a.buffer).toString("base64");
  const quantized = new Uint16Array(
    mesh.vertices.map((x, i) =>
      Math.round(((x - min[i % 3]) * 65535) / (max[i % 3] - min[i % 3] || 1)),
    ),
  );

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    "export default " + JSON.stringify([pack(quantized), pack(new Uint32Array(mesh.indices))]),
  );

  console.log(JSON.stringify({ dims, triangles: Math.floor(mesh.indices.length / 3) }));
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exit(1);
});

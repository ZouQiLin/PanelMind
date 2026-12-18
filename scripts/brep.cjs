const fs = require("fs");
require("occt-import-js")().then((occt) => {
  const r = occt[process.argv[3]==="step"?"ReadStepFile":"ReadBrepFile"](fs.readFileSync(0), {
    linearDeflectionType: "absolute_value",
    linearDeflection: 0.15,
    angularDeflection: 0.65,
  });
  if (!r.success) throw Error("brep");
  const vertices = [],
    indices = [],
    min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const m of r.meshes) {
    const offset = vertices.length / 3;
    for (const v of m.index.array) indices.push(v + offset);
    m.attributes.position.array.forEach((v, i) => {
      let a = i % 3;
      min[a] = Math.min(min[a], v);
      max[a] = Math.max(max[a], v);
      vertices.push(v);
    });
  }
  console.log(process.argv[2], indices.length / 3, min, max);
  if (!vertices.length) throw Error("empty");
  const dims=max.map((x,i)=>+(x-min[i]).toFixed(2)); if(process.argv[3]==="step")fs.writeFileSync(process.argv[2]+".dims",JSON.stringify(dims));
  const pack = (a) => Buffer.from(a.buffer).toString("base64");
  const v = new Uint16Array(
    vertices.map((x, i) =>
      Math.round(((x - min[i % 3]) * 65535) / (max[i % 3] - min[i % 3] || 1)),
    ),
  );
  fs.writeFileSync(
    process.argv[2],
    "export default " +
      JSON.stringify([pack(v), pack(new Uint32Array(indices))]),
  );
});

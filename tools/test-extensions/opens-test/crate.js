// A small test model for the hand test of actions on a clicked part (REDcode issue #57): a crate of two parts, each one
// material, named as EDGEfab names a prop's parts (<prop>_<part>): crate_body, a box on the ground, and crate_lid, a
// thinner box on it. Built here so the test needs no game and no file of its own. No VS Code imports, so
// scripts/unit.mjs can check it.

/** A box's 24 vertices (4 per side, each side with its own normal) and 36 indices, centred on [cx, cy, cz]. */
function box([sx, sy, sz], [cx, cy, cz]) {
  const h = [sx / 2, sy / 2, sz / 2];
  // Each side: its normal axis and sign, then the two axes across it, in an order that winds outward.
  const sides = [
    [0, 1, 1, 2], [0, -1, 2, 1],
    [1, 1, 2, 0], [1, -1, 0, 2],
    [2, 1, 0, 1], [2, -1, 1, 0],
  ];
  const positions = [];
  const normals = [];
  const indices = [];
  for (const [axis, sign, u, v] of sides) {
    const base = positions.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0];
      p[axis] = sign * h[axis];
      p[u] = a * h[u];
      p[v] = b * h[v];
      positions.push(p[0] + cx, p[1] + cy, p[2] + cz);
      const n = [0, 0, 0];
      n[axis] = sign;
      normals.push(...n);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions, normals, indices };
}

/** The crate as a GLB's bytes. */
function crateGlb() {
  const parts = [
    { name: "crate_body", colour: [0.55, 0.36, 0.18, 1], ...box([1, 0.8, 0.6], [0, 0.4, 0]) },
    { name: "crate_lid", colour: [0.1, 0.75, 0.8, 1], ...box([1.04, 0.1, 0.64], [0, 0.85, 0]) },
  ];
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const view = (bytes, target) => {
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes);
    offset += bytes.length;
    // Every view starts on a 4-byte boundary.
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      offset += pad;
    }
    return bufferViews.length - 1;
  };
  const meshes = parts.map((p) => {
    const pos = Buffer.from(new Float32Array(p.positions).buffer);
    const nor = Buffer.from(new Float32Array(p.normals).buffer);
    const ind = Buffer.from(new Uint16Array(p.indices).buffer);
    const min = [0, 1, 2].map((i) => Math.min(...p.positions.filter((_, j) => j % 3 === i)));
    const max = [0, 1, 2].map((i) => Math.max(...p.positions.filter((_, j) => j % 3 === i)));
    accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count: p.positions.length / 3, type: "VEC3", min, max });
    const position = accessors.length - 1;
    accessors.push({ bufferView: view(nor, 34962), componentType: 5126, count: p.normals.length / 3, type: "VEC3" });
    const normal = accessors.length - 1;
    accessors.push({ bufferView: view(ind, 34963), componentType: 5123, count: p.indices.length, type: "SCALAR" });
    const index = accessors.length - 1;
    return { name: p.name, primitives: [{ attributes: { POSITION: position, NORMAL: normal }, indices: index, material: parts.indexOf(p) }] };
  });
  const bin = Buffer.concat(chunks);
  const json = {
    asset: { version: "2.0", generator: "REDcode Opens Test" },
    scene: 0,
    scenes: [{ name: "crate", nodes: parts.map((_, i) => i) }],
    nodes: parts.map((p, i) => ({ name: p.name, mesh: i })),
    meshes,
    materials: parts.map((p) => ({ name: p.name, pbrMetallicRoughness: { baseColorFactor: p.colour, metallicFactor: 0, roughnessFactor: 0.8 } })),
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };
  let text = Buffer.from(JSON.stringify(json), "utf8");
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // glTF
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const chunk = (type, data) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(data.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, data]);
  };
  return Buffer.concat([header, chunk(0x4e4f534a, text), chunk(0x004e4942, bin)]);
}

module.exports = { crateGlb };

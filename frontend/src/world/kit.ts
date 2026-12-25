import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Rot = [number, number, number];
const one = new Vector3(1, 1, 1);

/** Collects painted primitives and bakes them into one flat-shaded mesh, so a whole building is a single draw call. */
export class Kit {
  private parts: BufferGeometry[] = [];

  add(geo: BufferGeometry, color: string | number, x = 0, y = 0, z = 0, rot: Rot = [0, 0, 0], scale: Vector3 = one): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(...rot)), scale));
    g.computeVertexNormals(); // non-indexed, so every face keeps its own normal
    const c = new Color(color), n = g.getAttribute("position").count, data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { data[i * 3] = c.r; data[i * 3 + 1] = c.g; data[i * 3 + 2] = c.b; }
    g.setAttribute("color", new BufferAttribute(data, 3));
    this.parts.push(g);
    return this;
  }
  /** Boxes and cylinders sit on `y`, which is their underside. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string | number, ry = 0) { return this.add(new BoxGeometry(w, h, d), color, x, y + h / 2, z, [0, ry, 0]); }
  cyl(top: number, bottom: number, h: number, x: number, y: number, z: number, color: string | number, seg = 12, rot: Rot = [0, 0, 0]) { return this.add(new CylinderGeometry(top, bottom, h, seg), color, x, y + h / 2, z, rot); }
  cone(r: number, h: number, x: number, y: number, z: number, color: string | number, seg = 8, ry = 0) { return this.add(new ConeGeometry(r, h, seg), color, x, y + h / 2, z, [0, ry, 0]); }
  ball(r: number, x: number, y: number, z: number, color: string | number, detail = 1, squash = 1) { return this.add(new IcosahedronGeometry(r, detail), color, x, y, z, [0, 0, 0], new Vector3(1, squash, 1)); }
  dome(r: number, x: number, y: number, z: number, color: string | number, seg = 14) { return this.add(new SphereGeometry(r, seg, 7, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z); }
  ring(r: number, tube: number, x: number, y: number, z: number, color: string | number, rot: Rot = [0, 0, 0], seg = 28) { return this.add(new TorusGeometry(r, tube, 6, seg), color, x, y, z, rot); }
  /** Pitched roof: a triangular prism running along x. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, color: string | number, ry = 0) {
    const X = w / 2, Z = d / 2, A = [-X, 0, -Z], B = [X, 0, -Z], C = [X, 0, Z], D = [-X, 0, Z], E = [-X, h, 0], F = [X, h, 0];
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([D, C, F, D, F, E, B, A, E, B, E, F, A, D, E, C, B, F, A, B, C, A, C, D].flat()), 3));
    return this.add(g, color, x, y, z, [0, ry, 0]);
  }
  get empty() { return !this.parts.length; }
  bake(): BufferGeometry { const g = mergeGeometries(this.parts, false); this.parts.forEach((p) => p.dispose()); this.parts = []; return g; }
}

/** Small seeded random generator: the city is the same city on every visit. */
export function seeded(seed: number) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

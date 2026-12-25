import { Kit } from "./kit";

/* The city's paint box. Walls stay warm and pale so the brand red, coral and amber read as accents. */
const C = { cream: "#fff1dd", blush: "#ffd2bd", coral: "#ff8a63", red: "#d8322c", wine: "#6d1a33", plum: "#3f1027", amber: "#ffbf4d", stone: "#e9d9d2", grey: "#b9a7ad", white: "#ffffff", teal: "#2f9c95", sky: "#7cc3ee", wood: "#a9653f", leaf: "#4fa36a", sand: "#f7dca6", dark: "#33202a" };

/** Everything a landmark is made of: painted solids, windows that light up at night, and named moving parts. */
export interface Built { solid: Kit; glass: Kit; moving: Record<string, { kit: Kit; at: [number, number, number] }> }
type Maker = (b: Built) => void;

function windows(g: Kit, w: number, d: number, y0: number, floors: number, cols: number, step = 1.15, size: [number, number] = [0.42, 0.62], x = 0, z = 0) {
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
    const u = (i - (cols - 1) / 2), y = y0 + f * step;
    g.box(size[0], size[1], 0.06, x + u * (w / cols), y, z + d / 2 + 0.02, C.white).box(size[0], size[1], 0.06, x + u * (w / cols), y, z - d / 2 - 0.02, C.white);
    g.box(0.06, size[1], size[0], x + w / 2 + 0.02, y, z + u * (d / cols), C.white).box(0.06, size[1], size[0], x - w / 2 - 0.02, y, z + u * (d / cols), C.white);
  }
}
const palm = (s: Kit, x: number, z: number, h = 3.4) => {
  s.cyl(0.1, 0.18, h, x, 0, z, C.wood, 6, [0.08, 0, 0.1]);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; s.box(1.5, 0.07, 0.42, x + Math.cos(a) * 0.72 - 0.16, h - 0.12, z - Math.sin(a) * 0.72 + 0.12, i % 2 ? "#3f9a63" : "#58b374", a); }
};

export const BUILDINGS: Record<string, Maker> = {
  // The tower's own windows are placed by the engine: one per person.
  "/employees": ({ solid: s }) => {
    s.box(8.4, 0.5, 8.4, 0, 0, 0, C.stone).box(6.6, 1.7, 6.6, 0, 0.5, 0, C.wine).box(5.2, 15.4, 5.2, 0, 2.2, 0, C.red);
    s.box(5.6, 0.35, 5.6, 0, 17.6, 0, C.plum).box(3.2, 1.2, 3.2, 0, 17.9, 0, C.wine).cyl(0.07, 0.12, 3, 0, 19.1, 0, C.plum, 6);
    s.box(2, 1.3, 0.3, 0, 0.5, 3.35, C.amber);
  },
  "/attendance": ({ solid: s, glass: g }) => {
    s.box(5.2, 0.5, 5.2, 0, 0, 0, C.stone).box(3.6, 9, 3.6, 0, 0.5, 0, C.cream).box(4.2, 0.4, 4.2, 0, 9.3, 0, C.coral);
    s.box(4, 3.8, 4, 0, 9.7, 0, C.cream).box(4.5, 0.4, 4.5, 0, 13.5, 0, C.coral).cone(3.1, 3.3, 0, 13.9, 0, C.wine, 4, Math.PI / 4).ball(0.28, 0, 17.4, 0, C.amber);
    for (const r of [0, 1, 2, 3]) { const a = r * Math.PI / 2; s.cyl(1.62, 1.62, 0.16, Math.sin(a) * 2.04, 11.52, Math.cos(a) * 2.04, C.plum, 28, [Math.PI / 2, 0, -a]); g.cyl(1.42, 1.42, 0.18, Math.sin(a) * 2.08, 11.51, Math.cos(a) * 2.08, C.white, 28, [Math.PI / 2, 0, -a]); }
    windows(g, 3.6, 3.6, 2.6, 4, 2, 1.6, [0.5, 0.95]); s.box(1.2, 1.7, 0.2, 0, 0.5, 1.8, C.wine);
  },
  "/admin": ({ solid: s, glass: g }) => {
    s.box(9, 0.5, 6, 0, 0, 0, C.stone).box(8, 3, 4.6, 0, 0.5, -0.3, C.cream).box(8.4, 0.4, 5.2, 0, 3.5, -0.1, C.stone);
    for (let i = 0; i < 6; i++) s.cyl(0.2, 0.24, 3, -2.9 + i * 1.16, 0.5, 2.35, C.white, 10);
    s.cyl(1.9, 1.9, 1.3, 0, 3.9, -0.3, C.cream, 16).dome(1.95, 0, 5.2, -0.3, C.teal).cyl(0.05, 0.05, 1.8, 0, 7.1, -0.3, C.plum, 5).box(1, 0.6, 0.05, 0.5, 8.2, -0.3, C.red);
    windows(g, 8, 4.6, 1.3, 1, 6, 1, [0.55, 1.3], 0, -0.3);
  },
  // A bar chart you can walk around.
  "/reports": ({ solid: s, glass: g }) => {
    s.box(9, 0.4, 4.2, 0, 0, 0, C.stone);
    [4.2, 6.4, 5.4, 9.2, 13.4].forEach((h, i) => { const x = -3.4 + i * 1.7; s.box(1.4, h, 2.4, x, 0.4, 0, [C.blush, C.coral, C.amber, C.red, C.wine][i]!); windows(g, 1.4, 2.4, 1.1, Math.floor((h - 1) / 1.1), 2, 1.1, [0.34, 0.55], x); });
  },
  "/payroll": ({ solid: s, glass: g, moving }) => {
    s.box(8, 0.4, 6.4, 0, 0, 0, C.stone).box(7.2, 0.4, 5.6, 0, 0.4, 0, C.white).box(6, 3.2, 4, 0, 0.8, -0.4, C.blush);
    for (let i = 0; i < 5; i++) s.cyl(0.26, 0.3, 3.2, -2.6 + i * 1.3, 0.8, 2.1, C.white, 12);
    s.box(6.8, 0.5, 5.2, 0, 4, 0, C.white).gable(6.8, 1.7, 5.2, 0, 4.5, 0, C.coral, Math.PI / 2); g.box(1.1, 2, 0.1, 0, 0.8, 1.65, C.white);
    moving.coin = { kit: new Kit().cyl(0.95, 0.95, 0.24, 0, -0.12, 0, C.amber, 24, [Math.PI / 2, 0, 0]).box(0.24, 1, 0.32, 0, -0.5, 0, C.white), at: [0, 7.6, 0] };
  },
  "/documents": ({ solid: s, glass: g }) => {
    s.box(7.6, 0.4, 5.6, 0, 0, 0, C.stone).box(6.6, 3.4, 4.4, 0, 0.4, 0, C.teal).box(7, 0.35, 4.8, 0, 3.8, 0, C.cream);
    ["#d8322c", "#ffbf4d", "#fff1dd", "#6d1a33", "#ff8a63", "#7cc3ee"].forEach((c, i) => s.box(0.72, 2 + (i % 3) * 0.4, 1.7, -2 + i * 0.8, 4.15, 0, c)); // books on the roof
    windows(g, 6.6, 4.4, 1.2, 1, 5, 1, [0.7, 1.7]);
  },
  "/meetings": ({ solid: s, glass: g }) => {
    for (let r = 0; r < 4; r++) for (let i = 0; i <= 12; i++) { const a = Math.PI * 0.94 + (i / 12) * Math.PI * 1.12, R = 2.6 + r * 0.8; s.box(R * 0.52, 0.5 + r * 0.55, 0.78, Math.cos(a) * R, 0, Math.sin(a) * R, r % 2 ? C.blush : C.cream, -a + Math.PI / 2); }
    s.cyl(2, 2.2, 0.45, 0, 0, 0.5, C.wine, 24); g.cyl(1.7, 1.7, 0.06, 0, 0.44, 0.5, C.white, 24);
    s.box(0.12, 1, 0.12, 0, 0.45, 0.5, C.plum).ball(0.16, 0, 1.5, 0.5, C.amber);
  },
  "/projects": ({ solid: s, moving }) => {
    s.box(9, 0.3, 7, 0, 0, 0, C.sand);
    for (const x of [-3.2, -0.9, 1.4]) for (const z of [-2, 0, 2]) s.box(0.22, 6.6, 0.22, x, 0.3, z, C.coral);
    for (let f = 0; f < 4; f++) s.box(5, 0.22, 4.6, -0.9, 0.3 + f * 2.1, 0, f === 3 ? C.grey : C.stone);
    s.box(2.2, 1.9, 0.12, -2, 0.5, 2.1, C.cream).box(1.4, 0.8, 1, 3.4, 0.3, 2.2, C.wood).box(1, 0.6, 0.8, 3.3, 1.1, 2.2, C.coral);
    for (let i = 0; i < 12; i++) s.box(0.5, 0.1, 0.5, 3.4, 0.6 + i, -1.6, C.amber, i * 0.78);
    s.box(0.34, 12.6, 0.34, 3.4, 0.3, -1.6, C.amber);
    moving.crane = { kit: new Kit().box(9, 0.34, 0.34, -2.4, 0, 0, C.amber).box(1.2, 0.9, 0.9, 1.9, -0.5, 0, C.plum).box(0.8, 0.9, 0.8, 0, -0.9, 0, C.red).box(0.05, 4.4, 0.05, -5.4, -4.4, 0, C.dark).box(1, 0.7, 1, -5.4, -5.1, 0, C.wood).box(0.08, 1.6, 0.08, 0, 0.3, 0, C.amber), at: [3.4, 13, -1.6] };
  },
  "/messages": ({ solid: s, glass: g, moving }) => {
    s.box(6, 0.4, 4.8, 0, 0, 0, C.stone).box(5, 3, 3.8, 0, 0.4, 0, C.sky).gable(5.6, 1.7, 4.4, 0, 3.4, 0, C.red);
    s.box(1.1, 1.9, 0.12, 0, 0.4, 1.92, C.wine).box(0.9, 1.4, 0.8, 3, 0.4, 1.9, C.red).cyl(0.4, 0.4, 0.8, 3, 1.4, 1.9, C.red, 12, [Math.PI / 2, 0, 0]);
    windows(g, 5, 3.8, 1.5, 1, 3, 1, [0.7, 0.9]);
    moving.envelope = { kit: new Kit().box(1.9, 1.2, 0.12, 0, -0.6, 0, C.white).box(1.12, 0.1, 0.16, -0.42, 0.12, 0.02, C.coral).add(new Kit().box(1.12, 0.1, 0.16, 0, 0, 0, C.coral).bake(), C.coral, 0.42, 0.17, 0.02), at: [0, 7, 0] };
  },
  "/announcements": ({ solid: s, glass: g }) => {
    s.box(0.4, 4, 0.4, -2.2, 0, 0, C.plum).box(0.4, 4, 0.4, 2.2, 0, 0, C.plum).box(6.8, 4, 0.5, 0, 3, 0, C.plum);
    s.box(6.2, 3.4, 0.1, 0, 3.3, 0.28, C.red).cone(0.9, 1.5, 0.75, 4.25, 0.5, C.white, 14).box(0.6, 0.5, 0.2, 0.75, 4, 0.4, C.white);
    for (const [y, w] of [[5.7, 2], [5, 2.4], [4.3, 1.7]] as const) s.box(w, 0.28, 0.06, -1.6, y, 0.36, C.cream);
    for (let i = 0; i < 11; i++) g.ball(0.13, -3 + i * 0.6, 7.05, 0.3, C.white, 0).ball(0.13, -3 + i * 0.6, 2.95, 0.3, C.white, 0);
  },
  "/ai": ({ solid: s, moving }) => {
    s.cyl(4.2, 4.5, 0.6, 0, 0, 0, C.wine, 24).ring(4, 0.16, 0, 0.7, 0, C.amber, [Math.PI / 2, 0, 0], 36);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; s.add(new Kit().ring(3.8, 0.07, 0, 0, 0, C.cream, [0, 0, 0], 40).bake(), C.cream, 0, 0.6, 0, [0, a, 0]); }
    s.cyl(0.7, 1, 1, 0, 0.6, 0, C.plum, 12);
    moving.core = { kit: new Kit().ball(1.15, 0, 0, 0, C.amber, 1), at: [0, 3, 0] };
    moving.halo = { kit: new Kit().ring(1.9, 0.08, 0, 0, 0, C.coral, [0.5, 0, 0], 40).ring(2.35, 0.06, 0, 0, 0, C.white, [-0.7, 0.4, 0], 40), at: [0, 3, 0] };
  },
  "/work": ({ solid: s, glass: g }) => {
    s.box(8, 0.3, 6, 0, 0, 0, C.stone).box(7, 2.8, 4.6, 0, 0.3, 0, C.coral);
    for (let i = 0; i < 4; i++) { s.box(1.7, 0.2, 4.6, -2.6 + i * 1.74, 3.1, 0, C.wine).box(0.16, 1.3, 4.6, -3.4 + i * 1.74, 3.1, 0, C.wine).add(new Kit().box(2.1, 0.14, 4.6, 0, 0, 0, C.wine).bake(), C.wine, -2.58 + i * 1.74, 3.72, 0, [0, 0, -0.66]); }
    s.cyl(0.4, 0.55, 6.6, 3, 0.3, -1.4, C.cream, 12).cyl(0.42, 0.42, 0.6, 3, 5.8, -1.4, C.red, 12).cyl(0.36, 0.5, 5.2, 1.8, 0.3, -1.6, C.cream, 12);
    windows(g, 7, 4.6, 1.2, 1, 6, 1, [0.7, 0.9]);
  },
  "/operations": ({ solid: s, moving }) => {
    s.box(9, 0.5, 8, 0, 0, 0, C.stone).box(3, 0.4, 7, 0.4, -0.2, 7, C.wood);
    const cs = [C.red, C.amber, C.teal, C.sky, C.coral, C.wine, C.cream];
    [[-2.8, 0, -2], [-2.8, 1.1, -2], [-2.8, 2.2, -2], [0, 0, -2.2], [0, 1.1, -2.2], [-2.8, 0, 0], [-2.8, 1.1, 0], [0, 0, 0.1], [2.8, 0, -2.4]].forEach(([x, y, z], i) => s.box(2.5, 1.06, 1.1, x!, 0.5 + y!, z!, cs[i % cs.length]!));
    for (const x of [1.8, 4.2]) for (const z of [1.4, 3.6]) s.box(0.26, 6.4, 0.26, x, 0.5, z, C.red);
    s.box(2.9, 0.3, 2.7, 3, 6.9, 2.5, C.red);
    moving.gantry = { kit: new Kit().box(0.4, 0.4, 9, 0, 0, 2, C.red).box(0.05, 2.6, 0.05, 0, -2.6, 4.4, C.dark).box(2, 0.9, 0.9, 0, -3.5, 4.4, C.amber), at: [3, 7.3, 2.5] };
  },
  "/corrections": ({ solid: s, glass: g, moving }) => {
    s.box(7, 0.3, 5.4, 0, 0, 0, C.grey).box(6, 2.8, 4, 0, 0.3, -0.3, C.cream).box(6.4, 0.4, 4.4, 0, 3.1, -0.3, C.red);
    s.box(1.9, 2, 0.12, -1.4, 0.3, 1.72, C.plum); g.box(1.6, 1.1, 0.1, 1.5, 1.2, 1.74, C.white);
    s.box(1.7, 0.5, 0.9, -1.4, 0.55, 2.5, C.amber).box(0.9, 0.42, 0.8, -1.4, 1.05, 2.5, C.sky);
    moving.gear = { kit: (() => { const k = new Kit().ring(0.8, 0.24, 0, 0, 0, C.amber, [0, 0, 0], 20); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; k.add(new Kit().box(0.36, 0.44, 0.4, 0, -0.22, 0, C.amber).bake(), C.amber, Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0, [0, 0, a]); } return k; })(), at: [0, 4.9, 0] };
  },
  "/performance": ({ solid: s }) => {
    s.cone(8.4, 11.5, 0, -0.4, 0, "#8d6a7c", 7, 0.3).cone(5.6, 6.6, 5, -0.4, 2.6, "#7c5a6d", 6, 0.8).cone(5, 5.4, -4.6, -0.4, 3, "#9a7889", 6, 0.1);
    s.cone(3.35, 4.6, 0, 6.52, 0, C.white, 7, 0.3).cone(1.7, 2.05, 5, 4.17, 2.6, C.white, 6, 0.8);
    s.cyl(0.07, 0.07, 3.2, 0, 10.8, 0, C.plum, 6).box(1.9, 1.1, 0.08, 0.95, 12.8, 0, C.red);
    for (let i = 0; i < 9; i++) { const a = 0.4 + i * 0.36, r = 7.4 - i * 0.62; s.ball(0.22, Math.sin(a) * r, 1 + i * 1.02, Math.cos(a) * r, C.amber, 0); }
  },
  "/work-from-home": ({ solid: s, glass: g }) => {
    s.ball(5.2, 0, -2.2, 0, "#6fbf74", 2, 0.72).box(3.4, 2.1, 2.8, 0, 1.4, 0, C.cream).gable(4, 1.8, 3.6, 0, 3.5, 0, C.red).box(0.6, 1.5, 0.6, 1, 4.1, -0.5, C.wine);
    s.box(0.7, 1.4, 0.1, -0.7, 1.4, 1.42, C.wine); g.box(0.8, 0.8, 0.1, 0.8, 2, 1.42, C.white).box(0.1, 0.8, 0.8, 1.72, 2, 0, C.white).box(0.1, 0.8, 0.8, -1.72, 2, 0, C.white);
  },
  // Twelve cabins, one for each month.
  "/calendar": ({ solid: s, moving }) => {
    s.box(7, 0.4, 4, 0, 0, 0, C.stone); for (const z of [-1, 1]) for (const d of [-1, 1]) s.add(new Kit().box(0.34, 8.6, 0.34, 0, -4.3, 0, C.wine).bake(), C.wine, d * 1.55, 4.3, z, [0, 0, d * 0.36]);
    const w = new Kit().ring(5.8, 0.14, 0, 0, 0.5, C.red, [0, 0, 0], 48).ring(5.8, 0.14, 0, 0, -0.5, C.red, [0, 0, 0], 48).ring(3, 0.08, 0, 0, 0, C.amber, [0, 0, 0], 36).cyl(0.4, 0.4, 2.6, 0, -1.3, 0, C.plum, 12, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) w.add(new Kit().box(0.1, 11.6, 0.1, 0, -5.8, 0, C.cream).bake(), C.cream, 0, 0, 0, [0, 0, i * Math.PI / 6]);
    moving.wheel = { kit: w, at: [0, 8, 0] };
  },
  "/leave": ({ solid: s }) => {
    [[-3.2, 0, C.red], [0.4, 1.4, C.amber], [3.6, -0.4, C.teal]].forEach(([x, z, c]) => { const X = x as number, Z = z as number; s.cyl(0.06, 0.06, 2.5, X, 0, Z, C.white, 6).cone(1.6, 0.85, X, 2.2, Z, c as string, 10).cone(0.62, 0.35, X, 2.76, Z, C.white, 10).box(0.8, 0.22, 1.9, X + 0.9, 0.22, Z + 0.3, C.white).add(new Kit().box(0.8, 0.16, 1, 0, 0, 0, c as string).bake(), c as string, X + 0.9, 0.7, Z - 0.75, [0.85, 0, 0]); });
    palm(s, -5, -1.6, 3.8); palm(s, 5.6, -2.4, 3.2); palm(s, 1.8, -3.2, 4.2);
    s.box(1.5, 0.2, 9, -1.4, 0.05, 7.6, C.wood); for (let i = 0; i < 4; i++) s.cyl(0.12, 0.12, 2, -2, -1.6, 4.6 + i * 2.4, C.wood, 6).cyl(0.12, 0.12, 2, -0.8, -1.6, 4.6 + i * 2.4, C.wood, 6);
    s.ball(0.42, 2.2, 0.42, 2.7, C.coral, 1).box(2.2, 1.8, 1.6, -5.4, 0, 2.6, C.sky).gable(2.7, 1, 2.1, -5.4, 1.8, 2.6, C.red);
  },
  "/holidays": ({ solid: s, moving }) => {
    s.cyl(2.6, 2.6, 0.12, 0, 0, 0, C.cream, 20).cyl(1.6, 1.6, 0.16, 0, 0, 0, C.coral, 20);
    const balloon = (a: string, b: string, r: number) => { const k = new Kit(); k.ball(r, 0, 0, 0, a, 2, 1.12).cone(r * 0.8, r * 0.9, 0, 0, 0, a, 12).ring(r * 1.0, 0.12, 0, 0, 0, b, [Math.PI / 2, 0, 0]).ring(r * 0.72, 0.1, 0, r * 0.78, 0, b, [Math.PI / 2, 0, 0]).ring(r * 0.72, 0.1, 0, -r * 0.78, 0, b, [Math.PI / 2, 0, 0]).cyl(r * 0.36, r * 0.24, r * 0.3, 0, -r * 1.24, 0, b, 12).box(r * 0.42, r * 0.36, r * 0.42, 0, -r * 1.95, 0, C.wood); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.04, r * 0.5, 0.04, x * r * 0.2, -r * 1.64, z * r * 0.2, C.dark); return k; };
    moving.balloonA = { kit: balloon(C.red, C.amber, 2.6), at: [0, 9.4, 0] };
    moving.balloonB = { kit: balloon(C.amber, C.red, 1.7), at: [5, 13, -3] };
    moving.balloonC = { kit: balloon(C.teal, C.white, 1.5), at: [-4.6, 7, -2] };
  },
  "/updates": ({ solid: s, glass: g, moving }) => {
    s.ball(3.4, 0, -1.2, 0, "#9a7889", 1, 0.6).ball(1.6, 2.4, -0.6, 1.4, "#8d6a7c", 1, 0.7);
    ["#fff1dd", "#d8322c", "#fff1dd", "#d8322c", "#fff1dd"].forEach((c, i) => s.cyl(1.52 - i * 0.14, 1.66 - i * 0.14, 2, 0, 0.6 + i * 2, 0, c, 16));
    s.cyl(1.4, 1.4, 0.22, 0, 10.6, 0, C.plum, 16); g.cyl(0.72, 0.72, 1.3, 0, 10.82, 0, C.white, 12); s.cone(1.15, 1.2, 0, 12.1, 0, C.red, 12);
    moving.beam = { kit: new Kit(), at: [0, 11.5, 0] };
  },
  "/security": ({ solid: s, glass: g }) => {
    s.box(7.4, 3, 0.8, 0, 0, 2.6, C.grey).box(7.4, 3, 0.8, 0, 0, -2.6, C.grey).box(0.8, 3, 5.6, 3.4, 0, 0, C.grey).box(0.8, 3, 5.6, -3.4, 0, 0, C.grey).box(3, 4.6, 3, 0, 0, 0, C.stone).cone(2.4, 1.9, 0, 4.6, 0, C.red, 4, Math.PI / 4);
    for (const x of [-3.4, 3.4]) for (const z of [-2.6, 2.6]) { s.cyl(0.95, 1.05, 4.4, x, 0, z, C.stone, 10).cone(1.25, 1.7, x, 4.4, z, C.wine, 10); }
    for (let i = 0; i < 6; i++) s.box(0.6, 0.5, 0.85, -2.5 + i, 3, 2.6, C.grey); s.box(1.4, 2, 0.9, 0, 0, 2.65, C.plum); windows(g, 3, 3, 3.2, 1, 2, 1, [0.4, 0.7]);
  },
  "/profile": ({ solid: s, glass: g }) => {
    s.box(5.4, 0.2, 5, 0, 0, 0, "#6fbf74").box(3.2, 2, 2.8, 0, 0.2, -0.4, C.amber).gable(3.8, 1.7, 3.6, 0, 2.2, -0.4, C.wine).box(0.7, 1.3, 0.1, 0, 0.2, 1.02, C.red);
    g.box(0.6, 0.7, 0.1, -1, 0.9, 1.02, C.white).box(0.6, 0.7, 0.1, 1, 0.9, 1.02, C.white);
    for (let i = 0; i < 7; i++) if (i !== 3) s.box(0.14, 0.7, 0.1, -2.4 + i * 0.8, 0.2, 2.3, C.white); s.box(0.12, 0.9, 0.12, 0.8, 0.2, 2.4, C.wood).box(0.3, 0.26, 0.5, 0.8, 1.1, 2.4, C.red);
  },
  "/preferences": ({ solid: s, glass: g, moving }) => {
    s.cyl(3, 3, 0.2, 0, 0, 0, "#6fbf74", 20).cyl(1.3, 2, 6, 0, 0.2, 0, C.cream, 10).cone(1.7, 1.7, 0, 6.2, 0, C.red, 10).box(0.8, 1.4, 0.2, 0, 0.2, 1.86, C.wine);
    g.box(0.5, 0.7, 0.2, 0, 3.2, 1.62, C.white);
    const k = new Kit().cyl(0.26, 0.26, 0.6, 0, -0.3, 0, C.plum, 10, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.add(new Kit().box(0.14, 4, 0.1, 0, 0, 0, C.wine).box(0.9, 3.1, 0.06, 0.42, 0.8, 0, C.white).bake(), i % 2 ? C.white : C.blush, 0, 0, 0.2, [0, 0, a]); }
    moving.sails = { kit: k, at: [0, 6.2, 1.8] };
  },
};

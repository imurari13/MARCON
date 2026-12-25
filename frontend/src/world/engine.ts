import {
  AdditiveBlending, AmbientLight, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, IcosahedronGeometry,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, PCFSoftShadowMap, PerspectiveCamera, Points, PointsMaterial, Quaternion, Raycaster, RingGeometry, Scene, ShaderMaterial,
  SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material,
} from "three";
import { gsap } from "gsap";
import { BUILDINGS } from "./buildings";
import { Kit, seeded } from "./kit";
import { PLACES, STREETS, type Place } from "./places";

export interface Town { total: number; lit: number }
/** Where the subject should sit on screen, as fractions of the viewport. */
export interface Frame { x: number; y: number; zoom: number }
export interface Sign { to: string; x: number; y: number; depth: number; visible: boolean }

/* ---------- light through the day ---------- */
interface Sky { top: string; mid: string; low: string; sun: string; sunI: number; hemi: string; ground: string; hemiI: number; sea: string; deep: string; glow: number; stars: number }
const NIGHT: Sky = { top: "#0a0d2c", mid: "#232a63", low: "#6b3f7c", sun: "#9fb4ff", sunI: 1.15, hemi: "#6c78d6", ground: "#3a2350", hemiI: 1.5, sea: "#2a4a86", deep: "#141c4d", glow: 1, stars: 1 };
const DAWN: Sky = { top: "#3f3b86", mid: "#c2577e", low: "#ffb27d", sun: "#ffb27a", sunI: 2.3, hemi: "#ffc6c0", ground: "#8a4f63", hemiI: 1.5, sea: "#f0948a", deep: "#54509a", glow: 0.62, stars: 0.25 };
const DAY: Sky = { top: "#1f66c1", mid: "#58a5e6", low: "#cfeaf6", sun: "#fff1d6", sunI: 2.9, hemi: "#e3f1ff", ground: "#c79a86", hemiI: 1.45, sea: "#4cc3cf", deep: "#1f7fc0", glow: 0, stars: 0 };
const DUSK: Sky = { top: "#2c2266", mid: "#b33a68", low: "#ff9a52", sun: "#ffad78", sunI: 2.5, hemi: "#e7b4d6", ground: "#6d3a62", hemiI: 1.55, sea: "#ee7a63", deep: "#46306f", glow: 0.8, stars: 0.35 };
const HOURS: [number, Sky][] = [[0, NIGHT], [5, NIGHT], [6.6, DAWN], [8.6, DAY], [16.2, DAY], [18.3, DUSK], [20, NIGHT], [24, NIGHT]];
const smooth = (t: number) => t * t * (3 - 2 * t);

function skyAt(hour: number): Sky {
  let i = 0; while (i < HOURS.length - 2 && hour >= HOURS[i + 1]![0]) i++;
  const [h0, a] = HOURS[i]!, [h1, b] = HOURS[i + 1]!, t = smooth((hour - h0) / (h1 - h0));
  const c = (k: "top" | "mid" | "low" | "sun" | "hemi" | "ground" | "sea" | "deep") => `#${new Color(a[k]).lerp(new Color(b[k]), t).getHexString()}`;
  const n = (k: "sunI" | "hemiI" | "glow" | "stars") => a[k] + (b[k] - a[k]) * t;
  return { top: c("top"), mid: c("mid"), low: c("low"), sun: c("sun"), hemi: c("hemi"), ground: c("ground"), sea: c("sea"), deep: c("deep"), sunI: n("sunI"), hemiI: n("hemiI"), glow: n("glow"), stars: n("stars") };
}

/* ---------- the island ---------- */
const shore = (a: number) => 41.5 + Math.sin(a * 3 + 0.6) * 1.5 + Math.sin(a * 5 - 1.1) * 1.1 + Math.sin(a * 9) * 0.45;
const NOISE = /* glsl */`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`;

const Y = new Vector3(0, 1, 0);
const at = (to: string) => PLACES.find((p) => p.to === to)!;
const spot = (p: Place) => new Vector3(p.x, 0, p.z);
const facing = (p: Place) => (p.to === "/performance" ? 0 : p.az);

interface Walker { a: Vector3; b: Vector3; node: string; t: number; speed: number; side: number }

export class World {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(34, 1, 0.5, 700);
  private solid = new MeshLambertMaterial({ vertexColors: true });
  private glass = new MeshLambertMaterial({ vertexColors: true, color: "#8fc4e6", emissive: "#ffb648", emissiveIntensity: 0 });
  private snow = { value: 0 };
  private sun = new DirectionalLight("#fff", 2);
  private hemi = new HemisphereLight("#fff", "#aaa", 1.4);
  private skyMat: ShaderMaterial;
  private seaMat: ShaderMaterial;
  private stars: Points;
  private places = new Map<string, Group>();
  private moving = new Map<string, Object3D>();
  private hands: { hour: Object3D; minute: Object3D }[] = [];
  private windowsOn?: InstancedMesh;
  private windowsOff?: InstancedMesh;
  private people?: InstancedMesh; private heads?: InstancedMesh; private walkers: Walker[] = [];
  private cars?: InstancedMesh; private drivers: Walker[] = [];
  private clouds: Object3D[] = []; private boats: Object3D[] = []; private plane = new Group(); private cabins?: InstancedMesh;
  private halo: Mesh; private beam: Mesh; private sweep = new Group();
  private sparks: { points: Points; speed: Float32Array; life: number }[] = [];
  private view = { az: 0.55, el: 0.42, dist: 104, tx: 0, ty: 3, tz: 0, fx: 0.64, fy: 0.5 };
  private spin = 0; private drag = 0; private look = new Vector2(); private lookNow = new Vector2();
  private place: Place | null = null;
  private hourShown = 12; private clock = 0; private last = 0; private raf = 0; private slow = 0; private frames = 0; private level = 0;
  private handheld = window.matchMedia("(pointer: coarse)").matches; private running = false; private disposed = false; private w = 1; private h = 1; private dirtyShadow = 0;
  private links = new Map<string, string[]>();
  onFrame: (signs: Sign[]) => void = () => undefined;

  constructor(canvas: HTMLCanvasElement, private calm: boolean) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.ratio());
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = PCFSoftShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.solid.onBeforeCompile = (s) => {
      s.uniforms.uSnow = this.snow;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vUp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvUp=normalize(mat3(modelMatrix)*normal).y;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vUp;uniform float uSnow;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.97,1.),smoothstep(.35,.8,vUp)*uSnow);");
    };
    for (const [a, b] of STREETS) { this.links.set(a, [...(this.links.get(a) ?? []), b]); this.links.set(b, [...(this.links.get(b) ?? []), a]); }

    this.skyMat = new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: { top: { value: new Color() }, mid: { value: new Color() }, low: { value: new Color() }, sun: { value: new Color() }, dir: { value: new Vector3(0, 1, 0) }, orb: { value: 1 } },
      vertexShader: "varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 v;uniform vec3 top,mid,low,sun,dir;uniform float orb;void main(){vec3 n=normalize(v);float h=n.y;vec3 c=h<.16?mix(low,mid,smoothstep(-.02,.16,h)):mix(mid,top,smoothstep(.16,.62,h));float d=max(dot(n,normalize(dir)),0.);c+=sun*(pow(d,14.)*.22);c=mix(c,mix(sun,vec3(1.),.45),smoothstep(.9972-orb*.0006,.9976,d));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`,
    });
    this.scene.add(new Mesh(new SphereGeometry(420, 32, 20), this.skyMat));

    this.seaMat = new ShaderMaterial({
      uniforms: { time: { value: 0 }, sea: { value: new Color() }, deep: { value: new Color() }, low: { value: new Color() }, sun: { value: new Color() }, dir: { value: new Vector3() }, glint: { value: 1 } },
      vertexShader: "varying vec3 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
      fragmentShader: `varying vec3 p;uniform vec3 sea,deep,low,sun,dir;uniform float time,glint;${NOISE}
      float shore(float a){return 41.5+sin(a*3.+.6)*1.5+sin(a*5.-1.1)*1.1+sin(a*9.)*.45;}
      void main(){float r=length(p.xz),d=r-shore(atan(p.x,p.z));
        float n=noise(p.xz*.32+time*.18)+noise(p.xz*.75-time*.23)*.5;
        vec3 c=mix(mix(sea,vec3(1.),.22),sea,smoothstep(0.,7.,d));c=mix(c,deep,smoothstep(8.,75.,d+n*5.));
        c+=(step(1.02,n)*.05)*smoothstep(160.,20.,d);
        float w=fract(d*.17-time*.09+n*.12);float foam=smoothstep(.9,.97,w)*smoothstep(12.,1.,d)+smoothstep(1.7+n*.9,.9+n*.6,d);
        c=mix(c,vec3(1.),clamp(foam,0.,1.)*.62);
        vec3 e=normalize(cameraPosition-p);vec3 nn=normalize(vec3((noise(p.xz*1.1+time*.6)-.5)*.32,1.,(noise(p.zx*1.1-time*.5)-.5)*.32));
        c+=sun*pow(max(dot(reflect(-normalize(dir),nn),e),0.),90.)*glint;
        c=mix(c,low,smoothstep(90.,330.,r));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}`,
    });
    const sea = new Mesh(new CircleGeometry(400, 64), this.seaMat); sea.rotation.x = -Math.PI / 2; sea.position.y = -0.62; this.scene.add(sea);

    const r = seeded(4), star = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const a = r() * Math.PI * 2, y = 0.06 + r() * 0.94, q = Math.sqrt(1 - y * y); star.set([Math.cos(a) * q * 400, y * 400, Math.sin(a) * q * 400], i * 3); }
    this.stars = new Points(new BufferGeometry().setAttribute("position", new BufferAttribute(star, 3)), new PointsMaterial({ color: "#fff", size: 2.1, sizeAttenuation: false, transparent: true, depthWrite: false }));
    this.scene.add(this.stars);

    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06; this.sun.shadow.radius = 3;
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 220 });
    this.scene.add(this.sun, this.sun.target, this.hemi, new AmbientLight("#fff", 0.12));

    this.ground(); this.landmarks(); this.scatter(); this.traffic(); this.sky();

    this.halo = new Mesh(new RingGeometry(0.9, 1, 56), new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })); this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.24; this.scene.add(this.halo);
    this.beam = new Mesh(new CylinderGeometry(3.4, 1.5, 34, 24, 1, true), this.fade("#ff6a4d", 0.34)); this.beam.position.copy(spot(at("/meetings"))).setY(17.4); this.beam.visible = false; this.scene.add(this.beam);

    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    this.resize(); this.applySky(); this.crowd({ total: 0, lit: 0 });
  }

  /* ---------- building the world ---------- */
  private ratio() { return Math.min(window.devicePixelRatio || 1, [1.75, 1.25, 1][this.level] ?? 1); }
  private fade(color: string, strength: number) {
    return new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { c: { value: new Color(color) }, k: { value: strength } }, vertexShader: "varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float h;uniform vec3 c;uniform float k;void main(){gl_FragColor=vec4(c,(1.-h)*(1.-h)*k);}" });
  }
  private mesh(g: BufferGeometry, m: Material = this.solid, shadow = true) { const x = new Mesh(g, m); x.castShadow = shadow; x.receiveShadow = shadow; return x; }

  private ground() {
    const rings = 34, segs = 128, pos: number[] = [], col: number[] = [], grass = [new Color("#8fce7c"), new Color("#7fc274"), new Color("#a2d789")], sand = new Color("#f8dfa8"), wet = new Color("#d9b07e"), rnd = seeded(9);
    const point = (i: number, j: number) => {
      const a = (j / segs) * Math.PI * 2, R = shore(a) + 2.4, k = i / rings, r = R * k, x = Math.sin(a) * r, z = Math.cos(a) * r, edge = shore(a) - r;
      return new Vector3(x, edge > 3 ? 0 : -1.5 * smooth(Math.min(1, (3 - edge) / 5.4)), z);
    };
    const tri = (a: Vector3, b: Vector3, c: Vector3) => {
      const m = a.clone().add(b).add(c).divideScalar(3), ang = Math.atan2(m.x, m.z), edge = shore(ang) - m.length(), beach = 3.2 + 10.5 * Math.exp(-(((ang - 0.36) / 0.42) ** 2));
      const color = (edge < beach + rnd() * 0.5 ? sand : grass[Math.floor(rnd() * 3)]!).clone().multiplyScalar(0.97 + rnd() * 0.05);
      for (const p of [a, b, c]) { const damp = smooth(Math.min(1, Math.max(0, (-0.25 - p.y) / 0.6))), t = color.clone().lerp(wet, damp); pos.push(p.x, p.y, p.z); col.push(t.r, t.g, t.b); }
    };
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1); tri(a, b, c); if (i) tri(a, c, d); }
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)).setAttribute("color", new BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
    const land = this.mesh(g); land.castShadow = false; this.scene.add(land);

    const k = new Kit();
    for (const [a, b] of STREETS) {
      const p = spot(at(a)), q = spot(at(b)), len = p.distanceTo(q), m = p.clone().add(q).multiplyScalar(0.5), ry = Math.atan2(q.x - p.x, q.z - p.z);
      k.box(2.1, 0.07, len, m.x, 0, m.z, "#fff3df", ry).box(1.5, 0.1, len, m.x, 0, m.z, "#cbb2b4", ry);
      for (let t = 1.5; t < len - 1.5; t += 2.2) { const u = p.clone().lerp(q, t / len); k.box(0.1, 0.115, 0.8, u.x, 0, u.z, "#fff8ec", ry); }
    }
    for (const p of PLACES) if (!["/performance", "/updates", "/leave", "/work-from-home"].includes(p.to)) k.cyl(p.pad + 0.8, p.pad + 0.8, 0.14, p.x, 0, p.z, "#fbe7d3", 28);
    const roads = this.mesh(k.bake()); roads.castShadow = false; this.scene.add(roads);
  }

  private landmarks() {
    for (const p of PLACES) {
      const built = { solid: new Kit(), glass: new Kit(), moving: {} as Record<string, { kit: Kit; at: [number, number, number] }> };
      BUILDINGS[p.to]!(built);
      const g = new Group(); g.position.set(p.x, 0.1, p.z); g.rotation.y = facing(p);
      g.add(this.mesh(built.solid.bake())); if (!built.glass.empty) g.add(this.mesh(built.glass.bake(), this.glass, false));
      for (const [name, m] of Object.entries(built.moving)) { const o = new Group(); o.position.set(...m.at); if (!m.kit.empty) o.add(this.mesh(m.kit.bake(), name === "core" ? this.glass : this.solid)); g.add(o); this.moving.set(name, o); }
      this.places.set(p.to, g); this.scene.add(g);
    }
    // Real clock hands on all four faces.
    const ink = new MeshBasicMaterial({ color: "#3f1027" }), tower = this.places.get("/attendance")!;
    for (let i = 0; i < 4; i++) {
      const face = new Group(); face.rotation.y = i * Math.PI / 2; const pivot = (w: number, l: number, z: number) => { const o = new Group(), m = new Mesh(new BoxGeometry(w, l, 0.06), ink); m.position.y = l / 2 - 0.12; o.position.set(0, 11.6, z); o.add(m); face.add(o); return o; };
      this.hands.push({ hour: pivot(0.22, 0.88, 2.22), minute: pivot(0.13, 1.26, 2.28) }); tower.add(face);
    }
    const dome = new Mesh(new SphereGeometry(3.85, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new MeshLambertMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.22, emissive: "#ff9d5c", emissiveIntensity: 0.12, depthWrite: false })); dome.position.y = 0.6; this.places.get("/ai")!.add(dome);
    // Lighthouse beams, two of them, opposite each other.
    for (const s of [0, Math.PI]) { const c = new Mesh(new ConeGeometry(3.4, 30, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 15), this.fade("#ffe2a0", 0)); (c.material as ShaderMaterial).fragmentShader = "varying float h;uniform vec3 c;uniform float k;void main(){gl_FragColor=vec4(c,h*h*k);}"; c.rotation.y = s; this.sweep.add(c); }
    this.moving.get("beam")!.add(this.sweep);
    // Month cabins hang level while the wheel turns.
    this.cabins = new InstancedMesh(new BoxGeometry(1.15, 1.05, 1.1), new MeshLambertMaterial(), 12); this.cabins.castShadow = true;
    ["#ff8a63", "#ffbf4d", "#2f9c95", "#7cc3ee", "#d8322c", "#fff1dd"].forEach((c, i) => { this.cabins!.setColorAt(i, new Color(c)); this.cabins!.setColorAt(i + 6, new Color(c)); });
    this.places.get("/calendar")!.add(this.cabins);
  }

  /** Houses and trees fill whatever the landmarks, streets and camera sight lines leave free. */
  private scatter() {
    const rnd = seeded(21), taken: { x: number; z: number; r: number }[] = PLACES.map((p) => ({ x: p.x, z: p.z, r: p.pad + 1 }));
    const toLine = (x: number, z: number, a: Vector3, b: Vector3) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
    const roads = STREETS.map(([a, b]) => [spot(at(a)), spot(at(b))] as const);
    const sights = PLACES.map((p) => [spot(p), new Vector3(p.x + Math.sin(p.az) * 26, 0, p.z + Math.cos(p.az) * 26)] as const);
    const free = (x: number, z: number, r: number, sight: number, inset: number) => Math.hypot(x, z) < shore(Math.atan2(x, z)) - inset && taken.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + r) && roads.every(([a, b]) => toLine(x, z, a, b) > r + 1.2) && sights.every(([a, b]) => toLine(x, z, a, b) > sight);
    const homes = new Kit(), panes = new Kit(), walls = ["#fff1dd", "#ffd2bd", "#ffbf4d", "#ff8a63", "#bfe3ef", "#f3c9d3"], roofs = ["#d8322c", "#6d1a33", "#2f9c95", "#c2563f"];
    for (let i = 0, n = 0; i < 2600 && n < 62; i++) {
      const a = rnd() * Math.PI * 2, R = Math.sqrt(rnd()) * 38, x = Math.sin(a) * R, z = Math.cos(a) * R; if (!free(x, z, 1.5, 3, 5.5) || (x > 0 && z > 22)) continue;
      const w = 1.7 + rnd() * 0.9, d = 1.7 + rnd() * 0.7, h = 1.3 + Math.floor(rnd() * 3) * 1.05, ry = rnd() * Math.PI, c = Math.cos(ry), s = Math.sin(ry);
      homes.box(w, h, d, x, 0, z, walls[Math.floor(rnd() * walls.length)]!, ry); if (rnd() < 0.72) homes.gable(w + 0.4, 0.9, d + 0.5, x, h, z, roofs[Math.floor(rnd() * roofs.length)]!, ry); else homes.box(w + 0.24, 0.22, d + 0.24, x, h, z, roofs[Math.floor(rnd() * roofs.length)]!, ry);
      for (let f = 0; f * 1.05 + 1.1 < h + 0.2; f++) for (const u of [-0.42, 0.42]) for (const side of [-1, 1]) if (rnd() < 0.8) { const lx = u * w * 0.6, lz = side * (d / 2 + 0.02); panes.box(0.36, 0.48, 0.06, x + lx * c + lz * s, 0.5 + f * 1.05, z - lx * s + lz * c, "#fff", ry); }
      taken.push({ x, z, r: 1.5 }); n++;
    }
    this.scene.add(this.mesh(homes.bake()), this.mesh(panes.bake(), this.glass, false));
    const trees = new Kit(), greens = ["#3f9a63", "#57b06a", "#2f8a5c", "#7cc06a", "#f08a5b"];
    for (let i = 0, n = 0; i < 4200 && n < 230; i++) {
      const a = rnd() * Math.PI * 2, R = Math.sqrt(rnd()) * 39, x = Math.sin(a) * R, z = Math.cos(a) * R; if (!free(x, z, 0.7, 1.7, 5) || (x > 1 && z > 23)) continue;
      const s = 0.65 + rnd() * 0.65, g = greens[Math.floor(rnd() * rnd() * 5)]!;
      trees.cyl(0.13 * s, 0.17 * s, 0.8 * s, x, 0, z, "#8a5338", 5); if (rnd() < 0.5) trees.cone(0.95 * s, 1.7 * s, x, 0.6 * s, z, g, 6, rnd() * 3).cone(0.72 * s, 1.4 * s, x, 1.5 * s, z, g, 6, rnd() * 3); else trees.ball(0.95 * s, x, 1.5 * s, z, g, 1).ball(0.6 * s, x + 0.5 * s, 1.2 * s, z + 0.2 * s, g, 0);
      taken.push({ x, z, r: 0.55 }); n++;
    }
    this.scene.add(this.mesh(trees.bake()));
    const posts = new Kit(), bulbs = new BufferGeometry(), dots: number[] = [];
    for (const [a, b] of roads) { const len = a.distanceTo(b), dir = b.clone().sub(a).normalize(), side = new Vector3(dir.z, 0, -dir.x); for (let t = 7; t < len - 6; t += 4.6) { const p = a.clone().addScaledVector(dir, t).addScaledVector(side, 1.35); posts.cyl(0.05, 0.07, 1.7, p.x, 0, p.z, "#3f1027", 5).ball(0.17, p.x, 1.76, p.z, "#fff1dd", 0); dots.push(p.x, 1.76, p.z); } }
    this.scene.add(this.mesh(posts.bake()));
    bulbs.setAttribute("position", new BufferAttribute(new Float32Array(dots), 3));
    this.scene.add(new Points(bulbs, new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { o: this.lampPower }, vertexShader: "void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(1500./-m.z,90.);}", fragmentShader: "uniform float o;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,.72,.34,pow(max(0.,1.-d),2.2)*.75*o);}" })));
  }
  private lampPower = { value: 0 };

  private traffic() {
    const rnd = seeded(33), names = [...this.links.keys()];
    const start = (speed: number): Walker => { const node = names[Math.floor(rnd() * names.length)]!, next = this.links.get(node)!, to = next[Math.floor(rnd() * next.length)]!; return { a: spot(at(node)), b: spot(at(to)), node: to, t: rnd(), speed, side: rnd() < 0.5 ? 1 : -1 }; };
    const body = new CapsuleGeometry(0.2, 0.42, 3, 8).translate(0, 0.42, 0), head = new IcosahedronGeometry(0.19, 1).translate(0, 1.02, 0);
    this.people = new InstancedMesh(body, new MeshLambertMaterial(), 90); this.heads = new InstancedMesh(head, new MeshLambertMaterial(), 90);
    const shirts = ["#d8322c", "#ffbf4d", "#2f9c95", "#2f6fd0", "#ff8a63", "#fff", "#a8326a"], skin = ["#f3c6a0", "#d59a6d", "#a86c45", "#7a4a30", "#e8b48c"];
    for (let i = 0; i < 90; i++) { this.walkers.push(start(0.7 + rnd() * 0.5)); this.people.setColorAt(i, new Color(shirts[i % shirts.length])); this.heads.setColorAt(i, new Color(skin[(i * 3) % skin.length])); }
    const car = new Kit().box(0.84, 0.42, 1.7, 0, 0.14, 0, "#fff").box(0.7, 0.36, 0.9, 0, 0.56, -0.06, "#fff").bake();
    this.cars = new InstancedMesh(car, new MeshLambertMaterial(), 14);
    for (let i = 0; i < 14; i++) { this.drivers.push(start(2.6 + rnd() * 1.4)); this.cars.setColorAt(i, new Color(["#d8322c", "#ffbf4d", "#fff", "#2f9c95", "#ff8a63", "#7cc3ee"][i % 6])); }
    for (const m of [this.people, this.heads, this.cars]) { m.frustumCulled = false; this.scene.add(m); }
  }

  private sky() {
    const rnd = seeded(77), white = new MeshLambertMaterial({ color: "#fff", transparent: true, opacity: 0.94, emissive: "#ffffff", emissiveIntensity: 0.12 });
    for (let i = 0; i < 9; i++) {
      const k = new Kit(), n = 4 + Math.floor(rnd() * 3); for (let j = 0; j < n; j++) k.ball(1.8 + rnd() * 1.7, (j - n / 2) * 2.3, rnd() * 0.9, rnd() * 1.8, "#fff", 2, 0.72);
      const c = new Mesh(k.bake(), white), a = (i / 9) * Math.PI * 2, R = 66 + rnd() * 50; c.position.set(Math.sin(a) * R, 14 + rnd() * 17, Math.cos(a) * R); c.userData = { a, R, v: 0.004 + rnd() * 0.006 }; this.clouds.push(c); this.scene.add(c);
    }
    [["#d8322c", 53, 0.35], ["#2f9c95", 60, 2.4], ["#ffbf4d", 57, 4.4]].forEach(([c, R, a]) => {
      const b = this.mesh(new Kit().box(1.6, 0.8, 3.8, 0, 0, 0, "#fff1dd").box(1.7, 0.28, 3.9, 0, 0.6, 0, c as string).cone(0.8, 1.7, 0, 0.1, 2.3, "#fff1dd", 4).box(0.1, 4.4, 0.1, 0, 0.8, 0.2, "#6d1a33").add(new Kit().cone(1.5, 3.4, 0, 0, 0, "#fff", 3).bake(), c as string, 0, 1.6, -0.6, [0, 0, 0], new Vector3(0.1, 1, 1)).bake(), this.solid, false);
      b.userData = { R, a, v: 0.017 }; this.boats.push(b); this.scene.add(b);
    });
    this.plane.add(this.mesh(new Kit().cyl(0.55, 0.42, 4, 0, -2, 0, "#fff", 10, [Math.PI / 2, 0, 0]).box(6.4, 0.14, 1.2, 0, 0.1, 0.2, "#d8322c").box(2.3, 0.12, 0.7, 0, 0.2, -1.8, "#d8322c").box(0.12, 1.1, 0.8, 0, 0.2, -1.8, "#ffbf4d").bake(), this.solid, false));
    const banner = this.mesh(new Kit().box(0.05, 1.3, 6.4, 0, -0.6, -6.4, "#ffbf4d").box(0.03, 0.03, 1.4, 0, 0, -2.7, "#33202a").bake(), this.solid, false); this.plane.add(banner); this.scene.add(this.plane);
  }

  /* ---------- live data ---------- */
  /** One window per person in the tower, lit when they are in; the same number of people walk the streets. */
  setTown(town: Town) { this.crowd(town); }
  private crowd({ total, lit }: Town) {
    const tower = this.places.get("/employees")!; for (const m of [this.windowsOn, this.windowsOff]) if (m) { tower.remove(m); m.geometry.dispose(); m.dispose(); }
    this.windowsOn = this.windowsOff = undefined;
    const n = Math.max(0, Math.min(total, 192));
    if (n) {
      const perFace = Math.ceil(n / 4), cols = perFace <= 12 ? 2 : perFace <= 27 ? 3 : 4, rows = Math.ceil(perFace / cols), w = 4.3 / cols, h = Math.min(14 / rows, 2.6), geo = new BoxGeometry(w * 0.58, h * 0.6, 0.1);
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => ((a * 7919) % 97) - ((b * 7919) % 97) || a - b), on = new Set(order.slice(0, Math.min(lit, n))), m = new Matrix4(), q = new Quaternion();
      const lights = new InstancedMesh(geo, new MeshBasicMaterial({ color: "#ffd873" }), on.size || 1), dark = new InstancedMesh(geo.clone(), new MeshLambertMaterial({ color: "#5a1226" }), n - on.size || 1); lights.count = on.size; dark.count = n - on.size;
      let a = 0, b = 0;
      for (let i = 0; i < n; i++) { const face = i % 4, slot = Math.floor(i / 4), u = (slot % cols - (cols - 1) / 2) * w, y = 16.8 - h * (Math.floor(slot / cols) + 0.5), t = face * Math.PI / 2; q.setFromAxisAngle(Y, t); m.compose(new Vector3(Math.cos(t) * u + Math.sin(t) * 2.62, y, -Math.sin(t) * u + Math.cos(t) * 2.62), q, new Vector3(1, 1, 1)); if (on.has(i)) lights.setMatrixAt(a++, m); else dark.setMatrixAt(b++, m); }
      this.windowsOn = lights; this.windowsOff = dark; tower.add(lights, dark);
    }
    const walking = total ? Math.min(90, lit) : 34; this.people!.count = this.heads!.count = walking; this.kick();
  }
  setLive(live: boolean) { this.beam.visible = live; this.kick(); }
  setSnow(on: boolean) { gsap.to(this.snow, { value: on ? 0.93 : 0, duration: this.calm ? 0 : 2.5, onUpdate: () => this.kick() }); }
  setHour(hour: number, glide = true) {
    gsap.killTweensOf(this, "hourShown");
    if (this.calm || !glide) { this.hourShown = hour; this.applySky(); this.kick(); return; }
    let d = hour - this.hourShown; if (d > 12) d -= 24; if (d < -12) d += 24;
    const o = { v: this.hourShown }; gsap.to(o, { v: this.hourShown + d, duration: Math.min(2.6, 0.5 + Math.abs(d) * 0.35), ease: "power2.inOut", onUpdate: () => { this.hourShown = (o.v + 24) % 24; this.applySky(); this.kick(); } });
  }
  setHover(to: string | null) {
    const p = to ? at(to) : null, m = this.halo.material as MeshBasicMaterial; for (const [k, g] of this.places) if (!this.calm) gsap.to(g.scale, { x: k === to ? 1.06 : 1, y: k === to ? 1.1 : 1, z: k === to ? 1.06 : 1, duration: 0.45, ease: k === to ? "back.out(3)" : "power2.out", overwrite: true });
    if (p) { this.halo.position.set(p.x, 0.26, p.z); this.halo.scale.setScalar(p.pad + 1.4); } gsap.to(m, { opacity: p ? 0.9 : 0, duration: 0.25, overwrite: true }); this.kick();
  }

  private applySky() {
    const s = skyAt(this.hourShown), night = this.hourShown < 5.6 || this.hourShown > 19.2, t = night ? ((this.hourShown + 24 - 19.2) % 24) / 10.4 : (this.hourShown - 5.6) / 13.6;
    const el = 0.16 + Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * (night ? 0.75 : 0.82), az = -1.9 + t * 3.1 + (night ? 0.4 : 0), dir = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sun.position.copy(dir).multiplyScalar(110); this.sun.color.set(s.sun); this.sun.intensity = s.sunI; this.hemi.color.set(s.hemi); this.hemi.groundColor.set(s.ground); this.hemi.intensity = s.hemiI;
    const u = this.skyMat.uniforms; u.top!.value.set(s.top); u.mid!.value.set(s.mid); u.low!.value.set(s.low); u.sun!.value.set(s.sun); u.dir!.value.copy(dir);
    const v = this.seaMat.uniforms; v.sea!.value.set(s.sea); v.deep!.value.set(s.deep); v.low!.value.set(s.low); v.sun!.value.set(s.sun); v.dir!.value.copy(dir); v.glint!.value = night ? 0.45 : 0.8;
    this.glass.emissiveIntensity = s.glow * 1.1; this.glass.color.set(new Color("#9fcdea").lerp(new Color("#ffcf7a"), s.glow)); this.lampPower.value = s.glow; (this.stars.material as PointsMaterial).opacity = s.stars;
    for (const c of this.sweep.children) ((c as Mesh).material as ShaderMaterial).uniforms.k!.value = s.glow * 0.4;
    for (const h of this.hands) { h.hour.rotation.z = -((this.hourShown % 12) / 12) * Math.PI * 2; h.minute.rotation.z = -(this.hourShown % 1) * Math.PI * 2; }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /* ---------- camera ---------- */
  /** Flies to a place, or back to the whole island when `to` is null. */
  goTo(to: string | null, frame: Frame, first = false) {
    const p = to ? at(to) : null, same = p === this.place && !first; this.place = p;
    const v = this.view; v.az += this.spin + this.drag; this.spin = 0; this.drag = 0;
    let az = p ? p.az : 0.55; az += Math.round((v.az - az) / (Math.PI * 2)) * Math.PI * 2;
    const goal = { az, el: p ? p.el ?? 0.3 : 0.4, dist: (p ? p.dist ?? 22 : 104) * frame.zoom, tx: p?.x ?? 0, ty: p ? p.look ?? 3 : 3, tz: p?.z ?? 0, fx: frame.x, fy: frame.y };
    gsap.killTweensOf(v);
    if (this.calm) { Object.assign(v, goal); this.kick(); return; }
    if (first) { Object.assign(v, goal, { az: az - 1.1, el: 0.16, dist: goal.dist * 1.7 }); gsap.to(v, { ...goal, duration: 3.4, ease: "expo.out" }); this.rise(); return; }
    const far = Math.hypot(goal.tx - v.tx, goal.tz - v.tz), duration = same ? 0.7 : 1.5 + Math.min(0.7, far / 60);
    gsap.to(v, { az: goal.az, tx: goal.tx, ty: goal.ty, tz: goal.tz, fx: goal.fx, fy: goal.fy, el: goal.el, duration, ease: "power3.inOut" });
    if (!same && p && far > 9 && v.dist < 60) gsap.to(v, { keyframes: [{ dist: Math.max(goal.dist, v.dist) + far * 0.55, duration: duration * 0.45, ease: "sine.inOut" }, { dist: goal.dist, duration: duration * 0.55, ease: "sine.inOut" }] });
    else gsap.to(v, { dist: goal.dist, duration, ease: "power3.inOut" });
  }
  /** Opening shot: the landmarks grow out of the ground, nearest the centre first. */
  private rise() { for (const p of PLACES) { const g = this.places.get(p.to)!; gsap.fromTo(g.scale, { x: 0.4, y: 0.001, z: 0.4 }, { x: 1, y: 1, z: 1, duration: 1.1, delay: 0.25 + Math.hypot(p.x, p.z) * 0.028, ease: "back.out(1.9)", onUpdate: () => { this.dirtyShadow = 2; } }); } }
  turn(dx: number) { if (this.place) return; this.drag -= dx * 0.0052; this.kick(); }
  lookAt(x: number, y: number) { if (!this.calm) this.look.set(x, y); }
  /** Which building is under a screen point. */
  pick(x: number, y: number): string | null {
    const ray = new Raycaster(); ray.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera);
    const hit = ray.intersectObjects([...this.places.values()], true)[0]; if (!hit) return null;
    for (let o: Object3D | null = hit.object; o; o = o.parent) for (const [k, g] of this.places) if (g === o) return k;
    return null;
  }

  private placeCamera() {
    const v = this.view, az = v.az + this.spin + this.drag + this.lookNow.x * 0.05, el = Math.max(0.06, v.el - this.lookNow.y * 0.035), c = this.camera;
    c.position.set(v.tx + Math.sin(az) * Math.cos(el) * v.dist, v.ty + Math.sin(el) * v.dist, v.tz + Math.cos(az) * Math.cos(el) * v.dist); c.lookAt(v.tx, v.ty, v.tz);
    c.setViewOffset(this.w, this.h, (0.5 - v.fx) * this.w, (0.5 - v.fy) * this.h, this.w, this.h);
  }
  resize() { this.w = window.innerWidth; this.h = window.innerHeight; this.renderer.setSize(this.w, this.h, false); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); this.kick(); }

  /* ---------- fireworks ---------- */
  celebrate(from = "/attendance") {
    if (this.calm) return; const p = at(from), colors = ["#ffbf4d", "#ff5a4a", "#7cc3ee", "#fff1dd", "#ff8ab0", "#5fd6ab"];
    for (let b = 0; b < 9; b++) window.setTimeout(() => {
      if (this.disposed) return; const n = 110, pos = new Float32Array(n * 3), speed = new Float32Array(n * 3), cx = p.x + (Math.random() - 0.5) * 16, cy = p.h + 4 + Math.random() * 8, cz = p.z + (Math.random() - 0.5) * 16, e = new Vector3();
      for (let i = 0; i < n; i++) { e.randomDirection().multiplyScalar(5.5 + Math.random() * 2.5); pos.set([cx, cy, cz], i * 3); speed.set([e.x, e.y + 1.5, e.z], i * 3); }
      const points = new Points(new BufferGeometry().setAttribute("position", new BufferAttribute(pos, 3)), new PointsMaterial({ color: colors[b % colors.length], size: 0.8, transparent: true, depthWrite: false })); points.frustumCulled = false; this.scene.add(points); this.sparks.push({ points, speed, life: 1 });
    }, b * 210);
  }

  /* ---------- running ---------- */
  start() { if (this.running || this.disposed) return; this.running = true; this.last = performance.now(); this.renderer.shadowMap.needsUpdate = true; const loop = (t: number) => { if (!this.running) return; this.raf = requestAnimationFrame(loop); this.tick(t); }; this.raf = requestAnimationFrame(loop); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  /** Draws one frame when the loop is paused (reduced motion). */
  private kick() { if (this.calm && !this.running && !this.disposed) { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw(0)); } }

  private tick(now: number) {
    const raw = now - this.last; if (this.handheld && raw < 28) return; this.last = now; // phones: about 30 frames a second, to spare the battery
    // Step quality down on machines that cannot keep up, rather than stuttering.
    if (raw < 1000 && ++this.frames > 20) { this.slow = this.slow * 0.94 + raw * 0.06; if (this.slow > (this.handheld ? 48 : 30) && this.level < 2 && this.frames > 90) { this.level++; this.frames = 0; this.slow = 0; this.renderer.setPixelRatio(this.ratio()); if (this.level === 2) this.renderer.shadowMap.enabled = false; this.solid.needsUpdate = true; this.resize(); } }
    this.draw(Math.min(raw, 60) / 1000);
  }

  private stepWalker(w: Walker, dt: number) { const len = w.a.distanceTo(w.b); w.t += (dt * w.speed) / len; if (w.t >= 1) { const opts = this.links.get(w.node)!, back = w.a, next = opts.filter((o) => { const q = at(o); return opts.length === 1 || q.x !== back.x || q.z !== back.z; }), to = next[Math.floor(Math.random() * next.length)] ?? opts[0]!; w.a = w.b; w.b = spot(at(to)); w.node = to; w.t = 0; } }

  private draw(dt: number) {
    this.clock += dt; const T = this.clock, m = new Matrix4(), q = new Quaternion(), p = new Vector3(), s = new Vector3(1, 1, 1);
    this.lookNow.lerp(this.look, Math.min(1, dt * 3)); if (!this.place && !this.calm && !gsap.isTweening(this.view)) this.spin += dt * 0.018;
    this.seaMat.uniforms.time!.value = T;
    const mv = (n: string) => this.moving.get(n)!;
    mv("crane").rotation.y = Math.sin(T * 0.22) * 1.3; mv("coin").rotation.y = T * 1.4; mv("envelope").position.y = 7 + Math.sin(T * 1.6) * 0.3; mv("envelope").rotation.y = Math.sin(T * 0.8) * 0.5; mv("gear").rotation.z = T * 0.5; mv("halo").rotation.set(T * 0.4, T * 0.7, 0); mv("core").position.y = 3 + Math.sin(T * 1.3) * 0.18; mv("core").rotation.y = T * 0.5; mv("sails").rotation.z = T * 0.55; mv("gantry").position.x = 3 + Math.sin(T * 0.3) * 0.7; mv("wheel").rotation.z = T * 0.12;
    ["balloonA", "balloonB", "balloonC"].forEach((b, i) => { const o = mv(b); o.position.y = [9.4, 13, 7][i]! + Math.sin(T * 0.5 + i * 2) * 0.8; o.rotation.y = T * 0.1 + i; });
    this.sweep.rotation.y = T * 0.5;
    for (let i = 0; i < 12; i++) { const a = T * 0.12 + (i / 12) * Math.PI * 2; m.compose(p.set(Math.sin(-a) * 5.8, 8 + Math.cos(a) * 5.8 - 0.55, 0), q.identity(), s); this.cabins!.setMatrixAt(i, m); } this.cabins!.instanceMatrix.needsUpdate = true;
    for (const c of this.clouds) { c.userData.a += c.userData.v * dt; c.position.x = Math.sin(c.userData.a) * c.userData.R; c.position.z = Math.cos(c.userData.a) * c.userData.R; const near = Math.cos(c.userData.a - this.view.az - this.spin - this.drag); c.scale.setScalar(Math.max(0.001, smooth(Math.min(1, Math.max(0, (0.25 - near) / 0.35))))); }
    for (const b of this.boats) { const a = (b.userData.a += b.userData.v * dt); b.position.set(Math.sin(a) * b.userData.R, -0.75 + Math.sin(T * 1.3 + a) * 0.12, Math.cos(a) * b.userData.R); b.rotation.set(0, a + Math.PI / 2, Math.sin(T + a) * 0.05); }
    { const a = T * 0.085 + 2; this.plane.position.set(Math.sin(a) * 58, 27 + Math.sin(T * 0.4), Math.cos(a) * 58); this.plane.rotation.set(0, a + Math.PI / 2, 0.18); }
    const move = (w: Walker, off: number, bob: number) => { this.stepWalker(w, dt); p.lerpVectors(w.a, w.b, w.t); const a = Math.atan2(w.b.x - w.a.x, w.b.z - w.a.z); q.setFromAxisAngle(Y, a); p.x -= Math.cos(a) * off; p.z += Math.sin(a) * off; p.y = 0.12 + bob; return m.compose(p, q, s); };
    for (let i = 0; i < this.people!.count; i++) { const w = this.walkers[i]!, x = move(w, 0.92 * w.side, Math.abs(Math.sin(T * 7 + i)) * 0.09); this.people!.setMatrixAt(i, x); this.heads!.setMatrixAt(i, x); }
    this.drivers.forEach((w, i) => this.cars!.setMatrixAt(i, move(w, 0.36, 0)));
    for (const x of [this.people!, this.heads!, this.cars!]) x.instanceMatrix.needsUpdate = true;
    this.sparks = this.sparks.filter((f) => { f.life -= dt * 0.55; const a = f.points.geometry.getAttribute("position") as BufferAttribute; for (let i = 0; i < a.count; i++) { a.setXYZ(i, a.getX(i) + f.speed[i * 3]! * dt, a.getY(i) + f.speed[i * 3 + 1]! * dt, a.getZ(i) + f.speed[i * 3 + 2]! * dt); f.speed[i * 3 + 1]! -= dt * 3.6; } a.needsUpdate = true; (f.points.material as PointsMaterial).opacity = Math.max(0, f.life); if (f.life > 0) return true; this.scene.remove(f.points); f.points.geometry.dispose(); (f.points.material as Material).dispose(); return false; });
    if (this.beam.visible) (this.beam.material as ShaderMaterial).uniforms.k!.value = 0.3 + Math.sin(T * 2.4) * 0.12;
    if (this.dirtyShadow > 0 || this.frames % 3 === 0) { this.renderer.shadowMap.needsUpdate = true; this.dirtyShadow--; }
    this.placeCamera(); this.renderer.render(this.scene, this.camera); this.report();
  }

  private report() {
    const v = new Vector3(); this.onFrame(PLACES.map((p) => { v.set(p.x, p.h, p.z); const depth = v.distanceTo(this.camera.position); v.project(this.camera); return { to: p.to, x: (v.x * 0.5 + 0.5) * this.w, y: (0.5 - v.y * 0.5) * this.h, depth, visible: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 }; }));
  }
  dispose() {
    this.stop(); this.disposed = true; gsap.killTweensOf(this.view); gsap.killTweensOf(this.snow);
    this.scene.traverse((o) => { const x = o as Mesh; x.geometry?.dispose?.(); const y = x.material as Material | Material[] | undefined; (Array.isArray(y) ? y : y ? [y] : []).forEach((z) => z.dispose()); }); this.renderer.dispose();
  }
}

/** Where every page lives in the city. Positions are metres from the People tower at the centre; +z is south. */
export interface Place {
  to: string;
  /** What the building is, shown under the page name. */
  what: string;
  x: number; z: number;
  /** Height at which the sign floats. */
  h: number;
  /** Camera: compass angle it looks from (radians, 0 = south), elevation, distance, and height it looks at. */
  az: number; el?: number; dist?: number; look?: number;
  /** Clear ground around the building. */
  pad: number;
  /** Lower numbers keep their full label when signs crowd each other. */
  rank: number;
}

const deg = (d: number) => (d * Math.PI) / 180;

export const PLACES: Place[] = [
  { to: "/employees", what: "The tower", x: 0, z: 0, h: 21, az: deg(28), el: 0.3, dist: 34, look: 8, pad: 5, rank: 1 },
  { to: "/attendance", what: "The clock tower", x: 12, z: -7, h: 17.5, az: deg(52), el: 0.2, dist: 25, look: 9, pad: 4, rank: 1 },
  { to: "/admin", what: "Admin office", x: -12, z: -7, h: 10, az: deg(-28), el: 0.3, dist: 22, look: 3.5, pad: 5, rank: 5 },
  { to: "/reports", what: "The skyline", x: 1, z: -16, h: 16, az: deg(150), el: 0.24, dist: 28, look: 6, pad: 5, rank: 3 },
  { to: "/payroll", what: "The bank", x: -14, z: 7, h: 9, az: deg(-64), el: 0.36, dist: 20, look: 3, pad: 5, rank: 2 },
  { to: "/documents", what: "The library", x: -23, z: -2, h: 8, az: deg(-76), el: 0.3, dist: 20, look: 2.6, pad: 4.6, rank: 4 },
  { to: "/meetings", what: "The amphitheatre", x: 13, z: 8, h: 7, az: deg(38), el: 0.46, dist: 21, look: 1.6, pad: 5.4, rank: 1 },
  { to: "/projects", what: "The building site", x: 24, z: -5, h: 15, az: deg(106), el: 0.26, dist: 27, look: 5.5, pad: 5, rank: 2 },
  { to: "/messages", what: "The post office", x: 1, z: 14, h: 8, az: deg(9), el: 0.28, dist: 18, look: 2.6, pad: 4, rank: 3 },
  { to: "/announcements", what: "The big screen", x: -7, z: 21, h: 10, az: deg(-10), el: 0.18, dist: 20, look: 4, pad: 3.6, rank: 4 },
  { to: "/ai", what: "The glass dome", x: 25, z: 9, h: 10, az: deg(66), el: 0.26, dist: 21, look: 3.6, pad: 5, rank: 2 },
  { to: "/work", what: "The factory", x: 15, z: -20, h: 10, az: deg(140), el: 0.3, dist: 22, look: 3, pad: 5, rank: 5 },
  { to: "/operations", what: "The harbour", x: 28, z: -19, h: 10, az: deg(118), el: 0.34, dist: 25, look: 3, pad: 5, rank: 6 },
  { to: "/corrections", what: "The repair garage", x: -8, z: -27, h: 6.5, az: deg(196), el: 0.32, dist: 18, look: 2, pad: 4, rank: 7 },
  { to: "/performance", what: "The summit", x: -25, z: -19, h: 15, az: deg(-128), el: 0.24, dist: 36, look: 7, pad: 8.5, rank: 4 },
  { to: "/work-from-home", what: "The hill cottage", x: -31, z: 9, h: 8.5, az: deg(-70), el: 0.3, dist: 19, look: 3.4, pad: 4.6, rank: 3 },
  { to: "/calendar", what: "The big wheel", x: -20, z: 22, h: 17, az: deg(-24), el: 0.16, dist: 29, look: 7, pad: 5, rank: 2 },
  { to: "/leave", what: "The beach", x: 12, z: 31, h: 7, az: deg(8), el: 0.34, dist: 22, look: 1.4, pad: 6.5, rank: 1 },
  { to: "/holidays", what: "The balloon field", x: -34, z: -6, h: 18, az: deg(-96), el: 0.12, dist: 28, look: 7.5, pad: 3.6, rank: 5 },
  { to: "/updates", what: "The lighthouse", x: 37, z: 1, h: 16, az: deg(74), el: 0.18, dist: 26, look: 6.5, pad: 3.4, rank: 6 },
  { to: "/security", what: "The fort", x: -13, z: -18, h: 8.5, az: deg(178), el: 0.34, dist: 21, look: 2.6, pad: 4.6, rank: 8 },
  { to: "/profile", what: "Your house", x: -24, z: 12.5, h: 7, az: deg(-48), el: 0.3, dist: 16, look: 2.2, pad: 3.4, rank: 7 },
  { to: "/preferences", what: "The windmill", x: 24, z: 21, h: 12, az: deg(44), el: 0.24, dist: 22, look: 4.6, pad: 4, rank: 8 },
];

const BY_PATH = new Map(PLACES.map((p) => [p.to, p]));

export function placeFor(pathname: string): Place | undefined {
  if (pathname === "/payslip-studio") return BY_PATH.get("/payroll");
  return BY_PATH.get(pathname) ?? PLACES.find((p) => pathname.startsWith(`${p.to}/`));
}

/** Streets between neighbouring places; people and cars travel along these. */
export const STREETS: [string, string][] = [
  ["/employees", "/attendance"], ["/employees", "/admin"], ["/employees", "/payroll"], ["/employees", "/messages"], ["/employees", "/meetings"], ["/employees", "/reports"],
  ["/attendance", "/projects"], ["/attendance", "/reports"], ["/reports", "/work"], ["/work", "/operations"], ["/operations", "/projects"], ["/projects", "/ai"], ["/projects", "/updates"],
  ["/meetings", "/ai"], ["/ai", "/preferences"], ["/meetings", "/messages"], ["/preferences", "/leave"], ["/messages", "/leave"], ["/messages", "/announcements"], ["/announcements", "/calendar"],
  ["/calendar", "/profile"], ["/profile", "/work-from-home"], ["/payroll", "/profile"], ["/payroll", "/documents"], ["/documents", "/admin"], ["/documents", "/holidays"], ["/holidays", "/work-from-home"],
  ["/admin", "/security"], ["/security", "/corrections"], ["/corrections", "/reports"], ["/security", "/performance"], ["/performance", "/holidays"],
];

/** Checks the parcel grid maths against real parcel corners. `npm run verify:grid` */
import { gridLines, latOfY, lngOfX, parcelAt, parcelCenter, parcelRing } from "../src/map/grid";

let failures = 0;
const check = (name: string, ok: boolean) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failures++;
};

// A real parcel from Atlas Earth's tile 14/3740/6733 (Cedar Park, TX): x 957472, y 1723718.
const real = { x: 957472, y: 1723718 };
const c = parcelCenter(real);
check("a parcel's centre falls back inside that parcel", parcelAt(c.lng, c.lat).x === real.x && parcelAt(c.lng, c.lat).y === real.y);
check("Cedar Park, TX is where that parcel should be", Math.abs(c.lat - 30.5) < 0.1 && Math.abs(c.lng + 97.82) < 0.1);
check("the zoom-14 tile 3740/6733 starts at parcel 957440/1723648", Math.abs(lngOfX(3740 * 256) - (3740 / 2 ** 14) * 360 + 180) < 1e-9 && Math.abs(latOfY(6733 * 256) - latOfY(1723648)) < 1e-12);
const ring = parcelRing(real);
check("a parcel is a closed four-corner square", ring.length === 5 && ring[0][0] === ring[4][0] && ring[0][1] === ring[4][1]);
const metres = (ring[1][0] - ring[0][0]) * 111320 * Math.cos((c.lat * Math.PI) / 180);
check("a parcel is about 8 m wide here", metres > 7 && metres < 10);
check("every corner of a parcel maps back to its own cell", ring.slice(0, 4).every(([lng, lat], i) => {
  const eps = 1e-9;
  const p = parcelAt(lng + (i === 1 || i === 2 ? -eps : eps), lat + (i >= 2 ? eps : -eps));
  return p.x === real.x && p.y === real.y;
}));
check("the edge of the world is clamped, not NaN", Number.isFinite(parcelAt(180, 90).x) && parcelAt(-180, -90).x === 0);

const near = gridLines({ west: c.lng - 0.0004, east: c.lng + 0.0004, north: c.lat + 0.0003, south: c.lat - 0.0003 });
const first = near?.features[0].geometry.coordinates ?? [];
check("a close view gets grid lines", first.length > 20);
check("a far view gets no grid lines", gridLines({ west: c.lng - 1, east: c.lng + 1, north: c.lat + 1, south: c.lat - 1 }) === null);

if (failures) throw new Error(`${failures} grid check(s) FAILED`);
console.log("\nAll grid checks passed");

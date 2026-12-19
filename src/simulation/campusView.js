import { FOOTPRINTS } from "./campusPlan.js";

// The rendering and depth raster use the same plan coordinates. Rotate the
// Phahonyothin frontage to the bottom edge, then tilt only in the elevation view.
export const ANGLE = 27.8 * Math.PI / 180;
export const C = Math.cos(ANGLE), S = Math.sin(ANGLE);
export const FRAME = { width: 2000, height: 1140 };
export const BUILDINGS = {
  1: ["อาคาร ดร.สุข พุคยาภรณ์", 230],
  2: ["อาคาร 2 ริมถนนพหลโยธิน", 66],
  3: ["อาคารอเนกประสงค์", 49],
  4: ["อาคาร 4", 68],
  5: ["อาคารสยามบรมราชกุมารี", 245],
  6: ["อาคารวิศวกรรมศาสตร์", 98],
  7: ["ศูนย์อาหาร 1", 32],
  8: ["อาคารสำนักงานกลาง", 25],
  9: ["อาคาร 30 ปี ศรีปทุม", 210],
  10: ["อาคารกิจกรรมนักศึกษา", 105],
  11: ["อาคาร 40 ปี ศรีปทุม", 240],
  12: ["อาคารศูนย์มีเดีย", 93],
};

// Positions are in a reference print of the survey. z is an illustrative height
// expressed at the same scale, never an input to the inundation model.
export function camera(plan, focus) {
  const tilt = plan ? 1 : 0.77;
  const lift = plan ? 0 : 0.72;
  let zoom = plan ? 0.93 : 1;
  let tx = plan ? -182 : -274;
  let ty = plan ? 716 : 777;
  const raw = ([x, y], z = 0) => [x * C + y * S, tilt * (y * C - x * S - z * lift)];
  if (focus === "gate" || focus === "pond") {
    const pond = focus === "pond";
    // Keep both road approaches and the interior junctions in the same shot.
    const [cx,cy] = raw(pond ? [1482,1001] : [1413,1005]);
    zoom = pond ? 5.5 : 2.4;
    tx = FRAME.width / 2 - zoom * cx;
    ty = FRAME.height * (pond ? 0.55 : 0.58) - zoom * cy;
  } else if (focus === "C" || focus === "D") {
    const rear = focus === "D";
    const [cx, cy] = raw(rear ? [1330, 176] : [404, 418]);
    zoom = rear ? 3.5 : 3.25;
    tx = FRAME.width / 2 - zoom * cx;
    ty = FRAME.height * .53 - zoom * cy;
  } else if (focus) {
    // Fit the base, lifted roof and outdoor sample in both camera angles.
    const corners = FOOTPRINTS[focus.id].flatMap(p => [raw(p),raw(p,BUILDINGS[focus.id][1])]);
    corners.push(raw(focus.point));
    const xs = corners.map(p=>p[0]), ys = corners.map(p=>p[1]);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.max(...xs)-left, h = Math.max(...ys)-top;
    zoom = Math.min(4.7, FRAME.width*0.82/w, FRAME.height*0.83/h);
    tx = FRAME.width / 2 - zoom * (left+w/2);
    ty = FRAME.height * 0.52 - zoom * (top+h/2);
  }
  return {
    zoom, lift, tilt, focus,
    point(xy, z) {
      const [x, y] = raw(xy, z);
      return [x * zoom + tx, y * zoom + ty];
    },
    transform(ctx) {
      ctx.translate(tx, ty);
      ctx.scale(zoom, zoom * tilt);
      ctx.rotate(-ANGLE);
    },
  };
}

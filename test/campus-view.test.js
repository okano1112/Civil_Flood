import assert from "node:assert/strict";
import test from "node:test";
import { CAMPUS_POINTS } from "../src/simulation/campusFlood.js";
import { FOOTPRINTS, PERIMETER, POND } from "../src/simulation/campusPlan.js";
import { FRONT_GATE, PARKING_TURN, POND_TURN } from "../src/simulation/campusSurvey.js";
import { BUILDINGS, FRAME, camera } from "../src/simulation/campusView.js";

function inView([x, y], label) {
  assert.ok(x >= 0 && x <= FRAME.width && y >= 0 && y <= FRAME.height, label);
}

test("มุมผังและมุมอาคารครอบคลุมทั้งเขตแปลน ประตู และสระ", () => {
  for (const plan of [false, true]) {
    const overview = camera(plan);
    for (const xy of PERIMETER) inView(overview.point(xy), "ขอบเขตมหาวิทยาลัย " + xy);
    const gate = camera(plan, "gate");
    for (const xy of [FRONT_GATE.inlet, FRONT_GATE.inside, POND_TURN, PARKING_TURN]) {
      inView(gate.point(xy), "บริเวณทางเข้า " + xy);
    }
    const pond = camera(plan, "pond");
    for (const xy of [...POND, [1552, 934]]) inView(pond.point(xy), "สระและป้าย " + xy);
  }
});

test("ซูมแต่ละอาคารแล้วเห็นหลังคา ฐาน และจุดวัดที่สัมพันธ์กัน", () => {
  for (const building of CAMPUS_POINTS) {
    const { id, roof, point } = building;
    const height = BUILDINGS[id][1];
    for (const plan of [true, false]) {
      const view = camera(plan, building);
      inView(view.point(point), "จุดวัดอาคาร " + id);
      for (const xy of FOOTPRINTS[id]) {
        inView(view.point(xy, height), "หลังคาอาคาร " + id);
        inView(view.point(xy), "ฐานอาคาร " + id);
      }
      if (plan) assert.deepEqual(view.point(roof), view.point(roof, height));
      else assert.ok(view.point(roof)[1] > view.point(roof, height)[1]);
    }
  }
});

import * as THREE from "three";
import { CAMPUS } from "../simulation/campusFlood.js";
import { METRES_PER_PIXEL } from "../simulation/campusPlan.js";
import {
  FRONT_GATE,
  EXIT_GATE,
  BUILDING_10_GATE,
} from "../simulation/campusSurvey.js";

export const CONTROL_POINTS = [
  {
    name: "A · จุดถนนด้านในทางเข้า",
    point: FRONT_GATE.inside,
    levelMm: FRONT_GATE.insideMm,
  },
  {
    name: "B · จุดถนนด้านในทางออกข้างสระ",
    point: EXIT_GATE.inside,
    levelMm: EXIT_GATE.insideMm,
  },
  {
    name: "D · จุดถนนด้านในหลังอาคาร 10",
    point: BUILDING_10_GATE.inside,
    levelMm: BUILDING_10_GATE.insideMm,
  },
];

// เกณฑ์ตรวจความสอดคล้องของจุดที่เลือก ไม่ใช่ค่ารับรองความแม่นยำสำรวจ
const MAX_HORIZONTAL_ERROR_M = 1;
const MAX_VERTICAL_ERROR_M = 0.1;

/**
 * จับคู่พิกัดแปลนกับพิกัด world ของ GLB ที่ viewer จัดไว้กลางฉากแล้ว
 *
 * สมมติฐาน:
 * - GLB ใช้แกน Y ขึ้น
 * - สเกลแนวนอนและแนวตั้งเท่ากัน
 * - ไม่มีการบิด/ยืดโมเดลต่างสัดส่วน
 *
 * ทดสอบทั้งสองทิศของแกนแปลน เพื่อรองรับแปลนที่ y ชี้ลง
 */
export function fitRegistration(picks) {
  if (
    !Array.isArray(picks) ||
    picks.length !== CONTROL_POINTS.length ||
    !picks.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 3 &&
        p.every(Number.isFinite),
    )
  ) {
    throw new Error("ต้องเลือกจุดอ้างอิงบนโมเดลให้ครบ 3 จุด");
  }

  const n = CONTROL_POINTS.length;
  const average = (values) =>
    values.reduce((sum, value) => sum + value, 0) / n;

  const px = average(CONTROL_POINTS.map((p) => p.point[0]));
  const py = average(CONTROL_POINTS.map((p) => p.point[1]));
  const wx = average(picks.map((p) => p[0]));
  const wz = average(picks.map((p) => p[2]));

  const candidates = [];

  for (const mirror of [1, -1]) {
    let denominator = 0;
    let real = 0;
    let imaginary = 0;

    CONTROL_POINTS.forEach(({ point }, index) => {
      const u = point[0] - px;
      const v = (point[1] - py) * mirror;
      const x = picks[index][0] - wx;
      const z = picks[index][2] - wz;

      denominator += u * u + v * v;
      real += u * x + v * z;
      imaginary += u * z - v * x;
    });

    if (denominator <= 0) continue;

    const r = real / denominator;
    const q = imaginary / denominator;
    const unitsPerPixel = Math.hypot(r, q);

    if (!Number.isFinite(unitsPerPixel) || unitsPerPixel <= 1e-9) {
      continue;
    }

    const a = r;
    const b = -q * mirror;
    const c = q;
    const d = r * mirror;

    const tx = wx - a * px - b * py;
    const tz = wz - c * px - d * py;
    const unitsPerMetre = unitsPerPixel / METRES_PER_PIXEL;

    const baseY = average(
      CONTROL_POINTS.map(
        (point, index) =>
          picks[index][1] -
          (point.levelMm / 1000) * unitsPerMetre,
      ),
    );

    let horizontalSquared = 0;
    let verticalSquared = 0;

    CONTROL_POINTS.forEach(({ point, levelMm }, index) => {
      const predictedX = a * point[0] + b * point[1] + tx;
      const predictedZ = c * point[0] + d * point[1] + tz;
      const predictedY = baseY + (levelMm / 1000) * unitsPerMetre;

      horizontalSquared +=
        (predictedX - picks[index][0]) ** 2 +
        (predictedZ - picks[index][2]) ** 2;

      verticalSquared += (predictedY - picks[index][1]) ** 2;
    });

    candidates.push({
      a,
      b,
      c,
      d,
      tx,
      tz,
      baseY,
      unitsPerMetre,
      horizontalSquared,
      errorXY: Math.sqrt(horizontalSquared / n) / unitsPerMetre,
      errorY: Math.sqrt(verticalSquared / n) / unitsPerMetre,
    });
  }

  candidates.sort(
    (left, right) =>
      left.horizontalSquared - right.horizontalSquared,
  );

  const best = candidates[0];

  if (!best) {
    throw new Error("จุดอ้างอิงไม่เพียงพอสำหรับคำนวณสเกลโมเดล");
  }

  if (
    best.errorXY > MAX_HORIZONTAL_ERROR_M ||
    best.errorY > MAX_VERTICAL_ERROR_M
  ) {
    throw new Error(
      `จุดอ้างอิงไม่สอดคล้องกัน: แนวราบ ${best.errorXY.toFixed(2)} ม. ` +
        `แนวดิ่ง ${best.errorY.toFixed(2)} ม. ` +
        "เลือกจุดบนพื้นถนนใหม่ หรือตรวจระดับและสเกลของ GLB",
    );
  }

  return best;
}

export function createCampusWater() {
  const cols = Math.ceil(CAMPUS.width / CAMPUS.cell);
  const rows = Math.ceil(CAMPUS.height / CAMPUS.cell);
  const capacity = cols * rows;

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);

  const depths = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity),
    1,
  );
  depths.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("waterDepth", depths);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: { value: 0 },
      uUnitsPerMetre: { value: 1 },
    },
    vertexShader: `
      attribute float waterDepth;

      uniform float uUnitsPerMetre;

      varying float vDepth;
      varying vec3 vWorld;
      varying vec2 vMetres;

      void main() {
        vec4 instancePosition = instanceMatrix * vec4(position, 1.0);
        vec4 worldPosition = modelMatrix * instancePosition;

        vDepth = waterDepth;
        vWorld = worldPosition.xyz;
        vMetres = worldPosition.xz / uUnitsPerMetre;

        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;

      varying float vDepth;
      varying vec3 vWorld;
      varying vec2 vMetres;

      void main() {
        // เปลี่ยน normal เพื่อให้เกิดระลอกแสง
        // ไม่ขยับ geometry จึงไม่เปลี่ยนระดับน้ำเชิงตัวเลข
        float nx =
          0.035 * cos(vMetres.x * 3.1 + uTime * 1.4) +
          0.018 * cos((vMetres.x + vMetres.y) * 5.3 - uTime);

        float nz =
          0.035 * sin(vMetres.y * 2.7 - uTime * 1.2);

        vec3 normal = normalize(vec3(-nx, 1.0, -nz));
        vec3 viewDirection = normalize(cameraPosition - vWorld);
        vec3 lightDirection = normalize(vec3(0.4, 1.0, 0.3));

        float facing = clamp(dot(normal, viewDirection), 0.0, 1.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);

        vec3 shallow = vec3(0.12, 0.46, 0.57);
        vec3 deep = vec3(0.025, 0.16, 0.23);
        vec3 sky = vec3(0.62, 0.74, 0.84);

        float depthMix = clamp(vDepth / 0.5, 0.0, 1.0);
        vec3 color = mix(shallow, deep, depthMix);
        color = mix(color, sky, fresnel * 0.75);

        vec3 halfVector = normalize(lightDirection + viewDirection);
        float highlight =
          pow(max(dot(normal, halfVector), 0.0), 110.0);

        color += vec3(highlight * 0.4);

        float alpha = mix(
          0.35,
          0.82,
          smoothstep(0.0, 0.5, vDepth)
        );

        gl_FragColor = vec4(color, alpha);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(
    geometry,
    material,
    capacity,
  );

  mesh.name = "campus-flood-water";
  mesh.count = 0;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const matrix = new THREE.Matrix4();

  let registration = null;
  let frame = null;
  let paused = true;
  let dirty = false;

  function rebuild() {
    dirty = false;
    mesh.count = 0;
    mesh.visible = false;

    if (!registration || !frame) return;

    if (
      frame.cols !== cols ||
      frame.rows !== rows ||
      frame.depth.length !== capacity
    ) {
      console.error("ขนาดกริดน้ำไม่ตรงกับ CAMPUS");
      return;
    }

    const {
      a,
      b,
      c,
      d,
      tx,
      tz,
      baseY,
      unitsPerMetre,
    } = registration;

    material.uniforms.uUnitsPerMetre.value = unitsPerMetre;

    let count = 0;

    for (let k = 0; k < frame.cells; k += 1) {
      const index = frame.order[k];
      const depthMm = frame.depth[index];

      if (!(depthMm > 0)) continue;

      const x = (index % cols + 0.5) * CAMPUS.cell;
      const y = (Math.floor(index / cols) + 0.5) * CAMPUS.cell;
      const groundMm = frame.groundAt([x, y]);

      // ใน campusFlood เดิม ground = 0 หมายถึงพื้นที่ถูกกันออก
      if (!(groundMm > 0)) continue;

      const worldX = a * x + b * y + tx;
      const worldZ = c * x + d * y + tz;
      const worldY =
        baseY + ((groundMm + depthMm) / 1000) * unitsPerMetre;

      matrix.set(
        a * CAMPUS.cell, 0, b * CAMPUS.cell, worldX,
        0, 1, 0, worldY,
        c * CAMPUS.cell, 0, d * CAMPUS.cell, worldZ,
        0, 0, 0, 1,
      );

      mesh.setMatrixAt(count, matrix);
      depths.setX(count, depthMm / 1000);
      count += 1;
    }

    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    depths.needsUpdate = true;
  }

  return {
    mesh,

    setRegistration(next) {
      registration = next;
      dirty = true;
    },

    setFrame(next, isPaused = true) {
      frame = next;
      paused = isPaused;
      dirty = true;
    },

    update(deltaSeconds) {
      if (dirty) rebuild();

      if (!paused) {
        material.uniforms.uTime.value += deltaSeconds;
      }
    },

    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const marker = "// campus-3d-copy-paste:v1";

function read(relative) {
  const filename = path.join(root, relative);
  if (!fs.existsSync(filename)) {
    throw new Error("ไม่พบไฟล์ " + relative);
  }
  return fs.readFileSync(filename, "utf8").replace(/\r\n/g, "\n");
}

function replaceOne(source, pattern, replacement, description) {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : pattern.flags + "g";
  const matches = [...source.matchAll(new RegExp(pattern.source, flags))];

  if (matches.length !== 1) {
    throw new Error(
      "ซอร์สไม่ตรงกับชุดที่รองรับ: " + description +
      "\nยังไม่ได้แก้ไฟล์งาน กรุณาส่งข้อความนี้กลับมา"
    );
  }
  return source.replace(pattern, replacement);
}

if (!fs.existsSync(path.join(root, "package.json"))) {
  throw new Error(
    "ให้วาง install-campus-3d.mjs ไว้ตำแหน่งเดียวกับ package.json"
  );
}

[
  "src/simulation/GateLab.jsx",
  "src/simulation/CampusScene.jsx",
  "src/simulation/campusFlood.js",
  "src/simulation/campusPlan.js",
  "src/simulation/campusSurvey.js",
  "src/simulation/canalRoute.js",
  "src/simulation/DebugContext.js",
  "src/pages/Model3DPage.jsx",
  "src/config.js",
].forEach(read);

let gateLab = read("src/simulation/GateLab.jsx");

if (gateLab.includes(marker)) {
  throw new Error(
    "ติดตั้งชุดนี้แล้ว จึงหยุดเพื่อไม่เขียนทับการแก้ไขภายหลัง"
  );
}

gateLab = replaceOne(
  gateLab,
  /^import\s+\{\s*CampusScene\s*\}\s+from\s+["']\.\/CampusScene(?:\.jsx)?["'];?\s*$/m,
  'import { CampusSimulationView as CampusScene } from "./CampusSimulationView.jsx";',
  "import CampusScene ใน GateLab.jsx"
);

gateLab = replaceOne(
  gateLab,
  /export function GateLab\(\{\s*input,\s*setInput\s*\}\)\s*\{/,
  'export function GateLab({ input, setInput, initialView = "2.5d" }) {',
  "พารามิเตอร์ของ GateLab"
);

gateLab = replaceOne(
  gateLab,
  /<CampusScene\s+flood=\{flood\}\s+paused=\{paused\}\s+progress=\{campusProgress\}>/,
  '<CampusScene flood={flood} paused={paused} progress={campusProgress} initialView={initialView}>',
  "ส่วนแสดง CampusScene"
);

gateLab = replaceOne(
  gateLab,
  /panel\.querySelector\(["']\.campus-map["']\)\.getBoundingClientRect\(\)\.bottom/,
  'panel.querySelector(".campus-map, .campus3d-stage")?.getBoundingClientRect().bottom',
  "การเลื่อนหน้าจอไปยังฉากจำลอง"
);

gateLab = marker + "\n" + gateLab;

const files = new Map();

files.set("src/simulation/GateLab.jsx", gateLab);

files.set("src/three/campusFloodViewer.js", String.raw`
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { CAMPUS } from "../simulation/campusFlood.js";
import { METRES_PER_PIXEL } from "../simulation/campusPlan.js";
import {
  FRONT_GATE,
  EXIT_GATE,
  BUILDING_10_GATE,
} from "../simulation/campusSurvey.js";

export const LANDMARKS = [
  { code: "A", name: "พื้นถนนด้านในทางเข้าหน้า", site: FRONT_GATE },
  { code: "B", name: "พื้นถนนด้านในทางออกข้างสระ", site: EXIT_GATE },
  { code: "D", name: "พื้นถนนด้านในหลังอาคาร 10", site: BUILDING_10_GATE },
];

// เกณฑ์คัดกรองการคลิกจุด ไม่ใช่ค่ารับรองความแม่นยำสำรวจ
const MAX_XY_ERROR_M = 1;
const MAX_Y_ERROR_M = 0.1;

export function fitAlignment(picks) {
  if (
    !Array.isArray(picks) ||
    picks.length !== 3 ||
    !picks.every(p =>
      Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
    )
  ) {
    throw new Error("ต้องเลือกจุดอ้างอิงให้ครบ 3 จุด");
  }

  const mean = values => values.reduce((a, b) => a + b, 0) / 3;
  const px = mean(LANDMARKS.map(p => p.site.inside[0]));
  const py = mean(LANDMARKS.map(p => p.site.inside[1]));
  const wx = mean(picks.map(p => p[0]));
  const wz = mean(picks.map(p => p[2]));
  const candidates = [];

  // รองรับทั้งแปลนแกน y ขึ้นและแปลนแกน y ลง
  for (const mirror of [1, -1]) {
    let denominator = 0;
    let real = 0;
    let imaginary = 0;

    LANDMARKS.forEach(({ site }, index) => {
      const u = site.inside[0] - px;
      const v = (site.inside[1] - py) * mirror;
      const x = picks[index][0] - wx;
      const z = picks[index][2] - wz;
      denominator += u * u + v * v;
      real += u * x + v * z;
      imaginary += u * z - v * x;
    });

    const r = real / denominator;
    const q = imaginary / denominator;
    const unitsPerMetre = Math.hypot(r, q) / METRES_PER_PIXEL;
    if (!Number.isFinite(unitsPerMetre) || unitsPerMetre <= 1e-9) {
      continue;
    }

    const a = r;
    const b = -q * mirror;
    const c = q;
    const d = r * mirror;
    const tx = wx - a * px - b * py;
    const tz = wz - c * px - d * py;

    const baseY = mean(
      LANDMARKS.map(({ site }, index) =>
        picks[index][1] - site.insideMm / 1000 * unitsPerMetre
      )
    );

    let xySquared = 0;
    let ySquared = 0;

    LANDMARKS.forEach(({ site }, index) => {
      const [x, y] = site.inside;
      xySquared +=
        (a * x + b * y + tx - picks[index][0]) ** 2 +
        (c * x + d * y + tz - picks[index][2]) ** 2;

      ySquared += (
        baseY + site.insideMm / 1000 * unitsPerMetre -
        picks[index][1]
      ) ** 2;
    });

    candidates.push({
      a, b, c, d, tx, tz, baseY, unitsPerMetre,
      errorXY: Math.sqrt(xySquared / 3) / unitsPerMetre,
      errorY: Math.sqrt(ySquared / 3) / unitsPerMetre,
    });
  }

  candidates.sort((a, b) => a.errorXY - b.errorXY);
  const result = candidates[0];

  if (!result) {
    throw new Error("คำนวณสเกลไม่ได้ กรุณาเลือกจุดใหม่");
  }

  if (
    result.errorXY > MAX_XY_ERROR_M ||
    result.errorY > MAX_Y_ERROR_M
  ) {
    throw new Error(
      "จุดไม่สอดคล้องกัน: แนวราบ " +
      result.errorXY.toFixed(2) +
      " ม. / แนวดิ่ง " +
      result.errorY.toFixed(2) +
      " ม. กรุณาเลือกพื้นถนนให้ตรงจุด หรือตรวจระดับของ GLB"
    );
  }

  return result;
}

const vertexShader = [
  "attribute float floodDepth;",
  "uniform float uUnits;",
  "varying float vDepth;",
  "varying vec3 vWorld;",
  "varying vec2 vMetres;",
  "void main() {",
  "  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);",
  "  vWorld = world.xyz;",
  "  vMetres = world.xz / uUnits;",
  "  vDepth = floodDepth;",
  "  gl_Position = projectionMatrix * viewMatrix * world;",
  "}",
].join("\n");

const fragmentShader = [
  "uniform float uTime;",
  "varying float vDepth;",
  "varying vec3 vWorld;",
  "varying vec2 vMetres;",
  "void main() {",
  "  float nx = 0.035 * cos(vMetres.x * 3.1 + uTime * 1.4);",
  "  nx += 0.018 * cos((vMetres.x + vMetres.y) * 5.3 - uTime);",
  "  float nz = 0.035 * sin(vMetres.y * 2.7 - uTime * 1.2);",
  "  vec3 normal = normalize(vec3(-nx, 1.0, -nz));",
  "  vec3 viewDir = normalize(cameraPosition - vWorld);",
  "  vec3 lightDir = normalize(vec3(0.4, 1.0, 0.3));",
  "  float facing = clamp(dot(normal, viewDir), 0.0, 1.0);",
  "  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);",
  "  vec3 shallow = vec3(0.12, 0.46, 0.57);",
  "  vec3 deep = vec3(0.025, 0.16, 0.23);",
  "  vec3 sky = vec3(0.62, 0.74, 0.84);",
  "  vec3 color = mix(shallow, deep, clamp(vDepth / 0.5, 0.0, 1.0));",
  "  color = mix(color, sky, fresnel * 0.75);",
  "  vec3 halfVector = normalize(lightDir + viewDir);",
  "  float highlight = pow(max(dot(normal, halfVector), 0.0), 110.0);",
  "  color += vec3(highlight * 0.4);",
  "  float alpha = mix(0.35, 0.82, smoothstep(0.0, 0.5, vDepth));",
  "  gl_FragColor = vec4(color, alpha);",
  "  #include <tonemapping_fragment>",
  "  #include <colorspace_fragment>",
  "}",
].join("\n");

function release(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  root.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    const list = Array.isArray(object.material)
      ? object.material
      : [object.material];

    for (const material of list) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture) textures.add(value);
      }
    }
  });

  textures.forEach(texture => texture.dispose());
  materials.forEach(material => material.dispose());
  geometries.forEach(geometry => geometry.dispose());
}

export function createFloodModelViewer(
  container,
  modelUrl,
  { onLoad, onProgress, onError } = {}
) {
  let disposed = false;
  let model = null;
  let radius = 1;
  let alignment = null;
  let frame = null;
  let paused = true;
  let dirty = true;
  let previousTime = null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(50, 100, 50);
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.005;

  const cols = Math.ceil(CAMPUS.width / CAMPUS.cell);
  const rows = Math.ceil(CAMPUS.height / CAMPUS.cell);
  const capacity = cols * rows;

  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.rotateX(-Math.PI / 2);

  const depths = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity),
    1
  );
  depths.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("floodDepth", depths);

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      uTime: { value: 0 },
      uUnits: { value: 1 },
    },
    vertexShader,
    fragmentShader,
  });

  const water = new THREE.InstancedMesh(geometry, material, capacity);
  water.name = "campus-flood-water";
  water.count = 0;
  water.visible = false;
  water.frustumCulled = false;
  water.renderOrder = 2;
  water.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(water);

  const marks = new THREE.Group();
  scene.add(marks);

  const matrix = new THREE.Matrix4();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function rebuildWater() {
    dirty = false;
    water.count = 0;
    water.visible = false;

    if (!frame || !alignment) return;

    if (
      frame.cols !== cols ||
      frame.rows !== rows ||
      frame.depth.length !== capacity
    ) {
      console.error("กริดน้ำไม่ตรงกับ CAMPUS จึงไม่แสดงชั้นน้ำ");
      return;
    }

    const {
      a, b, c, d, tx, tz, baseY, unitsPerMetre,
    } = alignment;

    material.uniforms.uUnits.value = unitsPerMetre;
    let count = 0;

    for (let k = 0; k < frame.cells; k++) {
      const index = frame.order[k];
      const depthMm = frame.depth[index];
      if (!(depthMm > 0)) continue;

      const x = (index % cols + 0.5) * CAMPUS.cell;
      const y = (Math.floor(index / cols) + 0.5) * CAMPUS.cell;
      const groundMm = frame.groundAt([x, y]);

      // ระบบเดิมใช้ ground = 0 สำหรับพื้นที่ที่ถูกกันออก
      if (!(groundMm > 0)) continue;

      const worldX = a * x + b * y + tx;
      const worldZ = c * x + d * y + tz;
      const worldY =
        baseY + (groundMm + depthMm) / 1000 * unitsPerMetre;

      matrix.set(
        a * CAMPUS.cell, 0, b * CAMPUS.cell, worldX,
        0, 1, 0, worldY,
        c * CAMPUS.cell, 0, d * CAMPUS.cell, worldZ,
        0, 0, 0, 1
      );

      water.setMatrixAt(count, matrix);
      depths.setX(count, depthMm / 1000);
      count++;
    }

    water.count = count;
    water.visible = count > 0;
    water.instanceMatrix.needsUpdate = true;
    depths.needsUpdate = true;
  }

  function resetView() {
    if (!model) return;
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
    const distance =
      radius / Math.sin(Math.min(halfV, halfH)) * 1.05;

    camera.position
      .set(1, 0.8, 1)
      .normalize()
      .multiplyScalar(distance);

    controls.target.set(0, 0, 0);
    controls.update();
  }

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height || disposed) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    modelUrl,
    gltf => {
      if (disposed) {
        release(gltf.scene);
        return;
      }

      model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      model.position.sub(box.getCenter(new THREE.Vector3()));
      scene.add(model);
      model.updateMatrixWorld(true);

      radius = box.getSize(new THREE.Vector3()).length() / 2 || 1;
      camera.near = radius / 500;
      camera.far = radius * 20;
      camera.updateProjectionMatrix();
      controls.maxDistance = radius * 10;
      resetView();
      onLoad?.();
    },
    event => {
      if (disposed || !event.lengthComputable || !event.total) return;
      onProgress?.(
        Math.min(100, Math.round(event.loaded / event.total * 100))
      );
    },
    error => {
      if (disposed) return;
      console.error("โหลดโมเดล 3D ไม่สำเร็จ", error);
      onError?.(error);
    }
  );

  renderer.setAnimationLoop(now => {
    if (disposed) return;
    const delta = previousTime === null
      ? 0
      : Math.min(0.1, Math.max(0, (now - previousTime) / 1000));

    previousTime = now;
    controls.update();

    if (dirty) rebuildWater();

    // ระลอกเป็นเอฟเฟกต์แสง ไม่ขยับระดับน้ำของแบบจำลอง
    if (!paused) material.uniforms.uTime.value += delta;

    renderer.render(scene, camera);
  });

  function setMarkers(points) {
    release(marks);
    marks.clear();

    for (const point of points) {
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(radius / 350, 12, 8),
        new THREE.MeshBasicMaterial({
          color: 0xff5533,
          depthTest: false,
        })
      );
      dot.position.fromArray(point);
      dot.renderOrder = 10;
      marks.add(dot);
    }
  }

  function pickPoint(clientX, clientY) {
    if (!model || disposed) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    pointer.set(
      (clientX - rect.left) / rect.width * 2 - 1,
      -(clientY - rect.top) / rect.height * 2 + 1
    );

    camera.updateMatrixWorld();
    model.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);

    // เลือกเฉพาะ GLB ไม่เลือกโดนชั้นน้ำหรือหมุด
    return raycaster.intersectObject(model, true)[0]
      ?.point.toArray() ?? null;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    renderer.setAnimationLoop(null);
    controls.dispose();

    scene.remove(water);
    water.dispose();
    geometry.dispose();
    material.dispose();
    release(scene);

    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    model = null;
  }

  return {
    resetView,
    pickPoint,
    setMarkers,
    dispose,
    setFrame(nextFrame, isPaused) {
      frame = nextFrame;
      paused = isPaused;
      dirty = true;
    },
    setAlignment(nextAlignment) {
      alignment = nextAlignment;
      dirty = true;
    },
  };
}
`.trimStart());

files.set("src/simulation/CampusFlood3D.jsx", String.raw`
import { useEffect, useRef, useState } from "react";
import { MODEL_3D_URL } from "../config.js";
import {
  createFloodModelViewer,
  fitAlignment,
  LANDMARKS,
} from "../three/campusFloodViewer.js";
import { FOOTPRINTS, PERIMETER } from "./campusPlan.js";

const STORAGE_KEY = "civil-flood:alignment:v1:" + MODEL_3D_URL;

function loadAlignment() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? fitAlignment(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

function CalibrationPlan({ current }) {
  return (
    <svg
      className="campus3d-plan"
      viewBox="200 50 1700 1320"
      role="img"
      aria-label="ตำแหน่งจุดอ้างอิง A B และ D"
    >
      <polygon
        points={PERIMETER.map(p => p.join(",")).join(" ")}
        fill="#edf2eb"
        stroke="#75816f"
        strokeWidth="4"
      />

      {Object.entries(FOOTPRINTS).map(([id, points]) => {
        const x = points.reduce((sum, p) => sum + p[0], 0) /
          points.length;
        const y = points.reduce((sum, p) => sum + p[1], 0) /
          points.length;

        return (
          <g key={id}>
            <polygon
              points={points.map(p => p.join(",")).join(" ")}
              fill="#c7ced5"
              stroke="#6b7280"
              strokeWidth="2"
            />
            <text
              x={x}
              y={y}
              textAnchor="middle"
              fontSize="28"
              fill="#111827"
            >
              {id}
            </text>
          </g>
        );
      })}

      {LANDMARKS.map(({ code, site }, index) => (
        <g key={code}>
          <circle
            cx={site.inside[0]}
            cy={site.inside[1]}
            r="15"
            fill={index === current ? "#dc2626" : "#2563eb"}
            stroke="white"
            strokeWidth="4"
          />
          <text
            x={site.inside[0] + 24}
            y={site.inside[1] - 18}
            fontSize="32"
            fontWeight="bold"
            fill="#111827"
          >
            {index + 1} · {code}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function CampusFlood3D({
  flood,
  paused,
  children,
}) {
  const mountRef = useRef(null);
  const viewerRef = useRef(null);
  const pointerStart = useRef(null);

  const [status, setStatus] = useState("loading");
  const [percent, setPercent] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [alignment, setAlignment] = useState(loadAlignment);
  const [picks, setPicks] = useState(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let viewer;
    let alive = true;

    try {
      viewer = createFloodModelViewer(
        mountRef.current,
        MODEL_3D_URL,
        {
          onProgress: value => {
            if (alive) setPercent(value);
          },
          onLoad: () => {
            if (alive) setStatus("ready");
          },
          onError: () => {
            if (alive) setStatus("error");
          },
        }
      );
      viewerRef.current = viewer;
    } catch (error) {
      console.error(error);
      // แจ้งผลผ่าน microtask หลังสร้าง viewer ไม่สำเร็จ
      queueMicrotask(() => {
        if (alive) setStatus("error");
      });
    }

    return () => {
      alive = false;
      if (viewerRef.current === viewer) viewerRef.current = null;
      viewer?.dispose();
    };
  }, [attempt]);

  useEffect(() => {
    viewerRef.current?.setFrame(flood, paused);
  }, [flood, paused, attempt]);

  useEffect(() => {
    viewerRef.current?.setAlignment(alignment);
  }, [alignment, attempt]);

  function startCalibration() {
    setAlignment(null);
    setPicks([]);
    setMessage("");
    viewerRef.current?.setMarkers([]);

    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ยังจับคู่ในหน้านี้ได้ แม้ browser ไม่อนุญาตให้บันทึก
    }
  }

  function pointerDown(event) {
    pointerStart.current =
      event.isPrimary && event.button === 0
        ? [event.clientX, event.clientY]
        : null;
  }

  function pointerUp(event) {
    const start = pointerStart.current;
    pointerStart.current = null;

    if (
      !start ||
      picks === null ||
      status !== "ready" ||
      !event.isPrimary ||
      event.button !== 0
    ) return;

    // การลากหมุนกล้องไม่นับเป็นการเลือกจุด
    if (
      Math.hypot(
        event.clientX - start[0],
        event.clientY - start[1]
      ) > 6
    ) return;

    const point = viewerRef.current?.pickPoint(
      event.clientX,
      event.clientY
    );

    if (!point) {
      setMessage("คลิกไม่โดนโมเดล กรุณาเลือกบนพื้นถนน");
      return;
    }

    const next = [...picks, point];
    viewerRef.current?.setMarkers(next);
    setMessage("");

    if (next.length < LANDMARKS.length) {
      setPicks(next);
      return;
    }

    try {
      const result = fitAlignment(next);
      setAlignment(result);
      setPicks(null);
      viewerRef.current?.setMarkers([]);

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setMessage("จับคู่พิกัดแล้ว และบันทึกไว้ใน browser นี้");
      } catch {
        setMessage(
          "จับคู่แล้ว แต่ browser ไม่ให้บันทึก ต้องจับคู่ใหม่เมื่อเปิดหน้าอีกครั้ง"
        );
      }
    } catch (error) {
      setMessage(error.message);
      setPicks([]);
      viewerRef.current?.setMarkers([]);
    }
  }

  function retry() {
    setStatus("loading");
    setPercent(null);
    setPicks(null);
    setAttempt(value => value + 1);
  }

  return (
    <div className="campus-scene campus3d-root">
      <div className="campus3d-tools">
        <button
          type="button"
          disabled={status !== "ready"}
          onClick={() => viewerRef.current?.resetView()}
        >
          รีเซ็ตมุมมอง
        </button>

        <button
          type="button"
          disabled={status !== "ready"}
          onClick={startCalibration}
        >
          {alignment ? "จับคู่พิกัดใหม่" : "จับคู่แปลนกับโมเดล"}
        </button>

        {picks !== null && (
          <button
            type="button"
            onClick={() => {
              setPicks(null);
              viewerRef.current?.setMarkers([]);
            }}
          >
            ยกเลิกการเลือกจุด
          </button>
        )}
      </div>

      {picks !== null && (
        <div className="campus3d-calibration">
          <div>
            <strong>
              เลือกจุด {picks.length + 1}/3 ·{" "}
              {LANDMARKS[picks.length].code} ·{" "}
              {LANDMARKS[picks.length].name}
            </strong>
            <p>
              ดูจุดสีแดงบนแปลน แล้วคลิกตำแหน่งเดียวกันบนพื้นถนน
              ในโมเดลด้านล่าง ไม่เลือกหลังคาหรือขอบทาง
              ลากปรับมุมกล้องก่อนคลิกได้
            </p>
          </div>
          <CalibrationPlan current={picks.length} />
        </div>
      )}

      <div
        className="campus3d-stage"
        onPointerDownCapture={pointerDown}
        onPointerUpCapture={pointerUp}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
      >
        <div ref={mountRef} className="campus3d-canvas" />

        {status !== "ready" && (
          <div className="campus3d-overlay" role="status">
            {status === "loading"
              ? "กำลังโหลดโมเดล" +
                (percent === null ? "…" : " " + percent + "%")
              : "โหลดโมเดลไม่ได้ หรืออุปกรณ์ไม่รองรับ WebGL"}
          </div>
        )}
      </div>

      {status === "error" && (
        <button
          type="button"
          className="campus3d-retry"
          onClick={retry}
        >
          ลองโหลดใหม่
        </button>
      )}

      {!alignment && picks === null && status === "ready" && (
        <p className="campus3d-notice">
          กดจับคู่แปลนกับโมเดลก่อน ระบบยังไม่แสดงน้ำ
          เพื่อป้องกันตำแหน่งและระดับน้ำคลาดเคลื่อน
        </p>
      )}

      {alignment && (
        <p className="campus3d-note">
          RMS จุดจับคู่: แนวราบ {alignment.errorXY.toFixed(2)} ม.
          {" · "}แนวดิ่ง {alignment.errorY.toFixed(2)} ม.
          {" "}ค่านี้ไม่ใช่การรับรองความแม่นยำทั้งพื้นที่
        </p>
      )}

      {message && (
        <p className="campus3d-notice" role="status">
          {message}
        </p>
      )}

      <p className="campus3d-note">
        น้ำภายในมหาวิทยาลัยใช้ผลคำนวณเดียวกับ 2.5D
        สีและระลอกเป็นเอฟเฟกต์ภาพ ไม่ใช่ค่าความเร็วการไหล
        หากเปลี่ยนไฟล์ GLB ต้องจับคู่พิกัดใหม่
      </p>

      {children}
    </div>
  );
}
`.trimStart());

files.set("src/simulation/CampusSimulationView.jsx", String.raw`
import { lazy, Suspense, useState } from "react";
import { CampusScene } from "./CampusScene.jsx";
import "./campusFlood3d.css";

const CampusFlood3D = lazy(() => import("./CampusFlood3D.jsx"));

export function CampusSimulationView({
  initialView = "2.5d",
  ...props
}) {
  const [view, setView] = useState(
    initialView === "3d" ? "3d" : "2.5d"
  );

  return (
    <div
      className={
        "campus3d-wrapper" +
        (view === "3d" ? " campus3d-active" : "")
      }
    >
      <div
        className="campus3d-switch"
        role="group"
        aria-label="รูปแบบการแสดงผล"
      >
        <button
          type="button"
          aria-pressed={view === "2.5d"}
          onClick={() => setView("2.5d")}
        >
          2.5D
        </button>
        <button
          type="button"
          aria-pressed={view === "3d"}
          onClick={() => setView("3d")}
        >
          3D
        </button>
      </div>

      {view === "3d" ? (
        <Suspense fallback={<p role="status">กำลังเปิดมุมมอง 3D…</p>}>
          <CampusFlood3D {...props} />
        </Suspense>
      ) : (
        <CampusScene {...props} />
      )}
    </div>
  );
}
`.trimStart());

files.set("src/simulation/campusFlood3d.css", String.raw`
.campus3d-page,
.campus3d-wrapper,
.campus3d-root {
  min-width: 0;
}

.campus3d-page > header {
  margin-bottom: 1rem;
}

.campus3d-page > header h1 {
  margin: 0 0 0.4rem;
  font-size: 1.4rem;
  font-weight: 700;
}

.campus3d-page > header p {
  margin: 0;
  opacity: 0.8;
}

.campus3d-switch,
.campus3d-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  margin-bottom: 0.75rem;
}

.campus3d-switch button,
.campus3d-tools button,
.campus3d-retry {
  padding: 0.5rem 0.8rem;
  border: 1px solid #94a3b8;
  border-radius: 0.5rem;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.campus3d-switch button[aria-pressed="true"] {
  background: #2563eb;
  border-color: #2563eb;
  color: white;
}

.campus3d-tools button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.campus3d-stage {
  position: relative;
  isolation: isolate;
  width: 100%;
  height: clamp(360px, 65vh, 720px);
  overflow: hidden;
  border: 1px solid #94a3b8;
  border-radius: 0.7rem;
  background: #e9eef3;
}

.campus3d-canvas {
  position: absolute;
  inset: 0;
}

.campus3d-canvas canvas {
  display: block;
  touch-action: none;
}

.campus3d-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 1rem;
  color: #172033;
  text-align: center;
  background: rgb(255 255 255 / 85%);
}

.campus3d-calibration {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  margin-bottom: 0.75rem;
  padding: 0.8rem;
  border: 1px solid #94a3b8;
  border-radius: 0.7rem;
}

.campus3d-calibration > div {
  flex: 1 1 220px;
}

.campus3d-plan {
  width: min(100%, 320px);
  height: auto;
  background: white;
  border-radius: 0.5rem;
}

.campus3d-note,
.campus3d-notice {
  margin: 0.65rem 0;
  font-size: 0.875rem;
  line-height: 1.6;
}

.campus3d-notice {
  padding: 0.65rem;
  border-left: 3px solid #d97706;
  background: rgb(245 158 11 / 10%);
}

.campus3d-active .flood-legend {
  display: none;
}

.campus3d-active .campus-playback {
  margin-top: 0.75rem;
}
`.trimStart());

files.set("src/pages/Model3DPage.jsx", String.raw`
import { cloneElement, isValidElement, useState } from "react";
import { GateLab } from "../simulation/GateLab.jsx";
import { initialInput } from "../simulation/canalRoute.js";
import { useDebug } from "../simulation/DebugContext.js";
import "../simulation/campusFlood3d.css";

export default function Model3DPage() {
  const debug = useDebug();
  const [input, setInput] = useState(() => ({
    ...initialInput(null),
    roadMm: 0,
    animate: false,
  }));

  const sharedCampus = isValidElement(debug?.campus)
    ? debug.campus
    : null;

  return (
    <section className="campus3d-page">
      <header>
        <h1>จำลองน้ำท่วมมหาวิทยาลัยแบบ 3D</h1>
        <p>
          ใช้ระดับพื้น ประตู และผลคำนวณเดียวกับมุมมอง 2.5D
        </p>
      </header>

      {sharedCampus ? (
        cloneElement(sharedCampus, { initialView: "3d" })
      ) : (
        <GateLab
          input={input}
          setInput={setInput}
          initialView="3d"
        />
      )}
    </section>
  );
}
`.trimStart());

// ตรวจครบก่อนเริ่มสำรองหรือเขียนไฟล์
const originals = [...files.keys()].map(relative => {
  const filename = path.join(root, relative);
  return {
    relative,
    existed: fs.existsSync(filename),
    content: fs.existsSync(filename)
      ? fs.readFileSync(filename)
      : null,
  };
});

const backupName =
  ".campus3d-backup-" + new Date().toISOString().replace(/[:.]/g, "-");
const backupRoot = path.join(root, backupName);

fs.mkdirSync(backupRoot, { recursive: true });

for (const entry of originals) {
  if (!entry.existed) continue;
  const destination = path.join(
    backupRoot,
    entry.relative + ".bak"
  );
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, entry.content);
}

fs.writeFileSync(
  path.join(backupRoot, "manifest.json"),
  JSON.stringify(
    originals.map(({ relative, existed }) => ({ relative, existed })),
    null,
    2
  )
);

const restoreSource = String.raw`
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backup = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(
  fs.readFileSync(path.join(backup, "manifest.json"), "utf8")
);

for (const entry of manifest) {
  const destination = path.join(root, entry.relative);
  if (entry.existed) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(
      path.join(backup, entry.relative + ".bak"),
      destination
    );
  } else {
    fs.rmSync(destination, { force: true });
  }
}

console.log("คืนไฟล์กลับเป็นสถานะก่อนติดตั้งแล้ว");
`.trimStart();

fs.writeFileSync(
  path.join(backupRoot, "restore.mjs"),
  restoreSource,
  "utf8"
);

try {
  for (const [relative, source] of files) {
    const filename = path.join(root, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, source, "utf8");
    console.log("เขียนไฟล์:", relative);
  }
} catch (error) {
  // หากการเขียนล้มเหลว พยายามคืนไฟล์ก่อนติดตั้ง
  for (const entry of originals) {
    const filename = path.join(root, entry.relative);
    if (entry.existed) {
      fs.writeFileSync(filename, entry.content);
    } else {
      fs.rmSync(filename, { force: true });
    }
  }
  throw error;
}

console.log("\nติดตั้งชุดเชื่อม 3D เรียบร้อย");
console.log("ยังไม่ได้รัน build หรือทดสอบโมเดลจริง");
console.log("\nรันต่อ:");
console.log("npm run build");
console.log("npm run dev");
console.log("\nย้อนกลับด้วยคำสั่ง:");
console.log("node " + backupName + "/restore.mjs");
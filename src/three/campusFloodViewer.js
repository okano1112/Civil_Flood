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

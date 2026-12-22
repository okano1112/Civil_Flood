import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { createCampusWater } from "./campusWater.js";

const VIEW_DIRECTION = new THREE.Vector3(0.75, 0.72, 0.85).normalize();
const ROAD_REF_ELEV_M = 1.021; // ระดับถนนพหลโยธินหน้าทางเข้าหลักจากแบบสำรวจ

const WATER_COLORS = {
  normal: new THREE.Color(0x0ea5e9),
  warning: new THREE.Color(0x0284c7),
  critical: new THREE.Color(0x035388),
};

function createWaterNormalMap() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      const dx = Math.cos(u * 3 + v * 2) * 0.25 + Math.cos(u * 6 - v * 4) * 0.15;
      const dy = Math.sin(u * 2 - v * 3) * 0.25 + Math.sin(u * 5 + v * 5) * 0.15;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      data[idx + 2] = 248;
      data[idx + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(18, 18);
  texture.needsUpdate = true;
  return texture;
}

function makeWaterMaterial(normalMap, opacity) {
  return new THREE.MeshStandardMaterial({
    color: WATER_COLORS.normal,
    normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}

export function createModelViewer(
  container,
  modelUrl,
  { onProgress, onLoad, onError, onDatumPick } = {},
) {
  let disposed = false;
  let radius = 0;
  let modelRoot = null;

  // สเกล 1:1 มาตรฐาน GLTF คือ 1 หน่วย = 1 เมตร (ตรวจจับเฉพาะกรณีไฟล์ Export เป็น มม./ซม.)
  let unitsPerMeter = 1;
  let autoRoadRefY = 0;
  let customDatumZeroY = null; // ตำแหน่งแกน Y ที่ตรงกับระดับ +0.000 ม. ของแบบสำรวจ
  let fineOffsetM = 0;

  let targetOutsideElevM = null;
  let currentOutsideElevM = ROAD_REF_ELEV_M;
  let outsideVisible = false;

  let targetInsideElevM = null;
  let currentInsideElevM = 0.855;
  let insideVisible = false;

  let splitCampusZones = true;
  let pickBenchmarkElevM = null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2.0));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(60, 120, 60);
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.01;

  // สร้างระนาบผิวน้ำสเกล 1:1 แยกโซนภายในมหาวิทยาลัย และโซนถนนรอบนอก
  const waterNormalMap = createWaterNormalMap();
  const unitPlane = new THREE.PlaneGeometry(1, 1, 1, 1);
  unitPlane.rotateX(-Math.PI / 2);

  const insideMaterial = makeWaterMaterial(waterNormalMap, 0.76);
  const outsideMaterial = makeWaterMaterial(waterNormalMap, 0.68);

  const insideWaterMesh = new THREE.Mesh(unitPlane, insideMaterial);
  insideWaterMesh.visible = false;
  insideWaterMesh.renderOrder = 2;
  scene.add(insideWaterMesh);

  // โซนถนนรอบนอก (ถนนพหลโยธินด้านหน้า + ซอยบางบัวด้านหลัง) ใช้ 4 แถบกรอบรอบผังเพื่อไม่ให้ทะลุเข้ากลาง ม. ตอนประตูยังไม่ล้น
  const outsideGroup = new THREE.Group();
  outsideGroup.visible = false;
  const stripNorth = new THREE.Mesh(unitPlane, outsideMaterial);
  const stripSouth = new THREE.Mesh(unitPlane, outsideMaterial);
  const stripWest = new THREE.Mesh(unitPlane, outsideMaterial);
  const stripEast = new THREE.Mesh(unitPlane, outsideMaterial);
  for (const strip of [stripNorth, stripSouth, stripWest, stripEast]) {
    strip.renderOrder = 2;
    outsideGroup.add(strip);
  }
  scene.add(outsideGroup);

  const layoutWaterZones = (box, size) => {
    const sx = size.x || 1;
    const sz = size.z || 1;
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;

    if (!splitCampusZones) {
      insideWaterMesh.position.set(cx, 0, cz);
      insideWaterMesh.scale.set(sx * 1.04, 1, sz * 1.04);
      outsideGroup.visible = false;
      return;
    }

    // สัดส่วนขอบเขตพื้นที่ภายในรั้วมหาวิทยาลัยเทียบกับถนนพหลโยธิน/ซอยบางบัวตามแบบ 1:1,000
    const innerX0 = box.min.x + sx * 0.1;
    const innerX1 = box.max.x - sx * 0.05;
    const innerZ0 = box.min.z + sz * 0.08;
    const innerZ1 = box.max.z - sz * 0.16;

    const innerW = Math.max(0.1, innerX1 - innerX0);
    const innerD = Math.max(0.1, innerZ1 - innerZ0);
    insideWaterMesh.position.set((innerX0 + innerX1) / 2, 0, (innerZ0 + innerZ1) / 2);
    insideWaterMesh.scale.set(innerW, 1, innerD);

    const outerPadX = sx * 0.04;
    const outerPadZ = sz * 0.04;
    const fullX0 = box.min.x - outerPadX;
    const fullX1 = box.max.x + outerPadX;
    const fullZ0 = box.min.z - outerPadZ;
    const fullZ1 = box.max.z + outerPadZ;
    const fullW = fullX1 - fullX0;

    // เหนือ (ซอยบางบัว)
    const northD = Math.max(0.05, innerZ0 - fullZ0);
    stripNorth.position.set((fullX0 + fullX1) / 2, 0, (fullZ0 + innerZ0) / 2);
    stripNorth.scale.set(fullW, 1, northD);

    // ใต้ (ถนนพหลโยธิน + แนว BTS บางบัว)
    const southD = Math.max(0.05, fullZ1 - innerZ1);
    stripSouth.position.set((fullX0 + fullX1) / 2, 0, (innerZ1 + fullZ1) / 2);
    stripSouth.scale.set(fullW, 1, southD);

    // ตะวันตก (ซอยพหลโยธิน 46)
    const westW = Math.max(0.05, innerX0 - fullX0);
    stripWest.position.set((fullX0 + innerX0) / 2, 0, (innerZ0 + innerZ1) / 2);
    stripWest.scale.set(westW, 1, innerD);

    // ตะวันออก (แนวคลองบางบัว)
    const eastW = Math.max(0.05, fullX1 - innerX1);
    stripEast.position.set((innerX1 + fullX1) / 2, 0, (innerZ0 + innerZ1) / 2);
    stripEast.scale.set(eastW, 1, innerD);
  };

  const resetView = () => {
    if (!radius) return;
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
    const distance = (radius / Math.sin(Math.min(halfV, halfH))) * 1.05;
    camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  // สแกนหาความสูงผิวถนนหลักอัตโนมัติ (เทียบเป็น +1.021 ม. ตามแบบสำรวจ)
  const detectRoadSurfaceY = (model, box, size) => {
    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const hits = [];
    const grid = 7;
    for (let ix = 0; ix < grid; ix++) {
      for (let iz = 0; iz < grid; iz++) {
        const x = THREE.MathUtils.lerp(box.min.x * 0.75, box.max.x * 0.75, ix / (grid - 1));
        const z = THREE.MathUtils.lerp(box.min.z * 0.75, box.max.z * 0.75, iz / (grid - 1));
        raycaster.set(new THREE.Vector3(x, box.max.y + size.y + 1, z), down);
        const found = raycaster.intersectObject(model, true);
        if (found.length > 0) hits.push(found[0].point.y);
      }
    }
    hits.sort((a, b) => a - b);
    return hits.length ? hits[Math.floor(hits.length * 0.22)] : box.min.y + size.y * 0.02;
  };

  // คลิกบนจุดอ้างอิงในโมเดลเพื่อล็อกค่าระดับจริงจากแบบสำรวจ (เช่น +1.021 ม. หรือ +1.269 ม.)
  let pointerDown = null;
  const onPointerDown = (e) => {
    if (pickBenchmarkElevM === null) return;
    pointerDown = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    if (pickBenchmarkElevM === null || !pointerDown || !modelRoot) return;
    const moved = Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y);
    pointerDown = null;
    if (moved > 5) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const found = raycaster.intersectObject(modelRoot, true);
    if (found.length > 0) {
      const hitY = found[0].point.y;
      // คำนวณพิกัดแกน Y ที่ตรงกับระดับ +0.000 ม. ของแบบสำรวจในสเกล 1:1
      const datumZeroY = hitY - pickBenchmarkElevM * unitsPerMeter;
      customDatumZeroY = datumZeroY;
      pickBenchmarkElevM = null;
      renderer.domElement.style.cursor = "";
      onDatumPick?.(datumZeroY);
    }
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");

  const ktx2Loader = new KTX2Loader()
    .setTranscoderPath("https://cdn.jsdelivr.net/npm/three@0.188.0/examples/jsm/libs/basis/")
    .detectSupport(renderer);

  const loader = new GLTFLoader();
  loader.setDRACOLoader(dracoLoader);
  loader.setKTX2Loader(ktx2Loader);
  loader.setMeshoptDecoder(MeshoptDecoder);

  let modelBox = null;
  let modelSize = null;

  loader.load(
    modelUrl,
    (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      const rawBox = new THREE.Box3().setFromObject(model);
      model.position.sub(rawBox.getCenter(new THREE.Vector3()));
      scene.add(model);
      modelRoot = model;

      modelBox = new THREE.Box3().setFromObject(model);
      modelSize = modelBox.getSize(new THREE.Vector3());
      const span = Math.max(modelSize.x, modelSize.z) || 1;

      // ตรวจสอบหน่วยไฟล์ GLB เพื่อให้ได้สเกลความสูงน้ำ 1:1 แท้ (ผังจริงกว้าง ~385 ม.)
      if (span > 100000) unitsPerMeter = 1000; // หน่วยมิลลิเมตร
      else if (span > 5000) unitsPerMeter = 100; // หน่วยเซนติเมตร
      else if (span < 25) unitsPerMeter = span / 385.6; // กรณีโมเดลย่อมาตราส่วน 1:1,000
      else unitsPerMeter = 1; // มาตรฐาน GLTF 1 หน่วย = 1.000 เมตร (1:1)

      autoRoadRefY = detectRoadSurfaceY(model, modelBox, modelSize);
      layoutWaterZones(modelBox, modelSize);

      radius = modelSize.length() / 2 || 1;
      camera.near = Math.max(0.05, radius / 400);
      camera.far = Math.max(1500, radius * 12);
      camera.updateProjectionMatrix();
      controls.maxDistance = radius * 10;
      resetView();
      onLoad?.({ unitsPerMeter, spanMeters: span / unitsPerMeter });
    },
    (event) => {
      if (disposed || !event.lengthComputable) return;
      onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    },
    (error) => {
      if (disposed) return;
      console.error("โหลดโมเดลไม่สำเร็จ:", error);
      onError?.(error);
    },
  );

  // แปลงค่าระดับเมตรในแบบสำรวจ (+1.021 ม., +1.269 ม. ฯลฯ) เป็นพิกัดแกน Y ในสเกล 1:1
  const elevationToWorldY = (elevMeters) => {
    const datumZeroY =
      customDatumZeroY ?? autoRoadRefY - ROAD_REF_ELEV_M * unitsPerMeter;
    return datumZeroY + (elevMeters + fineOffsetM) * unitsPerMeter;
  };

  renderer.setAnimationLoop(() => {
    controls.update();

    if (modelRoot) {
      const ripple = Math.sin(performance.now() * 0.002) * 0.0015 * unitsPerMeter;

      // อัปเดตผิวน้ำภายในมหาวิทยาลัย (1:1)
      if (insideVisible && targetInsideElevM !== null) {
        currentInsideElevM += (targetInsideElevM - currentInsideElevM) * 0.16;
        if (Math.abs(targetInsideElevM - currentInsideElevM) < 0.0005) {
          currentInsideElevM = targetInsideElevM;
        }
        insideWaterMesh.visible = true;
        insideWaterMesh.position.y = elevationToWorldY(currentInsideElevM) + ripple;
      } else {
        insideWaterMesh.visible = false;
      }

      // อัปเดตผิวน้ำถนนภายนอก (1:1)
      if (splitCampusZones && outsideVisible && targetOutsideElevM !== null) {
        currentOutsideElevM += (targetOutsideElevM - currentOutsideElevM) * 0.16;
        if (Math.abs(targetOutsideElevM - currentOutsideElevM) < 0.0005) {
          currentOutsideElevM = targetOutsideElevM;
        }
        outsideGroup.visible = true;
        outsideGroup.position.y = elevationToWorldY(currentOutsideElevM) + ripple;
      } else {
        outsideGroup.visible = false;
      }

      if (insideWaterMesh.visible || outsideGroup.visible) {
        waterNormalMap.offset.x = (waterNormalMap.offset.x + 0.0009) % 1;
        waterNormalMap.offset.y = (waterNormalMap.offset.y + 0.0006) % 1;
      }
    }

    renderer.render(scene, camera);
  });

  const setFloodState = ({
    outsideElevM = null,
    insideElevM = null,
    tone = "normal",
    datumZeroY = null,
    offsetMeters = 0,
    splitZones = true,
  } = {}) => {
    customDatumZeroY = Number.isFinite(datumZeroY) ? datumZeroY : null;
    fineOffsetM = offsetMeters;

    if (splitCampusZones !== Boolean(splitZones)) {
      splitCampusZones = Boolean(splitZones);
      if (modelBox && modelSize) layoutWaterZones(modelBox, modelSize);
    }

    if (splitCampusZones) {
      outsideVisible = Number.isFinite(outsideElevM);
      if (outsideVisible) targetOutsideElevM = outsideElevM;

      insideVisible = Number.isFinite(insideElevM);
      if (insideVisible) targetInsideElevM = insideElevM;
    } else {
      // กรณีเลือกโหมดแผ่นน้ำรวมทั้งผัง ใช้ระดับน้ำถนนภายนอกเป็นระนาบเดียว
      const unified = Number.isFinite(outsideElevM) ? outsideElevM : insideElevM;
      insideVisible = Number.isFinite(unified);
      if (insideVisible) targetInsideElevM = unified;
      outsideVisible = false;
    }

    const color = WATER_COLORS[tone] ?? WATER_COLORS.normal;
    insideMaterial.color.copy(color);
    outsideMaterial.color.copy(color);
    insideMaterial.opacity = tone === "critical" ? 0.82 : tone === "warning" ? 0.78 : 0.72;
  };

  const startPickBenchmark = (benchmarkElevM) => {
    pickBenchmarkElevM = Number.isFinite(benchmarkElevM) ? benchmarkElevM : null;
    renderer.domElement.style.cursor = pickBenchmarkElevM !== null ? "crosshair" : "";
  };

  const dispose = () => {
    disposed = true;
    resizeObserver.disconnect();
    renderer.domElement.removeEventListener("pointerdown", onPointerDown);
    renderer.domElement.removeEventListener("pointerup", onPointerUp);
    renderer.setAnimationLoop(null);
    controls.dispose();
    dracoLoader.dispose();
    ktx2Loader.dispose();
    waterNormalMap.dispose();
    unitPlane.dispose();
    insideMaterial.dispose();
    outsideMaterial.dispose();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry?.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };

  return { resetView, setFloodState, startPickBenchmark, dispose };
}

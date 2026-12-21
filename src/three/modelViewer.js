import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// มุมกล้องเริ่มต้น: มองเฉียงลงมาจากด้านบน
const VIEW_DIRECTION = new THREE.Vector3(1, 0.8, 1).normalize();

export function createModelViewer(container, modelUrl, { onProgress, onLoad, onError } = {}) {
  let disposed = false;
  let radius = 0; // รัศมีโมเดล ใช้คำนวณระยะกล้อง

  // ไม่ตั้งสีพื้นหลัง → canvas โปร่งใส เห็นสีการ์ดตามธีมเดิม
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 10000);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(50, 100, 50);
  scene.add(sun);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2; // กันกล้องมุดใต้พื้น (ลบได้ถ้าอยากมองจากด้านล่าง)

  // ถอยกล้องให้เห็นโมเดลเต็มจอพอดี คิดตามสัดส่วนจอปัจจุบัน (จอมือถือแนวตั้งก็ไม่ล้น)
  const resetView = () => {
    if (!radius) return;
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
    const distance = (radius / Math.sin(Math.min(halfV, halfH))) * 1.05;
    camera.position.copy(VIEW_DIRECTION).multiplyScalar(distance);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  // ปรับขนาดตามกล่องที่ครอบ: ย่อ/ขยายหน้าต่าง หมุนจอ หรือ layout เปลี่ยน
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

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(
    modelUrl,
    (gltf) => {
      if (disposed) return;
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      model.position.sub(box.getCenter(new THREE.Vector3())); // ย้ายโมเดลมากลางฉาก
      scene.add(model);

      radius = box.getSize(new THREE.Vector3()).length() / 2 || 1;
      camera.near = radius / 500;
      camera.far = radius * 20;
      camera.updateProjectionMatrix();
      controls.maxDistance = radius * 10;
      resetView();
      onLoad?.();
    },
    (event) => {
      if (disposed || !event.lengthComputable) return;
      onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    },
    (error) => {
      if (disposed) return;
      console.error('โหลดโมเดลไม่สำเร็จ:', error);
      onError?.(error);
    },
  );

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  // ออกจากหน้า → หยุด render และคืนหน่วยความจำการ์ดจอ
  const dispose = () => {
    disposed = true;
    resizeObserver.disconnect();
    renderer.setAnimationLoop(null);
    controls.dispose();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };

  return { resetView, dispose };
}
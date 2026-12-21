import { useEffect, useRef, useState } from 'react';
import { MODEL_3D_URL } from '../config.js';
import { createModelViewer } from '../three/modelViewer.js';
import './Model3DPage.css';

export default function Model3DPage() {
  const mountRef = useRef(null);   // กล่องที่ใส่ canvas 3D
  const viewerRef = useRef(null);  // เก็บ viewer ไว้เรียก resetView
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [progress, setProgress] = useState(null);
  const [attempt, setAttempt] = useState(0);       // เพิ่มค่าเมื่อกด "ลองใหม่"

  useEffect(() => {
    const viewer = createModelViewer(mountRef.current, MODEL_3D_URL, {
      onProgress: setProgress,
      onLoad: () => setStatus('ready'),
      onError: () => setStatus('error'),
    });
    viewerRef.current = viewer;
    return () => viewer.dispose(); // ออกจากหน้า → คืนหน่วยความจำ
  }, [attempt]);

  const retry = () => {
    setStatus('loading');
    setProgress(null);
    setAttempt((n) => n + 1);
  };

  return (
    <section className="model3d">
      <div className="model3d__header">
        <h1 className="model3d__title">โมเดล 3 มิติ</h1>
        <p className="model3d__subtitle">มหาวิทยาลัยศรีปทุม วิทยาเขตบางเขน และคลองบางบัว</p>
      </div>

      <div className="model3d__card">
        <div className="model3d__toolbar">
          <p className="model3d__hint">
            <span className="model3d__hint-mouse">ลากเพื่อหมุน · เลื่อนลูกกลิ้งเพื่อซูม · คลิกขวาค้างแล้วลากเพื่อเลื่อน</span>
            <span className="model3d__hint-touch">ลากนิ้วเพื่อหมุน · ใช้สองนิ้วเพื่อซูมและเลื่อน</span>
          </p>
          <button
            type="button"
            className="model3d__button"
            onClick={() => viewerRef.current?.resetView()}
            disabled={status !== 'ready'}
          >
            รีเซ็ตมุมมอง
          </button>
        </div>

        <div className="model3d__stage">
          <div ref={mountRef} className="model3d__canvas" />

          {status !== 'ready' && (
            <div className="model3d__overlay" role="status" aria-live="polite">
              {status === 'loading' ? (
                <span>กำลังโหลดโมเดล…{progress !== null && ` ${progress}%`}</span>
              ) : (
                <>
                  <span>โหลดโมเดลไม่สำเร็จ</span>
                  <button type="button" className="model3d__button" onClick={retry}>
                    ลองใหม่
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
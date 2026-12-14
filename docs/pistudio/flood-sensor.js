(() => {
  const api = document.querySelector('meta[name="sensor-api"]')?.content;
  const water = document.querySelector('[data-building-water]');
  const chart = document.querySelector('.chart');
  const buildingPanel = document.querySelector('[data-controls="building"]');
  const canalPanel = document.querySelector('[data-controls="canal"]');
  const badge = document.querySelector('[data-demo-badge]');
  const warningCm = 200;
  const criticalCm = 220;
  let state = { buildings: {}, canalCm: 210, revision: 0 };
  let currentBuilding;
  let scene;
  let connected = !api;

  function depthStatus(depth) {
    if (depth === undefined) return 'รอรับค่า';
    if (depth >= 30) return 'น้ำท่วม';
    if (depth >= 10) return 'เฝ้าระวัง';
    return depth === 0 ? 'พื้นแห้ง' : 'น้ำขัง';
  }

  function paintMap() {
    const readings = Object.values(state.buildings);
    const wet = readings.filter(cm => cm > 0).length;
    document.querySelector('[data-map-info]').textContent = readings.length
      ? 'รับค่าแล้ว ' + readings.length + '/12 อาคาร · มีน้ำ ' + wet + ' อาคาร'
      : 'เลือกหมายเลขอาคารเพื่อจำลองน้ำท่วม';
    for (const marker of document.querySelectorAll('[data-point]')) {
      const id = marker.dataset.point;
      const cm = state.buildings[id];
      const status = depthStatus(cm);
      marker.dataset.condition = status;
      const label = cm === undefined ? status : cm + ' ซม. · ' + status;
      marker.setAttribute('aria-label', 'เปิดอาคาร ' + id + ' · ' + label);
      marker.title = 'อาคาร ' + id + ' · ' + label;
      marker.querySelector('small')?.remove();
      if (cm !== undefined) {
        const value = document.createElement('small');
        value.textContent = cm + ' ซม.';
        marker.append(value);
      }
    }
  }

  function paintBuilding() {
    if (water.hidden) return;
    const cm = state.buildings[currentBuilding.id];
    const status = depthStatus(cm);
    water.dataset.condition = status;
    water.style.setProperty('--fill', (cm ?? 0) + '%');
    water.style.setProperty('--spread', cm ? Math.sqrt(cm / 100) : 0);
    water.querySelector('[data-depth-title]').textContent = currentBuilding.label + ' · น้ำเหนือพื้น';
    water.querySelector('[data-depth-value]').textContent = cm === undefined ? '— ซม.' : cm + ' ซม.';
    water.querySelector('[data-depth-status]').textContent = status;
  }

  function paintCanal() {
    const values = { current: state.canalCm, warning: warningCm, critical: criticalCm };
    // Keep a margin above/below the entire input range for the inline labels.
    const height = cm => (340 - cm) / 380 * 100 + '%';
    for (const output of document.querySelectorAll('[data-value]')) {
      output.textContent = (values[output.dataset.value] / 100).toFixed(2) + ' ม.';
    }
    for (const line of document.querySelectorAll('[data-line]')) {
      line.style.setProperty('--y', height(values[line.dataset.line]));
    }
    chart.style.setProperty('--current-y', height(state.canalCm));
    chart.style.setProperty('--bank-y', height(criticalCm));
    const status = state.canalCm >= criticalCm ? 'วิกฤต' : state.canalCm >= warningCm ? 'เฝ้าระวัง' : 'ปกติ';
    for (const output of document.querySelectorAll('[data-status]')) {
      output.textContent = 'สถานะ ' + status;
      output.dataset.condition = status;
    }
  }

  function currentValue() {
    return scene === 'canal' ? state.canalCm : state.buildings[currentBuilding?.id];
  }

  function setValue(form, value) {
    form.elements.cm.value = value ?? '';
    form.elements.slider.value = value ?? 0;
    form.dataset.edited = 'false';
  }

  function applyState(next) {
    if (next.revision < state.revision) return;
    const before = currentValue();
    state = next;
    paintMap();
    paintCanal();
    paintBuilding();
    const form = document.querySelector('.screen:not([hidden]) .sensor-entry');
    if (form && form.dataset.edited !== 'true' && before !== currentValue()) {
      setValue(form, currentValue());
      form.querySelector('output').textContent = 'รับค่า ' + currentValue() + ' ซม. แล้ว';
    }
  }

  function setConnection(online) {
    connected = online;
    badge.textContent = online ? 'ข้อมูลจำลอง · API พร้อม' : 'ข้อมูลจำลอง · กำลังเชื่อมต่อ';
    for (const button of document.querySelectorAll('.sensor-entry button[type="submit"]')) {
      button.disabled = !online;
    }
  }

  async function sendValue(form, buildingId) {
    const cm = form.elements.cm.valueAsNumber;
    const output = form.querySelector('output');
    const submit = form.querySelector('button[type="submit"]');
    const payload = buildingId ? { building: Number(buildingId), depthCm: cm } : { canalCm: cm };
    if (api) {
      submit.disabled = true;
      output.textContent = 'กำลังส่งค่า…';
      try {
        const result = await fetch(api, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000),
        });
        if (!result.ok) throw new Error('Reading rejected');
        applyState(await result.json());
      } catch {
        output.textContent = 'ส่งไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง';
        return;
      } finally {
        submit.disabled = !connected;
      }
    } else {
      const next = { ...state, revision: state.revision + 1 };
      if (buildingId) next.buildings = { ...state.buildings, [buildingId]: cm };
      else next.canalCm = cm;
      applyState(next);
    }
    if (form.elements.cm.valueAsNumber === cm) form.dataset.edited = 'false';
    output.textContent = 'ส่งค่า ' + cm + ' ซม. แล้ว';
  }

  function mountPanel(container, buildingId) {
    const form = document.querySelector('#sensor-entry').content.cloneNode(true).querySelector('form');
    const prompt = buildingId ? 'น้ำเหนือพื้น (ซม.)' : 'ระดับน้ำคลอง (ซม.)';
    const max = buildingId ? 100 : 300;
    const input = form.elements.cm;
    const slider = form.elements.slider;
    form.querySelector('[data-prompt]').textContent = prompt;
    input.max = slider.max = String(max);
    input.placeholder = '0–' + max;
    slider.setAttribute('aria-label', prompt);
    setValue(form, currentValue());
    const output = form.querySelector('output');
    const edit = value => {
      form.dataset.edited = 'true';
      if (value !== undefined) input.value = value;
      if (input.validity.valid) slider.value = input.value;
      output.textContent = input.validity.valid ? 'กดส่งค่าเพื่ออัปเดตจอ' : 'ใส่จำนวนเต็ม 0–' + max + ' ซม.';
    };
    input.addEventListener('input', () => edit());
    slider.addEventListener('input', () => edit(slider.value));
    for (const sample of buildingId ? [0, 10, 30, 60] : [150, 200, 220, 250]) {
      const button = document.createElement('button');
      button.className = 'tap';
      button.type = 'button';
      button.textContent = sample;
      button.setAttribute('aria-label', 'เลือก ' + sample + ' เซนติเมตร');
      button.addEventListener('click', () => edit(sample));
      form.querySelector('.samples').append(button);
    }
    form.querySelector('button[type="submit"]').disabled = !connected;
    form.addEventListener('submit', event => {
      event.preventDefault();
      sendValue(form, buildingId);
    });
    container.replaceChildren(form);
  }

  function show(next, building) {
    scene = next;
    currentBuilding = building;
    const onSite = scene === 'building' && !building.offCampus;
    water.hidden = buildingPanel.hidden = !onSite;
    if (onSite) {
      mountPanel(buildingPanel, building.id);
      paintBuilding();
    } else if (scene === 'canal') {
      mountPanel(canalPanel, null);
    }
  }

  window.floodSensor = { paintMap, show };
  paintCanal();
  if (api) {
    setConnection(false);
    const stream = new EventSource(api + '/events');
    let initialSnapshot = true;
    stream.onopen = () => {
      initialSnapshot = true;
      setConnection(true);
    };
    stream.onerror = () => setConnection(false);
    stream.onmessage = event => {
      const next = JSON.parse(event.data);
      // The first snapshot after a local server restart starts a new simulation.
      if (initialSnapshot && next.revision < state.revision) state.revision = -1;
      initialSnapshot = false;
      applyState(next);
    };
  }
})();

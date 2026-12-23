// Nhà thi đấu kiểu Giải Vô địch Thế giới: sàn xanh dương, khán đài hàng nghìn khán giả,
// đèn sân khấu quét màu, bảng LED chạy chữ, màn hình treo, trọng tài & giám biên
window.BadmintonArena = (function () {
  const X0 = 10.6, Z0 = 14.6;            // mép trong khán đài
  const ROWS = 16, ROW_D = 0.8, ROW_H = 0.45, BASE_H = 1.25, SPACING = 0.64;
  const TOP_H = BASE_H + (ROWS - 1) * ROW_H;
  const WALL_X = X0 + ROWS * ROW_D, WALL_Z = Z0 + ROWS * ROW_D;
  const CEIL_Y = 20;

  function damp(c, t, l, dt) { return c + (t - c) * (1 - Math.exp(-l * dt)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }

  function mergeGeometries(list) {
    const pos = [], nor = [];
    list.forEach((g) => {
      const ng = g.index ? g.toNonIndexed() : g;
      const pa = ng.attributes.position.array, na = ng.attributes.normal.array;
      for (let i = 0; i < pa.length; i++) { pos.push(pa[i]); nor.push(na[i]); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return geo;
  }

  function makeLedTexture(items, bg1, bg2, accent) {
    const w = 2048, h = 128;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, bg1); g.addColorStop(1, bg2);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.08)';
    for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    c.font = '900 60px "Segoe UI", Arial, sans-serif';
    c.textBaseline = 'middle';
    let x = 40, i = 0;
    while (true) {
      const txt = items[i % items.length];
      const tw = c.measureText(txt).width;
      if (x + tw > w - 30) break;
      c.fillStyle = i % 2 === 0 ? '#ffffff' : '#fde047';
      c.fillText(txt, x, h / 2 + 2);
      x += tw + 50;
      c.fillStyle = accent;
      c.beginPath(); c.arc(x - 25, h / 2, 9, 0, Math.PI * 2); c.fill();
      i++;
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function makeShuttleDecalTexture() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath(); c.moveTo(72, 36); c.lineTo(184, 36); c.lineTo(148, 168); c.lineTo(108, 168); c.closePath(); c.fill();
    c.beginPath(); c.arc(128, 194, 30, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(30,64,175,0.45)'; c.lineWidth = 3;
    for (let k = 0; k <= 6; k++) {
      const tx = 72 + (112 * k) / 6, bx = 108 + (40 * k) / 6;
      c.beginPath(); c.moveTo(bx, 168); c.lineTo(tx, 36); c.stroke();
    }
    c.beginPath(); c.moveTo(90, 100); c.lineTo(166, 100); c.stroke();
    return new THREE.CanvasTexture(cv);
  }

  // Người ngồi (trọng tài / giám biên), đầu xoay theo quả cầu
  function makeSeatedPerson(shirtHex, skinHex) {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 });
    const shirt = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.6 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.8 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.5 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.5, 12), shirt);
    torso.scale.set(1.1, 1, 0.75); torso.position.y = 0.3; torso.castShadow = true;
    g.add(torso);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.02), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    collar.position.set(0, 0.47, 0.11); g.add(collar);

    [-0.09, 0.09].forEach((x) => {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.42, 10), pants);
      thigh.rotation.x = Math.PI / 2; thigh.position.set(x, 0.05, 0.2); g.add(thigh);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 10), pants);
      shin.position.set(x, -0.16, 0.41); g.add(shin);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.22), shoeMat);
      shoe.position.set(x, -0.38, 0.47); g.add(shoe);
    });
    [-0.21, 0.21].forEach((x) => {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.3, 10), shirt);
      upper.position.set(x, 0.36, 0.04); upper.rotation.x = 0.25; g.add(upper);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.035, 0.28, 10), shirt);
      fore.rotation.x = Math.PI / 2 - 0.2; fore.position.set(x * 0.75, 0.22, 0.2); g.add(fore);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), skin);
      hand.position.set(x * 0.6, 0.19, 0.34); g.add(hand);
    });

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), skin);
    neck.position.y = 0.58; g.add(neck);
    const head = new THREE.Group();
    head.rotation.order = 'YXZ';
    head.position.y = 0.7;
    g.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skin);
    skull.scale.set(0.92, 1.08, 0.98); head.add(skull);
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
    hairCap.rotation.x = -0.2; hairCap.position.y = 0.012; head.add(hairCap);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.03, 6), skin);
    nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.005, 0.105); head.add(nose);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    [-0.035, 0.035].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), eyeMat);
      eye.position.set(ex, 0.015, 0.092); head.add(eye);
    });
    return { group: g, head };
  }

  function build(scene) {
    const root = new THREE.Group();
    scene.add(root);

    const state = {
      excitement: 0, wave: 0, waveAngle: 0, crowdTimer: 0, flash: 0, time: 0
    };
    const ledTextures = [];
    const officials = [];
    const stageBeams = [];

    const darkMat = new THREE.MeshLambertMaterial({ color: 0x0b1226 });

    // ---------- 1. Sàn thi đấu xanh dương ----------
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(X0 * 2, Z0 * 2),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.12 })
    );
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.012; floor.receiveShadow = true;
    root.add(floor);

    const inner = new THREE.Mesh(
      new THREE.PlaneGeometry(11.8, 19.4),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.1 })
    );
    inner.rotation.x = -Math.PI / 2; inner.position.y = -0.007; inner.receiveShadow = true;
    root.add(inner);

    // Viền đỏ hồng sát chân khán đài (như ảnh mẫu)
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    [[0, -Z0 + 0.35, X0 * 2, 0.7], [0, Z0 - 0.35, X0 * 2, 0.7], [-X0 + 0.35, 0, 0.7, Z0 * 2], [X0 - 0.35, 0, 0.7, Z0 * 2]].forEach(([x, z, w, l]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), stripMat);
      m.rotation.x = -Math.PI / 2; m.position.set(x, -0.004, z);
      root.add(m);
    });

    // Biểu tượng quả cầu trắng vẽ trên sàn
    const decalTex = makeShuttleDecalTexture();
    const decalMat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false, opacity: 0.85 });
    [[-7.8, -10.5, 0.6], [7.8, -10.5, -0.6], [-7.8, -3.6, 1.2], [7.8, -3.6, -1.2], [-7.8, 3.6, 2.0], [7.8, 3.6, -2.0], [-7.8, 10.5, 2.6], [7.8, 10.5, -2.6]].forEach(([x, z, r]) => {
      const d = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), decalMat);
      d.rotation.set(-Math.PI / 2, 0, r);
      d.position.set(x, -0.002, z);
      root.add(d);
    });

    // ---------- 2. Bảng LED quanh sân ----------
    const courtLed = makeLedTexture(
      ['GIẢI VÔ ĐỊCH CẦU LÔNG THẾ GIỚI 2026', 'BADMINTON PRO 3D', 'SMASH ENERGY', 'VIỆT NAM CỐ LÊN!', 'FEATHER AIR'],
      '#be123c', '#7f1d1d', '#38bdf8'
    );
    ledTextures.push({ tex: courtLed, speed: 0.035 });

    function addBoard(x, z, len, rotY) {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = rotY;
      const back = new THREE.Mesh(new THREE.BoxGeometry(len, 0.8, 0.12), darkMat);
      back.position.y = 0.4; g.add(back);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.06, 0.7), new THREE.MeshBasicMaterial({ map: courtLed }));
      screen.position.set(0, 0.42, 0.062); g.add(screen);
      root.add(g);
    }
    addBoard(0, -9.4, 10, 0);
    addBoard(0, 9.4, 10, Math.PI);
    [-5.2, 5.2].forEach((z) => {
      addBoard(-5.8, z, 7.4, Math.PI / 2);
      addBoard(5.8, z, 7.4, -Math.PI / 2);
    });

    // ---------- 3. Khán đài bậc thang ----------
    const tierMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), ROWS * 4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    const colA = new THREE.Color(0x1e3a8a), colB = new THREE.Color(0x172554);
    let ti = 0;
    for (let r = 0; r < ROWS; r++) {
      const h = BASE_H + r * ROW_H, hx = X0 + r * ROW_D, hz = Z0 + r * ROW_D;
      [-1, 1].forEach((sx) => {
        pv.set(sx * (hx + ROW_D / 2), h / 2, 0); sv.set(ROW_D, h, 2 * (hz + ROW_D));
        m4.compose(pv, q, sv); tierMesh.setMatrixAt(ti, m4); tierMesh.setColorAt(ti, r % 2 ? colA : colB); ti++;
      });
      [-1, 1].forEach((sz) => {
        pv.set(0, h / 2, sz * (hz + ROW_D / 2)); sv.set(2 * hx, h, ROW_D);
        m4.compose(pv, q, sv); tierMesh.setMatrixAt(ti, m4); tierMesh.setColorAt(ti, r % 2 ? colA : colB); ti++;
      });
    }
    root.add(tierMesh);

    // Dải LED trước khán đài
    const frontLed = makeLedTexture(
      ['WORLD BADMINTON CHAMPIONSHIPS', 'HÀ NỘI 2026', 'BADMINTON PRO 3D', 'FAIR PLAY'],
      '#6d28d9', '#3b0764', '#f472b6'
    );
    ledTextures.push({ tex: frontLed, speed: -0.02 });
    const frontMat = new THREE.MeshBasicMaterial({ map: frontLed });
    [[-X0 + 0.01, 0, Math.PI / 2, Z0 * 2], [X0 - 0.01, 0, -Math.PI / 2, Z0 * 2]].forEach(([x, z, ry, len]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.55), frontMat);
      m.position.set(x, 0.72, z); m.rotation.y = ry; root.add(m);
    });
    [[0, -Z0 + 0.01, 0, X0 * 2], [0, Z0 - 0.01, Math.PI, X0 * 2]].forEach(([x, z, ry, len]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.55), frontMat);
      m.position.set(x, 0.72, z); m.rotation.y = ry; root.add(m);
    });

    // ---------- 4. Khán giả (Instanced) ----------
    const shirtPalette = ['#dc2626', '#f8fafc', '#1d4ed8', '#facc15', '#111827', '#ef4444', '#e5e7eb', '#2563eb', '#16a34a', '#f97316', '#7c3aed', '#0ea5e9', '#be185d']
      .map((hx) => new THREE.Color(hx).multiplyScalar(0.85));
    const skinPalette = ['#f1c27d', '#e0ac69', '#c68642', '#ffdbac', '#f6d1b3', '#d8a47f', '#1c1917', '#292524']
      .map((hx) => new THREE.Color(hx));

    const specs = [];
    function isAisle(u) { const m = ((u % 7.5) + 7.5) % 7.5; return m < 0.7; }
    function addSpec(x, y, z) {
      if (Math.random() < 0.07) return;
      x += (Math.random() - 0.5) * 0.06; z += (Math.random() - 0.5) * 0.06;
      const tx = clamp(x, -3, 3), tz = clamp(z, -5, 5);
      specs.push({
        x, y, z,
        yaw: Math.atan2(tx - x, tz - z),
        phase: Math.random() * Math.PI * 2,
        enth: 0.35 + Math.random() * 0.65,
        theta: Math.atan2(x, z),
        scale: 0.92 + Math.random() * 0.16,
        shirt: shirtPalette[(Math.random() * shirtPalette.length) | 0],
        skin: skinPalette[(Math.random() * skinPalette.length) | 0]
      });
    }
    for (let r = 0; r < ROWS; r++) {
      const y = BASE_H + r * ROW_H;
      const sx = X0 + r * ROW_D + 0.42, sz = Z0 + r * ROW_D + 0.42;
      for (const side of [-1, 1]) {
        for (let z = -sz + 0.3; z <= sz - 0.3; z += SPACING) {
          if (!isAisle(z)) addSpec(side * sx, y, z);
        }
        for (let x = -sx + 0.3 + SPACING; x <= sx - 0.3 - SPACING; x += SPACING) {
          if (!isAisle(x)) addSpec(x, y, side * sz);
        }
      }
    }
    const N = specs.length;

    const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const torsoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.38, 0.5, 0.26), crowdMat, N);
    const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 8, 6), crowdMat, N);
    const armGeoL = new THREE.BoxGeometry(0.075, 0.44, 0.075); armGeoL.rotateZ(-0.35); armGeoL.translate(0.27, 0.2, 0);
    const armGeoR = new THREE.BoxGeometry(0.075, 0.44, 0.075); armGeoR.rotateZ(0.35); armGeoR.translate(-0.27, 0.2, 0);
    const armsMesh = new THREE.InstancedMesh(mergeGeometries([armGeoL, armGeoR]), crowdMat, N);
    [torsoMesh, headMesh, armsMesh].forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; });
    for (let i = 0; i < N; i++) {
      torsoMesh.setColorAt(i, specs[i].shirt);
      armsMesh.setColorAt(i, specs[i].shirt);
      headMesh.setColorAt(i, specs[i].skin);
    }
    root.add(torsoMesh, headMesh, armsMesh);

    function writeMat(arr, i, x, y, z, yaw, sc) {
      const o = i * 16, c = Math.cos(yaw) * sc, s = Math.sin(yaw) * sc;
      arr[o] = c; arr[o + 1] = 0; arr[o + 2] = -s; arr[o + 3] = 0;
      arr[o + 4] = 0; arr[o + 5] = sc; arr[o + 6] = 0; arr[o + 7] = 0;
      arr[o + 8] = s; arr[o + 9] = 0; arr[o + 10] = c; arr[o + 11] = 0;
      arr[o + 12] = x; arr[o + 13] = y; arr[o + 14] = z; arr[o + 15] = 1;
    }

    function updateCrowd(time, shuttlePos) {
      const tA = torsoMesh.instanceMatrix.array, hA = headMesh.instanceMatrix.array, aA = armsMesh.instanceMatrix.array;
      const sx = shuttlePos ? shuttlePos.x : 0, sz = shuttlePos ? shuttlePos.z : 0;
      for (let i = 0; i < N; i++) {
        const sp = specs[i];
        const ex = state.excitement * sp.enth;
        let lift = 0, arm = 0;
        if (ex > 0.12) {
          lift = Math.min(1, ex * 1.6) * 0.28 + Math.max(0, Math.sin(time * 10 + sp.phase)) * 0.12 * ex;
          if (ex > 0.35 && sp.enth > 0.7) arm = 1;
        }
        if (state.wave > 0) {
          const d = wrapAngle(sp.theta - state.waveAngle);
          if (Math.abs(d) < 0.32) {
            const w = Math.cos((d / 0.32) * Math.PI / 2);
            lift = Math.max(lift, w * 0.42);
            if (w > 0.3) arm = 1;
          }
        }
        // Khán giả khẽ xoay người dõi theo quả cầu
        const look = wrapAngle(Math.atan2(sx - sp.x, sz - sp.z) - sp.yaw);
        const yaw = sp.yaw + look * 0.3 + Math.sin(time * 1.1 + sp.phase) * 0.06;
        const bob = Math.sin(time * 1.7 + sp.phase) * 0.008;
        const ty = sp.y + 0.33 * sp.scale + lift + bob;
        writeMat(tA, i, sp.x, ty, sp.z, yaw, sp.scale);
        writeMat(hA, i, sp.x, ty + 0.38 * sp.scale, sp.z, yaw, sp.scale);
        if (arm) {
          const wav = Math.sin(time * 9 + sp.phase) * 0.05;
          writeMat(aA, i, sp.x + wav, ty + 0.17 * sp.scale, sp.z, yaw, sp.scale);
        } else {
          writeMat(aA, i, sp.x, ty, sp.z, yaw, 0);
        }
      }
      torsoMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      armsMesh.instanceMatrix.needsUpdate = true;
    }
    updateCrowd(0, null);

    // Đèn điện thoại lấp lánh trên khán đài
    function makePoints(count, size, color) {
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const sp = specs[(Math.random() * N) | 0];
        arr[i * 3] = sp.x; arr[i * 3 + 1] = sp.y + 1.0; arr[i * 3 + 2] = sp.z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
      const pts = new THREE.Points(geo, mat);
      root.add(pts);
      return pts;
    }
    const twinkleA = makePoints(180, 0.16, 0xe0f2fe);
    const twinkleB = makePoints(180, 0.16, 0xc4b5fd);
    const flashPts = makePoints(60, 0.55, 0xffffff);
    flashPts.material.opacity = 0;

    // ---------- 5. Tường, băng rôn LED tầng trên, trần ----------
    [[-(WALL_X + 0.25), 0, 0.5, 2 * WALL_Z + 1], [WALL_X + 0.25, 0, 0.5, 2 * WALL_Z + 1]].forEach(([x, z, w, l]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, CEIL_Y, l), darkMat);
      m.position.set(x, CEIL_Y / 2, z); root.add(m);
    });
    [[0, -(WALL_Z + 0.25)], [0, WALL_Z + 0.25]].forEach(([x, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(2 * WALL_X + 1, CEIL_Y, 0.5), darkMat);
      m.position.set(x, CEIL_Y / 2, z); root.add(m);
    });

    const bannerLed = makeLedTexture(
      ['WORLD BADMINTON CHAMPIONSHIPS 2026', 'BADMINTON PRO 3D ARENA', 'HÀ NỘI • VIỆT NAM'],
      '#1e1b4b', '#312e81', '#22d3ee'
    );
    ledTextures.push({ tex: bannerLed, speed: 0.012 });
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerLed });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
    const by = TOP_H + 1.6;
    [[-WALL_X + 0.01, 0, Math.PI / 2, 2 * WALL_Z], [WALL_X - 0.01, 0, -Math.PI / 2, 2 * WALL_Z], [0, -WALL_Z + 0.01, 0, 2 * WALL_X], [0, WALL_Z - 0.01, Math.PI, 2 * WALL_X]].forEach(([x, z, ry, len]) => {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), bannerMat);
      b.position.set(x, by, z); b.rotation.y = ry; root.add(b);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.08), glowMat);
      gl.position.set(x, by + 3.2, z); gl.rotation.y = ry; root.add(gl);
      const gl2 = gl.clone(); gl2.position.y = by - 0.9; root.add(gl2);
    });

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(2 * WALL_X + 1, 2 * WALL_Z + 1), new THREE.MeshBasicMaterial({ color: 0x04060d }));
    ceiling.rotation.x = Math.PI / 2; ceiling.position.y = CEIL_Y; root.add(ceiling);

    // Giàn đèn chiếu sáng trên sân
    const trussMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6 });
    const TY = 15.5;
    [[0, -8, 12, 0.25], [0, 8, 12, 0.25]].forEach(([x, z, w, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), trussMat); m.position.set(x, TY, z); root.add(m);
    });
    [[-6, 0], [6, 0]].forEach(([x, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 16), trussMat); m.position.set(x, TY, z); root.add(m);
    });
    for (let i = 0; i < 6; i++) {
      [-8, 8].forEach((z) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.18, 0.45), lampMat);
        lamp.position.set(-5 + i * 2, TY - 0.2, z); root.add(lamp);
      });
    }

    // Cột sáng chiếu xuống sân
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    [[-2.6, -4.4], [2.6, -4.4], [-2.6, 4.4], [2.6, 4.4]].forEach(([x, z]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.9, TY, 24, 1, true), beamMat);
      cone.position.set(x, TY / 2, z); root.add(cone);
    });

    // Đèn sân khấu quét màu trên khán đài
    const beamColors = [0x8b5cf6, 0x3b82f6, 0xec4899, 0x22d3ee];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const pivot = new THREE.Group();
      pivot.position.set(Math.sin(a) * 16, CEIL_Y - 1.2, Math.cos(a) * 20);
      pivot.rotation.order = 'YXZ';
      const geo = new THREE.ConeGeometry(2.0, 22, 20, 1, true);
      geo.translate(0, -11, 0);
      const mat = new THREE.MeshBasicMaterial({ color: beamColors[i % 4], transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      pivot.add(new THREE.Mesh(geo, mat));
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.5, 12), new THREE.MeshBasicMaterial({ color: beamColors[i % 4] }));
      pivot.add(head);
      root.add(pivot);
      stageBeams.push({ pivot, base: a, i });
    }

    // ---------- 6. Màn hình treo trung tâm ----------
    const jCanvas = document.createElement('canvas');
    jCanvas.width = 512; jCanvas.height = 256;
    const jCtx = jCanvas.getContext('2d');
    const jTex = new THREE.CanvasTexture(jCanvas);
    function drawScoreboard(n1, s1, n2, s2, c1, c2) {
      const c = jCtx;
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#1e1b4b');
      c.fillStyle = g; c.fillRect(0, 0, 512, 256);
      c.fillStyle = '#38bdf8'; c.font = '800 26px "Segoe UI", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('WORLD CHAMPIONSHIPS 2026', 256, 32);
      [[n1, s1, c1, 105], [n2, s2, c2, 185]].forEach(([n, sc, col, y]) => {
        c.fillStyle = col || '#ef4444'; c.fillRect(24, y - 30, 14, 60);
        c.fillStyle = '#ffffff'; c.font = '900 38px "Segoe UI", Arial'; c.textAlign = 'left';
        c.fillText(n, 54, y);
        c.fillStyle = '#facc15'; c.font = '900 56px "Segoe UI", Arial'; c.textAlign = 'right';
        c.fillText(String(sc), 488, y);
      });
      jTex.needsUpdate = true;
    }
    drawScoreboard('P1', 0, 'P2', 0);
    const jumbo = new THREE.Group();
    jumbo.position.set(0, 12.4, 0);
    jumbo.add(new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 4.6), darkMat));
    const screenMat = new THREE.MeshBasicMaterial({ map: jTex });
    [[0, 2.31, 0], [0, -2.31, Math.PI], [2.31, 0, Math.PI / 2], [-2.31, 0, -Math.PI / 2]].forEach(([x, z, ry]) => {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.15), screenMat);
      sc.position.set(x, 0, z); sc.rotation.y = ry; jumbo.add(sc);
    });
    const ring = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.12, 4.7), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    ring.position.y = -1.3; jumbo.add(ring);
    [-1.6, 1.6].forEach((x) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, CEIL_Y - 13.6, 6), trussMat);
      cable.position.set(x, (CEIL_Y - 12.4) / 2 + 1.25, 0); jumbo.add(cable);
    });
    root.add(jumbo);

    // ---------- 7. Trọng tài & giám biên ----------
    const chairMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
    const chairAccent = new THREE.MeshLambertMaterial({ color: 0x2563eb });
    function addOfficial(x, z, yaw, tall) {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = yaw;
      const seatY = tall ? 1.75 : 0.47;
      if (tall) {
        [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), chairMat);
          leg.position.set(lx, 0.65, lz); g.add(leg);
        });
        const plat = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.8), chairAccent); plat.position.y = 1.32; g.add(plat);
        for (let k = 0; k < 4; k++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.12), chairMat);
          step.position.set(0, 0.3 + k * 0.3, -0.42); g.add(step);
        }
        const desk = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.3), chairMat);
        desk.position.set(0, 1.95, 0.42); g.add(desk);
      } else {
        [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([lx, lz]) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), chairMat);
          leg.position.set(lx, 0.21, lz); g.add(leg);
        });
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.46), chairAccent);
      seat.position.y = seatY - 0.05; g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.5, 0.05), chairAccent);
      back.position.set(0, seatY + 0.22, -0.23); g.add(back);

      const person = makeSeatedPerson(tall ? 0x0f172a : 0x1e3a8a, ['#f1c27d', '#e0ac69', '#ffdbac'][(Math.random() * 3) | 0]);
      person.group.position.y = seatY;
      g.add(person.group);
      root.add(g);
      officials.push({ head: person.head, yaw, wx: x, wy: seatY + 0.7, wz: z });
    }
    addOfficial(4.45, 0, -Math.PI / 2, true);   // trọng tài chính trên ghế cao
    addOfficial(-4.4, 0, Math.PI / 2, false);   // trọng tài giao cầu
    [[-4.4, 7.4], [4.4, 7.4], [-4.4, -7.4], [4.4, -7.4]].forEach(([x, z]) => {
      addOfficial(x, z, Math.atan2(-x, -z), false); // giám biên
    });

    // ---------- API ----------
    function update(dt, shuttle, time) {
      state.time = time;
      state.excitement = Math.max(0, state.excitement - dt * 0.32);
      if (state.wave > 0) { state.wave -= dt; state.waveAngle += dt * 1.7; }

      state.crowdTimer += dt;
      if (state.crowdTimer >= 1 / 30) {
        state.crowdTimer = 0;
        updateCrowd(time, shuttle ? shuttle.pos : null);
      }

      for (const l of ledTextures) l.tex.offset.x = (time * l.speed) % 1;

      twinkleA.material.opacity = 0.35 + 0.3 * Math.sin(time * 2.6);
      twinkleB.material.opacity = 0.35 + 0.3 * Math.sin(time * 2.1 + 2.0);
      if (state.flash > 0) {
        state.flash = Math.max(0, state.flash - dt * 4.5);
        flashPts.material.opacity = state.flash;
      }

      for (const b of stageBeams) {
        b.pivot.rotation.y = b.base + Math.sin(time * 0.4 + b.i * 1.7) * 0.6;
        b.pivot.rotation.x = -(0.35 + 0.25 * Math.sin(time * 0.55 + b.i));
      }

      if (shuttle) {
        for (const o of officials) {
          const dx = shuttle.pos.x - o.wx, dz = shuttle.pos.z - o.wz, dy = shuttle.pos.y - o.wy;
          const rel = clamp(wrapAngle(Math.atan2(dx, dz) - o.yaw), -1.3, 1.3);
          o.head.rotation.y = damp(o.head.rotation.y, rel, 6, dt);
          o.head.rotation.x = damp(o.head.rotation.x, clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.6, 0.6), 6, dt);
        }
      }
    }

    function excite(a) { state.excitement = Math.min(1, Math.max(state.excitement, a)); }
    function cheer(a) { state.excitement = a === undefined ? 1 : a; }
    function startWave() { state.wave = 6; state.waveAngle = Math.random() * Math.PI * 2; }
    function flash() {
      const arr = flashPts.geometry.attributes.position.array;
      for (let i = 0; i < arr.length / 3; i++) {
        const sp = specs[(Math.random() * N) | 0];
        arr[i * 3] = sp.x; arr[i * 3 + 1] = sp.y + 0.9; arr[i * 3 + 2] = sp.z;
      }
      flashPts.geometry.attributes.position.needsUpdate = true;
      state.flash = 1;
    }

    return { update, excite, cheer, startWave, flash, setScore: drawScoreboard, spectatorCount: N };
  }

  return { build };
})();

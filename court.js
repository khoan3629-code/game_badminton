// Xây dựng sân cầu lông chuẩn BWF Quốc tế 13.40m x 6.10m (giống phối cảnh hình mẫu)
window.BadmintonCourt = (function () {
  const COURT = {
    LENGTH: 13.4,
    HALF_LEN: 6.7,
    WIDTH_DOUBLES: 6.1,
    HALF_W_DOUBLES: 3.05,
    WIDTH_SINGLES: 5.18,
    HALF_W_SINGLES: 2.59,
    SHORT_SERVICE: 1.98,
    LONG_SERVICE_DOUBLES: 5.94, // 6.7 - 0.76
    NET_HEIGHT_POST: 1.55,
    NET_HEIGHT_CENTER: 1.524,
    LINE_WIDTH: 0.045
  };

  function createNetMeshTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, 128, 128);

    // Sợi lưới nylon đan mắt cáo rõ nét như hình mẫu sân cầu lông thật
    c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    c.lineWidth = 3.2;

    const step = 16;
    for (let i = -128; i <= 256; i += step) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + 128, 128);
      c.stroke();

      c.beginPath();
      c.moveTo(i + 128, 0);
      c.lineTo(i, 128);
      c.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(30, 4.5);
    return tex;
  }

  function createCourtMatTexture() {
    // Tạo bề mặt thảm PVC sân cầu lông xanh lá chuẩn có độ nhám tinh tế
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const c = canvas.getContext('2d');
    c.fillStyle = '#059848';
    c.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 3500; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      c.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
      c.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 16);
    return tex;
  }

  function build(scene) {
    const group = new THREE.Group();

    // 1. Sàn nhà thi đấu xanh dương được dựng trong arena.js

    // 2. Thảm xanh lá sân cầu lông (có viền ngoài xanh lá như ảnh mẫu)
    const matTex = createCourtMatTexture();
    const outerMatGeo = new THREE.PlaneGeometry(7.35, 14.85);
    const outerMatMaterial = new THREE.MeshStandardMaterial({
      map: matTex,
      roughness: 0.62,
      metalness: 0.04
    });
    const courtMat = new THREE.Mesh(outerMatGeo, outerMatMaterial);
    courtMat.rotation.x = -Math.PI / 2;
    courtMat.position.y = 0;
    courtMat.receiveShadow = true;
    group.add(courtMat);

    // 3. Hệ thống vạch kẻ trắng chuẩn Quốc tế (y = 0.003 để không bị z-fighting)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const lw = COURT.LINE_WIDTH;

    function addLine(x, z, w, l) {
      const geo = new THREE.PlaneGeometry(w, l);
      const mesh = new THREE.Mesh(geo, lineMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.003, z);
      group.add(mesh);
    }

    const hwD = COURT.HALF_W_DOUBLES; // 3.05
    const hwS = COURT.HALF_W_SINGLES; // 2.59
    const hl = COURT.HALF_LEN;        // 6.70
    const ss = COURT.SHORT_SERVICE;   // 1.98
    const lsD = COURT.LONG_SERVICE_DOUBLES; // 5.94

    // Biên dọc ngoài (đánh đôi) & biên dọc trong (đánh đơn)
    addLine(-hwD, 0, lw, COURT.LENGTH + lw);
    addLine(hwD, 0, lw, COURT.LENGTH + lw);
    addLine(-hwS, 0, lw, COURT.LENGTH);
    addLine(hwS, 0, lw, COURT.LENGTH);

    // Biên ngang cuối sân & vạch giao cầu dài đôi
    addLine(0, -hl, COURT.WIDTH_DOUBLES + lw, lw);
    addLine(0, hl, COURT.WIDTH_DOUBLES + lw, lw);
    addLine(0, -lsD, COURT.WIDTH_DOUBLES, lw);
    addLine(0, lsD, COURT.WIDTH_DOUBLES, lw);

    // Vạch giao cầu ngắn trước lưới
    addLine(0, -ss, COURT.WIDTH_DOUBLES, lw);
    addLine(0, ss, COURT.WIDTH_DOUBLES, lw);

    // Đường trung tâm chia ô giao cầu Phải / Trái (từ vạch ngắn đến cuối sân)
    const centerLen = hl - ss;
    const centerMid = ss + centerLen / 2;
    addLine(0, -centerMid, lw, centerLen);
    addLine(0, centerMid, lw, centerLen);

    // 4. Hai cột lưới đen + Lưới mắt cáo trắng giữa sân
    const postGeo = new THREE.CylinderGeometry(0.032, 0.036, COURT.NET_HEIGHT_POST, 16);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.35,
      metalness: 0.75
    });

    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-hwD - 0.04, COURT.NET_HEIGHT_POST / 2, 0);
    leftPost.castShadow = true;
    group.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(hwD + 0.04, COURT.NET_HEIGHT_POST / 2, 0);
    rightPost.castShadow = true;
    group.add(rightPost);

    // Đế cột lưới
    const baseGeo = new THREE.CylinderGeometry(0.12, 0.15, 0.04, 16);
    [-hwD - 0.04, hwD + 0.04].forEach((px) => {
      const base = new THREE.Mesh(baseGeo, postMat);
      base.position.set(px, 0.02, 0);
      group.add(base);
    });

    // Tấm lưới mắt cáo (cao 0.76m từ 0.77m đến 1.53m)
    const netWidth = (hwD + 0.02) * 2;
    const netHeight = 0.76;
    const netTex = createNetMeshTexture();
    const netGeo = new THREE.PlaneGeometry(netWidth, netHeight);
    const netMat = new THREE.MeshBasicMaterial({
      map: netTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const netMesh = new THREE.Mesh(netGeo, netMat);
    netMesh.position.set(0, 1.145, 0);
    group.add(netMesh);

    // Băng trắng mép trên của lưới (Net Tape)
    const tapeGeo = new THREE.BoxGeometry(netWidth + 0.04, 0.048, 0.018);
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    const topTape = new THREE.Mesh(tapeGeo, tapeMat);
    topTape.position.set(0, COURT.NET_HEIGHT_CENTER, 0);
    topTape.castShadow = true;
    group.add(topTape);

    // Viền dây dưới lưới
    const bottomCordGeo = new THREE.BoxGeometry(netWidth, 0.02, 0.012);
    const bottomCord = new THREE.Mesh(bottomCordGeo, tapeMat);
    bottomCord.position.set(0, 0.765, 0);
    group.add(bottomCord);

    // 5. Bảng LED quanh sân được dựng trong arena.js

    // 6. Vòng tròn dự báo điểm rơi của cầu trên mặt sân (giúp người chơi dễ căn vị trí)
    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75
    });
    const landingRing = new THREE.Mesh(ringGeo, ringMat);
    landingRing.rotation.x = -Math.PI / 2;
    landingRing.position.set(0, 0.012, 3);
    landingRing.visible = false;
    group.add(landingRing);

    const innerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.8 })
    );
    landingRing.add(innerDot);

    scene.add(group);

    return {
      COURT,
      group,
      landingRing,
      netMesh,
      topTape
    };
  }

  return {
    COURT,
    build
  };
})();

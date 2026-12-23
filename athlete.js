// Vận động viên cầu lông 3D + hệ thống cử chỉ tự nhiên (procedural animation)
// - Chuẩn bị vợt trước khi cầu tới (prep), vung vợt 3 pha, bước lunge, split-step
// - Dáng chạy / bước ngang (chassé), xoay người lùi về cuối sân, chân bám sàn
// - Thở, dồn trọng tâm, xoay vợt khi chờ, ăn mừng / thất vọng sau mỗi điểm
window.BadmintonAthlete = (function () {
  const ROSTER = [
    {
      id: 'minh_hoang', name: 'MINH HOÀNG', gender: 'male', style: 'Công thủ toàn diện',
      jerseyColor: '#dc2626', jerseyAccent: '#fef08a', shortsColor: '#1e293b', skinColor: '#f1c29b',
      hairColor: '#1c1917', shoeColor: '#ef4444', headbandColor: '#ffffff', number: '09',
      speed: 1.0, power: 1.02, control: 1.0
    },
    {
      id: 'tuan_kiet', name: 'TUẤN KIỆT', gender: 'male', style: 'Chuyên gia Đập cầu',
      jerseyColor: '#2563eb', jerseyAccent: '#38bdf8', shortsColor: '#0f172a', skinColor: '#eab68c',
      hairColor: '#27201c', shoeColor: '#3b82f6', headbandColor: '#facc15', number: '01',
      speed: 0.96, power: 1.1, control: 0.96
    },
    {
      id: 'thanh_thao', name: 'THANH THẢO', gender: 'female', style: 'Tốc độ & Bỏ nhỏ khéo léo',
      jerseyColor: '#db2777', jerseyAccent: '#fbcfe8', shortsColor: '#1e1b4b', skinColor: '#f6ceb0',
      hairColor: '#291d18', shoeColor: '#f43f5e', headbandColor: '#38bdf8', number: '07',
      speed: 1.09, power: 0.94, control: 1.1
    },
    {
      id: 'bao_ngoc', name: 'BẢO NGỌC', gender: 'female', style: 'Phản xạ & Phông cầu bền bỉ',
      jerseyColor: '#0d9488', jerseyAccent: '#99f6e4', shortsColor: '#111827', skinColor: '#f5cba7',
      hairColor: '#1f1612', shoeColor: '#14b8a6', headbandColor: '#fef08a', number: '12',
      speed: 1.05, power: 0.98, control: 1.06
    }
  ];

  // ---------- Tiện ích ----------
  function damp(current, target, lambda, dt) {
    return current + (target - current) * (1 - Math.exp(-lambda * dt));
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function wrapAngle(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function smooth(w) { w = clamp(w, 0, 1); return w * w * (3 - 2 * w); }
  function applyPose(T, pose, w) {
    if (w <= 0) return;
    for (const k in pose) T[k] = T[k] + (pose[k] - T[k]) * w;
  }

  const JOINT_KEYS = [
    'hipsPitch', 'hipsYaw', 'hipsRoll', 'spinePitch', 'spineYaw', 'spineRoll',
    'headPitch', 'headYaw', 'headRoll',
    'rShoulderX', 'rShoulderY', 'rShoulderZ', 'rElbowX', 'rWristX', 'rWristY', 'rWristZ',
    'lShoulderX', 'lShoulderY', 'lShoulderZ', 'lElbowX',
    'rHipX', 'rHipZ', 'rKneeX', 'lHipX', 'lHipZ', 'lKneeX'
  ];
  const LEG_KEYS = new Set(['rHipX', 'rHipZ', 'rKneeX', 'lHipX', 'lHipZ', 'lKneeX', 'hipsPitch', 'hipsYaw', 'hipsRoll']);
  const HEAD_KEYS = new Set(['headPitch', 'headYaw', 'headRoll']);

  // ---------- Thư viện tư thế tay ----------
  // Quy ước: nhân vật nhìn về +Z cục bộ, tay phải ở -X. Vai X âm = đưa tay ra trước/lên trên.
  const ARM_BASE = {
    rShoulderX: -0.55, rShoulderY: -0.25, rShoulderZ: -0.3, rElbowX: -1.25, rWristX: 0.1, rWristY: 0, rWristZ: -0.1,
    lShoulderX: -0.45, lShoulderY: -0.1, lShoulderZ: 0.35, lElbowX: -1.0
  };
  const STANCE_ARMS = {
    rally: ARM_BASE,
    receive: {
      rShoulderX: -1.1, rShoulderY: -0.2, rShoulderZ: -0.35, rElbowX: -1.3, rWristX: 0.4, rWristY: 0, rWristZ: -0.1,
      lShoulderX: -0.8, lShoulderY: -0.1, lShoulderZ: 0.45, lElbowX: -0.8
    },
    idle: {
      rShoulderX: -0.15, rShoulderY: -0.1, rShoulderZ: -0.14, rElbowX: -0.7, rWristX: 0.5, rWristY: 0, rWristZ: 0,
      lShoulderX: -0.05, lShoulderY: 0, lShoulderZ: 0.12, lElbowX: -0.35
    }
  };

  const ARM_POSES = {
    overhead: {
      // Tư thế "cánh cung": vợt ra sau lưng, tay trái chỉ lên quả cầu
      prep: { spineYaw: -0.6, spinePitch: -0.12, rShoulderX: -2.6, rShoulderY: 0.15, rShoulderZ: -0.45, rElbowX: -1.6, rWristX: -0.5, lShoulderX: -2.2, lShoulderY: 0, lShoulderZ: 0.25, lElbowX: -0.2 },
      contact: { spineYaw: 0.2, spinePitch: 0.08, rShoulderX: -3.0, rShoulderY: 0, rShoulderZ: -0.12, rElbowX: -0.08, rWristX: 1.15, lShoulderX: -0.8, lShoulderY: 0, lShoulderZ: 0.35, lElbowX: -1.3 },
      follow: { spineYaw: 0.6, spinePitch: 0.38, rShoulderX: -0.55, rShoulderY: 0.45, rShoulderZ: 0.4, rElbowX: -0.7, rWristX: 0.9, lShoulderX: 0.15, lShoulderY: 0, lShoulderZ: 0.3, lElbowX: -1.4 }
    },
    forehand: {
      prep: { spineYaw: -0.55, spinePitch: 0.12, rShoulderX: -0.5, rShoulderY: -0.5, rShoulderZ: -0.95, rElbowX: -1.4, rWristX: -0.5, lShoulderX: -0.8, lShoulderY: 0, lShoulderZ: 0.55, lElbowX: -0.6 },
      contact: { spineYaw: 0.05, spinePitch: 0.12, rShoulderX: -1.25, rShoulderY: -0.15, rShoulderZ: -0.7, rElbowX: -0.25, rWristX: 0.5, lShoulderX: -0.2, lShoulderZ: 0.7, lElbowX: -0.5 },
      follow: { spineYaw: 0.5, spinePitch: 0.15, rShoulderX: -1.5, rShoulderY: 0.6, rShoulderZ: 0.25, rElbowX: -1.2, rWristX: 0.6, lShoulderX: 0.1, lShoulderZ: 0.6, lElbowX: -0.8 }
    },
    backhand: {
      prep: { spineYaw: 0.75, spinePitch: 0.1, rShoulderX: -1.15, rShoulderY: 0.8, rShoulderZ: 0.75, rElbowX: -1.6, rWristX: -0.4, lShoulderX: 0.25, lShoulderZ: 0.45, lElbowX: -1.1 },
      contact: { spineYaw: 0.35, spinePitch: 0.1, rShoulderX: -1.4, rShoulderY: 0.3, rShoulderZ: 0.05, rElbowX: -0.3, rWristX: 0.3, lShoulderX: 0.3, lShoulderZ: 0.6, lElbowX: -0.6 },
      follow: { spineYaw: -0.05, spinePitch: 0.1, rShoulderX: -1.7, rShoulderY: -0.3, rShoulderZ: -0.85, rElbowX: -0.45, rWristX: 0.5, lShoulderX: 0.2, lShoulderZ: 0.55, lElbowX: -0.7 }
    },
    low: {
      // Cứu cầu thấp / bỏ nhỏ: vợt hạ thấp, người cúi theo bước lunge
      prep: { spineYaw: -0.35, spinePitch: 0.4, rShoulderX: 0.25, rShoulderY: -0.2, rShoulderZ: -0.55, rElbowX: -0.3, rWristX: 1.2, lShoulderX: 0.55, lShoulderY: 0, lShoulderZ: 0.7, lElbowX: -0.3 },
      contact: { spineYaw: 0, spinePitch: 0.45, rShoulderX: -0.95, rShoulderY: -0.1, rShoulderZ: -0.35, rElbowX: -0.2, rWristX: 1.5, lShoulderX: 0.6, lShoulderZ: 0.75, lElbowX: -0.25 },
      follow: { spineYaw: 0.3, spinePitch: 0.2, rShoulderX: -2.3, rShoulderY: 0.2, rShoulderZ: -0.1, rElbowX: -0.9, rWristX: 0.7, lShoulderX: 0.3, lShoulderZ: 0.6, lElbowX: -0.5 }
    },
    serve: {
      // Tay trái cầm cầu phía trước, tay phải đưa vợt ra sau
      prep: { spineYaw: -0.3, spinePitch: 0.12, rShoulderX: 0.55, rShoulderY: -0.2, rShoulderZ: -0.4, rElbowX: -0.45, rWristX: 1.2, rWristY: 0, rWristZ: 0, lShoulderX: -1.05, lShoulderY: -0.35, lShoulderZ: 0.15, lElbowX: -0.55 },
      contact: { spineYaw: 0.08, spinePitch: 0.14, rShoulderX: -0.85, rShoulderY: -0.1, rShoulderZ: -0.25, rElbowX: -0.35, rWristX: 1.6, lShoulderX: -0.35, lShoulderY: -0.2, lShoulderZ: 0.25, lElbowX: -0.4 },
      follow: { spineYaw: 0.4, spinePitch: 0.08, rShoulderX: -2.2, rShoulderY: 0.4, rShoulderZ: 0.15, rElbowX: -1.0, rWristX: 0.7, lShoulderX: -0.2, lShoulderY: 0, lShoulderZ: 0.3, lElbowX: -0.5 }
    }
  };
  STANCE_ARMS.serve = ARM_POSES.serve.prep;

  // Bước lunge: chân phải bước dài lên trước, chân trái duỗi sau
  const LUNGE = { rHipX: -1.05, rHipZ: -0.12, rKneeX: 1.2, lHipX: 0.3, lHipZ: 0.12, lKneeX: 0.12, hipsPitch: 0.25 };
  // Bật nhảy đập cầu: kiểu "cắt kéo" (scissor kick)
  const SCISSOR = { rHipX: 0.35, rKneeX: 1.0, lHipX: -0.65, lKneeX: 0.7, rHipZ: -0.1, lHipZ: 0.1 };

  const CELEBRATE_A = { spinePitch: -0.12, spineYaw: 0.1, rShoulderX: -2.85, rShoulderY: 0, rShoulderZ: -0.35, rElbowX: -0.2, rWristX: 0.9, lShoulderX: -0.7, lShoulderY: 0, lShoulderZ: 0.45, lElbowX: -2.1 };
  const CELEBRATE_B = { spinePitch: 0.38, spineYaw: 0.25, rShoulderX: -0.35, rShoulderY: 0, rShoulderZ: -0.3, rElbowX: -1.8, rWristX: 0.3, lShoulderX: -0.45, lShoulderY: 0, lShoulderZ: 0.35, lElbowX: -2.2 };
  const DEJECTED = { spinePitch: 0.3, spineYaw: 0, rShoulderX: 0.05, rShoulderY: 0, rShoulderZ: -0.14, rElbowX: -0.35, rWristX: 0.8, lShoulderX: 0.08, lShoulderY: 0, lShoulderZ: 0.14, lElbowX: -0.3 };

  // ---------- Texture & lưới vợt ----------
  function createJerseyTexture(mainHex, accentHex, numberStr) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 256;
    const c = canvas.getContext('2d');
    c.fillStyle = mainHex; c.fillRect(0, 0, 256, 256);
    c.fillStyle = accentHex; c.globalAlpha = 0.25;
    c.beginPath(); c.moveTo(0, 190); c.lineTo(256, 110); c.lineTo(256, 150); c.lineTo(0, 230); c.closePath(); c.fill();
    c.globalAlpha = 0.9; c.fillRect(0, 0, 256, 16);
    c.fillStyle = '#ffffff';
    c.font = '900 54px "Segoe UI", Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(numberStr, 64, 115); c.fillText(numberStr, 192, 115);
    return new THREE.CanvasTexture(canvas);
  }

  function createRacketStringTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 160;
    const c = canvas.getContext('2d');
    c.strokeStyle = 'rgba(240, 248, 255, 0.65)'; c.lineWidth = 1.4;
    for (let x = 8; x < 128; x += 9) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 160); c.stroke(); }
    for (let y = 8; y < 160; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y); c.stroke(); }
    return new THREE.CanvasTexture(canvas);
  }

  function createLimbSegment(topR, botR, length, material) {
    const group = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, length, 16), material);
    cyl.position.y = -length / 2;
    cyl.castShadow = true; cyl.receiveShadow = true;
    group.add(cyl);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(topR * 0.98, 14, 12), material);
    joint.castShadow = true;
    group.add(joint);
    return group;
  }

  function createBadmintonRacket(accentColor) {
    const racket = new THREE.Group();
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const shaftMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.25 });
    const frameMat = new THREE.MeshStandardMaterial({ color: accentColor, metalness: 0.4, roughness: 0.3 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.17, 12), gripMat);
    handle.position.y = 0.07; racket.add(handle);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0065, 0.24, 10), shaftMat);
    shaft.position.y = 0.27; racket.add(shaft);
    const tJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.03, 10), frameMat);
    tJoint.position.y = 0.39; racket.add(tJoint);

    const headGroup = new THREE.Group();
    headGroup.position.y = 0.535;
    headGroup.scale.set(0.84, 1.12, 1.0);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.0085, 10, 28), frameMat);
    hoop.castShadow = true; headGroup.add(hoop);
    const strings = new THREE.Mesh(
      new THREE.CircleGeometry(0.119, 24),
      new THREE.MeshBasicMaterial({ map: createRacketStringTexture(), transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false })
    );
    headGroup.add(strings);
    racket.add(headGroup);

    const sweetSpot = new THREE.Object3D();
    sweetSpot.position.set(0, 0.54, 0);
    racket.add(sweetSpot);
    racket.userData.sweetSpot = sweetSpot;
    return racket;
  }

  // ---------- Lớp Vận động viên ----------
  class Athlete {
    constructor(scene, side, profile) {
      this.scene = scene;
      this.side = side; // 1: sân gần (nhìn về -Z), -1: sân xa (nhìn về +Z)
      this.profile = profile || ROSTER[0];

      this.root = new THREE.Group();
      this.pos = new THREE.Vector3(0, 0, side * 3.6);
      this.vel = new THREE.Vector3();
      this.baseFacingYaw = side === 1 ? Math.PI : 0;
      this.currentYaw = this.baseFacingYaw;

      this.jumpY = 0; this.jumpVel = 0; this.isGrounded = true; this.bigJump = false;
      this.runPhase = 0;
      this.time = Math.random() * 10;
      this.squeakCooldown = 0;
      this.splitT = 0;
      this.hipsY = 0.9;
      this.ptX = 0; this.ptZ = 0;

      this.stance = 'idle';       // idle | serve | receive | rally
      this.swing = null;          // động tác vung vợt hiện tại
      this.emote = null;          // ăn mừng / thất vọng
      this.prepWeight = 0;
      this.prepKind = 'forehand';

      this.joints = {};
      JOINT_KEYS.forEach((k) => { this.joints[k] = 0; });
      this._T = {};
      this._tmpV = new THREE.Vector3();

      this._buildHumanModel();
      this.root.position.copy(this.pos);
      this.root.rotation.y = this.baseFacingYaw;
      scene.add(this.root);
    }

    _buildHumanModel() {
      const p = this.profile;
      const isFemale = p.gender === 'female';

      const skinMat = new THREE.MeshStandardMaterial({ color: p.skinColor, roughness: 0.58 });
      const jerseyMat = new THREE.MeshStandardMaterial({ map: createJerseyTexture(p.jerseyColor, p.jerseyAccent, p.number), roughness: 0.52 });
      const sleeveMat = new THREE.MeshStandardMaterial({ color: p.jerseyColor, roughness: 0.55 });
      const shortsMat = new THREE.MeshStandardMaterial({ color: p.shortsColor, roughness: 0.62 });
      const hairMat = new THREE.MeshStandardMaterial({ color: p.hairColor, roughness: 0.75 });
      const sockMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
      const shoeMat = new THREE.MeshStandardMaterial({ color: p.shoeColor, roughness: 0.4 });
      const soleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.6 });

      const contactShadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.38, 24),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false })
      );
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = 0.005;
      this.contactShadow = contactShadow;
      this.root.add(contactShadow);

      // Hông
      this.hips = new THREE.Group();
      this.hips.position.y = 0.94;
      this.root.add(this.hips);
      const pelvisWidth = isFemale ? 0.165 : 0.175;
      const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(pelvisWidth, pelvisWidth * 0.95, 0.17, 16), shortsMat);
      pelvis.scale.set(1.08, 1, 0.76);
      pelvis.castShadow = true;
      this.hips.add(pelvis);

      // Thân
      this.spine = new THREE.Group();
      this.spine.position.y = 0.07;
      this.hips.add(this.spine);
      const chestTop = isFemale ? 0.175 : 0.205;
      const waistBot = isFemale ? 0.14 : 0.165;
      const torsoHeight = isFemale ? 0.44 : 0.47;
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(chestTop, waistBot, torsoHeight, 18), jerseyMat);
      torso.position.y = torsoHeight / 2;
      torso.scale.set(1.12, 1, 0.72);
      torso.castShadow = true; torso.receiveShadow = true;
      this.torsoMesh = torso;
      this.spine.add(torso);

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(chestTop * 0.88, 16, 12), sleeveMat);
      shoulderCap.position.y = torsoHeight - 0.02;
      shoulderCap.scale.set(1.25, 0.42, 0.76);
      shoulderCap.castShadow = true;
      this.spine.add(shoulderCap);

      // Cổ & đầu
      this.neck = new THREE.Group();
      this.neck.position.y = torsoHeight + 0.03;
      this.spine.add(this.neck);
      const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 14), skinMat);
      neckMesh.position.y = 0.035; neckMesh.castShadow = true;
      this.neck.add(neckMesh);

      this.head = new THREE.Group();
      this.head.rotation.order = 'YXZ';
      this.head.position.y = 0.13;
      this.neck.add(this.head);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 18), skinMat);
      skull.scale.set(0.92, 1.08, 0.98); skull.castShadow = true;
      this.head.add(skull);
      [-0.102, 0.102].forEach((ex) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), skinMat);
        ear.scale.set(0.55, 1.1, 0.8); ear.position.set(ex, 0, -0.01);
        this.head.add(ear);
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
      [-0.038, 0.038].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), eyeMat);
        eye.position.set(ex, 0.015, 0.098); this.head.add(eye);
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.006, 0.01), hairMat);
        brow.position.set(ex, 0.036, 0.101); this.head.add(brow);
      });
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 8), skinMat);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.004, 0.112);
      this.head.add(nose);
      const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.006), new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));
      mouth.position.set(0, -0.045, 0.1);
      this.head.add(mouth);

      const headband = new THREE.Mesh(
        new THREE.CylinderGeometry(0.108, 0.108, 0.032, 20, 1, true),
        new THREE.MeshStandardMaterial({ color: p.headbandColor, roughness: 0.5, side: THREE.DoubleSide })
      );
      headband.scale.set(0.95, 1, 1.01); headband.position.y = 0.046;
      this.head.add(headband);

      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.116, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      hairCap.scale.set(0.94, 1.08, 1.02); hairCap.rotation.x = -0.18; hairCap.position.y = 0.012;
      hairCap.castShadow = true;
      this.head.add(hairCap);

      if (isFemale) {
        this.ponytail = new THREE.Group();
        this.ponytail.position.set(0, 0.03, -0.11);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.21, 12), hairMat);
        tail.rotation.x = -2.35; tail.position.set(0, -0.07, -0.06); tail.castShadow = true;
        this.ponytail.add(tail);
        this.head.add(this.ponytail);
      }

      // Tay
      const shoulderOffsetX = isFemale ? 0.215 : 0.245;
      const shoulderY = torsoHeight - 0.04;

      this.rShoulder = new THREE.Group();
      this.rShoulder.position.set(-shoulderOffsetX, shoulderY, 0);
      this.spine.add(this.rShoulder);
      this.rShoulder.add(createLimbSegment(0.064, 0.058, 0.13, sleeveMat));
      this.rShoulder.add(createLimbSegment(0.052, 0.044, 0.27, skinMat));
      this.rElbow = new THREE.Group();
      this.rElbow.position.y = -0.27;
      this.rShoulder.add(this.rElbow);
      this.rElbow.add(createLimbSegment(0.043, 0.033, 0.25, skinMat));
      const wristBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.037, 0.036, 0.045, 12),
        new THREE.MeshStandardMaterial({ color: p.headbandColor, roughness: 0.6 })
      );
      wristBand.position.y = -0.22;
      this.rElbow.add(wristBand);
      this.rWrist = new THREE.Group();
      this.rWrist.position.y = -0.25;
      this.rElbow.add(this.rWrist);
      const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), skinMat);
      rHand.scale.set(0.85, 1.15, 0.95); rHand.position.y = -0.02;
      this.rWrist.add(rHand);
      this.racket = createBadmintonRacket(p.jerseyColor);
      this.racket.rotation.x = 2.12;
      this.rWrist.add(this.racket);

      this.lShoulder = new THREE.Group();
      this.lShoulder.position.set(shoulderOffsetX, shoulderY, 0);
      this.spine.add(this.lShoulder);
      this.lShoulder.add(createLimbSegment(0.064, 0.058, 0.13, sleeveMat));
      this.lShoulder.add(createLimbSegment(0.052, 0.044, 0.27, skinMat));
      this.lElbow = new THREE.Group();
      this.lElbow.position.y = -0.27;
      this.lShoulder.add(this.lElbow);
      this.lElbow.add(createLimbSegment(0.043, 0.033, 0.25, skinMat));
      const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
      lHand.position.y = -0.26;
      this.lElbow.add(lHand);
      this.lHandAnchor = new THREE.Object3D();
      this.lHandAnchor.position.set(0, -0.29, 0.02);
      this.lElbow.add(this.lHandAnchor);

      // Chân
      const buildLeg = (hipX) => {
        const hipJoint = new THREE.Group();
        hipJoint.position.set(hipX, -0.04, 0);
        this.hips.add(hipJoint);
        hipJoint.add(createLimbSegment(0.095, 0.088, 0.21, shortsMat));
        hipJoint.add(createLimbSegment(0.078, 0.062, 0.42, skinMat));
        const kneeJoint = new THREE.Group();
        kneeJoint.position.y = -0.42;
        hipJoint.add(kneeJoint);
        kneeJoint.add(createLimbSegment(0.06, 0.043, 0.41, skinMat));
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.044, 0.14, 14), sockMat);
        sock.position.y = -0.35; sock.castShadow = true;
        kneeJoint.add(sock);
        const ankleJoint = new THREE.Group();
        ankleJoint.position.y = -0.42;
        kneeJoint.add(ankleJoint);
        const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.072, 0.24), shoeMat);
        shoeBody.position.set(0, -0.035, 0.045); shoeBody.castShadow = true;
        ankleJoint.add(shoeBody);
        const shoeToe = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), shoeMat);
        shoeToe.scale.set(1.0, 0.65, 1.2); shoeToe.position.set(0, -0.042, 0.155);
        ankleJoint.add(shoeToe);
        const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.022, 0.265), soleMat);
        shoeSole.position.set(0, -0.068, 0.052);
        ankleJoint.add(shoeSole);
        return { hipJoint, kneeJoint, ankleJoint };
      };
      this.rightLeg = buildLeg(-0.105);
      this.leftLeg = buildLeg(0.105);
    }

    // ---------- API điều khiển cử chỉ ----------
    setStance(stance) { this.stance = stance; }

    // Nhún bật nhẹ (split-step) đúng lúc đối thủ chạm cầu
    splitStep() {
      if (this.isGrounded && !this.swing) {
        this.jumpVel = 1.5;
        this.isGrounded = false;
        this.bigJump = false;
        this.splitT = 0.4;
      }
    }

    celebrate() {
      const type = Math.random() < 0.7 ? 'A' : 'B';
      this.emote = { type, t: 0, dur: 2.0 };
      this.swing = null;
      if (type === 'A' && this.isGrounded) {
        this.jumpVel = 3.2; this.isGrounded = false; this.bigJump = false;
      }
    }

    dejected() {
      this.emote = { type: 'D', t: 0, dur: 1.8 };
      this.swing = null;
    }

    triggerSwing(shotType, shuttlePos) {
      const localR = (shuttlePos.x - this.pos.x) * this.side; // dương = bên phải cơ thể
      const h = shuttlePos.y;
      const dist = Math.hypot(shuttlePos.x - this.pos.x, shuttlePos.z - this.pos.z);

      let kind;
      if (shotType === 'serve') kind = 'serve';
      else if (h > 1.6) kind = 'overhead';
      else if (localR < -0.12) kind = 'backhand';
      else if (h < 0.85) kind = 'low';
      else kind = 'forehand';

      let lunge = 0;
      if (kind === 'low' || kind === 'forehand' || kind === 'backhand') {
        if (dist > 0.7 || h < 0.9) lunge = clamp((dist - 0.3) / 1.0, 0.4, 1);
      }

      const isJumpSmash = shotType === 'smash' && h > 1.95 && this.isGrounded;
      if (isJumpSmash) {
        this.jumpVel = 4.2; this.isGrounded = false; this.bigJump = true;
      }

      const dur = kind === 'serve' ? 0.55 : kind === 'overhead' ? (shotType === 'smash' ? 0.46 : 0.5) : 0.42;
      this.swing = { kind, type: shotType, t: 0, dur, lunge };
      this.prepWeight *= 0.5;
    }

    getRacketWorldPos() {
      const v = new THREE.Vector3();
      this.racket.userData.sweetSpot.getWorldPosition(v);
      return v;
    }

    getLeftHandWorldPos() {
      const v = new THREE.Vector3();
      this.lHandAnchor.getWorldPosition(v);
      return v;
    }

    getServeSpot(isServer, serveRightCourt) {
      const sign = serveRightCourt ? 1 : -1;
      return {
        x: this.side === 1 ? 0.85 * sign : -0.85 * sign,
        z: this.side * (isServer ? 2.55 : 3.65)
      };
    }

    resetForServe(isServer, serveRightCourt) {
      const spot = this.getServeSpot(isServer, serveRightCourt);
      this.pos.set(spot.x, 0, spot.z);
      this.vel.set(0, 0, 0);
      this.jumpY = 0; this.jumpVel = 0; this.isGrounded = true; this.bigJump = false;
      this.swing = null;
      this.emote = null;
      this.prepWeight = 0;
      this.stance = isServer ? 'serve' : 'receive';
      this.root.position.copy(this.pos);
    }

    // ---------- Vòng lặp cử chỉ mỗi khung hình ----------
    update(dt, moveDirX, moveDirZ, shuttle) {
      this.time += dt;
      const t = this.time;
      if (this.squeakCooldown > 0) this.squeakCooldown -= dt;
      if (this.splitT > 0) this.splitT -= dt;
      if (this.emote) {
        this.emote.t += dt;
        if (this.emote.t >= this.emote.dur) this.emote = null;
      }

      // 1. Di chuyển có quán tính
      const maxSpeed = 6.35 * this.profile.speed;
      const inputMag = Math.hypot(moveDirX, moveDirZ);
      const lungeSlow = this.swing && this.swing.lunge > 0 ? 0.6 : 1;
      const prevVx = this.vel.x, prevVz = this.vel.z;
      const accel = inputMag > 0.01 ? 13 : 10;
      this.vel.x = damp(this.vel.x, moveDirX * maxSpeed * lungeSlow, accel, dt);
      this.vel.z = damp(this.vel.z, moveDirZ * maxSpeed * lungeSlow, accel, dt);

      const accelMag = Math.hypot(this.vel.x - prevVx, this.vel.z - prevVz) / Math.max(dt, 0.001);
      if (this.isGrounded && accelMag > 95 && this.squeakCooldown <= 0) {
        window.BadmintonAudio.playShoeSqueak();
        this.squeakCooldown = 0.4;
      }

      this.pos.x = clamp(this.pos.x + this.vel.x * dt, -3.35, 3.35);
      this.pos.z += this.vel.z * dt;
      if (this.side === 1) this.pos.z = clamp(this.pos.z, 0.58, 7.15);
      else this.pos.z = clamp(this.pos.z, -7.15, -0.58);

      if (!this.isGrounded) {
        this.jumpY += this.jumpVel * dt;
        this.jumpVel -= 14.8 * dt;
        if (this.jumpY <= 0) {
          this.jumpY = 0; this.jumpVel = 0; this.isGrounded = true;
          if (this.bigJump) window.BadmintonAudio.playShoeSqueak();
          this.bigJump = false;
          this.splitT = Math.max(this.splitT, 0.22); // khuỵu gối giảm chấn khi tiếp đất
        }
      }
      this.root.position.set(this.pos.x, this.jumpY, this.pos.z);
      this.contactShadow.position.y = -this.jumpY + 0.005;
      this.contactShadow.scale.setScalar(Math.max(0.45, 1 - this.jumpY * 0.35));

      // 2. Phân tích vận tốc theo hệ trục cơ thể
      const speed = Math.hypot(this.vel.x, this.vel.z);
      const speedRatio = Math.min(1, speed / maxSpeed);
      const vF = this.vel.z * -this.side;  // dương = tiến về lưới
      const vR = this.vel.x * this.side;   // dương = sang phải cơ thể
      const fwdW = speed > 0.05 ? Math.abs(vF) / speed : 0;
      const latW = speed > 0.05 ? Math.abs(vR) / speed : 0;
      const gaitW = Math.min(1, speed / 1.0) * (this.isGrounded ? 1 : 0.3);

      // Xoay người: lùi về cuối sân thì xoay vai nghiêng như VĐV thật
      let yawOff = -0.28 * (vR / maxSpeed);
      const backR = Math.max(0, -vF / maxSpeed);
      yawOff += 0.75 * backR * (vR < -0.25 * maxSpeed ? 1 : -1);
      if (this.stance === 'serve') yawOff -= 0.22;
      this.currentYaw = damp(this.currentYaw, this.baseFacingYaw + yawOff, 9, dt);
      this.root.rotation.y = this.currentYaw;

      if (speed > 0.15 && this.isGrounded) {
        this.runPhase += dt * Math.PI * 2 * (0.85 + speed * 0.33);
      }
      const s = Math.sin(this.runPhase), c = Math.cos(this.runPhase);

      // 3. Tư thế nền theo trạng thái
      const T = this._T;
      const st = this.stance;
      const emoteType = this.emote ? this.emote.type : null;
      let crouch = st === 'idle' ? 0.12 : st === 'receive' ? 0.85 : st === 'serve' ? 0.3 : 0.6;
      if (st !== 'idle') crouch += speedRatio * 0.15;
      if (this.splitT > 0) crouch += 0.3 * Math.sin(clamp(1 - this.splitT / 0.4, 0, 1) * Math.PI);
      if (emoteType === 'B') crouch = 0.6;
      if (emoteType === 'D') crouch = 0.04;

      const breath = Math.sin(t * 2.3);
      const sway = Math.sin(t * 0.85) * (1 - gaitW);

      T.hipsPitch = 0.05 + 0.22 * crouch + (vF / maxSpeed) * 0.12;
      T.hipsYaw = 0.12 * s * gaitW * fwdW;
      T.hipsRoll = 0.035 * sway + 0.05 * s * gaitW;
      T.spinePitch = 0.03 + 0.1 * crouch + breath * 0.012 + (vF / maxSpeed) * 0.08;
      T.spineYaw = -0.1 * s * gaitW * fwdW;
      T.spineRoll = -0.02 * sway;
      T.headPitch = 0; T.headYaw = 0; T.headRoll = 0;

      // Chân: khuỵu gối thủ cầu + dáng chạy
      const stanceW = 0.06 + 0.13 * crouch + (emoteType === 'B' ? 0.08 : 0);
      T.rHipX = -0.5 * crouch; T.lHipX = -0.5 * crouch;
      T.rKneeX = 0.95 * crouch + 0.05; T.lKneeX = 0.95 * crouch + 0.05;
      T.rHipZ = -stanceW; T.lHipZ = stanceW;
      if (st === 'receive' || st === 'serve') {
        T.lHipX -= 0.32; T.rHipX += 0.22; T.lKneeX += 0.1;
      }
      const A = (0.28 + 0.5 * speedRatio) * gaitW * (0.3 + 0.7 * fwdW);
      T.rHipX += -A * s; T.lHipX += A * s;
      const K = gaitW * (0.3 + 0.8 * speedRatio) * (0.4 + 0.6 * fwdW);
      T.rKneeX += K * Math.max(0, c); T.lKneeX += K * Math.max(0, -c);
      // Bước ngang kiểu chassé
      const dirR = vR >= 0 ? 1 : -1;
      const L = latW * gaitW * 0.28;
      T.rHipZ -= L * Math.max(0, s * dirR); T.lHipZ += L * Math.max(0, -s * dirR);
      T.rKneeX += latW * gaitW * 0.25 * Math.max(0, s); T.lKneeX += latW * gaitW * 0.25 * Math.max(0, -s);

      // Tay nền
      Object.assign(T, ARM_BASE);
      Object.assign(T, STANCE_ARMS[st] || ARM_BASE);
      T.lShoulderX += -0.55 * s * gaitW * fwdW;
      T.rShoulderX += 0.2 * s * gaitW * fwdW;
      T.lElbowX -= 0.3 * gaitW * speedRatio;
      T.rShoulderZ -= breath * 0.012; T.lShoulderZ += breath * 0.012;
      if (st === 'idle') T.rWristY = Math.sin(t * 2.2) * 0.35;           // xoay vợt khi thả lỏng
      else if (st === 'receive') T.rWristY = Math.sin(t * 5) * 0.08;    // nhịp vợt sẵn sàng

      // 4. Chuẩn bị vợt khi cầu đang bay tới (anticipation)
      let prepTarget = 0;
      if (shuttle && shuttle.inPlay && shuttle.lastHitter !== this.side && st === 'rally' && !this.swing && !this.emote) {
        const dz = this.pos.z - shuttle.pos.z;
        const vz = shuttle.vel.z;
        let tA = 99;
        if (Math.abs(vz) > 0.25 && Math.sign(vz) === Math.sign(dz)) tA = dz / vz;
        const hd = Math.hypot(shuttle.pos.x - this.pos.x, dz);
        if (hd < 1.8) tA = Math.min(tA, 0.25);
        if (tA < 0.95) {
          const tt = clamp(tA, 0, 0.95);
          const yC = shuttle.pos.y + shuttle.vel.y * tt - 4.0 * tt * tt;
          const xC = shuttle.pos.x + shuttle.vel.x * tt * 0.8;
          const lr = (xC - this.pos.x) * this.side;
          if (yC > 1.65) this.prepKind = 'overhead';
          else if (lr < -0.15) this.prepKind = 'backhand';
          else if (yC < 0.85) this.prepKind = 'low';
          else this.prepKind = 'forehand';
          prepTarget = clamp(1.25 - tA / 0.75, 0, 1);
        }
      }
      this.prepWeight = damp(this.prepWeight, prepTarget, 9, dt);
      if (this.prepWeight > 0.01) {
        applyPose(T, ARM_POSES[this.prepKind].prep, this.prepWeight);
        if (this.prepKind === 'overhead') T.hipsYaw -= 0.3 * this.prepWeight;
        if (this.prepKind === 'low') { T.rKneeX += 0.25 * this.prepWeight; T.lKneeX += 0.25 * this.prepWeight; }
      }

      // 5. Vung vợt: quật tới điểm chạm -> thu vợt -> trở về
      if (this.swing) {
        const sw = this.swing;
        sw.t += dt;
        const p = sw.t / sw.dur;
        const P = ARM_POSES[sw.kind];
        if (p < 0.16) applyPose(T, P.contact, 1);
        else if (p < 0.62) applyPose(T, P.follow, 1);
        else applyPose(T, P.follow, smooth(1 - (p - 0.62) / 0.38));
        if (sw.lunge > 0) {
          const lw = p < 0.15 ? p / 0.15 : p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
          applyPose(T, LUNGE, smooth(lw) * sw.lunge);
        }
        if (p >= 1) this.swing = null;
      }

      // Tư thế trên không
      if (!this.isGrounded && this.bigJump) applyPose(T, SCISSOR, 1);
      else if (!this.isGrounded) { T.rKneeX += 0.2; T.lKneeX += 0.2; }

      // 6. Ánh mắt dõi theo cầu (xoay cả thân khi cầu bay ra sau lưng)
      let lookTarget = null;
      if (st === 'serve') lookTarget = this._tmpV.set(0, 1.3, -this.side * 4.2);
      else if (st === 'idle') lookTarget = this._tmpV.set(0, 1.5, 0);
      else if (shuttle) lookTarget = shuttle.pos;
      if (lookTarget && !this.emote) {
        const hx = lookTarget.x - this.pos.x, hz = lookTarget.z - this.pos.z;
        const hy = lookTarget.y - (this.jumpY + 1.62);
        const lookYaw = clamp(wrapAngle(Math.atan2(hx, hz) - this.currentYaw), -1.7, 1.7);
        const lookPitch = -Math.atan2(hy, Math.max(0.3, Math.hypot(hx, hz)));
        const extra = lookYaw - clamp(lookYaw, -0.9, 0.9);
        if (!this.swing) T.spineYaw += extra * 0.55;
        T.headYaw = clamp(lookYaw - T.spineYaw - T.hipsYaw, -1.15, 1.15);
        T.headPitch = clamp(lookPitch - T.spinePitch - T.hipsPitch, -1.0, 0.6);
      }

      // 7. Ăn mừng / thất vọng
      if (this.emote) {
        const e = this.emote, et = e.t;
        const ws = smooth(Math.min(1, et / 0.18) * Math.min(1, (e.dur - et) / 0.35));
        if (e.type === 'A') {
          applyPose(T, CELEBRATE_A, ws);
          if (et < 1.0) T.lElbowX += Math.sin(et * 13) * 0.35 * ws;
          T.headPitch = lerp(T.headPitch, -0.35, ws);
        } else if (e.type === 'B') {
          applyPose(T, CELEBRATE_B, ws);
          const pump = Math.sin(et * 11) * 0.3 * ws;
          T.rElbowX += pump; T.lElbowX -= pump;
          T.headPitch = lerp(T.headPitch, -0.15, ws);
        } else {
          applyPose(T, DEJECTED, ws);
          T.headPitch = lerp(T.headPitch, 0.55, ws);
          const shake = et > 0.25 && et < 1.3 ? Math.sin(et * 8) * 0.28 : 0;
          T.headYaw = lerp(T.headYaw, shake, ws);
        }
      }

      // 8. Làm mượt toàn bộ khớp
      const j = this.joints;
      for (let i = 0; i < JOINT_KEYS.length; i++) {
        const k = JOINT_KEYS[i];
        const lam = HEAD_KEYS.has(k) ? 9 : LEG_KEYS.has(k) ? 20 : (this.swing ? 30 : 13);
        j[k] = damp(j[k], T[k], lam, dt);
      }

      // 9. Chân bám sàn: tính độ cao hông từ góc chân để bàn chân luôn chạm đất
      const hp = j.hipsPitch;
      const legV = (hx, kx, hz) => (0.42 * Math.cos(hp + hx) + 0.42 * Math.cos(hp + hx + kx)) * Math.cos(hz);
      const rV = legV(j.rHipX, j.rKneeX, j.rHipZ);
      const lV = legV(j.lHipX, j.lKneeX, j.lHipZ);
      const hipsTarget = this.isGrounded ? 0.118 + Math.max(rV, lV) : 0.93;
      this.hipsY = damp(this.hipsY, hipsTarget, 30, dt);

      this.hips.position.y = this.hipsY;
      this.hips.position.x = Math.sin(t * 0.85) * 0.018 * (1 - gaitW);
      this.hips.rotation.set(hp, j.hipsYaw, j.hipsRoll);
      this.spine.rotation.set(j.spinePitch, j.spineYaw, j.spineRoll);
      this.head.rotation.set(j.headPitch, j.headYaw, j.headRoll);
      this.torsoMesh.scale.set(1.12 * (1 + breath * 0.008), 1, 0.72 * (1 + breath * 0.03));

      this.rShoulder.rotation.set(j.rShoulderX, j.rShoulderY, j.rShoulderZ);
      this.rElbow.rotation.x = j.rElbowX;
      this.rWrist.rotation.set(j.rWristX, j.rWristY, j.rWristZ);
      this.lShoulder.rotation.set(j.lShoulderX, j.lShoulderY, j.lShoulderZ);
      this.lElbow.rotation.x = j.lElbowX;

      this.rightLeg.hipJoint.rotation.set(j.rHipX, 0, j.rHipZ);
      this.rightLeg.kneeJoint.rotation.x = j.rKneeX;
      this.rightLeg.ankleJoint.rotation.x = -(hp + j.rHipX + j.rKneeX) + Math.min(0.6, Math.max(0, lV - rV) * 3);
      this.leftLeg.hipJoint.rotation.set(j.lHipX, 0, j.lHipZ);
      this.leftLeg.kneeJoint.rotation.x = j.lKneeX;
      this.leftLeg.ankleJoint.rotation.x = -(hp + j.lHipX + j.lKneeX) + Math.min(0.6, Math.max(0, rV - lV) * 3);

      // Tóc đuôi ngựa đung đưa có quán tính
      if (this.ponytail) {
        const ptTarget = -0.15 + Math.sin(this.runPhase * 2) * 0.28 * gaitW + speedRatio * 0.35 - this.jumpVel * 0.05;
        this.ptX = damp(this.ptX, ptTarget, 7, dt);
        this.ptZ = damp(this.ptZ, -j.headYaw * 0.45 - j.spineYaw * 0.3, 6, dt);
        this.ponytail.rotation.set(this.ptX, 0, this.ptZ);
      }
    }

    dispose() {
      this.scene.remove(this.root);
    }
  }

  return { ROSTER, Athlete };
})();

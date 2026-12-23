// Bộ điều khiển trung tâm: camera, điều khiển 1P/2P, AI, luật tính điểm, nhà thi đấu & khán giả
(function () {
  const { ROSTER, Athlete } = window.BadmintonAthlete;
  const { COURT, build: buildCourt } = window.BadmintonCourt;
  const { Shuttlecock } = window.BadmintonPhysics;
  const AudioSys = window.BadmintonAudio;

  const config = {
    mode: '1p',
    difficulty: 'medium',
    winPoints: 11,
    p1CharIdx: 0,
    p2CharIdx: 1
  };

  const match = {
    state: 'MENU',      // MENU | WAIT_SERVE | RALLY | POINT_PAUSE | GAMEOVER
    scoreP1: 0,
    scoreP2: 0,
    server: 1,
    pauseTimer: 0,
    aiServeTimer: 0,
    netFaultPending: null,
    rallyHits: 0,
    waveTriggered: false,
    lastWinner: 1
  };

  let scene, camera, renderer, clock;
  let courtObj, shuttle, arena;
  let player1 = null;
  let player2 = null;

  let cameraMode = 0;
  const CAMERA_PRESETS = [
    { name: 'Chuẩn', pos: new THREE.Vector3(0, 6.25, 12.15), look: new THREE.Vector3(0, 0.75, -0.45) },
    { name: 'Sát VĐV', pos: new THREE.Vector3(0, 4.35, 10.65), look: new THREE.Vector3(0, 1.05, -0.8) },
    { name: 'Toàn cảnh', pos: new THREE.Vector3(0, 8.6, 13.4), look: new THREE.Vector3(0, 0.4, -0.2) },
    { name: 'Truyền hình', pos: new THREE.Vector3(0, 11.5, 20.5), look: new THREE.Vector3(0, 0.6, -1.6) }
  ];
  const camCurrentPos = new THREE.Vector3(0, 10, 20);
  const camCurrentLook = new THREE.Vector3(0, 1, 0);
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  let cameraShake = 0;

  const keys = {};
  const inputBuffer = { p1: { type: null, timer: 0 }, p2: { type: null, timer: 0 } };
  const aiBrain = { reactionTimer: 0, targetX: 0, targetZ: -3.5 };

  function initThree() {
    const container = document.getElementById('game-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050816);
    scene.fog = new THREE.FogExp2(0x050816, 0.011);

    camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 140);
    camera.position.copy(camCurrentPos);
    camera.lookAt(camCurrentLook);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Ánh sáng nhà thi đấu: sân sáng rực, khán đài tím/xanh
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 0.55);
    hemi.position.set(0, 20, 0);
    scene.add(hemi);

    const mainSpot = new THREE.DirectionalLight(0xfffbeb, 1.05);
    mainSpot.position.set(5.5, 15, 7.5);
    mainSpot.castShadow = true;
    mainSpot.shadow.mapSize.set(2048, 2048);
    mainSpot.shadow.camera.near = 1;
    mainSpot.shadow.camera.far = 36;
    mainSpot.shadow.camera.left = -9;
    mainSpot.shadow.camera.right = 9;
    mainSpot.shadow.camera.top = 12;
    mainSpot.shadow.camera.bottom = -12;
    mainSpot.shadow.bias = -0.0005;
    scene.add(mainSpot);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.35);
    rim.position.set(-6, 10, -10);
    scene.add(rim);

    [[-17, 0, 0x7c3aed, 1.3], [17, 0, 0x7c3aed, 1.3], [0, -22, 0x2563eb, 1.2], [0, 22, 0x2563eb, 1.0]].forEach(([x, z, col, inten]) => {
      const pl = new THREE.PointLight(col, inten, 40, 1.6);
      pl.position.set(x, 11, z);
      scene.add(pl);
    });

    courtObj = buildCourt(scene);
    arena = window.BadmintonArena.build(scene);
    shuttle = new Shuttlecock(scene);

    spawnAthletes();
    setupServePosition();

    clock = new THREE.Clock();
    window.addEventListener('resize', onWindowResize);
  }

  function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function spawnAthletes() {
    if (player1) player1.dispose();
    if (player2) player2.dispose();
    player1 = new Athlete(scene, 1, ROSTER[config.p1CharIdx]);
    player2 = new Athlete(scene, -1, ROSTER[config.p2CharIdx]);
  }

  function isServeRightCourt() {
    const serverScore = match.server === 1 ? match.scoreP1 : match.scoreP2;
    return serverScore % 2 === 0;
  }

  function setupServePosition() {
    const rightCourt = isServeRightCourt();
    player1.resetForServe(match.server === 1, rightCourt);
    player2.resetForServe(match.server === -1, rightCourt);
    // cập nhật tư thế 1 khung để tay trái kịp cầm cầu
    player1.update(0.016, 0, 0, shuttle);
    player2.update(0.016, 0, 0, shuttle);
    shuttle.attachToServer(match.server === 1 ? player1 : player2);
    courtObj.landingRing.visible = false;
    match.netFaultPending = null;
    match.rallyHits = 0;
    match.waveTriggered = false;
    if (match.server === -1 && config.mode === '1p') match.aiServeTimer = 1.1;
    updateScoreboardUI();
  }

  let toastTimeout = null;
  function showToast(title, subtitle = '', color = '#fef08a', duration = 1200) {
    const banner = document.getElementById('toast-banner');
    const mainEl = document.getElementById('toast-main');
    const subEl = document.getElementById('toast-sub');
    mainEl.textContent = title;
    mainEl.style.color = color;
    subEl.textContent = subtitle;
    subEl.style.display = subtitle ? 'inline-block' : 'none';
    banner.classList.remove('hidden');
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => banner.classList.add('hidden'), duration);
  }

  function updateScoreboardUI() {
    const p1 = ROSTER[config.p1CharIdx];
    const p2 = ROSTER[config.p2CharIdx];
    document.getElementById('score-p1').textContent = match.scoreP1;
    document.getElementById('score-p2').textContent = match.scoreP2;
    document.getElementById('hud-p1-name').textContent = p1.name;
    document.getElementById('hud-p2-name').textContent = config.mode === '1p' ? `${p2.name} (AI)` : p2.name;
    document.getElementById('hud-p1-color').style.background = p1.jerseyColor;
    document.getElementById('hud-p2-color').style.background = p2.jerseyColor;
    document.getElementById('hud-p1-serve').textContent = match.server === 1 ? '🏸 Quyền giao cầu' : '';
    document.getElementById('hud-p2-serve').textContent = match.server === -1 ? '🏸 Quyền giao cầu' : '';
    document.getElementById('win-target-label').textContent = config.winPoints;
    if (arena) arena.setScore(p1.name, match.scoreP1, p2.name, match.scoreP2, p1.jerseyColor, p2.jerseyColor);
  }

  function getPlayerMoveInput(playerNum) {
    let dx = 0, dz = 0;
    if (playerNum === 1) {
      if (keys['KeyA']) dx -= 1;
      if (keys['KeyD']) dx += 1;
      if (keys['KeyW']) dz -= 1;
      if (keys['KeyS']) dz += 1;
      if (config.mode === '1p') {
        if (keys['ArrowLeft']) dx -= 1;
        if (keys['ArrowRight']) dx += 1;
        if (keys['ArrowUp']) dz -= 1;
        if (keys['ArrowDown']) dz += 1;
      }
    } else if (playerNum === 2 && config.mode === '2p') {
      if (keys['ArrowLeft']) dx -= 1;
      if (keys['ArrowRight']) dx += 1;
      if (keys['ArrowUp']) dz -= 1;
      if (keys['ArrowDown']) dz += 1;
    }
    const len = Math.hypot(dx, dz);
    if (len > 1) { dx /= len; dz /= len; }
    return { dx, dz };
  }

  // Đi bộ thong thả về vị trí giao/nhận cầu giữa các điểm
  function walkBackInput(athlete) {
    const spot = athlete.getServeSpot(match.server === athlete.side, isServeRightCourt());
    const dx = spot.x - athlete.pos.x, dz = spot.z - athlete.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return { dx: 0, dz: 0 };
    const mag = Math.min(1, dist * 1.8) * 0.36;
    return { dx: (dx / dist) * mag, dz: (dz / dist) * mag };
  }

  function executeServe(side, shotPreference = 'clear', aimXInput = 0) {
    if (match.state !== 'WAIT_SERVE' || match.server !== side) return;
    const athlete = side === 1 ? player1 : player2;
    const receiver = side === 1 ? player2 : player1;
    const oppSide = -side;
    const rightCourt = isServeRightCourt();

    const receiverTargetSign = side === 1 ? (rightCourt ? -1 : 1) : (rightCourt ? 1 : -1);
    let targetX = receiverTargetSign * (1.05 + Math.random() * 0.65) + aimXInput * 0.45;
    if (receiverTargetSign > 0) targetX = Math.max(0.25, Math.min(2.35, targetX));
    else targetX = Math.max(-2.35, Math.min(-0.25, targetX));

    const isShortServe = shotPreference === 'drop';
    const targetZ = oppSide * (isShortServe ? 2.25 : 5.75);

    athlete.triggerSwing('serve', shuttle.pos);
    const contactPos = shuttle.pos.clone();
    contactPos.y = Math.min(1.12, Math.max(0.85, contactPos.y - 0.12));
    shuttle.launchShot(contactPos, targetX, targetZ, 'serve', side, athlete.profile.power);
    AudioSys.playHit('drop');

    player1.setStance('rally');
    player2.setStance('rally');
    receiver.splitStep();

    match.state = 'RALLY';
    match.rallyHits = 1;
    showToast(isShortServe ? 'GIAO CẦU NGẮN' : 'GIAO CẦU CAO SÂU', athlete.profile.name, '#38bdf8', 850);
  }

  function tryHitShuttle(side, requestedShot, aimDirX, aimDirZ) {
    if (match.state !== 'RALLY' || !shuttle.inPlay) return false;
    if (shuttle.lastHitter === side) return false;
    if (side === 1 && shuttle.pos.z < -0.15) return false;
    if (side === -1 && shuttle.pos.z > 0.15) return false;

    const athlete = side === 1 ? player1 : player2;
    const opponent = side === 1 ? player2 : player1;
    const dx = shuttle.pos.x - athlete.pos.x;
    const dz = shuttle.pos.z - athlete.pos.z;
    const horizDist = Math.hypot(dx, dz);

    const maxReach = 1.62 * (0.95 + athlete.profile.control * 0.08);
    if (horizDist > maxReach || shuttle.pos.y > 3.25 || shuttle.pos.y < 0.14) return false;

    if (horizDist > 0.65) {
      athlete.pos.x += dx * 0.22;
      athlete.pos.z += dz * 0.18;
    }

    let actualShot = requestedShot;
    if (actualShot === 'smash' && shuttle.pos.y < 1.18) actualShot = 'clear';

    athlete.triggerSwing(actualShot, shuttle.pos);

    const oppSide = -side;
    const ctrl = athlete.profile.control;
    let targetX = aimDirX * (2.15 * ctrl) + (Math.random() - 0.5) * 0.32;
    if (Math.abs(aimDirX) < 0.1) targetX = -opponent.pos.x * 0.48 + (Math.random() - 0.5) * 1.1;
    targetX = Math.max(-2.42, Math.min(2.42, targetX));

    let targetZ;
    if (actualShot === 'smash') {
      targetZ = shuttle.pos.y > 1.65 ? oppSide * (3.35 + Math.random() * 1.35) : oppSide * (4.75 + Math.random() * 0.9);
    } else if (actualShot === 'drop') {
      targetZ = oppSide * (1.35 + Math.random() * 0.75);
    } else {
      targetZ = oppSide * (5.45 + Math.random() * 0.85);
      if (aimDirZ * (-side) > 0.4) targetZ = oppSide * 6.15;
    }

    const contactPos = shuttle.pos.clone();
    contactPos.y = Math.max(0.35, contactPos.y);
    if (actualShot === 'smash' && contactPos.y > 1.75) contactPos.y = Math.min(2.75, contactPos.y + 0.18);

    shuttle.launchShot(contactPos, targetX, targetZ, actualShot, side, athlete.profile.power);
    AudioSys.playHit(actualShot);
    match.rallyHits++;

    // Đối thủ nhún split-step đúng lúc cầu rời vợt
    opponent.splitStep();

    const speedKmh = Math.round(shuttle.vel.length() * 9.8);
    if (actualShot === 'smash' && contactPos.y > 1.62) {
      cameraShake = 0.14;
      arena.excite(0.45);
      arena.flash();
      AudioSys.playCrowdOoh();
      showToast('⚡ ĐẬP CẦU UY LỰC!', `${speedKmh} km/h`, '#facc15', 900);
    } else if (actualShot === 'drop') {
      arena.excite(0.15);
      showToast('🍃 BỎ NHỎ KHÉO LÉO', athlete.profile.name, '#4ade80', 750);
    } else if (match.rallyHits >= 6 && match.rallyHits % 3 === 0) {
      arena.excite(0.25);
      showToast(`🔥 ĐÔI CÔNG ${match.rallyHits} CHẠM!`, `${speedKmh} km/h`, '#38bdf8', 850);
    }
    if (match.rallyHits >= 10 && !match.waveTriggered) {
      match.waveTriggered = true;
      arena.startWave();
    }
    return true;
  }

  function updateAI(dt) {
    const diffParams = {
      easy: { speedScale: 0.74, reactDelay: 0.24, smashChance: 0.2, dropChance: 0.22, reachMult: 0.88 },
      medium: { speedScale: 0.92, reactDelay: 0.12, smashChance: 0.48, dropChance: 0.3, reachMult: 0.98 },
      hard: { speedScale: 1.06, reactDelay: 0.04, smashChance: 0.68, dropChance: 0.35, reachMult: 1.06 }
    }[config.difficulty];

    if (match.state === 'WAIT_SERVE' && match.server === -1) {
      match.aiServeTimer -= dt;
      if (match.aiServeTimer <= 0) {
        executeServe(-1, Math.random() < 0.35 ? 'drop' : 'clear', (Math.random() - 0.5) * 0.6);
      }
      return { dx: 0, dz: 0 };
    }
    if (match.state !== 'RALLY' || !shuttle.inPlay) return { dx: 0, dz: 0 };

    if (shuttle.lastHitter === 1 && shuttle.hasPrediction) {
      aiBrain.reactionTimer -= dt;
      if (aiBrain.reactionTimer <= 0) {
        aiBrain.targetX = shuttle.predictedLanding.x;
        aiBrain.targetZ = Math.max(-6.6, Math.min(-0.85, shuttle.predictedLanding.z + 0.28));
      }
      const distH = Math.hypot(shuttle.pos.x - player2.pos.x, shuttle.pos.z - player2.pos.z);
      if (
        shuttle.pos.z < -0.25 &&
        distH < 1.48 * diffParams.reachMult &&
        shuttle.pos.y > 0.32 && shuttle.pos.y < 2.85 &&
        (shuttle.vel.y < 1.2 || shuttle.pos.z < player2.pos.z + 0.35)
      ) {
        let aiShot = 'clear';
        const r = Math.random();
        if (shuttle.pos.y > 1.75 && r < diffParams.smashChance) aiShot = 'smash';
        else if (player1.pos.z > 4.6 && r < diffParams.dropChance + 0.25) aiShot = 'drop';
        else if (r < diffParams.dropChance) aiShot = 'drop';
        const aimX = player1.pos.x > 0.3 ? -0.85 : player1.pos.x < -0.3 ? 0.85 : (Math.random() > 0.5 ? 0.75 : -0.75);
        tryHitShuttle(-1, aiShot, aimX, 0);
        aiBrain.reactionTimer = diffParams.reactDelay;
      }
    } else {
      aiBrain.targetX = 0;
      aiBrain.targetZ = -3.35;
      aiBrain.reactionTimer = diffParams.reactDelay;
    }

    const errX = aiBrain.targetX - player2.pos.x;
    const errZ = aiBrain.targetZ - player2.pos.z;
    const dist = Math.hypot(errX, errZ);
    if (dist < 0.14) return { dx: 0, dz: 0 };
    const scale = Math.min(1, dist * 2.2) * diffParams.speedScale;
    return { dx: (errX / dist) * scale, dz: (errZ / dist) * scale };
  }

  function handlePointResolution(event) {
    if (match.state !== 'RALLY') return;
    let winnerSide = 1;
    let reason = '';

    if (match.netFaultPending) {
      winnerSide = -match.netFaultPending;
      reason = 'CẦU CHẠM LƯỚI!';
    } else if (event.type === 'NET_FAULT') {
      match.netFaultPending = event.hitter;
      return;
    } else if (event.type === 'GROUND_HIT') {
      const { x, z, hitter } = event;
      if ((hitter === 1 && z >= 0) || (hitter === -1 && z <= 0)) {
        winnerSide = -hitter;
        reason = 'CẦU CHƯA QUA LƯỚI!';
      } else {
        const inWidth = Math.abs(x) <= COURT.HALF_W_SINGLES + 0.05;
        const inLength = Math.abs(z) <= COURT.HALF_LEN + 0.05;
        if (inWidth && inLength) { winnerSide = hitter; reason = 'CẦU TRONG SÂN (IN)!'; }
        else { winnerSide = -hitter; reason = 'CẦU RA NGOÀI (OUT)!'; }
      }
    }

    if (winnerSide === 1) match.scoreP1++; else match.scoreP2++;
    match.server = winnerSide;
    match.lastWinner = winnerSide;

    const winner = winnerSide === 1 ? player1 : player2;
    const loser = winnerSide === 1 ? player2 : player1;
    winner.setStance('idle');
    loser.setStance('idle');
    winner.celebrate();
    loser.dejected();
    arena.cheer(1);
    AudioSys.playScore(winnerSide === 1);
    AudioSys.playCrowdCheer(match.rallyHits >= 8 ? 1.25 : 1);
    updateScoreboardUI();

    const winnerName = winner.profile.name;
    if (match.scoreP1 >= config.winPoints || match.scoreP2 >= config.winPoints) {
      match.state = 'GAMEOVER';
      arena.startWave();
      setTimeout(() => AudioSys.playCrowdCheer(1.4), 600);
      setTimeout(() => showGameOver(winnerSide), 1600);
      showToast(`🏆 ${winnerName} GHI ĐIỂM QUYẾT ĐỊNH!`, reason, '#facc15', 1700);
      return;
    }

    match.state = 'POINT_PAUSE';
    match.pauseTimer = 2.7;
    showToast(`ĐIỂM CHO ${winnerName}!`, `${reason} (${match.scoreP1} - ${match.scoreP2})`, winnerSide === 1 ? '#4ade80' : '#38bdf8', 1500);
  }

  function showGameOver(winnerSide) {
    const winnerName = winnerSide === 1
      ? player1.profile.name
      : (config.mode === '1p' ? `${player2.profile.name} (AI)` : player2.profile.name);
    document.getElementById('winner-title').textContent = `${winnerName} CHIẾN THẮNG!`;
    document.getElementById('final-score-text').textContent = `Tỷ số chung cuộc: ${match.scoreP1} - ${match.scoreP2}`;
    document.getElementById('gameover-overlay').classList.remove('hidden');
  }

  function updateCamera(dt) {
    let k;
    if (match.state === 'MENU') {
      // Camera bay vòng quanh nhà thi đấu ở màn hình menu
      const a = clock.elapsedTime * 0.07;
      desiredPos.set(Math.sin(a) * 18.5, 9.2, Math.cos(a) * 18.5);
      desiredLook.set(0, 1.0, 0);
      k = 1 - Math.exp(-2.5 * dt);
    } else {
      const preset = CAMERA_PRESETS[cameraMode];
      const followX = player1 ? player1.pos.x * 0.24 : 0;
      const lift = shuttle && shuttle.inPlay ? Math.max(0, (shuttle.pos.y - 2.0) * 0.16) : 0;
      desiredPos.set(preset.pos.x + followX, preset.pos.y + lift * 0.4, preset.pos.z);
      desiredLook.set(preset.look.x + followX * 0.45, preset.look.y + lift, preset.look.z);
      k = 1 - Math.exp(-4.5 * dt);
    }
    camCurrentPos.lerp(desiredPos, k);
    camCurrentLook.lerp(desiredLook, k);
    camera.position.copy(camCurrentPos);
    if (cameraShake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * cameraShake;
      camera.position.y += (Math.random() - 0.5) * cameraShake;
      cameraShake = Math.max(0, cameraShake - dt * 0.75);
    }
    camera.lookAt(camCurrentLook);
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.035, clock.getDelta());
    const elapsed = clock.elapsedTime;

    if (match.state === 'MENU') {
      player1.update(dt, 0, 0, shuttle);
      player2.update(dt, 0, 0, shuttle);
      shuttle.attachToServer(match.server === 1 ? player1 : player2);
      shuttle.update(dt, COURT);
      arena.update(dt, shuttle, elapsed);
      updateCamera(dt);
      renderer.render(scene, camera);
      return;
    }

    // 1. Đầu vào di chuyển
    let p1Move = { dx: 0, dz: 0 };
    let p2Move = { dx: 0, dz: 0 };
    if (match.state === 'POINT_PAUSE') {
      match.pauseTimer -= dt;
      if (match.pauseTimer < 1.5) {
        p1Move = walkBackInput(player1);
        p2Move = walkBackInput(player2);
      }
    } else if (match.state !== 'GAMEOVER') {
      p1Move = getPlayerMoveInput(1);
      p2Move = config.mode === '1p' ? updateAI(dt) : getPlayerMoveInput(2);
    }

    // 2. Bộ đệm nút đánh cầu
    if (inputBuffer.p1.timer > 0) {
      inputBuffer.p1.timer -= dt;
      if (match.state === 'WAIT_SERVE' && match.server === 1) {
        executeServe(1, inputBuffer.p1.type, p1Move.dx);
        inputBuffer.p1.timer = 0;
      } else if (match.state === 'RALLY' && tryHitShuttle(1, inputBuffer.p1.type, p1Move.dx, p1Move.dz)) {
        inputBuffer.p1.timer = 0;
      }
    }
    if (config.mode === '2p' && inputBuffer.p2.timer > 0) {
      inputBuffer.p2.timer -= dt;
      if (match.state === 'WAIT_SERVE' && match.server === -1) {
        executeServe(-1, inputBuffer.p2.type, p2Move.dx);
        inputBuffer.p2.timer = 0;
      } else if (match.state === 'RALLY' && tryHitShuttle(-1, inputBuffer.p2.type, p2Move.dx, p2Move.dz)) {
        inputBuffer.p2.timer = 0;
      }
    }

    // 3. Cập nhật vận động viên
    player1.update(dt, p1Move.dx, p1Move.dz, shuttle);
    player2.update(dt, p2Move.dx, p2Move.dz, shuttle);

    if (match.state === 'GAMEOVER') {
      const winner = match.lastWinner === 1 ? player1 : player2;
      if (!winner.emote) winner.celebrate();
    }

    if (match.state === 'WAIT_SERVE') {
      shuttle.attachToServer(match.server === 1 ? player1 : player2);
    }

    // 4. Vật lý quả cầu
    const physEvent = shuttle.update(dt, COURT);
    if (physEvent) handlePointResolution(physEvent);

    if (match.state === 'RALLY' && shuttle.hasPrediction) {
      courtObj.landingRing.visible = true;
      courtObj.landingRing.position.set(shuttle.predictedLanding.x, 0.012, shuttle.predictedLanding.z);
      courtObj.landingRing.scale.setScalar(0.92 + Math.sin(elapsed * 11) * 0.14);
      courtObj.landingRing.material.color.setHex(shuttle.currentShotType === 'smash' ? 0xef4444 : 0xfacc15);
    } else {
      courtObj.landingRing.visible = false;
    }

    // 5. Hết thời gian nghỉ giữa điểm -> giao cầu tiếp
    if (match.state === 'POINT_PAUSE' && match.pauseTimer <= 0) {
      match.state = 'WAIT_SERVE';
      setupServePosition();
      if (match.server === 1 || config.mode === '2p') {
        const srvName = match.server === 1 ? player1.profile.name : player2.profile.name;
        showToast(
          `LƯỢT GIAO CẦU: ${srvName}`,
          match.server === 1 ? 'Nhấn J hoặc Space để Giao cầu' : 'Nhấn 1 hoặc / để Giao cầu',
          '#e2e8f0', 1500
        );
      }
    }

    arena.update(dt, shuttle, elapsed);
    updateCamera(dt);
    renderer.render(scene, camera);
  }

  function handleShotKey(playerNum, shot) {
    if (!(match.state === 'WAIT_SERVE' || match.state === 'RALLY')) return;
    AudioSys.init();
    const buf = playerNum === 1 ? inputBuffer.p1 : inputBuffer.p2;
    const athlete = playerNum === 1 ? player1 : player2;
    const side = playerNum === 1 ? 1 : -1;
    buf.type = shot;
    buf.timer = 0.22;
    if (match.state === 'RALLY') {
      const mv = getPlayerMoveInput(playerNum);
      if (tryHitShuttle(side, shot, mv.dx, mv.dz)) buf.timer = 0;
      else if (!athlete.swing) athlete.triggerSwing(shot, shuttle.pos);
    }
  }

  function bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && match.state !== 'MENU') {
        e.preventDefault();
      }
      const isFirstPress = !keys[e.code];
      keys[e.code] = true;
      if (!isFirstPress) return;

      if (e.code === 'KeyC' && match.state !== 'MENU') { cycleCamera(); return; }

      if (e.code === 'KeyJ' || e.code === 'Space') handleShotKey(1, 'clear');
      else if (e.code === 'KeyK') handleShotKey(1, 'smash');
      else if (e.code === 'KeyL') handleShotKey(1, 'drop');

      if (config.mode === '2p') {
        if (e.code === 'Digit1' || e.code === 'Numpad1' || e.code === 'Slash') handleShotKey(2, 'clear');
        else if (e.code === 'Digit2' || e.code === 'Numpad2' || e.code === 'Period') handleShotKey(2, 'smash');
        else if (e.code === 'Digit3' || e.code === 'Numpad3' || e.code === 'Comma') handleShotKey(2, 'drop');
      }
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  }

  function cycleCamera() {
    cameraMode = (cameraMode + 1) % CAMERA_PRESETS.length;
    document.getElementById('btn-camera').textContent = `🎥 Góc nhìn: ${CAMERA_PRESETS[cameraMode].name}`;
  }

  function setupMenuUI() {
    function renderCharCards(containerId, selectedIdx, onSelect) {
      const container = document.getElementById(containerId);
      container.innerHTML = '';
      ROSTER.forEach((ch, idx) => {
        const card = document.createElement('div');
        card.className = 'char-card' + (idx === selectedIdx ? ' selected' : '');
        const spdPct = Math.round((ch.speed / 1.12) * 100);
        const pwrPct = Math.round((ch.power / 1.12) * 100);
        card.innerHTML = `
          <div class="char-top">
            <div class="char-jersey" style="background:${ch.jerseyColor}">${ch.number}</div>
            <div>
              <div class="char-name">${ch.name}</div>
              <div class="char-style">${ch.style}</div>
            </div>
          </div>
          <div class="stat-row"><span>Tốc độ</span><div class="stat-bar"><div class="stat-fill" style="width:${spdPct}%"></div></div></div>
          <div class="stat-row"><span>Lực đập</span><div class="stat-bar"><div class="stat-fill" style="width:${pwrPct}%"></div></div></div>
        `;
        card.addEventListener('click', () => onSelect(idx));
        container.appendChild(card);
      });
    }

    function refreshAllCards() {
      renderCharCards('p1-char-list', config.p1CharIdx, (idx) => {
        config.p1CharIdx = idx; refreshAllCards(); spawnAthletes(); setupServePosition();
      });
      renderCharCards('p2-char-list', config.p2CharIdx, (idx) => {
        config.p2CharIdx = idx; refreshAllCards(); spawnAthletes(); setupServePosition();
      });
    }
    refreshAllCards();

    document.querySelectorAll('#mode-select .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#mode-select .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        config.mode = btn.dataset.mode;
        document.getElementById('difficulty-block').style.opacity = config.mode === '1p' ? '1' : '0.35';
        document.getElementById('p2-selector-title').textContent =
          config.mode === '1p' ? '🏃 Nhân vật Sân Trên (Đối thủ AI)' : '🏃 Nhân vật Sân Trên (Người chơi 2)';
      });
    });
    document.querySelectorAll('#diff-select .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#diff-select .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        config.difficulty = btn.dataset.diff;
      });
    });
    document.querySelectorAll('#points-select .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#points-select .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        config.winPoints = parseInt(btn.dataset.pts, 10);
      });
    });

    document.getElementById('btn-start-match').addEventListener('click', startMatch);
    document.getElementById('btn-rematch').addEventListener('click', () => {
      document.getElementById('gameover-overlay').classList.add('hidden');
      startMatch();
    });
    document.getElementById('btn-back-menu').addEventListener('click', () => {
      document.getElementById('gameover-overlay').classList.add('hidden');
      openMenu();
    });
    document.getElementById('btn-camera').addEventListener('click', cycleCamera);
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      const on = AudioSys.toggle();
      e.currentTarget.textContent = on ? '🔊' : '🔇';
    });
    document.getElementById('btn-menu').addEventListener('click', openMenu);
  }

  function openMenu() {
    match.state = 'MENU';
    document.getElementById('menu-overlay').classList.remove('hidden');
    document.getElementById('scoreboard').classList.add('hidden');
    document.getElementById('controls-bar').classList.add('hidden');
    document.getElementById('toast-banner').classList.add('hidden');
  }

  function startMatch() {
    AudioSys.init();
    AudioSys.startAmbience();
    spawnAthletes();
    match.scoreP1 = 0;
    match.scoreP2 = 0;
    match.server = 1;
    match.state = 'WAIT_SERVE';
    setupServePosition();

    document.getElementById('menu-overlay').classList.add('hidden');
    document.getElementById('scoreboard').classList.remove('hidden');
    document.getElementById('controls-bar').classList.remove('hidden');
    document.getElementById('ctrl-p2-hint').classList.toggle('hidden', config.mode !== '2p');

    arena.cheer(0.9);
    AudioSys.playCrowdCheer(1.1);
    showToast('BẮT ĐẦU TRẬN ĐẤU!', 'Nhấn J hoặc Space để Giao cầu', '#4ade80', 1800);
  }

  window.addEventListener('DOMContentLoaded', () => {
    initThree();
    bindInputs();
    setupMenuUI();
    animate();
  });
})();

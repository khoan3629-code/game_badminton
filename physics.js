// Mô hình Quả cầu lông 3D (16 cánh lông vũ + đế bần) & Vật lý khí động học thực tế
window.BadmintonPhysics = (function () {
  const GRAVITY = -9.81;
  // Hệ số cản không khí đặc trưng giúp quả cầu bay vọt lúc đầu và rơi thẳng cuối sân
  const AIR_DRAG = 0.215;

  class Shuttlecock {
    constructor(scene) {
      this.scene = scene;
      this.pos = new THREE.Vector3(0, 1.1, 2.3);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.inPlay = false;
      this.lastHitter = 1; // 1 hoặc -1
      this.currentShotType = 'clear';
      this.predictedLanding = new THREE.Vector3(0, 0, 0);
      this.hasPrediction = false;

      this.mesh = this._buildShuttleMesh();
      scene.add(this.mesh);

      // Bóng đổ nhỏ của quả cầu trên mặt sân để người chơi cực dễ nhìn độ cao
      const shadowGeo = new THREE.CircleGeometry(0.11, 16);
      const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      });
      this.groundShadow = new THREE.Mesh(shadowGeo, shadowMat);
      this.groundShadow.rotation.x = -Math.PI / 2;
      this.groundShadow.position.y = 0.006;
      scene.add(this.groundShadow);

      // Vệt đuôi cầu mượt mà (Motion Ribbon Trail)
      this.trailMax = 20;
      this.trailPoints = [];
      this.trailGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(this.trailMax * 3);
      this.trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.trailMat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65
      });
      this.trailLine = new THREE.Line(this.trailGeo, this.trailMat);
      this.trailLine.frustumCulled = false;
      scene.add(this.trailLine);

      // Hiệu ứng tia lửa / sóng xung kích khi Đập Cầu (Smash Burst)
      this.burstGroup = new THREE.Group();
      scene.add(this.burstGroup);
      this.burstParticles = [];
    }

    _buildShuttleMesh() {
      const group = new THREE.Group();

      // Đế bần trắng (Cork head) hướng về +Y cục bộ để dễ xoay theo vận tốc
      const corkMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
      const cork = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), corkMat);
      cork.position.y = 0.025;
      cork.castShadow = true;
      group.add(cork);

      // Viền chỉ xanh/đỏ cổ đế cầu
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.033, 0.032, 0.012, 14),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      band.position.y = 0.005;
      group.add(band);

      // Tán lông vũ trắng hình phễu rỗng phía sau (-Y cục bộ)
      const skirtMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92
      });
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.031, 0.068, 0.088, 16, 1, true),
        skirtMat
      );
      skirt.position.y = -0.042;
      skirt.castShadow = true;
      group.add(skirt);

      // Phóng nhẹ 1.25x để nhìn rõ nét trên màn hình góc rộng
      group.scale.setScalar(1.28);
      return group;
    }

    spawnHitBurst(position, isSmash) {
      const color = isSmash ? 0xfacc15 : 0x38bdf8;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.06, isSmash ? 0.16 : 0.11, 24),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9
        })
      );
      ring.position.copy(position);
      this.burstGroup.add(ring);
      this.burstParticles.push({ mesh: ring, age: 0, maxAge: isSmash ? 0.32 : 0.22, isSmash });
    }

    attachToServer(athlete) {
      this.inPlay = false;
      this.hasPrediction = false;
      this.vel.set(0, 0, 0);
      // VĐV cầm phần lông cầu bằng tay trái, đế bần chúc xuống như thật
      const hand = athlete.getLeftHandWorldPos();
      this.pos.set(hand.x, hand.y - 0.1, hand.z);
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.set(Math.PI, 0, 0);
      this.groundShadow.position.set(this.pos.x, 0.006, this.pos.z);
      this.trailPoints.length = 0;
      this._refreshTrailGeometry();
    }

    // Tính vận tốc bắn quả cầu có tính lực cản không khí để cầu rơi chính xác vào (targetX, targetZ)
    launchShot(startPos, targetX, targetZ, shotType, hitterSide, powerMult = 1.0) {
      this.pos.copy(startPos);
      this.inPlay = true;
      this.lastHitter = hitterSide;
      this.currentShotType = shotType;

      // Chọn thời gian bay T hợp lý cho từng loại cú đánh cầu lông thực tế
      const horizDist = Math.hypot(targetX - startPos.x, targetZ - startPos.z);
      let flightTime = 1.15;

      if (shotType === 'smash') {
        // Nếu cầu đang cao trên lưới -> đập cắm tốc độ cực nhanh!
        if (startPos.y > 1.62) {
          flightTime = Math.max(0.36, (0.44 + horizDist * 0.022) / powerMult);
        } else {
          // Cầu ngang / thấp -> đánh tạt nhanh sát lưới (Drive)
          flightTime = Math.max(0.55, (0.64 + horizDist * 0.028) / powerMult);
        }
      } else if (shotType === 'drop') {
        // Bỏ nhỏ mềm mại lướt qua mép lưới
        flightTime = 0.88 + horizDist * 0.035;
      } else if (shotType === 'serve') {
        // Giao cầu cao sâu hoặc giao cầu ngắn chuẩn xác
        flightTime = horizDist > 6.5 ? 1.48 : 0.92;
      } else {
        // Clear / Phông cầu cao sâu về cuối sân
        flightTime = 1.52 + horizDist * 0.025;
      }

      // Giải bài toán biên (Shooting method nhanh 6 vòng lặp) với lực cản khí động học phi tuyến
      // Giúp quả cầu vừa có đường bay cong vút giảm tốc cuối sân, vừa rơi trúng mục tiêu!
      let vx = (targetX - startPos.x) / flightTime * 1.35;
      let vz = (targetZ - startPos.z) / flightTime * 1.35;
      let vy = ((0.04 - startPos.y) - 0.5 * GRAVITY * flightTime * flightTime) / flightTime * 1.25;

      for (let iter = 0; iter < 7; iter++) {
        const sim = this._simulateFlight(startPos, vx, vz, vy, flightTime);
        const errX = targetX - sim.endPos.x;
        const errZ = targetZ - sim.endPos.z;
        const errY = 0.04 - sim.endPos.y;

        vx += (errX / flightTime) * 1.35;
        vz += (errZ / flightTime) * 1.35;
        vy += (errY / flightTime) * 1.28;
      }

      // Đảm bảo cú đánh luôn có độ cao an toàn qua lưới (trừ khi đập cực sát lưới lỗi)
      const netCheck = this._checkNetHeight(startPos, vx, vz, vy);
      const minClearance = shotType === 'drop' ? 1.63 : shotType === 'smash' ? 1.61 : 1.85;
      if (netCheck !== null && netCheck < minClearance) {
        const boost = (minClearance - netCheck) * 2.35;
        vy += boost;
        // Bù nhẹ thời gian bay xa hơn khi nâng góc
        vx *= 0.97;
        vz *= 0.97;
      }

      this.vel.set(vx, vy, vz);

      // Đổi màu vệt cầu theo uy lực cú đánh
      if (shotType === 'smash' && startPos.y > 1.55) {
        this.trailMat.color.setHex(0xfacc15);
        this.trailMat.opacity = 0.9;
      } else if (shotType === 'drop') {
        this.trailMat.color.setHex(0x4ade80);
        this.trailMat.opacity = 0.65;
      } else {
        this.trailMat.color.setHex(0xffffff);
        this.trailMat.opacity = 0.68;
      }

      this.trailPoints = [this.pos.clone()];
      this.spawnHitBurst(startPos, shotType === 'smash' && startPos.y > 1.55);
      this._computeLandingPrediction();
    }

    _simulateFlight(startPos, vx0, vz0, vy0, duration) {
      let x = startPos.x, y = startPos.y, z = startPos.z;
      let vx = vx0, vy = vy0, vz = vz0;
      const step = 1 / 90;
      let t = 0;
      while (t < duration) {
        const h = Math.min(step, duration - t);
        const speed = Math.hypot(vx, vy, vz);
        const drag = AIR_DRAG * speed;
        vx -= drag * vx * h;
        vz -= drag * vz * h;
        vy += (GRAVITY - drag * vy) * h;
        x += vx * h;
        y += vy * h;
        z += vz * h;
        t += h;
      }
      return { endPos: new THREE.Vector3(x, y, z) };
    }

    _checkNetHeight(startPos, vx0, vz0, vy0) {
      let x = startPos.x, y = startPos.y, z = startPos.z;
      let vx = vx0, vy = vy0, vz = vz0;
      const step = 1 / 120;
      for (let i = 0; i < 240; i++) {
        const prevZ = z;
        const speed = Math.hypot(vx, vy, vz);
        const drag = AIR_DRAG * speed;
        vx -= drag * vx * step;
        vz -= drag * vz * step;
        vy += (GRAVITY - drag * vy) * step;
        x += vx * step;
        y += vy * step;
        z += vz * step;
        if ((prevZ > 0 && z <= 0) || (prevZ < 0 && z >= 0)) {
          return y;
        }
      }
      return null;
    }

    _computeLandingPrediction() {
      let x = this.pos.x, y = this.pos.y, z = this.pos.z;
      let vx = this.vel.x, vy = this.vel.y, vz = this.vel.z;
      const step = 1 / 90;
      for (let i = 0; i < 300; i++) {
        const speed = Math.hypot(vx, vy, vz);
        const drag = AIR_DRAG * speed;
        vx -= drag * vx * step;
        vz -= drag * vz * step;
        vy += (GRAVITY - drag * vy) * step;
        x += vx * step;
        y += vy * step;
        z += vz * step;
        if (y <= 0.04) {
          this.predictedLanding.set(x, 0.012, z);
          this.hasPrediction = true;
          return;
        }
      }
      this.hasPrediction = false;
    }

    _refreshTrailGeometry() {
      const arr = this.trailGeo.attributes.position.array;
      const count = this.trailPoints.length;
      for (let i = 0; i < this.trailMax; i++) {
        const pt = count > 0 ? this.trailPoints[Math.min(i, count - 1)] : this.pos;
        arr[i * 3] = pt.x;
        arr[i * 3 + 1] = pt.y;
        arr[i * 3 + 2] = pt.z;
      }
      this.trailGeo.attributes.position.needsUpdate = true;
      this.trailGeo.setDrawRange(0, count);
    }

    // Cập nhật từng khung hình; trả về sự kiện nếu chạm lưới hoặc chạm đất
    update(dt, courtConst) {
      // Cập nhật hiệu ứng vòng sóng chạm vợt
      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const bp = this.burstParticles[i];
        bp.age += dt;
        const k = bp.age / bp.maxAge;
        bp.mesh.scale.setScalar(1 + k * (bp.isSmash ? 3.2 : 2.1));
        bp.mesh.material.opacity = Math.max(0, 0.9 * (1 - k));
        bp.mesh.lookAt(0, 6, 13);
        if (bp.age >= bp.maxAge) {
          this.burstGroup.remove(bp.mesh);
          this.burstParticles.splice(i, 1);
        }
      }

      if (!this.inPlay) return null;

      // Chia bước nhỏ (Sub-stepping) để không xuyên qua lưới khi đập cầu 300km/h
      const subSteps = 3;
      const h = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        const prevZ = this.pos.z;
        const speed = this.vel.length();
        const drag = AIR_DRAG * speed;

        this.vel.x -= drag * this.vel.x * h;
        this.vel.z -= drag * this.vel.z * h;
        this.vel.y += (GRAVITY - drag * this.vel.y) * h;

        this.pos.x += this.vel.x * h;
        this.pos.y += this.vel.y * h;
        this.pos.z += this.vel.z * h;

        // Kiểm tra va chạm lưới ở Z = 0
        if ((prevZ > 0 && this.pos.z <= 0) || (prevZ < 0 && this.pos.z >= 0)) {
          if (Math.abs(this.pos.x) <= courtConst.HALF_W_DOUBLES + 0.08) {
            if (this.pos.y < courtConst.NET_HEIGHT_CENTER) {
              // Nếu chạm mép băng trắng trên cùng (1.47m..1.53m) -> leo lưới kịch tính!
              if (this.pos.y >= 1.46) {
                this.vel.z *= 0.42;
                this.vel.x *= 0.55;
                this.vel.y = Math.max(0.6, this.vel.y * 0.4);
                window.BadmintonAudio.playBounce(true);
                this._computeLandingPrediction();
              } else {
                // Rúc lưới -> rơi thẳng xuống phần sân người vừa đánh
                this.pos.z = prevZ > 0 ? 0.06 : -0.06;
                this.vel.z = (prevZ > 0 ? 1 : -1) * 0.85;
                this.vel.x *= 0.35;
                this.vel.y = -1.2;
                this.hasPrediction = false;
                window.BadmintonAudio.playBounce(true);
                return { type: 'NET_FAULT', hitter: this.lastHitter };
              }
            }
          }
        }

        // Kiểm tra cầu chạm mặt sàn (Y <= 0.038)
        if (this.pos.y <= 0.038) {
          this.pos.y = 0.038;
          this.inPlay = false;
          this.hasPrediction = false;
          window.BadmintonAudio.playBounce(false);
          return {
            type: 'GROUND_HIT',
            x: this.pos.x,
            z: this.pos.z,
            hitter: this.lastHitter
          };
        }
      }

      this.mesh.position.copy(this.pos);

      // Xoay đầu đế bần (+Y của mesh) luôn hướng theo vector vận tốc bay thực tế
      const spd = this.vel.length();
      if (spd > 0.25) {
        const dir = this.vel.clone().normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        this.mesh.quaternion.slerp(quat, 0.45);
      }

      // Cập nhật bóng đổ quả cầu trên mặt sân
      this.groundShadow.position.set(this.pos.x, 0.006, this.pos.z);
      const sScale = Math.max(0.35, 1 - this.pos.y * 0.12);
      this.groundShadow.scale.setScalar(sScale);

      // Cập nhật vệt đuôi cầu
      this.trailPoints.push(this.pos.clone());
      if (this.trailPoints.length > this.trailMax) {
        this.trailPoints.shift();
      }
      this._refreshTrailGeometry();

      return null;
    }
  }

  return {
    Shuttlecock
  };
})();

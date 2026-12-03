/**
 * Flappy Bird Game Engine (Retro Arcade Edition)
 * HTML5 Canvas + Web Audio API
 */

(function () {
  'use strict';

  // --- 캔버스 & 고해상도 설정 ---
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const V_WIDTH = 360;
  const V_HEIGHT = 600;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = V_WIDTH * dpr;
  canvas.height = V_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const FONT_ARCADE = '"Courier New", "Malgun Gothic", monospace';
  const FONT_UI = '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

  // --- 상태 상수 ---
  const STATE = {
    READY: 0,
    PLAYING: 1,
    GAMEOVER: 2
  };

  // --- 난이도 프리셋 ---
  const DIFFICULTIES = {
    easy: {
      name: '쉬움',
      desc: '넓은 틈 · 느린 낙하',
      color: '#4e9f3d',
      gap: 170,
      speed: 1.75,
      maxSpeed: 1.9,
      speedStep: 0.01,
      gravity: 0.19,
      jump: -5.5,
      spawnInterval: 135,
      inset: 6,
      moveChance: 0,
      moveSpeed: 0,
      moveAmp: 0
    },
    normal: {
      name: '보통',
      desc: '표준 속도 · 표준 틈',
      color: '#3b78b8',
      gap: 124,
      speed: 2.6,
      maxSpeed: 3.1,
      speedStep: 0.025,
      gravity: 0.27,
      jump: -6.6,
      spawnInterval: 96,
      inset: 4,
      moveChance: 0.2,
      moveSpeed: 0.025,
      moveAmp: 16
    },
    hard: {
      name: '어려움',
      desc: '좁은 틈 · 빠른 속도 · 이동 파이프',
      color: '#c94a38',
      gap: 92,
      speed: 3.6,
      maxSpeed: 4.6,
      speedStep: 0.05,
      gravity: 0.36,
      jump: -7.4,
      spawnInterval: 68,
      inset: 2,
      moveChance: 0.65,
      moveSpeed: 0.045,
      moveAmp: 28
    }
  };

  // --- 캐릭터 스킨 정의 ---
  const SKINS = {
    classic: {
      name: '노랑새',
      bodyColor: '#f8d030',
      highlightColor: '#fff28a',
      bellyColor: '#e09a1e',
      eyeColor: '#ffffff',
      pupilColor: '#1a1a1a',
      beakTop: '#f7931e',
      beakBottom: '#e04f26',
      wingColor: '#fff7d6'
    },
    blue: {
      name: '파랑새',
      bodyColor: '#48a4e8',
      highlightColor: '#98d4ff',
      bellyColor: '#2a74b3',
      eyeColor: '#ffffff',
      pupilColor: '#1a1a1a',
      beakTop: '#f7931e',
      beakBottom: '#e04f26',
      wingColor: '#e8f5ff'
    },
    pink: {
      name: '분홍새',
      bodyColor: '#e8688c',
      highlightColor: '#ffa6c0',
      bellyColor: '#ba3e63',
      eyeColor: '#ffffff',
      pupilColor: '#2b0f1b',
      beakTop: '#f7931e',
      beakBottom: '#e04f26',
      wingColor: '#ffe8f0'
    }
  };

  // --- 게임 전역 상태 ---
  let currentState = STATE.READY;
  let currentDifficulty = 'normal';
  let currentSkin = 'classic';
  let score = 0;
  let highScore = 0;
  let isNewHighScore = false;
  let celebratedBest = false;
  let frames = 0;
  let isNight = false;
  let nightBlend = 0;
  let isPaused = false;
  let screenShake = 0;
  let flashEffect = 0;
  let scorePopAnim = 0;
  let lastRunTimestamp = 0;

  try {
    highScore = parseInt(localStorage.getItem('flappy_highscore') || '0', 10);
    const savedSkin = localStorage.getItem('flappy_skin');
    if (savedSkin && SKINS[savedSkin]) currentSkin = savedSkin;
    const savedDiff = localStorage.getItem('flappy_diff');
    if (savedDiff && DIFFICULTIES[savedDiff]) currentDifficulty = savedDiff;
  } catch (e) {}

  // --- 랭킹 시스템 ---
  const RANKING_KEY = 'flappy_ranking';
  const RANKING_MAX = 20;

  function loadRanking() {
    try {
      return JSON.parse(localStorage.getItem(RANKING_KEY) || '[]');
    } catch (e) { return []; }
  }

  function saveRanking(list) {
    try {
      localStorage.setItem(RANKING_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function stripEmojis(str) {
    return String(str || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  }

  function addRankingEntry(sc) {
    if (sc <= 0) return;
    const skin = SKINS[currentSkin];
    const diff = DIFFICULTIES[currentDifficulty];
    const list = loadRanking();
    const now = new Date();
    const ts = now.getTime();
    const dateStr = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    lastRunTimestamp = ts;
    list.push({
      score: sc,
      skin: skin.name,
      diff: diff.name,
      diffId: currentDifficulty,
      date: dateStr,
      ts: ts
    });
    list.sort((a, b) => b.score - a.score || (b.ts || 0) - (a.ts || 0));
    list.splice(RANKING_MAX);
    saveRanking(list);
  }

  window.getRanking = function () {
    return loadRanking().map(entry => ({
      ...entry,
      skin: stripEmojis(entry.skin)
    }));
  };
  window.getLastRunTimestamp = function () { return lastRunTimestamp; };
  window.clearRanking = function () {
    lastRunTimestamp = 0;
    saveRanking([]);
  };

  // --- 색상 보간 유틸 ---
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hexA, hexB, t) {
    const a = parseInt(hexA.slice(1), 16);
    const b = parseInt(hexB.slice(1), 16);
    const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
    const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
    const bl = Math.round(lerp(a & 255, b & 255, t));
    return `rgb(${r}, ${g}, ${bl})`;
  }

  // --- 레트로 사각 파티클 & 플로팅 텍스트 ---
  const particles = [];
  const floatingTexts = [];

  function spawnFeathers(x, y, color) {
    for (let i = 0; i < 4; i++) {
      particles.push({
        x: x - 12 + Math.random() * 6,
        y: y + (Math.random() - 0.5) * 8,
        vx: -1.2 - Math.random() * 1.2,
        vy: 0.6 + Math.random() * 1.4,
        size: 4,
        color: color,
        life: 18,
        maxLife: 18
      });
    }
  }

  function spawnBurst(x, y) {
    const skin = SKINS[currentSkin];
    const palette = [skin.bodyColor, skin.wingColor, skin.beakTop, '#ffffff'];
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.2;
      const speed = 1.5 + Math.random() * 3.5;
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        size: 5,
        color: palette[i % palette.length],
        life: 26,
        maxLife: 26
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    floatingTexts.push({
      x: x,
      y: y,
      text: text,
      color: color || '#ffffff',
      life: 32,
      maxLife: 32
    });
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.1 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= 1.0 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        floatingTexts.splice(i, 1);
      }
    }
  }

  function drawParticles() {
    ctx.save();
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }

    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `bold 15px ${FONT_ARCADE}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, Math.round(ft.x) + 2, Math.round(ft.y) + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.restore();
  }

  // --- 배경 요소 ---
  const groundHeight = 100;
  let groundOffset = 0;
  let cityOffset = 0;
  let bushOffset = 0;
  const clouds = [
    { x: 25, y: 78, scale: 1.0, speed: 0.25 },
    { x: 175, y: 118, scale: 0.85, speed: 0.18 },
    { x: 300, y: 64, scale: 0.95, speed: 0.28 }
  ];

  // --- 플레이어(새) 객체 (오리지널 플래피버드 도트 감성) ---
  const bird = {
    x: 75,
    y: 260,
    radius: 13,
    velocity: 0,
    rotation: 0,
    wingFrame: 0,

    reset() {
      this.x = 75;
      this.y = 260;
      this.velocity = 0;
      this.rotation = 0;
      this.wingFrame = 0;
    },

    flap() {
      const diff = DIFFICULTIES[currentDifficulty];
      this.velocity = diff.jump;
      if (window.sounds) window.sounds.playFlap();
      spawnFeathers(this.x, this.y, SKINS[currentSkin].wingColor);
    },

    update(dt) {
      const diff = DIFFICULTIES[currentDifficulty];

      if (currentState === STATE.READY) {
        this.y = 260 + Math.sin(frames * 0.08) * 7;
        this.rotation = 0;
        this.wingFrame = Math.floor((frames % 18) / 6);
        return;
      }

      this.velocity += diff.gravity * dt;
      this.y += this.velocity * dt;

      if (currentState === STATE.GAMEOVER) {
        this.rotation = Math.min(Math.PI / 2, this.rotation + 0.12 * dt);
        this.wingFrame = 1;
      } else {
        if (this.velocity < 0) {
          this.rotation = Math.max(-0.42, -0.42 * (-this.velocity / 7));
        } else {
          this.rotation = Math.min(Math.PI / 2, this.rotation + 0.055 * dt);
        }

        if (this.velocity > 5) {
          this.wingFrame = 2;
        } else if (this.velocity < 3) {
          this.wingFrame = Math.floor((frames % 12) / 4);
        } else {
          this.wingFrame = 1;
        }
      }

      if (this.y + this.radius >= V_HEIGHT - groundHeight) {
        this.y = V_HEIGHT - groundHeight - this.radius;
        this.velocity = 0;
        if (currentState === STATE.PLAYING) {
          triggerGameOver(true);
        }
      }

      if (this.y - this.radius <= 0) {
        this.y = this.radius;
        this.velocity = 0;
      }
    },

    draw() {
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y));
      ctx.rotate(this.rotation);

      const skin = SKINS[currentSkin];
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#543847';

      // 몸통
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
      ctx.fillStyle = skin.bodyColor;
      ctx.fill();

      // 상단 레트로 하이라이트
      ctx.save();
      ctx.clip();
      ctx.fillStyle = skin.highlightColor;
      ctx.fillRect(-16, -12, 32, 6);
      ctx.fillStyle = skin.bellyColor;
      ctx.fillRect(-16, 5, 32, 8);
      ctx.restore();

      // 몸통 외곽선 다시 그리기
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 큰 흰 눈
      ctx.beginPath();
      ctx.arc(7, -4, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = skin.eyeColor;
      ctx.fill();
      ctx.stroke();

      // 눈동자 (도트 느낌의 작은 사각/원)
      ctx.fillStyle = skin.pupilColor;
      ctx.fillRect(8, -6, 3, 4);

      // 날개 (3프레임 애니메이션)
      const wingY = this.wingFrame === 0 ? -3 : (this.wingFrame === 1 ? 1 : 4);
      ctx.beginPath();
      ctx.ellipse(-5, wingY, 7.5, 4.8, this.wingFrame === 0 ? -0.2 : 0.1, 0, Math.PI * 2);
      ctx.fillStyle = skin.wingColor;
      ctx.fill();
      ctx.stroke();

      // 오리지널 투톤 입술 부리
      // 윗부리
      ctx.beginPath();
      ctx.moveTo(10, -1);
      ctx.lineTo(22, -1);
      ctx.lineTo(22, 3);
      ctx.lineTo(10, 3);
      ctx.closePath();
      ctx.fillStyle = skin.beakTop;
      ctx.fill();
      ctx.stroke();

      // 아랫부리
      ctx.beginPath();
      ctx.moveTo(10, 3);
      ctx.lineTo(20, 3);
      ctx.lineTo(20, 6);
      ctx.lineTo(10, 6);
      ctx.closePath();
      ctx.fillStyle = skin.beakBottom;
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  };

  // --- 파이프 (기둥) 시스템 ---
  const pipes = [];
  const PIPE_WIDTH = 56;
  const PIPE_MIN_HEIGHT = 55;
  let pipeSpawnTimer = 0;

  function getCurrentSpeed() {
    const diff = DIFFICULTIES[currentDifficulty];
    return Math.min(diff.maxSpeed, diff.speed + score * diff.speedStep);
  }

  function spawnPipe() {
    const diff = DIFFICULTIES[currentDifficulty];
    const isMoving = Math.random() < diff.moveChance && (currentDifficulty === 'hard' || score >= 10);
    const amp = isMoving ? diff.moveAmp : 0;
    const minTop = PIPE_MIN_HEIGHT + amp;
    const maxTop = V_HEIGHT - groundHeight - diff.gap - PIPE_MIN_HEIGHT - amp;
    const safeMaxTop = Math.max(minTop + 10, maxTop);
    const topHeight = Math.floor(Math.random() * (safeMaxTop - minTop)) + minTop;
    const bottomY = topHeight + diff.gap;
    const bottomHeight = V_HEIGHT - groundHeight - bottomY;

    pipes.push({
      x: V_WIDTH,
      baseTopHeight: topHeight,
      topHeight: topHeight,
      bottomY: bottomY,
      bottomHeight: bottomHeight,
      gap: diff.gap,
      isMoving: isMoving,
      moveAmp: amp,
      moveSpeed: diff.moveSpeed,
      movePhase: Math.random() * Math.PI * 2,
      passed: false
    });
  }

  function updatePipes(dt) {
    const diff = DIFFICULTIES[currentDifficulty];
    const currentSpeed = getCurrentSpeed();

    pipeSpawnTimer += dt;
    if (pipeSpawnTimer >= diff.spawnInterval) {
      pipeSpawnTimer = 0;
      spawnPipe();
    }

    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= currentSpeed * dt;

      if (p.isMoving) {
        p.movePhase += p.moveSpeed * dt;
        const offset = Math.sin(p.movePhase) * p.moveAmp;
        p.topHeight = p.baseTopHeight + offset;
        p.bottomY = p.topHeight + p.gap;
        p.bottomHeight = V_HEIGHT - groundHeight - p.bottomY;
      }

      if (!p.passed && p.x + PIPE_WIDTH / 2 < bird.x) {
        p.passed = true;
        score++;
        scorePopAnim = 1;
        if (window.sounds) window.sounds.playPoint();

        if (score % 10 === 0) {
          isNight = !isNight;
        }

        if (score > highScore) {
          highScore = score;
          isNewHighScore = true;
          if (!celebratedBest && score > 1) {
            celebratedBest = true;
            if (window.sounds) window.sounds.playNewBest();
            spawnFloatingText(bird.x, bird.y - 30, 'NEW BEST', '#ffe066');
          }
          try {
            localStorage.setItem('flappy_highscore', highScore);
          } catch (e) {}
        }
      }

      const inset = diff.inset;
      const birdBox = {
        left: bird.x - bird.radius + inset,
        right: bird.x + bird.radius - inset,
        top: bird.y - bird.radius + inset,
        bottom: bird.y + bird.radius - inset
      };

      if (
        birdBox.right > p.x &&
        birdBox.left < p.x + PIPE_WIDTH &&
        (birdBox.top < p.topHeight || birdBox.bottom > p.bottomY)
      ) {
        triggerGameOver(false);
      }

      if (p.x + PIPE_WIDTH < -10) {
        pipes.splice(i, 1);
      }
    }
  }

  // 계단식 16비트 도트 명암 파이프 (부드러운 AI 그라데이션 제거)
  function drawSteppedPipeRect(rx, ry, rw, rh, palette) {
    ctx.fillStyle = palette.mid;
    ctx.fillRect(rx, ry, rw, rh);

    // 왼쪽 밝은 띠 + 얇은 하이라이트 선
    ctx.fillStyle = palette.bright;
    ctx.fillRect(rx + 4, ry, Math.round(rw * 0.25), rh);
    ctx.fillStyle = palette.high;
    ctx.fillRect(rx + 8, ry, 4, rh);
    ctx.fillRect(rx + 14, ry, 2, rh);

    // 오른쪽 어두운 그림자 띠
    ctx.fillStyle = palette.dark;
    ctx.fillRect(rx + rw - Math.round(rw * 0.22), ry, Math.round(rw * 0.22), rh);
    ctx.fillStyle = palette.mid;
    ctx.fillRect(rx + rw - Math.round(rw * 0.26), ry, 3, rh);

    ctx.lineWidth = 2.2;
    ctx.strokeStyle = palette.stroke;
    ctx.strokeRect(rx, ry, rw, rh);
  }

  function drawPipeBody(x, y, w, h, isTop, isMoving) {
    if (h <= 0) return;
    ctx.save();

    const isHard = currentDifficulty === 'hard';
    const palette = isHard
      ? (isMoving
        ? { dark: '#8c2d19', mid: '#c94a38', bright: '#e36b55', high: '#f7a594', stroke: '#3b1510' }
        : { dark: '#7c1d1d', mid: '#b5312e', bright: '#d4514b', high: '#f29894', stroke: '#331111' })
      : { dark: '#548022', mid: '#73bf2e', bright: '#9ce659', high: '#c8f596', stroke: '#2d261d' };

    const px = Math.round(x);
    drawSteppedPipeRect(px, y, w, h, palette);

    const rimW = w + 8;
    const rimH = 24;
    const rimX = px - 4;
    const rimY = isTop ? y + h - rimH : y;

    drawSteppedPipeRect(rimX, rimY, rimW, rimH, palette);

    // 림 아래/위 2px 그림자선
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    if (isTop) {
      ctx.fillRect(px, rimY - 3, w, 3);
    } else {
      ctx.fillRect(px, rimY + rimH, w, 4);
    }

    ctx.restore();
  }

  function drawPipes() {
    for (const p of pipes) {
      drawPipeBody(p.x, 0, PIPE_WIDTH, p.topHeight, true, p.isMoving);
      drawPipeBody(p.x, p.bottomY, PIPE_WIDTH, p.bottomHeight, false, p.isMoving);
    }
  }

  // --- 클래식 플래피 버드 스타일 배경 ---
  function drawBackground(dt) {
    const targetNight = isNight ? 1 : 0;
    nightBlend += (targetNight - nightBlend) * Math.min(1, 0.05 * dt);

    // 하늘 단색/2단 레트로 배경
    ctx.fillStyle = lerpColor('#4ec0ca', '#182438', nightBlend);
    ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT - groundHeight);

    ctx.fillStyle = lerpColor('#7ad6dd', '#23334d', nightBlend);
    ctx.fillRect(0, V_HEIGHT - groundHeight - 150, V_WIDTH, 150);

    // 밤하늘 별 & 달
    if (nightBlend > 0.1) {
      ctx.save();
      ctx.globalAlpha = nightBlend;
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(V_WIDTH - 76, 54, 24, 24);
      ctx.fillStyle = lerpColor('#4ec0ca', '#182438', nightBlend);
      ctx.fillRect(V_WIDTH - 68, 50, 18, 18);

      ctx.fillStyle = '#ffffff';
      const stars = [
        [28, 42], [88, 76], [150, 32], [220, 58], [278, 104], [48, 134], [322, 42]
      ];
      stars.forEach(([sx, sy], idx) => {
        ctx.globalAlpha = nightBlend * (Math.floor(frames * 0.06 + idx) % 2 === 0 ? 1 : 0.45);
        ctx.fillRect(sx, sy, 3, 3);
      });
      ctx.restore();
    }

    // 낮 구름 (블록형 레트로 구름)
    if (nightBlend < 0.9) {
      ctx.save();
      ctx.globalAlpha = 1 - nightBlend * 0.75;
      clouds.forEach(c => drawRetroCloud(c.x, c.y, c.scale));
      ctx.restore();
    }

    const baseY = V_HEIGHT - groundHeight;
    drawCitySilhouette(baseY);
    drawRetroBushes(baseY);
  }

  function drawRetroCloud(cx, cy, scale) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(scale, scale);

    ctx.fillStyle = '#dff7fa';
    ctx.fillRect(0, 4, 48, 14);
    ctx.fillRect(8, -4, 30, 10);
    ctx.fillRect(16, -10, 14, 8);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, 44, 10);
    ctx.fillRect(10, -4, 26, 8);
    ctx.restore();
  }

  function drawCitySilhouette(baseY) {
    const buildingWidth = 36;
    const count = Math.ceil(V_WIDTH / buildingWidth) + 2;
    const bColor = lerpColor('#a3e3dc', '#283b56', nightBlend);
    const bShade = lerpColor('#8ad4cc', '#1f2e45', nightBlend);
    const wColor = lerpColor('#c7f2ed', '#e8c468', nightBlend);

    for (let i = 0; i < count; i++) {
      const bx = Math.round(i * buildingWidth - (cityOffset % buildingWidth));
      const h = 44 + ((i * 37) % 52);
      ctx.fillStyle = bColor;
      ctx.fillRect(bx, baseY - h, buildingWidth - 2, h);
      ctx.fillStyle = bShade;
      ctx.fillRect(bx + buildingWidth - 8, baseY - h, 6, h);

      ctx.fillStyle = wColor;
      if ((i + 1) % 2 === 0) {
        for (let wy = baseY - h + 8; wy < baseY - 24; wy += 12) {
          ctx.fillRect(bx + 6, wy, 5, 6);
          ctx.fillRect(bx + 16, wy, 5, 6);
        }
      }
    }
  }

  function drawRetroBushes(baseY) {
    const step = 32;
    const count = Math.ceil(V_WIDTH / step) + 2;
    const bushMain = lerpColor('#83e06c', '#2e5c3a', nightBlend);
    const bushTop = lerpColor('#a4f08c', '#3d784c', nightBlend);

    for (let i = 0; i < count; i++) {
      const bx = Math.round(i * step - (bushOffset % step));
      const bh = 16 + (i % 2) * 6;
      ctx.fillStyle = bushMain;
      ctx.fillRect(bx, baseY - bh, step + 2, bh);
      ctx.fillStyle = bushTop;
      ctx.fillRect(bx + 4, baseY - bh - 4, step - 6, 6);
    }
  }

  // --- 클래식 지면 렌더링 ---
  function drawGround() {
    const gy = V_HEIGHT - groundHeight;

    ctx.fillStyle = '#73bf2e';
    ctx.fillRect(0, gy, V_WIDTH, 16);

    ctx.fillStyle = '#9ce659';
    ctx.fillRect(0, gy + 2, V_WIDTH, 3);

    // 대각선 레트로 잔디 줄무늬
    ctx.save();
    ctx.fillStyle = '#558c22';
    const stripeSpacing = 18;
    for (let x = -stripeSpacing * 2; x < V_WIDTH + stripeSpacing; x += stripeSpacing) {
      const sx = Math.round(x - (groundOffset % stripeSpacing));
      ctx.beginPath();
      ctx.moveTo(sx, gy + 16);
      ctx.lineTo(sx + 8, gy + 16);
      ctx.lineTo(sx + 14, gy + 3);
      ctx.lineTo(sx + 6, gy + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#543847';
    ctx.fillRect(0, gy, V_WIDTH, 2.5);
    ctx.fillRect(0, gy + 16, V_WIDTH, 2.5);

    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, gy + 18.5, V_WIDTH, groundHeight - 18.5);
    ctx.fillStyle = '#d0c874';
    ctx.fillRect(0, gy + 18.5, V_WIDTH, 4);
  }

  function drawScoreHUD(dt) {
    if (scorePopAnim > 0) {
      scorePopAnim = Math.max(0, scorePopAnim - 0.12 * dt);
    }
    const scale = 1 + scorePopAnim * 0.22;

    ctx.save();
    ctx.translate(V_WIDTH / 2, 78);
    ctx.scale(scale, scale);

    ctx.font = `900 42px ${FONT_ARCADE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const text = score.toString();

    // 하드 드롭 섀도우
    ctx.fillStyle = '#000000';
    ctx.fillText(text, 3, 3);

    ctx.lineWidth = 6;
    ctx.strokeStyle = '#2e222f';
    ctx.strokeText(text, 0, 0);

    ctx.fillStyle = isNewHighScore && score > 0 ? '#ffe066' : '#ffffff';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // --- 시작 화면 UI (클래식 GET READY!) ---
  function drawReadyScreen() {
    ctx.save();
    ctx.textAlign = 'center';

    // 타이틀
    ctx.font = `900 34px ${FONT_ARCADE}`;
    ctx.fillStyle = '#000000';
    ctx.fillText('GET READY!', V_WIDTH / 2 + 3, 145);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2e222f';
    ctx.strokeText('GET READY!', V_WIDTH / 2, 142);
    ctx.fillStyle = '#73bf2e';
    ctx.fillText('GET READY!', V_WIDTH / 2, 142);

    // 최고 기록 표시
    if (highScore > 0) {
      ctx.font = `bold 13px ${FONT_ARCADE}`;
      ctx.fillStyle = '#2e222f';
      ctx.fillText(`BEST ${highScore}`, V_WIDTH / 2 + 1, 175);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`BEST ${highScore}`, V_WIDTH / 2, 174);
    }

    // 클래식 깜빡임 시작 안내 (버튼 박스 제거)
    if (Math.floor(frames / 26) % 2 === 0) {
      ctx.font = `900 18px ${FONT_ARCADE}`;
      ctx.fillStyle = '#543847';
      ctx.fillText('TAP OR SPACE', V_WIDTH / 2 + 2, 378);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#543847';
      ctx.strokeText('TAP OR SPACE', V_WIDTH / 2, 376);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('TAP OR SPACE', V_WIDTH / 2, 376);
    }

    ctx.restore();
  }

  // --- 일시정지 화면 UI ---
  function drawPauseOverlay() {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT);

    ctx.fillStyle = '#ded895';
    ctx.fillRect(V_WIDTH / 2 - 105, V_HEIGHT / 2 - 48, 210, 96);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#543847';
    ctx.strokeRect(V_WIDTH / 2 - 105, V_HEIGHT / 2 - 48, 210, 96);

    ctx.textAlign = 'center';
    ctx.font = `900 22px ${FONT_ARCADE}`;
    ctx.fillStyle = '#543847';
    ctx.fillText('PAUSE', V_WIDTH / 2, V_HEIGHT / 2 - 8);

    ctx.font = `bold 12px ${FONT_UI}`;
    ctx.fillStyle = '#735a38';
    ctx.fillText('P 또는 화면 클릭으로 재개', V_WIDTH / 2, V_HEIGHT / 2 + 22);
    ctx.restore();
  }

  // --- 게임 오버 화면 UI (오리지널 플래피버드 스코어보드) ---
  let scoreBoardAnim = 0;

  function drawGameOverScreen(dt) {
    ctx.save();

    ctx.textAlign = 'center';
    ctx.font = `900 34px ${FONT_ARCADE}`;
    ctx.fillStyle = '#000000';
    ctx.fillText('GAME OVER', V_WIDTH / 2 + 3, 139);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#543847';
    ctx.strokeText('GAME OVER', V_WIDTH / 2, 136);
    ctx.fillStyle = '#f28b30';
    ctx.fillText('GAME OVER', V_WIDTH / 2, 136);

    scoreBoardAnim = Math.min(1, scoreBoardAnim + 0.08 * dt);
    const boxW = 272;
    const boxH = 160;
    const boxX = (V_WIDTH - boxW) / 2;
    const targetY = 172;
    const boxY = Math.round(targetY + (1 - scoreBoardAnim) * 150);

    // 스코어보드 외곽 그림자 + 판넬
    ctx.fillStyle = '#543847';
    ctx.fillRect(boxX + 3, boxY + 4, boxW, boxH);
    ctx.fillStyle = '#ded895';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#543847';
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // 안쪽 하이라이트 테두리
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#f2ebb3';
    ctx.strokeRect(boxX + 4, boxY + 4, boxW - 8, boxH - 8);

    // MEDAL 라벨
    ctx.textAlign = 'center';
    ctx.font = `bold 12px ${FONT_ARCADE}`;
    ctx.fillStyle = '#d47b39';
    ctx.fillText('MEDAL', boxX + 64, boxY + 36);

    // 메달 원형 홈
    ctx.fillStyle = '#c4ba78';
    ctx.beginPath();
    ctx.arc(boxX + 64, boxY + 86, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#998f58';
    ctx.stroke();

    drawMedal(boxX + 64, boxY + 86, score);

    // 난이도 표기
    ctx.font = `bold 11px ${FONT_UI}`;
    ctx.fillStyle = '#75623d';
    ctx.fillText(DIFFICULTIES[currentDifficulty].name, boxX + 64, boxY + 136);

    // SCORE / BEST
    ctx.textAlign = 'right';
    ctx.font = `bold 12px ${FONT_ARCADE}`;
    ctx.fillStyle = '#d47b39';
    ctx.fillText('SCORE', boxX + boxW - 22, boxY + 36);

    ctx.font = `900 24px ${FONT_ARCADE}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#543847';
    ctx.strokeText(score.toString(), boxX + boxW - 22, boxY + 66);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(score.toString(), boxX + boxW - 22, boxY + 66);

    ctx.font = `bold 12px ${FONT_ARCADE}`;
    ctx.fillStyle = '#d47b39';
    ctx.fillText('BEST', boxX + boxW - 22, boxY + 102);

    ctx.font = `900 24px ${FONT_ARCADE}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#543847';
    ctx.strokeText(highScore.toString(), boxX + boxW - 22, boxY + 132);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(highScore.toString(), boxX + boxW - 22, boxY + 132);

    if (isNewHighScore && score > 0) {
      ctx.fillStyle = '#e03e2d';
      ctx.fillRect(boxX + boxW - 94, boxY + 90, 34, 15);
      ctx.font = `900 10px ${FONT_ARCADE}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText('NEW', boxX + boxW - 77, boxY + 101);
    }

    if (scoreBoardAnim >= 0.95) {
      const btnY = 368;
      ctx.fillStyle = '#543847';
      ctx.fillRect(V_WIDTH / 2 - 78, btnY + 4, 156, 42);
      ctx.fillStyle = '#e86101';
      ctx.fillRect(V_WIDTH / 2 - 78, btnY, 156, 42);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeRect(V_WIDTH / 2 - 76, btnY + 2, 152, 38);

      ctx.textAlign = 'center';
      ctx.font = `bold 15px ${FONT_UI}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('다시 시작', V_WIDTH / 2, btnY + 27);
    }

    ctx.restore();
  }

  // --- 클래식 도트 메달 ---
  function drawMedal(mx, my, currentScore) {
    let medalColor = null;
    let rimColor = '#ffffff';
    let label = '';

    if (currentScore >= 40) {
      medalColor = '#d4eef7';
      rimColor = '#ffffff';
      label = '플';
    } else if (currentScore >= 30) {
      medalColor = '#f5c531';
      rimColor = '#fff6b2';
      label = '금';
    } else if (currentScore >= 20) {
      medalColor = '#d6dce0';
      rimColor = '#ffffff';
      label = '은';
    } else if (currentScore >= 10) {
      medalColor = '#cd7f32';
      rimColor = '#f0ae75';
      label = '동';
    }

    if (!medalColor) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fillStyle = medalColor;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = rimColor;
    ctx.stroke();

    ctx.font = `bold 13px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#543847';
    ctx.fillText(label, mx, my + 1);

    // 반짝임 십자 도트
    if (Math.floor(frames / 15) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - 12, my - 10, 4, 2);
      ctx.fillRect(mx - 11, my - 11, 2, 4);
    }

    ctx.restore();
  }

  function triggerGameOver(hitGround) {
    if (currentState === STATE.GAMEOVER) return;

    currentState = STATE.GAMEOVER;
    isPaused = false;
    scoreBoardAnim = 0;
    screenShake = 10;
    flashEffect = 5;

    if (window.sounds) {
      window.sounds.playHit();
      if (!hitGround) {
        setTimeout(() => {
          window.sounds.playDie();
        }, 120);
      }
      if (score >= 10) {
        setTimeout(() => {
          window.sounds.playMedal();
        }, 600);
      }
    }

    spawnBurst(bird.x, bird.y);
    addRankingEntry(score);
  }

  function handleAction() {
    if (window.sounds) window.sounds.init();

    if (isPaused && currentState === STATE.PLAYING) {
      isPaused = false;
      return;
    }

    if (currentState === STATE.READY) {
      currentState = STATE.PLAYING;
      isPaused = false;
      pipeSpawnTimer = DIFFICULTIES[currentDifficulty].spawnInterval - 20;
      bird.flap();
    } else if (currentState === STATE.PLAYING) {
      bird.flap();
    } else if (currentState === STATE.GAMEOVER) {
      if (scoreBoardAnim >= 0.7) {
        restartGame();
      }
    }
  }

  function restartGame() {
    currentState = STATE.READY;
    isPaused = false;
    score = 0;
    pipeSpawnTimer = 0;
    scorePopAnim = 0;
    isNewHighScore = false;
    celebratedBest = false;
    pipes.length = 0;
    particles.length = 0;
    floatingTexts.length = 0;
    bird.reset();
  }

  function isBlockingModalOpen() {
    const modal = document.getElementById('rankingModal');
    return modal && !modal.classList.contains('hidden');
  }

  window.addEventListener('keydown', (e) => {
    if (isBlockingModalOpen()) return;
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      handleAction();
    } else if (e.code === 'KeyP' && currentState === STATE.PLAYING) {
      isPaused = !isPaused;
      if (window.sounds) window.sounds.playClick();
    } else if (e.code === 'KeyR' && currentState === STATE.GAMEOVER) {
      restartGame();
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleAction();
  });

  let lastTimestamp = 0;

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDelta = (timestamp - lastTimestamp) / (1000 / 60);
    lastTimestamp = timestamp;
    const dt = isPaused ? 0 : Math.min(Math.max(rawDelta, 0.25), 2.2);

    if (!isPaused) {
      frames += dt;
    }

    ctx.save();
    if (screenShake > 0) {
      const sx = Math.round((Math.random() - 0.5) * screenShake);
      const sy = Math.round((Math.random() - 0.5) * screenShake);
      ctx.translate(sx, sy);
      screenShake = Math.max(0, screenShake - 0.8 * (dt || 1));
    }

    if (!isPaused && currentState !== STATE.GAMEOVER) {
      const currentSpeed = currentState === STATE.PLAYING ? getCurrentSpeed() : DIFFICULTIES[currentDifficulty].speed;
      groundOffset += currentSpeed * dt;
      cityOffset += currentSpeed * 0.25 * dt;
      bushOffset += currentSpeed * 0.5 * dt;
      clouds.forEach(c => {
        c.x -= c.speed * dt;
        if (c.x < -60) c.x = V_WIDTH + 40;
      });
    }

    drawBackground(dt);

    if (!isPaused && currentState === STATE.PLAYING) {
      updatePipes(dt);
    }
    drawPipes();
    drawGround();

    if (!isPaused) {
      updateParticles(dt);
      bird.update(dt);
    }
    drawParticles();
    bird.draw();

    if (currentState === STATE.READY) {
      drawReadyScreen();
    } else if (currentState === STATE.PLAYING) {
      drawScoreHUD(dt);
      if (isPaused) {
        drawPauseOverlay();
      }
    } else if (currentState === STATE.GAMEOVER) {
      drawGameOverScreen(dt);
    }

    if (flashEffect > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashEffect / 5})`;
      ctx.fillRect(0, 0, V_WIDTH, V_HEIGHT);
      flashEffect = Math.max(0, flashEffect - (dt || 1));
    }

    ctx.restore();

    requestAnimationFrame(gameLoop);
  }

  window.setSkin = function (skinId) {
    if (SKINS[skinId]) {
      currentSkin = skinId;
      try {
        localStorage.setItem('flappy_skin', skinId);
      } catch (e) {}
    }
  };

  window.setDifficulty = function (diffId) {
    if (DIFFICULTIES[diffId]) {
      currentDifficulty = diffId;
      try {
        localStorage.setItem('flappy_diff', diffId);
      } catch (e) {}
      if (currentState === STATE.PLAYING) {
        restartGame();
      }
    }
  };

  window.toggleTheme = function () {
    isNight = !isNight;
    return isNight;
  };

  window.triggerFlap = handleAction;

  requestAnimationFrame(gameLoop);
})();

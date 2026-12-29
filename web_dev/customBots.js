class BotHarness {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.bot_el = document.getElementById("bot");
  }
  canvasSizes() {
    return [document.body.offsetHeight, document.body.offsetWidth];
  }
  targetSizes() {
    return [parseInt(target.style.width), parseInt(target.style.height)];
  }
  targetPos() {
    return [parseInt(target.style.left), parseInt(target.style.top)];
  }
  getPos() {
    return [this.x, this.y];
  }
  click() {
    let p = this.getPos();
    let tx = p[0];
    let ty = p[1];
    if (
      this.x >= tx &&
      this.x <= tx + 20 &&
      this.y >= ty &&
      this.y <= ty + 20
    ) {
      target.click();
      return true;
    } else {
      return false;
    }
  }
  move(mx, my) {
    this.x += mx;
    this.y += my;
    window.onmousemove({ movementX: mx, movementY: my });
    this.bot_el.style.top = this.y + "px";
    this.bot_el.style.left = this.x + "px";
  }
}

class QwenBot {
  constructor(bot_harness) {
    this.harness = bot_harness;
    this.enabled = false;
    this.state = "idle";
    this.rafId = null;

    // Movement parameters
    this.startPos = [0, 0];
    this.targetPos = [0, 0];
    this.controlPos = [0, 0];
    this.moveStartTime = 0;
    this.moveDuration = 0;
    this.clickStartTime = 0;
    this.overshootAngle = 0;
    this.overshootDist = 0;
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.state = "moving";
    this.planMove();
    this.loop();
  }

  disable() {
    this.enabled = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  planMove() {
    this.startPos = this.harness.getPos();
    const tPos = this.harness.targetPos();
    const tSize = this.harness.targetSizes();

    // Aim for a random point inside the target, biased towards the center
    // to simulate human accuracy, but with enough variance for diverse data
    const centerBias = 0.7;
    const randX = Math.random();
    const randY = Math.random();
    const biasedX = randX < centerBias ? 0.5 + (randX - 0.5) * 0.5 : randX;
    const biasedY = randY < centerBias ? 0.5 + (randY - 0.5) * 0.5 : randY;

    this.targetPos = [
      tPos[0] + biasedX * tSize[0],
      tPos[1] + biasedY * tSize[1],
    ];

    const dx = this.targetPos[0] - this.startPos[0];
    const dy = this.targetPos[1] - this.startPos[1];
    const dist = Math.hypot(dx, dy);

    // Fitts's Law inspired duration with random variance
    this.moveDuration =
      100 + Math.random() * 100 + dist * (1.0 + Math.random() * 1.0);
    this.moveStartTime = performance.now();

    // Calculate control point for quadratic bezier to add natural curvature
    const midX = (this.startPos[0] + this.targetPos[0]) / 2;
    const midY = (this.startPos[1] + this.targetPos[1]) / 2;
    const perpX = -dy;
    const perpY = dx;
    const perpLen = Math.hypot(perpX, perpY) || 1;

    // Curvature is proportional to distance, with random direction and magnitude
    const curvatureMag = (Math.random() - 0.5) * 0.25;
    this.controlPos = [
      midX + (perpX / perpLen) * dist * curvatureMag,
      midY + (perpY / perpLen) * dist * curvatureMag,
    ];

    // Prepare overshoot parameters for the final correction phase
    this.overshootAngle = Math.atan2(dy, dx);
    this.overshootDist = 2 + Math.random() * 5;
  }

  loop() {
    if (!this.enabled) return;

    const now = performance.now();

    if (this.state === "moving") {
      let t = (now - this.moveStartTime) / this.moveDuration;

      if (t >= 1) {
        t = 1;
        // Ensure we land exactly on the planned targetPos before micro-adjustments
        const curr = this.harness.getPos();
        this.harness.move(
          this.targetPos[0] - curr[0],
          this.targetPos[1] - curr[1],
        );

        this.state = "correcting";
        this.clickStartTime = now;
      } else {
        // Easing function: easeInOutCubic for natural acceleration/deceleration
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        // Quadratic bezier interpolation
        const p0 = this.startPos;
        const p1 = this.controlPos;
        const p2 = this.targetPos;

        const invEase = 1 - ease;
        const x =
          invEase * invEase * p0[0] +
          2 * invEase * ease * p1[0] +
          ease * ease * p2[0];
        const y =
          invEase * invEase * p0[1] +
          2 * invEase * ease * p1[1] +
          ease * ease * p2[1];

        // Add high-frequency jitter to simulate hand tremor / sensor noise
        // Jitter decreases as we get closer to the target (humans steady their hand)
        const jitterScale = 1.5 * (1 - t);
        const jitterX = (Math.random() - 0.5) * jitterScale;
        const jitterY = (Math.random() - 0.5) * jitterScale;

        const curr = this.harness.getPos();
        this.harness.move(x + jitterX - curr[0], y + jitterY - curr[1]);
      }
    } else if (this.state === "correcting") {
      const timeSinceArrival = now - this.clickStartTime;
      const curr = this.harness.getPos();

      // Phase 1: Overshoot
      if (timeSinceArrival < 40 + Math.random() * 20) {
        this.harness.move(
          Math.cos(this.overshootAngle) * this.overshootDist * 0.2,
          Math.sin(this.overshootAngle) * this.overshootDist * 0.2,
        );
      }
      // Phase 2: Correct back to target with micro-jitter (Proportional control)
      else if (timeSinceArrival < 100 + Math.random() * 80) {
        const dx = this.targetPos[0] - curr[0];
        const dy = this.targetPos[1] - curr[1];
        // Smooth correction
        this.harness.move(dx * 0.3, dy * 0.3);
        // Micro jitter
        this.harness.move(
          (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 1.5,
        );
      }
      // Phase 3: Final hover and click
      else {
        // Snap to exact target
        this.harness.move(
          this.targetPos[0] - curr[0],
          this.targetPos[1] - curr[1],
        );

        const success = this.harness.click();

        // Whether it succeeded or failed, we need to plan the next move
        // (If it succeeded, target teleported. If failed, we need to try again)
        this.state = "moving";
        this.planMove();
      }
    }

    this.rafId = requestAnimationFrame(() => this.loop());
  }
}

class GeminiBot {
  constructor(botHarness) {
    this.harness = botHarness;
    this.enabled = false;
    this.rafId = null;
    this.loopPromise = null;
    this.currentRunId = 0;
  }

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.currentRunId += 1;
    this.loopPromise = this._runLoop(this.currentRunId);
  }

  disable() {
    this.enabled = false;
    this.currentRunId += 1;
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  async _runLoop(runId) {
    while (this.enabled && runId === this.currentRunId) {
      const [cw, ch] = this.harness.canvasSizes();
      const [tw, th] = this.harness.targetSizes();
      const [tx, ty] = this.harness.targetPos();
      const [sx, sy] = this.harness.getPos();

      // Aim inside the target box while staying within canvas bounds
      const aimPoint = this._pickAimPoint(tx, ty, tw, th, cw, ch);
      const dist = Math.hypot(aimPoint.x - sx, aimPoint.y - sy);

      if (dist > 0.5) {
        // Human-like pacing: ~180–450ms for short/medium distances on a 300x300 canvas
        const baseDuration = Math.min(550, Math.max(180, dist * 1.8));
        const duration = baseDuration * this._randRange(0.9, 1.15);
        await this._moveAlongCurve(aimPoint.x, aimPoint.y, duration, runId);
      }

      if (!this.enabled || runId !== this.currentRunId) break;

      // Brief aim/reaction pause before clicking
      await this._sleep(this._randRange(40, 110));
      if (!this.enabled || runId !== this.currentRunId) break;

      // Re-check current position and target bounds in case the target moved
      const [curTx, curTy] = this.harness.targetPos();
      const [curTw, curTh] = this.harness.targetSizes();
      const [curX, curY] = this.harness.getPos();

      const insideTarget =
        curX >= curTx &&
        curX <= curTx + curTw &&
        curY >= curTy &&
        curY <= curTy + curTh;

      if (insideTarget) {
        this.harness.click();

        // Rare human-like double-click
        if (Math.random() < 0.05) {
          await this._sleep(this._randRange(70, 130));
          if (this.enabled && runId === this.currentRunId) {
            this.harness.click();
          }
        }
      }

      // Pause to notice the target teleport before starting the next move
      await this._sleep(this._randRange(90, 210));
    }
  }

  _pickAimPoint(tx, ty, tw, th, cw, ch) {
    const padX = Math.min(3, tw * 0.15);
    const padY = Math.min(3, th * 0.15);

    const rawMinX = tx + padX;
    const rawMaxX = tx + tw - padX;
    const rawMinY = ty + padY;
    const rawMaxY = ty + th - padY;

    const minX = Math.max(0, Math.min(cw, rawMinX));
    const maxX = Math.max(0, Math.min(cw, rawMaxX));
    const minY = Math.max(0, Math.min(ch, rawMinY));
    const maxY = Math.max(0, Math.min(ch, rawMaxY));

    const x =
      maxX >= minX
        ? this._randRange(minX, maxX)
        : Math.max(0, Math.min(cw, tx + tw * 0.5));
    const y =
      maxY >= minY
        ? this._randRange(minY, maxY)
        : Math.max(0, Math.min(ch, ty + th * 0.5));
    return { x, y };
  }

  async _moveAlongCurve(goalX, goalY, durationMs, runId) {
    const [cw, ch] = this.harness.canvasSizes();
    const [x0, y0] = this.harness.getPos();

    const dx = goalX - x0;
    const dy = goalY - y0;
    const dist = Math.hypot(dx, dy);

    // Gentle curve arc scaled for smaller canvases
    const nx = dist > 0 ? -dy / dist : 0;
    const ny = dist > 0 ? dx / dist : 0;
    const arcMagnitude =
      Math.min(36, dist * this._randRange(0.06, 0.18)) *
      (Math.random() < 0.5 ? -1 : 1);

    const c1x = x0 + dx * 0.33 + nx * arcMagnitude * this._randRange(0.6, 1.0);
    const c1y = y0 + dy * 0.33 + ny * arcMagnitude * this._randRange(0.6, 1.0);
    const c2x = x0 + dx * 0.67 + nx * arcMagnitude * this._randRange(0.4, 0.85);
    const c2y = y0 + dy * 0.67 + ny * arcMagnitude * this._randRange(0.4, 0.85);

    const startTime = performance.now();

    while (this.enabled && runId === this.currentRunId) {
      const elapsed = performance.now() - startTime;
      const rawT = Math.min(1, elapsed / durationMs);

      // Smooth ease-in-out cubic for natural acceleration and deceleration
      const easedT = this._easeInOutCubic(rawT);

      let targetX = this._cubicBezier(easedT, x0, c1x, c2x, goalX);
      let targetY = this._cubicBezier(easedT, y0, c1y, c2y, goalY);

      // Subtle hand micro-tremor that settles near arrival
      if (rawT < 1) {
        const jitterScale = (1 - rawT) * Math.min(1.1, dist * 0.008);
        targetX += this._randRange(-jitterScale, jitterScale);
        targetY += this._randRange(-jitterScale, jitterScale);
      } else {
        targetX = goalX;
        targetY = goalY;
      }

      // Clamp desired position inside canvas bounds
      targetX = Math.max(0, Math.min(cw, targetX));
      targetY = Math.max(0, Math.min(ch, targetY));

      // Read actual current position and send only the relative delta
      const [curX, curY] = this.harness.getPos();
      const deltaX = targetX - curX;
      const deltaY = targetY - curY;

      if (Math.hypot(deltaX, deltaY) >= 0.2 || rawT >= 1) {
        this.harness.move(deltaX, deltaY);
      }

      if (rawT >= 1) break;
      await this._nextFrame();
    }
  }

  _cubicBezier(t, p0, p1, p2, p3) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    return uu * u * p0 + 3 * uu * t * p1 + 3 * u * tt * p2 + tt * t * p3;
  }

  _easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  _randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  _nextFrame() {
    if (typeof requestAnimationFrame === "function") {
      return new Promise((resolve) => {
        this.rafId = requestAnimationFrame(() => {
          this.rafId = null;
          resolve();
        });
      });
    }
    return this._sleep(16);
  }
}

class GrokBot {
  constructor(bot_harness) {
    this.h = bot_harness;
    this._on = false;
    this._timer = null;
    this._lastT = 0;
    this._reactUntil = 0;
    this._settleUntil = 0;
    this._clickCoolUntil = 0;
    this._lastTarget = null;
    this._vx = 0;
    this._vy = 0;
    this._aim = null;
    this._curveSign = 1;
    this._rng = Math.random;
  }

  enable() {
    if (this._on) return;
    this._on = true;
    this._lastT = this._now();
    this._lastTarget = null;
    this._vx = 0;
    this._vy = 0;
    this._aim = null;
    this._loop();
  }

  disable() {
    this._on = false;
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }

  _now() {
    return typeof performance !== "undefined" && performance.now
      ? performance.now()
      : Date.now();
  }

  _loop() {
    if (!this._on) return;
    try {
      this._step();
    } catch (e) {
      // keep alive even if one frame errors
    }
    if (!this._on) return;
    this._timer = setTimeout(() => this._loop(), 16);
  }

  _step() {
    const now = this._now();
    const dt = Math.min(0.05, Math.max(0.008, (now - this._lastT) / 1000));
    this._lastT = now;

    const [cw, ch] = this.h.canvasSizes();
    const [tw, th] = this.h.targetSizes();
    const target = this.h.targetPos();
    let [x, y] = this.h.getPos();

    // New teleport → pause, pick a new aim on the box
    if (
      !this._lastTarget ||
      target[0] !== this._lastTarget[0] ||
      target[1] !== this._lastTarget[1]
    ) {
      this._lastTarget = [target[0], target[1]];
      this._vx = 0;
      this._vy = 0;
      this._aim = [
        target[0] + tw * (0.35 + this._rng() * 0.3),
        target[1] + th * (0.35 + this._rng() * 0.3),
      ];
      this._curveSign = this._rng() < 0.5 ? 1 : -1;
      this._reactUntil = now + 150 + this._rng() * 250; // 150–400ms
      this._settleUntil = 0;
      return;
    }

    if (now < this._reactUntil) return;

    // Already on the target box → brief settle, then click
    if (this._onTarget(x, y, target, tw, th)) {
      this._vx = 0;
      this._vy = 0;
      if (!this._settleUntil) {
        this._settleUntil = now + 40 + this._rng() * 80;
        return;
      }
      if (now >= this._settleUntil && now >= this._clickCoolUntil) {
        this.h.click();
        this._clickCoolUntil = now + 200 + this._rng() * 300;
        this._settleUntil = 0;
      }
      return;
    }
    this._settleUntil = 0;

    const ax = this._aim[0];
    const ay = this._aim[1];
    let dx = ax - x;
    let dy = ay - y;
    const dist = Math.hypot(dx, dy) || 1;

    // Slight curve via perpendicular bias that fades near the target
    const fade = Math.min(1, dist / 60);
    const px = -dy / dist;
    const py = dx / dist;
    const curve = 0.35 * fade * this._curveSign;
    const dirX = dx / dist + px * curve;
    const dirY = dy / dist + py * curve;
    const dirLen = Math.hypot(dirX, dirY) || 1;

    // Human-ish speed: slower up close (Fitts), cap ~220 px/s
    const desiredSpeed = Math.min(220, 40 + dist * 1.1);
    const tvx = (dirX / dirLen) * desiredSpeed;
    const tvy = (dirY / dirLen) * desiredSpeed;

    // Smooth accel (not instant)
    const accel = 900; // px/s^2
    this._vx = this._approach(this._vx, tvx, accel * dt);
    this._vy = this._approach(this._vy, tvy, accel * dt);

    // Integrate → integer pixel delta (never 0 if we're far)
    let mx = this._vx * dt;
    let my = this._vy * dt;

    // Tiny tremor, fades near target
    const jig = 0.4 * fade;
    mx += (this._rng() - 0.5) * 2 * jig;
    my += (this._rng() - 0.5) * 2 * jig;

    let idx = Math.round(mx);
    let idy = Math.round(my);

    // Guarantee progress when more than 1px away
    if (dist > 1 && idx === 0 && idy === 0) {
      idx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
      idy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
      // if one axis already aligned, step the other
      if (idx === 0 && idy === 0) {
        if (Math.abs(dx) >= Math.abs(dy)) idx = dx > 0 ? 1 : -1;
        else idy = dy > 0 ? 1 : -1;
      }
    }

    // Keep inside canvas
    idx = this._clamp(x + idx, 0, Math.max(0, cw - 1)) - x;
    idy = this._clamp(y + idy, 0, Math.max(0, ch - 1)) - y;

    // getPos may be float; move needs int deltas
    idx = Math.round(idx);
    idy = Math.round(idy);

    if (idx !== 0 || idy !== 0) {
      this.h.move(idx, idy);
    }
  }

  _onTarget(x, y, target, tw, th) {
    return (
      x >= target[0] &&
      y >= target[1] &&
      x < target[0] + tw &&
      y < target[1] + th
    );
  }

  _approach(current, target, maxDelta) {
    const d = target - current;
    if (Math.abs(d) <= maxDelta) return target;
    return current + Math.sign(d) * maxDelta;
  }

  _clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
}

let h = new BotHarness();
let grok = new GrokBot(h);
let gemini = new GeminiBot(h);
let qwen = new QwenBot(h);
let glm = new GlmBot(h);

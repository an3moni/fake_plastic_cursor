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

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

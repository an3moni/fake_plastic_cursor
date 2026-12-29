"use strict";
/*
 * Bot — a deliberately human-flavoured "chase the teleporting box" bot.
 *
 * Required interface (extra optional constructor args are additive, so
 * `new Bot(harness)` keeps working exactly as specified):
 *
 *   class Bot { constructor(bot_harness) ; enable() ; disable() }
 *
 *   class BotHarness {
 *     canvasSizes() -> [w, h]    // playfield size (default 300x300)
 *     targetSizes() -> [w, h]    // target box size (may change between teleports)
 *     targetPos()  -> [x, y]     // target box top-left corner
 *     getPos()     -> [x, y]     // bot cursor (its top-left corner == a point)
 *     click()      -> bool       // true when the click hit (box then teleports)
 *     move(dx, dy)              // RELATIVE move
 *   }
 *
 * Behavioural model (so it reads like a person, not a servo loop).
 * Every item maps to a knob in BOT_DEFAULTS — override via
 * `new Bot(harness, { profile: {...} })`:
 *
 *   - Lognormal reaction time to each teleport, with occasional slow
 *     responses and rare attentional lapses (rtMedian, rtSlow*, rtLapse*).
 *   - Fitts' law movement time, with per-trial noise on both coefficients
 *     (fittsA/B) — no two movements take the same time.
 *   - Minimum-jerk primary submovement: a smooth bell-shaped velocity
 *     profile, not a constant-velocity glide.
 *   - Endpoint error: mostly a small undershoot, sometimes a slight
 *     overshoot, plus a lateral miss (endErr*, lateralSd) — followed by
 *     one or two short corrective submovements, exactly like the
 *     two-phase (ballistic + corrective) structure of real reaches.
 *   - Slight path curvature (curveMaxFrac) and tracking noise that
 *     scales with speed (moveNoiseFrac).
 *   - Physiological tremor (8–12 Hz) plus slow postural sway, present
 *     even while "holding still" (tremorAmp, swayAmp). The cursor is
 *     never perfectly stationary.
 *   - Aim scatter inside the box (aimSigmaFrac) — clicks land on a
 *     Gaussian around the centre, never the same pixel twice.
 *   - Occasional deliberate near-miss (missChance): overshoot the edge,
 *     click, act surprised for ~150 ms, re-correct, click again.
 *   - Occasional click-on-the-fly for close/easy targets (flyChance),
 *     mid-movement hesitations (hesitateChance), a quiet hold before
 *     each click (dwellMean/dwellSd).
 *   - Session rhythm: slow AR(1) tempo wobble (tempoWobble), slower
 *     warm-up on the first acquisitions of a session (warmup*), and a
 *     per-instance aim bias (_biasX/_biasY) so every seed behaves like
 *     a different person.
 *
 * Robustness:
 *   - Re-anchors to getPos() at every segment start, so it self-corrects
 *     even if the harness snaps positions to integers.
 *   - Clamps itself inside the canvas (never requests out-of-bounds moves).
 *   - Uses absolute time (not frame counts), so trajectories are identical
 *     at 30/60/144 Hz.
 *   - requestAnimationFrame-driven with a watchdog tick if frames stall;
 *     falls back to setTimeout when rAF is unavailable (e.g. Node tests).
 *   - Never throws into the host page (per-tick try/catch).
 *   - click() return value: only an explicit `false` is treated as a miss.
 *     If a click "succeeds" but the target never moves, it notices within
 *     ~170 ms and recovers. If clicks keep failing it re-aims dead-centre.
 *
 * Reproducibility: `new Bot(harness, { seed: n })` replays exactly; without
 * a seed each instance is a fresh random "person". One seed ≈ one sample
 * trajectory for your dataset.
 */

const BOT_DEFAULTS = {
  // Reaction time to a fresh target position (lognormal, ms) + slow tails.
  rtMedian: 235,
  rtSigma: 0.36,
  rtSlowChance: 0.06,
  rtSlowMin: 180,
  rtSlowMax: 650, // occasional distraction
  rtLapseChance: 0.012,
  rtLapseMin: 500,
  rtLapseMax: 1400, // rare long lapse
  // Fitts' law for the primary submovement: T = a + b*log2(D/W + 1)  (ms)
  fittsA: 105,
  fittsAVar: 45,
  fittsB: 145,
  fittsBVar: 34,
  // Endpoint error of the primary submovement (fraction of distance):
  // positive = undershoot (usual), negative = overshoot. Plus lateral drift.
  endErrMean: 0.05,
  endErrSd: 0.05,
  endErrMin: -0.05,
  endErrMax: 0.12,
  lateralSd: 0.035,
  lateralMax: 0.12,
  // Occasional human quirks.
  missChance: 0.055, // deliberate near-miss click, then a surprised re-correction
  flyChance: 0.09, // click on the fly during deceleration (easy targets only)
  hesitateChance: 0.06, // mid-movement hesitation pause
  dwellMean: 90,
  dwellSd: 42, // quiet hold before the click (ms)
  // Aiming: clicks land on a Gaussian scatter inside the box, not dead-centre.
  aimSigmaFrac: 0.13,
  aimMargin: 3,
  // Path shape.
  curveMaxFrac: 0.065, // lateral bow of the trajectory (fraction of distance)
  swayAmp: 0.75,
  tremorAmp: 0.5, // rest/hold noise (px): slow sway + 8–12 Hz tremor
  moveNoiseFrac: 0.5, // tracking jitter: px per (px/ms) of instantaneous speed
  // Session rhythm.
  tempoWobble: 0.08, // slow AR(1) wobble of overall pace
  warmupTrials: 2,
  warmupSlowdown: 1.4, // first acquisitions of a session are slower
};

function _clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function _mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t >>> 0) / 4294967296;
  };
}

class GlmBot {
  constructor(bot_harness, opts) {
    opts = opts || {};
    this.h = bot_harness;
    this.seed =
      opts.seed === undefined
        ? (Math.random() * 4294967295) >>> 0
        : opts.seed >>> 0;
    const rng = _mulberry32(this.seed || 1);
    this._rng = rng;
    this._u = (lo, hi) => lo + (hi - lo) * rng();
    this._g = (mu, sd) => {
      // Box–Muller gaussian
      let u1 = 0,
        u2 = 0;
      while (u1 === 0) u1 = rng();
      while (u2 === 0) u2 = rng();
      return mu + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(6.2831853 * u2);
    };
    // Public knob table (copy of defaults + overrides).
    this.p = Object.assign({}, BOT_DEFAULTS, opts.profile || {});

    // Per-instance "personality": tremor frequencies/phases, aim bias.
    this._fSwayX = this._u(0.22, 0.5);
    this._fSwayY = this._u(0.22, 0.5);
    this._fTrem = this._u(7.5, 11);
    this._ph = [rng() * 6.2832, rng() * 6.2832, rng() * 6.2832, rng() * 6.2832];
    this._biasX = this._u(-0.07, 0.07);
    this._biasY = this._u(-0.07, 0.07);

    // Runtime state.
    this._running = false;
    this._pending = false;
    this._raf = null;
    this._timer = null;
    this._watch = null;
    this._lastTickAt = -Infinity;
    this._cw = 300;
    this._chh = 300;
    this._box = { x: 136, y: 136, w: 28, h: 28 };
    this._prevBox = null;
    this._sig = null;
    this._st = null;
    this._stUntil = 0;
    this._anchor = null;
    this._steps = [];
    this._step = null;
    this._aim = null;
    this._missPlanned = false;
    this._flyPlanned = false;
    this._corrCount = 0;
    this._clickFails = 0;
    this._trialCount = 0;
    this._tempo = 1;
    const self = this;
    this._boundTick = function (t) {
      self._tick(t);
    };
  }

  /* ---------------------------------------------------------------- API */

  enable() {
    if (this._running) return;
    this._running = true;
    this._sig = null;
    this._st = null;
    this._steps = [];
    this._step = null;
    this._anchor = null;
    this._aim = null;
    this._missPlanned = false;
    this._flyPlanned = false;
    this._corrCount = 0;
    this._clickFails = 0;
    this._trialCount = 0;
    this._tempo = _clamp(this._g(1, this.p.tempoWobble), 0.8, 1.25);
    if (typeof setInterval === "function") {
      // Watchdog: if rAF stalls (hidden tab, headless host), keep ticking slowly.
      this._watch = setInterval(() => {
        if (
          this._running &&
          !this._pending &&
          this._now() - this._lastTickAt > 300
        ) {
          this._boundTick();
        }
      }, 400);
    }
    this._schedule();
  }

  disable() {
    this._running = false;
    if (this._raf !== null && typeof cancelAnimationFrame === "function")
      cancelAnimationFrame(this._raf);
    if (this._timer !== null) clearTimeout(this._timer);
    if (this._watch !== null) clearInterval(this._watch);
    this._raf = null;
    this._timer = null;
    this._watch = null;
    this._pending = false;
  }

  /* --------------------------------------------------------- scheduling */

  _now() {
    return typeof performance !== "undefined" &&
      performance &&
      typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  }

  _schedule() {
    if (!this._running || this._pending) return;
    this._pending = true;
    if (typeof requestAnimationFrame === "function") {
      this._raf = requestAnimationFrame(this._boundTick);
    } else {
      this._timer = setTimeout(this._boundTick, 15);
    }
  }

  _tick(t) {
    if (!this._running) return;
    this._pending = false;
    this._raf = null;
    this._timer = null;
    const now = typeof t === "number" && isFinite(t) && t > 0 ? t : this._now();
    this._lastTickAt = now;
    try {
      this._update(now);
    } catch (e) {
      if (typeof console !== "undefined" && console.error)
        console.error("[Bot] tick error:", e);
    }
    this._schedule();
  }

  /* -------------------------------------------------- perception + FSM */

  _update(now) {
    const h = this.h;
    const cs = h.canvasSizes() || [300, 300];
    this._cw = Math.max(1, cs[0] || 300);
    this._chh = Math.max(1, cs[1] || 300);
    const ts = h.targetSizes() || [28, 28];
    const tw = Math.max(1, ts[0] || 1);
    const th = Math.max(1, ts[1] || 1);
    const tp = h.targetPos() || [0, 0];
    this._box = {
      x: isFinite(tp[0]) ? tp[0] : 0,
      y: isFinite(tp[1]) ? tp[1] : 0,
      w: tw,
      h: th,
    };
    const gp = h.getPos() || [0, 0];
    const cur = {
      x: isFinite(gp[0]) ? gp[0] : 0,
      y: isFinite(gp[1]) ? gp[1] : 0,
    };

    // Notice teleports (ignore sub-pixel jitter of the reported position).
    const sig = this._box.x + "|" + this._box.y + "|" + tw + "|" + th;
    if (sig !== this._sig) {
      const pb = this._prevBox;
      const movedEnough =
        !pb ||
        this._st === null ||
        Math.abs(this._box.x - pb.x) > 1 ||
        Math.abs(this._box.y - pb.y) > 1 ||
        this._box.w !== pb.w ||
        this._box.h !== pb.h;
      this._sig = sig;
      if (movedEnough) {
        this._prevBox = { x: this._box.x, y: this._box.y, w: tw, h: th };
        this._onTargetSeen(now);
      }
    }

    switch (this._st) {
      case "react":
        this._stReact(now, cur);
        break;
      case "move":
        this._stMove(now, cur);
        break;
      case "dwell":
        this._stDwell(now, cur);
        break;
      case "surprise":
        this._stSurprise(now, cur);
        break;
      case "postclick":
        this._stPostclick(now, cur);
        break;
      default:
        this._st = "react";
        this._anchor = null;
        this._stUntil = now + this._sampleRT();
    }
  }

  _onTargetSeen(now) {
    this._trialCount++;
    this._steps = [];
    this._step = null;
    this._missPlanned = false;
    this._flyPlanned = false;
    this._corrCount = 0;
    this._clickFails = 0;
    this._anchor = null;
    // Slowly-varying session tempo (AR(1)) + warm-up on first trials.
    this._tempo = _clamp(
      0.92 * this._tempo + 0.08 * this._g(1, this.p.tempoWobble),
      0.82,
      1.22,
    );
    let rt = this._sampleRT();
    if (this._trialCount <= this.p.warmupTrials) rt *= 1.35;
    this._st = "react";
    this._stUntil = now + rt;
  }

  _sampleRT() {
    const p = this.p;
    let rt = Math.exp(this._g(Math.log(p.rtMedian), p.rtSigma));
    if (this._rng() < p.rtSlowChance) rt += this._u(p.rtSlowMin, p.rtSlowMax);
    if (this._rng() < p.rtLapseChance)
      rt += this._u(p.rtLapseMin, p.rtLapseMax);
    return _clamp(rt, 110, 2400);
  }

  /* ------------------------------------------------------------ states */

  _stReact(now, cur) {
    if (this._anchor === null) this._anchor = this._clampPt(cur);
    this._restAt(now, cur); // hand idles (tremor/sway) until reaction elapses
    if (now >= this._stUntil) this._planAcquisition(now, cur);
  }

  _stPostclick(now, cur) {
    if (this._anchor === null) this._anchor = this._clampPt(cur);
    this._restAt(now, cur);
    if (now >= this._stUntil) {
      // click() reported success but the target never moved — treat as a miss.
      this._clickFails++;
      this._st = "surprise";
      this._stUntil = now + this._u(120, 300);
      this._anchor = null;
    }
  }

  _stSurprise(now, cur) {
    if (this._anchor === null) this._anchor = this._clampPt(cur);
    this._restAt(now, cur);
    if (now < this._stUntil) return;
    // A click just failed: brief puzzled pause, then re-aim and correct.
    this._aim = this._clickFails >= 2 ? this._boxCenter() : this._drawAim();
    this._corrCount = 0;
    const rd = Math.hypot(this._aim.x - cur.x, this._aim.y - cur.y);
    if (rd > 0.5) {
      this._steps = [
        this._mkMove(
          cur,
          this._aim,
          _clamp((70 + rd * 2.2) * this._u(0.9, 1.3), 60, 320),
          false,
        ),
      ];
      this._step = null;
      this._st = "move";
    } else {
      this._enterDwell(now, cur);
    }
  }

  _stDwell(now, cur) {
    const at = this._restAt(now, cur);
    if (now < this._stUntil) return;
    if (this._inBox(at, 1)) {
      this._doClick(now);
      return;
    }
    if (this._corrCount < 4) {
      this._corrCount++;
      const aim = this._clickFails >= 2 ? this._boxCenter() : this._aim;
      const rd = Math.hypot(aim.x - cur.x, aim.y - cur.y);
      if (rd > 0.25) {
        this._steps = [
          this._mkMove(
            cur,
            aim,
            _clamp((60 + rd * 2.0) * this._u(0.9, 1.3), 55, 260),
            false,
          ),
        ];
        this._step = null;
        this._st = "move";
        return;
      }
    }
    this._doClick(now); // click anyway — a human sometimes clicks a hair early
  }

  _stMove(now, cur) {
    if (this._step === null) {
      const s = this._steps.shift();
      if (s === undefined) {
        this._onArrived(now, cur);
        return;
      }
      this._step = s;
      s.t0 = now;
      s.p0 = { x: cur.x, y: cur.y }; // re-anchor on reality (survives int snapping)
      if (s.kind === "pause") this._anchor = this._clampPt(cur);
    }
    const s = this._step;

    if (s.kind === "pause") {
      // hesitation: hold position (with tremor)
      this._restAt(now, cur);
      if (now - s.t0 >= s.dur) this._step = null;
      return;
    }

    const tau = (now - s.t0) / s.T;
    if (tau >= 1) {
      // land exactly on the segment endpoint
      const tr = this._tremor(now);
      const tx = _clamp(s.p1.x + tr.x, 0.5, this._cw - 0.5);
      const ty = _clamp(s.p1.y + tr.y, 0.5, this._chh - 0.5);
      this._applyMove(tx - cur.x, ty - cur.y);
      this._step = null;
      return;
    }

    // Minimum-jerk interpolation: bell-shaped velocity, zero at both ends.
    const j3 = tau * tau * tau * (10 - 15 * tau + 6 * tau * tau);
    let bx = s.p0.x + (s.p1.x - s.p0.x) * j3;
    let by = s.p0.y + (s.p1.y - s.p0.y) * j3;
    if (s.curve && Math.abs(s.curve.amp) > 0.01) {
      // gentle lateral bow
      const bump = Math.sin(Math.PI * tau) * s.curve.amp;
      bx += s.curve.ax * bump;
      by += s.curve.ay * bump;
    }
    const tr = this._tremor(now);
    bx += tr.x;
    by += tr.y;
    // Tracking noise that grows with speed (never perfectly smooth).
    const vj =
      30 * tau * tau - 60 * tau * tau * tau + 30 * tau * tau * tau * tau;
    const speed = (Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) / s.T) * vj; // px/ms
    const nA = Math.min(1.6, speed * this.p.moveNoiseFrac);
    bx += (this._rng() * 2 - 1) * nA;
    by += (this._rng() * 2 - 1) * nA;
    bx = _clamp(bx, 0.5, this._cw - 0.5);
    by = _clamp(by, 0.5, this._chh - 0.5);
    this._applyMove(bx - cur.x, by - cur.y);

    // Click on the fly: easy targets sometimes get clicked mid-deceleration.
    if (this._flyPlanned && tau > 0.7 && this._inBox({ x: bx, y: by }, 1)) {
      this._doClick(now);
    }
  }

  /* -------------------------------------------------------- planning */

  _planAcquisition(now, cur) {
    const p = this.p;
    this._aim = this._drawAim();
    const dx = this._aim.x - cur.x,
      dy = this._aim.y - cur.y;
    const D = Math.hypot(dx, dy);
    if (D < 0.5) {
      this._enterDwell(now, cur);
      return;
    } // already on it
    const ux = dx / D,
      uy = dy / D;

    // Fitts' law: ID computed against the target extent along the approach axis.
    const Wdir = Math.max(
      2,
      (Math.abs(dx) * this._box.w + Math.abs(dy) * this._box.h) / D,
    );
    const ID = Math.log2(D / Wdir + 1);
    let T1 =
      (this._g(p.fittsA, p.fittsAVar) + this._g(p.fittsB, p.fittsBVar) * ID) *
      this._tempo;
    if (this._trialCount <= p.warmupTrials) T1 *= p.warmupSlowdown;
    T1 = _clamp(T1, 90, 1500);

    // Ballistic endpoint: usually a little short, sometimes a little past.
    const miss = this._rng() < p.missChance && D > 40;
    this._missPlanned = miss;
    let P1;
    if (miss) {
      const far = this._exitDist(cur, ux, uy); // distance to the far edge of the box
      if (far > 0 && far < D + 20) {
        P1 = this._ptOn(cur, ux, uy, far + this._u(1.5, 5)); // just past the edge
      } else {
        this._missPlanned = false;
        P1 = this._endpoint(cur, ux, uy, D);
      }
    } else {
      P1 = this._endpoint(cur, ux, uy, D);
    }

    const fly =
      !this._missPlanned &&
      D <= 160 &&
      this._inBox(P1, 1) &&
      this._rng() < p.flyChance;
    this._flyPlanned = fly;

    if (!miss && !fly && D > 70 && this._rng() < p.hesitateChance) {
      // Mid-movement hesitation: stop part-way, pause, resume.
      const f = this._u(0.3, 0.6);
      const Ph = {
        x: cur.x + (P1.x - cur.x) * f,
        y: cur.y + (P1.y - cur.y) * f,
      };
      this._steps = [
        this._mkMove(cur, Ph, T1 * f * this._u(1.05, 1.35), true),
        { kind: "pause", dur: this._u(90, 320) },
        this._mkMove(Ph, P1, T1 * (1 - f) * this._u(1.15, 1.6), true),
      ];
    } else {
      this._steps = [this._mkMove(cur, P1, T1, true)];
    }
    this._step = null;
    this._corrCount = 0;
    this._st = "move";
  }

  _onArrived(now, cur) {
    if (this._missPlanned) {
      this._missPlanned = false;
      this._doClick(now); // expected to miss just past the edge
      return;
    }
    if (!this._flyPlanned) {
      const rd = Math.hypot(this._aim.x - cur.x, this._aim.y - cur.y);
      if (rd > 1 && this._corrCount < 3) {
        // corrective submovement
        this._corrCount++;
        const Tc = _clamp(
          (70 + rd * 2.2) * this._u(0.9, 1.35) * this._tempo,
          60,
          300,
        );
        this._steps = [this._mkMove(cur, this._aim, Tc, false)];
        this._step = null;
        this._st = "move";
        return;
      }
    }
    this._enterDwell(now, cur);
  }

  _enterDwell(now, cur) {
    this._flyPlanned = false;
    this._anchor = this._clampPt(cur);
    this._st = "dwell";
    this._stUntil =
      now + _clamp(this._g(this.p.dwellMean, this.p.dwellSd), 15, 400);
  }

  _doClick(now) {
    const raw = this.h.click();
    const ok = raw !== false; // only an explicit false counts as a miss
    this._flyPlanned = false;
    if (ok) {
      this._clickFails = 0;
      this._st = "postclick";
      this._stUntil = now + 170; // if no teleport follows, recover as a miss
      this._anchor = null;
    } else {
      this._clickFails++;
      this._missPlanned = false;
      this._st = "surprise";
      this._stUntil =
        now + _clamp(this._u(90, 260) + this._clickFails * 60, 90, 1500);
      this._anchor = null;
    }
  }

  /* ------------------------------------------------------- geometry */

  _drawAim() {
    const b = this._box,
      p = this.p;
    const mx = Math.min(p.aimMargin, b.w * 0.25);
    const my = Math.min(p.aimMargin, b.h * 0.25);
    const cx = b.x + b.w / 2 + this._biasX * b.w;
    const cy = b.y + b.h / 2 + this._biasY * b.h;
    const sx = Math.max(0.6, p.aimSigmaFrac * b.w);
    const sy = Math.max(0.6, p.aimSigmaFrac * b.h);
    return {
      x: _clamp(this._g(cx, sx), b.x + mx, b.x + b.w - mx),
      y: _clamp(this._g(cy, sy), b.y + my, b.y + b.h - my),
    };
  }

  _boxCenter() {
    const b = this._box;
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  _inBox(pt, m) {
    const b = this._box;
    const mx = Math.min(m, b.w * 0.25);
    const my = Math.min(m, b.h * 0.25);
    return (
      pt.x >= b.x + mx &&
      pt.x <= b.x + b.w - mx &&
      pt.y >= b.y + my &&
      pt.y <= b.y + b.h - my
    );
  }

  _endpoint(cur, ux, uy, D) {
    const p = this.p;
    const errFrac = _clamp(
      this._g(p.endErrMean, p.endErrSd),
      p.endErrMin,
      p.endErrMax,
    );
    const along = D * (1 - errFrac);
    const lat = _clamp(
      this._g(0, p.lateralSd * D),
      -p.lateralMax * D,
      p.lateralMax * D,
    );
    return {
      x: cur.x + ux * along - uy * lat,
      y: cur.y + uy * along + ux * lat,
    };
  }

  _ptOn(cur, ux, uy, d) {
    return { x: cur.x + ux * d, y: cur.y + uy * d };
  }

  // Distance from `cur` along direction (ux,uy) to the far edge of the box (slab test).
  _exitDist(cur, ux, uy) {
    const b = this._box;
    let t0x = (b.x - cur.x) / ux,
      t1x = (b.x + b.w - cur.x) / ux;
    if (t0x > t1x) {
      const q = t0x;
      t0x = t1x;
      t1x = q;
    }
    let t0y = (b.y - cur.y) / uy,
      t1y = (b.y + b.h - cur.y) / uy;
    if (t0y > t1y) {
      const q = t0y;
      t0y = t1y;
      t1y = q;
    }
    const tEnter = Math.max(t0x, t0y);
    const tExit = Math.min(t1x, t1y);
    if (!(tExit >= 0) || tEnter > tExit) return -1;
    return tExit;
  }

  _mkMove(p0, p1, T, curved) {
    const step = {
      kind: "move",
      p0: { x: p0.x, y: p0.y },
      p1: { x: p1.x, y: p1.y },
      T: _clamp(T, 60, 1600),
      t0: 0,
    };
    const dx = p1.x - p0.x,
      dy = p1.y - p0.y;
    const d = Math.hypot(dx, dy);
    if (curved && d > 8) {
      step.curve = {
        ax: -dy / d,
        ay: dx / d,
        amp: this._u(-this.p.curveMaxFrac, this.p.curveMaxFrac) * d,
      };
    }
    return step;
  }

  /* -------------------------------------------------------- motion */

  _tremor(now) {
    const t = now * 0.001,
      p = this.p;
    const m1 = Math.sin(6.2831853 * this._fSwayX * t + this._ph[0]) * p.swayAmp;
    const m2 = Math.sin(6.2831853 * this._fSwayY * t + this._ph[1]) * p.swayAmp;
    const t1 =
      Math.sin(6.2831853 * this._fTrem * t + this._ph[2]) * p.tremorAmp;
    const t2 =
      Math.sin(6.2831853 * this._fTrem * 1.083 * t + this._ph[3]) * p.tremorAmp;
    return { x: m1 + t1, y: m2 + t2 };
  }

  // Hold around the anchor with tremor; returns the point we settled at.
  _restAt(now, cur) {
    const tr = this._tremor(now);
    const x = _clamp(this._anchor.x + tr.x, 0.5, this._cw - 0.5);
    const y = _clamp(this._anchor.y + tr.y, 0.5, this._chh - 0.5);
    this._applyMove(x - cur.x, y - cur.y);
    return { x: x, y: y };
  }

  _applyMove(dx, dy) {
    if (!isFinite(dx) || !isFinite(dy)) return;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return;
    this.h.move(dx, dy);
  }

  _clampPt(pt) {
    return {
      x: _clamp(pt.x, 0.5, this._cw - 0.5),
      y: _clamp(pt.y, 0.5, this._chh - 0.5),
    };
  }
}

// Works as a plain <script> (global Bot) or via require() in Node-based tooling.
if (typeof module !== "undefined" && module.exports) module.exports = GlmBot;

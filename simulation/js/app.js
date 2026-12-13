/* Black Hole Merger Simulation — application core */
(function () {
  'use strict';
  const NS = (window.BH = window.BH || {});
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const damp = (cur, tgt, rate, dt) => cur + (tgt - cur) * (1 - Math.exp(-rate * dt));

  class Camera {
    constructor() {
      this.yaw = 0.72;
      this.pitch = 0.34;
      this.dist = 19.5;
      this.wantYaw = 0.72;
      this.wantPitch = 0.34;
      this.wantDist = 19.5;
      this.fov = 40 * Math.PI / 180;
      this.wantFov = this.fov;
      this.follow = 'com';
      this.target = [0, 0, 0];
      this.wantTarget = [0, 0, 0];
      this.pos = [0, 0, 20];
      this.fwd = [0, 0, -1];
      this.right = [1, 0, 0];
      this.up = [0, 1, 0];
      this.tanHalfFov = Math.tan(this.fov / 2);
      this.autoOrbit = true;
      this.pauseAutoUntil = 0;
      this.shake = 0;
      this.t = 0;
    }

    preset(p, instant) {
      if (!p) return;
      if (p.yaw !== undefined) this.wantYaw = p.yaw;
      if (p.pitch !== undefined) this.wantPitch = p.pitch;
      if (p.dist !== undefined) this.wantDist = p.dist;
      if (p.fov !== undefined) this.wantFov = p.fov * Math.PI / 180;
      if (p.follow !== undefined) this.follow = p.follow;
      if (instant) {
        this.yaw = this.wantYaw; this.pitch = this.wantPitch;
        this.dist = this.wantDist; this.fov = this.wantFov;
      }
    }

    orbit(dx, dy) {
      this.wantYaw -= dx * 0.0062;
      this.wantPitch = clamp(this.wantPitch + dy * 0.005, -0.04, 1.38);
      this.pauseAutoUntil = performance.now() + 9000;
    }
    zoom(delta) {
      this.wantDist = clamp(this.wantDist * Math.exp(delta * 0.0011), 5.5, 46);
    }

    update(dt, binary, now) {
      this.t += dt;
      const auto = this.autoOrbit && now > this.pauseAutoUntil;
      if (auto) this.wantYaw += dt * 0.021;
      if (this.follow === 'bh1' && binary.state === 'inspiral') {
        const pos = binary.positions();
        this.wantTarget = [pos.p1x, 0, pos.p1z];
      } else {
        this.wantTarget = [0, 0, 0];
      }
      this.yaw = damp(this.yaw, this.wantYaw, 6.0, dt);
      this.pitch = damp(this.pitch, this.wantPitch, 6.0, dt);
      this.dist = damp(this.dist, this.wantDist, 3.6, dt);
      this.fov = damp(this.fov, this.wantFov, 4.0, dt);
      for (let i = 0; i < 3; i++) this.target[i] = damp(this.target[i], this.wantTarget[i], 5.0, dt);

      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      let px = this.target[0] + this.dist * cp * Math.sin(this.yaw);
      let py = this.target[1] + this.dist * sp;
      let pz = this.target[2] + this.dist * cp * Math.cos(this.yaw);
      // screen shake at merger
      if (this.shake > 0.0005) {
        const q = this.shake;
        px += Math.sin(this.t * 51.3) * q * 0.35;
        py += Math.cos(this.t * 43.7) * q * 0.24;
        pz += Math.sin(this.t * 37.1) * q * 0.22;
      }
      this.pos = [px, py, pz];
      let fx = this.target[0] - px, fy = this.target[1] - py, fz = this.target[2] - pz;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl; fy /= fl; fz /= fl;
      this.fwd = [fx, fy, fz];
      let rx = -fz, ry = 0, rz = fx;
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; rz /= rl;
      this.right = [rx, 0, rz];
      // up = cross(right, fwd)
      const ux = this.right[1] * fz - this.right[2] * fy;
      const uy = this.right[2] * fx - this.right[0] * fz;
      const uz = this.right[0] * fy - this.right[1] * fx;
      this.up = [ux, uy, uz];
      this.tanHalfFov = Math.tan(this.fov / 2);
    }

    project(world, w, h) {
      const dx = world[0] - this.pos[0], dy = world[1] - this.pos[1], dz = world[2] - this.pos[2];
      const z = dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2];
      if (z <= 0.12) return null;
      const x = (dx * this.right[0] + dy * this.right[1] + dz * this.right[2]) / (z * this.tanHalfFov * (w / h));
      const y = (dx * this.up[0] + dy * this.up[1] + dz * this.up[2]) / (z * this.tanHalfFov);
      return { x: (x * 0.5 + 0.5) * w, y: (0.5 - y * 0.5) * h, z };
    }

    // screen radius in px of a sphere of world radius R at world position P
    screenRadius(P, R, w, h) {
      const dx = P[0] - this.pos[0], dy = P[1] - this.pos[1], dz = P[2] - this.pos[2];
      const d = Math.hypot(dx, dy, dz);
      if (d <= R) return Math.max(w, h);
      const ang = Math.asin(clamp(R / d, 0, 1));
      return Math.tan(ang) / this.tanHalfFov * (h / 2);
    }
  }

  class App {
    constructor() {
      this.canvas = document.getElementById('view');
      this.params = new URLSearchParams(location.search);
      this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const q = this.params.has('q') ? parseFloat(this.params.get('q')) : 1.24;
      this.binary = new NS.Binary({ q: clamp(q, 1, 4) });
      this.camera = new Camera();
      this.renderer = null;
      this.paused = this.reducedMotion;
      this.prevState = 'inspiral';
      this.flash = 0;
      this.shake = 0;
      this.tourActive = false;
      this.tourChapter = 0;
      this.startTime = performance.now();
      this.lastFrame = this.startTime;
      this.frameTimes = [];
      this.quality = 'auto';
      this.desiredScale = 0.60;
      this.maxSteps = 150;
      this.stepK = 1.0;
      this.measuredFps = 60;
      this.lastQualityCheck = 0;
      this.uiHidden = false;
      this.lensingTarget = 1;
      this.lensing = 1;
      this.ripples = false;
      this.autoOrbit = !this.reducedMotion;
      this.camera.autoOrbit = this.autoOrbit;
      this.lensingFade = 1;
      this.tourHint = '';
      this.ready = false;
      this.frames = 0;
      this.once = false;
      this.hud = new NS.Hud(this);
      this.bindCoreEvents();
      setTimeout(() => this.start(), 80);
    }

    async start() {
      try {
        this.renderer = new NS.Renderer(this.canvas);
      } catch (err) {
        console.error(err);
        this.showError('WebGL2 could not start: ' + err.message + '. Try Chromium or Firefox with hardware acceleration enabled.');
        return;
      }

      // URL overrides
      if (this.params.has('scale')) this.desiredScale = clamp(parseFloat(this.params.get('scale')), 0.3, 1.0);
      if (this.params.has('steps')) this.maxSteps = clamp(parseInt(this.params.get('steps'), 10), 40, 260);
      if (this.params.get('quality')) {
        this.quality = this.params.get('quality');
        if (this.quality === 'high') { this.desiredScale = 0.82; this.maxSteps = 190; }
        if (this.quality === 'balanced') { this.desiredScale = 0.62; this.maxSteps = 120; }
      }
      if (this.params.get('fixed') === '1') this.quality = 'fixed';
      if (this.params.has('lensing')) {
        this.lensing = this.params.get('lensing') === '0' ? 0 : 1;
        this.lensingTarget = this.lensing;
      }
      if (this.params.get('ui') === '0') this.hud.toggleUI(true);
      if (this.params.get('tour') === '0') this.hud.hideTour();
      if (this.params.has('t')) {
        this.fastForward(parseFloat(this.params.get('t')));
      }
      if (this.params.has('chapter')) {
        const ch = clamp(parseInt(this.params.get('chapter'), 10), 0, 6);
        this.hud.gotoChapter(ch, false);
      }
      if (this.params.get('at') === 'analysis-band') {
        this.seek(this.binary.timeAtFrequency(NS.AnalysisBand[0]));
      }
      if (this.params.get('still') === '1' || this.params.get('paused') === '1') {
        this.setPaused(true);
      }
      this.once = this.params.get('once') === '1';

      this.resize();
      this.hud.afterInit();
      this.camera.update(0.016, this.binary, performance.now());

      // first render
      this.renderFrame(0.016);
      document.getElementById('loading').classList.add('done');
      setTimeout(() => document.getElementById('loading').style.display = 'none', 900);
      this.ready = true;
      requestAnimationFrame((t) => this.loop(t));
    }

    showError(msg) {
      const el = document.getElementById('error');
      el.textContent = msg + ' ';
      const link = document.createElement('a');
      link.href = 'gw150914.html';
      link.textContent = 'Explore the GW150914 data';
      el.append(link);
      el.classList.remove('hidden');
      document.getElementById('loading').classList.add('done');
    }

    fastForward(seconds) {
      if (Number.isFinite(seconds) && seconds > 0) this.binary.step(Math.min(240, seconds));
      // settle the camera to the current chapter preset
      this.camera.update(0.2, this.binary, performance.now());
      this.camera.update(0.2, this.binary, performance.now());
    }

    bindCoreEvents() {
      const c = this.canvas;
      let dragging = false, lx = 0, ly = 0, pointers = new Map(), pinchDist = 0;
      c.addEventListener('pointerdown', (e) => {
        c.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        dragging = true; lx = e.clientX; ly = e.clientY;
        c.classList.add('dragging');
        this.hud.hideHint();
        if (pointers.size === 2) {
          const pts = [...pointers.values()];
          pinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
        }
      });
      c.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
        if (pointers.size === 2) {
          const pts = [...pointers.values()];
          const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
          if (pinchDist > 0) this.camera.zoom((pinchDist - d) * 3.2);
          pinchDist = d;
          return;
        }
        if (!dragging) return;
        const dx = e.clientX - lx, dy = e.clientY - ly;
        lx = e.clientX; ly = e.clientY;
        this.camera.orbit(dx, dy);
      });
      const up = (e) => {
        pointers.delete(e.pointerId);
        if (pointers.size === 0) { dragging = false; c.classList.remove('dragging'); }
        pinchDist = 0;
      };
      c.addEventListener('pointerup', up);
      c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.camera.zoom(e.deltaY * 0.85);
        this.hud.hideHint();
      }, { passive: false });
      c.addEventListener('dblclick', () => this.hud.toggleUI());

      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { this.lastFrame = performance.now(); this.frameTimes.length = 0; }
      });

      window.addEventListener('keydown', (e) => {
        if (document.getElementById('modal').open) return;
        if (e.key === 'Escape') {
          this.hud.closePanel();
          return;
        }
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
            e.target?.closest('input, textarea, select, [contenteditable]')) return;
        const k = e.key.toLowerCase();
        if (k === ' ' && !e.target?.closest('button, a')) { e.preventDefault(); this.togglePlayback(); }
        else if (k === 'r') this.restart();
        else if (k === 'l') this.hud.toggleLabels();
        else if (k === 'h') this.hud.toggleUI();
        else if (k === 'g') this.hud.toggleTour();
        else if (k === 'c') this.hud.togglePanel();
        else if (k === 'm') this.hud.toggleSound();
        else if (k === 'arrowright' && this.tourActive) this.hud.gotoChapter((this.tourChapter + 1) % 7);
        else if (k === 'arrowleft' && this.tourActive) this.hud.gotoChapter((this.tourChapter + 6) % 7);
      });
    }

    resize() {
      if (!this.renderer) return;
      const w = window.innerWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.renderer.setViewportSize(w, h, dpr, this.desiredScale);
      this.hud.resize();
    }

    setPaused(v) {
      this.paused = v;
      this.hud.onPaused(v);
    }
    togglePlayback() {
      if (this.paused && this.binary.state === 'final') this.restart();
      this.setPaused(!this.paused);
    }
    seek(time) {
      this.setPaused(true);
      this.binary.seek(time);
      this.prevState = this.binary.state;
      this.flash = 0;
      this.shake = 0;
      this.camera.shake = 0;
      this.hud.onSeek();
    }
    restart() {
      this.binary.reset();
      this.prevState = 'inspiral';
      this.flash = 0; this.shake = 0;
      this.camera.shake = 0;
      this.hud.onRestart();
    }
    setLensing(on) {
      this.lensingTarget = on ? 1 : 0;
    }
    setMassRatio(q) {
      this.binary.q = clamp(parseFloat(q), 1, 4);
      this.restart();
    }
    setQuality(mode) {
      this.quality = mode;
      if (mode === 'high') { this.desiredScale = Math.max(0.68, this.desiredScale); this.maxSteps = 180; this.stepK = 1.0; }
      else if (mode === 'balanced') { this.desiredScale = 0.5; this.maxSteps = 130; this.stepK = 1.05; }
      else { this.desiredScale = 0.6; this.maxSteps = 150; this.stepK = 1.0; }
      this.frameTimes.length = 0;
    }
    toggleRipples() { this.ripples = !this.ripples; }
    toggleAutoOrbit() {
      this.autoOrbit = !this.autoOrbit;
      this.camera.autoOrbit = this.autoOrbit;
    }

    loop(now) {
      const rawDt = (now - this.lastFrame) / 1000;
      this.lastFrame = now;
      const dt = clamp(rawDt || 0.016, 0.001, 0.05);
      this.frameTimes.push(Math.min(0.2, rawDt || 0.016));
      if (this.frameTimes.length > 90) this.frameTimes.shift();

      if (!this.paused) {
        this.binary.step(dt);
        if (this.binary.state === 'final') this.setPaused(true);
      }
      // merger state transition effects
      if (this.prevState === 'inspiral' && this.binary.state !== 'inspiral') {
        this.flash = this.reducedMotion ? 0 : 1.0;
        this.shake = this.reducedMotion ? 0 : 0.55;
        this.hud.onMerger();
        this.camera.wantDist = Math.max(this.camera.wantDist, 23);
      }
      this.prevState = this.binary.state;
      this.flash *= Math.exp(-dt * 3.4);
      this.shake *= Math.exp(-dt * 2.6);
      this.camera.shake = this.shake;
      this.camera.autoOrbit = this.autoOrbit;
      this.hud.update(dt, now);
      this.camera.update(dt, this.binary, now);

      // adaptive resolution
      if (now - this.lastQualityCheck > 1300 && this.frameTimes.length > 20) {
        this.lastQualityCheck = now;
        const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
        this.measuredFps = 1 / avg;
        if (this.quality === 'auto') {
          if (avg > 0.0178 && this.desiredScale > 0.40) {
            this.desiredScale = Math.max(0.40, this.desiredScale - 0.045);
          }
        }
      }

      this.lensingFade = damp(this.lensingFade, this.lensingTarget, 5.0, dt);
      this.renderFrame(dt);
      this.hud.updateAfter(now);
      this.frames++;
      if (!this.ready) this.ready = true;
      if (this.once && this.frames >= 4) return;
      requestAnimationFrame((t) => this.loop(t));
    }

    renderFrame(dt) {
      if (!this.renderer) return;
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setViewportSize(w, h, Math.min(window.devicePixelRatio || 1, 1.5), this.desiredScale);
      const b = this.binary;
      const pos = b.positions();
      let p1, p2, rs1, rs2, d1, d2, remActive = 0, remRs = 0;
      let remDisk = [1, 2, 0, 0];
      const A = b.A;
      const fade = smoothstep(1.8, 4.4, A);
      const diskGain = 0.62;
      if (b.state === 'inspiral') {
        p1 = [pos.p1x, 0, pos.p1z];
        p2 = [pos.p2x, 0, pos.p2z];
        rs1 = b.rs1; rs2 = b.rs2;
        const rout1 = Math.min(6.6 * b.rs1, 0.44 * A);
        const rout2 = Math.min(6.6 * b.rs2, 0.44 * A);
        const op1 = rout1 > 3.05 * b.rs1 ? 0.93 * fade : 0.0;
        const op2 = rout2 > 3.05 * b.rs2 ? 0.93 * fade : 0.0;
        d1 = [3.0 * b.rs1, Math.max(3.1 * b.rs1, rout1), op1, diskGain];
        d2 = [3.0 * b.rs2, Math.max(3.1 * b.rs2, rout2), op2, diskGain];
      } else {
        const bl = b.blend;
        const shrink = 1 - bl;
        p1 = [b.mergeP1[0] * shrink, 0, b.mergeP1[2] * shrink];
        p2 = [b.mergeP2[0] * shrink, 0, b.mergeP2[2] * shrink];
        rs1 = b.rs1 * shrink;
        rs2 = b.rs2 * shrink;
        const A0 = b.mergeA;
        d1 = [3.0 * b.rs1, 6.0 * b.rs1, 0.85 * shrink, diskGain];
        d2 = [3.0 * b.rs2, 6.0 * b.rs2, 0.85 * shrink, diskGain];
        remActive = bl > 0.02 ? 1 : 0;
        remRs = b.finalRsFrac * smoothstep(0.02, 0.62, bl);
        const rAct = Math.max(0.001, remRs);
        remDisk = [3.0 * rAct, 8.2 * rAct, 0.94 * smoothstep(0.22, 0.9, bl), 0.75];
      }
      const nowSec = b.tVis;
      const p = {
        cam: {
          pos: this.camera.pos,
          fwd: this.camera.fwd,
          right: this.camera.right,
          up: this.camera.up,
          tanHalfFov: this.camera.tanHalfFov
        },
        bh: { p1, p2, rs1, rs2, disk1: d1, disk2: d2, remActive, remRs, remDisk, remPos: [0, 0, 0] },
        time: nowSec,
        lensing: this.lensingFade,
        maxSteps: this.maxSteps,
        stepK: this.stepK,
        diskSpin: 1.0,
        gw: this.ripples ? 0.55 : 0.0,
        gwPhase: nowSec * 3.1,
        exposure: 0.98,
        bloom: 0.6,
        flash: this.flash * this.flash,
        vignette: 0.34
      };
      // post-merger remnant disk yields a larger frame; let the camera adapt slowly
      this.renderer.render(p);
    }
  }

  NS.Camera = Camera;
  window.addEventListener('DOMContentLoaded', () => {
    try {
      window.BHApp = new App();
    } catch (e) {
      console.error(e);
      const el = document.getElementById('error');
      if (el) { el.textContent = String(e.message || e); el.classList.remove('hidden'); }
    }
  });
})();

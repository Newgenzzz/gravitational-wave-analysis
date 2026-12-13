/* Black Hole Merger Simulation — HUD, guided tour, controls, sonification */
(function () {
  'use strict';
  const NS = (window.BH = window.BH || {});
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  const CHAPTERS = [
    {
      kicker: 'THE BINARY',
      title: 'A dance written in gravity',
      body: 'Two black holes — <b>{{m1}}</b> and <b>{{m2}}</b> times the mass of the Sun — circle a common centre, bound to each other by their own curved spacetime. The dark disc is a <em>shadow</em>. The bright accretion disc illustrates how gravity bends light.',
      hint: 'The default masses are inspired by GW150914. The animation is slowed for viewing.',
      cam: { yaw: 0.72, pitch: 0.34, dist: 19.5, fov: 40, follow: 'com' },
      labels: 'general', orbit: false, ripples: false
    },
    {
      kicker: 'BENT LIGHT',
      title: 'The shadow is larger than the hole',
      body: 'Mass tells light how to bend. Rays passing close to a black hole curve toward it; rays near the <em>photon sphere</em> at 1.5 Rₛ can loop around it. The shadow appears about <b>2.6× the horizon radius</b>, and the thin bright rim is the far side of the disc, lensed into view.',
      hint: 'Switch Lensing off in Controls to see the difference gravity makes.',
      cam: { yaw: 0.55, pitch: 0.2, dist: 9.6, fov: 36, follow: 'bh1' },
      labels: 'lensing', orbit: false, ripples: false
    },
    {
      kicker: 'ACCRETION DISC',
      title: 'A hot, fast, lopsided ring',
      body: 'Infalling gas settles into a disc and heats up. Near the hole it orbits at a sizeable fraction of light speed. <em>Relativistic beaming</em> makes the side moving toward us brighter and bluer; the other side is dimmer and redder. The illustrative inner edge uses the innermost stable circular orbit of an isolated, nonspinning hole.',
      hint: 'The approaching side is the brighter limb. The disc ends at 3 Rₛ.',
      cam: { yaw: 0.5, pitch: 0.56, dist: 9.5, fov: 38, follow: 'bh1' },
      labels: 'disk', orbit: false, ripples: false
    },
    {
      kicker: 'GRAVITATIONAL WAVES',
      title: 'Spacetime itself is ringing',
      body: 'An accelerating binary has a changing <em>quadrupole moment</em>. That ripples outward at the speed of light as gravitational waves: not waves in gas or dust, but stretching and squeezing of space. They oscillate at <b>twice the orbital frequency</b>.',
      hint: 'The faint blue sheets are an artistic illustration of outward-propagating waves.',
      cam: { yaw: 0.7, pitch: 0.62, dist: 23, fov: 42, follow: 'com' },
      labels: 'none', orbit: false, ripples: true
    },
    {
      kicker: 'THE CHIRP',
      title: 'It gets faster, and louder',
      body: 'The waves carry away energy and angular momentum, so the orbit shrinks. A tighter orbit means a higher frequency and a stronger wave — the frequency and amplitude climb together. This rising frequency is the <em>chirp</em>. The GW150914 data page shows how the project looks for a transient in the measured detector strain.',
      hint: 'Select 35 Hz below the plot to see where the model enters the analysis band.',
      cam: { yaw: 0.62, pitch: 0.27, dist: 17.5, fov: 38, follow: 'com' },
      labels: 'none', orbit: false, ripples: true
    },
    {
      kicker: 'INSPIRAL CUTOFF',
      title: 'Where the inspiral model ends',
      body: 'In a real merger a common horizon forms. Here, the extrapolated inspiral ends at a chosen separation, and the animation blends into an illustrative remnant.',
      hint: 'The remnant is born ringing, then settles.',
      cam: { yaw: 0.46, pitch: 0.2, dist: 14.5, fov: 36, follow: 'com' },
      labels: 'none', orbit: false, ripples: true
    },
    {
      kicker: 'RINGDOWN',
      title: 'A bell struck once',
      body: 'A disturbed remnant can ring in <em>quasinormal modes</em> as it settles. The model illustrates this with one damped sinusoid and an estimated remnant mass of <b>{{mfinal}} M☉</b>.',
      hint: 'Replay to watch the whole story from the beginning.',
      cam: { yaw: 0.7, pitch: 0.32, dist: 26, fov: 42, follow: 'com' },
      labels: 'remnant', orbit: false, ripples: false
    }
  ];

  class Sound {
    constructor() {
      this.enabled = false;
      this.ctx = null;
      this.master = null;
      this.osc1 = null;
      this.osc2 = null;
      this.gain1 = null;
      this.gain2 = null;
      this.audible = false;
      this.accent = null;
      this.comp = null;
    }
    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = this.ctx = new AC();
      const master = this.master = ctx.createGain();
      master.gain.value = 0;
      const comp = this.comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 5;
      comp.attack.value = 0.01; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ctx.destination);
      const g1 = this.gain1 = ctx.createGain(); g1.gain.value = 0.22;
      const g2 = this.gain2 = ctx.createGain(); g2.gain.value = 0.07;
      const o1 = this.osc1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 70;
      const o2 = this.osc2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 140;
      o1.connect(g1); g1.connect(master);
      o2.connect(g2); g2.connect(master);
      o1.start(); o2.start();
      return true;
    }
    setEnabled(v) {
      this.enabled = v && this.ensure();
      if (!this.enabled) {
        this.setAudible(false);
        return !v;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    fade(param, value, duration) {
      const t = this.ctx.currentTime;
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(t);
      } else {
        const current = param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(current, t);
      }
      param.linearRampToValueAtTime(value, t + duration);
    }
    setAudible(audible) {
      if (this.audible === audible) return;
      this.audible = audible;
      this.fade(this.master.gain, audible ? 0.11 : 0, 0.06);
      if (!audible) this.stopAccent();
    }
    stopAccent() {
      if (!this.accent) return;
      const { oscillator, gain } = this.accent;
      this.accent = null;
      this.fade(gain.gain, 0, 0.04);
      oscillator.stop(this.ctx.currentTime + 0.045);
    }
    update(b, paused) {
      if (!this.enabled) return;
      const active = !paused && b.state !== 'final';
      this.setAudible(active);
      if (!active) return;

      const t = this.ctx.currentTime;
      const inspiral = b.state === 'inspiral';
      const frequency = inspiral ? b.freqGWAt(b.a) : b.fRingPhys;
      const env = inspiral ? b.af / b.a / b.normalization : b.ringAmp;
      // Two octaves up keeps the low-frequency chirp audible and preserves its pitch ratios.
      const f = frequency * 4;
      this.osc1.frequency.setTargetAtTime(f, t, 0.09);
      this.osc2.frequency.setTargetAtTime(f * 1.5, t, 0.09);
      this.gain1.gain.setTargetAtTime(inspiral ? 0.12 + 0.38 * env : 0.5 * env, t, 0.08);
      this.gain2.gain.setTargetAtTime(inspiral ? 0.07 : 0.07 * env, t, 0.08);
    }
    merger() {
      if (!this.audible) return;
      this.stopAccent();
      const ctx = this.ctx, t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine';
      const g = ctx.createGain();
      o.frequency.setValueAtTime(64, t);
      o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(g); g.connect(this.master);
      const accent = this.accent = { oscillator: o, gain: g };
      o.onended = () => {
        o.disconnect();
        g.disconnect();
        if (this.accent === accent) this.accent = null;
      };
      o.start(t); o.stop(t + 1.2);
    }
  }

  class Hud {
    constructor(app) {
      this.app = app;
      this.$ = id => document.getElementById(id);
      this.tourVisible = false;
      this.tourChapter = 0;
      this.labelsOn = true;
      this.showOrbitUser = false;
      this.sound = null;
      this.mode = 'general';
      this.lastHud = 0;
      this.hintTimer = 0;
      this.mergedTimer = 0;

      this.overlay = new NS.Overlay(app);
      this.wave = new NS.WaveView(app);
      this.buildDots();
      this.bind();
      this.gotoChapter(0, false);
      this.hideTour();
      this.onPaused(this.app.paused);
      this.$('tAuto').checked = this.app.autoOrbit;
      this.onRestart();
      this.syncQuality();
    }

    /* ---------- wiring ---------- */
    bind() {
      const $ = this.$;
      $('btnTour').addEventListener('click', () => this.toggleTour());
      $('btnLabels').addEventListener('click', () => this.toggleLabels());
      $('btnSound').addEventListener('click', () => this.toggleSound());
      $('btnPanel').addEventListener('click', () => this.togglePanel());
      $('panelClose').addEventListener('click', () => this.closePanel());
      $('btnPlay').addEventListener('click', () => this.app.togglePlayback());
      $('btnRestart').addEventListener('click', () => this.app.restart());
      $('btnWavePlay').addEventListener('click', () => this.app.togglePlayback());
      $('timeline').addEventListener('input', (event) => {
        const slider = event.target;
        this.app.seek(this.app.binary.duration * slider.valueAsNumber / Number(slider.max));
      });
      $('btnFrequency').addEventListener('click', () => this.setPlot('frequency'));
      $('btnStrain').addEventListener('click', () => this.setPlot('strain'));
      $('btnBandStart').addEventListener('click', () => {
        this.setPlot('frequency');
        this.app.seek(this.app.binary.timeAtFrequency(NS.AnalysisBand[0]));
      });
      $('btnStrongField').addEventListener('click', () => {
        const binary = this.app.binary;
        this.setPlot('frequency');
        this.app.seek(binary.tMergePhys - binary.timeToMerge(binary.strongFieldA * binary.RsTot));
      });
      $('btnRingdown').addEventListener('click', () => {
        this.setPlot('strain');
        this.app.seek(this.app.binary.tMergePhys);
      });
      $('btnDefaultMass').addEventListener('click', () => this.app.setMassRatio(1.24));
      $('btnExport').addEventListener('click', () => {
        const b = this.app.binary;
        const url = URL.createObjectURL(new Blob([b.exportCSV()], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'synthetic-inspiral-q' + b.q + '.csv';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      $('tourPrev').addEventListener('click', () => this.gotoChapter((this.tourChapter + 6) % 7));
      $('tourNext').addEventListener('click', () => {
        if (this.tourChapter === 6) { this.startTour(true, 0); }
        else this.gotoChapter(this.tourChapter + 1);
      });
      $('tour').addEventListener('pointerdown', (e) => e.stopPropagation());

      const speed = $('speed');
      speed.addEventListener('input', () => {
        this.app.binary.speed = parseFloat(speed.value);
        $('speedOut').textContent = parseFloat(speed.value).toFixed(2) + '×';
      });
      const q = $('q');
      q.addEventListener('input', () => {
        const v = parseFloat(q.value);
        $('qOut').textContent = v.toFixed(2);
        this.app.setMassRatio(v);
      });
      $('tLens').addEventListener('change', (e) => {
        this.app.setLensing(e.target.checked);
        this.hint('Lensing ' + (e.target.checked ? 'on' : 'off') + '. Watch the background bend.');
      });
      $('tLabels').addEventListener('change', (e) => this.toggleLabels(e.target.checked));
      $('tRipples').addEventListener('change', (e) => {
        this.app.ripples = e.target.checked;
      });
      $('tOrbit').addEventListener('change', (e) => {
        this.showOrbitUser = e.target.checked;
        this.overlay.setOrbit(e.target.checked);
      });
      $('tAuto').addEventListener('change', (e) => {
        this.app.autoOrbit = e.target.checked;
        this.app.camera.autoOrbit = e.target.checked;
        $('tAuto').checked = this.app.autoOrbit;
      });
      document.querySelectorAll('#quality button').forEach(btn => {
        btn.addEventListener('click', () => {
          const qq = btn.dataset.q;
          this.app.setQuality(qq);
          this.syncQuality();
        });
      });
      $('btnNotes').addEventListener('click', () => this.openModal());
      $('modalClose').addEventListener('click', () => this.closeModal());
      $('modal').addEventListener('click', (e) => { if (e.target === $('modal')) this.closeModal(); });
      $('hint2').addEventListener('click', () => { if (this._replay) this._replay(); });

      this.$('massOut').textContent = this.massLine();
      this.$('speedOut').textContent = '1.00×';
    }

    setPlot(mode) {
      const frequency = mode === 'frequency';
      this.wave.mode = mode;
      this.$('btnFrequency').setAttribute('aria-pressed', String(frequency));
      this.$('btnStrain').setAttribute('aria-pressed', String(!frequency));
      this.$('waveTitle').textContent = frequency ? 'Simulated frequency' : 'Simulated strain';
      this.$('waveUnits').textContent = frequency ? 'Hz · logarithmic scale' : 'Normalized amplitude · dimensionless';
      this.$('wave').setAttribute('aria-label', frequency
        ? 'Simulated inspiral frequency versus physical time, with the 35 to 350 hertz analysis band shaded'
        : 'Normalized simulated strain versus physical time');
      this.$('polar').hidden = frequency;
      this.wave.resize();
      this.updateMetrics();
    }

    massLine() {
      const b = this.app.binary;
      return `${b.m1Msun.toFixed(1)} + ${b.m2Msun.toFixed(1)} M☉ · total ${b.totalMassMsun.toFixed(0)} M☉`;
    }
    updateMassLabel() {
      this.$('massOut').textContent = this.massLine();
      this.$('qOut').textContent = this.app.binary.q.toFixed(2);
      this.$('q').value = this.app.binary.q;
    }

    buildDots() {
      const dots = this.$('tourDots');
      dots.innerHTML = '';
      for (let i = 0; i < 7; i++) {
        const b = document.createElement('button');
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-label', 'Chapter ' + (i + 1));
        b.addEventListener('click', () => this.gotoChapter(i));
        dots.appendChild(b);
      }
    }

    /* ---------- tour ---------- */
    startTour(restart, chapter) {
      if (restart) {
        this.app.restart();
        this.app.setPaused(false);
      }
      this.tourVisible = true;
      this.app.tourActive = true;
      this.$('tour').classList.remove('hidden');
      this.setTourButton(true);
      this.gotoChapter(chapter || 0, !!restart);
      this.hideHint();
      this.hintTimer = 0;
    }
    hideTour() {
      this.tourVisible = false;
      this.app.tourActive = false;
      this.$('tour').classList.add('hidden');
      this.setTourButton(false);
      this.app.camera.follow = 'com';
      this.overlay.setMode('general');
    }
    toggleTour() {
      if (this.tourVisible) this.hideTour();
      else this.startTour(true, 0);
    }
    setTourButton(on) {
      const b = this.$('btnTour');
      b.innerHTML = on ? '<span class="dot"></span><span>Exit tour</span>' : '<span class="dot"></span><span>Guided tour</span>';
      b.classList.toggle('running', on);
    }

    gotoChapter(i, instantCam) {
      i = clamp(i, 0, 6);
      this.tourChapter = i;
      this.app.tourChapter = i;
      const ch = CHAPTERS[i];
      if (!this.tourVisible) {
        this.tourVisible = true;
        this.app.tourActive = true;
        this.$('tour').classList.remove('hidden');
        this.setTourButton(true);
      }
      this.$('tourNum').textContent = String(i + 1).padStart(2, '0') + ' / 07';
      this.$('tourKicker').textContent = ch.kicker;
      this.$('tourTitle').textContent = ch.title;
      this.$('tourBody').innerHTML = this.fmt(ch.body);
      this.mode = ch.labels || 'general';
      this.overlay.setMode(this.mode);
      this.overlay.setOrbit(!!ch.orbit);
      this.app.camera.preset(ch.cam, !!instantCam);
      this.$('tourNext').innerHTML = i === 6 ? 'Replay <span>↺</span>' : 'Next <span>→</span>';
      this.hideHint();
      this.app.ripples = !!ch.ripples;
      this.$('tRipples').checked = this.app.ripples;
      this.$('tOrbit').checked = !!ch.orbit;
      this.showOrbitUser = !!ch.orbit;
      this.$('tourHint').textContent = this.liveHint(ch);
      Array.from(this.$('tourDots').children).forEach((d, j) => d.classList.toggle('on', j === i));
      this.lastHud = 0;
    }

    liveHint(ch) {
      const b = this.app.binary;
      const A = b.A;
      if (b.state !== 'inspiral' && ['THE BINARY', 'THE CHIRP', 'INSPIRAL CUTOFF', 'RINGDOWN'].includes(ch.kicker)) {
        return b.state === 'final' ? 'Final remnant visualization.' : 'Inspiral cutoff reached. Illustrative ringdown.';
      }
      if (ch.kicker === 'THE BINARY') return `separation ${A.toFixed(2)} Rₛ. Drag to orbit, scroll to zoom.`;
      if (ch.kicker === 'BENT LIGHT') return 'Use Approximate lensing in Controls to compare the views.';
      if (ch.kicker === 'ACCRETION DISC') return 'the bright limb is coming toward you.';
      if (ch.kicker === 'GRAVITATIONAL WAVES') return 'the wave sheets are exaggerated and move outward.';
      if (ch.kicker === 'THE CHIRP') return `GW frequency ${b.freqGWAt(b.a).toFixed(0)} Hz · ${this.formatRemaining(b.tRemaining)} to the model cutoff`;
      if (ch.kicker === 'INSPIRAL CUTOFF') return `separation ${A.toFixed(2)} Rₛ · model cutoff at ${b.mergeA.toFixed(2)} Rₛ`;
      if (ch.kicker === 'RINGDOWN') return `ringdown ${b.fRingPhys.toFixed(0)} Hz · decay ${(b.tauPhys * 1000).toFixed(1)} ms`;
      return '';
    }

    fmt(s) {
      const b = this.app.binary;
      return s.replace(/\{\{m1\}\}/g, b.m1Msun.toFixed(0))
              .replace(/\{\{m2\}\}/g, b.m2Msun.toFixed(0))
              .replace(/\{\{mfinal\}\}/g, b.finalMassMsun.toFixed(0));
    }

    formatRemaining(t) {
      if (t > 1) return t.toFixed(2) + ' s';
      if (t > 0.001) return (t * 1000).toFixed(0) + ' ms';
      return (t * 1e6).toFixed(0) + ' µs';
    }

    /* ---------- events from app ---------- */
    onPaused(v) {
      this.$('btnPlay').textContent = v ? 'Play' : 'Pause';
      this.$('btnWavePlay').textContent = v ? 'Play' : 'Pause';
      this.sound?.update(this.app.binary, v);
    }
    onRestart() {
      this.$('hint2').classList.add('hidden');
      this._replay = null;
      clearTimeout(this._mergeHide);
      clearTimeout(this._autoChapter);
      this.sound?.stopAccent();
      this.sound?.update(this.app.binary, this.app.paused);
      this.app.ripples = !!CHAPTERS[this.tourChapter].ripples;
      this.$('tRipples').checked = this.app.ripples;
      this.updateMassLabel();
      if (this.tourVisible) this.$('tourBody').innerHTML = this.fmt(CHAPTERS[this.tourChapter].body);
      this.lastHud = 0;
    }
    onSeek() {
      clearTimeout(this._mergeHide);
      clearTimeout(this._autoChapter);
      this.$('hint2').classList.add('hidden');
      this._replay = null;
      this.sound?.stopAccent();
      this.updateMetrics();
    }
    onMerger() {
      const h = this.$('hint2');
      clearTimeout(this._hintTimer);
      h.disabled = false;
      h.classList.remove('hidden');
      this._replay = () => this.startTour(true, 0);
      const { binary, paused } = this.app;
      this.updateMetrics();
      this.sound?.update(binary, paused);
      if (binary.state === 'ringdown') this.sound?.merger();
      clearTimeout(this._mergeHide);
      this._mergeHide = setTimeout(() => {
        h.classList.add('hidden');
        this._replay = null;
      }, 14000);
      if (this.tourVisible && this.tourChapter === 5) {
        clearTimeout(this._autoChapter);
        this._autoChapter = setTimeout(() => {
          if (this.tourVisible && this.tourChapter === 5) this.gotoChapter(6);
        }, 3200);
      }
    }

    toggleLabels(force) {
      this.labelsOn = typeof force === 'boolean' ? force : !this.labelsOn;
      this.$('btnLabels').setAttribute('aria-pressed', this.labelsOn ? 'true' : 'false');
      this.$('tLabels').checked = this.labelsOn;
      this.overlay.setLabels(this.labelsOn);
    }
    toggleSound() {
      if (!this.sound) this.sound = new Sound();
      const want = !(this.sound.enabled);
      const ok = this.sound.setEnabled(want);
      this.$('btnSound').setAttribute('aria-pressed', want && ok ? 'true' : 'false');
      this.sound.update(this.app.binary, this.app.paused);
      this.hint(!ok ? 'Audio is unavailable.' : want ? 'Sonification plays two octaves above the simulated GW frequency.' : 'Sound off.');
    }
    togglePanel() {
      const p = this.$('panel');
      const open = !p.classList.contains('open');
      if (!open) {
        this.closePanel();
        return;
      }
      p.inert = false;
      p.classList.add('open');
      this.$('btnPanel').setAttribute('aria-expanded', 'true');
      this.$('btnPanel').textContent = 'Close';
      this.$('panelClose').focus();
    }
    closePanel() {
      const panel = this.$('panel');
      if (panel.contains(document.activeElement)) this.$('btnPanel').focus();
      panel.classList.remove('open');
      panel.inert = true;
      this.$('btnPanel').setAttribute('aria-expanded', 'false');
      this.$('btnPanel').textContent = 'Controls';
    }
    openModal() { this.$('modal').showModal(); }
    closeModal() { this.$('modal').close(); }
    toggleUI(force) {
      const hide = typeof force === 'boolean' ? force : !this.app.uiHidden;
      this.app.uiHidden = hide;
      document.body.classList.toggle('hide-ui', hide);
      if (hide) this.closePanel();
    }

    syncQuality() {
      document.querySelectorAll('#quality button').forEach(b => {
        b.classList.toggle('on', b.dataset.q === this.app.quality);
      });
    }

    hint(msg) {
      if (this._replay) return;
      const el = this.$('hint2');
      el.textContent = msg;
      el.classList.remove('hidden');
      el.disabled = true;
      clearTimeout(this._hintTimer);
      this._hintTimer = setTimeout(() => el.classList.add('hidden'), 4200);
    }
    hideHint() {
      this.$('hint').classList.add('fade');
    }

    afterInit() {
      this.resize();
      this.updateMassLabel();
      this.overlay.setLabels(this.labelsOn);
      this.overlay.setMode(this.mode);
      const gl = this.app.renderer && this.app.renderer.gl;
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        this.gpu = String(name).replace(/ANGLE \(|\)|Direct3D|OpenGL|Vulkan/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
      }
    }

    resize() {
      this.wave.resize();
      this.overlay.update();
    }

    /* ---------- per-frame ---------- */
    update(dt, now) {
      // keep the tour highlight in sync if it was started at load
      if (this.tourVisible) this.app.tourActive = true;
      if (now - this.lastHud > 130) {
        this.lastHud = now;
        this.updateMetrics();
        const ch = CHAPTERS[this.tourChapter];
        if (this.tourVisible && ch) {
          const lh = this.liveHint(ch);
          if (this.$('tourHint').textContent !== lh) this.$('tourHint').textContent = lh;
        }
      }
      this.sound?.update(this.app.binary, this.app.paused);
    }

    updateAfter(now) {
      this.overlay.update();
      this.wave.draw(now);
    }

    updateMetrics() {
      const b = this.app.binary;
      const r = b.readout();
      const inspiral = b.state === 'inspiral';
      const strongField = inspiral && b.A < b.strongFieldA;
      this.$('mSep').textContent = inspiral ? r.separationKm.toFixed(0) : '—';
      const frequency = (f) => f === null ? '—' : f.toFixed(f >= 100 ? 0 : 1);
      this.$('mOrb').textContent = frequency(r.fOrb);
      this.$('mFreq').textContent = frequency(r.fGW);
      const mt = this.$('mTime');
      const [value, unit] = inspiral ? this.formatRemaining(r.tRemaining).split(' ') : ['—', ''];
      mt.textContent = value;
      mt.parentElement.querySelector('small').textContent = unit;
      const slow = r.effectiveSlow;
      this.$('mSlow').textContent = slow === null ? '—' : '×' + Math.round(slow);
      this.$('mSlowNote').textContent = this.app.paused ? 'paused' : 'slow motion';

      const time = b.tPhys.toFixed(3);
      this.$('waveNow').textContent = time + ' s';
      const timeline = this.$('timeline');
      timeline.value = Math.round(b.tPhys / b.duration * Number(timeline.max));
      timeline.setAttribute('aria-valuetext', time + ' seconds');
      this.$('waveMode').textContent = inspiral
        ? (strongField ? 'Strong-field extrapolation' : 'Inspiral')
        : b.state === 'final' ? 'Final remnant' : 'Illustrative ringdown';
      if (this._replay) {
        this.$('hint2').textContent = b.state === 'final'
          ? 'Final remnant visualization · Replay ↺'
          : 'Inspiral cutoff reached · illustrative ringdown · Replay ↺';
      }
      this.$('waveFact').textContent = this.wave.mode === 'frequency'
        ? 'Blue band · 35–350 Hz'
        : inspiral ? 'Amber shading · strong-field extrapolation' : 'Ringdown close-up';

      const perf = this.$('fps');
      perf.textContent = this.app.measuredFps.toFixed(0);
      if (this.app.renderer) {
        const t = this.app.renderer.targets;
        this.$('res').textContent = t ? `${t.iw}×${t.ih}` : '—';
      }
      if (this.gpu) this.$('gpu').textContent = this.gpu;
      if (this.$('btnPlay').textContent !== (this.app.paused ? 'Play' : 'Pause')) this.onPaused(this.app.paused);
    }
  }

  NS.CHAPTERS = CHAPTERS;
  NS.Hud = Hud;
})();

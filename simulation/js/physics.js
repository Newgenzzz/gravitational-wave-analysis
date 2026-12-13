/* Black Hole Merger Simulation — binary black hole inspiral physics
 * Geometric units are used internally for the renderer (total Schwarzschild
 * radius = 1 scene unit). SI values are exposed for the HUD.
 *
 * Inspiral: Peters (1964) quadrupole formula for a quasi-circular binary.
 * Waveform: quadrupole approximation, then an illustrative damped sinusoid.
 * This is a visualisation, not a numerical-relativity waveform.
 */
(function () {
  'use strict';
  const NS = (typeof window !== 'undefined' ? (window.BH = window.BH || {}) : (globalThis.BH = globalThis.BH || {}));

  const G = 6.67430e-11;
  const C = 2.99792458e8;
  const MSUN = 1.98847e30;

  const ANALYSIS_BAND = Object.freeze([35, 350]);

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  class Binary {
    constructor(opts = {}) {
      this.totalMassMsun = opts.totalMassMsun || 65;
      this.q = opts.q || 1.24;               // m1 / m2, m1 is primary
      this.startA = opts.startA || 9.0;      // initial separation in total Rs
      this.slowBase = opts.slowBase || 13;   // visual seconds per physical second at start
      this.slowExponent = 1.38;
      this.speed = 1.0;                      // user playback multiplier
      this.mergeA = 1.0;                     // horizons touch when a = R1 + R2 = 1 Rs_tot
      this.strongFieldA = 3;                 // teaching marker, not a sharp validity boundary
      this.reset();
    }

    reset() {
      this.setMasses(this.q);
      this.RsTot = 2 * G * (this.totalMassMsun * MSUN) / (C * C); // metres

      this.a0 = this.startA * this.RsTot;
      this.af = this.mergeA * this.RsTot;
      this.a = this.a0;
      this.phase = 0;

      // Peters constant in da/dt = -k / a^3   (SI)
      this.k = (64 / 5) * Math.pow(G, 3) / Math.pow(C, 5) * (this.m1kg * this.m2kg * this.Mkg);
      this.tMergePhys = this.timeToMerge(this.a0);
      // Integrate the separation-dependent slowdown against dt = -a³ da/k.
      this.playPower = 4 - this.slowExponent;
      this.playScale = this.slowBase * this.a0 ** 4 / (this.k * this.playPower);
      this.cutoffPlayback = this.playScale * (1 - (this.af / this.a0) ** this.playPower);

      this.state = 'inspiral';
      this.tVis = 0;
      this.tPhys = 0;
      this.tRemaining = this.tMergePhys;
      this.slow = this.slowFactor(this.startA);
      this.blend = 0;           // 0 = two holes, 1 = merged remnant
      this.ringVisT = 0;
      this.ringAmp = 0;
      this.mergeSlow = this.slowFactor(this.mergeA);
      this.mergeP1 = [0, 0, 0];
      this.mergeP2 = [0, 0, 0];

      // remnant
      this.qFactor = 4 * this.q / Math.pow(1 + this.q, 2);
      this.radiatedFraction = 0.0475 * this.qFactor;
      this.finalMassMsun = this.totalMassMsun * (1 - this.radiatedFraction);
      this.finalRsFrac = this.finalMassMsun / this.totalMassMsun; // in Rs_tot units
      this.finalSpin = clamp(0.686 * Math.pow(this.qFactor, 0.35), 0.2, 0.72);

      // Illustrative single mode with fixed dimensionless frequency and damping.
      const massTime = G * this.finalMassMsun * MSUN / C ** 3;
      this.fRingPhys = 0.55 / (2 * Math.PI * massTime);
      this.tauPhys = 11.5 * massTime;
      this.ringDuration = 7 * this.tauPhys;

      const phase = 2 * this.orbitalPhaseAt(this.af);
      const omega = this.omegaAt(this.af);
      // At the cutoff the inspiral envelope is 1 and its slope is k/af⁴.
      this.ringCos = Math.cos(phase);
      const slope = this.k / this.af ** 4 * this.ringCos - 2 * omega * Math.sin(phase);
      this.ringSin = (slope + this.ringCos / this.tauPhys) / (2 * Math.PI * this.fRingPhys);
      this.ringEnvelope = Math.hypot(this.ringCos, this.ringSin);
      this.normalization = Math.max(1, this.ringEnvelope);
      this.buildWaveform();
    }

    setMasses(q) {
      this.q = Number.isFinite(q) ? clamp(q, 1, 6) : 1.24;
      const M = this.totalMassMsun;
      this.m1Msun = M * this.q / (1 + this.q);
      this.m2Msun = M / (1 + this.q);
      this.m1kg = this.m1Msun * MSUN;
      this.m2kg = this.m2Msun * MSUN;
      this.Mkg = this.m1kg + this.m2kg;
      // radii as fractions of total Rs
      this.rs1 = this.m1Msun / M;
      this.rs2 = this.m2Msun / M;
      this.eta = (this.m1Msun * this.m2Msun) / (M * M);
    }

    slowFactor(A) {
      const x = Math.max(A, this.mergeA * 0.98) / this.startA;
      return this.slowBase * Math.pow(1 / x, this.slowExponent);
    }

    omegaAt(a) { return Math.sqrt(G * this.Mkg / (a * a * a)); }
    freqGWAt(a) { return this.omegaAt(a) / Math.PI; }     // Hz (f_orb * 2)
    freqOrbAt(a) { return this.omegaAt(a) / (2 * Math.PI); }

    timeToMerge(a) { return Math.max(0, (a ** 4 - this.af ** 4) / (4 * this.k)); }

    separationAt(t) {
      return (this.af ** 4 + 4 * this.k * Math.max(0, this.tMergePhys - t)) ** 0.25;
    }

    orbitalPhaseAt(a) {
      // Integral of Keplerian angular velocity with dt = -a³ da/k.
      return 2 * Math.sqrt(G * this.Mkg) / (5 * this.k) * (this.a0 ** 2.5 - a ** 2.5);
    }

    inspiralStrain(a, phase) {
      return (this.af / a) * Math.cos(2 * phase) / this.normalization;
    }

    ringStrain(t) {
      const angle = 2 * Math.PI * this.fRingPhys * t;
      return Math.exp(-t / this.tauPhys) *
        (this.ringCos * Math.cos(angle) + this.ringSin * Math.sin(angle)) / this.normalization;
    }

    sampleAt(t) {
      if (t < this.tMergePhys) {
        const a = this.separationAt(t);
        return [t, this.inspiralStrain(a, this.orbitalPhaseAt(a)), this.freqGWAt(a), a, 'inspiral'];
      }
      return [t, this.ringStrain(t - this.tMergePhys), this.fRingPhys, null, 'illustrative_ringdown'];
    }

    // ---- positions in scene units (Rs_tot = 1), orbital plane XZ ----
    positions() {
      const A = this.a / this.RsTot;
      const c = Math.cos(this.phase), s = Math.sin(this.phase);
      const r1 = (this.m2Msun / this.totalMassMsun) * A; // primary's distance from COM
      const r2 = (this.m1Msun / this.totalMassMsun) * A;
      if (this.state !== 'inspiral') {
        return {
          A,
          p1: [0, 0, 0], p2: [0, 0, 0],
          p1x: 0, p1z: 0, p2x: 0, p2z: 0,
          separation: 0
        };
      }
      return {
        A,
        p1x: -r1 * c, p1z: -r1 * s,
        p2x: r2 * c, p2z: r2 * s,
        separation: A
      };
    }

    get duration() { return this.tMergePhys + this.ringDuration; }

    seek(time) {
      const t = clamp(time, 0, this.duration);
      if (t < this.tMergePhys) {
        const a = this.separationAt(t);
        this.tVis = this.playScale * (1 - (a / this.a0) ** this.playPower);
      } else {
        const ringTime = t - this.tMergePhys;
        this.tVis = this.cutoffPlayback + ringTime * this.mergeSlow;
        if (t === this.duration) this.tVis += 1e-9;
      }
      this.step(0);
    }

    timeAtFrequency(frequency) {
      const a = (G * this.Mkg / (Math.PI * frequency) ** 2) ** (1 / 3);
      return clamp(this.tMergePhys - this.timeToMerge(a), 0, this.tMergePhys);
    }

    step(dtVisWall) {
      this.tVis += dtVisWall * this.speed;
      // Invert the analytic playback clock, preserving the slowdown curve.
      if (this.tVis < this.cutoffPlayback) {
        this.state = 'inspiral';
        this.blend = 0;
        this.ringVisT = 0;
        this.ringAmp = 0;
        this.a = this.a0 * (1 - this.tVis / this.playScale) ** (1 / this.playPower);
        this.phase = this.orbitalPhaseAt(this.a);
        this.tRemaining = this.timeToMerge(this.a);
        this.tPhys = this.tMergePhys - this.tRemaining;
        this.slow = this.slowFactor(this.A);
        return;
      }

      if (this.state === 'inspiral') {
        this.a = this.af;
        this.phase = this.orbitalPhaseAt(this.af);
        const pos = this.positions();
        this.mergeP1 = [pos.p1x, 0, pos.p1z];
        this.mergeP2 = [pos.p2x, 0, pos.p2z];
        this.tRemaining = 0;
      }
      this.ringVisT = this.tVis - this.cutoffPlayback;
      const ringTime = Math.min(this.ringDuration, this.ringVisT / this.mergeSlow);
      this.tPhys = this.tMergePhys + ringTime;
      this.blend = smoothstep(0, 0.45, this.ringVisT);
      this.state = ringTime < this.ringDuration || this.blend < 1 ? 'ringdown' : 'final';
      this.ringAmp = this.state === 'final' ? 0
        : this.ringEnvelope / this.normalization * Math.exp(-ringTime / this.tauPhys);
    }

    get A() { return this.a / this.RsTot; }

    readout() {
      const inspiral = this.state === 'inspiral';
      return {
        separationKm: inspiral ? this.a / 1000 : null,
        fGW: inspiral ? this.freqGWAt(this.a) : this.state === 'ringdown' ? this.fRingPhys : null,
        fOrb: inspiral ? this.freqOrbAt(this.a) : null,
        tRemaining: this.tRemaining,
        effectiveSlow: this.state === 'final' ? null : (inspiral ? this.slow : this.mergeSlow) / this.speed
      };
    }

    strainNow() {
      return this.state === 'inspiral' ? this.inspiralStrain(this.a, this.phase)
        : this.ringStrain(this.tPhys - this.tMergePhys);
    }

    buildWaveform() {
      const duration = this.tMergePhys + this.ringDuration;
      // Uniform physical sampling with at least 16 samples per fastest cycle.
      const rate = Math.max(8192, 16 * Math.max(this.freqGWAt(this.af), this.fRingPhys));
      const intervals = Math.ceil(duration * rate);
      this.waveform = {
        dt: duration / intervals,
        samples: Array.from({ length: intervals + 1 }, (_, i) => this.sampleAt(duration * (i / intervals)))
      };
    }

    exportCSV() {
      const metadata = {
        model: 'Black Hole Merger Simulation quadrupole + illustrative ringdown v1',
        assumptions: 'Circular nonspinning inspiral, Newtonian orbit, Peters radiation reaction. Strong-field extrapolation below 3 total Schwarzschild radii (illustrative marker). Single damped sinusoid matched in strain and slope, with no modeled plunge. Synthetic and uncalibrated.',
        units: { time_s: 's since simulation start', strain_normalized: 'dimensionless', gw_frequency_hz: 'Hz', separation_m: 'm (blank during ringdown)' },
        constants_si: { G, C, MSUN },
        m1_solar: this.m1Msun,
        m2_solar: this.m2Msun,
        mass_ratio: this.q,
        start_separation_m: this.a0,
        cutoff_separation_m: this.af,
        strong_field_marker_total_rs: this.strongFieldA,
        cutoff_time_s: this.tMergePhys,
        initial_orbital_phase_rad: 0,
        ring_frequency_hz: this.fRingPhys,
        ring_decay_s: this.tauPhys,
        ring_duration_s: this.ringDuration,
        sample_interval_s: this.waveform.dt,
        normalization: 'Divide both stages (with inspiral envelope af/a) by the larger of 1 and the initial ringdown envelope.',
        normalization_divisor: this.normalization
      };
      const header = 'time_s,strain_normalized,gw_frequency_hz,separation_m,phase,metadata_json';
      const encoded = '"' + JSON.stringify(metadata).replace(/"/g, '""') + '"';
      const rows = this.waveform.samples.map((sample, i) => sample.join(',') + ',' + (i === 0 ? encoded : ''));
      return [header, ...rows].join('\r\n') + '\r\n';
    }
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  NS.AnalysisBand = ANALYSIS_BAND;
  NS.Binary = Binary;
  NS.physConst = { G, C, MSUN };
})();

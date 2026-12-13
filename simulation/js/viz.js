/* Black Hole Merger Simulation — HUD visualisations: SVG physics labels, strain plot, test-mass ring */
(function () {
  'use strict';
  const NS = (window.BH = window.BH || {});
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const SVGNS = 'http://www.w3.org/2000/svg';

  function svg(tag, attrs) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  class Overlay {
    constructor(app) {
      this.app = app;
      this.svgEl = document.getElementById('overlay');
      this.on = true;
      this.mode = 'general';
      this.showOrbit = false;
      this.root = svg('g');
      this.svgEl.appendChild(this.root);

      this.gOrbits = svg('g'); this.root.appendChild(this.gOrbits);
      this.orbit1 = svg('path', { fill: 'none', stroke: 'rgba(255,255,255,0.13)', 'stroke-width': 1, 'stroke-dasharray': '2 5' });
      this.orbit2 = svg('path', { fill: 'none', stroke: 'rgba(233,164,101,0.20)', 'stroke-width': 1, 'stroke-dasharray': '2 5' });
      this.gOrbits.appendChild(this.orbit1); this.gOrbits.appendChild(this.orbit2);

      this.gRuler = svg('g'); this.root.appendChild(this.gRuler);
      this.rulerLine = svg('line', { stroke: 'rgba(255,255,255,0.30)', 'stroke-width': 1, 'stroke-dasharray': '2 4' });
      this.rulerText = svg('text', { class: 'lab', 'font-size': 9.5, fill: 'rgba(240,235,225,0.88)', 'text-anchor': 'middle' });
      this.gRuler.appendChild(this.rulerLine); this.gRuler.appendChild(this.rulerText);

      this.gRings = svg('g'); this.root.appendChild(this.gRings);
      this.rings = [];
      for (let i = 0; i < 6; i++) {
        const c = svg('circle', { fill: 'none', 'stroke-width': 1 });
        const rct = svg('rect', { fill: 'rgba(3,5,8,0.72)', stroke: 'rgba(255,255,255,0.08)', 'stroke-width': 0.6, rx: 3, ry: 3 });
        const t = svg('text', { class: 'lab', 'font-size': 9.5 });
        const l = svg('line', { stroke: 'rgba(255,255,255,0.25)', 'stroke-width': 0.75 });
        this.gRings.appendChild(l); this.gRings.appendChild(c); this.gRings.appendChild(rct); this.gRings.appendChild(t);
        this.rings.push({ c, t, l, rct, used: false });
      }

      this.gNames = svg('g'); this.root.appendChild(this.gNames);
      this.nameA = svg('text', { class: 'lab name', 'font-size': 11, 'text-anchor': 'middle', fill: 'rgba(242,238,229,0.94)' });
      this.nameB = svg('text', { class: 'lab name', 'font-size': 11, 'text-anchor': 'middle', fill: 'rgba(235,230,220,0.74)' });
      this.gNames.appendChild(this.nameA); this.gNames.appendChild(this.nameB);

      this.gCenter = svg('g'); this.root.appendChild(this.gCenter);
      this.remCircle = svg('circle', { fill: 'none', stroke: 'rgba(255,255,255,0.4)', 'stroke-dasharray': '2 4', 'stroke-width': 1 });
      this.remText = svg('text', { class: 'lab', 'font-size': 9, fill: 'rgba(240,235,225,0.74)' });
      this.gCenter.appendChild(this.remCircle); this.gCenter.appendChild(this.remText);
      this.gCenter.style.display = 'none';
    }

    setMode(mode) { this.mode = mode; }
    setLabels(on) { this.on = on; }
    setOrbit(on) { this.showOrbit = on; }

    hide() {
      this.root.style.display = 'none';
    }

    update() {
      const app = this.app, b = app.binary, cam = app.camera;
      if (!this.on || this.mode === 'none') { this.hide(); return; }
      if (app.uiHidden) { this.hide(); return; }
      this.root.style.display = '';
      const w = window.innerWidth, h = window.innerHeight;
      const pos = b.positions();
      const isMerged = b.state !== 'inspiral';
      const p1 = isMerged ? [0, 0, 0] : [pos.p1x, 0, pos.p1z];
      const p2 = isMerged ? [0, 0, 0] : [pos.p2x, 0, pos.p2z];
      const q1 = cam.project(p1, w, h);
      const q2 = cam.project(p2, w, h);
      const m1 = b.m1Msun.toFixed(0), m2 = b.m2Msun.toFixed(0);

      // orbits
      const showOrbit = this.showOrbit && !isMerged;
      this.gOrbits.style.display = showOrbit ? '' : 'none';
      if (showOrbit) {
        const A = pos.A;
        const r1 = (b.m2Msun / b.totalMassMsun) * A;
        const r2 = (b.m1Msun / b.totalMassMsun) * A;
        this.orbit1.setAttribute('d', this.orbitPath(r1, -1, w, h));
        this.orbit2.setAttribute('d', this.orbitPath(r2, 1, w, h));
      }

      let visibleRings = 0;
      for (const r of this.rings) { r.used = false; r.c.style.display = 'none'; r.t.style.display = 'none'; r.l.style.display = 'none'; r.rct.style.display = 'none'; }
      this.gCenter.style.display = 'none';
      this.gNames.style.display = '';
      this.gRuler.style.display = 'none';
      this.nameA.style.display = 'none';
      this.nameB.style.display = 'none';

      if (isMerged && this.mode === 'remnant') {
        const q = cam.project([0, 0, 0], w, h);
        if (q) {
          const R = b.finalRsFrac;
          const rr = cam.screenRadius([0, 0, 0], 2.6 * R, w, h);
          this.gCenter.style.display = '';
          this.remCircle.setAttribute('cx', q.x); this.remCircle.setAttribute('cy', q.y);
          this.remCircle.setAttribute('r', Math.max(3, rr));
          this.remText.setAttribute('x', q.x + Math.min(rr * 0.7, 90));
          this.remText.setAttribute('y', q.y - Math.min(rr * 0.7, 90) - 6);
          this.remText.textContent = 'illustrative shadow · ≈2.6 Rₛ';
          this.nameA.style.display = '';
          this.nameA.setAttribute('x', q.x); this.nameA.setAttribute('y', q.y - Math.max(rr, 20) - 24);
          this.nameA.textContent = `REMNANT · ${b.finalMassMsun.toFixed(0)} M☉ · spin ≈ ${b.finalSpin.toFixed(2)}`;
        }
        this.updateRuler(q1, q2, pos.separation);
        return;
      }

      const lensing = this.mode === 'lensing';
      const diskMode = this.mode === 'disk';
      const general = this.mode === 'general';

      // names
      if (q1 && !isMerged) {
        const rSh = cam.screenRadius(p1, 2.6 * b.rs1, w, h);
        this.nameA.style.display = '';
        this.nameA.setAttribute('x', q1.x);
        this.nameA.setAttribute('y', q1.y - Math.max(rSh * 1.15, 34) - 22);
        this.nameA.textContent = `BH A · ${m1} M☉`;
      }
      if (q2 && !isMerged) {
        const rSh = cam.screenRadius(p2, 2.6 * b.rs2, w, h);
        this.nameB.style.display = '';
        this.nameB.setAttribute('x', q2.x);
        this.nameB.setAttribute('y', q2.y - Math.max(rSh * 1.15, 30) - 22);
        this.nameB.textContent = `BH B · ${m2} M☉`;
      }

      if (general) {
        this.updateRuler(q1, q2, pos.separation);
        return;
      }

      if (!isMerged && (lensing || diskMode)) {
        const defs = lensing ? [
          { f: 1.0, col: 'rgba(255,255,255,0.34)', text: 'rgba(225,225,218,0.92)', dash: '2 4', label: 'event horizon · Rₛ' },
          { f: 1.5, col: 'rgba(124,199,228,0.65)', text: 'rgba(158,219,240,0.96)', dash: '1 3', label: 'photon sphere · 1.5 Rₛ' },
          { f: 2.6, col: 'rgba(255,255,255,0.55)', text: 'rgba(246,228,203,0.96)', dash: 'none', label: 'shadow · 2.6 Rₛ' }
        ] : [
          { f: 1.0, col: 'rgba(255,255,255,0.25)', text: 'rgba(225,225,218,0.86)', dash: '2 4', label: 'horizon · Rₛ' },
          { f: 3.0, col: 'rgba(233,164,101,0.65)', text: 'rgba(244,203,158,0.96)', dash: '3 4', label: 'ISCO · 3 Rₛ' }
        ];
        for (const [idx, q] of [[0, q1], [1, q2]]) {
          if (!q) continue;
          const rs = idx === 0 ? b.rs1 : b.rs2;
          if (idx === 1 && lensing) continue; // keep it uncluttered
          defs.forEach((d, j) => {
            const ring = this.rings[idx * 3 + j];
            if (!ring) return;
            const rr = cam.screenRadius(idx === 0 ? p1 : p2, d.f * rs, w, h);
            if (rr < 5) return;
            ring.used = true;
            ring.c.style.display = '';
            ring.c.setAttribute('cx', q.x); ring.c.setAttribute('cy', q.y);
            ring.c.setAttribute('r', rr);
            ring.c.setAttribute('stroke', d.col);
            if (d.dash === 'none') ring.c.removeAttribute('stroke-dasharray');
            else ring.c.setAttribute('stroke-dasharray', d.dash);
            const ang = -0.80;
            const sx = q.x + Math.cos(ang) * rr, sy = q.y + Math.sin(ang) * rr;
            const tx = sx + 26, ty = sy - 6 - j * 18;
            ring.l.style.display = '';
            ring.l.setAttribute('x1', sx); ring.l.setAttribute('y1', sy);
            ring.l.setAttribute('x2', tx - 6); ring.l.setAttribute('y2', ty - 3);
            ring.l.setAttribute('stroke', d.col);
            ring.rct.style.display = '';
            ring.rct.setAttribute('x', tx - 5);
            ring.rct.setAttribute('y', ty - 11);
            ring.rct.setAttribute('width', d.label.length * 5.1 + 16);
            ring.rct.setAttribute('height', 15);
            ring.t.style.display = '';
            ring.t.setAttribute('x', tx); ring.t.setAttribute('y', ty);
            ring.t.setAttribute('fill', d.text);
            ring.t.textContent = d.label;
          });
        }
      }
    }

    orbitPath(r, sign, w, h) {
      const cam = this.app.camera;
      let d = '';
      for (let i = 0; i <= 72; i++) {
        const a = i / 72 * Math.PI * 2;
        const p = cam.project([-sign * r * Math.cos(a), 0, -sign * r * Math.sin(a)], w, h);
        if (!p) return '';
        d += (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      }
      return d;
    }

    updateRuler(q1, q2, sep) {
      const b = this.app.binary;
      if (!q1 || !q2 || b.state !== 'inspiral' || sep <= 0) {
        this.gRuler.style.display = 'none';
        return;
      }
      this.gRuler.style.display = '';
      this.rulerLine.setAttribute('x1', q1.x); this.rulerLine.setAttribute('y1', q1.y);
      this.rulerLine.setAttribute('x2', q2.x); this.rulerLine.setAttribute('y2', q2.y);
      const mx = (q1.x + q2.x) / 2, my = (q1.y + q2.y) / 2;
      const dx = q2.x - q1.x, dy = q2.y - q1.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      this.rulerText.setAttribute('x', mx + nx * 16);
      this.rulerText.setAttribute('y', my + ny * 16);
      this.rulerText.textContent = `Δ ${sep.toFixed(2)} Rₛ`;
    }
  }

  class WaveView {
    constructor(app) {
      this.app = app;
      this.wave = document.getElementById('wave');
      this.ringC = document.getElementById('ring');
      this.wctx = this.wave.getContext('2d');
      this.rctx = this.ringC.getContext('2d');
      this.trace = null;
      this.mode = 'frequency';
      this.lastDraw = 0;
      this.w = 500; this.h = 132;
      this.resize();
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const [cv, ctx] of [[this.wave, this.wctx], [this.ringC, this.rctx]]) {
        const rect = cv.getBoundingClientRect();
        const ww = Math.max(60, rect.width || 300);
        cv.width = Math.round(ww * dpr);
        cv.height = Math.round(Math.max(1, rect.height) * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const wr = this.wave.getBoundingClientRect();
      this.w = Math.max(60, wr.width || 500);
      this.h = Math.max(1, wr.height);
      this.trace = null;
    }

    draw(now) {
      if (now - this.lastDraw < 33) return;
      this.lastDraw = now;
      this.drawWave();
      if (this.mode === 'strain' && this.ringC.clientWidth) this.drawRing();
    }

    drawWave() {
      const ctx = this.wctx, w = this.w, h = this.h;
      const b = this.app.binary;
      const frequency = this.mode === 'frequency';
      const ring = !frequency && b.state !== 'inspiral';
      const start = ring ? b.tMergePhys : 0;
      const duration = ring ? b.ringDuration : b.tMergePhys;
      const end = start + duration;
      const x0 = 32, x1 = w - 27, top = 9, bottom = h - 18;
      const mid = (top + bottom) / 2, amplitude = (bottom - top) / 2;
      const xAt = (t) => x0 + (t - start) / duration * (x1 - x0);
      const yAt = frequency
        ? (f) => bottom - Math.log(f / 10) / Math.log(500 / 10) * (bottom - top)
        : (strain) => mid - strain * amplitude;

      if (this.trace?.waveform !== b.waveform || this.trace.ring !== ring || this.trace.mode !== this.mode) {
        const path = new Path2D();
        const cutoff = frequency ? b.freqGWAt(b.af) : b.ringStrain(0);
        const first = frequency ? b.freqGWAt(b.a0) : b.waveform.samples[0][1];
        path.moveTo(x0, yAt(ring ? cutoff : first));
        for (const [t, strain, f] of b.waveform.samples) {
          if (t > start && t < end) path.lineTo(xAt(t), yAt(frequency ? f : strain));
        }
        path.lineTo(x1, yAt(ring ? b.ringStrain(b.ringDuration) : cutoff));
        this.trace = { waveform: b.waveform, ring, mode: this.mode, path };
      }

      ctx.clearRect(0, 0, w, h);
      if (frequency) {
        const [low, high] = NS.AnalysisBand;
        ctx.fillStyle = 'rgba(124,199,228,0.16)';
        ctx.fillRect(x0, yAt(high), x1 - x0, yAt(low) - yAt(high));
      }
      ctx.font = '9px monospace';
      ctx.fillStyle = '#aaa398';
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.textAlign = 'right';
      const ticks = frequency ? [10, NS.AnalysisBand[0], 100, NS.AnalysisBand[1]] : [-1, 0, 1];
      for (const value of ticks) {
        const y = yAt(value);
        ctx.moveTo(x0, y); ctx.lineTo(x1, y);
        ctx.fillText(String(value), x0 - 4, y + 3);
      }
      ctx.textAlign = 'center';
      for (let i = 0; i <= 2; i++) {
        const t = start + duration * i / 2;
        const x = xAt(t);
        ctx.moveTo(x, top); ctx.lineTo(x, bottom);
        ctx.fillText(t.toFixed(ring ? 3 : 2), x, h - 4);
      }
      ctx.stroke();

      if (!ring && b.startA > b.strongFieldA) {
        const x = xAt(end - b.timeToMerge(b.strongFieldA * b.RsTot));
        ctx.fillStyle = 'rgba(233,164,101,0.16)';
        ctx.fillRect(x, top, x1 - x, bottom - top);
      }

      const px = xAt(clamp(b.tPhys, start, end));
      ctx.strokeStyle = ring ? 'rgba(124,199,228,0.28)' : 'rgba(233,164,101,0.28)';
      ctx.stroke(this.trace.path);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 - 1, top - 2, px - x0 + 1, bottom - top + 4);
      ctx.clip();
      ctx.strokeStyle = ring ? '#c6ecf9' : '#f4debf';
      ctx.stroke(this.trace.path);
      ctx.restore();

      ctx.strokeStyle = ring ? '#7cc7e4' : '#e9a465';
      ctx.beginPath(); ctx.moveTo(px, top - 2); ctx.lineTo(px, bottom); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      const value = frequency ? b.freqGWAt(b.a) : b.strainNow();
      ctx.beginPath(); ctx.arc(px, yAt(value), 2, 0, 2 * Math.PI); ctx.fill();
    }

    drawRing() {
      const ctx = this.rctx, w = 86, h = 86;
      const b = this.app.binary;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      const R = 28;
      const env = b.state === 'inspiral'
        ? b.af / b.a / b.normalization
        : (b.state === 'ringdown' ? b.ringAmp : 0);
      const amp = 0.18 * env;
      const phase = b.state === 'inspiral' ? 2 * b.phase
        : 2 * Math.PI * b.fRingPhys * (b.tPhys - b.tMergePhys) - Math.atan2(b.ringSin, b.ringCos);

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

      // cross polarisation, fainter
      ctx.strokeStyle = 'rgba(124,199,228,0.30)';
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const th = i / 72 * Math.PI * 2;
        const rr = R * (1 + amp * 0.55 * Math.cos(2 * th + phase + Math.PI / 2));
        const x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // plus polarisation
      ctx.strokeStyle = 'rgba(244,214,180,0.8)';
      ctx.lineWidth = 1.1;
      ctx.shadowColor = 'rgba(233,164,101,0.45)'; ctx.shadowBlur = 6;
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const th = i / 96 * Math.PI * 2;
        const rr = R * (1 + amp * Math.cos(2 * th + phase));
        const x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // test masses
      for (let i = 0; i < 4; i++) {
        const th = i * Math.PI / 2;
        const rr = R * (1 + amp * Math.cos(2 * th + phase));
        const x = cx + rr * Math.cos(th), y = cy + rr * Math.sin(th);
        ctx.fillStyle = 'rgba(245,232,215,0.85)';
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill();
      }
      // axis ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath();
      ctx.moveTo(cx - 36, cy); ctx.lineTo(cx + 36, cy);
      ctx.moveTo(cx, cy - 36); ctx.lineTo(cx, cy + 36);
      ctx.stroke();
    }
  }

  NS.Overlay = Overlay;
  NS.WaveView = WaveView;
})();

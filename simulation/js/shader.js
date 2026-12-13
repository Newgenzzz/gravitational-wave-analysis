/* Black Hole Merger Simulation — shaders */
(function () {
  'use strict';
  const NS = (typeof window !== 'undefined' ? (window.BH = window.BH || {}) : (globalThis.BH = globalThis.BH || {}));

  const VS_FULL = `#version 300 es
  out vec2 vUv;
  void main(){
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const SCENE = `#version 300 es
  precision highp float;
  out vec4 fragColor;

  uniform vec2  uRes;
  uniform vec3  uCamPos, uCamFwd, uCamRight, uCamUp;
  uniform float uTanHalfFov;
  uniform vec3  uP1, uP2;
  uniform vec2  uMergeP1, uMergeP2;
  uniform float uRs1, uRs2;
  uniform vec4  uDisk1, uDisk2;      // rin, rout, opacity, gain
  uniform float uRemActive, uRemRs;
  uniform vec4  uRemDisk;
  uniform vec3  uRemPos;
  uniform float uTime, uLensing, uMaxStepsF, uStepK, uDiskSpin;
  uniform float uGW, uGWPhase;
  uniform samplerCube uSky;
  uniform sampler2D uNoise;

  const float PI = 3.14159265359;

  float hash12(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 blackbody(float T){
    T = clamp(T, 1200.0, 22000.0);
    float t = T / 100.0;
    float r, g, b;
    if (t <= 66.0) {
      r = 255.0;
      g = 99.4708025861 * log(t) - 161.1195681661;
      b = t <= 19.0 ? 0.0 : 138.5177312231 * log(t - 10.0) - 305.0447927307;
    } else {
      r = 329.698727446 * pow(t - 60.0, -0.1332047592);
      g = 288.1221695283 * pow(t - 60.0, -0.0755148492);
      b = 255.0;
    }
    vec3 c = clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);
    return pow(c, vec3(2.2));
  }

  vec3 accel(vec3 p, vec3 v, vec3 c, float rs){
    if (rs <= 0.0) return vec3(0.0);
    vec3 d = p - c;
    float r2 = dot(d, d);
    if (r2 < 1e-8) return vec3(0.0);
    vec3 h = cross(d, v);
    float h2 = dot(h, h);
    float r = sqrt(r2);
    return (-1.5 * rs * h2 / (r2 * r2 * r)) * d;
  }

  vec4 diskSample(vec3 hit, vec3 center, float rs, vec4 disk, vec3 rd){
    if (disk.z <= 0.001 || rs <= 0.0) return vec4(0.0);
    vec2 q = hit.xz - center.xz;
    float r = length(q);
    float rin = disk.x, rout = disk.y;
    if (r < rin || r > rout) return vec4(0.0);

    float phi = atan(q.y, q.x);
    float omegaVis = uDiskSpin * 0.42 * pow(rin / r, 1.25);
    float ang = phi - omegaVis * uTime;
    float vv = log(r / rin) / max(0.001, log(rout / rin));

    vec2 uvA = vec2(ang * 0.55 + 0.11, vv * 1.45 + 0.13);
    vec2 uvB = vec2(ang * 1.07 + 0.37, vv * 2.85 + 0.71);
    vec2 uvC = vec2(ang * 2.30 + 0.83, vv * 5.10 + 0.29);
    vec4 nA = texture(uNoise, uvA);
    vec4 nB = texture(uNoise, uvB + (nA.rg - 0.5) * 0.09);
    vec4 nC = texture(uNoise, uvC + (nB.rg - 0.5) * 0.16);
    float turb = 0.34 + 0.80 * nA.r + 0.48 * nB.g + 0.34 * nC.b;
    turb = pow(max(turb, 0.0), 1.32);
    float spiral = 0.5 + 0.5 * sin(ang * 2.0 - log(r / rin) * 6.5 + nA.b * 7.0);
    float spiral2 = 0.5 + 0.5 * sin(ang * 1.0 - log(r / rin) * 3.4 + nC.r * 4.0);
    turb *= (0.46 + 0.68 * spiral) * (0.72 + 0.34 * spiral2);

    float T = 5400.0 * pow(rin / r, 1.15) * (0.90 + 0.20 * nB.b + 0.08 * nC.g);
    T = max(T, 2000.0);

    // relativistic Doppler + gravitational redshift
    vec3 radial = normalize(vec3(q.x, 0.0, q.y));
    vec3 tang = vec3(-radial.z, 0.0, radial.x);
    float beta = min(0.72, sqrt(0.5 * rs / r));  // v/c for circular orbit (M = rs/2)
    vec3 vel = tang * beta;
    vec3 nObs = -normalize(rd);
    float gamma = 1.0 / sqrt(max(0.03, 1.0 - beta * beta));
    float delta = 1.0 / (gamma * max(0.12, 1.0 - dot(vel, nObs)));
    float grav = sqrt(max(0.06, 1.0 - rs / r));
    float shift = clamp(delta * grav, 0.65, 1.48);
    T *= shift;

    float flux = 0.045 + pow(rin / r, 2.0);
    // keep the receding side visible: a little rest-frame emission plus beaming
    float beaming = 0.28 + 0.72 * pow(shift, 4.0);
    float edge = smoothstep(rin, rin * 1.06, r) * (1.0 - smoothstep(rout * 0.72, rout, r));
    float rim = exp(-max(0.0, r - rin) / (rin * 0.16));

    vec3 bb = blackbody(T);
    float bright = disk.w * flux * turb * beaming * (0.30 + 0.95 * edge);
    bright += disk.w * rim * 0.28 * beaming;
    vec3 em = bb * bright;

    float a = clamp(edge * disk.z, 0.0, 1.0);
    return vec4(em, a);
  }

  vec3 gwRipples(vec3 hit, float t){
    float r = length(hit.xz);
    if (r < 3.0 || r > 11.0) return vec3(0.0);
    float phi = atan(hit.z, hit.x);
    float env = smoothstep(3.0, 4.6, r) * (1.0 - smoothstep(8.6, 11.0, r));
    float w = 0.5 + 0.5 * cos(6.0 * (r - 2.0) - 2.0 * phi - uGWPhase);
    float amp = env / (0.9 + r * 0.35);
    return vec3(0.10, 0.38, 0.85) * pow(w, 3.0) * amp * uGW;
  }

  vec3 trace(vec3 ro, vec3 rd){
    vec3 p = ro;
    vec3 v = rd;
    vec3 col = vec3(0.0);
    float T = 1.0;
    float prevY = p.y;
    int maxSteps = int(uMaxStepsF);

    for (int i = 0; i < 260; i++) {
      if (i >= maxSteps) break;

      vec3 d1 = p - uP1;
      vec3 d2 = p - uP2;
      float r1s = max(dot(d1, d1), 1e-8);
      float r2s = max(dot(d2, d2), 1e-8);
      float r1 = sqrt(r1s);
      float r2 = sqrt(r2s);
      float rmin = 1e9;

      if (uRs1 > 0.0) {
        if (r1 < uRs1) { T = 0.0; break; }
        rmin = min(rmin, max(0.006, r1 - uRs1));
      }
      if (uRs2 > 0.0) {
        if (r2 < uRs2) { T = 0.0; break; }
        rmin = min(rmin, max(0.006, r2 - uRs2));
      }
      vec3 d3 = vec3(0.0);
      float r3s = 0.0, r3 = 0.0;
      if (uRemActive > 0.5) {
        d3 = p - uRemPos;
        r3s = max(dot(d3, d3), 1e-8);
        r3 = sqrt(r3s);
        if (r3 < uRemRs) { T = 0.0; break; }
        rmin = min(rmin, max(0.006, r3 - uRemRs));
      }
      if (rmin > 1e8) rmin = 8.0;
      float ds = clamp(0.082 * rmin, 0.0035, 0.62) * uStepK;

      vec3 a = vec3(0.0);
      if (uLensing > 0.001) {
        if (uRs1 > 0.0) {
          vec3 h = cross(d1, v);
          float h2 = dot(h, h);
          a += (-1.5 * uRs1 * h2 / (r1s * r1s * r1)) * d1;
        }
        if (uRs2 > 0.0) {
          vec3 h = cross(d2, v);
          float h2 = dot(h, h);
          a += (-1.5 * uRs2 * h2 / (r2s * r2s * r2)) * d2;
        }
        if (uRemActive > 0.5) {
          vec3 h = cross(d3, v);
          float h2 = dot(h, h);
          a += (-1.5 * uRemRs * h2 / (r3s * r3s * r3)) * d3;
        }
        a *= uLensing;
      }
      vec3 vn = v + a * ds;
      vec3 pn = p + vn * ds;

      // thin disk crossings (coplanar)
      float yn = pn.y;
      if (prevY * yn < 0.0 || (prevY == 0.0 && yn != 0.0)) {
        float tt = prevY / (prevY - yn);
        vec3 hit = mix(p, pn, clamp(tt, 0.0, 1.0));
        vec4 d1 = diskSample(hit, uP1, uRs1, uDisk1, vn);
        if (d1.a > 0.001) { col += T * d1.rgb * d1.a; T *= (1.0 - d1.a); }
        vec4 d2 = diskSample(hit, uP2, uRs2, uDisk2, vn);
        if (d2.a > 0.001) { col += T * d2.rgb * d2.a; T *= (1.0 - d2.a); }
        vec4 d3 = diskSample(hit, uRemPos, uRemRs, uRemDisk, vn);
        if (d3.a > 0.001) { col += T * d3.rgb * d3.a; T *= (1.0 - d3.a); }
        if (uGW > 0.001) col += T * gwRipples(hit, uTime);
        if (T < 0.01) { T = 0.0; break; }
      }

      p = pn;
      v = vn;
      prevY = yn;
      if (dot(p, p) > 3200.0 && dot(p, v) > 0.0) break;
    }

    if (T > 0.001) {
      vec3 skyDir = normalize(v);
      vec3 sky = textureLod(uSky, skyDir, 0.0).rgb;
      // cubemap is authored in sRGB; work in linear light from here on
      sky = pow(sky, vec3(2.2));
      col += T * sky;
    }
    return col;
  }

  void main(){
    vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec3 rd = normalize(uCamFwd + (uv.x * 2.0) * uTanHalfFov * uCamRight +
                                  (uv.y * 2.0) * uTanHalfFov * uCamUp);
    vec3 col = trace(uCamPos, rd);
    // gentle dither to avoid banding in the deep sky
    col += (hash12(gl_FragCoord.xy) - 0.5) * 0.0015;
    fragColor = vec4(max(col, 0.0), 1.0);
  }`;

  const BRIGHT = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThreshold;
  void main(){
    vec2 t = uTexel;
    vec3 c = texture(uTex, vUv + vec2(-t.x, -t.y)).rgb
           + texture(uTex, vUv + vec2( t.x, -t.y)).rgb
           + texture(uTex, vUv + vec2(-t.x,  t.y)).rgb
           + texture(uTex, vUv + vec2( t.x,  t.y)).rgb;
    c *= 0.25;
    float l = max(c.r, max(c.g, c.b));
    float knee = uThreshold * 0.5;
    float soft = clamp(l - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float contrib = max(soft, l - uThreshold) / max(l, 1e-4);
    o = vec4(c * contrib, 1.0);
  }`;

  const BLUR = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uTex; uniform vec2 uDir;
  void main(){
    vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
    c += texture(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
    c += texture(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
    o = vec4(c, 1.0);
  }`;

  const DOWNSAMPLE = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uTex; uniform vec2 uTexel;
  void main(){
    vec2 t = uTexel;
    vec3 c = texture(uTex, vUv + vec2(-t.x, -t.y)).rgb
           + texture(uTex, vUv + vec2( t.x, -t.y)).rgb
           + texture(uTex, vUv + vec2(-t.x,  t.y)).rgb
           + texture(uTex, vUv + vec2( t.x,  t.y)).rgb;
    o = vec4(c * 0.25, 1.0);
  }`;

  const COMPOSITE = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uScene, uBloom1, uBloom2;
  uniform float uExposure, uBloom, uFlash, uTime, uVignette;
  uniform vec2 uRes;

  vec3 aces(vec3 x){
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  float hash12(vec2 p){
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }

  void main(){
    vec2 uv = vUv;
    vec2 cuv = uv - 0.5;
    float r2 = dot(cuv, cuv);
    float ca = 0.0013 * r2;
    vec3 scene;
    scene.r = texture(uScene, uv + cuv * ca).r;
    scene.g = texture(uScene, uv).g;
    scene.b = texture(uScene, uv - cuv * ca).b;
    vec3 b1 = texture(uBloom1, uv).rgb;
    vec3 b2 = texture(uBloom2, uv).rgb;
    vec3 col = scene + (b1 * 0.62 + b2 * 0.95) * uBloom;
    col += vec3(1.0, 0.82, 0.64) * uFlash * (0.10 + 0.25 * max(0.0, 1.0 - r2 * 5.0));
    col *= uExposure;
    col = aces(col);
    // gentle grade: cool shadows, warm highlights
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col * vec3(0.94, 0.99, 1.06), col * vec3(1.03, 1.005, 0.97), smoothstep(0.05, 0.85, lum));
    col = mix(vec3(lum), col, 1.07);
    col = clamp(col, 0.0, 1.0);
    float vig = 1.0 - uVignette * smoothstep(0.15, 0.78, r2 * 1.9);
    col *= vig;
    col = toSRGB(col);
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) * (1.0/255.0);
    o = vec4(col, 1.0);
  }`;

  const FXAA = `#version 300 es
  precision highp float;
  in vec2 vUv; out vec4 o;
  uniform sampler2D uTex; uniform vec2 uTexel;
  float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
  void main(){
    vec3 nw = texture(uTex, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    vec3 ne = texture(uTex, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    vec3 sw = texture(uTex, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    vec3 se = texture(uTex, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    vec3 m  = texture(uTex, vUv).rgb;
    float lNW = luma(nw), lNE = luma(ne), lSW = luma(sw), lSE = luma(se), lM = luma(m);
    float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
    float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
    if (lMax - lMin < 0.055) { o = vec4(m, 1.0); return; }
    vec2 dir;
    dir.x = -((lNW + lNE) - (lSW + lSE));
    dir.y = ((lNW + lSW) - (lNE + lSE));
    float reduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.0078, 1.0 / 128.0);
    float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
    dir = clamp(dir * rcpMin, -8.0, 8.0) * uTexel;
    vec3 a = 0.5 * (texture(uTex, vUv + dir * (1.0/3.0 - 0.5)).rgb +
                    texture(uTex, vUv + dir * (2.0/3.0 - 0.5)).rgb);
    vec3 b = a * 0.5 + 0.25 * (texture(uTex, vUv - dir * 0.5).rgb +
                               texture(uTex, vUv + dir * 0.5).rgb);
    float lB = luma(b);
    o = vec4((lB < lMin || lB > lMax) ? a : b, 1.0);
  }`;

  NS.shaders = { VS_FULL, SCENE, BRIGHT, BLUR, DOWNSAMPLE, COMPOSITE, FXAA };
})();

/* ═══════════════════════════════════════════════════════════════
   Simulations page
   ---------------------------------------------------------------
   Six figures, one layout (style.css, "figures"): every plot is a
   square canvas with the same fixed margins INS, so every plot frame
   on the page has the same size and the frames of a row align. WebGL
   views are placed by CSS exactly inside those margins.

   1  Fermi surface             band structure, k_z = 0 contours
   2  Fermi surface in 3D       ray-marched A(k, E_F), bands along k_z
   3  Electronic susceptibility Lindhard χ₀(q), map and path
   4  Portfolio selection       annealing trace, all K-portfolios
   5  Moiré superlattice        atomic positions, period against angle
   6  Two-dimensional Ising     GPU Metropolis, magnetisation vs Onsager

   Uses main.js (palette, theme, helpers) and plot.js (frames, axes,
   labels), which load first.
   ═══════════════════════════════════════════════════════════════ */
"use strict";

/* ═══ two-band model (t = 0.40 eV) ═════════════════════════════
   ε₁ = −2t(cx+cy) + 4t′t cx cy − t_z t (cz − 1)    Ni d(x²−y²)
   ε₂ = −1.10 t (cx+cy+cz) + 2.45 t                  second band (Ni 3d(z²) and R 5d(z²))
   E± = ½(ε₁+ε₂) ± √[¼(ε₁−ε₂)² + V²]; w = Ni weight of the state.
   ═══════════════════════════════════════════════════════════════ */
const T_HOP = 0.40;
function bands(kx, ky, kz, tp, V, tz) {
  const cx = Math.cos(kx), cy = Math.cos(ky), cz = Math.cos(kz);
  const e1 = T_HOP * (-2 * (cx + cy) + 4 * tp * cx * cy - tz * (cz - 1));
  const e2 = T_HOP * (-1.10 * (cx + cy + cz) + 2.45);
  const h = .5 * (e1 - e2), m = .5 * (e1 + e2), r = Math.hypot(h, V);
  const w = .5 + .5 * h / Math.max(r, 1e-12);      /* Ni weight of the upper band */
  return [m + r, m - r, w];                        /* E+, E−, Ni weight of E+ */
}
const ELO = -1.55, EHI = 2.45;
const energyAxis = { lo: ELO, hi: EHI, ticks: [-1, 0, 1, 2], minor: [-1.5, -.5, .5, 1.5], fmt: v => num(v, 0), title: "Energy (eV)" };

/* band structure along a path of corner points; returns the map Y so a
   drag can be converted back to an energy */
function drawBandPath(cv, path, labels, EF, model) {
  const g = surface(cv), { c } = g, nSeg = path.length - 1, NP = 140;
  const ax = { lo: 0, hi: nSeg, ticks: [...Array(path.length).keys()], labels };
  const { X, Y } = axes(g, ax, energyAxis);
  c.save();
  c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
  c.strokeStyle = P.hair; c.lineWidth = 1; c.beginPath();
  for (let i = 1; i < nSeg; i++) { const x = Math.round(X(i)) + .5; c.moveTo(x, g.y); c.lineTo(x, g.y + g.ph); }
  c.stroke();
  const pts = [];
  for (let s = 0; s < nSeg; s++) {
    const a = path[s], b = path[s + 1];
    for (let n = 0; n <= NP; n++) {
      const t = n / NP, k = [0, 1, 2].map(d => a[d] + (b[d] - a[d]) * t);
      pts.push([X(s + t), model(k[0], k[1], k[2])]);
    }
  }
  c.lineWidth = 2; c.lineCap = "round";
  for (let br = 0; br < 2; br++) for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i];
    const w = br ? 1 - q[1][2] : q[1][2];
    c.strokeStyle = charColor(w);
    c.beginPath(); c.moveTo(p[0], Y(p[1][br])); c.lineTo(q[0], Y(q[1][br])); c.stroke();
  }
  /* Fermi level, its label, and the crossings */
  const yF = Y(EF);
  c.setLineDash([5, 4]); c.lineWidth = 1.2; c.strokeStyle = P.ink;
  c.beginPath(); c.moveTo(g.x, yF); c.lineTo(g.x + g.pw, yF); c.stroke(); c.setLineDash([]);
  for (let br = 0; br < 2; br++) for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1][1][br], b = pts[i][1][br];
    if ((a - EF) * (b - EF) < 0) dot(c, pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * (EF - a) / (b - a), yF, 3, P.ink);
  }
  c.restore();
  /* the label goes to whichever end of the Fermi line is clear of the bands */
  const clear = (f0, f1) => pts.every(p => (p[0] - g.x) / g.pw < f0 || (p[0] - g.x) / g.pw > f1 ||
    (Math.abs(Y(p[1][0]) - yF + 12) > 13 && Math.abs(Y(p[1][1]) - yF + 12) > 13));
  const right = clear(.86, 1) || !clear(0, .14);
  c.fillStyle = P.ink; c.textBaseline = "bottom";
  rich(c, "$E_F$", right ? g.x + g.pw - 6 : g.x + 6, yF - 5, 13, right ? "right" : "left");
  return { g, Y };
}

/* ═══ 1  Fermi surface ═════════════════════════════════════════ */
function initFermi() {
  const ef = el("ef"), vv = el("vv"), tp = el("tp"), cvB = el("band"), cvF = el("fs");
  if (!ef || !cvB) return;
  const PATH = [[0, 0, 0], [Math.PI, 0, 0], [Math.PI, Math.PI, 0], [0, 0, 0]];
  let lastY = null;

  function drawFS() {
    const g = surface(cvF), { c } = g;
    const EF = +ef.value, V = +vv.value, TP = +tp.value, PI = Math.PI;
    const ax = { lo: -PI, hi: PI, ticks: [-PI, 0, PI], labels: PIL, minor: [-PI / 2, PI / 2], title: "$k_x$" };
    const ay = { lo: -PI, hi: PI, ticks: [-PI, 0, PI], labels: PIL, minor: [-PI / 2, PI / 2], title: "$k_y$" };
    const { X, Y } = axes(g, ax, ay);
    c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
    c.strokeStyle = P.hair; c.lineWidth = 1; c.beginPath();
    c.moveTo(Math.round(X(0)) + .5, g.y); c.lineTo(Math.round(X(0)) + .5, g.y + g.ph);
    c.moveTo(g.x, Math.round(Y(0)) + .5); c.lineTo(g.x + g.pw, Math.round(Y(0)) + .5); c.stroke();
    const NG = 170, dk = 2 * PI / NG, G = new Float32Array((NG + 1) * (NG + 1));
    for (let br = 0; br < 2; br++) {
      for (let j = 0; j <= NG; j++) for (let i = 0; i <= NG; i++)
        G[j * (NG + 1) + i] = bands(-PI + dk * i, -PI + dk * j, 0, TP, V, 0)[br] - EF;
      const NB = 8, bins = Array.from({ length: NB }, () => []);
      for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
        const a = G[j * (NG + 1) + i], b = G[j * (NG + 1) + i + 1], d = G[(j + 1) * (NG + 1) + i + 1], e = G[(j + 1) * (NG + 1) + i];
        const kx0 = -PI + dk * i, ky0 = -PI + dk * j, Q = [];
        if ((a > 0) !== (b > 0)) Q.push([kx0 + dk * a / (a - b), ky0]);
        if ((b > 0) !== (d > 0)) Q.push([kx0 + dk, ky0 + dk * b / (b - d)]);
        if ((e > 0) !== (d > 0)) Q.push([kx0 + dk * e / (e - d), ky0 + dk]);
        if ((a > 0) !== (e > 0)) Q.push([kx0, ky0 + dk * a / (a - e)]);
        for (let m = 0; m + 1 < Q.length; m += 2) {
          const B = bands((Q[m][0] + Q[m + 1][0]) / 2, (Q[m][1] + Q[m + 1][1]) / 2, 0, TP, V, 0);
          const w = br ? 1 - B[2] : B[2];
          bins[Math.min(NB - 1, Math.floor(w * NB))].push(Q[m], Q[m + 1]);
        }
      }
      c.lineWidth = 2; c.lineCap = "round";
      bins.forEach((seg, b) => {
        if (!seg.length) return;
        c.strokeStyle = charColor((b + .5) / NB); c.beginPath();
        for (let m = 0; m + 1 < seg.length; m += 2) { c.moveTo(X(seg[m][0]), Y(seg[m][1])); c.lineTo(X(seg[m + 1][0]), Y(seg[m + 1][1])); }
        c.stroke();
      });
    }
    c.restore();
    /* high-symmetry points */
    c.fillStyle = P.ink; c.textBaseline = "top";
    rich(c, "Γ", X(0) + 6, Y(0) + 5, 13);
    c.textBaseline = "bottom";
    rich(c, "X", X(PI) - 6, Y(0) - 5, 13, "right");
    c.textBaseline = "top";
    rich(c, "M", X(PI) - 6, Y(PI) + 5, 13, "right");
  }

  function readout() {
    const EF = +ef.value, V = +vv.value, TP = +tp.value;
    const vh = bands(Math.PI, 0, 0, TP, V, 0), onset = bands(0, 0, 0, TP, V, 0)[0];
    const evh = vh[2] > .5 ? vh[0] : vh[1];          /* the Ni-like state at X */
    el("efO").textContent = fmt(EF) + " eV";
    el("vvO").textContent = fmt(V) + " eV";
    el("tpO").textContent = TP.toFixed(3) + "\u00a0t";
    el("sTop").textContent = EF < evh ? "electron-like, centred\u00a0at\u00a0Γ" : "hole-like, centred\u00a0at\u00a0M";
    el("sPk").textContent = EF > onset ? "present" : "absent";
    el("sVh").textContent = fmt(evh) + " eV";
    el("sG2").textContent = fmt(onset) + " eV";
  }
  const paint = painter(() => {
    lastY = drawBandPath(cvB, PATH, ["Γ", "X", "M", "Γ"], +ef.value,
      (kx, ky, kz) => bands(kx, ky, kz, +tp.value, +vv.value, 0)).Y;
    drawFS(); readout();
  });
  [ef, vv, tp].forEach(i => i.addEventListener("input", paint));

  /* dragging vertically in panel a sets the Fermi level */
  let down = false;
  const set = e => {
    const r = cvB.getBoundingClientRect(), y = e.clientY - r.top, m = insets(cvB);
    const ph = r.height - m.t - m.b;
    const v = EHI - (EHI - ELO) * Math.min(1, Math.max(0, (y - m.t) / ph));
    ef.value = Math.min(+ef.max, Math.max(+ef.min, v)).toFixed(3);
    ef.dispatchEvent(new Event("input"));
  };
  cvB.addEventListener("pointerdown", e => { down = true; cvB.setPointerCapture(e.pointerId); set(e); });
  cvB.addEventListener("pointermove", e => { if (down) set(e); });
  cvB.addEventListener("pointerup", () => { down = false; });
  cvB.addEventListener("pointercancel", () => { down = false; });
  REDRAW.push(paint);
  sizeWatch(cvB.parentElement);
  paint();
}

/* ═══ 2  Fermi surface in three dimensions ═════════════════════
   Volume rendering of the spectral weight at E_F. World axes: x = k_x,
   z = k_y and y = k_z, so that k_z is vertical on screen. Beer–Lambert
   absorption: on a light page the colour is what survives absorption,
   on a dark page the zone emits; brightness follows total absorption,
   hue follows what survives, so both schemes agree.
   ═══════════════════════════════════════════════════════════════ */
const BZ_VS = `#version 300 es
in vec2 p; void main(){gl_Position=vec4(p,0.,1.);}`;
const BZ_FS = `#version 300 es
precision highp float;
out vec4 frag;
uniform vec2 uRes; uniform vec3 uPaper, uSigD, uSigR;
uniform float uMu,uV,uTp,uTz,uRot,uEl,uZoom; uniform int uSteps;
const float PI=3.14159265;
vec2 bands(vec3 w){
  float cx=cos(w.x),cy=cos(w.z),cz=cos(w.y);
  float e1=-2.0*(cx+cy)+4.0*uTp*cx*cy-uTz*(cz-1.0)-uMu;
  float e2=-1.10*(cx+cy+cz)+2.45-uMu;
  return vec2(e1,e2);
}
void main(){
  vec2 q=(gl_FragCoord.xy*2.0-uRes)/min(uRes.x,uRes.y)*uZoom;
  float R=8.7;
  vec3 eye=vec3(sin(uRot)*cos(uEl),sin(uEl),cos(uRot)*cos(uEl))*R;
  vec3 fw=normalize(-eye), rt=normalize(cross(vec3(0.,1.,0.),fw)), up=cross(fw,rt);
  vec3 rd=normalize(fw*2.05+rt*q.x+up*q.y);
  vec3 inv=1.0/rd, t1=(vec3(-PI)-eye)*inv, t2=(vec3(PI)-eye)*inv;
  vec3 lo=min(t1,t2), hi=max(t1,t2);
  float tn=max(max(max(lo.x,lo.y),lo.z),0.0), tf=min(min(hi.x,hi.y),hi.z);
  if(tf<=tn){ frag=vec4(uPaper,1.0); return; }
  float ds=(tf-tn)/float(uSteps);
  float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  float t=tn+ds*jit;
  const float eta=0.055;
  vec3 tau=vec3(0.0); float edge=0.0;
  for(int i=0;i<160;i++){
    if(i>=uSteps) break;
    vec3 k=eye+rd*t;
    vec2 e=bands(k);
    float h=0.5*(e.x-e.y), m=0.5*(e.x+e.y), r=sqrt(h*h+uV*uV);
    float w=0.5+0.5*h/max(r,1e-4);
    float ap=eta*eta/((m+r)*(m+r)+eta*eta);
    float am=eta*eta/((m-r)*(m-r)+eta*eta);
    float rho_d=ap*w+am*(1.0-w);
    float rho_r=ap*(1.0-w)+am*w;
    vec3 d3=vec3(PI)-abs(k);
    float mn=min(d3.x,min(d3.y,d3.z)), mx=max(d3.x,max(d3.y,d3.z));
    float mid=d3.x+d3.y+d3.z-mn-mx;
    edge += exp(-mid*mid/0.0012)*ds;
    tau += (rho_d*uSigD + rho_r*uSigR)*2.6*ds;
    t+=ds;
  }
  float lum = dot(uPaper, vec3(0.299,0.587,0.114));
  vec3 trans = exp(-tau);
  float opacity = 1.0 - dot(trans, vec3(0.33333));
  vec3 col = lum > 0.5 ? uPaper*trans : uPaper + opacity*trans*vec3(1.75);
  vec3 ink = lum > 0.5 ? vec3(0.0) : vec3(1.0);
  col = mix(col, ink, clamp(edge*0.30, 0.0, 0.35));
  frag=vec4(col,1.0);
}`;
/* absorption coefficients that leave a given colour: σ ∝ −ln(rgb) */
const sigmaFor = rgb => {
  const a = rgb.map(v => -Math.log(Math.max(v / 255, 0.03))), m = Math.max(...a);
  return a.map(v => v / m);
};

function initFermi3D() {
  const cv = el("bz"), cvA = el("bzLabels"), cvB = el("band3"), ef = el("ef3"), tz = el("tz");
  if (!cv || !cvB) return;
  const TP = 0.25, V = 0.04;
  const PATH = [[0, 0, 0], [0, 0, Math.PI], [Math.PI, 0, Math.PI], [Math.PI, 0, 0], [0, 0, 0]];
  const model = (kx, ky, kz) => bands(kx, ky, kz, TP, V, +tz.value);
  const ROT0 = 0.62, EL0 = 0.34, ZOOM = 1.62;
  let rot = ROT0, elev = EL0, dirty = true, visible = true, auto = !REDUCE;

  /* camera, shared by the shader and by the labels drawn on top */
  function camera() {
    const R = 8.7, eye = [Math.sin(rot) * Math.cos(elev) * R, Math.sin(elev) * R, Math.cos(rot) * Math.cos(elev) * R];
    const n = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const fw = n(eye.map(x => -x)), rt = n(cross([0, 1, 0], fw)), up = cross(fw, rt);
    return { eye, fw, rt, up };
  }
  const dotp = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  function drawLabels() {
    const g = Object.assign(surface(cvA), { x: 0, y: 0 }), { c } = g, cam = camera();
    g.pw = g.w; g.ph = g.h;
    const proj = p => {
      const v = [p[0] - cam.eye[0], p[1] - cam.eye[1], p[2] - cam.eye[2]];
      const qx = 2.05 * dotp(v, cam.rt) / dotp(v, cam.fw), qy = 2.05 * dotp(v, cam.up) / dotp(v, cam.fw);
      const m = Math.min(g.pw, g.ph) / 2 / ZOOM;
      return [g.x + g.pw / 2 + qx * m, g.y + g.ph / 2 - qy * m];
    };
    /* world point for crystal momentum (k_x, k_y, k_z) */
    const W = (kx, ky, kz) => [kx, kz, ky];
    c.fillStyle = P.ink; c.textBaseline = "middle";
    const lab = (s, k, dx, dy) => { const p = proj(W(...k)); dot(c, p[0], p[1], 2.2, P.ink); rich(c, s, p[0] + dx, p[1] + dy, 13); };
    lab("Γ", [0, 0, 0], 6, -8);
    lab("Z", [0, 0, Math.PI], 6, -8);
    /* axis triad in the lower left corner of the frame */
    const o = [30, g.h - 30], L = 22;
    const axesW = [["$k_x$", [1, 0, 0]], ["$k_y$", [0, 0, 1]], ["$k_z$", [0, 1, 0]]];
    c.strokeStyle = P.soft; c.fillStyle = P.soft; c.lineWidth = 1.3;
    for (const [s, d] of axesW) {
      const dx = dotp(d, cam.rt), dy = -dotp(d, cam.up);
      c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(o[0] + dx * L, o[1] + dy * L); c.stroke();
      c.textBaseline = "middle";
      rich(c, s, o[0] + dx * (L + 9), o[1] + dy * (L + 9), 12, "center");
    }
  }

  /* WebGL view */
  const gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  let u = null;
  if (gl) {
    const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, BZ_VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, BZ_FS));
    gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const L = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(L); gl.vertexAttribPointer(L, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(pr, n);
    u = { res: U("uRes"), paper: U("uPaper"), sd: U("uSigD"), sr: U("uSigR"), mu: U("uMu"), V: U("uV"), tp: U("uTp"),
          tz: U("uTz"), rot: U("uRot"), el: U("uEl"), zoom: U("uZoom"), steps: U("uSteps") };
  } else {
    cv.hidden = true;
  }
  const STEPS = MOBILE ? 80 : 128;
  function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(1.5, devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; if (gl) gl.viewport(0, 0, w, h); }
    dirty = true;
  }
  function render() {
    if (!gl) return;
    const pp = P.rgbPaper, sd = sigmaFor(P.rgbB1), sr = sigmaFor(P.rgbB2);
    gl.uniform2f(u.res, cv.width, cv.height);
    gl.uniform3f(u.paper, pp[0] / 255, pp[1] / 255, pp[2] / 255);
    gl.uniform3f(u.sd, ...sd); gl.uniform3f(u.sr, ...sr);
    gl.uniform1f(u.mu, +ef.value / T_HOP); gl.uniform1f(u.V, V / T_HOP); gl.uniform1f(u.tp, TP);
    gl.uniform1f(u.tz, +tz.value);
    gl.uniform1f(u.rot, rot); gl.uniform1f(u.el, elev); gl.uniform1f(u.zoom, ZOOM);
    gl.uniform1i(u.steps, STEPS);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* pocket at Γ along Γ–Z: the upper band at Γ and at Z against E_F */
  function readout() {
    const EF = +ef.value, TZ = +tz.value, KZ = "<i>k</i><sub><i>z</i></sub>";
    el("ef3O").textContent = fmt(EF) + "\u00a0eV";
    el("tzO").textContent = TZ.toFixed(3) + "\u00a0t";
    const up = kz => model(0, 0, kz)[0];
    let pk, ext;
    if (EF <= up(0)) { pk = "absent"; ext = "—"; }
    else if (EF >= up(Math.PI)) { pk = "open along " + KZ; ext = "whole zone"; }
    else {
      let a = 0, b = Math.PI;
      for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (up(m) < EF) a = m; else b = m; }
      pk = "closed"; ext = "|" + KZ + "| &lt; " + (a / Math.PI).toFixed(2) + "π";
    }
    el("s3Pk").innerHTML = pk;
    el("s3Kz").innerHTML = ext;
    el("s3Wz").textContent = (2 * TZ * T_HOP * 1000).toFixed(0) + "\u00a0meV";
  }
  const paint2D = painter(() => {
    drawBandPath(cvB, PATH, ["Γ", "Z", "R", "X", "Γ"], +ef.value, model);
    drawLabels(); readout();
  });
  [ef, tz].forEach(i => i.addEventListener("input", () => { dirty = true; paint2D(); }));

  /* rotation by dragging or with the arrow keys; the slow automatic
     rotation stops at the first interaction */
  let drag = null;
  cv.addEventListener("pointerdown", e => {
    drag = { x: e.clientX, y: e.clientY, r: rot, e: elev, touch: e.pointerType === "touch" };
    auto = false; cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener("pointermove", e => {
    if (!drag) return;
    rot = drag.r + (e.clientX - drag.x) * 0.008;
    if (!drag.touch) elev = Math.max(-1.2, Math.min(1.2, drag.e + (e.clientY - drag.y) * 0.008));
    dirty = true;
  });
  const end = () => { drag = null; };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  cv.addEventListener("keydown", e => {
    const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
    if (!d) return;
    e.preventDefault(); auto = false;
    rot += d[0]; elev = Math.max(-1.2, Math.min(1.2, elev + d[1])); dirty = true;
  });
  el("bzReset").addEventListener("click", () => { rot = ROT0; elev = EL0; dirty = true; });

  if (typeof ResizeObserver !== "undefined") new ResizeObserver(size).observe(cv);
  size();
  if (typeof IntersectionObserver !== "undefined")
    new IntersectionObserver(en => { visible = en[0].isIntersecting; }, { threshold: 0 }).observe(cv);
  REDRAW.push(() => { dirty = true; paint2D(); });
  sizeWatch(cvB.parentElement);

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (!auto && !dirty) return;
    if (auto) rot += dt * 0.08;
    dirty = false;
    render(); drawLabels();
  }
  paint2D();
  requestAnimationFrame(frame);
}

/* ═══ 3  Electronic susceptibility ═════════════════════════════
   χ₀(q) = N⁻¹ Σ_k Σ_b [f(E_bk) − f(E_b,k+q)]/(E_b,k+q − E_bk), on a
   64 × 64 k-mesh; q runs over the same mesh with stride 2, so k + q is
   an index shift. The q-mesh spans 0 … 2π and is shown shifted to
   −π … π, with Γ at the centre as in Figure 1(b).
   ═══════════════════════════════════════════════════════════════ */
const NK = 64, QS = 2, NQ = NK / QS + 1;
function initChi() {
  const cvM = el("chi"), cvC = el("chicut"), xef = el("xef"), xkt = el("xkt");
  if (!cvM) return;
  let chi = null, rows = 0, job = null, peak = null, timer = null;
  const PI = Math.PI, M = NQ - 1, H = M / 2;
  const at = (i, j) => chi[(((j % M) + M) % M) * NQ + (((i % M) + M) % M)];

  function drawMap() {
    const g = surface(cvM), { c } = g;
    const ax = { lo: -PI, hi: PI, ticks: [-PI, 0, PI], labels: PIL, minor: [-PI / 2, PI / 2], title: "$q_x$" };
    const ay = { lo: -PI, hi: PI, ticks: [-PI, 0, PI], labels: PIL, minor: [-PI / 2, PI / 2], title: "$q_y$" };
    const { X, Y } = maps(g, ax, ay);
    if (chi && rows === NQ) {
      let lo = Infinity, hi = -Infinity;
      for (let n = 0; n < NQ * NQ; n++) { lo = Math.min(lo, chi[n]); hi = Math.max(hi, chi[n]); }
      /* the mesh points sit at the pixel centres of an (M+1)² image, which
         is scaled so that its outer centres fall on the frame */
      const img = document.createElement("canvas"); img.width = img.height = M + 1;
      const ic = img.getContext("2d"), id = ic.createImageData(M + 1, M + 1);
      for (let v = 0; v <= M; v++) for (let u = 0; u <= M; u++) {
        const t = Math.pow(Math.max(0, Math.min(1, (at(u - H, v - H) - lo) / (hi - lo))), 0.9);
        const col = lerpRGB(P.rgbPaper, P.rgbB1, t), k = 4 * ((M - v) * (M + 1) + u);
        id.data[k] = col[0]; id.data[k + 1] = col[1]; id.data[k + 2] = col[2]; id.data[k + 3] = 255;
      }
      ic.putImageData(id, 0, 0);
      const cell = g.pw / M;
      c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
      c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      c.drawImage(img, g.x - cell / 2, g.y - cell / 2, g.pw + cell, g.ph + cell);
      c.restore();
      el("chiLo").textContent = lo.toFixed(2); el("chiHi").textContent = hi.toFixed(2);
    }
    axes(g, ax, ay);
    if (chi && rows === NQ && peak) dot(c, X(peak.qx), Y(peak.qy), 7, null, P.ink, 1.6);
    c.fillStyle = P.ink; c.textBaseline = "top";
    rich(c, "Γ", X(0) + 6, Y(0) + 5, 13);
    c.textBaseline = "bottom"; rich(c, "X", X(PI) - 6, Y(0) - 5, 13, "right");
    c.textBaseline = "top"; rich(c, "M", X(PI) - 6, Y(PI) + 5, 13, "right");
  }
  function drawCut() {
    const g = surface(cvC), { c } = g;
    const ax = { lo: 0, hi: 3, ticks: [0, 1, 2, 3], labels: ["Γ", "X", "M", "Γ"] };
    if (!chi || rows < NQ) {
      axes(g, ax, { lo: 0, hi: 1, ticks: [], title: "$χ_0$ (eV$^{−1}$)" });
      return;
    }
    const path = [];
    for (let n = 0; n <= H; n++) path.push(at(n, 0));
    for (let n = 1; n <= H; n++) path.push(at(H, n));
    for (let n = 1; n <= H; n++) path.push(at(H - n, H - n));
    let lo = Math.min(...path), hi = Math.max(...path);
    const pad = (hi - lo) * .08 + 1e-9; lo -= pad; hi += pad;
    const { X, Y } = axes(g, ax, Object.assign({ lo, hi, title: "$χ_0$ (eV$^{−1}$)" }, tickSet(lo, hi, 4)));
    c.strokeStyle = P.hair; c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < 3; i++) { const x = Math.round(X(i)) + .5; c.moveTo(x, g.y); c.lineTo(x, g.y + g.ph); }
    c.stroke();
    const xs = i => X(3 * i / (path.length - 1));
    c.strokeStyle = P.b1; c.lineWidth = 2; c.lineJoin = "round"; c.beginPath();
    path.forEach((v, i) => { i ? c.lineTo(xs(i), Y(v)) : c.moveTo(xs(i), Y(v)); });
    c.stroke();
    const pk = path.indexOf(Math.max(...path));
    dot(c, xs(pk), Y(path[pk]), 3.5, P.ink);
  }
  function start() {
    const EF = +xef.value, kT = +xkt.value, beta = 1 / kT;
    const E = [new Float32Array(NK * NK), new Float32Array(NK * NK)], F = [new Float32Array(NK * NK), new Float32Array(NK * NK)];
    for (let j = 0; j < NK; j++) for (let i = 0; i < NK; i++) {
      const B = bands(-PI + 2 * PI * i / NK, -PI + 2 * PI * j / NK, 0, 0.25, 0.04, 0), n = j * NK + i;
      for (let b = 0; b < 2; b++) { E[b][n] = B[b]; F[b][n] = 1 / (1 + Math.exp((B[b] - EF) / kT)); }
    }
    chi = new Float32Array(NQ * NQ); rows = 0; peak = null;
    if (job) cancelAnimationFrame(job);
    const step = () => {
      const t0 = performance.now();
      while (rows < NQ && performance.now() - t0 < 10) {
        const qj = rows * QS;
        for (let qi2 = 0; qi2 < NQ; qi2++) {
          const qi = qi2 * QS; let s = 0;
          for (let b = 0; b < 2; b++) {
            const Eb = E[b], Fb = F[b];
            for (let j = 0; j < NK; j++) {
              const jj = ((j + qj) & (NK - 1)) * NK, j0 = j * NK;
              for (let i = 0; i < NK; i++) {
                const n = j0 + i, m = jj + ((i + qi) & (NK - 1)), den = Eb[m] - Eb[n];
                s += Math.abs(den) < 1e-7 ? beta * Fb[n] * (1 - Fb[n]) : (Fb[n] - Fb[m]) / den;
              }
            }
          }
          chi[rows * NQ + qi2] = s / (NK * NK);
        }
        rows++;
      }
      el("sProg").textContent = Math.round(100 * rows / NQ) + " %";
      if (rows < NQ) { job = requestAnimationFrame(step); return; }
      job = null;
      /* largest maximum outside |q| < 0.35π, folded into 0 ≤ q_y ≤ q_x ≤ π */
      const fold = i => { const u = 2 * i / M; return u > 1 ? u - 2 : u; };
      let best = -Infinity, bq = [1, 0];
      for (let j = 0; j < NQ; j++) for (let i = 0; i < NQ; i++) {
        const qx = fold(i), qy = fold(j);
        if (Math.hypot(qx, qy) < 0.35) continue;
        const v = chi[j * NQ + i];
        if (v > best + 1e-12) { best = v; bq = [Math.abs(qx), Math.abs(qy)]; }
      }
      const [a, b] = bq[0] >= bq[1] ? bq : [bq[1], bq[0]];
      peak = { qx: a * PI, qy: b * PI, v: best };
      el("sProg").textContent = "complete";
      el("sQ").textContent = "(" + a.toFixed(2) + "π, " + b.toFixed(2) + "π)";
      el("sX").textContent = best.toFixed(3) + " eV⁻¹";
      el("sM").textContent = chi[H * NQ + H].toFixed(3) + " eV⁻¹";
      drawMap(); drawCut();
    };
    job = requestAnimationFrame(step);
  }
  const label = () => {
    el("xefO").textContent = fmt(+xef.value) + " eV";
    el("xktO").textContent = fmt(+xkt.value) + " eV";
  };
  [xef, xkt].forEach(i => i.addEventListener("input", () => {
    label(); clearTimeout(timer); timer = setTimeout(start, 250);
  }));
  label();
  REDRAW.push(() => { drawMap(); drawCut(); });
  sizeWatch(cvM.parentElement);
  drawMap(); drawCut();
  autoStart(start, cvM);
}

/* ═══ 4  Portfolio selection ═══════════════════════════════════
   Ten synthetic assets. C = b bᵀ + Σ_g s_g s_gᵀ + diag(ε²): one market
   factor and three sector factors, so C is positive semi-definite.
   Expected returns rise with volatility, which creates the trade-off.
   E(x) = −Σ h_i x_i + (λ/2) xᵀ C x on portfolios with exactly K
   holdings; moves exchange a held asset for one not held.
   ═══════════════════════════════════════════════════════════════ */
const NA = 10;
const PF = (() => {
  const r = makeRNG(seedOf("portfolio-data", 3)), sector = [0, 0, 0, 1, 1, 1, 2, 2, 2, 2];
  const beta = [], sg = [], eps = [];
  for (let i = 0; i < NA; i++) { beta.push(.10 + .12 * r()); sg.push(.04 + .10 * r()); eps.push(.06 + .14 * r()); }
  const C = [...Array(NA)].map(() => Array(NA).fill(0));
  for (let i = 0; i < NA; i++) for (let j = 0; j < NA; j++)
    C[i][j] = beta[i] * beta[j] + (sector[i] === sector[j] ? sg[i] * sg[j] : 0) + (i === j ? eps[i] * eps[i] : 0);
  const vol = C.map((row, i) => Math.sqrt(row[i]));
  const h = vol.map(v => .02 + .45 * v + .05 * (r() - .5));
  return { C, h };
})();
const pfEnergy = (x, lam) => {
  let e = 0;
  for (let i = 0; i < NA; i++) if (x[i]) { e -= PF.h[i]; for (let j = 0; j < NA; j++) if (x[j]) e += .5 * lam * PF.C[i][j]; }
  return e;
};
const pfStats = x => {
  let k = 0, r = 0, v = 0;
  for (let i = 0; i < NA; i++) if (x[i]) { k++; r += PF.h[i]; for (let j = 0; j < NA; j++) if (x[j]) v += PF.C[i][j]; }
  return { ret: r / k, vol: Math.sqrt(Math.max(v, 0)) / k };
};
function pfSubsets(K) {
  const out = [];
  for (let m = 0; m < 1 << NA; m++) {
    let n = 0; for (let i = 0; i < NA; i++) n += (m >> i) & 1;
    if (n === K) { const x = []; for (let i = 0; i < NA; i++) x.push((m >> i) & 1); out.push(x); }
  }
  return out;
}
function initPortfolio() {
  const cvA = el("anneal"), cvF = el("frontier"), kk = el("kk"), lam = el("lam"), swp = el("swp");
  if (!cvA) return;
  const T0 = 0.3, TF = 0.002;
  let all = [], exact = null, trace = [], cur = null, best = null, done = 0, raf = null, running = false;

  function prepare() {
    const K = +kk.value, L = +lam.value;
    all = pfSubsets(K).map(x => Object.assign({ x, E: pfEnergy(x, L) }, pfStats(x)));
    exact = all.reduce((a, b) => (b.E < a.E ? b : a));
    trace = []; cur = null; best = null; done = 0;
    el("sEX").textContent = num(exact.E, 3);
    el("sEA").textContent = "—"; el("sHeld").textContent = "—";
    el("sSw").textContent = "0 of " + swp.value;
  }
  function drawTrace() {
    const g = surface(cvA), { c } = g, SW = +swp.value;
    let lo = exact.E, hi = exact.E + .05;
    for (const e of trace) { if (e < lo) lo = e; if (e > hi) hi = e; }
    const pad = (hi - lo) * .1; lo -= pad; hi += pad;
    const tx = niceTicks(0, SW, 5);
    const { X, Y } = axes(g, { lo: 0, hi: SW, ticks: tx.ticks, fmt: v => String(Math.round(v)), title: "Sweep" },
      Object.assign({ lo, hi, title: "Energy $E$" }, tickSet(lo, hi, 4)), { noTicks: false });
    /* temperature on the upper axis: T(s) = T₀ (T_f/T₀)^(s/(S−1)) */
    const sOf = T => (SW - 1) * Math.log(T / T0) / Math.log(TF / T0);
    c.fillStyle = P.soft; c.strokeStyle = P.ink; c.lineWidth = 1;
    c.textBaseline = "bottom";
    [0.1, 0.01].forEach(T => {
      const s = sOf(T); if (s <= 0 || s >= SW) return;
      const x = Math.round(X(s)) + .5;
      c.globalAlpha = .5; c.beginPath(); c.moveTo(x, g.y); c.lineTo(x, g.y - 4); c.stroke(); c.globalAlpha = 1;
      rich(c, "$T$ = " + T, x, g.y - 6, 12, "center");
    });
    /* exact optimum */
    const y = Y(exact.E);
    c.strokeStyle = P.ink; c.lineWidth = 1.2; c.setLineDash([6, 4]);
    c.beginPath(); c.moveTo(g.x, y); c.lineTo(g.x + g.pw, y); c.stroke(); c.setLineDash([]);
    c.fillStyle = P.ink; c.textBaseline = "bottom"; rich(c, "$E^*$", g.x + g.pw - 6, y - 4, 13, "right");
    if (trace.length > 1) {
      c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
      c.strokeStyle = P.b1; c.lineWidth = 1.6; c.lineJoin = "round"; c.beginPath();
      trace.forEach((e, i) => { const sx = X(i / NA); i ? c.lineTo(sx, Y(e)) : c.moveTo(sx, Y(e)); });
      c.stroke(); c.restore();
    }
  }
  function drawCloud() {
    const g = surface(cvF), { c } = g, K = +kk.value, L = +lam.value;
    let v0 = Infinity, v1 = -Infinity, r0 = Infinity, r1 = -Infinity;
    for (const p of all) { v0 = Math.min(v0, p.vol); v1 = Math.max(v1, p.vol); r0 = Math.min(r0, p.ret); r1 = Math.max(r1, p.ret); }
    const pv = (v1 - v0) * .12, pr = (r1 - r0) * .12;
    v0 -= pv; v1 += pv; r0 -= pr; r1 += pr;
    const tv = niceTicks(100 * v0, 100 * v1, 4), tr = niceTicks(100 * r0, 100 * r1, 4);
    const { X, Y } = axes(g,
      { lo: 100 * v0, hi: 100 * v1, ticks: tv.ticks, fmt: v => num(v, tv.dec), title: "Volatility $σ$ (%)" },
      { lo: 100 * r0, hi: 100 * r1, ticks: tr.ticks, fmt: v => num(v, tr.dec), title: "Expected return $r$ (%)" });
    c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
    /* the curve E = E*: r = (λK/2) σ² − E* / K, along which the energy equals the optimum */
    c.strokeStyle = P.soft; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath();
    for (let n = 0; n <= 80; n++) {
      const s = v0 + (v1 - v0) * n / 80, r = .5 * L * K * s * s - exact.E / K;
      n ? c.lineTo(X(100 * s), Y(100 * r)) : c.moveTo(X(100 * s), Y(100 * r));
    }
    c.stroke(); c.setLineDash([]);
    c.globalAlpha = .55;
    for (const p of all) dot(c, X(100 * p.vol), Y(100 * p.ret), 2.4, P.soft);
    c.globalAlpha = 1;
    dot(c, X(100 * exact.vol), Y(100 * exact.ret), 7, null, P.ink, 1.6);
    if (cur) { const s = pfStats(cur); dot(c, X(100 * s.vol), Y(100 * s.ret), 4.5, P.b1); }
    c.restore();
  }
  function paint() { drawTrace(); drawCloud(); }

  function run() {
    if (running) cancelAnimationFrame(raf);
    prepare();
    const K = +kk.value, L = +lam.value, SW = +swp.value;
    const rnd = makeRNG(seedOf("anneal", K, L.toFixed(1), SW));
    const order = [...Array(NA).keys()].sort(() => rnd() - .5);
    const x = Array(NA).fill(0); for (let i = 0; i < K; i++) x[order[i]] = 1;
    let E = pfEnergy(x, L), bestE = E; best = [...x]; cur = [...x]; trace = [E];
    running = true;
    const runBtn = el("run"); runBtn.classList.add("busy"); runBtn.setAttribute("aria-busy", "true");
    const perFrame = Math.max(1, Math.round(SW / 40));
    const step = () => {
      for (let s = 0; s < perFrame && done < SW; s++, done++) {
        const T = T0 * Math.pow(TF / T0, done / Math.max(SW - 1, 1));
        for (let f = 0; f < NA; f++) {
          const ins = [], outs = [];
          for (let i = 0; i < NA; i++) (x[i] ? ins : outs).push(i);
          const a = ins[(rnd() * ins.length) | 0], b = outs[(rnd() * outs.length) | 0];
          x[a] = 0; x[b] = 1;
          const E2 = pfEnergy(x, L);
          if (E2 <= E || rnd() < Math.exp(-(E2 - E) / T)) { E = E2; if (E < bestE - 1e-12) { bestE = E; best = [...x]; } }
          else { x[a] = 1; x[b] = 0; }
          trace.push(E);
        }
      }
      cur = [...x];
      el("sSw").textContent = done + " of " + SW;
      el("sEA").textContent = num(bestE, 3);
      paint();
      if (done < SW) { raf = requestAnimationFrame(step); return; }
      running = false; runBtn.classList.remove("busy"); runBtn.removeAttribute("aria-busy");
      cur = best;
      el("sHeld").textContent = best.map((v, i) => v ? i + 1 : 0).filter(Boolean).join(", ");
      paint();
    };
    raf = requestAnimationFrame(step);
  }
  const label = () => {
    el("kkO").textContent = kk.value;
    el("lamO").textContent = (+lam.value).toFixed(2);
    el("swpO").textContent = swp.value;
  };
  [kk, lam, swp].forEach(i => i.addEventListener("input", () => {
    if (running) { cancelAnimationFrame(raf); running = false; const b = el("run"); b.classList.remove("busy"); b.removeAttribute("aria-busy"); }
    label(); prepare(); paint();
  }));
  el("run").addEventListener("click", run);
  label(); prepare();
  REDRAW.push(paint);
  sizeWatch(cvA.parentElement);
  paint();
  autoStart(run, cvA);
}

/* ═══ 5  Moiré superlattice ════════════════════════════════════ */
const A1 = [1, 0], A2 = [.5, Math.sqrt(3) / 2], BAS = [[0, 0], [.5, Math.sqrt(3) / 6]];
function moireVecs(deg) {
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), det = 2 - 2 * c;
  const M = [[(c - 1) / det, s / det], [-s / det, (c - 1) / det]];
  const ap = v => [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]];
  return [ap(A1), ap(A2)];
}
function initMoire() {
  const cvL = el("moireCanvas"), cvP = el("moirePeriod"), th = el("th"), aa = el("aa");
  if (!cvL) return;
  const MAGIC = 1.1;
  function drawLattice() {
    const g = surface(cvL), { c } = g, deg = +th.value, a = +aa.value;
    const [L1, L2] = moireVecs(deg), lam = Math.hypot(...L1);
    const HALF = Math.min(Math.max(.95 * lam, 4), 30);          /* half-width in lattice constants */
    const tk = niceTicks(-HALF * a, HALF * a, 4);
    const ax = { lo: -HALF * a, hi: HALF * a, ticks: tk.ticks, fmt: v => num(v, tk.dec) };
    const { X, Y } = maps(g, ax, ax);
    const sc = g.pw / (2 * HALF), cs = Math.cos(deg * Math.PI / 180), sn = Math.sin(deg * Math.PI / 180);
    const R = Math.ceil(HALF * 1.6), rad = Math.max(.7, sc * .17);
    c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
    for (let layer = 0; layer < 2; layer++) {
      c.fillStyle = layer ? P.b2 : P.b1; c.globalAlpha = .78;
      c.beginPath();
      for (let n = -R; n <= R; n++) for (let m = -R; m <= R; m++) for (const b of BAS) {
        let x = n * A1[0] + m * A2[0] + b[0], y = n * A1[1] + m * A2[1] + b[1];
        if (layer) { const xr = x * cs - y * sn; y = x * sn + y * cs; x = xr; }
        if (Math.abs(x) > HALF + 1 || Math.abs(y) > HALF + 1) continue;
        const px = X(x * a), py = Y(y * a);
        if (rad < 1.2) c.rect(px - rad, py - rad, 2 * rad, 2 * rad);
        else { c.moveTo(px + rad, py); c.arc(px, py, rad, 0, 2 * Math.PI); }
      }
      c.fill();
    }
    c.globalAlpha = 1;
    /* moiré unit cell, centred */
    const cen = [(L1[0] + L2[0]) / 2, (L1[1] + L2[1]) / 2];
    c.strokeStyle = P.ink; c.lineWidth = 1.6; c.beginPath();
    [[0, 0], L1, [L1[0] + L2[0], L1[1] + L2[1]], L2].forEach((v, i) => {
      const px = X((v[0] - cen[0]) * a), py = Y((v[1] - cen[1]) * a);
      i ? c.lineTo(px, py) : c.moveTo(px, py);
    });
    c.closePath(); c.stroke(); c.restore();
    axes(g, Object.assign({ title: "$x$ (nm)" }, ax), Object.assign({ title: "$y$ (nm)" }, ax));
    el("thO").textContent = deg.toFixed(2) + "°";
    el("aaO").textContent = a.toFixed(3) + " nm";
    el("sLnm").textContent = (lam * a).toFixed(2) + " nm";
    el("sLa").textContent = lam.toFixed(1);
    el("sNat").textContent = Math.round(4 * lam * lam).toLocaleString("en-GB");
  }
  function drawPeriod() {
    const g = surface(cvP), { c } = g, deg = +th.value;
    const per = d => 1 / (2 * Math.sin(d * Math.PI / 360));
    const ax = { lo: .5, hi: 20, log: true, ticks: [.5, 1, 2, 5, 10, 20], fmt: v => String(v), minor: [.6, .7, .8, .9, 3, 4, 6, 7, 8, 9], title: "Twist angle $θ$ (°)" };
    const ay = { lo: 2, hi: 150, log: true, ticks: [2, 5, 10, 20, 50, 100], fmt: v => String(v), minor: [3, 4, 6, 7, 8, 9, 30, 40, 60, 70, 80, 90], title: "$λ/a$" };
    const { X, Y } = axes(g, ax, ay);
    c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
    const xm = Math.round(X(MAGIC)) + .5;
    c.strokeStyle = P.soft; c.setLineDash([4, 4]); c.lineWidth = 1;
    c.beginPath(); c.moveTo(xm, g.y); c.lineTo(xm, g.y + g.ph); c.stroke(); c.setLineDash([]);
    c.strokeStyle = P.ink; c.lineWidth = 1.8; c.beginPath();
    for (let n = 0; n <= 200; n++) { const d = .5 * Math.pow(40, n / 200); n ? c.lineTo(X(d), Y(per(d))) : c.moveTo(X(d), Y(per(d))); }
    c.stroke();
    dot(c, X(deg), Y(per(deg)), 5, P.b1);
    c.restore();
    c.fillStyle = P.soft; c.textBaseline = "top";
    rich(c, "magic angle", xm + 6, g.y + 8, 12);
  }
  const paint = painter(() => { drawLattice(); drawPeriod(); });
  [th, aa].forEach(i => i.addEventListener("input", paint));
  REDRAW.push(paint);
  sizeWatch(cvL.parentElement);
  paint();
}

/* ═══ 6  Two-dimensional Ising model ═══════════════════════════
   H = −J Σ s_i s_j − Σ h_i s_i, J = 1, k_B = 1; T_c = 2/ln(1+√2).
   Checkerboard Metropolis on the GPU: the parity split means the
   neighbours of an updating site are frozen, so detailed balance
   survives the parallel update. Two half-sweeps per frame.
   ═══════════════════════════════════════════════════════════════ */
const TC = 2.0 / Math.log(1.0 + Math.SQRT2);
const onsager = r => { const T = r * TC; if (T >= TC) return 0; return Math.pow(1 - Math.pow(Math.sinh(2 / T), -4), 1 / 8); };
const IS_VS = `#version 300 es
layout(location=0) in vec2 aPos;
void main(){ gl_Position=vec4(aPos,0.0,1.0); }`;
const IS_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uState; uniform ivec2 uGrid; uniform float uT;
uniform vec2 uMouse; uniform float uHMouse, uSigma; uniform int uPass, uParity;
out vec4 fragColor;
uint hash(uint x){ x^=x>>16u; x*=0x7feb352du; x^=x>>15u; x*=0x846ca68bu; x^=x>>16u; return x; }
float rnd(ivec2 p,int f){ uint h=hash(uint(p.x)+hash(uint(p.y)+hash(uint(f)))); return float(h)*(1.0/4294967296.0); }
float spinAt(ivec2 p){ p=ivec2(mod(vec2(p),vec2(uGrid))); return texelFetch(uState,p,0).r>0.5?1.0:-1.0; }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  float s=spinAt(p);
  if(((p.x+p.y)&1)==uParity){
    float nn=spinAt(p+ivec2(1,0))+spinAt(p+ivec2(-1,0))+spinAt(p+ivec2(0,1))+spinAt(p+ivec2(0,-1));
    vec2 d=vec2(p)-uMouse;
    float h=uHMouse*exp(-dot(d,d)/(2.0*uSigma*uSigma));
    float dE=2.0*s*(nn+h);
    if(dE<=0.0||rnd(p,uPass)<exp(-dE/max(uT,1e-4))) s=-s;
  }
  fragColor=vec4(s*0.5+0.5,0.0,0.0,1.0);
}`;
const IS_DRAW = `#version 300 es
precision highp float;
uniform sampler2D uState; uniform vec2 uRes; uniform vec3 uDn, uUp;
out vec4 fragColor;
void main(){
  float m=texture(uState,gl_FragCoord.xy/uRes).r;
  fragColor=vec4(mix(uDn,uUp,m),1.0);
}`;

function initIsing() {
  const canvas = el("isingCanvas"), cvA = el("isingAxes"), cvM = el("isingMag");
  if (!canvas) return;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  const section = canvas.closest("section");
  if (!gl) { if (section) section.hidden = true; return; }
  const compile = (type, src) => {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const link = fs => {
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl.VERTEX_SHADER, IS_VS)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    return pr;
  };
  let simProg, drawProg;
  try { simProg = link(IS_FS); drawProg = link(IS_DRAW); }
  catch (e) { console.error("Ising shader:", e); if (section) section.hidden = true; return; }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const N = 256;
  let seedIndex = 0, src = null, dst = null, tex = [], fbo = [];
  const makeTex = data => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return t;
  };
  /* the first start is fully ordered, so that the magnetisation reaches
     equilibrium within a few hundred sweeps; Restart draws random spins */
  function allocate(random) {
    const seed = new Uint8Array(N * N * 4), rnd = makeRNG(seedOf("ising", seedIndex));
    for (let k = 0; k < N * N; k++) { seed[4 * k] = random ? (rnd() < .5 ? 0 : 255) : 255; seed[4 * k + 3] = 255; }
    tex.forEach(t => gl.deleteTexture(t)); fbo.forEach(f => gl.deleteFramebuffer(f));
    tex = [makeTex(seed), makeTex(null)];
    fbo = tex.map(t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; });
    src = { tex: tex[0], fbo: fbo[0] }; dst = { tex: tex[1], fbo: fbo[1] };
    resetAverage();
  }

  const mouse = { gx: -1e4, gy: -1e4, sign: 1 };
  const toGrid = e => {
    const r = canvas.getBoundingClientRect();
    mouse.gx = (e.clientX - r.left) / r.width * N; mouse.gy = (1 - (e.clientY - r.top) / r.height) * N;
  };
  const clearField = () => { mouse.gx = mouse.gy = -1e4; };
  let touchTimer = null;
  canvas.addEventListener("pointermove", toGrid);
  canvas.addEventListener("pointerleave", clearField);
  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") mouse.sign *= -1;
    toGrid(e);
    if (e.pointerType !== "mouse") { clearTimeout(touchTimer); touchTimer = setTimeout(clearField, 900); }
  });
  canvas.addEventListener("pointercancel", clearField);

  /* magnetisation: |m| read back every 8 frames (8 sweeps), averaged
     with a time constant of 25 readings, about 200 sweeps */
  const slider = el("tempSlider");
  let ratio = +slider.value, mAvg = null, nAvg = 0;
  const history = new Map();
  function resetAverage() { mAvg = null; nAvg = 0; }
  function syncTemp() {
    if (mAvg !== null && nAvg > 25) history.set(ratio.toFixed(3), mAvg);
    ratio = +slider.value; resetAverage();
    el("tempOut").textContent = ratio.toFixed(3);
    el("sReg").textContent = ratio < .97 ? "ordered" : ratio > 1.03 ? "disordered" : "critical region";
    el("magExact").textContent = onsager(ratio).toFixed(3);
    paintMag();
  }
  slider.addEventListener("input", syncTemp);
  el("isingSeed").addEventListener("click", () => { seedIndex++; allocate(true); });

  const uS = n => gl.getUniformLocation(simProg, n), uD = n => gl.getUniformLocation(drawProg, n);
  const S = { state: uS("uState"), grid: uS("uGrid"), T: uS("uT"), mouse: uS("uMouse"), h: uS("uHMouse"),
              sigma: uS("uSigma"), pass: uS("uPass"), parity: uS("uParity") };
  const D = { state: uD("uState"), res: uD("uRes"), dn: uD("uDn"), up: uD("uUp") };
  let pass = 0, frameN = 0, visible = true, paused = false;
  const pixels = new Uint8Array(N * N * 4);

  function sizeView() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function drawLattice() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(drawProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(D.state, 0); gl.uniform2f(D.res, canvas.width, canvas.height);
    const dn = P.rgbPaper, up = P.rgbB1;
    gl.uniform3f(D.dn, dn[0] / 255, dn[1] / 255, dn[2] / 255);
    gl.uniform3f(D.up, up[0] / 255, up[1] / 255, up[2] / 255);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function drawFrame() {
    const g = surface(cvA);
    axes(g, { lo: 0, hi: N, ticks: [0, 64, 128, 192, 256], fmt: String, title: "$x$ (lattice sites)" },
            { lo: 0, hi: N, ticks: [0, 64, 128, 192, 256], fmt: String, title: "$y$ (lattice sites)" }, { out: true });
  }
  function paintMag() {
    const g = surface(cvM), { c } = g;
    const { X, Y } = axes(g,
      { lo: .4, hi: 1.6, ticks: [.4, .6, .8, 1, 1.2, 1.4, 1.6], fmt: v => v.toFixed(1), minor: [.5, .7, .9, 1.1, 1.3, 1.5], title: "$T/T_c$" },
      { lo: 0, hi: 1.05, ticks: [0, .2, .4, .6, .8, 1], fmt: v => v.toFixed(1), minor: [.1, .3, .5, .7, .9], title: "Magnetisation $|m|$" });
    c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
    const xc = Math.round(X(1)) + .5;
    c.strokeStyle = P.hair; c.lineWidth = 1; c.beginPath(); c.moveTo(xc, g.y); c.lineTo(xc, g.y + g.ph); c.stroke();
    c.strokeStyle = P.ink; c.lineWidth = 1.8; c.beginPath();
    for (let n = 0; n <= 400; n++) { const r = .4 + 1.2 * n / 400; n ? c.lineTo(X(r), Y(onsager(r))) : c.moveTo(X(r), Y(onsager(r))); }
    c.stroke();
    c.globalAlpha = .45;
    history.forEach((m, k) => { if (+k !== ratio) dot(c, X(+k), Y(m), 3.5, P.b1); });
    c.globalAlpha = 1;
    if (mAvg !== null) dot(c, X(ratio), Y(mAvg), 5, P.b1);
    c.restore();
    c.fillStyle = P.soft; c.textBaseline = "top"; rich(c, "$T_c$", xc + 5, g.y + 8, 12);
  }
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || document.hidden || paused) return;
    gl.useProgram(simProg); gl.bindVertexArray(vao);
    gl.viewport(0, 0, N, N);
    gl.uniform2i(S.grid, N, N); gl.uniform1f(S.T, ratio * TC);
    gl.uniform1f(S.h, mouse.gx > -1e3 ? 5.0 * mouse.sign : 0.0);
    gl.uniform1f(S.sigma, N * .055); gl.uniform2f(S.mouse, mouse.gx, mouse.gy);
    gl.activeTexture(gl.TEXTURE0); gl.uniform1i(S.state, 0);
    for (let k = 0; k < 2; k++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(S.pass, pass); gl.uniform1i(S.parity, pass & 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [src, dst] = [dst, src]; pass++;
    }
    if (++frameN % 8 === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fbo);
      gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let sum = 0; for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] > 127 ? 1 : -1;
      const m = Math.abs(sum) / (N * N);
      nAvg++; mAvg = mAvg === null ? m : mAvg + (m - mAvg) / Math.min(nAvg, 25);
      el("magOut").textContent = mAvg.toFixed(3);
      paintMag();
    }
    drawLattice();
  }
  allocate(false);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { sizeView(); drawLattice(); }).observe(canvas);
  sizeView();
  new IntersectionObserver(en => { visible = en[0].isIntersecting; }, { threshold: .02 }).observe(canvas);
  REDRAW.push(() => { drawFrame(); paintMag(); if (canvas.width > 2) drawLattice(); });
  sizeWatch(cvM.parentElement);
  drawFrame(); syncTemp();
  const pauseBtn = el("heroPause");
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.setAttribute("aria-pressed", String(paused));
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  });
  requestAnimationFrame(frame);
}

function bootSimulations() {
  readPalette();
  initFermi();
  initFermi3D();
  initChi();
  initPortfolio();
  initMoire();
  initIsing();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootSimulations);
else bootSimulations();

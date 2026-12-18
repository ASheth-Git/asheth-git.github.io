/* ═══════════════════════════════════════════════════════════════
   Plot layer shared by simulations.js and the page on portfolio selection with sector limits
   ---------------------------------------------------------------
   Every plot is a canvas whose CSS box sets its size; the plot frame
   sits inside the fixed margins INS, which equal the CSS variables
   --pl, --pr, --pt and --pb, so a WebGL view can be placed exactly
   inside a frame by CSS. Frames have inward ticks on all four sides,
   labels on the left and bottom, and titles that may contain simple
   mathematics. Uses the helpers of main.js, which loads first.
   ═══════════════════════════════════════════════════════════════ */
"use strict";

/* plot margins in CSS pixels: must equal --pl, --pr, --pt, --pb */
const INS = { l: 56, r: 20, t: 30, b: 46 };
const UPRIGHT_SUB = /^(?![xyzij]$)/;   /* single-letter subscripts x, y, z, i, j are variables */

/* ── text with simple mathematics ───────────────────────────────
   "Energy $E$ (eV)", "$k_x$", "$χ_0$ (eV$^{−1}$)": inside $…$ letters are
   set in the serif italic (variables), digits and symbols upright, and
   _x / ^{…} become sub- and superscripts. Returns the drawn width. */
function richParts(s) {
  const out = [];
  const parts = s.split("$");
  parts.forEach((p, k) => {
    if (!p) return;
    if (k % 2 === 0) { out.push({ t: p, kind: "ui" }); return; }
    let i = 0;
    while (i < p.length) {
      const ch = p[i];
      if (ch === "_" || ch === "^") {
        let body;
        if (p[i + 1] === "{") { const j = p.indexOf("}", i + 2); body = p.slice(i + 2, j); i = j + 1; }
        else { body = p[i + 1]; i += 2; }
        const up = ch === "_" ? UPRIGHT_SUB.test(body) || body.length > 1 : true;
        out.push({ t: body, kind: ch === "_" ? "sub" : "sup", italic: !up && /[a-z]/i.test(body) });
        continue;
      }
      const isLetter = /[A-Za-zα-ωϑϕ]/.test(ch) && !/[ΓΔΣΩ]/.test(ch);
      out.push({ t: ch, kind: "math", italic: isLetter });
      i++;
    }
  });
  return out;
}
function richFont(part, size) {
  const serif = `"Fira Sans", system-ui, sans-serif`;
  if (part.kind === "ui") return FONT(size);
  const sz = part.kind === "math" ? Math.round(size * 1.18) : Math.round(size * 0.86);
  return (part.italic ? "italic " : "") + sz + "px " + (part.italic || part.kind !== "ui" ? serif : FONT(size));
}
function richWidth(c, s, size) {
  let w = 0;
  for (const p of richParts(s)) { c.font = richFont(p, size); w += c.measureText(p.t).width + (p.italic ? 1 : 0); }
  return w;
}
function rich(c, s, x, y, size, align = "left") {
  const parts = richParts(s), w = richWidth(c, s, size);
  let x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const base = c.textBaseline;
  c.textBaseline = "alphabetic";
  const yb = base === "middle" ? y + size * 0.36 : base === "top" ? y + size * 0.9 : base === "bottom" ? y - size * 0.22 : y;
  for (const p of parts) {
    c.font = richFont(p, size);
    const dy = p.kind === "sub" ? size * 0.3 : p.kind === "sup" ? -size * 0.42 : 0;
    c.fillText(p.t, x0, yb + dy);
    x0 += c.measureText(p.t).width + (p.italic ? 1 : 0);
  }
  c.textBaseline = base;
  return w;
}

/* ── plot frame ─────────────────────────────────────────────────
   Sizes the canvas to its CSS box and returns the drawing context and
   the plot rectangle. */
/* the margins in force for a canvas: the CSS variables of its figure,
   so that a narrow screen can enlarge the band above the frame */
function insets(cv) {
  const fig = cv.closest(".fig");
  if (!fig) return INS;
  const cs = getComputedStyle(fig), v = (k, d) => parseFloat(cs.getPropertyValue(k)) || d;
  return { l: v("--pl", INS.l), r: v("--pr", INS.r), t: v("--pt", INS.t), b: v("--pb", INS.b) };
}
function surface(cv) {
  const dpr = Math.min(2, devicePixelRatio || 1), m = insets(cv);
  const r = cv.getBoundingClientRect();
  const w = Math.max(160, Math.round(r.width)), h = Math.max(160, Math.round(r.height || r.width));
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  return { c, w, h, x: m.l, y: m.t, pw: w - m.l - m.r, ph: h - m.t - m.b };
}
/* linear or logarithmic map from data to pixels */
function scale(lo, hi, a, b, log) {
  if (log) { const l0 = Math.log10(lo), l1 = Math.log10(hi); return v => a + (b - a) * (Math.log10(v) - l0) / (l1 - l0); }
  return v => a + (b - a) * (v - lo) / (hi - lo);
}
/* Frame with inward ticks on all four sides (mirrored), tick labels on
   the left and bottom, and axis titles. ax = { lo, hi, ticks:[v],
   labels:[s] | fmt(v), minor:[v], title, log }. Returns X and Y maps. */
function maps(g, ax, ay) {
  return { X: scale(ax.lo, ax.hi, g.x, g.x + g.pw, ax.log), Y: scale(ay.lo, ay.hi, g.y + g.ph, g.y, ay.log) };
}
function axes(g, ax, ay, opt = {}) {
  const { c, x, y, pw, ph } = g;
  const { X, Y } = maps(g, ax, ay), o = opt.out ? 4 : 0;
  c.save();
  c.lineWidth = 1; c.strokeStyle = P.ink; c.globalAlpha = 0.5;
  const tick = (x1, y1, x2, y2) => { c.moveTo(x1, y1); c.lineTo(x2, y2); };
  c.beginPath();
  if (opt.out) {
    for (const v of ax.ticks) { const px = Math.round(X(v)) + .5; tick(px, y + ph + 1, px, y + ph + 5); }
    for (const v of ay.ticks) { const py = Math.round(Y(v)) + .5; tick(x - 1, py, x - 5, py); }
  } else {
    for (const v of ax.ticks) { const px = Math.round(X(v)) + .5; tick(px, y + ph, px, y + ph - 5); tick(px, y, px, y + 5); }
    for (const v of ay.ticks) { const py = Math.round(Y(v)) + .5; tick(x, py, x + 5, py); tick(x + pw, py, x + pw - 5, py); }
    for (const v of ax.minor || []) { const px = Math.round(X(v)) + .5; tick(px, y + ph, px, y + ph - 3); tick(px, y, px, y + 3); }
    for (const v of ay.minor || []) { const py = Math.round(Y(v)) + .5; tick(x, py, x + 3, py); tick(x + pw, py, x + pw - 3, py); }
  }
  c.stroke();
  c.globalAlpha = 0.62;
  c.strokeRect(Math.round(x) - .5, Math.round(y) - .5, Math.round(pw) + 1, Math.round(ph) + 1);
  c.restore();
  c.fillStyle = P.soft;
  c.textBaseline = "top";
  ax.ticks.forEach((v, i) => {
    const s = ax.labels ? ax.labels[i] : ax.fmt ? ax.fmt(v) : String(v);
    if (s !== "") rich(c, s, X(v), y + ph + 7 + o, 12, "center");
  });
  c.textBaseline = "middle";
  ay.ticks.forEach((v, i) => {
    const s = ay.labels ? ay.labels[i] : ay.fmt ? ay.fmt(v) : String(v);
    if (s !== "") rich(c, s, x - 7 - o, Y(v), 12, "right");
  });
  c.fillStyle = P.ink;
  if (ax.title) { c.textBaseline = "bottom"; rich(c, ax.title, x + pw / 2, g.h - 4, 13, "center"); }
  if (ay.title) {
    c.save(); c.translate(13, y + ph / 2); c.rotate(-Math.PI / 2);
    c.textBaseline = "middle"; rich(c, ay.title, 0, 0, 13, "center"); c.restore();
  }
  return { X, Y };
}
const num = (v, d) => fmt(v, d).replace(/^−0(\.0+)?$/, "0$1");
const tickSet = (lo, hi, n) => { const t = niceTicks(lo, hi, n); return { ticks: t.ticks, fmt: v => num(v, t.dec) }; };
const PIL = ["−π", "0", "π"];
const charColor = w => rgbStr(lerpRGB(P.rgbB2, P.rgbB1, Math.max(0, Math.min(1, w))));
function dot(c, x, y, r, fill, stroke, lw = 1.5) {
  c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
/* one repaint per frame however many inputs fire */
function painter(fn) {
  let q = false;
  return () => {
    if (q) return; q = true;
    requestAnimationFrame(() => { try { fn(); } finally { q = false; } });
  };
}
/* A long computation starts when its figure comes into view, or on an
   idle callback some seconds after load, whichever is first. */
let autoStartN = 0;
function autoStart(fn, node) {
  let started = false;
  const go = () => { if (started) return; started = true; fn(); };
  if (node && typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver(en => { if (en[0].isIntersecting) { io.disconnect(); go(); } },
      { threshold: 0.1, rootMargin: "200px 0px" });
    io.observe(node);
  }
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1));
  setTimeout(() => idle(go, { timeout: 4000 }), 3000 + 2500 * autoStartN++);
}


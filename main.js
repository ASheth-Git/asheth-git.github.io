/* ═══════════════════════════════════════════════════════════════
   ALPESH SHETH — site script
   ---------------------------------------------------------------
   Shared by every page: palette, theme, landing animation, term
   definitions, navigation, the visitor map and small helpers used by
   simulations.js, which holds the six simulations.
   ═══════════════════════════════════════════════════════════════ */
"use strict";

/* mulberry32: 32-bit state, uniform on [0,1), no dependence on
   Math.random's implementation-defined sequence */
function makeRNG(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* stable hash of a parameter tuple → a seed, so "same inputs,
   same output" holds across reloads, browsers and machines */
const seedOf = (...parts) => {
  let h = 2166136261 >>> 0;
  const s = parts.join("|");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const el = id => document.getElementById(id);
const PI = Math.PI;
const fmt = (x, n = 3) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(n);
const REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOBILE = matchMedia("(max-width:880px)").matches;
/* lettering inside figures uses the page's sans serif: 11 px for tick
   labels, 12 px for axis titles and symmetry points */
const FONT = n => `${n}px "Fira Sans", system-ui, -apple-system, sans-serif`;
/* a symbol with a subscript (E_F, k_x) drawn at the current alignment */
function subLabel(c, base, sub, x, y, size) {
  const f1 = FONT(size), f2 = FONT(Math.round(size * 0.75)), al = c.textAlign;
  c.font = f1; const w1 = c.measureText(base).width;
  c.font = f2; const w2 = sub ? c.measureText(sub).width : 0;
  const x0 = al === "right" ? x - w1 - w2 : al === "center" ? x - (w1 + w2) / 2 : x;
  c.textAlign = "left"; c.font = f1; c.fillText(base, x0, y);
  if (sub) { c.font = f2; c.fillText(sub, x0 + w1, y + size * 0.3); }
  c.textAlign = al; c.font = f1;
}
/* round tick values (1, 2 or 5 × 10^k) spanning [lo, hi] */
function niceTicks(lo, hi, n) {
  const raw = (hi - lo) / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / mag, step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const ticks = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) ticks.push(v);
  return { ticks, dec };
}

/* ══ theme palette, read from the stylesheet so CSS stays the
      single source of truth for colour ══════════════════════════ */
const P = {};
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  ["paper", "panel", "ink", "soft", "hair", "hair-2", "b1", "b2"].forEach(k => {
    P[k === "hair-2" ? "hair2" : k] = cs.getPropertyValue("--" + k).trim();
  });
  P.rgbPaper = toRGB(P.paper);
  P.rgbPanel = toRGB(P.panel);
  P.rgbInk = toRGB(P.ink);
  P.rgbB1 = toRGB(P.b1);
  P.rgbB2 = toRGB(P.b2);
}
function toRGB(c) {
  c = c.trim();
  if (c[0] === "#") {
    const h = c.length === 4
      ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3]
      : c.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = c.match(/[\d.]+/g) || [0, 0, 0];
  return [+m[0], +m[1], +m[2]];
}
const rgbStr = a => `rgb(${a[0]|0},${a[1]|0},${a[2]|0})`;
const lerpRGB = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
readPalette();

/* redraw hooks registered by each plate; fired on resize + theme flip */
const REDRAW = [];
const redrawAll = () => REDRAW.forEach(f => { try { f(); } catch (e) { console.warn("redraw", e); } });
/* the mobile shell shows one view at a time; hidden canvases measure 0,
   so it re-fires this after a tab change */
window.redrawAll = redrawAll;

/* Root fix for "pane is blank until you resize": every canvas watches
   its own container. Whoever reveals a view — a tab, the carousel, an
   orientation change — the observer fires once the box has a real size,
   so no caller has to know which frame layout lands in. */
const sizeWatch = (() => {
  if (typeof ResizeObserver === "undefined") return () => {};
  const seen = new WeakMap();
  let pending = 0;
  const ro = new ResizeObserver(entries => {
    let dirty = false;
    for (const e of entries) {
      const w = Math.round(e.contentRect.width);
      if (w < 2 || seen.get(e.target) === w) continue;
      seen.set(e.target, w);
      dirty = true;
    }
    /* redrawing sets canvas heights, which resizes the observed box — do
       it on the next frame so the write never lands inside the same
       observation pass that triggered it */
    if (dirty && !pending) pending = requestAnimationFrame(() => { pending = 0; redrawAll(); });
  });
  return node => { if (node) ro.observe(node); };
})();

/* ══ theme toggle ═════════════════════════════════════════════ */

const themeLabel = () => {
  const btn = el("themeBtn");
  if (!btn) return;
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  btn.textContent = next === "light" ? "Light theme" : "Dark theme";
  btn.setAttribute("aria-label", "Switch to " + next + " theme");
};

/* The single place a scheme changes. Everything that can trigger one —
   the button here, the toggle inside the app window, another tab — goes
   through this, which is what keeps every surface on one scheme. */
function applyTheme(next, persist) {
  const root = document.documentElement;
  if (next !== "light" && next !== "dark" || root.dataset.theme === next) return;

  /* A theme flip touches three things that otherwise land at three
     different times: the page background (no transition, snaps), the
     chrome (180ms colour transitions), and the canvases (repainted from
     JS). Left alone they tear — the paper goes dark while the plates are
     still light and the buttons crossfade behind both. Completing the
     transitions in place collapses all three into a single paint, which
     reads as an instant, deliberate switch. */
  root.dataset.theme = next;
  if (persist) { try { localStorage.setItem("as-theme", next); } catch (e) {} }
  themeLabel();
  readPalette();
  /* the browser's own bar (theme-color) follows the page */
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.content = P.paper;
  /* synchronous, so the canvases carry the new palette in the same frame
     as the CSS. Every plate repaints here, including hidden phone views. */
  redrawAll();
  /* One style pass, then any colour transitions it started are completed
     on the spot: the page, the chrome and the figures change together.
     (Toggling a transition-killing class instead forced a second
     whole-document style pass two frames later.) */
  if (document.getAnimations) {
    getComputedStyle(root).color;
    for (const a of document.getAnimations()) {
      if (typeof CSSTransition !== "undefined" && a instanceof CSSTransition) a.finish();
    }
  }
}

function initTheme() {
  themeLabel();
  const btn = el("themeBtn");
  if (btn) btn.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true);
  });
  /* a change made in another tab is still this visitor's choice */
  addEventListener("storage", e => {
    if (e.key === "as-theme") applyTheme(e.newValue, false);
  });
}

/* ══ loader: spin glyphs resolving into the full name ══════════ */
function initLoader() {
  const box = el("loadName");
  if (!box) return;
  const name = "ALPESH SHETH, PhD", glyphs = "↑↓↑↓↕⇅", tick = el("loadTick");
  const cells = [...name].map(ch => {
    const s = document.createElement("span");
    if (ch === " ") s.className = "sp";
    else if (ch === ",") s.className = "pn";
    s.textContent = ch === " " ? "\u00A0" : ch;
    box.appendChild(s);
    return { s, ch };
  });
  if (REDUCE) { el("load").classList.add("done"); return; }
  const rnd = makeRNG(seedOf("loader"));
  /* Driven by elapsed time, not by a tick count: a throttled or
     coalesced timer would otherwise stretch the splash indefinitely and
     hold the page hostage. Progress is a fraction of a fixed 950ms
     budget, and each cell resolves at a fraction of that run — so the
     reveal reads the same on a fast machine and a throttled tab, and
     works for a name of any length. */
  const DUR = 950, N = Math.max(cells.length - 1, 1);
  const settle = () => { cells.forEach(o => { o.s.textContent = o.ch === " " ? "\u00A0" : o.ch; }); };
  const t0 = performance.now();
  (function step(now) {
    const p = Math.min(1, (now - t0) / DUR);
    cells.forEach((o, i) => {
      if (o.ch === " ") return;
      const at = 0.26 + 0.60 * i / N;
      o.s.textContent = p > at ? o.ch : glyphs[(rnd() * glyphs.length) | 0];
    });
    if (tick) tick.innerHTML = "annealing · T/T<sub>c</sub> = " + (3.6 - 2.7 * p).toFixed(2);
    if (p < 1) { requestAnimationFrame(step); return; }
    settle();
    el("load").classList.add("done");
  })(t0);
  /* last resort: if rAF never runs (background tab on open), the splash
     still clears rather than covering the page forever */
  setTimeout(() => {
    if (el("load").classList.contains("done")) return;
    settle();
    el("load").classList.add("done");
  }, DUR + 1200);
}

/* ═══ hover/tap definitions ═══════════════════════════════════
   Hover and keyboard focus are handled in CSS. Touch has neither,
   so a tap toggles the tooltip and any outside tap closes it.
   ═════════════════════════════════════════════════════════════ */
function initTerms() {
  const terms = [...document.querySelectorAll(".term")];
  const place = () => {
    const vw = document.documentElement.clientWidth, edge = 12;
    const w = Math.min(320, vw * 0.72);
    terms.forEach(t => {
      const r = t.getBoundingClientRect();
      if (!r.width) return;
      const left = r.left + r.width / 2 - w / 2;
      const shift = Math.min(Math.max(left, edge), vw - edge - w) - left;
      t.style.setProperty("--tip-dx", Math.round(shift) + "px");
    });
  };
  place();
  addEventListener("resize", place);
  terms.forEach(t => { t.addEventListener("pointerenter", place); t.addEventListener("focus", place); });
  REDRAW.push(place);
  document.addEventListener("click", e => {
    const t = e.target.closest(".term");
    document.querySelectorAll(".term.open").forEach(o => { if (o !== t) o.classList.remove("open"); });
    if (t) t.classList.toggle("open");
  });
}

/* ═══ TELEMETRY — dot-matrix visitor map (Vercel KV backend) ═══
   Land mask: 128×56 equirectangular grid, lat +72 → −56,
   precomputed from a public land dataset and packed as hex.
   ═════════════════════════════════════════════════════════════ */
const TELEMETRY_ENDPOINT = "https://asheth-github-io.vercel.app/api/telemetry";
const LAND_HEX = "00C003E2FC03FF00000010FBFFFDFD8087FFFE61A707FC0007F90FEFFFFFFFFF65FFFFFF83C7F00007F5FFFFFFFFFFFF01FFFFFF6383C0C00EFBFFFFFFFFFFFF07FFFFFE0C0180003CFFFFFFFFFFFF7C0383FFFC0E0000003E7FFFFFFFFFFA4000407FFF07C000021E7FFFFFFFFF80C004007FFFEFE0000701FFFFFFFFFF01C000003FFFEFF00005BFFFFFFFFFFFE00000001FFFFFE000007FFFFFFFFFFFC000000007FFFF180003FFFFFFFFFFFFC00000000FFFFFE00000FFE7FFFFFFFF800000000FFFFE0000058BC3FFFFFFFF300000000FFFFC00000785F9FFFFFFFC000000000FFFF8000007813FFFFFFFCC0000000007FFF80000007037FFFFFFE44000000003FFF0000003F007FFFFFFE08000000003FFE0000007F98FFFFFFFE20000000000FF2000000FFFFFBFFFFFE00000000001780000001FFFF79FFFFFE00000000000F80000001FFFF7C0FFFFC00000000000383000003FFFFBF87FFF800000000000188000003FFFFBF83E7C0000000000001D8A80003FFFFDF03C3C000000000000050000003FFFFDE0385C00000000000000C000003FFFFF80181E100000000000004100003FFFFE0010061800000000000035C0001FFFFFC01814000000000000000FE0000FFFFFC008104800000000000007FC00043FFF800028400000000000000FFC00001FFF000018C00000000000010FFC00001FFE000019C00000000000001FFF00001FFC000009A0C000000000001FFFE0000FFC00000400F000000000000FFFF00007FC000007007000000000000FFFE00007FC000000082800000000000FFFE00007FC0000000202000000000007FFC0000FFC4000000320000000000003FFC0000FFCC000000FB0100000000001FFC0000FF8C000001FF0000000000001FFC00007F08000003FF8200000000001FF800007F9800000FFFC000000000001FE000007F0800000FFFE000000000001FE000007F00000007FFC000000000001FC000003E00000007FFE000000000001FC000001C00000007DFC000000000003F800000100000000407C000000000003F0000000000000000038000000000003E0000000000000000000020000000003C000000000000000001806000000000380000000000000000000080000000007000000000000000000001800000000078000000000000000000000000000000300000000000000000000000000000000000000000000000000000000000000018000000000000000000000";
const MAP_W = 128, MAP_H = 56, LAT_TOP = 72, LAT_BOT = -56;
function landAt(i, j) {
  const bit = j * MAP_W + i, nib = parseInt(LAND_HEX[bit >> 2], 16);
  return (nib >> (3 - (bit & 3))) & 1;
}
const lonLatToXY = (lon, lat, w, h) =>
  [((lon + 180) / 360) * w, ((LAT_TOP - lat) / (LAT_TOP - LAT_BOT)) * h];
const COUNTRY_POS = {
  US: [-98, 39], CA: [-106, 56], MX: [-102, 23], BR: [-52, -10], AR: [-64, -34],
  CL: [-71, -33], CO: [-73, 4], PE: [-76, -10], GB: [-2, 54], IE: [-8, 53],
  FR: [2, 46], DE: [10, 51], NL: [5, 52], BE: [4.5, 50.8], CH: [8, 47],
  AT: [14, 47.5], ES: [-4, 40], PT: [-8, 39.5], IT: [12.5, 42], SE: [15, 62],
  NO: [9, 61], DK: [10, 56], FI: [26, 62], PL: [19, 52], CZ: [15.5, 49.8],
  GR: [22, 39], TR: [35, 39], RU: [44, 56], UA: [32, 49], RO: [25, 46],
  HU: [19, 47], IN: [78, 22], CN: [110, 32], JP: [138, 36], KR: [128, 36.5],
  SG: [103.8, 1.35], MY: [102, 3.5], TH: [101, 15], VN: [107, 16],
  ID: [113, -2], PH: [122, 12], AU: [134, -25], NZ: [173, -41],
  ZA: [25, -29], NG: [8, 9], EG: [30, 26], KE: [37.8, 0.5], MA: [-6, 32],
  SA: [45, 24], AE: [54, 24], IL: [35, 31.5], PK: [70, 30], BD: [90, 24],
  LK: [80.7, 7.5], TW: [121, 23.7], HK: [114.2, 22.3],
};
function initTelemetry() {
  const canvas = el("mapCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(devicePixelRatio || 1, 2);
  let visitor = null, countries = [], serverTotal = 0, W = 0, H = 0;
  const base = document.createElement("canvas");

  function buildBase() {
    /* in the mobile shell the contact view is display:none until its tab
       is chosen, so the parent measures zero. Building a 0×0 base and
       then drawing it throws, so measurement is the gate: bail out and
       let the tab switch (which fires redrawAll) build it for real. */
    canvas.style.width = "100%";
    const cssW = Math.min(canvas.clientWidth, 1100);
    if (cssW < 2) { W = H = 0; return false; }
    W = Math.floor(cssW * dpr);
    H = Math.floor(W * (MAP_H / MAP_W));
    canvas.width = W; canvas.height = H;
    canvas.style.height = H / dpr + "px";
    canvas.style.width = cssW + "px";
    base.width = W; base.height = H;
    const b = base.getContext("2d");
    const sx = W / MAP_W, sy = H / MAP_H, r = Math.max(0.8, sx * 0.22);
    b.clearRect(0, 0, W, H);
    b.fillStyle = P.soft; b.globalAlpha = .5;
    for (let j = 0; j < MAP_H; j++) for (let i = 0; i < MAP_W; i++) if (landAt(i, j)) {
      b.beginPath(); b.arc((i + 0.5) * sx, (j + 0.5) * sy, r, 0, 6.2832); b.fill();
    }
    b.globalAlpha = 1;
    /* every country that has ever visited: a badge whose radius grows
       ~log(count) so 1 and 500 both read. Drawn into the static base
       so the animation loop stays cheap. */
    for (const { code, count } of countries) {
      const pos = COUNTRY_POS[code];
      if (!pos) continue;
      const [cx, cy] = lonLatToXY(pos[0], pos[1], W, H);
      const label = count > 999 ? "1k+" : String(count);
      const br = sx * (1.15 + 0.45 * Math.log10(1 + count));
      b.fillStyle = P.paper;
      b.beginPath(); b.arc(cx, cy, br, 0, 6.2832); b.fill();
      b.strokeStyle = P.b2; b.lineWidth = Math.max(1, 0.14 * br);
      b.beginPath(); b.arc(cx, cy, br, 0, 6.2832); b.stroke();
      const fs = br * (label.length > 2 ? 0.85 : 1.1);
      b.font = `500 ${fs}px "JetBrains Mono", monospace`;
      b.textAlign = "center"; b.textBaseline = "middle";
      b.fillStyle = P.b2;
      b.fillText(label, cx, cy + 0.05 * fs);
    }
    return true;
  }
  let t0 = performance.now(), visible = false, rafId = null;

  /* ── the current visitor ──────────────────────────────────────────
     A single ring expanding once every 1.8s read as a generic "ping".
     This is a wave packet instead: RIPPLES crests launched from the
     source at even intervals, each fading as it spreads, so the source
     reads as continuously emitting rather than blinking. The envelope
     is sin(πφ)·(1−φ) — zero amplitude at launch and at the horizon, a
     maximum in between — which is what stops the crests appearing out
     of nowhere at the centre. A stationary halo and a crosshair fix the
     position itself, since the crests alone leave the eye guessing
     where the origin was. */
  const RIPPLES = 3, PERIOD = 2600, REACH = 26;
  /* The position marker is drawn still: one ring, halo and crosshair,
     without the expanding pulse (a page about research should not move
     unless a figure needs it). Set STILL = false to restore the pulse. */
  const STILL = true;
  function drawFrame(now) {
    if (!W || !H) { rafId = null; return; }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base, 0, 0);
    if (visitor) {
      const [vx, vy] = visitor;
      const u = dpr * 0.6;
      const t = (REDUCE || STILL) ? 0.45 : ((now - t0) / PERIOD) % 1;

      ctx.save();
      ctx.lineCap = "round";
      for (let k = 0; k < ((REDUCE || STILL) ? 1 : RIPPLES); k++) {
        const phase = (t + k / RIPPLES) % 1;
        const amp = Math.sin(Math.PI * phase) * (1 - phase);
        if (amp <= 0.01) continue;
        ctx.strokeStyle = P.b1;
        ctx.globalAlpha = 0.75 * amp;
        ctx.lineWidth = (1.5 - 0.7 * phase) * dpr;
        ctx.beginPath();
        ctx.arc(vx, vy, (3 + REACH * phase) * u, 0, 6.2832);
        ctx.stroke();
      }

      /* halo, then core: the source sits above its own wake */
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = P.b1;
      ctx.beginPath(); ctx.arc(vx, vy, 6.5 * u, 0, 6.2832); ctx.fill();

      /* crosshair — four ticks clear of the core, so the position is
         legible even where the land mask is dense */
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = P.b1;
      ctx.lineWidth = 1 * dpr;
      const gap = 4.5 * u, arm = 8 * u;
      ctx.beginPath();
      ctx.moveTo(vx - arm, vy); ctx.lineTo(vx - gap, vy);
      ctx.moveTo(vx + gap, vy); ctx.lineTo(vx + arm, vy);
      ctx.moveTo(vx, vy - arm); ctx.lineTo(vx, vy - gap);
      ctx.moveTo(vx, vy + gap); ctx.lineTo(vx, vy + arm);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = P.paper;
      ctx.beginPath(); ctx.arc(vx, vy, 3.1 * u, 0, 6.2832); ctx.fill();
      ctx.fillStyle = P.b1;
      ctx.beginPath(); ctx.arc(vx, vy, 2.2 * u, 0, 6.2832); ctx.fill();
      ctx.restore();
    }
    if (visible && !REDUCE && !STILL && visitor) rafId = requestAnimationFrame(drawFrame);
    else rafId = null;
  }
  const kick = () => { if (!rafId) rafId = requestAnimationFrame(drawFrame); };
  const relocate = geo => {
    if (geo && Number.isFinite(geo.lon) && Number.isFinite(geo.lat) && W)
      visitor = lonLatToXY(geo.lon, geo.lat, W, H);
  };
  new IntersectionObserver(en => { visible = en[0].isIntersecting; if (visible) kick(); },
    { threshold: 0.1 }).observe(canvas);
  /* geo is stored as lon/lat and only projected at draw time, so a
     resize or a late first measurement re-places the pulse correctly */
  let lastGeo = null;
  buildBase(); kick();
  sizeWatch(canvas.parentElement);
  addEventListener("resize", () => { if (buildBase()) { relocate(lastGeo); kick(); } });
  REDRAW.push(() => { if (buildBase()) { relocate(lastGeo); kick(); } });

  /* First call POSTs to register this visit — exactly once per browser
     session (sessionStorage guard), so reloads and polls never inflate
     counts. Subsequent GETs are read-only. */
  /* ── readout ──────────────────────────────────────────────────────
     Counts arrive as a list of per-country totals, so the two headline
     numbers are derived here rather than sent. They tick up to their
     value the first time the strip is seen: a number that lands by
     counting reads as measured, and this one is. */
  const REGION = (() => {
    try { return new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "region" }); }
    catch (e) { return null; }
  })();
  const shown = {};
  /* counts are stated, not animated */
  function odometer(node, to) {
    if (!node) return;
    shown[node.id] = to;
    node.textContent = to.toLocaleString();
  }
  let statsSeen = false;
  const statsEl = el("tstats");
  if (statsEl) new IntersectionObserver(en => {
    if (en[0].isIntersecting) { statsSeen = true; paintStats(); }
  }, { threshold: 0.3 }).observe(statsEl);

  function paintStats() {
    if (!statsSeen) return;
    if (!loaded && statsEl && statsEl.classList.contains("offline")) {
      for (const id of ["tVisits", "tCountries"]) { const n = el(id); if (n) n.textContent = "—"; }
      const h = el("tHere"); if (h) h.textContent = "unavailable";
      return;
    }
    const total = Math.max(serverTotal, countries.reduce((a, c) => a + (c.count || 0), 0));
    odometer(el("tVisits"), total);
    odometer(el("tCountries"), countries.length);
    const here = el("tHere");
    if (!here) return;
    if (lastGeo) {
      const cc = (lastGeo.country || lastGeo.code || "").toUpperCase();
      const city = lastGeo.city || "";
      const name = cc && REGION ? (() => { try { return REGION.of(cc); } catch (e) { return cc; } })() : cc;
      here.textContent = [city, name].filter(Boolean).join(", ") || "somewhere on Earth";
    } else here.textContent = "locating…";
  }

  async function fetchTelemetry(registerHit = false) {
    try {
      const res = await fetch(TELEMETRY_ENDPOINT, { method: registerHit ? "POST" : "GET",
        signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (!res.ok) { offline(); return; }
      const data = await res.json();
      if (Number.isFinite(data.total)) serverTotal = data.total;
      if (data.countries && Array.isArray(data.countries)) { countries = data.countries; buildBase(); kick(); }
      if (data.current) { lastGeo = data.current; relocate(lastGeo); kick(); }
      loaded = true;
      /* the counts appear only once the service has answered; until then, or if
         it is unavailable, the map stands alone */
      if (statsEl) { statsEl.classList.remove("offline"); statsEl.hidden = false; }
      paintStats();
    } catch (e) {
      offline();
      /* The endpoint being down is an operational detail, not something
         to report to a reader. The map is drawn from the local land
         mask and stands on its own, so a failed fetch simply leaves the
         badges unpopulated and says nothing. */
    }
  }
  /* the counter never answered: replace the loading text with a plain
     statement rather than leaving "locating…" up indefinitely */
  let loaded = false;
  function offline() {
    if (loaded || !statsEl) return;
    statsEl.classList.add("offline");
    paintStats();
  }
  const HIT_KEY = "telemetry-hit";
  const already = sessionStorage.getItem(HIT_KEY) === "1";
  if (!already) sessionStorage.setItem(HIT_KEY, "1");
  fetchTelemetry(!already);
  /* poll only while the tab is visible; refresh immediately on return */
  setInterval(() => { if (!document.hidden) fetchTelemetry(false); }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fetchTelemetry(false); });
}

/* ═══ navigation — mark the entry for the section in view ══════
   Visibility of system status: on the home page the link of the
   section under the header carries aria-current="location". */
function initNav() {
  const links = [...document.querySelectorAll('.nav a[href^="#"]')];
  const secs = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if (!secs.length || typeof IntersectionObserver === "undefined") return;
  const seen = new Map();
  const io = new IntersectionObserver(en => {
    en.forEach(e => seen.set(e.target, e.isIntersecting));
    const cur = secs.find(s2 => seen.get(s2));
    links.forEach(a => {
      if (cur && a.getAttribute("href") === "#" + cur.id) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
  }, { rootMargin: "-30% 0px -60% 0px" });
  secs.forEach(s2 => io.observe(s2));
}

/* the "Model and numerics" panels open for printing */
function initPrint() {
  /* Paper is white: a page in the dark theme prints in the light one, so
     the canvases are repainted for paper too, and switches back after.
     The choice is not stored, so the visitor's theme is untouched. */
  let back = null;
  addEventListener("beforeprint", () => {
    document.querySelectorAll("details").forEach(d => { d.open = true; });
    if (document.documentElement.dataset.theme === "dark") { back = "dark"; applyTheme("light", false); }
  });
  addEventListener("afterprint", () => { if (back) { applyTheme(back, false); back = null; } });
}

/* ═══ slider a11y — announce the formatted value, not the raw one ═ */
function initSliderA11y() {
  document.querySelectorAll('input[type="range"]').forEach(input => {
    /* WebKit has no ::-moz-range-progress equivalent, so the filled
       portion of the track is a gradient stop driven from here. Firefox
       paints its own progress pseudo-element and ignores --fill. */
    const paint = () => {
      const min = +input.min || 0;
      const max = input.max === "" ? 100 : +input.max;
      const span = max - min;
      input.style.setProperty("--fill", span ? ((+input.value - min) / span).toFixed(4) : 0);
    };
    paint();
    input.addEventListener("input", paint);

    const out = input.parentElement.querySelector("output");
    if (!out) return;
    const sync = () => input.setAttribute("aria-valuetext", out.textContent.trim());
    sync();
    input.addEventListener("input", () => requestAnimationFrame(sync));
  });
}

/* ══ motion: indicators and readouts that follow the page's state ══ */
/* ══ math and punctuation stay on one line ═════════════════════
   KaTeX renders inline math as inline blocks, after which a browser may
   break the line before a following comma or full stop, or after an
   opening parenthesis. Each formula is wrapped together with the
   punctuation that touches it. Called by the KaTeX loader once the
   formulas exist. */
window.glueMath = () => {
  document.querySelectorAll(".katex").forEach(k => {
    if (k.closest(".katex-display, .eqd, .nw")) return;
    const after = k.nextSibling, before = k.previousSibling;
    /* a closing punctuation mark, or a unit joined by a no-break space */
    const tail = after && after.nodeType === 3 ? (after.textContent.match(/^(\u00a0[^\s,.;:)]+)?[,.;:)\]]*/) || [""])[0] : "";
    const head = before && before.nodeType === 3 ? (before.textContent.match(/[(\[]$/) || [""])[0] : "";
    if (!tail && !head) return;
    const box = document.createElement("span");
    box.className = "nw";
    k.replaceWith(box);
    if (head) { before.textContent = before.textContent.slice(0, -head.length); box.append(head); }
    box.append(k);
    if (tail) { after.textContent = after.textContent.slice(tail.length); box.append(tail); }
  });
};

/* ══ line breaks ════════════════════════════════════════════════
   A line may not break inside a hyphenated compound (infinite-layer,
   two-dimensional), inside a name joined by an en dash
   (Bistritzer–MacDonald), or between a number and its unit. Applied
   to the running text of the page; formulas are kept whole by CSS. */
function glueWords(root) {
  const RE = /([\p{L}\p{N}]+(?:[-\u2013][\p{L}\p{N}]+)+|\d[\d.,]*\u00a0?\s?(?:eV|meV|nm|K|%|°)(?![\p{L}]))/gu;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => {
      const p = n.parentElement;
      if (!p || p.closest(".katex, .nw, script, style, code, pre, canvas, .legend, option, title")) return NodeFilter.FILTER_REJECT;
      if (/\\[()[\]]/.test(n.textContent)) return NodeFilter.FILTER_REJECT;   /* unrendered formula */
      return RE.test(n.textContent) ? (RE.lastIndex = 0, NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_REJECT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  /* In display text a no-wrap element would stop the browser from balancing
     the lines, so there the compound is kept whole by its characters
     instead: a non-breaking hyphen, a word joiner around an en dash and a
     no-break space before a unit. */
  const keep = h => h.replace(/-/g, "\u2011").replace(/\u2013/g, "\u2060\u2013\u2060")
    .replace(/(\d)\s(?=\D)/, "$1\u00a0");
  for (const n of nodes) {
    if (n.parentElement.closest(DISPLAY)) { n.textContent = n.textContent.replace(RE, keep); continue; }
    const s = n.textContent, frag = document.createDocumentFragment();
    let last = 0;
    s.replace(RE, (hit, _g, i) => {
      if (i > last) frag.append(s.slice(last, i));
      const span = document.createElement("span");
      span.className = "nw"; span.textContent = hit.replace(/(\d)\s(?=\D)/, "$1\u00a0");
      frag.append(span); last = i + hit.length;
      return hit;
    });
    if (last < s.length) frag.append(s.slice(last));
    n.replaceWith(frag);
  }
}

/* ══ phrase glue ════════════════════════════════════════════════
   Short display text (titles, questions, labels, buttons) is balanced
   and breaks only between phrases: an article, preposition or
   conjunction is joined to the word after it by a no-break space, so no
   line of a title ends on "the", "of" or "and". Paragraphs, large or
   small, fill each line before breaking (PARA below). */
const DISPLAY = "h1, h2, h3, .question, .kicker, .entry-title, .sim-name, .address, " +
  ".projects dt, .specs dd, .skills dt, .btn, .index td:first-child a, .tk, .lk, .lv, .fig-results dt, .sub-h";
/* paragraphs set in large type; only their last two words are tied */
const PARA = ".statement, .lead, .note";
const SHORT = /(?<=^|\s)(a|an|the|my|our|your|his|her|its|their|this|these|those|each|every|both|such|of|in|on|at|to|for|and|or|nor|but|with|by|from|as|into|onto|than|about|after|against|along|among|around|before|behind|below|between|beyond|during|over|per|through|towards?|under|via|within|without|I|we)\s+(?=\S|$)/gi;
function gluePhrases(root) {
  root.querySelectorAll(DISPLAY).forEach(el => {
    el.querySelectorAll(".nw").forEach(nw => {
      if (nw.querySelector(".katex, *")) return;
      nw.replaceWith(nw.textContent.replace(/ /g, "\u00a0").replace(/-/g, "\u2011")
        .replace(/\u2013/g, "\u2060\u2013\u2060"));
    });
    el.normalize();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest(".katex, script, style") || /\\[()[\]]/.test(n.textContent)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) n.textContent = n.textContent.replace(SHORT, "$1\u00a0");
    lastTie(el, nodes);
  });
  /* a paragraph in large type keeps only one rule: its last word is never
     alone on a line when the last two words are short */
  root.querySelectorAll(PARA).forEach(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: n => n.parentElement.closest(".katex, script, style") || /\\[()[\]]/.test(n.textContent)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    lastTie(el, nodes, true);
  });
  fitTies();
}
/* in text of four or more words, the last space becomes a candidate tie */
function lastTie(el, nodes, para) {
  if (el.textContent.trim().split(/\s+/).length < 4) return;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const t = nodes[i].textContent.trimEnd(), k = t.lastIndexOf(" ");
    if (k > 0) { TIES.push({ el, node: nodes[i], k, para }); return; }
    if (t.trim()) return;
  }
}

/* The last pair of a display text or large-type paragraph is tied by a
   no-break space, so no line holds one word alone. The tie is dropped where
   the pair would be wider than its box (a long pair on a phone) and, in a
   paragraph, where carrying the pair down would leave the line above it
   more than a third empty: a full line matters more than a lone last word.
   Re-evaluated when the window width changes, because type sizes scale. */
const TIES = [];
function fitTies() {
  const set = (t, ch) => { const s = t.node.textContent; t.node.textContent = s.slice(0, t.k) + ch + s.slice(t.k + 1); };
  TIES.forEach(t => set(t, "\u00a0"));
  const vw = document.documentElement.clientWidth;   /* one layout pass for all checks */
  const rect = (n, i) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return r.getClientRects()[0]; };
  const drop = TIES.filter(t => {
    if (t.el.scrollWidth > t.el.clientWidth + 1 || t.el.getBoundingClientRect().right > vw + 1) return true;
    if (!t.para) return false;
    const txt = t.node.textContent, p0 = txt.lastIndexOf(" ", t.k - 1) + 1;
    if (p0 < 2) return false;                        /* the word before lies in another node */
    const a = rect(t.node, p0 - 2), b = rect(t.node, p0);
    if (!a || !b || Math.abs(b.top - a.top) < 4) return false;   /* no break before the pair */
    const box = t.el.getBoundingClientRect(), cs = getComputedStyle(t.el);
    const right = box.left + t.el.clientWidth - parseFloat(cs.paddingRight);
    return right - a.right > t.el.clientWidth / 3;
  });
  drop.forEach(t => set(t, " "));
}

/* Running text: a one-letter word ("a", "I") stays with the next word. */
function glueBody(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => n.parentElement.closest(".katex, script, style, canvas, .legend, option")
      || /\\[()[\]]/.test(n.textContent) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) n.textContent = n.textContent.replace(/(?<=^|\s)(a|A|I)\s+(?=\S|$)/g, "$1\u00a0");
}

/* ══ boot ═════════════════════════════════════════════════════ */
function boot() {
  if (el("year")) el("year").textContent = new Date().getFullYear();
  if (document.querySelector("main")) glueWords(document.querySelector("main"));
  gluePhrases(document);
  glueBody(document.querySelector("main"));
  initTheme();
  initLoader();
  initTerms();
  initTelemetry();
  initNav();
  initPrint();
  initSliderA11y();
  let rt;
  let lastW = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth !== lastW) { lastW = innerWidth; fitTies(); } redrawAll(); }, 180); });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

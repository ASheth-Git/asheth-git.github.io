/* ================================================================
   PORTFOLIO SELECTION WITH SECTOR LIMITS — page script
   ----------------------------------------------------------------
   Two modes, one interface:

   PUBLIC (default):
     Bundled illustrative data and a single-flip simulated annealer,
     so the page works on a static host. This solver is generic; it
     is not the private engine.

   PRIVATE ENGINE:
     Set CONFIG.backendURL to your solver's endpoint. The GUI then
     POSTs the problem and renders your engine's results and trace.
     Contract (see README.md):
       POST {backendURL}/solve
         body: { tickers, dateFrom, dateTo, params:{K, maxSector, lambda, epochs} }
         resp: { selection:[tickers], trace:[energyPerStep],
                 metrics:{return, vol, sharpe, hhi, maxSector} }
   No calculation code from the private engine lives here.
   ================================================================ */
"use strict";

const CONFIG = {
  backendURL: null,          // e.g. "http://127.0.0.1:8000" for production mode
};

/* ================================================================
   Illustrative data: expected annual returns and sector labels.
   Not market data, and not for investment decisions.
   ================================================================ */
const SNAPSHOT = {
  AAPL: { name: "Apple Inc.",             sector: "Technology",        ret: 0.339 },
  TSLA: { name: "Tesla, Inc.",            sector: "Consumer cyclical", ret: 0.721 },
  MSFT: { name: "Microsoft Corporation",  sector: "Technology",        ret: 0.164 },
  PFE:  { name: "Pfizer, Inc.",           sector: "Healthcare",        ret: -0.032 },
  XOM:  { name: "Exxon Mobil Corporation",sector: "Energy",            ret: 0.085 },
  V:    { name: "Visa Inc.",              sector: "Financial services",ret: 0.221 },
  JNJ:  { name: "Johnson & Johnson",      sector: "Healthcare",        ret: 0.078 },
  AMZN: { name: "Amazon.com, Inc.",       sector: "Consumer cyclical", ret: 0.432 },
  JPM:  { name: "JPMorgan Chase & Co.",  sector: "Financial services",ret: 0.384 },
  NVDA: { name: "Nvidia Corporation",     sector: "Technology",        ret: 0.902 },
};

const PRESETS = {
  balanced:     { K: 5, maxSector: 40,  lambda: 0.5,  epochs: 1000 },
  growth:       { K: 6, maxSector: 60,  lambda: 0.2,  epochs: 1000 },
  conservative: { K: 5, maxSector: 40,  lambda: 0.85, epochs: 1500 },
};

/* deterministic random-number generator, so the covariance matrix is reproducible */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* synthetic covariance: sector-block correlation on top of
   individual volatilities scaled with |return| */
function buildCov(tickers) {
  const rng = mulberry32(20240101);
  const n = tickers.length;
  const vol = tickers.map(t => 0.18 + 0.35 * Math.abs(SNAPSHOT[t].ret) + 0.05 * rng());
  const cov = [];
  for (let i = 0; i < n; i++) {
    cov.push(new Array(n));
    for (let j = 0; j < n; j++) {
      if (i === j) { cov[i][j] = vol[i] * vol[i]; continue; }
      const sameSector = SNAPSHOT[tickers[i]].sector === SNAPSHOT[tickers[j]].sector;
      const rho = (sameSector ? 0.55 : 0.22) + 0.1 * (rng() - 0.5);
      cov[i][j] = rho * vol[i] * vol[j];
    }
  }
  /* symmetrize (rng calls above break symmetry) */
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const v = 0.5 * (cov[i][j] + cov[j][i]);
      cov[i][j] = cov[j][i] = v;
    }
  return cov;
}

/* ================================================================
   Public solver — simulated annealing on the QUBO
     E(x) = −Σ h_i x_i + λ Σ J_ij x_i x_j
            + A (Σ x_i − K)² + B Σ_sectors max(0, n_s − cap_s)²
   Single-flip Metropolis, geometric cooling. Generic by design.
   ================================================================ */
function demoAnneal(tickers, params, onStep, onDone) {
  const n = tickers.length;
  const cov = buildCov(tickers);
  const h = tickers.map(t => SNAPSHOT[t].ret);
  const { K, lambda, epochs } = params;
  const capCount = Math.max(1, Math.floor((params.maxSector / 100) * K + 1e-9));
  const sectors = tickers.map(t => SNAPSHOT[t].sector);
  const sectorNames = [...new Set(sectors)];
  const A = 0.8, B = 0.8;                    // constraint penalty weights
  const RISK_SCALE = 5;                      // sets the units of the risk term so
                                             // that lambda spans a visible range
  const rng = mulberry32(Date.now() & 0xffffffff);

  let x = new Array(n).fill(0);
  /* start from a random feasible-ish state: K random picks */
  const order = [...Array(n).keys()].sort(() => rng() - 0.5);
  for (let i = 0; i < Math.min(K, n); i++) x[order[i]] = 1;

  function energy(state) {
    let e = 0, count = 0;
    const perSector = Object.fromEntries(sectorNames.map(s => [s, 0]));
    for (let i = 0; i < n; i++) {
      if (!state[i]) continue;
      count++; perSector[sectors[i]]++;
      e -= h[i];
      for (let j = i + 1; j < n; j++)
        if (state[j]) e += RISK_SCALE * lambda * cov[i][j];
      e += 0.5 * RISK_SCALE * lambda * cov[i][i];
    }
    e += A * (count - K) * (count - K);
    for (const s of sectorNames) {
      const over = perSector[s] - capCount;
      if (over > 0) e += B * over * over;
    }
    return e;
  }

  let E = energy(x);
  let best = { E, x: [...x] };
  let T = 1.0;
  const Tend = 0.005;
  const cool = Math.pow(Tend / T, 1 / epochs);
  let step = 0;
  const trace = [];

  function tick() {
    /* a handful of Metropolis steps per frame keeps the animation legible */
    const perFrame = Math.max(1, Math.round(epochs / 240));
    for (let r = 0; r < perFrame && step < epochs; r++, step++) {
      const i = (rng() * n) | 0;
      x[i] ^= 1;
      const Enew = energy(x);
      const dE = Enew - E;
      if (dE <= 0 || rng() < Math.exp(-dE / T)) {
        E = Enew;
        if (E < best.E) best = { E, x: [...x] };
      } else {
        x[i] ^= 1;                            // reject: undo flip
      }
      T *= cool;
      trace.push(E);
    }
    onStep({ step, epochs, T, E, bestE: best.E, trace });
    if (step < epochs) requestAnimationFrame(tick);
    else onDone({ selection: tickers.filter((_, i) => best.x[i]), trace, cov, tickers });
  }
  requestAnimationFrame(tick);
}

/* ================================================================
   METRICS — equal-weight portfolio over the selected assets
   ================================================================ */
function computeMetrics(selection, cov, tickers) {
  const k = selection.length;
  if (!k) return null;
  const idx = selection.map(t => tickers.indexOf(t));
  const w = 1 / k;
  const ret = selection.reduce((s, t) => s + SNAPSHOT[t].ret, 0) / k;
  let varp = 0;
  for (const i of idx) for (const j of idx) varp += w * w * cov[i][j];
  const vol = Math.sqrt(Math.max(varp, 0));
  const perSector = {};
  for (const t of selection)
    perSector[SNAPSHOT[t].sector] = (perSector[SNAPSHOT[t].sector] || 0) + w;
  const hhi = Object.values(perSector).reduce((s, v) => s + v * v, 0);
  const maxSector = Math.max(...Object.values(perSector));
  return { ret, vol, sharpe: vol > 0 ? ret / vol : 0, hhi, maxSector, perSector };
}

/* ================================================================
   PAGE — controls, plots, results (site design system; plot.js)
   ================================================================ */
const $ = id => document.getElementById(id);
const ui = {
  k: $("kSlider"), kOut: $("kOut"), sec: $("sectorSlider"), secOut: $("sectorOut"),
  lam: $("lambdaSlider"), lamOut: $("lambdaOut"), ep: $("epochSlider"), epOut: $("epochOut"),
  solve: $("solveBtn"), status: $("statusText"), best: $("bestOut"),
  trace: $("traceCanvas"), sectors: $("sectorCanvas"), rows: $("assetRows"),
  cards: { sel: $("mSelected"), ret: $("mReturn"), vol: $("mVol"), sharpe: $("mSharpe"), hhi: $("mHHI"), sector: $("mSector") },
};
const T_START = 1.0, T_END = 0.005;
const pct = v => (100 * v).toFixed(1) + " %";

function readParams() {
  return { K: +ui.k.value, maxSector: +ui.sec.value, lambda: +ui.lam.value, epochs: +ui.ep.value };
}
function readUniverse() {
  return [...document.querySelectorAll('input[name="asset"]:checked')].map(b => b.value).filter(t => SNAPSHOT[t]);
}
function labels() {
  ui.kOut.textContent = ui.k.value;
  ui.secOut.textContent = ui.sec.value + " %";
  ui.lamOut.textContent = (+ui.lam.value).toFixed(2);
  ui.epOut.textContent = ui.ep.value;
}

/* presets set the four parameters; moving a slider afterwards clears the selection */
function setPreset(name) {
  document.querySelectorAll("[data-preset]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.preset === name)));
}
document.querySelectorAll("[data-preset]").forEach(btn => btn.addEventListener("click", () => {
  const p = PRESETS[btn.dataset.preset];
  ui.k.value = p.K; ui.sec.value = p.maxSector; ui.lam.value = p.lambda; ui.ep.value = p.epochs;
  [ui.k, ui.sec, ui.lam, ui.ep].forEach(s => s.dispatchEvent(new Event("input")));
  setPreset(btn.dataset.preset);
}));
[ui.k, ui.sec, ui.lam, ui.ep].forEach(s => s.addEventListener("input", e => {
  labels();
  if (e.isTrusted) setPreset(null);
  if (s === ui.ep) paint();
}));

/* ---------------- plots ---------------- */
let state = { trace: [], best: null, result: null, params: readParams() };
function drawTraceFig() {
  const g = surface(ui.trace), { c } = g, tr = state.trace, steps = Math.max(tr.length, +ui.ep.value);
  let lo = 0, hi = 1;
  if (tr.length) { lo = Math.min(...tr); hi = Math.max(...tr); }
  const pad = (hi - lo) * .1 + 1e-6; lo -= pad; hi += pad;
  const tx = niceTicks(0, steps, 4);
  const { X, Y } = axes(g, { lo: 0, hi: steps, ticks: tx.ticks, fmt: v => String(Math.round(v)), title: "Metropolis step" },
    Object.assign({ lo, hi, title: "Energy $E$" }, tickSet(lo, hi, 4)));
  /* temperature on the upper axis: T(n) = T_start (T_end/T_start)^(n/N) */
  const nOf = T => steps * Math.log(T / T_START) / Math.log(T_END / T_START);
  c.fillStyle = P.soft; c.strokeStyle = P.ink; c.lineWidth = 1; c.textBaseline = "bottom";
  [0.1, 0.01].forEach(T => {
    const n = nOf(T), x = Math.round(X(n)) + .5;
    c.globalAlpha = .5; c.beginPath(); c.moveTo(x, g.y); c.lineTo(x, g.y - 4); c.stroke(); c.globalAlpha = 1;
    rich(c, "$T$ = " + T, x, g.y - 6, 12, "center");
  });
  if (!tr.length) return;
  if (state.best !== null) {
    const y = Y(state.best);
    c.strokeStyle = P.ink; c.lineWidth = 1.2; c.setLineDash([6, 4]);
    c.beginPath(); c.moveTo(g.x, y); c.lineTo(g.x + g.pw, y); c.stroke(); c.setLineDash([]);
  }
  c.save(); c.beginPath(); c.rect(g.x, g.y, g.pw, g.ph); c.clip();
  c.strokeStyle = P.b1; c.lineWidth = 1.5; c.lineJoin = "round"; c.beginPath();
  const stride = Math.max(1, Math.floor(tr.length / (2 * g.pw)));
  for (let i = 0; i < tr.length; i += stride) { const x = X(i + 1), y = Y(tr[i]); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke(); c.restore();
}
function drawSectorFig() {
  const g = surface(ui.sectors), { c } = g, cap = +ui.sec.value;
  const names = [...new Set(Object.values(SNAPSHOT).map(a => a.sector))];
  const w = state.result ? state.result.perSector : {};
  const tx = [0, 20, 40, 60, 80, 100];
  const { X } = axes(g, { lo: 0, hi: 100, ticks: tx, fmt: v => String(v), minor: [10, 30, 50, 70, 90], title: "Sector weight (%)" },
    { lo: 0, hi: names.length, ticks: [] });
  const band = g.ph / names.length;
  /* the maximum share first, so that the labels are drawn over it */
  const xc = Math.round(X(cap)) + .5;
  c.strokeStyle = P.ink; c.lineWidth = 1.2; c.setLineDash([5, 4]);
  c.beginPath(); c.moveTo(xc, g.y); c.lineTo(xc, g.y + g.ph); c.stroke(); c.setLineDash([]);
  names.forEach((nm, i) => {
    const y0 = g.y + i * band, v = 100 * (w[nm] || 0);
    c.font = FONT(13); const tw = c.measureText(nm).width;
    c.fillStyle = P.paper; c.fillRect(g.x + 4, y0 + band * .16 - 2, tw + 8, 18);
    c.fillStyle = P.ink; c.textBaseline = "top";
    rich(c, nm, g.x + 8, y0 + band * .16, 13);
    c.fillStyle = v > cap + 1e-6 ? P.b2 : P.b1;
    if (v > 0) c.fillRect(g.x, y0 + band * .5, X(v) - g.x, band * .28);
    c.fillStyle = P.soft; c.textBaseline = "middle";
    if (state.result) rich(c, v.toFixed(0) + " %", Math.min(X(v) + 6, g.x + g.pw - 40), y0 + band * .64, 12);
  });
}
function paint() { drawTraceFig(); drawSectorFig(); }

/* ---------------- results ---------------- */
function renderResults(selection, cov, tickers, params) {
  const m = computeMetrics(selection, cov, tickers);
  if (!m) return;
  state.result = m;
  ui.cards.sel.textContent = selection.length + " of " + tickers.length;
  ui.cards.ret.textContent = pct(m.ret);
  ui.cards.vol.textContent = pct(m.vol);
  ui.cards.sharpe.textContent = m.sharpe.toFixed(2);
  ui.cards.hhi.textContent = (1 - m.hhi).toFixed(2);
  ui.cards.sector.textContent = pct(m.maxSector);
  const w = 1 / selection.length;
  ui.rows.innerHTML = [...selection].sort((a, b) => SNAPSHOT[b].ret - SNAPSHOT[a].ret).map(t => `
      <tr><td>${esc(t)}</td><td>${esc(SNAPSHOT[t].name)}</td><td>${esc(SNAPSHOT[t].sector)}</td>
      <td class="num">${pct(SNAPSHOT[t].ret).replace("-", "−")}</td><td class="num">${pct(w)}</td></tr>`).join("");
  paint();
}
function esc(t) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML; }

/* ---------------- solve ---------------- */
let running = false;
async function solve() {
  if (running) return;
  const tickers = readUniverse(), params = readParams();
  if (tickers.length < 2) { ui.status.textContent = "select at least two assets"; return; }
  if (params.K > tickers.length) params.K = tickers.length;
  running = true; ui.solve.classList.add("busy"); ui.solve.setAttribute("aria-busy", "true");
  ui.status.textContent = "running"; state = { trace: [], best: null, result: null, params };
  const finish = () => { running = false; ui.solve.classList.remove("busy"); ui.solve.removeAttribute("aria-busy"); };

  if (CONFIG.backendURL) {
    try {
      const res = await fetch(CONFIG.backendURL.replace(/\/$/, "") + "/solve", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tickers, dateFrom: $("dateFrom").value, dateTo: $("dateTo").value, params }),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const out = await res.json();
      state.trace = out.trace || [];
      state.best = state.trace.length ? Math.min(...state.trace) : null;
      renderResults(out.selection, buildCov(tickers), tickers, params);
      ui.best.textContent = state.best === null ? "—" : fmt(state.best, 4);
      ui.status.textContent = "complete";
    } catch (e) {
      ui.status.textContent = "engine not reachable (" + e.message + ")";
    }
    finish(); return;
  }

  demoAnneal(tickers, params,
    ({ step, epochs, bestE, trace }) => {
      state.trace = trace; state.best = bestE;
      ui.best.textContent = fmt(bestE, 4);
      ui.status.textContent = "step " + step + " of " + epochs;
      paint();
    },
    ({ selection, cov, tickers: tk }) => {
      renderResults(selection, cov, tk, params);
      ui.status.textContent = "complete";
      finish();
    });
}
ui.solve.addEventListener("click", solve);
if (CONFIG.backendURL) $("dateRow").hidden = false;

labels();
REDRAW.push(paint);
sizeWatch(ui.trace.parentElement);
paint();
if (typeof IntersectionObserver !== "undefined") {
  const io = new IntersectionObserver(en => { if (en[0].isIntersecting) { io.disconnect(); solve(); } }, { threshold: .2 });
  io.observe(ui.trace);
}

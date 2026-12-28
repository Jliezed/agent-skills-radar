"use strict";

const $ = (s) => document.querySelector(s);
const DAY = 86400000;
const PAGE_SIZE = 25;
const STAR_STEPS = [50, 100, 250, 500, 1000, 5000, 10000];
const REDUCED_MOTION = matchMedia("(prefers-reduced-motion: reduce)").matches;

let DATA = null;
let TODAY = null;
const state = {
  q: "", agent: "", cat: "", lang: "", stars: 0, pushed: 0, created: 0, hide: false, products: false,
  win: "g7", metric: "abs", newWin: 30, newSort: "stars", newShown: 0, sort: "stars", asc: false, page: 0,
};

// ------------------------------------------------------------ helpers

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const fmt = (n) => (n == null ? "–" : n.toLocaleString("en-US"));
function compact(n) {
  if (n == null) return "–";
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K";
  return n.toLocaleString("en-US");
}
const daysAgo = (iso) => Math.floor((TODAY - Date.parse(iso)) / DAY);
const repoUrl = (name) => "https://github.com/" + name.split("/").map(encodeURIComponent).join("/");
const monthLabel = (ym, opts = { month: "short", year: "numeric" }) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { ...opts, timeZone: "UTC" });
};
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;

function repoNameHtml(name, link = true) {
  const [owner, repo] = name.split("/");
  const inner = `<span class="owner">${esc(owner)}/</span>${esc(repo)}`;
  return link ? `<a class="repo-name" href="${repoUrl(name)}" target="_blank" rel="noopener">${inner}</a>`
              : `<span class="repo-name">${inner}</span>`;
}
// Each agent's label gets its own color (see .chips.tone in style.css).
const AGENT_TONE = {
  "Claude": "claude", "Codex / OpenAI": "codex", "Gemini": "gemini", "Cursor": "cursor",
  "GitHub Copilot": "copilot", "Windsurf": "windsurf", "Cline / Roo": "cline", "OpenCode": "opencode",
};
// Each category's label gets its own color too: outlined, where agents are filled.
const CAT_TONE = {
  "Coding & dev tools": "coding", "Agent frameworks & tooling": "agents", "Marketing & content": "marketing",
  "Frontend & design": "frontend", "Research & knowledge": "research", "Collections & lists": "collections",
  "Productivity & automation": "productivity", "Data & analytics": "data", "Security": "security",
  "Documents & office": "documents", "DevOps & cloud": "devops",
};
const catChip = (c) => `<span class="chip cat" data-c="${CAT_TONE[c] || "other"}">${esc(c)}</span>`;
const agentChip = (a) => `<span class="chip" data-a="${AGENT_TONE[a] || "other"}">${esc(a)}</span>`;
const KIND_LABEL = { product: "Product with a skill", about: "About skills" };
const chipsHtml = (r) =>
  `<div class="chips tone">${r.agents.map(agentChip).join("")}${catChip(r.cat)}` +
  (KIND_LABEL[r.kind] ? `<span class="chip kind" title="${r.kind === "product"
    ? "A product that also ships a skill, but isn't mainly about skills"
    : "No skill files: a list, spec, guide or tool about skills"}">${KIND_LABEL[r.kind]}</span>` : "") + `</div>`;

const tip = $("#tooltip");
function showTip(x0, y0, html) {
  tip.innerHTML = html;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let x = x0 + 14, y = y0 + 14;
  if (x + r.width > innerWidth - 8) x = x0 - r.width - 14;
  if (y + r.height > innerHeight - 8) y = y0 - r.height - 14;
  tip.style.left = x + "px";
  tip.style.top = y + "px";
}
const hideTip = () => { tip.hidden = true; };

// ------------------------------------------------------------ filtering

function matches(r, except) {
  if (state.q && !r._text.includes(state.q)) return false;
  if (except !== "agent" && state.agent && !r.agents.includes(state.agent)) return false;
  if (except !== "cat" && state.cat && r.cat !== state.cat) return false;
  if (state.lang && (r.lang || "(none)") !== state.lang) return false;
  if (state.stars && r.stars < state.stars) return false;
  if (state.pushed && (!r.pushed || daysAgo(r.pushed) > state.pushed)) return false;
  // created > 0: at most that many days old; created < 0: older than that
  if (except !== "created" && state.created > 0 && daysAgo(r.created) > state.created) return false;
  if (except !== "created" && state.created < 0 && daysAgo(r.created) <= -state.created) return false;
  if (state.hide && (r.fork || r.archived)) return false;
  if (!state.products && r.kind === "product") return false;
  return true;
}
const filtered = (except) => DATA.repos.filter((r) => matches(r, except));
// The search matches a trimmed, lowercased copy; the box keeps what was typed.
const normQ = (v) => String(v ?? "").trim().toLowerCase();
const anyFilter = () => !!(state.q || state.agent || state.cat || state.lang || state.stars || state.pushed || state.created || state.hide || state.products);

// ------------------------------------------------------------ URL state

const URL_KEYS = ["q", "agent", "cat", "lang", "stars", "pushed", "created", "hide", "products"];
const NUM_KEYS = ["stars", "pushed", "created"];
function readUrl() {
  const p = new URLSearchParams(location.search);
  for (const k of URL_KEYS) {
    if (!p.has(k)) continue;
    const v = p.get(k);
    state[k] = k === "q" ? normQ(v) : NUM_KEYS.includes(k) ? Number(v) || 0 : k === "hide" || k === "products" ? v === "1" : v;
  }
}
function writeUrl() {
  const p = new URLSearchParams();
  for (const k of URL_KEYS) {
    const v = state[k];
    if (v) p.set(k, v === true ? "1" : v);
  }
  const qs = p.toString();
  history.replaceState(null, "", (qs ? "?" + qs : location.pathname) + location.hash);
}

// ------------------------------------------------------------ lede

function renderLede(rows) {
  const stars = rows.reduce((s, r) => s + r.stars, 0);
  const new30 = rows.filter((r) => daysAgo(r.created) <= 30).length;
  const b = DATA.baselines["7d"];
  const gained = rows.reduce((s, r) => s + (r.g7 || 0), 0);
  const scope = anyFilter() ? "match your filters" : `have at least ${DATA.min_stars} stars`;
  let html = `<strong>${fmt(rows.length)}</strong> GitHub repositories about Claude skills and other agent skills ${scope}, ` +
    `with <strong>${compact(stars)}</strong> stars between them. <strong>${fmt(new30)}</strong> were created in the last 30 days`;
  html += b ? `, and together they gained <strong>${compact(gained)}</strong> stars in the last ${plural(b.days, "day")}.` : ".";
  if (anyFilter()) html += ` <button type="button" class="link" data-clear>Clear filters</button>`;
  $("#lede").innerHTML = html;
}

// ------------------------------------------------------------ star field

const sky = { canvas: $("#sky"), pts: [], hover: null, reveal: 1, w: 0, h: 0 };

function skyGeometry() {
  const c = sky.canvas;
  const w = c.clientWidth, h = c.clientHeight;
  if (!w) return false;  // on another page: measured again when the overview opens
  const dpr = devicePixelRatio || 1;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  sky.w = w; sky.h = h; sky.dpr = dpr;

  // x: creation date, from the 2nd-percentile repo (rounded down to a quarter) to today
  const created = DATA.repos.map((r) => Date.parse(r.created)).sort((a, b) => a - b);
  const p2 = new Date(created[Math.floor(created.length * 0.02)]);
  const x0 = Date.UTC(p2.getUTCFullYear(), Math.floor(p2.getUTCMonth() / 3) * 3, 1);
  const x1 = TODAY + 5 * DAY;
  // y: log10(stars)
  const maxStars = Math.max(...DATA.repos.map((r) => r.stars));
  const y0 = Math.log10(DATA.min_stars) - 0.05, y1 = Math.log10(maxStars) + 0.12;
  const L = 44, R = 10, T = 18, B = 26, EARLY = 26;  // EARLY: strip for repos older than x0
  const PL = L + EARLY;
  sky.plot = { L, PL, R, T, B, x0, x1, y0, y1, early: created[0] < x0 };
  sky.X = (t) => PL + ((t - x0) / (x1 - x0)) * (w - PL - R);
  sky.Y = (s) => T + (1 - (Math.log10(s) - y0) / (y1 - y0)) * (h - T - B);
  sky.pts = DATA.repos.map((r, i) => {
    const t = Date.parse(r.created);
    // older repos sit in the "Earlier" strip, spread with a stable pseudo-random offset
    const x = t < x0 ? L + 6 + ((i * 7919) % 97) / 97 * (EARLY - 12) : sky.X(t);
    return {
      r, x, y: sky.Y(r.stars),
      rad: (0.9 + Math.min(4.2, Math.sqrt(r.stars / DATA.min_stars) * 0.22)) * Math.max(0.55, Math.min(1, w / 1000)),
      t: Math.max(0, (t - x0) / (x1 - x0)),
    };
  });
  return true;
}

function drawSky() {
  if (!DATA || !sky.w) return;
  const { canvas, w, h, dpr, plot } = sky;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.font = `12px ${getComputedStyle(document.body).fontFamily}`;

  // gridlines + y ticks (log scale)
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  for (let e = Math.ceil(plot.y0); e <= Math.floor(plot.y1); e++) {
    const y = sky.Y(10 ** e);
    ctx.strokeStyle = "rgba(238,240,250,0.08)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(plot.L, y + 0.5); ctx.lineTo(w - plot.R, y + 0.5); ctx.stroke();
    ctx.fillStyle = "#7f87ae";
    ctx.fillText(compact(10 ** e), plot.L - 8, y);
  }
  // x ticks: each January and July
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if (plot.early) {
    ctx.fillStyle = "#7f87ae";
    ctx.fillText("Earlier", plot.L + 13, h - 6);
    ctx.strokeStyle = "rgba(238,240,250,0.10)";
    ctx.beginPath(); ctx.moveTo(plot.PL - 3.5, plot.T); ctx.lineTo(plot.PL - 3.5, h - plot.B); ctx.stroke();
  }
  // Jan and Jul labels on wide screens; only the year at each January on narrow ones
  const start = new Date(plot.x0);
  const narrow = w < 640;
  for (let d = new Date(Date.UTC(start.getUTCFullYear(), 0, 1)); d.getTime() <= plot.x1; d.setUTCMonth(d.getUTCMonth() + 6)) {
    if (d.getTime() < plot.x0 || (narrow && d.getUTCMonth() !== 0)) continue;
    const x = sky.X(d.getTime());
    if (x < plot.PL + 20 || x > w - 30) continue;
    ctx.fillStyle = "#7f87ae";
    ctx.fillText(narrow ? String(d.getUTCFullYear()) : monthLabel(d.toISOString().slice(0, 7)), x, h - 6);
  }

  // dots: non-matching first (faint), matching on top (starlight)
  const on = [], off = [];
  for (const p of sky.pts) {
    if (p.t > sky.reveal) continue;
    (p.match ? on : off).push(p);
  }
  const focused = off.length > 0;  // a filter is on: fade the rest harder, enlarge the matches
  ctx.fillStyle = focused ? "rgba(160,170,215,0.11)" : "rgba(160,170,215,0.16)";
  for (const p of off) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, p.rad * 0.8), 0, 7); ctx.fill(); }
  for (const p of on) {
    ctx.fillStyle = focused || p.rad > 3.5 ? "rgba(245,207,107,0.95)" : "rgba(245,207,107,0.72)";
    ctx.beginPath(); ctx.arc(p.x, p.y, focused ? Math.max(2.2, p.rad * 1.15) : p.rad, 0, 7); ctx.fill();
  }
  // the brightest ones get a soft halo
  ctx.fillStyle = "rgba(245,207,107,0.10)";
  for (const p of on) if (p.rad > 4.6) { ctx.beginPath(); ctx.arc(p.x, p.y, p.rad * 2, 0, 7); ctx.fill(); }

  if (sky.hover) {
    const p = sky.hover;
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.rad + 4, 0, 7); ctx.stroke();
  }
}

function updateSkyMatches() {
  for (const p of sky.pts) p.match = matches(p.r);
  drawSky();
}

function skyPick(e, reach = 14) {
  const rect = sky.canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left, my = e.clientY - rect.top;
  let best = null, bestD = reach * reach;
  for (const p of sky.pts) {
    if (!p.match) continue;
    const d = (p.x - mx) ** 2 + (p.y - my) ** 2;
    if (d < bestD + p.rad * p.rad) { best = p; bestD = d; }
  }
  return best;
}

function setupSky() {
  const c = sky.canvas;
  const preview = (e, p, hint = "") => {
    if (p !== sky.hover) { sky.hover = p; drawSky(); }
    c.style.cursor = p ? "pointer" : "crosshair";
    if (!p) return hideTip();
    const r = p.r;
    showTip(e.clientX, e.clientY,
      `<strong>${esc(r.name)}</strong><span class="t-sub">★ ${fmt(r.stars)} stars, created ${esc(r.created)}</span>` +
      `<span class="t-sub">${esc(r.cat)}</span>${hint}`);
  };
  let touch = false;
  c.addEventListener("pointerdown", (e) => { touch = e.pointerType !== "mouse"; });
  c.addEventListener("mousemove", (e) => { if (!touch) preview(e, skyPick(e)); });
  c.addEventListener("mouseleave", () => { sky.hover = null; hideTip(); drawSky(); });
  c.addEventListener("click", (e) => {
    const p = skyPick(e, touch ? 24 : 14);
    if (touch && p !== sky.hover) return preview(e, p, p ? `<span class="t-sub">Tap again to open</span>` : "");
    if (p) window.open(repoUrl(p.r.name), "_blank", "noopener");
  });
  addEventListener("scroll", () => { if (touch) { hideTip(); if (sky.hover) { sky.hover = null; drawSky(); } } }, { passive: true });
  let t;
  addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { skyGeometry(); updateSkyMatches(); if (route === "stats") renderMonths(filtered()); }, 120);
  });
}

function revealSky() {
  // One page-load moment: the sky fills in from oldest to newest.
  if (REDUCED_MOTION) { sky.reveal = 1; drawSky(); return; }
  const t0 = performance.now(), dur = 1400;
  sky.reveal = 0;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    sky.reveal = 1 - Math.pow(1 - k, 3);
    drawSky();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------ bars

function renderHBars(el, items, selected, onPick, tone) {
  const max = Math.max(1, ...items.map((i) => i.n));
  el.innerHTML = items.map((i) => {
    const cls = selected ? (i.key === selected ? "sel" : "dim") : "";
    return `<button type="button" class="hbar ${cls}" data-key="${esc(i.key)}" ${tone(i.key)} aria-pressed="${i.key === selected}">
      <span class="name">${esc(i.key)}</span><span class="val">${fmt(i.n)}</span>
      <span class="track"><span class="bar" style="width:${(100 * i.n) / max}%"></span></span>
    </button>`;
  }).join("");
  el.querySelectorAll(".hbar").forEach((b) => {
    const item = items.find((i) => i.key === b.dataset.key);
    b.addEventListener("click", () => onPick(b.dataset.key));
    b.addEventListener("mousemove", (e) => showTip(e.clientX, e.clientY,
      `<strong>${esc(item.key)}</strong><span class="t-sub">${plural(item.n, "repo")}, ${compact(item.stars)} stars</span>`));
    b.addEventListener("mouseleave", hideTip);
  });
}

function barItems(keys, rows, has) {
  return keys.map((k) => {
    const rs = rows.filter((r) => has(r, k));
    return { key: k, n: rs.length, stars: rs.reduce((s, r) => s + r.stars, 0) };
  }).filter((i) => i.n > 0).sort((a, b) => b.n - a.n);
}

function renderAgents() {
  const items = barItems(DATA.agents, filtered("agent"), (r, a) => r.agents.includes(a));
  renderHBars($("#chart-agents"), items, state.agent, (k) => {
    state.agent = state.agent === k ? "" : k; state.page = 0; syncControls(); update();
  }, (k) => `data-a="${AGENT_TONE[k] || "other"}"`);
}

function renderCats() {
  const items = barItems(DATA.categories, filtered("cat"), (r, c) => r.cat === c);
  renderHBars($("#chart-cats"), items, state.cat, (k) => {
    state.cat = state.cat === k ? "" : k; state.page = 0; syncControls(); update();
  }, (k) => `data-c="${CAT_TONE[k] || "other"}"`);
}

// ------------------------------------------------------------ months chart

function niceStep(max) {
  const raw = max / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function renderMonths(rows) {
  const el = $("#chart-months");
  const W = Math.max(300, Math.round(el.clientWidth || 1000));
  const narrow = W < 560;
  const n = narrow ? 12 : 24;
  const months = [];
  const d = new Date(TODAY);
  for (let i = n - 1; i >= 0; i--) {
    months.push(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  }
  const counts = Object.fromEntries(months.map((m) => [m, 0]));
  for (const r of rows) { const m = r.created.slice(0, 7); if (m in counts) counts[m]++; }

  const H = narrow ? 190 : 220, L = 40, R = 4, T = 20, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const max = Math.max(1, ...Object.values(counts));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const band = pw / months.length;
  const bw = Math.min(24, band * 0.6);
  const y = (v) => T + ph - (ph * v) / top;
  const peak = months.reduce((a, m) => (counts[m] > counts[a] ? m : a), months[0]);

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="New repositories per month, last ${n} months">`;
  for (let v = step; v <= top; v += step) {
    svg += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`;
    svg += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${compact(v)}</text>`;
  }
  svg += `<text x="${L - 8}" y="${y(0) + 4}" text-anchor="end">0</text>`;
  months.forEach((m, i) => {
    const v = counts[m];
    const x = L + i * band + (band - bw) / 2;
    const h = (ph * v) / top;
    const r = Math.min(4, h);
    const yt = T + ph - h;
    svg += `<g data-m="${m}"><rect class="hit" x="${L + i * band}" y="${T}" width="${band}" height="${ph}"/>`;
    if (v > 0) svg += `<path class="col" d="M${x},${T + ph} V${yt + r} Q${x},${yt} ${x + r},${yt} H${x + bw - r} Q${x + bw},${yt} ${x + bw},${yt + r} V${T + ph} Z"/>`;
    svg += "</g>";
    if (m === peak && v > 0) svg += `<text class="lab" x="${x + bw / 2}" y="${yt - 6}" text-anchor="middle">${fmt(v)}</text>`;
    const mon = Number(m.slice(5));
    if (narrow ? mon % 3 === 1 : mon === 1 || mon === 7) svg += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(monthLabel(m))}</text>`;
  });
  svg += `<line class="baseline" x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}"/></svg>`;
  el.innerHTML = svg;
  el.querySelectorAll("g[data-m]").forEach((g) => {
    const tipAt = (e) => showTip(e.clientX, e.clientY,
      `<strong>${esc(monthLabel(g.dataset.m, { month: "long", year: "numeric" }))}</strong><span class="t-sub">${plural(counts[g.dataset.m], "new repo")}</span>`);
    g.addEventListener("mousemove", tipAt);
    g.addEventListener("click", tipAt);  // touch screens have no hover
    g.addEventListener("mouseleave", hideTip);
  });
}

// ------------------------------------------------------------ lists

function renderTrending(rows) {
  const key = state.win;
  const base = DATA.baselines[key === "g7" ? "7d" : "30d"];
  const note = $("#trend-note");
  const list = $("#trending");
  if (!base) {
    note.textContent = "";
    list.innerHTML = `<li class="empty-state"><strong>Star history started ${esc(DATA.first_snapshot)}</strong>` +
      `<span>The ranking appears after the next daily update, and covers the full ${key === "g7" ? "7" : "30"} days once that much history is in.</span></li>`;
    return;
  }
  const want = key === "g7" ? 7 : 30;
  const partial = base.days < want ? `, the ${plural(base.days, "day")} of history so far` : "";
  let items = rows.filter((r) => r[key] != null && r[key] > 0);
  if (state.metric === "pct") {
    // Repos created after the baseline have no "before" count, so they are left out.
    items = items.filter((r) => r.stars - r[key] >= DATA.min_stars).map((r) => ({ r, v: r[key] / (r.stars - r[key]) }));
    note.textContent = `Star growth since ${base.date}${partial}, compared with the count on that day.`;
  } else {
    items = items.map((r) => ({ r, v: r[key] }));
    note.textContent = `Stars gained since ${base.date}${partial}.`;
  }
  items.sort((a, b) => b.v - a.v);
  items = items.slice(0, 15);
  if (!items.length) { list.innerHTML = `<li class="empty">No star growth for these filters yet.</li>`; return; }
  const max = items[0].v;
  list.innerHTML = items.map(({ r, v }, i) => {
    const big = state.metric === "pct" ? `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%` : fmt(v);
    const sub = state.metric === "pct" ? `${fmt(r[key])} new stars` : `${compact(r.stars)} in total`;
    return `<li>
      <span class="rank">${i + 1}</span>
      <div>${repoNameHtml(r.name)}<div class="desc">${esc(r.desc)}</div>${chipsHtml(r)}</div>
      <div class="metric"><div class="big">${big}</div><small>${sub}</small><div class="spark"><span style="width:${(100 * v) / max}%"></span></div></div>
    </li>`;
  }).join("");
}

const NEW_PAGE = 30;
const NEW_SORTS = {
  stars: { note: "most stars first", by: (a, b) => b.stars - a.stars },
  pace: { note: "most stars per day since creation first", by: (a, b) => b._pace - a._pace },
  newest: { note: "newest first", by: (a, b) => b.created.localeCompare(a.created) || b.stars - a.stars },
};
function ageLabel(d) {
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
}
// The New page ignores the Created filter (hidden there): its own week/month switch does that job.
function renderRising(rows) {
  const win = state.newWin;
  const sort = NEW_SORTS[state.newSort];
  const items = rows.filter((r) => daysAgo(r.created) <= win)
    .map((r) => Object.assign(r, { _pace: r.stars / Math.max(1, daysAgo(r.created)) }))
    .sort(sort.by);
  const shown = state.newShown || NEW_PAGE;
  const list = $("#rising");
  $("#rising-note").textContent = items.length
    ? `${fmt(items.length)} ${items.length === 1 ? "repository" : "repositories"} created in the last ${win} days, ${sort.note}.`
    : "";
  const more = $("#rising-more");
  more.hidden = items.length <= shown;
  more.textContent = `Show ${Math.min(NEW_PAGE, items.length - shown)} more`;
  if (!items.length) {
    list.innerHTML = `<li class="empty">No repositories created in the last ${win} days match these filters.</li>`;
    return;
  }
  list.innerHTML = items.slice(0, shown).map((r) => {
    const age = daysAgo(r.created);
    const pace = Math.round(r._pace);
    return `<li class="${age <= 3 ? "fresh" : ""}">
      <div class="nc-head">${repoNameHtml(r.name)}<span class="age">${ageLabel(age)}</span></div>
      <div class="desc" title="${esc(r.desc)}">${esc(r.desc)}</div>
      ${chipsHtml(r)}
      <div class="nc-foot">
        <span class="nc-stars${state.newSort === "stars" ? " hl" : ""}">${fmt(r.stars)} <small>stars</small></span>
        <span class="nc-pace${state.newSort === "pace" ? " hl" : ""}">${pace < 1 ? "under 1" : "≈ " + fmt(pace)} <small>a day</small></span>
        ${r.lang ? `<span class="nc-lang">${esc(r.lang)}</span>` : ""}
      </div>
    </li>`;
  }).join("");
}

function gainCell(v) {
  if (v == null) return `<span class="muted">–</span>`;
  if (v === 0) return `<span class="muted">0</span>`;
  if (v < 0) return `<span class="muted">−${fmt(-v)}</span>`;  // a repo can lose stars
  return `<span class="up">+${fmt(v)}</span>`;
}

// Rows the reader has opened stay open across sorting, paging and filtering.
const openRows = new Set();
function detailHtml(r) {
  const facts = [
    ["Forks", fmt(r.forks)],
    ["License", esc(r.license) || "None given"],
    ["Kind", KIND_LABEL[r.kind] || "Skill"],
    // These repeat table columns that narrow screens hide (see .facts .opt in style.css).
    ["30 days", gainCell(r.g30), "g30"],
    ["Language", esc(r.lang) || "–", "lang"],
    ["Updated", esc(r.pushed), "pushed"],
  ];
  return `<div class="detail-body">
    <p class="full-desc">${esc(r.desc) || '<span class="muted">No description.</span>'}</p>
    <dl class="facts">${facts.map(([k, v, col]) => `<div${col ? ` class="opt f-${col}"` : ""}><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    <a class="gh-link" href="${repoUrl(r.name)}" target="_blank" rel="noopener">Open on GitHub ↗</a>
  </div>`;
}
function toggleRow(tr) {
  const name = tr.dataset.name;
  const open = !openRows.has(name);
  if (open) openRows.add(name); else openRows.delete(name);
  tr.classList.toggle("open", open);
  tr.querySelector(".expand").setAttribute("aria-expanded", open);
  tr.nextElementSibling.hidden = !open;
}

function renderTable(rows) {
  const k = state.sort;
  const dir = state.asc ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const x = a[k], y = b[k];
    if (x == null) return 1;
    if (y == null) return -1;
    return typeof x === "string" ? dir * x.localeCompare(y) : dir * (x - y);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages - 1);
  const slice = sorted.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE);
  $("#table tbody").innerHTML = slice.map((r, i) => {
    const open = openRows.has(r.name);
    return `<tr class="main${open ? " open" : ""}" data-name="${esc(r.name)}">
    <td class="repo"><div class="repo-cell"><button type="button" class="expand" aria-expanded="${open}" aria-controls="d-${i}"
      aria-label="Details for ${esc(r.name)}"></button><div class="repo-body">${repoNameHtml(r.name)}${r.fork ? '<span class="flag">fork</span>' : ""}${r.archived ? '<span class="flag">archived</span>' : ""}<div class="desc" title="${esc(r.desc)}">${esc(r.desc)}</div></div></div></td>
    <td class="c-agents"><div class="chips tone">${r.agents.map(agentChip).join("")}${catChip(r.cat)}</div></td>
    <td class="c-cat"><div class="chips tone">${catChip(r.cat)}</div></td>
    <td class="num" data-label="Stars">${fmt(r.stars)}</td>
    <td class="num" data-label="7 days">${gainCell(r.g7)}</td>
    <td class="num c-g30" data-label="30 days">${gainCell(r.g30)}</td>
    <td class="c-lang" data-label="Language">${esc(r.lang) || '<span class="muted">–</span>'}</td>
    <td class="num" data-label="Created">${esc(r.created)}</td>
    <td class="num c-pushed" data-label="Updated">${esc(r.pushed)}</td>
  </tr>
  <tr class="detail" id="d-${i}"${open ? "" : " hidden"}><td colspan="9">${detailHtml(r)}</td></tr>`;
  }).join("") || `<tr><td colspan="9" class="empty">No repositories match these filters. Clear a filter to see more.</td></tr>`;
  $("#table-count").textContent = `${fmt(rows.length)} ${rows.length === 1 ? "repository" : "repositories"}`;
  document.querySelectorAll("#table th[data-sort]").forEach((th) => {
    th.classList.toggle("sorted", th.dataset.sort === k);
    if ([...$("#t-sort").options].some((o) => o.value === k)) $("#t-sort").value = k;
    th.classList.toggle("asc", th.dataset.sort === k && state.asc);
  });
  $("#pager").innerHTML = pages > 1
    ? `<button type="button" id="prev" ${state.page === 0 ? "disabled" : ""}>Previous</button>
       <span>Page ${state.page + 1} of ${pages}</span>
       <button type="button" id="next" ${state.page >= pages - 1 ? "disabled" : ""}>Next</button>`
    : "";
  const turn = (d) => { state.page += d; renderTable(rows); $("#h-all").scrollIntoView({ block: "start" }); };
  $("#prev")?.addEventListener("click", () => turn(-1));
  $("#next")?.addEventListener("click", () => turn(1));
}

// ------------------------------------------------------------ overview cards

const OV_COUNT = 5;
function miniItem(r, val) {
  return `<li><div>${repoNameHtml(r.name)}<div class="desc">${esc(r.desc)}</div></div><div class="val">${val}</div></li>`;
}

function renderOverview(rows) {
  const base = DATA.baselines["7d"];
  const trend = base ? rows.filter((r) => r.g7 > 0).sort((a, b) => b.g7 - a.g7).slice(0, OV_COUNT) : [];
  $("#ov-trend").innerHTML = trend.length
    ? trend.map((r) => miniItem(r, `<span class="up">+${fmt(r.g7)}</span><small>since ${esc(base.date)}</small>`)).join("")
    : `<li class="empty-state"><strong>${base ? "No star growth yet" : `Star history started ${esc(DATA.first_snapshot)}`}</strong>` +
      `<span>${base ? "Nothing in these filters gained stars this week." : "The weekly ranking appears once a few days of star counts are in."}</span></li>`;

  const fresh = rows.filter((r) => daysAgo(r.created) <= 30).sort((a, b) => b.stars - a.stars);
  $("#ov-new").innerHTML = fresh.slice(0, OV_COUNT).map((r) =>
    miniItem(r, `★ ${compact(r.stars)}<small>${plural(Math.max(1, daysAgo(r.created)), "day")} old</small>`)).join("") ||
    `<li class="empty-state"><span>No repositories created in the last 30 days match these filters.</span></li>`;
  $("#ov-new-all").textContent = `All ${fmt(fresh.length)} →`;

  const top = [...rows].sort((a, b) => b.stars - a.stars).slice(0, OV_COUNT);
  $("#ov-top").innerHTML = top.map((r) => miniItem(r, `★ ${compact(r.stars)}`)).join("") ||
    `<li class="empty-state"><span>No repositories match these filters.</span></li>`;
  $("#ov-top-all").textContent = `All ${fmt(rows.length)} →`;
}

// ------------------------------------------------------------ pages

const ROUTES = { overview: "", trending: "Trending", new: "New this month", explore: "Explore", stats: "Agents & categories", about: "About the data" };
let route = "overview";

function currentRoute() {
  const h = location.hash.replace(/^#\/?/, "");
  if (h in ROUTES) return h;
  // A bare link with filters (e.g. ?agent=Claude from the README) opens the list.
  return h === "" && anyFilter() ? "explore" : "overview";
}

function showRoute(scroll = true) {
  const prev = route;
  route = currentRoute();
  document.querySelectorAll("[data-view]").forEach((el) => { el.hidden = !el.dataset.view.split(" ").includes(route); });
  document.querySelectorAll("[data-route]").forEach((a) => {
    if (a.dataset.route === route) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  document.body.dataset.route = route;
  document.title = ROUTES[route] ? `${ROUTES[route]} · Agent Skills Radar` : "Agent Skills Radar";
  if (route === "overview" && skyGeometry()) updateSkyMatches();
  if (route === "stats") renderMonths(filtered());
  if (route !== "overview") hideTip();
  if (scroll && prev !== route) scrollTo(0, 0);
}

// ------------------------------------------------------------ controls

function fillSelect(el, allLabel, values, labeler = (v) => v) {
  el.innerHTML = `<option value="">${esc(allLabel)}</option>` +
    values.map((v) => `<option value="${esc(v)}">${esc(labeler(v))}</option>`).join("");
}

function setupControls() {
  // Click a row (or its arrow button) to show the full description and more.
  $("#table tbody").addEventListener("click", (e) => {
    const tr = e.target.closest("tr.main");
    if (!tr || (e.target.closest("a") && !e.target.closest(".expand"))) return;
    if (!e.target.closest(".expand") && String(getSelection())) return; // let people select text
    toggleRow(tr);
  });
  fillSelect($("#f-agent"), "All agents", DATA.agents);
  fillSelect($("#f-cat"), "All categories", DATA.categories);
  const langCount = {};
  for (const r of DATA.repos) { const l = r.lang || "(none)"; langCount[l] = (langCount[l] || 0) + 1; }
  const langs = Object.keys(langCount).sort((a, b) => langCount[b] - langCount[a]);
  fillSelect($("#f-lang"), "All languages", langs, (l) => `${l} (${fmt(langCount[l])})`);
  fillSelect($("#f-stars"), `${DATA.min_stars}+ stars`, STAR_STEPS.filter((s) => s > DATA.min_stars), (s) => `${compact(s)}+ stars`);

  const bind = (sel, key, parse = (v) => v) => $(sel).addEventListener("input", (e) => {
    state[key] = parse(e.target.type === "checkbox" ? e.target.checked : e.target.value);
    state.page = 0;
    update();
  });
  bind("#f-q", "q", normQ);
  bind("#f-agent", "agent");
  bind("#f-cat", "cat");
  bind("#f-lang", "lang");
  bind("#f-stars", "stars", Number);
  bind("#f-pushed", "pushed", Number);
  bind("#f-created", "created", Number);
  bind("#f-hide", "hide");
  bind("#f-products", "products");
  const PHONE = matchMedia("(max-width: 700px)");
  const placeholder = () => { $("#f-q").placeholder = PHONE.matches ? "Search repos" : "Search repos, descriptions, topics"; };
  placeholder();
  PHONE.addEventListener("change", placeholder);
  let openedAt = 0;
  const setOpen = (open) => {
    $(".filters").classList.toggle("open", open);
    $("#f-toggle").setAttribute("aria-expanded", open);
    openedAt = scrollY;
  };
  $("#f-toggle").addEventListener("click", () => setOpen(!$(".filters").classList.contains("open")));
  // On phones the bar stays at the top: fold the panel away once the reader scrolls on.
  addEventListener("scroll", () => {
    if (PHONE.matches && $(".filters").classList.contains("open") && Math.abs(scrollY - openedAt) > 300) setOpen(false);
  }, { passive: true });
  $("#t-sort").addEventListener("input", (e) => {
    state.sort = e.target.value;
    state.asc = state.sort === "name";
    state.page = 0;
    renderTable(filtered());
  });
  const clearAll = () => {
    Object.assign(state, { q: "", agent: "", cat: "", lang: "", stars: 0, pushed: 0, created: 0, hide: false, products: false, page: 0 });
    syncControls(); update();
  };
  $("#f-reset").addEventListener("click", clearAll);
  $("#lede").addEventListener("click", (e) => { if (e.target.closest("[data-clear]")) clearAll(); });
  $("#hero-search").addEventListener("submit", (e) => {
    e.preventDefault();
    state.q = normQ($("#hero-q").value);
    $("#f-q").value = $("#hero-q").value.trim();
    state.page = 0;
    location.hash = "#/explore";
    update();
  });

  document.querySelectorAll("[data-win]").forEach((b) => b.addEventListener("click", () => {
    state.win = b.dataset.win;
    document.querySelectorAll("[data-win]").forEach((x) => x.classList.toggle("on", x === b));
    renderTrending(filtered());
  }));
  for (const [attr, key] of [["nwin", "newWin"], ["nsort", "newSort"]]) {
    document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener("click", () => {
      state[key] = key === "newWin" ? Number(b.dataset[attr]) : b.dataset[attr];
      state.newShown = 0;
      document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.classList.toggle("on", x === b));
      renderRising(filtered("created"));
    }));
  }
  $("#rising-more").addEventListener("click", () => {
    state.newShown = (state.newShown || NEW_PAGE) + NEW_PAGE;
    renderRising(filtered("created"));
  });
  document.querySelectorAll("[data-metric]").forEach((b) => b.addEventListener("click", () => {
    state.metric = b.dataset.metric;
    document.querySelectorAll("[data-metric]").forEach((x) => x.classList.toggle("on", x === b));
    renderTrending(filtered());
  }));
  document.querySelectorAll("#table th[data-sort]").forEach((th) => {
    th.tabIndex = 0;
    const sort = () => {
      const k = th.dataset.sort;
      if (state.sort === k) state.asc = !state.asc;
      else { state.sort = k; state.asc = ["name", "cat", "lang"].includes(k); }
      state.page = 0;
      renderTable(filtered());
    };
    th.addEventListener("click", sort);
    th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sort(); } });
  });
}

function syncControls() {
  // Rewrite the box only when the search changed elsewhere (a link, Clear filters), so
  // typing a space or a capital letter is never undone mid-word.
  if (normQ($("#f-q").value) !== state.q) $("#f-q").value = state.q;
  $("#f-agent").value = state.agent;
  $("#f-cat").value = state.cat;
  $("#f-lang").value = state.lang;
  $("#f-stars").value = state.stars || "";
  $("#f-pushed").value = state.pushed || "";
  $("#f-created").value = state.created || "";
  $("#f-hide").checked = state.hide;
  $("#f-products").checked = state.products;
  for (const id of ["#f-agent", "#f-cat", "#f-lang", "#f-stars", "#f-pushed", "#f-created"]) $(id).classList.toggle("active", !!$(id).value);
  $("#f-reset").hidden = !anyFilter();
  const n = ["agent", "cat", "lang", "stars", "pushed", "created", "hide", "products"].filter((k) => state[k]).length;
  $("#f-count").hidden = !n;
  $("#f-count").textContent = n;
}

function update() {
  writeUrl();
  syncControls();
  const rows = filtered();
  renderLede(rows);
  updateSkyMatches();
  renderOverview(rows);
  renderAgents();
  renderCats();
  if (route === "stats") renderMonths(rows);
  renderTrending(rows);
  renderRising(filtered("created"));
  renderTable(rows);
}

// ------------------------------------------------------------ boot

fetch("data/repos.json", { cache: "no-cache" })
  .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
  .then(async (data) => {
    DATA = data;
    TODAY = Date.parse(data.generated_at);
    for (const r of data.repos) r._text = `${r.name} ${r.desc} ${r.topics.join(" ")}`.toLowerCase();
    const c = data.classified_by;
    $("#cat-note").textContent = c.claude
      ? `Sorted by Claude (${fmt(c.claude)} repos) and keyword rules (${fmt(c.rules)}). Click to filter.`
      : "Sorted by keyword rules, so some are approximate. Click to filter.";
    const updated = new Date(TODAY).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    if (data.self?.stars) {
      $("#star-count").textContent = "★ " + compact(data.self.stars);
      $("#star-count").hidden = false;
    }
    $("#footer").textContent = `Updated ${updated} from the GitHub search API, refreshed daily.`;
    $("#about-updated").textContent = `Updated ${updated}. ${fmt(data.repos.length)} repositories with at least ${data.min_stars} stars, products included.`;
    $("#about-first").textContent = new Date(Date.parse(data.first_snapshot)).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
    readUrl();
    setupControls();
    await document.fonts?.ready;
    showRoute(false);
    addEventListener("hashchange", () => showRoute());
    setupSky();
    update();
    if (route === "overview") revealSky(); else sky.reveal = 1;
  })
  .catch((e) => {
    $("#lede").textContent = `The data file didn't load (${e.message}). If you opened this page from disk, serve the docs folder over HTTP instead.`;
  });

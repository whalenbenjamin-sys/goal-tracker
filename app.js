// App controller: state, routing, events.
import * as api from "./data.js";
import * as V from "./views.js";
import * as C from "./community.js";
import * as PU from "./push.js";
import * as X from "./dashx.js";
import { etDate, PRESETS, LISTS, ladderAmount } from "./lib.js";

const S = { view: "boot", ptab: "ov", pid: null, chart: "this", btab: "stats", brg: "all", bfp: "all", bfr: "all", blim: 20, bopen: 0, csv: "", csvMsg: "",
  atab: "inbox", af: "all", authMode: "in", err: "", busy: false, demo: false, ob: null, addp: null, confirmRm: false, toast: "", ios: false, pushMsg: "" };
let D = null;
const app = document.getElementById("app");
const $ = (id) => document.getElementById(id);

function render(keepScroll) {
  const y = window.scrollY;
  const keep = {};
  ["cmname", "cmcode", "cmnick", "cmshare", "cmmsg"].forEach((id) => { const e = $(id); if (e) keep[id] = e.value; });
  let h;
  if (S.view === "boot") h = '<div class="spin">Loading...</div>';
  else if (S.view === "auth") h = V.auth(S);
  else if (S.view === "onboard") h = V.onboard(D, S);
  else h = { dash: (d, s) => V.dash(X.sortedD(d), s), player: V.player, bets: V.bets, alerts: V.alerts, settings: V.settings, add: V.addPlayer, community: C.view }[S.view](D, S) + navX();
  app.innerHTML = h + (S.toast ? '<div role="alert" style="position:fixed;bottom:84px;left:12px;right:12px;max-width:480px;margin:0 auto;background:var(--db);color:var(--d);padding:10px 12px;border-radius:10px;z-index:40;font-size:13px">' + esc(S.toast) + "</div>" : "");
  for (const id in keep) { const e = $(id); if (e) e.value = keep[id]; }
  if (S.view === "dash" && D) X.decorate(app, D);
  if (keepScroll) window.scrollTo(0, y);
}
function navX() {
  const b = '<button data-a="go" data-v="community" class="' + (S.view === "community" ? "a" : "") + '"><i class="ti ti-users" aria-hidden="true"></i>Community</button>';
  return V.nav(S, D).replace('<button data-a="go" data-v="alerts"', b + '<button data-a="go" data-v="alerts"');
}
const cx = () => ({ render, run, toast, D, S, reload: async () => { D = await api.loadAll(); } });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let toastT;
function toast(msg) { S.toast = msg; render(true); clearTimeout(toastT); toastT = setTimeout(() => { S.toast = ""; render(true); }, 4500); }
async function run(fn, keep = true) {
  try { await fn(); } catch (e) { S.err = ""; toast(e.message || String(e)); }
  render(keep);
}
async function reload() { try { D = await api.loadAll(); render(true); } catch (e) { /* offline or signed out: keep showing what we have */ } }
const onboardedKey = () => "gt_onboarded_" + (D && D.user ? D.user.id : "x");

// ---------- start ----------
async function start() {
  render();
  try {
    const me = await api.boot();
    S.demo = api.isDemo();
    if (!me) { S.view = "auth"; return render(); }
    D = await api.loadAll();
    enter();
  } catch (e) { S.view = "auth"; S.err = e.message; render(); }
}
function enter() {
  if (!D.roster.length && !S.demo && !localStorage.getItem(onboardedKey())) startOnboard(); else S.view = "dash";
  render();
}
function startOnboard(fromApp) {
  const pf = D.profile;
  S.ob = { step: fromApp ? "players" : "how", preset: "classic", rules: { ...PRESETS.classic }, sel: [], q: "", results: null, err: "", busy: "", prep: [], fromApp: !!fromApp };
  if (fromApp) S.ob.rules = { base_bet: pf.default_base, mult: +pf.default_mult, max_bet: pf.default_max, bail_after: pf.default_bail, odds: pf.default_odds };
  S.view = "onboard";
}

// ---------- events ----------
app.addEventListener("click", (e) => {
  const t = e.target.closest("[data-a]");
  if (!t || t.matches("input,select,textarea") || t.dataset.a === "noop") return;
  act(t.dataset.a, t.dataset.v, t);
});
app.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches('input[type=checkbox][data-a]')) return act(t.dataset.a, t.dataset.v, t);
  if (t.dataset.cm) return C.change(t.dataset.cm, t.value, cx());
  if (t.dataset.odds) return setOddsInput(+t.dataset.odds, t.value);
  if (t.dataset.bet) return run(() => setBet(+t.dataset.bet, t.value));
  if (t.dataset.set) return run(() => setField(t.dataset.set, t.value));
  if (t.dataset.p) return run(() => { const v = t.type === "number" ? +t.value : t.value; return api.updateProfile({ [t.dataset.p]: v }); });
  if (t.dataset.s) { S[t.dataset.s] = t.value; S.blim = 20; render(true); }
  if (t.dataset.r) { S.ob.rules[t.dataset.r] = +t.value; S.ob.preset = "custom"; render(true); }
});
let qT;
app.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id !== "obq" && t.id !== "adq") return;
  const st = t.id === "obq" ? S.ob : S.addp; st.q = t.value;
  clearTimeout(qT);
  qT = setTimeout(async () => {
    if (st.q.trim().length < 2) { st.results = null; $(t.id === "obq" ? "obres" : "adres").innerHTML = ""; return; }
    try { st.results = await api.search(st.q.trim()); } catch (er) { st.results = []; toast(er.message); }
    const box = $(t.id === "obq" ? "obres" : "adres");
    if (box) box.innerHTML = t.id === "obq" ? V.obResults(st) : V.adResults(st, D);
  }, 300);
});
app.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.target.id === "em" || e.target.id === "pw")) act(S.authMode === "up" ? "signup" : "signin"); });

// drag to reorder inside a section
app.addEventListener("pointerdown", (e) => {
  const g = e.target.closest("[data-grip]"); if (!g) return;
  const card = g.closest(".cd"), list = card.parentElement; e.preventDefault(); card.classList.add("drag"); g.setPointerCapture(e.pointerId);
  const move = (ev) => {
    let before = null;
    for (const s of [...list.querySelectorAll(".cd")].filter((c) => c !== card)) { const r = s.getBoundingClientRect(); if (ev.clientY < r.top + r.height / 2) { before = s; break; } }
    list.insertBefore(card, before);
  };
  const up = () => {
    g.removeEventListener("pointermove", move); card.classList.remove("drag");
    const ids = [...list.querySelectorAll(".cd")].map((c) => +c.dataset.pid), cur = D.roster.map((p) => p.player_id), next = cur.slice();
    cur.map((id, i) => (ids.includes(id) ? i : -1)).filter((i) => i >= 0).forEach((slot, k) => { next[slot] = ids[k]; });
    run(() => api.reorder(next));
  };
  g.addEventListener("pointermove", move); g.addEventListener("pointerup", up, { once: true }); g.addEventListener("pointercancel", up, { once: true });
});

function oddsCtx(pid) {
  const p = D.roster.find((x) => x.player_id === pid), t = p.bets.find((b) => b.date === etDate(0) && b.result === "P" && !b.skipped) || null;
  const ol = (p.odds_lines || []).slice().sort((x, y) => y.price - x.price);
  return { p, t, ol };
}
function setOddsInput(pid, raw) {
  const { t, ol } = oddsCtx(pid); if (!t) return;
  const v = parseInt(String(raw).replace(/[^0-9-]/g, ""), 10);
  if (!v || Math.abs(v) < 100) { toast("Enter American odds, like +135."); return; }
  S.od = S.od || {};
  const cur = S.od[pid], base = cur && cur.bet === t.id ? cur : { book: ol[0] ? ol[0].book : null, price: ol[0] ? ol[0].price : t.odds };
  S.od[pid] = { bet: t.id, book: base.book, price: v, edited: v !== base.price || base.edited };
  render(true);
}
async function placeIt(pid) {
  const { t, ol } = oddsCtx(pid); if (!t) return;
  const inp = document.querySelector('[data-odds="' + pid + '"]'), amt = document.querySelector('[data-bet="' + pid + '"]');
  const odds = parseInt(inp.value.replace(/[^0-9-]/g, ""), 10);
  if (!odds || Math.abs(odds) < 100) return toast("Enter American odds, like +135.");
  const cur = S.od && S.od[pid] && S.od[pid].bet === t.id ? S.od[pid] : null;
  const a = Math.round(+String(amt.value).replace(/[^0-9.]/g, ""));
  if (!V.locked(t) && a >= 1 && a !== t.amount) await api.setBetAmount(pid, t.id, a);
  const book = cur ? cur.book : ol[0] ? ol[0].book : null, edited = cur ? cur.edited : false;
  await api.placeBet(pid, t.id, odds, book, edited);
  if (S.od) delete S.od[pid];
}
async function setBet(pid, raw) {
  const v = Math.round(+String(raw).replace(/[^0-9.]/g, ""));
  const p = D.roster.find((x) => x.player_id === pid), d = V.derive(p, etDate(0), D.games);
  if (!v || v < 1) { return; }
  if (d.tonight && !V.locked(d.tonight)) await api.setBetAmount(pid, d.tonight.id, v); else if (!d.tonight) await api.setOverride(pid, v);
}
async function setField(f, raw) {
  const p = D.roster.find((x) => x.player_id === S.pid); let v = raw === "" ? null : +raw;
  if (f === "alert_gap") v = v && v > 0 ? Math.round(v) : null;
  else if (v === null || isNaN(v) || v <= 0) return;
  if (f === "max_bet" && v < p.base_bet) v = p.base_bet;
  await api.updatePlayer(S.pid, { [f]: v });
}

async function act(a, v, el) {
  S.err = "";
  switch (a) {
    case "go": S.view = v; S.confirmRm = false; S.addp = null; if (v === "dash") reload(); if (v === "community") { C.C.gid = null; C.C.form = null; run(() => C.load()); } return render();
    case "open": S.pid = +v; S.view = "player"; S.ptab = "ov"; S.chart = "this"; S.confirmRm = false; S.err = ""; return render();
    case "add": S.addp = null; startOnboard(true); return render();
    case "lists": startOnboard(true); return render();
    case "clear": return run(() => api.setInjured(+v, false));
    case "start": return run(() => api.updatePlayer(+v, { auto_bet: true, bailed: false }));
    case "ptab": S.ptab = v; S.err = ""; return render();
    case "chart": S.chart = v; return render(true);
    case "auto": { const p = D.roster.find((x) => x.player_id === +v); return run(() => api.updatePlayer(+v, { auto_bet: !p.auto_bet, bailed: false })); }
    case "inj": { const p = D.roster.find((x) => x.player_id === +v); return run(() => api.setInjured(+v, !p.notes.some((n) => n.type === "Injury" && n.active))); }
    case "obk": { const [pid, book, price] = v.split(":"), { t } = oddsCtx(+pid); S.od = S.od || {}; if (t) S.od[+pid] = { bet: t.id, book, price: +price, edited: false }; return render(true); }
    case "bplace": return run(() => placeIt(+v));
    case "bunplace": { const { t } = oddsCtx(+v); return run(() => api.unplaceBet(+v, t.id)); }
    case "step": { const p = D.roster.find((x) => x.player_id === S.pid), f = el.dataset.f, lim = f === "bail_after" ? [1, 12] : [0, 30]; return run(() => api.updatePlayer(S.pid, { [f]: Math.max(lim[0], Math.min(lim[1], p[f] + +v)) })); }
    case "addnote": { const body = $("ntx").value.trim(); if (!body) { S.err = "Write a note first."; return render(true); } return run(() => api.addNote(S.pid, { type: $("nty").value, body, active: $("nac").checked })); }
    case "noteact": return run(() => api.setNote(S.pid, +v, { active: el.checked }));
    case "delnote": return run(() => api.deleteNote(S.pid, +v));
    case "askrm": S.confirmRm = true; return render(true);
    case "norm": S.confirmRm = false; return render(true);
    case "rm": return run(async () => { await api.removePlayer(+v); S.view = "dash"; S.confirmRm = false; });
    // bets
    case "btab": S.btab = v; S.bopen = 0; return render();
    case "brg": S.brg = v; S.blim = 20; return render(true);
    case "bfr": S.bfr = v; S.blim = 20; return render(true);
    case "bpf": S.bfp = v; S.btab = "log"; S.bfr = "all"; return render();
    case "bopen": S.bopen = S.bopen === +v ? 0 : +v; return render(true);
    case "bmore": S.blim += 20; return render(true);
    case "skip": { const [pid, id] = v.split(":").map(Number), b = D.roster.find((p) => p.player_id === pid).bets.find((x) => x.id === id); return run(() => api.setSkip(pid, id, !b.skipped)); }
    case "csv": { const c = V.csvOf(D, S); let ok = false; try { const u = URL.createObjectURL(new Blob([c], { type: "text/csv" })), l = document.createElement("a"); l.href = u; l.download = "goal-tracker-bets.csv"; document.body.appendChild(l); l.click(); l.remove(); ok = true; } catch (_) {} S.csv = c; S.csvMsg = ok ? "Download started. The file is also shown here to copy. Export follows your filters." : "Copy the text below. Export follows your filters."; return render(); }
    case "closecsv": S.csv = ""; return render();
    // alerts
    case "atab": S.atab = v; return render();
    case "af": S.af = v; return render(true);
    case "readall": return run(() => api.markRead(D.alerts.map((x) => x.id)));
    case "aread": { const x = D.alerts.find((q) => q.id === +v); if (x && !x.read) return run(() => api.markRead([x.id])); return; }
    case "adis": return run(() => api.dismissAlert(+v));
    case "astart": { const x = D.alerts.find((q) => q.id === +v); return run(async () => { await api.updatePlayer(x.pid, { auto_bet: true, bailed: false }); await api.alertDone(x.id, "Moved to Betting now"); }); }
    case "aclear": { const x = D.alerts.find((q) => q.id === +v); return run(async () => { await api.setInjured(x.pid, false); await api.alertDone(x.id, "Injury cleared. Bets resume"); }); }
    case "aopen": { const x = D.alerts.find((q) => q.id === +v); api.markRead([x.id]); S.pid = x.pid; S.view = "player"; S.ptab = "ov"; return render(); }
    case "push": return PU.toggle(cx());
    case "ios": S.ios = !S.ios; return render(true);
    case "ch": { const [k, i] = v.split(":"), ap = JSON.parse(JSON.stringify(D.profile.alert_prefs || {})); ap[k] = ap[k] || [true, false]; ap[k][+i] = !ap[k][+i]; return run(() => api.updateProfile({ alert_prefs: ap })); }
    case "qh": return run(() => api.updateProfile({ quiet_on: !D.profile.quiet_on }));
    case "qu": return run(() => api.updateProfile({ quiet_urgent: !D.profile.quiet_urgent }));
    case "dg": return run(() => api.updateProfile({ digest_on: !D.profile.digest_on }));
    case "wgap": { const [pid, dl] = v.split(":").map(Number), p = D.roster.find((x) => x.player_id === pid), cur = p.alert_gap || 0, nx = Math.max(0, Math.min(30, cur + dl)); return run(() => api.updatePlayer(pid, { alert_gap: nx || null })); }
    // account and auth
    case "signout": await api.signOut(); S.view = "auth"; return render();
    case "authmode": S.authMode = S.authMode === "up" ? "in" : "up"; S.err = ""; return render();
    case "signin": case "signup": return doAuth(a);
    case "demo": location.search = "?demo=1"; return;
    // onboarding
    case "obnext": S.ob.step = v; return render();
    case "preset": S.ob.preset = v; if (PRESETS[v]) S.ob.rules = { ...PRESETS[v] }; return render();
    case "obrules": return run(async () => { const r = S.ob.rules; r.base_bet = Math.max(1, r.base_bet || 5); r.max_bet = Math.max(r.base_bet, r.max_bet || 160); r.bail_after = Math.max(1, Math.min(12, r.bail_after || 5)); await api.updateProfile({ default_base: r.base_bet, default_mult: r.mult, default_max: r.max_bet, default_bail: r.bail_after, default_odds: r.odds || 120 }); S.ob.step = "players"; }, false);
    case "oblist": { const l = LISTS.find((x) => x.id === v); l.players.forEach((pl) => { if (!S.ob.sel.some((s) => s.name === pl[0]) && !D.roster.some((p) => p.player_id === pl[2] || p.name === pl[0])) S.ob.sel.push({ name: pl[0], hint: pl[1], id: pl[2], base: l.base, mode: l.mode, trigger: l.mode === "watch" ? l.alert : l.trigger }); }); return render(true); }
    case "obpick": { const r = S.ob.results.find((x) => x.id === +v); if (!S.ob.sel.some((s) => s.id === r.id || s.name === r.name) && !D.roster.some((p) => p.player_id === r.id)) S.ob.sel.push({ id: r.id, name: r.name, team: r.team, mode: "bet", trigger: 0 }); S.ob.q = ""; S.ob.results = null; return render(true); }
    case "obdel": S.ob.sel.splice(+v, 1); return render(true);
    case "obmode": { const [i, m] = v.split(":"), x = S.ob.sel[+i]; x.mode = m; x.trigger = m === "watch" ? 7 : 0; return render(true); }
    case "obtrg": { const [i, dl] = v.split(":").map(Number), x = S.ob.sel[i]; x.trigger = Math.max(x.mode === "watch" ? 1 : 0, Math.min(30, x.trigger + dl)); return render(true); }
    case "obfinish": return obFinish();
    case "obchoice": { const [id, c] = v.split(":"); S.ob.prep.find((x) => x.id === +id).choice = c; return render(true); }
    case "obchoiceall": S.ob.prep.forEach((x) => { x.choice = v; }); return render(true);
    case "obadd": return obAdd();
    // add one player
    case "adpick": return run(async () => { S.addp.busy = true; render(true); const r = S.addp.results.find((x) => x.id === +v); const info = await api.prepare(r.id); S.addp.picked = { ...info, name: info.name || r.name, team: info.team || r.team }; S.addp.busy = false; S.addp.mode = "bet"; S.addp.trigger = 0; S.addp.choice = "fresh"; });
    case "admode": S.addp.mode = v; S.addp.trigger = v === "watch" ? 7 : 0; return render(true);
    case "adtrg": S.addp.trigger = Math.max(S.addp.mode === "watch" ? 1 : 0, Math.min(30, S.addp.trigger + +v)); return render(true);
    case "adchoice": S.addp.choice = v; return render(true);
    case "adreset": S.addp.picked = null; return render(true);
    case "adgo": return adGo();
    default: if (a.startsWith("cm")) return C.act(a, v, el, cx());
  }
}

async function doAuth(kind) {
  const email = $("em").value.trim(), pw = $("pw").value; S.email = email;
  if (!/^\S+@\S+\.\S+$/.test(email)) { S.err = "Enter a valid email."; return render(); }
  if (pw.length < 6) { S.err = "Password needs at least 6 characters."; return render(); }
  if (kind === "signup") { S.age = $("age").checked; if (!S.age) { S.err = "Please confirm you are of legal betting age."; return render(); } }
  S.busy = true; S.err = ""; render();
  try { await (kind === "signup" ? api.signUp(email, pw) : api.signIn(email, pw)); D = await api.loadAll(); S.busy = false; enter(); }
  catch (e) { S.busy = false; S.err = e.message; render(); }
}

async function obFinish() {
  const o = S.ob;
  if (!o.sel.length) return finishOnboard();
  o.busy = "Checking recent games..."; o.err = ""; render(true);
  try {
    const prep = [], missed = [];
    for (const x of o.sel) {
      let id = x.id; if (!id) { const r = await api.resolveName(x.name, x.hint); if (!r) { missed.push(x.name); continue; } id = r.id; x.team = r.team; }
      const info = await api.prepare(id); prep.push({ ...x, id, name: info.name || x.name, gap: info.gap, choice: "fresh" });
    }
    o.prep = prep; o.busy = "";
    if (missed.length) o.err = "Could not find: " + missed.join(", ") + ".";
    if (prep.some((x) => x.mode === "bet" && x.gap > x.trigger)) { o.step = "gaps"; return render(); }
    return obAdd();
  } catch (e) { o.busy = ""; o.err = e.message; render(true); }
}
async function obAdd() {
  const o = S.ob; o.busy = "Adding players..."; o.err = ""; render(true);
  try {
    for (const x of o.prep) {
      const bb = x.base || o.rules.base_bet, settings = { ...o.rules, base_bet: bb, max_bet: Math.round(o.rules.max_bet * bb / o.rules.base_bet), auto_bet: x.mode === "bet", trigger_gap: x.mode === "bet" ? x.trigger : 0, alert_gap: x.mode === "watch" ? x.trigger : null };
      await api.addPlayer(x.id, settings, x.choice === "match" ? "match" : "fresh");
    }
    await finishOnboard();
  } catch (e) { o.busy = ""; o.err = e.message; render(true); }
}
async function finishOnboard() { try { localStorage.setItem(onboardedKey(), "1"); } catch (_) {} S.ob = null; S.view = "dash"; await reload(); render(); }

async function adGo() {
  const a = S.addp, pf = D.profile, x = a.picked; a.busy = true; a.err = ""; render(true);
  try {
    const settings = { base_bet: pf.default_base, mult: +pf.default_mult, max_bet: pf.default_max, bail_after: pf.default_bail, odds: pf.default_odds, auto_bet: a.mode === "bet", trigger_gap: a.mode === "bet" ? a.trigger : 0, alert_gap: a.mode === "watch" ? a.trigger : null };
    await api.addPlayer(x.id, settings, a.choice);
    D = await api.loadAll();
    S.view = "dash"; S.addp = null; render();
  } catch (e) { a.busy = false; a.err = e.message; render(true); }
}

// refresh in the background
setInterval(() => { if (D && !api.isDemo() && ["dash", "alerts", "bets", "player"].includes(S.view) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) reload(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && D && !api.isDemo() && ["dash", "alerts", "bets", "player"].includes(S.view)) reload(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
start();

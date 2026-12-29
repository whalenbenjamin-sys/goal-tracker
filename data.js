
export const client = () => sb;
// Data layer. One shape for the app, two back ends: Supabase (live) and an in-memory demo (?demo=1).
import { etDate, seasonStart, runsOf, cycleState, ladderAmount } from "./lib.js";

const SB_URL = "https://kdylrcbatcyxxzhlztwr.supabase.co";
const SB_KEY = "sb_publishable_ShBe66JUrbX9BRV10Vt9Fg_lL6L4Mz1";

let sb = null, me = null, demo = false;
export let D = null; // { user, profile, roster[], games{team:[...]}, alerts[] }
export const isDemo = () => demo;

export async function boot() {
  demo = new URLSearchParams(location.search).has("demo");
  if (demo) { me = { id: "demo", email: "demo@example.com" }; return me; }
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const { data } = await sb.auth.getSession();
  me = data.session ? data.session.user : null;
  return me;
}
export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  me = data.user; return me;
}
export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  if (!data.session) throw new Error("Check your email to confirm your account, then sign in.");
  me = data.user;
  await sb.from("profiles").update({ age_confirmed: true }).eq("id", me.id);
  return me;
}
export async function signOut() { if (!demo) await sb.auth.signOut(); me = null; D = null; }

// ---------- load ----------
const DEMO_ODDS = {
  "Connor McDavid": [{ book: "DK", price: 135 }, { book: "FD", price: 130 }, { book: "MGM", price: 125 }],
  "Leon Draisaitl": [{ book: "FD", price: 160 }, { book: "DK", price: 150 }, { book: "MGM", price: 145 }],
  "Kirill Kaprizov": [{ book: "MGM", price: 125 }, { book: "DK", price: 120 }, { book: "FD", price: 120 }],
  "Cutter Gauthier": [{ book: "MGM", price: 105 }, { book: "FD", price: 100 }, { book: "DK", price: -105 }],
};
export async function loadAll() {
  if (demo) { if (!D) D = makeDemo(); return D; }
  const uid = me.id;
  const [pr, ups, notes, bets, alerts, odl] = await Promise.all([
    sb.from("profiles").select("*").eq("id", uid).single(),
    sb.from("user_players").select("*, player:players(id,name,team,position)").order("sort_order"),
    sb.from("notes").select("*").order("created_at", { ascending: false }),
    sb.from("bets").select("*, game:games(game_date,start_utc,home,away,state)").order("id"),
    sb.from("alerts").select("*, player:players(name)").order("created_at", { ascending: false }).limit(100),
    sb.from("odds_lines").select("player_id,book,price").eq("game_date", etDate(0)),
  ]);
  for (const r of [pr, ups, notes, bets, alerts]) if (r.error) throw new Error(r.error.message);
  const ids = ups.data.map((u) => u.player_id);
  const pgs = await Promise.all(ids.map((id) =>
    sb.from("player_games").select("goals,played,game:games(id,game_date,start_utc,home,away)").eq("player_id", id).limit(1000)));
  const gm = await sb.from("games").select("*").gte("game_date", etDate(0)).lte("game_date", etDate(2));
  const roster = ups.data.map((u, i) => ({
    ...u, name: u.player?.name || "Player", team: u.player?.team || "", pos: u.player?.position || "",
    games: (pgs[i].data || []).filter((r) => r.game).map((r) => ({ gid: r.game.id, date: r.game.game_date, start: r.game.start_utc, home: r.game.home, away: r.game.away, goals: r.goals ?? 0, played: r.played !== false })),
    odds_lines: (odl.data || []).filter((o) => o.player_id === u.player_id).map((o) => ({ book: o.book, price: o.price })),
    notes: notes.data.filter((n) => n.player_id === u.player_id),
    bets: bets.data.filter((b) => b.player_id === u.player_id && b.game).map((b) => ({ ...b, date: b.game.game_date, start: b.game.start_utc, home: b.game.home, away: b.game.away, state: b.game.state })),
  }));
  const games = {};
  for (const g of gm.data || []) for (const t of [g.home, g.away]) (games[t] = games[t] || []).push({ gid: g.id, date: g.game_date, start: g.start_utc, home: g.home, away: g.away, state: g.state });
  for (const t in games) games[t].sort((a, b) => (a.date + (a.start || "")).localeCompare(b.date + (b.start || "")));
  D = {
    user: me, profile: pr.data, roster, games,
    alerts: alerts.data.map((a) => ({ ...a, pid: a.player_id, name: a.player?.name || "" })),
  };
  return D;
}

const byPid = (pid) => D.roster.find((p) => p.player_id === pid);
async function srv(q) { const { error } = await q; if (error) throw new Error(error.message); }

// ---------- roster mutations ----------
export async function updatePlayer(pid, patch) {
  Object.assign(byPid(pid), patch);
  if (!demo) await srv(sb.from("user_players").update(patch).eq("user_id", me.id).eq("player_id", pid));
}
export async function removePlayer(pid) {
  D.roster = D.roster.filter((p) => p.player_id !== pid);
  if (!demo) await srv(sb.from("user_players").delete().eq("user_id", me.id).eq("player_id", pid));
}
export async function reorder(ids) {
  ids.forEach((id, i) => { byPid(id).sort_order = i + 1; });
  D.roster.sort((a, b) => a.sort_order - b.sort_order);
  if (!demo) await Promise.all(ids.map((id, i) => sb.from("user_players").update({ sort_order: i + 1 }).eq("user_id", me.id).eq("player_id", id)));
}
export async function addNote(pid, note) {
  const row = { id: Date.now(), user_id: me.id, player_id: pid, created_at: new Date().toISOString(), ...note };
  if (!demo) {
    const { data, error } = await sb.from("notes").insert({ user_id: me.id, player_id: pid, ...note }).select().single();
    if (error) throw new Error(error.message);
    Object.assign(row, data);
  }
  byPid(pid).notes.unshift(row);
}
export async function setNote(pid, id, patch) {
  Object.assign(byPid(pid).notes.find((n) => n.id === id), patch);
  if (!demo) await srv(sb.from("notes").update(patch).eq("id", id));
}
export async function deleteNote(pid, id) {
  const p = byPid(pid); p.notes = p.notes.filter((n) => n.id !== id);
  if (!demo) await srv(sb.from("notes").delete().eq("id", id));
}
// Injury flag is just an active Injury note.
export async function setInjured(pid, on) {
  const p = byPid(pid);
  const act = p.notes.filter((n) => n.type === "Injury" && n.active);
  if (on && !act.length) return addNote(pid, { type: "Injury", body: "Marked injured", active: true });
  if (!on) for (const n of act) await setNote(pid, n.id, { active: false });
}

// ---------- bets ----------
export async function setSkip(pid, betId, skipped) {
  const b = byPid(pid).bets.find((x) => x.id === betId); b.skipped = skipped;
  if (!demo) await srv(sb.from("bets").update({ skipped }).eq("id", betId));
}
export async function setBetAmount(pid, betId, amount) {
  const b = byPid(pid).bets.find((x) => x.id === betId); b.amount = amount;
  if (!demo) await srv(sb.from("bets").update({ amount }).eq("id", betId));
}
export async function placeBet(pid, betId, odds, book, edited) {
  const b = byPid(pid).bets.find((x) => x.id === betId);
  if (!demo) await srv(sb.rpc("set_bet_odds", { p_bet: betId, p_odds: odds, p_book: book, p_edited: !!edited, p_locked: true }));
  Object.assign(b, { odds, odds_book: book, odds_edited: !!edited, odds_locked: true });
}
export async function unplaceBet(pid, betId) {
  const p = byPid(pid), b = p.bets.find((x) => x.id === betId);
  if (!demo) await srv(sb.rpc("set_bet_odds", { p_bet: betId, p_odds: null, p_book: null, p_edited: false, p_locked: false }));
  Object.assign(b, { odds: p.odds, odds_book: null, odds_edited: false, odds_locked: false });
}
export const setOverride = (pid, amount) => updatePlayer(pid, { override_bet: amount });

// ---------- alerts & profile ----------
export async function markRead(ids) {
  D.alerts.forEach((a) => { if (ids.includes(a.id)) a.read = true; });
  if (!demo && ids.length) await srv(sb.from("alerts").update({ read: true }).in("id", ids));
}
export async function dismissAlert(id) {
  D.alerts = D.alerts.filter((a) => a.id !== id);
  if (!demo) await srv(sb.from("alerts").delete().eq("id", id));
}
export async function alertDone(id, text) {
  const a = D.alerts.find((x) => x.id === id); a.done_note = text; a.read = true;
  if (!demo) await srv(sb.from("alerts").update({ done_note: text, read: true }).eq("id", id));
}
export async function updateProfile(patch) {
  Object.assign(D.profile, patch);
  if (!demo) await srv(sb.from("profiles").update(patch).eq("id", me.id));
}

// ---------- player search and add ----------
async function tools(body) {
  const { data, error } = await sb.functions.invoke("player-tools", { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j.error) msg = j.error; } catch (_) {}
    throw new Error(msg);
  }
  if (data && data.error) throw new Error(data.error);
  return data;
}
export async function search(q) {
  if (demo) return DEMO_CATALOG.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (await tools({ action: "search", q })).results;
}
export async function prepare(playerId) {
  if (demo) { const p = DEMO_CATALOG.find((c) => c.id === playerId); return { ...p, gap: p.gap ?? 3 }; }
  return await tools({ action: "prepare", playerId });
}
export async function addPlayer(playerId, settings, mode) {
  if (demo) {
    const c = DEMO_CATALOG.find((x) => x.id === playerId);
    if (byPid(playerId)) return;
    const gap = c.gap ?? 3, trg = settings.trigger_gap || 0;
    D.roster.push(demoPlayer({ id: playerId, name: c.name, team: c.team, pos: c.pos }, { ...settings, start_gap: mode === "match" && gap > trg ? gap - trg : 0, sort_order: D.roster.length + 1 }, gap, playerId));
    return;
  }
  await tools({ action: "add", playerId, settings, mode });
  await loadAll();
}
// Resolve a suggested-list name to an NHL player (best match).
export async function resolveName(name, posHint) {
  const r = await search(name);
  const want = name.toLowerCase();
  let best = r.filter((x) => x.name.toLowerCase() === want);
  if (posHint === "D") best = best.filter((x) => x.pos === "D");
  if (posHint === "F") best = best.filter((x) => x.pos !== "D");
  return best[0] || null;
}

// ---------- demo data ----------
const DEMO_CATALOG = [
  ["Leon Draisaitl", "EDM", "C"], ["Connor McDavid", "EDM", "C"], ["Kirill Kaprizov", "MIN", "L"], ["Kyle Connor", "WPG", "L"],
  ["Cutter Gauthier", "ANA", "L"], ["Tage Thompson", "BUF", "C"], ["Artturi Lehkonen", "COL", "L"], ["Tim Stützle", "OTT", "L"],
  ["Jimmy Snuggerud", "STL", "R"], ["Sebastian Aho", "CAR", "C"], ["Evan Bouchard", "EDM", "D"], ["Luke Hughes", "NJD", "D"],
  ["Lane Hutson", "MTL", "D"], ["Matthew Schaefer", "NYI", "D"], ["Devon Toews", "COL", "D"], ["Nikita Kucherov", "TBL", "R"],
  ["Auston Matthews", "TOR", "C"], ["Nathan MacKinnon", "COL", "C"],
].map((r, i) => ({ id: 9000 + i, name: r[0], team: r[1], pos: r[2], gap: (i * 3) % 8 }));

function rngf(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
let gidc = 5000, betc = 1;
const OPP = ["TOR", "BOS", "NYR", "VGK", "CHI", "SEA", "DAL", "NSH", "STL", "CGY"];
function dayStr(back) { return etDate(-back); }

function demoPlayer(cat, set, gap, seed) {
  const r = rngf(seed * 77 + 3), t = cat.team, hp = 0.4;
  const games = [];
  const mk = (n, dayOffset0, forceZeroLast) => {
    for (let i = 0; i < n; i++) {
      const back = dayOffset0 + (n - i) * 2, home = r() < 0.5, opp = OPP[Math.floor(r() * OPP.length)];
      const zero = forceZeroLast && i >= n - forceZeroLast;
      games.push({ gid: gidc++, date: dayStr(back), start: null, home: home ? t : opp, away: home ? opp : t, goals: zero ? 0 : (r() < hp ? 1 : 0), played: true });
    }
  };
  const lastSeason = new Date(Date.now() - 400 * 86400000);
  for (let i = 0; i < 70; i++) { const d = new Date(lastSeason.getTime() + i * 2.4 * 86400000).toISOString().slice(0, 10); games.push({ gid: gidc++, date: d <= seasonStart(etDate(0)) ? d : "2026-05-01", start: null, home: t, away: OPP[i % 10], goals: r() < hp ? 1 : 0, played: true }); }
  mk(26, 0, gap);
  // make sure the gap is exactly right: the game right before the zeros scored
  const cur = games.filter((g) => g.date >= seasonStart(etDate(0))).sort((a, b) => a.date.localeCompare(b.date));
  if (cur.length > gap) cur[cur.length - gap - 1].goals = 1;
  const p = {
    user_id: "demo", player_id: cat.id, name: cat.name, team: t, pos: cat.pos,
    auto_bet: true, trigger_gap: 0, base_bet: 5, mult: 2, max_bet: 160, bail_after: 5, odds: 120, alert_gap: null, bailed: false, start_gap: 0, sort_order: 0, override_bet: null,
    ...set, games, notes: [], bets: [],
  };
  // simulate settled bets over this season like the server job does
  const simulate = set.auto_bet !== false || !!set.bailed;
  let lost = 0, on = simulate, cycle = 1, run = 0;
  for (const g of cur) {
    if (simulate && on && run >= p.trigger_gap) {
      const n = lost + 1 + (cycle === 1 ? p.start_gap : 0), amt = ladderAmount(p.base_bet, p.mult, p.max_bet, n), win = g.goals > 0;
      p.bets.push({ id: betc++, user_id: "demo", player_id: cat.id, game_id: g.gid, date: g.date, start: null, home: g.home, away: g.away, state: "FINAL", cycle_id: cycle, bet_no: n, amount: amt, odds: p.odds, result: win ? "W" : "L", skipped: false, profit: win ? amt * p.odds / 100 : -amt, locked_at: g.date });
      if (win) { lost = 0; cycle++; } else { lost++; if (lost >= p.bail_after) { on = false; lost = 0; cycle++; } }
    } else if (simulate && !on && g.goals > 0) on = true;
    run = g.goals > 0 ? 0 : run + 1;
  }
  p.auto_bet = set.auto_bet === false ? false : on;
  if (set.bailed) { p.auto_bet = false; p.bailed = true; }
  return p;
}

function makeDemo() {
  const find = (n) => DEMO_CATALOG.find((c) => c.name === n);
  const mk = (n, set, gap, i) => demoPlayer(find(n), { sort_order: i, ...set }, gap, find(n).id);
  const roster = [
    mk("Leon Draisaitl", {}, 3, 1),
    mk("Kirill Kaprizov", { bail_after: 7 }, 5, 2),
    mk("Connor McDavid", {}, 1, 3),
    mk("Cutter Gauthier", { trigger_gap: 2 }, 1, 4),
    mk("Tage Thompson", { trigger_gap: 2 }, 0, 5),
    mk("Matthew Schaefer", { auto_bet: false, alert_gap: 7 }, 7, 6),
    mk("Evan Bouchard", { auto_bet: false, alert_gap: 7 }, 4, 7),
    mk("Nikita Kucherov", { bailed: true, auto_bet: false }, 6, 8),
  ];
  roster.find((p) => p.name === "Tage Thompson").notes.push({ id: 1, type: "Injury", body: "Upper body. Day to day.", active: true, created_at: new Date().toISOString() });
  roster.find((p) => p.name === "Evan Bouchard").notes.push({ id: 2, type: "Line change", body: "Moved to the top power play unit.", active: false, created_at: new Date(Date.now() - 3 * 86400000).toISOString() });
  const games = {}, now = Date.now(), today = etDate(0);
  ["EDM", "MIN", "ANA", "NYI", "BUF"].forEach((t, i) => {
    const g = { gid: 9900 + i, date: today, start: new Date(now + (2 + i) * 3600000).toISOString(), home: t, away: OPP[i], state: "FUT" };
    games[t] = [g];
  });
  roster.forEach((p) => {
    const g = (games[p.team] || [])[0];
    if (g && p.auto_bet && !p.notes.some((n) => n.active) && true) {
      const cs = cycleState(p.bets, p.bail_after), n = cs.lost + 1 + (cs.cycle === 1 ? p.start_gap : 0);
      const runs = runsOf(p.games.filter((x) => x.date >= seasonStart(today)));
      if (runs.open >= p.trigger_gap) p.bets.push({ id: betc++, user_id: "demo", player_id: p.player_id, game_id: g.gid, date: today, start: g.start, home: g.home, away: g.away, state: "FUT", cycle_id: cs.cycle, bet_no: n, amount: ladderAmount(p.base_bet, p.mult, p.max_bet, n), odds: p.odds, result: "P", skipped: false, profit: null, locked_at: null });
    }
  });
  const iso = (m) => new Date(now - m * 60000).toISOString();
  const nm = (n) => find(n).id;
  return {
    user: me,
    profile: { id: "demo", display_name: "demo", age_confirmed: true, default_base: 5, default_mult: 2, default_max: 160, default_bail: 5, default_odds: 120, push_on: true, quiet_on: true, quiet_start: "22:00", quiet_end: "07:00", quiet_urgent: true, digest_on: false, digest_time: "08:00",
      alert_prefs: { gap: [true, true], live: [true, false], max: [true, true], bail: [true, true], line: [true, false], comm: [false, false] } },
    roster: roster.map((p) => ({ ...p, odds_lines: DEMO_ODDS[p.name] || [] })), games,
    alerts: [
      { id: 1, type: "line", pid: nm("Tage Thompson"), name: "Tage Thompson", title: "Tage Thompson is in tonight's lineup", body: "He has an active injury note. Bets stay paused until you clear him.", read: false, done_note: null, created_at: iso(30) },
      { id: 2, type: "max", pid: nm("Kirill Kaprizov"), name: "Kirill Kaprizov", title: "Kirill Kaprizov hit the max bet of $160", body: "Auto-escalation is paused. The bet holds at max until he scores.", read: false, done_note: null, created_at: iso(200) },
      { id: 3, type: "gap", pid: nm("Matthew Schaefer"), name: "Matthew Schaefer", title: "Matthew Schaefer hit a 7 game gap", body: "He is in Watching. Start betting?", read: false, done_note: null, created_at: iso(400) },
      { id: 4, type: "bail", pid: nm("Nikita Kucherov"), name: "Nikita Kucherov", title: "Nikita Kucherov bailed after 5 lost bets", body: "Auto-bet is off and he moved to Watching. Alerts are muted until he scores.", read: true, done_note: null, created_at: iso(1600) },
    ],
  };
}

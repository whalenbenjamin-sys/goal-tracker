// Screens. Every function takes the data (D) and UI state (S) and returns an HTML string.
import { E, money, dollars, ord, dshort, etDate, etTime, seasonStart, prevSeasonStart, profitFor, ladderAmount, ladderRaw, ladderRows, cycleState, runsOf, freqTable, gcol, PRESETS, LISTS } from "./lib.js";

const P = (c, t) => '<span class="pill ' + c + '">' + t + "</span>";
const ic = (n) => '<i class="ti ti-' + n + '" aria-hidden="true"></i>';
const tg = (a, v, on) => '<div class="tg' + (on ? " on" : "") + '" data-a="' + a + '" data-v="' + E(v) + '" role="switch" aria-checked="' + !!on + '"></div>';
const SEC = { bet: ["Betting now", "bolt", "--okb", "--ok"], deck: ["On deck", "hourglass", "--prb", "--pr"], watch: ["Watching", "eye", "--neu", "--tx2"] };
const asc = (a, b) => (a.date + "|" + (a.start || "")).localeCompare(b.date + "|" + (b.start || ""));
export const locked = (b, now = Date.now()) => !!b.locked_at || !!(b.start && Date.parse(b.start) <= now) || b.state === "FINAL";

// ---------- derived numbers for one roster player ----------
export function derive(p, today, gm, now = Date.now()) {
  const s0 = seasonStart(today), ps0 = prevSeasonStart(today);
  const cur = p.games.filter((g) => g.date >= s0), prev = p.games.filter((g) => g.date < s0 && g.date >= ps0);
  const { runs, open } = runsOf(cur), pr = runsOf(prev);
  const played = cur.filter((g) => g.played).sort((a, b) => asc(b, a));
  const gp = played.length, gl = played.filter((g) => g.goals > 0).length;
  const inj = p.notes.some((n) => n.type === "Injury" && n.active);
  const cs = cycleState(p.bets, p.bail_after);
  const n = cs.lost + 1 + (cs.cycle === 1 ? p.start_gap : 0);
  const raw = ladderRaw(p.base_bet, p.mult, n), auto = ladderAmount(p.base_bet, p.mult, p.max_bet, n);
  const tonight = p.bets.find((b) => b.result === "P" && b.date >= today) || null;
  const gameToday = (gm[p.team] || []).find((g) => g.date === today && g.state !== "FINAL") || null;
  const sec = inj ? "deck" : !p.auto_bet ? "watch" : open >= p.trigger_gap ? "bet" : "deck";
  const lastGoal = played.find((g) => g.goals > 0);
  return {
    cur, prev, runs, open, gap: open, prevRuns: pr.runs, prevOpen: pr.open, gp, gl, inj, cs, n, raw, auto, tonight, gameToday, sec,
    mx: Math.max(0, ...runs, open), lost: cs.lost, maxed: sec === "bet" && n > 1 && raw >= p.max_bet,
    l8: played.slice(0, 8).reverse().map((g) => g.goals > 0), pct: gp ? Math.round((gl / gp) * 100) : 0,
    lastGoal: lastGoal ? lastGoal.date : null, now,
  };
}
export function deriveAll(D, now = Date.now()) {
  const today = etDate(0, now), out = {};
  D.roster.forEach((p) => { out[p.player_id] = derive(p, today, D.games, now); });
  return { today, d: out };
}
const gameTxt = (p, g) => (g ? (g.home === p.team ? "vs " + g.away : "@ " + g.home) + (g.start ? " " + etTime(g.start) : "") : "No game today");
const initials = (n) => n.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const dots = (l8) => '<div class="dots">' + l8.map((g) => '<span class="' + (g ? "goal" : "miss") + '"></span>').join("") + "</div>";

// ---------- nav ----------
export function nav(S, D) {
  const un = D ? D.alerts.filter((a) => !a.read).length : 0;
  const t = [["dash", "home", "Today"], ["bets", "list-details", "Bets"], ["alerts", "bell", "Alerts"], ["settings", "settings", "Settings"]];
  return '<div class="nav">' + t.map((x) => '<button data-a="go" data-v="' + x[0] + '" class="' + (S.view === x[0] || (x[0] === "dash" && S.view === "player") ? "a" : "") + '">' + ic(x[1]) + x[2] + (x[0] === "alerts" && un ? '<span class="bd">' + un + "</span>" : "") + "</button>").join("") + "</div>";
}

// ---------- dashboard ----------
function card(p, d, now, S) {
  const g = d.gameToday, box = d.sec === "bet" && d.sec;
  let pills = "";
  if (d.inj) pills = P("dn", ic("medical-cross") + " Injured");
  else if (d.sec === "bet") pills = (d.lost ? P("wn", d.lost + " bets lost") : P("ac", "1st bet")) + (d.lost && d.lost >= p.bail_after - 1 ? " " + P("dn", "Bail zone") : "");
  else if (d.sec === "deck") pills = P("pr", "Starts at gap " + p.trigger_gap);
  else if (p.bailed) pills = P("nu", "Bailed · re-arms after a goal");
  else if (p.alert_gap) pills = d.gap >= p.alert_gap ? P("wn", "Alert: gap " + d.gap) : P("nu", "Alert at gap " + p.alert_gap);
  if (d.tonight && d.tonight.skipped) pills += " " + P("nu", "Skipped tonight");
  const t = d.tonight, ol = (p.odds_lines || []).slice().sort((a, b) => b.price - a.price), pid = p.player_id;
  const started = !!(t && locked(t, now)), placed = !!(t && t.odds_locked);
  const pick = t && S.od && S.od[pid] && S.od[pid].bet === t.id ? S.od[pid] : null;
  const fo = (n) => (n > 0 ? "+" : "") + n;
  let boxH = "", bks = "", btn = "", lockPill = "", toWin = "";
  if (d.sec === "bet") {
    const editable = !d.tonight || (!locked(d.tonight, now) && !placed);
    const val = d.tonight ? d.tonight.amount : p.override_bet ?? d.auto;
    boxH = '<div><input class="bx" inputmode="numeric" maxlength="5" data-bet="' + pid + '" value="' + val + '"' + (editable ? "" : " disabled") + ' aria-label="Bet amount for ' + E(p.name) + '"><div class="lb">' + (placed ? "locked" : p.override_bet != null && !d.tonight ? "manual" : "auto") + "</div></div>";
    if (t) {
      let ov, lab;
      if (placed) { ov = t.odds; lab = t.odds_edited ? "edited" : "odds"; }
      else if (pick) { ov = pick.price; lab = pick.edited ? "edited" : pick.book; }
      else if (!started && ol.length) { ov = ol[0].price; lab = "best"; }
      else { ov = t.odds; lab = "plan"; }
      boxH += '<div><input class="bx' + (lab === "edited" ? " ed" : "") + '" inputmode="numeric" maxlength="5" data-odds="' + pid + '" value="' + fo(ov) + '"' + (placed ? " disabled" : "") + ' aria-label="Odds for ' + E(p.name) + '"><div class="lb">' + lab + "</div></div>";
      const amt = +t.amount;
      if (!t.skipped) toWin = '<span class="tw">to win $' + (Math.round(profitFor(amt, placed ? t.odds : ov) * 100) / 100).toFixed(2) + "</span>";
      if (placed) lockPill = ' <span class="pill ok" aria-label="Odds locked">' + ic("lock") + "</span>";
      if (!started && !placed && ol.length) {
        const sel = pick ? (pick.edited ? "" : pick.book) : ol[0].book;
        bks = '<div class="bks" role="group" aria-label="Book">' + ol.map((o) => '<button class="bk" aria-pressed="' + (o.book === sel) + '" data-a="obk" data-v="' + pid + ":" + o.book + ":" + o.price + '">' + o.book + " " + fo(o.price) + "</button>").join("") + "</div>";
      }
      if (!t.skipped) btn = placed ? (started ? "" : '<button class="bt e" data-a="bunplace" data-v="' + pid + '">Edit</button>') : started ? '<button class="bt" data-a="bplace" data-v="' + pid + '">Lock real odds</button>' : '<button class="bt p" data-a="bplace" data-v="' + pid + '">Bet placed</button>';
      if (started && !placed && !t.skipped) pills += " " + P("wn", "not locked");
    }
  }
  return '<div class="cd' + (d.maxed ? " mx" : "") + (d.inj ? " inj" : "") + '" data-pid="' + pid + '">' +
    '<div class="row"><div class="row" style="justify-content:flex-start;gap:8px"><div class="av" data-a="open" data-v="' + pid + '">' + initials(p.name) + '</div><div><span class="nm" data-a="open" data-v="' + pid + '">' + E(p.name) + ' </span><span class="mt">' + E(p.team) + '</span></div></div><span class="grip" data-grip="' + pid + '" aria-label="Drag to reorder">' + ic("grip-vertical") + "</span></div>" +
    '<div class="row" style="margin-top:6px"><div class="mt">' + E(gameTxt(p, g)) + '</div><div class="bxs">' + boxH + "</div></div>" +
    '<div class="row" style="margin-top:6px"><div>' + pills + lockPill + "</div>" + toWin + dots(d.l8) + "</div>" + bks +
    (d.maxed ? '<div class="light"><i></i>Max bet reached · auto-escalation paused</div>' : "") +
    (d.inj ? '<div class="mt" style="margin-top:6px;color:var(--d)">' + (g ? "Plays today. " : "") + 'Injured players can be added to the lineup late. Check the lineup before puck drop. <button class="link" data-a="clear" data-v="' + pid + '">Cleared to play</button></div>' : "") +
    '<div class="row mt" style="margin-top:6px"><span>' + d.gl + "-" + d.gp + " · " + d.pct + "% · gap " + d.gap + " · max " + d.mx + "</span>" + btn + "</div></div>";
}
export function dash(D, S) {
  const { today, d } = deriveAll(D), now = Date.now(), un = D.alerts.filter((a) => !a.read).length;
  const dt = new Date(today + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  let h = (S.demo ? '<div class="demo">Demo mode. Sample data, nothing is saved.</div>' : "") +
    '<div class="top"><div style="flex:1"><div style="font-size:22px;font-weight:500">Today</div><div class="mt">' + dt + '</div></div><button class="ic" data-a="add" aria-label="Add player">' + ic("plus") + '</button><button class="ic" data-a="go" data-v="alerts" aria-label="Alerts">' + ic("bell") + (un ? '<span class="bd">' + un + "</span>" : "") + "</button></div>";
  if (!D.roster.length) return h + '<div class="box center" style="padding:28px 14px"><div style="font-size:30px;color:var(--mu)">' + ic("hockey") + '</div><h2 style="margin-top:6px">No players yet</h2><p class="sub">Add the players you want to follow. You can start betting or just watch.</p><button class="p big" data-a="add">Search for a player</button><button class="big" data-a="lists">Use a suggested list</button></div>';
  const risk = D.roster.reduce((a, p) => a + (d[p.player_id].tonight && !d[p.player_id].tonight.skipped ? d[p.player_id].tonight.amount : 0), 0);
  if (risk) h += '<div class="mt" style="margin:-4px 2px 8px">Tonight at risk: <b style="font-weight:500;color:var(--tx)">$' + risk + "</b></div>";
  ["bet", "deck", "watch"].forEach((k) => {
    const list = D.roster.filter((p) => d[p.player_id].sec === k), s = SEC[k];
    h += '<div class="sec" style="background:var(' + s[2] + ')" data-sec="' + k + '"><div class="sh" style="color:var(' + s[3] + ')"><span>' + ic(s[1]) + " " + s[0] + '</span><span class="mt">' + list.length + '</span></div><div class="cards">' +
      (list.length ? list.map((p) => card(p, d[p.player_id], now, S)).join("") : '<div class="mt center" style="padding:6px">Nobody here</div>') + "</div></div>";
  });
  return h;
}

// ---------- gap chart ----------
export function gapChart(runs, open, trigger, label) {
  const bars = runs.map((v) => ({ v, open: 0 })); if (open !== null) bars.push({ v: open, open: 1 });
  if (!bars.length) return '<div class="mt center" style="padding:16px">No games yet.</div>';
  const W = 340, H = 150, L = 26, B = 16, T = 6, top0 = Math.max(8, ...bars.map((b) => b.v)), top = top0 % 2 ? top0 + 1 : top0, bw = (W - L - 4) / bars.length, Y = (v) => T + ((top - v) / top) * (H - T - B);
  let s = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" aria-label="' + E(label) + '">';
  for (let v = 0; v <= top; v += 2) s += '<line x1="' + L + '" x2="' + (W - 2) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--bd2);stroke-width:' + (v === 0 ? 1 : 0.5) + '"/><text x="' + (L - 5) + '" y="' + (Y(v) + 3) + '" text-anchor="end" style="font-size:9px;fill:var(--tx2)">' + v + "</text>";
  if (trigger > 0 && trigger <= top) s += '<line x1="' + L + '" x2="' + (W - 2) + '" y1="' + Y(trigger) + '" y2="' + Y(trigger) + '" style="stroke:var(--w);stroke-width:1;stroke-dasharray:4 3"/>';
  bars.forEach((b, i) => {
    const x = L + i * bw + 1, y = b.v === 0 ? Y(0) - 2 : Y(b.v), h = b.v === 0 ? 2 : Y(0) - Y(b.v);
    s += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(2, bw - 2).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="1.5" style="fill:' + (b.open ? "none" : gcol(b.v)) + (b.open ? ";stroke:" + gcol(b.v) + ";stroke-width:1.5;stroke-dasharray:3 2" : "") + '"><title>' + b.v + " games without a goal" + (b.open ? " (current)" : "") + "</title></rect>";
  });
  return s + "</svg>";
}

// ---------- player detail ----------
const stepper = (field, val, unit, min) => '<div class="st"><button data-a="step" data-f="' + field + '" data-v="-1" aria-label="Lower">-</button><span style="min-width:64px;text-align:center">' + val + (unit ? " " + unit : "") + '</span><button data-a="step" data-f="' + field + '" data-v="1" aria-label="Raise">+</button></div>';
export function player(D, S) {
  const p = D.roster.find((x) => x.player_id === S.pid);
  if (!p) return '<div class="box">Player not found. <button class="link" data-a="go" data-v="dash">Back</button></div>';
  const { today } = deriveAll(D), d = derive(p, today, D.games), s = SEC[d.sec];
  let h = '<div class="top"><button class="ic" data-a="go" data-v="dash" aria-label="Back">' + ic("arrow-left") + '</button><div style="flex:1"><div style="font-size:18px;font-weight:500">' + E(p.name) + '</div><div class="mt">' + E(p.team) + " · " + E(p.pos) + "</div></div>" + P(d.inj ? "dn" : d.sec === "bet" ? "ok" : d.sec === "deck" ? "pr" : "nu", d.inj ? "Injured" : s[0]) + "</div>";
  h += '<div class="tabs">' + [["ov", "Overview"], ["gm", "Games"], ["wg", "Wagers"], ["nt", "Notes"], ["st", "Settings"]].map((t) => '<button data-a="ptab" data-v="' + t[0] + '" class="' + (S.ptab === t[0] ? "a" : "") + '">' + t[1] + "</button>").join("") + "</div>";
  return h + ({ ov: pOverview, gm: pGames, wg: pWagers, nt: pNotes, st: pSettings }[S.ptab] || pOverview)(p, d, D, S);
}
function nextAction(p, d) {
  if (d.inj) return ["dn", "Bets paused", "Active injury note. Check the lineup before puck drop. Clear the injury note when he is back."];
  if (d.sec === "bet") return ["ok", d.tonight ? "Tonight: $" + d.tonight.amount : "Next bet: $" + (p.override_bet ?? d.auto), (d.maxed ? "At max bet. Auto-escalation is paused until he scores. " : "") + (d.tonight ? (d.tonight.skipped ? "You skipped this one." : "Placed automatically at puck drop.") : "No game today. This is the next bet.")];
  if (d.sec === "deck") return ["pr", "Starts at gap " + p.trigger_gap, "Currently gap " + d.gap + ". " + Math.max(0, p.trigger_gap - d.gap) + " more games without a goal until betting starts."];
  return ["nu", p.bailed ? "Bailed, re-arms after a goal" : "Watching", p.alert_gap ? "Alert at gap " + p.alert_gap + ". Currently gap " + d.gap + "." : "No alert set. Set one in Settings."];
}
function pOverview(p, d, D, S) {
  const na = nextAction(p, d), cyc = p.bets.filter((b) => b.cycle_id === d.cs.cycle && (b.result === "L" || b.result === "P"));
  const behind = cyc.filter((b) => b.result === "L").reduce((a, b) => a + b.amount, 0), note = p.notes[0];
  const last = S.chart === "last", runs = last ? d.prevRuns : d.runs, open = last ? null : d.open;
  const fr = freqTable(d.runs.concat(d.prevRuns), d.open);
  let h = '<div class="box" style="border-left:3px solid var(--' + (na[0] === "dn" ? "fd" : na[0] === "ok" ? "fok" : na[0] === "pr" ? "pr" : "mu") + ')"><div style="font-weight:500">' + na[1] + '</div><div class="mt" style="margin-top:2px">' + na[2] + "</div>" +
    (d.sec === "watch" && !d.inj ? '<button class="p" style="margin-top:8px" data-a="start" data-v="' + p.player_id + '">Start betting now</button>' : "") + "</div>";
  h += '<div class="kp k3"><div><span class="mt">Hit rate</span><div class="v">' + d.pct + '%</div><span class="mt">' + d.gl + "-" + d.gp + '</span></div><div><span class="mt">Gap</span><div class="v">' + d.gap + '</div></div><div><span class="mt">Season max</span><div class="v">' + d.mx + "</div></div></div>";
  h += '<div class="box"><h3>Current wager cycle</h3>' + (cyc.length ? cyc.map((b) => '<div class="row" style="padding:4px 0;font-size:13px"><span>Bet ' + b.bet_no + ' <span class="mt">' + dshort(b.date) + '</span></span><span>$' + b.amount + " " + (b.result === "L" ? P("dn", "Lost") : P("wn", b.skipped ? "Skipped" : "Pending")) + "</span></div>").join("") + '<div class="mt" style="margin-top:4px">$' + behind + " behind in this cycle</div>" : '<div class="mt">No bets in the current cycle.</div>') + "</div>";
  if (note) h += '<div class="box"><div class="row"><h3 style="margin:0">Latest note</h3>' + P(note.type === "Injury" ? "dn" : "nu", E(note.type)) + '</div><div style="font-size:13px;margin-top:4px">' + E(note.body || "") + '</div><div class="mt">' + dshort(note.created_at.slice(0, 10)) + (note.active ? " · active" : "") + "</div></div>";
  h += '<div class="box"><h3>Last 8 games</h3>' + dots(d.l8).replace("justify-content:flex-end", "") + '<div class="mt" style="margin-top:4px">Filled = scored. Hollow = no goal.</div></div>';
  h += '<div class="box"><div class="row" style="margin-bottom:6px"><h3 style="margin:0">Games without a goal, by stretch</h3></div>' + gapChart(runs, open, p.trigger_gap, "Gap chart") +
    '<div class="row" style="margin-top:6px"><div><span class="chip' + (!last ? " s" : "") + '" data-a="chart" data-v="this">This season</span><span class="chip' + (last ? " s" : "") + '" data-a="chart" data-v="last">Last season</span></div><span class="mt">- - trigger ' + p.trigger_gap + "</span></div></div>";
  h += '<div class="box"><h3>Gap frequency</h3><table><tr><th>Gap reached</th><th>Times</th><th>Scored next</th></tr>' + fr.map((r) => "<tr><td>" + (r.gap === 0 ? "0 games (back-to-back)" : r.gap + " games") + "</td><td>" + r.times + "</td><td>" + r.scored + " · " + r.pct + "%</td></tr>").join("") + '</table><p class="mt" style="margin:6px 0 0">Uses this season and last season.</p></div>';
  return h;
}
function oppOf(p, g) { return g.home === p.team ? "vs " + g.away : "@ " + g.home; }
function pGames(p, d) {
  const rows = d.cur.slice().sort((a, b) => asc(b, a)).slice(0, 40);
  return '<div class="box"><h3>This season</h3><table><tr><th>Date</th><th>Opponent</th><th>Goals</th></tr>' + rows.map((g) => "<tr><td>" + dshort(g.date) + "</td><td>" + E(oppOf(p, g)) + "</td><td>" + (g.played ? (g.goals > 0 ? '<b style="font-weight:500;color:var(--ok)">' + g.goals + "</b>" : "0") : '<span class="mt">DNP</span>') + "</td></tr>").join("") + "</table></div>";
}
function pWagers(p, d) {
  const by = {}; p.bets.forEach((b) => (by[b.cycle_id] = by[b.cycle_id] || []).push(b));
  const ids = Object.keys(by).map(Number).sort((a, b) => b - a);
  if (!ids.length) return '<div class="box center"><p class="mt" style="margin:8px">No wagers yet. Bets are created automatically when a game is on and he is in Betting now.</p></div>';
  return ids.map((c) => {
    const bs = by[c], settled = bs.filter((b) => b.result === "W" || b.result === "L"), won = bs.some((b) => b.result === "W"), pend = bs.some((b) => b.result === "P");
    const net = settled.reduce((a, b) => a + (b.result === "W" ? profitFor(b.amount, b.odds) : -b.amount), 0), bailed = !won && !pend && settled.filter((b) => b.result === "L").length >= p.bail_after;
    return '<div class="box"><div class="row"><h3 style="margin:0">Cycle ' + c + "</h3>" + (won ? P("ok", "Won " + money(net, 1)) : bailed ? P("dn", "Bailed " + money(net, 1)) : P("wn", "In progress")) + "</div>" +
      bs.map((b) => '<div class="row" style="padding:5px 0;font-size:13px;border-top:.5px solid var(--bd);margin-top:5px"><span>Bet ' + b.bet_no + ' <span class="mt">' + dshort(b.date) + " " + E(oppOf(p, b)) + "</span></span><span>$" + b.amount + " " + (b.skipped ? P("nu", "Skipped") : b.result === "W" ? P("ok", "Won") : b.result === "L" ? P("dn", "Lost") : b.result === "V" ? P("nu", "Void") : P("wn", "Pending")) + "</span></div>").join("") + "</div>";
  }).join("");
}
function pNotes(p, d, D, S) {
  const types = ["Injury", "Line change", "Coaching", "Trade", "Other"];
  let h = '<div class="box"><h3>Add a note</h3><select id="nty" aria-label="Note type">' + types.map((t) => "<option>" + t + "</option>").join("") + '</select><textarea id="ntx" rows="2" maxlength="300" placeholder="What happened?" style="margin-top:6px"></textarea><div class="row" style="margin-top:6px"><label style="font-size:13px"><input type="checkbox" id="nac" checked> Still active</label><button class="p" data-a="addnote">Add note</button></div>' + (S.err ? '<div class="err">' + E(S.err) + "</div>" : "") + '<p class="mt" style="margin:6px 0 0">An active Injury note moves him to On deck and pauses bets.</p></div>';
  if (!p.notes.length) return h + '<div class="mt center">No notes yet.</div>';
  return h + p.notes.map((n) => '<div class="box"><div class="row">' + P(n.type === "Injury" ? "dn" : "nu", E(n.type)) + '<span class="mt">' + dshort(n.created_at.slice(0, 10)) + '</span></div><div style="font-size:13px;margin:6px 0">' + E(n.body || "") + '</div><div class="row"><label style="font-size:12px"><input type="checkbox" data-a="noteact" data-v="' + n.id + '" ' + (n.active ? "checked" : "") + "> Still active</label><button class=\"link danger\" data-a=\"delnote\" data-v=\"" + n.id + '">Delete</button></div></div>').join("");
}
function pSettings(p, d, D, S) {
  const rows = ladderRows(p.base_bet, p.mult, p.max_bet, p.bail_after, p.odds), num = (f, v, w) => '<input type="number" inputmode="decimal" data-set="' + f + '" value="' + v + '" style="width:' + (w || 90) + 'px;text-align:center">';
  const set = (l, sub, ctl) => '<div class="row" style="padding:9px 0;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">' + l + "</div>" + (sub ? '<div class="mt">' + sub + "</div>" : "") + "</div>" + ctl + "</div>";
  let h = '<div class="box" style="padding-top:2px"><div class="row" style="padding:9px 0"><div><div style="font-size:13px;font-weight:500">Auto-bet</div><div class="mt">On = betting mode. Off = watching, alerts only.</div></div>' + tg("auto", p.player_id, p.auto_bet) + "</div>" +
    set("Injured or out", "Pauses bets and moves him to On deck", tg("inj", p.player_id, d.inj)) +
    set("Start betting after", "Games in a row without a goal", stepper("trigger_gap", p.trigger_gap, "games")) +
    set("Base bet", "", num("base_bet", p.base_bet)) +
    set("Interval", "Bet size multiplier after a loss", '<select data-set="mult" style="width:90px">' + [1.25, 1.5, 2, 3].map((m) => "<option" + (+p.mult === m ? " selected" : "") + ' value="' + m + '">x' + m + "</option>").join("") + "</select>") +
    set("Max bet", "Escalation pauses here", num("max_bet", p.max_bet)) +
    set("Bail after", "Lost bets in a row", stepper("bail_after", p.bail_after, "lost")) +
    set("Odds", "American, for profit math", num("odds", p.odds)) +
    set("Alert at gap", "While watching. Blank for none", '<input type="number" inputmode="numeric" data-set="alert_gap" value="' + (p.alert_gap ?? "") + '" placeholder="none" style="width:90px;text-align:center">') + "</div>";
  h += '<div class="box"><h3>Bet ladder</h3><table><tr><th>Bet</th><th>Amount</th><th>At risk</th><th>Net if win</th></tr>' + rows.map((r) => "<tr><td>" + r.n + "</td><td>$" + r.amt + "</td><td>$" + r.total + "</td><td>" + money(r.win, 1) + "</td></tr>").join("") + '</table><p class="mt" style="margin:6px 0 0">Bankroll needed to reach bail: <b style="font-weight:500;color:var(--tx)">$' + rows[rows.length - 1].total + "</b></p></div>";
  return h + (S.confirmRm ? '<div class="box row"><span>Remove ' + E(p.name) + " from your list?</span><span><button class=\"danger\" data-a=\"rm\" data-v=\"" + p.player_id + '">Remove</button> <button data-a="norm">Cancel</button></span></div>' : '<button class="danger big" data-a="askrm">' + ic("trash") + " Remove from my list</button>");
}

// ---------- bets: stats and log ----------
export function allBets(D) {
  const out = [];
  D.roster.forEach((p) => p.bets.forEach((b) => out.push({ ...b, pname: p.name, pid: p.player_id, team: p.team })));
  return out;
}
function betPL(b) { return b.skipped || b.result === "P" || b.result === "V" ? 0 : b.result === "L" ? -b.amount : profitFor(b.amount, b.odds); }
function cyclesOf(bs, D) {
  const m = {}; bs.forEach((b) => (m[b.pid + ":" + b.cycle_id] = m[b.pid + ":" + b.cycle_id] || []).push(b));
  const out = { w: 0, l: 0, depth: [0, 0, 0, 0, 0] };
  Object.values(m).forEach((c) => {
    const p = D.roster.find((x) => x.player_id === c[0].pid), w = c.find((b) => b.result === "W");
    if (w) { out.w++; out.depth[Math.min(w.bet_no, 5) - 1]++; } else if (c.filter((b) => b.result === "L").length >= (p ? p.bail_after : 5)) out.l++;
  });
  return out;
}
function curve(bs) {
  const days = {}; bs.forEach((b) => { days[b.date] = (days[b.date] || 0) + betPL(b); });
  let c = 0; return Object.keys(days).sort().map((k) => [k, (c += days[k])]);
}
function lineChart(pts) {
  if (pts.length < 2) return '<div class="mt center" style="padding:20px">Not enough settled bets in this range.</div>';
  const W = 340, H = 150, L = 42, R = 8, T = 8, B = 20, vals = pts.map((p) => p[1]), mn = Math.min(0, ...vals), mx = Math.max(0, ...vals);
  const step = [10, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000].find((s) => (mx - mn) / s <= 5) || 10000, lo = Math.floor(mn / step) * step; let hi = Math.ceil(mx / step) * step; if (hi === lo) hi = lo + step;
  const t0 = new Date(pts[0][0]).getTime(), t1 = new Date(pts[pts.length - 1][0]).getTime(), X = (t) => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R), Y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  let s = '<svg viewBox="0 0 ' + W + " " + H + '" width="100%" role="img" aria-label="Bankroll curve">';
  for (let v = lo; v <= hi; v += step) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" style="stroke:var(--bd2);stroke-width:' + (v === 0 ? 1 : 0.5) + ";" + (v === 0 ? "" : "stroke-dasharray:3 3") + '"/><text x="' + (L - 5) + '" y="' + (Y(v) + 3) + '" text-anchor="end" style="font-size:10px;fill:var(--tx2)">' + (v < 0 ? "-$" + Math.abs(v) : "$" + v) + "</text>";
  const fin = vals[vals.length - 1], col = fin < 0 ? "--d" : "--ok";
  s += '<polyline fill="none" stroke-linejoin="round" style="stroke:var(' + col + ');stroke-width:2" points="' + pts.map((p) => X(new Date(p[0]).getTime()).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ") + '"/><circle cx="' + X(t1) + '" cy="' + Y(fin) + '" r="3.5" style="fill:var(' + col + ')"/>';
  return s + '<text x="' + L + '" y="' + (H - 5) + '" style="font-size:10px;fill:var(--tx2)">' + dshort(pts[0][0]) + '</text><text x="' + (W - R) + '" y="' + (H - 5) + '" text-anchor="end" style="font-size:10px;fill:var(--tx2)">' + dshort(pts[pts.length - 1][0]) + "</text></svg>";
}
const inRange = (b, S, today) => S.brg === "all" || b.date >= etDate(-(S.brg === "30" ? 29 : 6));
const rangeChips = (S) => [["all", "Season"], ["30", "30 days"], ["7", "7 days"]].map((r) => '<span class="chip' + (S.brg === r[0] ? " s" : "") + '" data-a="brg" data-v="' + r[0] + '">' + r[1] + "</span>").join("");
export function bets(D, S) {
  const today = etDate(0), all = allBets(D).filter((b) => inRange(b, S, today));
  let h = '<div class="top"><b>Bets</b><button data-a="csv">' + ic("download") + " Export CSV</button></div>" + (S.csv ? '<div class="box"><div class="row"><b style="font-weight:500">CSV ready</b><button class="link" data-a="closecsv">Close</button></div><p class="mt">' + E(S.csvMsg || "") + '</p><textarea readonly rows="4" style="font-size:11px">' + E(S.csv) + "</textarea></div>" : "") +
    '<div class="tabs" style="grid-template-columns:1fr 1fr">' + [["stats", "Stats"], ["log", "Log"]].map((t) => '<button data-a="btab" data-v="' + t[0] + '" class="' + (S.btab === t[0] ? "a" : "") + '">' + t[1] + "</button>").join("") + "</div>";
  return h + (S.btab === "log" ? betLog(D, S, all) : betStats(D, S, all, today));
}
function betStats(D, S, all, today) {
  const set = all.filter((b) => (b.result === "W" || b.result === "L") && !b.skipped), net = set.reduce((a, b) => a + betPL(b), 0), staked = set.reduce((a, b) => a + b.amount, 0), wins = set.filter((b) => b.result === "W").length, cy = cyclesOf(set, D);
  const pend = all.filter((b) => b.result === "P" && !b.skipped && b.date >= today), risk = pend.reduce((a, b) => a + b.amount, 0), win = pend.reduce((a, b) => a + profitFor(b.amount, b.odds), 0), mxd = Math.max(1, cy.l, ...cy.depth);
  let h = rangeChips(S) + '<div class="kp"><div><div class="mt">Net profit</div><div class="v" style="color:var(' + (net < 0 ? "--d" : "--ok") + ')">' + money(net, 1) + '</div></div><div><div class="mt">ROI on staked</div><div class="v">' + (staked ? ((net / staked) * 100).toFixed(1) : "0.0") + '%</div></div><div><div class="mt">Bets placed</div><div class="v">' + set.length + '</div><div class="mt">' + wins + " won · " + (set.length - wins) + ' lost</div></div><div><div class="mt">Cycles won</div><div class="v">' + (cy.w + cy.l ? Math.round((cy.w / (cy.w + cy.l)) * 100) : 0) + '%</div><div class="mt">' + cy.w + " won · " + cy.l + " bailed</div></div></div>";
  h += '<div class="box"><h3>Bankroll curve</h3>' + lineChart(curve(set)) + '<p class="mt" style="margin:4px 0 0">Cumulative profit and loss. Settled bets only.</p></div>';
  h += '<div class="box"><h3>Where cycles end</h3><div class="mt" style="margin:-4px 0 8px">How deep the ladder went before the win</div>' + cy.depth.map((n, i) => '<div class="bar"><span style="width:52px">Bet ' + (i + 1) + (i === 4 ? "+" : "") + '</span><div class="tr"><div class="fl" style="width:' + (n / mxd) * 100 + '%;background:var(--fok)"></div></div><span style="width:22px;text-align:right">' + n + "</span></div>").join("") + '<div class="bar"><span style="width:52px">Bailed</span><div class="tr"><div class="fl" style="width:' + (cy.l / mxd) * 100 + '%;background:var(--fd)"></div></div><span style="width:22px;text-align:right">' + cy.l + "</span></div></div>";
  h += '<div class="box"><h3>Tonight</h3><div class="row"><div><div style="font-size:19px;font-weight:500">$' + risk + '</div><div class="mt">at risk across ' + pend.length + ' bets</div></div><div style="text-align:right"><div style="font-size:19px;font-weight:500;color:var(--ok)">+$' + win.toFixed(2) + '</div><div class="mt">if every bet hits</div></div></div></div>';
  const rows = D.roster.map((p) => { const pb = set.filter((b) => b.pid === p.player_id); return { p, n: pb.reduce((a, b) => a + betPL(b), 0), c: pb.length }; }).filter((r) => r.c).sort((a, b) => b.n - a.n);
  h += '<div class="box"><h3>By player</h3>' + (rows.length ? '<table><tr><th>Player</th><th>Bets</th><th>Net</th></tr>' + rows.map((r) => '<tr style="cursor:pointer" data-a="bpf" data-v="' + r.p.player_id + '"><td>' + E(r.p.name) + ' <span class="mt">' + E(r.p.team) + "</span></td><td>" + r.c + '</td><td style="font-weight:500;color:var(' + (r.n < 0 ? "--d" : "--ok") + ')">' + money(r.n, 1) + "</td></tr>").join("") + '</table><p class="mt" style="margin:6px 0 0">Tap a player to see his bets.</p>' : '<div class="mt">No settled bets yet.</div>') + "</div>";
  return h;
}
function betLog(D, S, all) {
  const rows = all.filter((b) => (S.bfp === "all" || b.pid === +S.bfp) && (S.bfr === "all" || (S.bfr === "W" && b.result === "W" && !b.skipped) || (S.bfr === "L" && b.result === "L" && !b.skipped) || (S.bfr === "P" && b.result === "P" && !b.skipped) || (S.bfr === "X" && b.skipped))).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const tot = rows.reduce((a, b) => a + betPL(b), 0), now = Date.now(), today = etDate(0);
  let h = '<select data-s="bfp" style="margin-bottom:8px"><option value="all">All players</option>' + D.roster.map((p) => '<option value="' + p.player_id + '"' + (+S.bfp === p.player_id ? " selected" : "") + ">" + E(p.name) + "</option>").join("") + "</select><div>" + rangeChips(S) + "</div><div>" + [["all", "All"], ["W", "Won"], ["L", "Lost"], ["P", "Pending"], ["X", "Skipped"]].map((r) => '<span class="chip' + (S.bfr === r[0] ? " s" : "") + '" data-a="bfr" data-v="' + r[0] + '">' + r[1] + "</span>").join("") + "</div>";
  h += '<div class="row" style="margin:0 2px 4px"><span class="mt">' + rows.length + ' bets</span><span class="mt">Net <b style="font-weight:500;color:var(' + (tot < 0 ? "--d" : "--ok") + ')">' + money(tot, 1) + "</b></span></div>";
  if (!rows.length) return h + '<div class="box center" style="padding:22px"><b style="font-weight:500">No bets match</b><p class="mt" style="margin:2px 0 0">Bets appear here once a game is on and a player is in Betting now.</p></div>';
  let day = ""; h += '<div class="box" style="padding:2px 12px">';
  rows.slice(0, S.blim).forEach((b) => {
    const ds = b.date === today ? "Tonight" : dshort(b.date); if (ds !== day) { day = ds; h += '<div class="dh" style="margin:8px 0 0">' + ds + "</div>"; }
    const r = b.skipped ? P("nu", "Skipped") : b.result === "W" ? P("ok", "Won") : b.result === "L" ? P("dn", "Lost") : b.result === "V" ? P("nu", "Void") : P("wn", "Pending"), v = betPL(b), lk = locked(b, now);
    h += '<div class="lr" data-a="bopen" data-v="' + b.id + '"><div class="row"><div><div style="font-size:13px' + (b.skipped ? ";text-decoration:line-through;color:var(--tx2)" : "") + '">' + E(b.pname) + '</div><div class="mt">' + (b.home === b.team ? "vs " + b.away : "@ " + b.home) + " · bet " + b.bet_no + " · $" + b.amount + " at " + (b.odds > 0 ? "+" : "") + b.odds + '</div></div><div style="text-align:right">' + r + '<div style="font-size:13px;font-weight:500;margin-top:3px;color:var(' + (!v ? "--tx2" : v < 0 ? "--d" : "--ok") + ')">' + (v ? money(v, 1) : "–") + "</div></div></div>" +
      (S.bopen === b.id ? '<div style="margin-top:8px;background:var(--neu);border-radius:8px;padding:8px 10px" data-a="noop">' + (b.result === "P" && !lk ? '<div class="row"><div><div style="font-size:13px">Skip this bet</div><div class="mt">Locks at puck drop' + (b.start ? ", " + etTime(b.start) : "") + ". After that it cannot be changed.</div></div>" + tg("skip", b.pid + ":" + b.id, b.skipped) + "</div>" : '<div class="row" style="justify-content:flex-start;gap:8px">' + ic("lock") + '<div><div style="font-size:13px">Locked at puck drop</div><div class="mt">Cycle ' + b.cycle_id + ". Settled bets cannot be edited.</div></div></div>") + "</div>" : "") + "</div>";
  });
  h += "</div>"; if (rows.length > S.blim) h += '<button style="width:100%" data-a="bmore">Show 20 more</button>';
  return h;
}
export function csvOf(D, S) {
  const today = etDate(0), rows = allBets(D).filter((b) => inRange(b, S, today) && (S.bfp === "all" || b.pid === +S.bfp)).sort((a, b) => a.date.localeCompare(b.date));
  const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  return ["Date,Player,Team,Opponent,Cycle,Bet #,Amount,Odds,Result,Profit"].concat(rows.map((b) => [b.date, q(b.pname), b.team, b.home === b.team ? b.away : b.home, b.cycle_id, b.bet_no, b.amount, (b.odds > 0 ? "+" : "") + b.odds, b.skipped ? "Skipped" : b.result === "W" ? "Won" : b.result === "L" ? "Lost" : b.result === "V" ? "Void" : "Pending", b.skipped || b.result === "P" || b.result === "V" ? "" : betPL(b).toFixed(2)].join(","))).join("\n");
}

// ---------- alerts ----------
const AT = {
  gap: ["Watch trigger hit", "A watched player reaches the gap you set", "eye", "wn", true, true], live: ["On deck went live", "An on-deck player reaches his trigger and starts betting", "bolt", "ok", true, false],
  max: ["Max bet reached", "Escalation is paused at your max bet", "alarm", "dn", true, true], bail: ["Bailed", "Lost bets hit your bail limit and auto-bet turned off", "door-exit", "dn", true, true],
  line: ["Injured player added to lineup", "A player with an active injury note shows in tonight's lineup", "medical-cross", "dn", true, false], comm: ["Friend bets a new player", "Someone in your groups bets a player not on your roster", "users", "ac", false, false],
};
const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 60 ? m + "m ago" : m < 1440 ? Math.round(m / 60) + "h ago" : dshort(iso.slice(0, 10)); };
export function alerts(D, S) {
  const un = D.alerts.filter((a) => !a.read).length;
  let h = '<div class="top"><b>Alerts</b></div><div class="tabs" style="grid-template-columns:1fr 1fr">' + [["inbox", "Inbox"], ["set", "Settings"]].map((t) => '<button data-a="atab" data-v="' + t[0] + '" class="' + (S.atab === t[0] ? "a" : "") + '">' + t[1] + "</button>").join("") + "</div>";
  return h + (S.atab === "set" ? alertSettings(D, S) : inbox(D, S, un));
}
function inbox(D, S, un) {
  let h = [["all", "All"], ["act", "Needs action"]].map((f) => '<span class="chip' + (S.af === f[0] ? " s" : "") + '" data-a="af" data-v="' + f[0] + '">' + f[1] + "</span>").join("");
  const list = D.alerts.filter((a) => S.af === "all" || ((a.type === "gap" || a.type === "line") && !a.done_note));
  if (un) h += '<div class="row" style="margin:-2px 2px 8px"><span class="mt">' + un + ' unread</span><button class="link" data-a="readall">Mark all read</button></div>';
  if (!list.length) return h + '<div class="box center" style="padding:24px"><div style="font-size:26px;color:var(--mu)">' + ic("bell-off") + '</div><b style="font-weight:500">' + (S.af === "act" ? "Nothing needs you" : "No alerts yet") + '</b><p class="mt" style="margin:2px 0 0">Watch triggers, max bets, and lineup news land here.</p></div>';
  return h + list.map((a) => {
    const t = AT[a.type] || AT.comm, acts = [];
    if (!a.done_note) { if (a.type === "gap") acts.push(["astart", "Start betting"]); if (a.type === "line") acts.push(["aclear", "Cleared to play"]); if (a.pid) acts.push(["aopen", "Open player"]); }
    return '<div class="al' + (a.read ? "" : " un") + '" data-a="aread" data-v="' + a.id + '"><div style="display:flex;gap:10px"><div class="av ' + t[3] + '" style="cursor:default">' + ic(t[2]) + '</div><div style="flex:1;min-width:0"><div class="row" style="align-items:flex-start"><span style="font-size:13px;font-weight:' + (a.read ? 400 : 500) + '">' + E(a.title) + '</span><span class="mt" style="white-space:nowrap">' + ago(a.created_at) + '</span></div><div class="mt" style="margin:2px 0 8px;font-size:12px">' + E(a.body || "") + "</div>" +
      (a.done_note ? '<div style="font-size:12px;color:var(--ok)">' + ic("check") + " " + E(a.done_note) + "</div>" : '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + acts.map((x, i) => '<button data-a="' + x[0] + '" data-v="' + a.id + '"' + (i === 0 && x[0] !== "aopen" ? ' class="p"' : "") + ">" + x[1] + "</button>").join("") + '<button class="link" style="margin-left:auto" data-a="adis" data-v="' + a.id + '">Dismiss</button></div>') + "</div></div></div>";
  }).join("");
}
function alertSettings(D, S) {
  const pf = D.profile, ap = pf.alert_prefs || {}, t5 = (s) => (s || "").slice(0, 5);
  const opts = (arr, cur) => arr.map((x) => "<option" + (t5(cur) === x[0] ? " selected" : "") + ' value="' + x[0] + '">' + x[1] + "</option>").join("");
  let h = '<div class="box"><div class="row"><div><b style="font-weight:500">Push notifications</b><div class="mt">' + (S.pushMsg || "Alerts on this phone, even when the app is closed.") + '</div></div>' + tg("push", "", pf.push_on) + '</div><div class="row" style="margin-top:8px"><button class="link" data-a="ios">' + (S.ios ? "Hide" : "On iPhone?") + " install steps</button></div>" +
    (S.ios ? '<div class="mt" style="margin-top:8px;background:var(--neu);border-radius:8px;padding:8px 10px;line-height:1.6">iPhone push needs the app on your Home Screen (iOS 16.4 or later).<br>1. Open this site in Safari<br>2. Tap Share, then Add to Home Screen<br>3. Open it from the new icon and allow notifications</div>' : "") + "</div>";
  h += '<div class="box"><h3>What to alert me about</h3><div class="row" style="padding-bottom:4px"><span class="mt">Alert type</span><span class="mt" style="width:100px;display:flex;justify-content:space-around"><span>Push</span><span>Email</span></span></div>' +
    Object.keys(AT).map((k) => { const t = AT[k], c = ap[k] || [t[4], t[5]]; return '<div class="row" style="padding:7px 0;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">' + t[0] + '</div><div class="mt">' + t[1] + '</div></div><div style="display:flex;gap:14px">' + tg("ch", k + ":0", c[0]) + tg("ch", k + ":1", c[1]) + "</div></div>"; }).join("") + "</div>";
  h += '<div class="box"><div class="row"><div><h3 style="margin:0">Quiet hours</h3><div class="mt">Hold alerts until morning</div></div>' + tg("qh", "", pf.quiet_on) + "</div>" +
    (pf.quiet_on ? '<div class="row" style="margin-top:8px"><span>From</span><select data-p="quiet_start" style="width:110px">' + opts([["21:00", "9:00 PM"], ["22:00", "10:00 PM"], ["23:00", "11:00 PM"], ["00:00", "12:00 AM"]], pf.quiet_start) + '</select><span>to</span><select data-p="quiet_end" style="width:110px">' + opts([["06:00", "6:00 AM"], ["07:00", "7:00 AM"], ["08:00", "8:00 AM"], ["09:00", "9:00 AM"]], pf.quiet_end) + '</select></div><div class="row" style="margin-top:10px;padding-top:8px;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">Let urgent alerts through</div><div class="mt">Max bet, bail, and late lineup news</div></div>' + tg("qu", "", pf.quiet_urgent) + "</div>" : "") + "</div>";
  h += '<div class="box"><div class="row"><div><h3 style="margin:0">Daily email digest</h3><div class="mt">One summary instead of separate emails</div></div>' + tg("dg", "", pf.digest_on) + "</div>" + (pf.digest_on ? '<div class="row" style="margin-top:8px"><span>Send at</span><select data-p="digest_time" style="width:120px">' + opts([["06:00", "6:00 AM"], ["08:00", "8:00 AM"], ["12:00", "12:00 PM"], ["16:00", "4:00 PM"]], pf.digest_time) + "</select></div>" : "") + "</div>";
  const w = D.roster.filter((p) => !p.auto_bet);
  h += '<div class="box"><h3>Watch triggers</h3><div class="mt" style="margin:-4px 0 6px">Players in Watching. Alert me at this gap.</div>' + (w.length ? w.map((p) => '<div class="row" style="padding:7px 0;border-top:.5px solid var(--bd)"><span style="font-size:13px">' + E(p.name) + '</span><div class="st"><button data-a="wgap" data-v="' + p.player_id + ':-1" aria-label="Lower">-</button><span style="min-width:64px;text-align:center">' + (p.alert_gap || "off") + (p.alert_gap ? " games" : "") + '</span><button data-a="wgap" data-v="' + p.player_id + ':1" aria-label="Raise">+</button></div></div>').join("") : '<div class="mt">Nobody is in Watching.</div>') + "</div>";
  return h + '<p class="mt center">Email delivery needs an email service connected. Push and in-app alerts work now.</p>';
}

// ---------- account settings ----------
export function settings(D, S) {
  const pf = D.profile, num = (f, v) => '<input type="number" inputmode="decimal" data-p="' + f + '" value="' + v + '" style="width:90px;text-align:center">';
  const set = (l, sub, c) => '<div class="row" style="padding:9px 0;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">' + l + "</div>" + (sub ? '<div class="mt">' + sub + "</div>" : "") + "</div>" + c + "</div>";
  return '<div class="top"><b>Settings</b></div>' + (S.demo ? '<div class="demo">Demo mode. Sample data, nothing is saved.</div>' : "") +
    '<div class="box"><div class="row"><div><div class="mt">Signed in as</div><div>' + E(D.user.email || "") + '</div></div><button data-a="signout">Sign out</button></div></div>' +
    '<div class="box" style="padding-top:2px"><h3 style="padding-top:9px">Default rules for new players</h3><div class="mt" style="margin-bottom:2px">Each player can override these in his own Settings tab.</div>' + set("Base bet", "", num("default_base", pf.default_base)) + set("Interval", "Bet size multiplier after a loss", '<select data-p="default_mult" style="width:90px">' + [1.25, 1.5, 2, 3].map((m) => "<option" + (+pf.default_mult === m ? " selected" : "") + ' value="' + m + '">x' + m + "</option>").join("") + "</select>") + set("Max bet", "", num("default_max", pf.default_max)) + set("Bail after", "Lost bets in a row", num("default_bail", pf.default_bail)) + set("Odds", "American", num("default_odds", pf.default_odds)) + "</div>" +
    '<div class="box"><h3>Add to your Home Screen</h3><p class="mt" style="margin:0;line-height:1.6">iPhone: open this site in Safari, tap Share, then Add to Home Screen. Android: open the browser menu and tap Install app. This is required for push alerts on iPhone.</p></div>' +
    '<div class="box"><h3>Play within your limits</h3><p class="mt" style="margin:0;line-height:1.6">This app tracks bets you place elsewhere. It does not place bets or take money, and it is for adults of legal betting age only. Betting can lose money. If gambling is causing problems, call or text the National Problem Gambling Helpline at 1-800-GAMBLER (1-800-426-2537).</p></div>' +
    '<p class="mt center">Dollar amounts and bankroll are never shared with friends.</p>';
}

// ---------- sign in and onboarding ----------
export function auth(S) {
  const su = S.authMode === "up";
  return '<div style="text-align:center;margin:30px 0 18px"><div style="font-size:42px;color:var(--fd)">' + ic("alarm") + '</div><h1>Goal tracker</h1><p class="sub">Track goal scorers and your martingale bets, with alerts when a player hits his gap.</p></div>' +
    '<div class="box"><input type="email" id="em" placeholder="Email" autocomplete="email" value="' + E(S.email || "") + '" style="margin-bottom:8px"><input type="password" id="pw" placeholder="Password (6 or more characters)" autocomplete="' + (su ? "new-password" : "current-password") + '">' +
    (su ? '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:12px;color:var(--tx2)"><input type="checkbox" id="age"' + (S.age ? " checked" : "") + '> I am of legal betting age where I live and understand this app tracks bets, it does not place them.</label>' : "") +
    (S.err ? '<div class="err">' + E(S.err) + "</div>" : "") + '<button class="p big" style="margin-top:10px" data-a="' + (su ? "signup" : "signin") + '">' + (S.busy ? "One moment..." : su ? "Create account" : "Sign in") + '</button><div class="center mt"><button class="link" data-a="authmode">' + (su ? "I already have an account" : "New here? Create an account") + "</button></div></div>" +
    '<div class="center"><button class="link" data-a="demo">Try the demo with sample data</button></div>';
}
const bigAmt = (set, n) => ladderAmount(set.base_bet, set.mult, set.max_bet, n);
export function onboard(D, S) {
  const o = S.ob, rules = o.rules;
  const steps = ["how", "rules", "players", "gaps"];
  const bar = o.fromApp ? '<div class="top"><button class="ic" data-a="go" data-v="dash" aria-label="Back">' + ic("arrow-left") + "</button><b>Add players</b></div>" : '<div class="mt center" style="margin-bottom:10px">' + (o.step === "gaps" ? "Almost done" : "Step " + (steps.indexOf(o.step) + 1) + " of 3") + "</div>";
  if (o.step === "how") return bar + "<h1>How it works</h1><p class=\"sub\">Players sort themselves into three sections based on their gap and your settings.</p>" +
    [["ok", "bolt", "Betting now", "Auto-bet is on and he has reached your trigger gap. Bets double after each loss and reset on a win."], ["pr", "hourglass", "On deck", "Auto-bet is on but he has not reached the trigger yet, or he is injured. He moves up on his own."], ["nu", "eye", "Watching", "No bets. You get an alert when he reaches a gap you choose, then you decide."]].map((x) => '<div class="box" style="border-left:3px solid var(--' + (x[0] === "ok" ? "fok" : x[0] === "pr" ? "pr" : "mu") + ')"><div style="font-weight:500">' + ic(x[1]) + " " + x[2] + '</div><div class="mt" style="margin-top:2px">' + x[3] + "</div></div>").join("") +
    '<p class="mt">This app only tracks bets you place with your own sportsbook. Nothing here moves money.</p><button class="p big" data-a="obnext" data-v="rules">Continue</button>';
  if (o.step === "rules") {
    const rows = ladderRows(rules.base_bet, rules.mult, rules.max_bet, rules.bail_after, rules.odds), tot = rows[rows.length - 1].total;
    return bar + "<h1>Your bankroll rules</h1><p class=\"sub\">These are the defaults for every player. You can change any player later.</p>" +
      Object.keys(PRESETS).map((k) => { const x = PRESETS[k]; return '<div class="opt' + (o.preset === k ? " a" : "") + '" data-a="preset" data-v="' + k + '"><b style="font-weight:500">' + x.name + '</b><div class="mt">$' + x.base_bet + " base, x" + x.mult + ", max $" + x.max_bet + ", bail after " + x.bail_after + "</div></div>"; }).join("") +
      '<div class="opt' + (o.preset === "custom" ? " a" : "") + '" data-a="preset" data-v="custom"><b style="font-weight:500">Custom</b><div class="mt">Set your own numbers</div></div>' +
      (o.preset === "custom" ? '<div class="box"><div class="row" style="margin-bottom:6px"><span>Base bet</span><input type="number" data-r="base_bet" value="' + rules.base_bet + '" style="width:90px;text-align:center"></div><div class="row" style="margin-bottom:6px"><span>Interval</span><select data-r="mult" style="width:90px">' + [1.25, 1.5, 2, 3].map((m) => "<option" + (+rules.mult === m ? " selected" : "") + ' value="' + m + '">x' + m + "</option>").join("") + '</select></div><div class="row" style="margin-bottom:6px"><span>Max bet</span><input type="number" data-r="max_bet" value="' + rules.max_bet + '" style="width:90px;text-align:center"></div><div class="row"><span>Bail after</span><input type="number" data-r="bail_after" value="' + rules.bail_after + '" style="width:90px;text-align:center"></div></div>' : "") +
      '<div class="box"><h3>Your ladder</h3><div class="mt">' + rows.map((r) => "$" + r.amt).join(" → ") + '</div><p class="mt" style="margin:6px 0 0">Bankroll needed to reach bail on one player: <b style="font-weight:500;color:var(--tx)">$' + tot + "</b></p></div>" +
      '<button class="p big" data-a="obrules">Continue</button>';
  }
  if (o.step === "players") {
    const sel = o.sel;
    let h = bar + "<h1>Pick your players</h1><p class=\"sub\">Search any NHL player, or start from a list.</p><input type=\"text\" id=\"obq\" placeholder=\"Search players\" autocomplete=\"off\" value=\"" + E(o.q || "") + '"><div id="obres">' + (o.results ? obResults(o) : "") + "</div>";
    h += '<h2 style="margin-top:14px">Suggested lists</h2>' + LISTS.map((l) => '<div class="box"><div class="row"><div><b style="font-weight:500">' + E(l.name) + '</b><div class="mt">' + l.note + '</div></div><button data-a="oblist" data-v="' + l.id + '">Add list</button></div><div class="mt" style="margin-top:6px">' + l.players.map((x) => E(x[0])).join(", ") + "</div></div>").join("");
    h += '<h2 style="margin-top:14px">Your list (' + sel.length + ")</h2>" + (sel.length ? sel.map((x, i) => '<div class="box"><div class="row"><b style="font-weight:500">' + E(x.name) + (x.team ? ' <span class="mt">' + E(x.team) + "</span>" : "") + '</b><button class="link danger" data-a="obdel" data-v="' + i + '">Remove</button></div><div class="row" style="margin-top:8px"><div class="tabs" style="margin:0;grid-template-columns:1fr 1fr;width:170px"><button data-a="obmode" data-v="' + i + ':bet" class="' + (x.mode === "bet" ? "a" : "") + '">Betting</button><button data-a="obmode" data-v="' + i + ':watch" class="' + (x.mode === "watch" ? "a" : "") + '">Watching</button></div><div class="st"><span class="mt">' + (x.mode === "bet" ? "Start at gap" : "Alert at gap") + '</span><button data-a="obtrg" data-v="' + i + ':-1" aria-label="Lower">-</button><span style="min-width:20px;text-align:center">' + x.trigger + '</span><button data-a="obtrg" data-v="' + i + ':1" aria-label="Raise">+</button></div></div></div>').join("") : '<div class="mt">Nobody yet. You can also skip this and add players later.</div>');
    return h + (o.err ? '<div class="err">' + E(o.err) + "</div>" : "") + '<button class="p big" style="margin-top:8px" data-a="obfinish"' + (o.busy ? " disabled" : "") + ">" + (o.busy ? E(o.busy) : sel.length ? "Continue" : "Skip for now") + "</button>";
  }
  // gaps
  const need = o.prep.filter((x) => x.mode === "bet" && x.gap > x.trigger);
  return bar + "<h1>Some players are mid-gap</h1><p class=\"sub\">These players are already past their trigger. Start at your base bet, or match where the ladder would be if you had been betting?</p>" +
    '<div class="row mb"><span class="mt">Apply to all</span><span><button data-a="obchoiceall" data-v="fresh">Start fresh</button> <button data-a="obchoiceall" data-v="match">Match the gap</button></span></div>' +
    need.map((x) => { const n = x.gap - x.trigger + 1, amt = bigAmt(rules, n), behind = ladderRows(rules.base_bet, rules.mult, rules.max_bet, 99, 120).slice(0, n - 1).reduce((a, r) => a + r.amt, 0), c = x.choice || "fresh", big = amt >= rules.max_bet / 2;
      return '<div class="box"><div class="row"><b style="font-weight:500">' + E(x.name) + '</b><span class="mt">gap ' + x.gap + ", trigger " + x.trigger + '</span></div><div class="opt' + (c === "fresh" ? " a" : "") + '" style="margin-top:8px" data-a="obchoice" data-v="' + x.id + ':fresh"><b style="font-weight:500">Start fresh</b><div class="mt">First bet $' + rules.base_bet + "</div></div><div class=\"opt" + (c === "match" ? " a" : "") + '" data-a="obchoice" data-v="' + x.id + ':match"><b style="font-weight:500">Match the gap</b><div class="mt">Bet $' + amt + " now, as if you had lost " + (n - 1) + " bets ($" + behind + " behind)</div></div>" + (c === "match" && big ? '<div class="err">That is a large bet for your bankroll. Check you are comfortable before matching.</div>' : "") + "</div>"; }).join("") +
    (o.err ? '<div class="err">' + E(o.err) + "</div>" : "") + '<button class="p big" data-a="obadd"' + (o.busy ? " disabled" : "") + ">" + (o.busy ? E(o.busy) : "Add players and finish") + "</button>";
}
export function obResults(o) {
  if (!o.results.length) return '<div class="mt" style="padding:8px">' + (o.q && o.q.length > 1 ? "No players found." : "") + "</div>";
  return '<div class="box" style="padding:2px 12px;margin-top:8px">' + o.results.map((r) => '<div class="row" style="padding:8px 0;border-top:.5px solid var(--bd)"><span style="font-size:13px">' + E(r.name) + ' <span class="mt">' + E(r.team) + " · " + E(r.pos) + '</span></span><button data-a="obpick" data-v="' + r.id + '">Add</button></div>').join("") + "</div>";
}

// ---------- add one player (after onboarding) ----------
export function addPlayer(D, S) {
  const a = S.addp;
  let h = '<div class="top"><button class="ic" data-a="go" data-v="dash" aria-label="Back">' + ic("arrow-left") + "</button><b>Add a player</b></div>";
  if (a.picked) {
    const x = a.picked, trg = a.trigger, pf = D.profile, mid = a.mode === "bet" && x.gap > trg, n = x.gap - trg + 1, amt = ladderAmount(pf.default_base, pf.default_mult, pf.default_max, n);
    return h + '<div class="box"><div class="row"><div><b style="font-weight:500">' + E(x.name) + '</b><div class="mt">' + E(x.team || "") + " · " + E(x.position || x.pos || "") + '</div></div><span class="pill nu">Gap ' + x.gap + "</span></div></div>" +
      '<div class="tabs" style="grid-template-columns:1fr 1fr"><button data-a="admode" data-v="bet" class="' + (a.mode === "bet" ? "a" : "") + '">Betting</button><button data-a="admode" data-v="watch" class="' + (a.mode === "watch" ? "a" : "") + '">Watching</button></div>' +
      '<div class="box row"><span>' + (a.mode === "bet" ? "Start betting at gap" : "Alert me at gap") + '</span><div class="st"><button data-a="adtrg" data-v="-1" aria-label="Lower">-</button><span style="min-width:24px;text-align:center">' + trg + '</span><button data-a="adtrg" data-v="1" aria-label="Raise">+</button></div></div>' +
      (mid ? '<div class="box"><b style="font-weight:500">He is mid-gap</b><div class="opt' + (a.choice === "fresh" ? " a" : "") + '" style="margin-top:8px" data-a="adchoice" data-v="fresh"><b style="font-weight:500">Start fresh</b><div class="mt">First bet $' + pf.default_base + '</div></div><div class="opt' + (a.choice === "match" ? " a" : "") + '" data-a="adchoice" data-v="match"><b style="font-weight:500">Match the gap</b><div class="mt">Bet $' + amt + " now, as if you had lost " + (n - 1) + " bets</div></div>" + (a.choice === "match" && amt >= pf.default_max / 2 ? '<div class="err">That is a large bet for your bankroll.</div>' : "") + "</div>" : "") +
      (a.err ? '<div class="err">' + E(a.err) + "</div>" : "") + '<button class="p big" data-a="adgo"' + (a.busy ? " disabled" : "") + ">" + (a.busy ? "Adding..." : "Add to my list") + '</button><button class="big" data-a="adreset">Pick someone else</button>';
  }
  h += '<input type="text" id="adq" placeholder="Search any NHL player" autocomplete="off" value="' + E(a.q || "") + '"><div id="adres">' + (a.results ? adResults(a, D) : "") + "</div>" + (a.err ? '<div class="err">' + E(a.err) + "</div>" : "");
  return h + '<p class="mt center" style="margin-top:14px">Or <button class="link" data-a="lists">use a suggested list</button></p>';
}
export function adResults(a, D) {
  if (!a.results.length) return '<div class="mt" style="padding:8px">' + (a.q && a.q.length > 1 ? "No players found." : "") + "</div>";
  return '<div class="box" style="padding:2px 12px;margin-top:8px">' + a.results.map((r) => { const has = D.roster.some((p) => p.player_id === r.id); return '<div class="row" style="padding:8px 0;border-top:.5px solid var(--bd)"><span style="font-size:13px">' + E(r.name) + ' <span class="mt">' + E(r.team) + " · " + E(r.pos) + "</span></span>" + (has ? '<span class="mt">On your list</span>' : '<button data-a="adpick" data-v="' + r.id + '">Select</button>') + "</div>"; }).join("") + "</div>";
}

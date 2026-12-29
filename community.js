// Community: private groups with invite codes, a shared feed, compare grid, message board, opt-in leaderboard.
// Dollar amounts and bankroll are never shared. What each member shares is controlled by their sharing level.
import * as api from "./data.js";
import { E, dshort, LISTS } from "./lib.js";

const TR = {}; LISTS.forEach((l, i) => l.players.forEach((p) => { if (p[2] && !(p[2] in TR)) TR[p[2]] = i; TR[p[0]] = TR[p[0]] ?? i; }));
const trank = (r) => TR[+r.player_id] ?? TR[r.player_name] ?? 99;
const byTier = (a, b) => trank(a) - trank(b) || (b.level || 0) - (a.level || 0) || String(a.player_name).localeCompare(b.player_name);

const ic = (n) => '<i class="ti ti-' + n + '" aria-hidden="true"></i>';
const tg = (a, v, on) => '<div class="tg' + (on ? " on" : "") + '" data-a="' + a + '" data-v="' + E(v) + '" role="switch" aria-checked="' + !!on + '"></div>';
const SHARE = [["none", "Nothing", "Others see that you are in the group, nothing else."], ["players", "Players only", "Others see who you follow."], ["status", "Players and status", "Also whether each is betting, watching or bailed."], ["bets", "Players, status and bet level", "Also how deep in the ladder each bet is. Never dollar amounts."]];
const MODE = { betting: ["ok", "Betting"], watching: ["nu", "Watching"], bailed: ["dn", "Bailed"] };
const P = (c, t) => '<span class="pill ' + c + '">' + t + "</span>";

export const C = { loaded: false, gid: null, tab: "feed", groups: [], feed: [], lb: [], msgs: [], mem: [], form: null, err: "", busy: false, copied: false };

// ---------- data ----------
const demoNow = Date.now();
function demoLoad() {
  C.groups = [{ group_id: 1, nick: "You", share: "status", leaderboard: true, group: { id: 1, name: "Smash Bros crew", code: "K7QX2M", owner_id: "demo" } }];
  C.loaded = true;
}
function demoOpen() {
  const f = (u, n, s, pid, pn, t, m, l) => ({ user_id: u, nick: n, share: s, player_id: pid, player_name: pn, team: t, mode: m, level: l });
  C.feed = [
    f("a", "Mike", "bets", 9000, "Leon Draisaitl", "EDM", "betting", 3), f("a", "Mike", "bets", 9001, "Connor McDavid", "EDM", "betting", 1), f("a", "Mike", "bets", 9002, "Kirill Kaprizov", "MIN", "betting", 5),
    f("b", "Dave", "status", 9000, "Leon Draisaitl", "EDM", "betting", null), f("b", "Dave", "status", 9013, "Matthew Schaefer", "NYI", "watching", null), f("b", "Dave", "status", 9006, "Artturi Lehkonen", "COL", "betting", null),
    f("c", "Jess", "players", 9003, "Kyle Connor", "WPG", null, null), f("c", "Jess", "players", 9000, "Leon Draisaitl", "EDM", null, null),
  ];
  C.lb = [{ user_id: "a", nick: "Mike", bets: 41, roi: 6.4, cycles_won: 14, cycles_done: 16 }, { user_id: "demo", nick: "You", bets: 33, roi: 3.1, cycles_won: 11, cycles_done: 13 }, { user_id: "b", nick: "Dave", bets: 28, roi: -1.8, cycles_won: 8, cycles_done: 10 }];
  C.msgs = [{ id: 2, user_id: "b", nick: "Dave", body: "Schaefer is at 6 without a goal. Might start him.", created_at: new Date(demoNow - 3600000).toISOString() }, { id: 1, user_id: "a", nick: "Mike", body: "Kaprizov maxed out again. Brutal.", created_at: new Date(demoNow - 7200000).toISOString() }];
  C.mem = [{ user_id: "a", nick: "Mike", share: "bets" }, { user_id: "b", nick: "Dave", share: "status" }, { user_id: "c", nick: "Jess", share: "players" }, { user_id: "demo", nick: "You", share: "status" }];
}
const sbc = () => api.client();

export async function load() {
  if (api.isDemo()) return demoLoad();
  const sb = sbc();
  const { data: u } = await sb.auth.getUser(); C.uid = u && u.user ? u.user.id : null;
  const { data, error } = await sb.from("group_members").select("group_id,nick,share,leaderboard,group:groups(id,name,code,owner_id)").order("joined_at");
  if (error) throw new Error(error.message);
  C.groups = data || []; C.loaded = true;
}
async function openGroup(gid) {
  C.gid = gid; C.tab = "feed"; C.err = "";
  if (api.isDemo()) return demoOpen();
  const sb = sbc();
  const [f, l, m, mem] = await Promise.all([
    sb.rpc("group_feed", { p_group: gid }), sb.rpc("group_leaderboard", { p_group: gid }),
    sb.from("group_messages").select("id,user_id,body,created_at").eq("group_id", gid).order("id", { ascending: false }).limit(50),
    sb.from("group_members").select("user_id,nick,share").eq("group_id", gid),
  ]);
  for (const r of [f, l, m, mem]) if (r.error) throw new Error(r.error.message);
  C.feed = f.data || []; C.lb = l.data || []; C.mem = mem.data || [];
  const nick = {}; C.mem.forEach((x) => { nick[x.user_id] = x.nick; });
  C.msgs = (m.data || []).map((x) => ({ ...x, nick: nick[x.user_id] || "Member" }));
}
const mine = () => C.groups.find((g) => g.group_id === C.gid);

// ---------- views ----------
function shareSelect(id, cur) {
  return '<select id="' + id + '">' + SHARE.map((s) => '<option value="' + s[0] + '"' + (cur === s[0] ? " selected" : "") + ">" + s[1] + "</option>").join("") + "</select>";
}
function home(D, S) {
  let h = '<div class="top"><b>Community</b></div>';
  if (!C.groups.length) h += '<div class="box center" style="padding:20px 14px"><div style="font-size:28px;color:var(--mu)">' + ic("users") + '</div><h2 style="margin-top:6px">No groups yet</h2><p class="sub">Make a private group for you and your buds. Everyone chooses what they share. Dollar amounts are never shown.</p></div>';
  h += C.groups.map((g) => '<div class="box" style="cursor:pointer" data-a="cmopen" data-v="' + g.group_id + '"><div class="row"><div><b style="font-weight:500">' + E(g.group.name) + '</b><div class="mt">You are ' + E(g.nick) + " · sharing: " + E((SHARE.find((x) => x[0] === g.share) || SHARE[2])[1]) + "</div></div>" + ic("chevron-right") + "</div></div>").join("");
  const f = C.form;
  h += '<div class="row" style="gap:8px;margin-top:4px"><button class="big" data-a="cmform" data-v="create"' + (f === "create" ? ' style="border-color:var(--fa)"' : "") + '>Create a group</button><button class="big" data-a="cmform" data-v="join"' + (f === "join" ? ' style="border-color:var(--fa)"' : "") + ">Join with a code</button></div>";
  if (f) {
    h += '<div class="box">' + (f === "create" ? '<input type="text" id="cmname" maxlength="40" placeholder="Group name" style="margin-bottom:8px">' : '<input type="text" id="cmcode" maxlength="10" placeholder="Invite code" autocapitalize="characters" style="margin-bottom:8px">') +
      '<input type="text" id="cmnick" maxlength="24" placeholder="Your nickname in this group" style="margin-bottom:8px"><div class="mt" style="margin-bottom:4px">What do you want to share?</div>' + shareSelect("cmshare", "status") +
      '<div class="mt" id="cmshint" style="margin:6px 0 8px">You can change this any time.</div>' + (C.err ? '<div class="err">' + E(C.err) + "</div>" : "") +
      '<button class="p big" data-a="' + (f === "create" ? "cmcreate" : "cmjoin") + '"' + (C.busy ? " disabled" : "") + ">" + (C.busy ? "One moment..." : f === "create" ? "Create group" : "Join group") + "</button></div>";
  }
  return h + '<p class="mt center">Only people with your invite code can join. Leave a group any time.</p>';
}
function lbBox() {
  if (!C.lb.length) return "";
  return '<div class="box"><h3>Leaderboard</h3><div class="mt" style="margin:-4px 0 6px">Opt-in. Percentages only, never dollars.</div><table><tr><th>Member</th><th>Bets</th><th>ROI</th><th>Cycles won</th></tr>' +
    C.lb.map((r, i) => "<tr><td>" + (i + 1) + ". " + E(r.nick) + "</td><td>" + r.bets + '</td><td style="font-weight:500;color:var(' + (+r.roi < 0 ? "--d" : "--ok") + ')">' + (r.roi == null ? "-" : (+r.roi > 0 ? "+" : "") + r.roi + "%") + "</td><td>" + (r.cycles_done ? Math.round((100 * r.cycles_won) / r.cycles_done) + "%" : "-") + "</td></tr>").join("") + "</table></div>";
}
function feedTab(D) {
  const own = new Set(D.roster.map((p) => +p.player_id));
  const by = {}; C.feed.slice().sort(byTier).forEach((r) => (by[r.user_id] = by[r.user_id] || { nick: r.nick, share: r.share, rows: [] }).rows.push(r));
  let h = lbBox();
  const ids = Object.keys(by);
  if (!ids.length) h += '<div class="box center mt" style="padding:16px">Nobody has shared players yet. Share the invite code from the Group tab.</div>';
  ids.forEach((u) => {
    const m = by[u], you = u === C.uid || u === "demo";
    h += '<div class="box"><div class="row" style="margin-bottom:4px"><b style="font-weight:500">' + E(m.nick) + (you ? ' <span class="mt">(you)</span>' : "") + '</b><span class="mt">' + m.rows.length + " players</span></div>" +
      m.rows.map((r) => { const md = MODE[r.mode]; const has = own.has(+r.player_id);
        return '<div class="row" style="padding:6px 0;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">' + E(r.player_name) + ' <span class="mt">' + E(r.team || "") + "</span></div></div><div style=\"display:flex;gap:6px;align-items:center\">" +
          (md ? P(md[0], md[1] + (r.level ? " · bet " + r.level : "")) : "") + (you ? "" : has ? '<span class="mt">On your list</span>' : '<button data-a="cmwatch" data-v="' + r.player_id + '">Add to Watching</button>') + "</div></div>"; }).join("") + "</div>";
  });
  return h;
}
function compareTab(D) {
  const ms = C.mem.filter((m) => m.share !== "none");
  const pl = {}; C.feed.forEach((r) => { pl[r.player_id] = pl[r.player_id] || { id: +r.player_id, name: r.player_name, by: {} }; pl[r.player_id].by[r.user_id] = r; });
  const rows = Object.values(pl).sort((a, b) => Object.keys(b.by).length - Object.keys(a.by).length || (TR[a.id] ?? TR[a.name] ?? 99) - (TR[b.id] ?? TR[b.name] ?? 99) || a.name.localeCompare(b.name));
  if (!rows.length) return '<div class="box center mt" style="padding:16px">Nothing to compare yet.</div>';
  const cell = (r) => { if (!r) return '<span class="mt">-</span>'; const md = MODE[r.mode]; return md ? P(md[0], md[1].slice(0, 1)) : '<span style="color:var(--fok)">' + ic("point-filled") + "</span>"; };
  return '<div class="box" style="overflow-x:auto"><table><tr><th>Player</th>' + ms.map((m) => "<th>" + E(m.nick) + "</th>").join("") + "</tr>" +
    rows.map((p) => "<tr><td>" + E(p.name) + "</td>" + ms.map((m) => '<td style="text-align:center">' + cell(p.by[m.user_id]) + "</td>").join("") + "</tr>").join("") +
    '</table><p class="mt" style="margin:6px 0 0">B betting, W watching, X bailed. A dot means they follow him and share nothing more.</p></div>';
}
function boardTab() {
  let h = '<div class="box"><textarea id="cmmsg" rows="2" maxlength="500" placeholder="Say something to the group"></textarea><div class="row" style="margin-top:6px"><span class="mt">Visible to everyone in this group</span><button class="p" data-a="cmsend">Post</button></div>' + (C.err ? '<div class="err">' + E(C.err) + "</div>" : "") + "</div>";
  if (!C.msgs.length) return h + '<div class="mt center">No messages yet.</div>';
  return h + C.msgs.map((m) => '<div class="box"><div class="row"><b style="font-weight:500;font-size:13px">' + E(m.nick) + '</b><span class="mt">' + dshort(m.created_at.slice(0, 10)) + '</span></div><div style="font-size:13px;margin-top:3px;white-space:pre-wrap">' + E(m.body) + "</div>" + (m.user_id === C.uid || m.user_id === "demo" ? '<button class="link danger" style="margin-top:4px" data-a="cmdel" data-v="' + m.id + '">Delete</button>' : "") + "</div>").join("");
}
function groupTab() {
  const g = mine(); if (!g) return "";
  return '<div class="box"><h3>Invite code</h3><div class="row"><b style="font-size:22px;letter-spacing:3px;font-weight:500">' + E(g.group.code) + '</b><button data-a="cmcopy">' + (C.copied ? "Copied" : "Copy invite") + '</button></div><p class="mt" style="margin:6px 0 0">Send this to your buds. They sign up, open Community, and tap Join with a code.</p></div>' +
    '<div class="box"><h3>What I share</h3>' + shareSelect("cmmyshare", g.share).replace("<select ", '<select data-cm="share" ') + '<p class="mt" style="margin:6px 0 0">' + E((SHARE.find((x) => x[0] === g.share) || SHARE[2])[2]) + "</p>" +
    '<div class="row" style="margin-top:10px;padding-top:8px;border-top:.5px solid var(--bd)"><div><div style="font-size:13px">Show me on the leaderboard</div><div class="mt">ROI and cycles won, as percentages</div></div>' + tg("cmlb", "", g.leaderboard) + "</div></div>" +
    '<div class="box"><h3>Members (' + C.mem.length + ")</h3>" + C.mem.map((m) => '<div class="row" style="padding:5px 0"><span style="font-size:13px">' + E(m.nick) + "</span>" + '<span class="mt">' + E((SHARE.find((x) => x[0] === m.share) || SHARE[2])[1]) + "</span></div>").join("") + "</div>" +
    '<button class="danger big" data-a="cmleave">' + ic("door-exit") + " Leave group</button>";
}
export function view(D, S) {
  if (C.gid == null) return home(D, S);
  const g = mine();
  if (!g) { C.gid = null; return home(D, S); }
  const t = [["feed", "Feed"], ["cmp", "Compare"], ["board", "Board"], ["grp", "Group"]];
  return '<div class="top"><button class="ic" data-a="cmback" aria-label="Back">' + ic("arrow-left") + '</button><div style="flex:1"><div style="font-size:18px;font-weight:500">' + E(g.group.name) + '</div><div class="mt">' + C.mem.length + ' members</div></div></div><div class="tabs">' +
    t.map((x) => '<button data-a="cmtab" data-v="' + x[0] + '" class="' + (C.tab === x[0] ? "a" : "") + '">' + x[1] + "</button>").join("") + "</div>" +
    ({ feed: feedTab, cmp: compareTab, board: boardTab, grp: groupTab }[C.tab] || feedTab)(D);
}

// ---------- actions ----------
const val = (id) => { const e = document.getElementById(id); return e ? e.value.trim() : ""; };
export async function act(a, v, el, x) {
  const { render, run, D } = x;
  switch (a) {
    case "cmopen": return run(async () => { await openGroup(+v); });
    case "cmback": C.gid = null; C.err = ""; return render();
    case "cmtab": C.tab = v; C.err = ""; return render();
    case "cmform": C.form = C.form === v ? null : v; C.err = ""; return render(true);
    case "cmcreate": case "cmjoin": {
      const nick = val("cmnick"), share = val("cmshare") || "status";
      if (!nick) { C.err = "Pick a nickname."; return render(true); }
      if (a === "cmcreate" && !val("cmname")) { C.err = "Give the group a name."; return render(true); }
      if (a === "cmjoin" && !val("cmcode")) { C.err = "Enter the invite code."; return render(true); }
      C.busy = true; C.err = ""; render(true);
      try {
        if (api.isDemo()) { C.form = null; C.busy = false; return render(); }
        const r = a === "cmcreate" ? await sbc().rpc("create_group", { p_name: val("cmname"), p_nick: nick, p_share: share }) : await sbc().rpc("join_group", { p_code: val("cmcode"), p_nick: nick, p_share: share });
        if (r.error) throw new Error(r.error.message);
        await load(); C.form = null; await openGroup(r.data.id);
      } catch (e) { C.err = e.message; }
      C.busy = false; return render(true);
    }
    case "cmwatch": return run(async () => {
      const pf = D.profile, pid = +v;
      await api.addPlayer(pid, { base_bet: pf.default_base, mult: +pf.default_mult, max_bet: pf.default_max, bail_after: pf.default_bail, odds: pf.default_odds, auto_bet: false, trigger_gap: 0, alert_gap: 7 }, "fresh");
      await x.reload();
      x.toast("Added to Watching with an alert at gap 7.");
    });
    case "cmsend": {
      const body = val("cmmsg"); if (!body) return;
      return run(async () => {
        if (api.isDemo()) C.msgs.unshift({ id: Date.now(), user_id: "demo", nick: "You", body, created_at: new Date().toISOString() });
        else { const r = await sbc().from("group_messages").insert({ group_id: C.gid, user_id: C.uid, body }); if (r.error) throw new Error(r.error.message); await openGroup(C.gid); C.tab = "board"; }
      });
    }
    case "cmdel": return run(async () => {
      C.msgs = C.msgs.filter((m) => m.id !== +v);
      if (!api.isDemo()) { const r = await sbc().from("group_messages").delete().eq("id", +v); if (r.error) throw new Error(r.error.message); }
    });
    case "cmcopy": {
      const g = mine(), txt = "Join my goal tracker group \"" + g.group.name + "\". Open " + location.origin + location.pathname + " , sign up, tap Community, then Join with a code: " + g.group.code;
      try { await navigator.clipboard.writeText(txt); C.copied = true; setTimeout(() => { C.copied = false; render(true); }, 2500); } catch (_) { x.toast("Code: " + g.group.code); }
      return render(true);
    }
    case "cmlb": { const g = mine(); return run(async () => { g.leaderboard = !g.leaderboard; if (!api.isDemo()) { const r = await sbc().from("group_members").update({ leaderboard: g.leaderboard }).eq("group_id", C.gid).eq("user_id", C.uid); if (r.error) throw new Error(r.error.message); await openGroup(C.gid); C.tab = "grp"; } }); }
    case "cmleave": return run(async () => {
      if (!api.isDemo()) { const r = await sbc().from("group_members").delete().eq("group_id", C.gid).eq("user_id", C.uid); if (r.error) throw new Error(r.error.message); }
      C.groups = C.groups.filter((g) => g.group_id !== C.gid); C.gid = null;
    });
  }
}
export async function change(k, v, x) {
  if (k === "share") {
    const g = mine(); g.share = v;
    return x.run(async () => { if (!api.isDemo()) { const r = await sbc().from("group_members").update({ share: v }).eq("group_id", C.gid).eq("user_id", C.uid); if (r.error) throw new Error(r.error.message); await openGroup(C.gid); C.tab = "grp"; } });
  }
}

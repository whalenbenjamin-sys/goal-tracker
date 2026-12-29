// Shared helpers and betting logic (pure functions, no DOM).
export const E = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const money = (v, plus) => (v < 0 ? "-" : plus && v > 0 ? "+" : "") + "$" + Math.abs(v).toFixed(2);
export const dollars = (v) => "$" + String(Math.round(v * 100) / 100);
export const ord = (n) => ["1st", "2nd", "3rd"][n - 1] || n + "th";
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dshort = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);

export function etDate(offset = 0, now = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(now + offset * 86400000));
}
export function etTime(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}
export function seasonStart(dateStr) {
  const y = +dateStr.slice(0, 4), m = +dateStr.slice(5, 7);
  return (m >= 9 ? y : y - 1) + "-09-01";
}
export function prevSeasonStart(dateStr) {
  return +seasonStart(dateStr).slice(0, 4) - 1 + "-09-01";
}

export function profitFor(amount, odds) {
  return odds > 0 ? (amount * odds) / 100 : (amount * 100) / Math.abs(odds);
}
export function ladderRaw(base, mult, n) { return base * Math.pow(mult, n - 1); }
export function ladderAmount(base, mult, max, n) {
  return Math.min(Math.round(ladderRaw(base, mult, n)), max);
}
// Settled W/L bets only. A cycle ends on a win or when lost bets reach the bail limit.
export function cycleState(bets, bailAfter) {
  const done = bets.filter((b) => b.result === "W" || b.result === "L");
  if (!done.length) return { cycle: 1, lost: 0 };
  const c = Math.max(...done.map((b) => b.cycle_id));
  const inC = done.filter((b) => b.cycle_id === c);
  const lost = inC.filter((b) => b.result === "L").length;
  const won = inC.some((b) => b.result === "W");
  if (won || lost >= bailAfter) return { cycle: c + 1, lost: 0 };
  return { cycle: c, lost };
}

const asc = (a, b) => (a.date + "|" + (a.start || "")).localeCompare(b.date + "|" + (b.start || ""));
// rows: [{date,start,goals,played}] -> consecutive games without a goal, as stretches between goals.
export function runsOf(rows) {
  const g = rows.filter((r) => r.played).sort(asc);
  let c = 0;
  const runs = [];
  for (const r of g) { if ((r.goals || 0) > 0) { runs.push(c); c = 0; } else c++; }
  return { runs, open: c };
}
// For each gap length i: how often a stretch reached i games, and how often he scored on the next game.
export function freqTable(runs, open) {
  const top = Math.max(0, ...runs, open);
  const out = [];
  for (let i = 0; i <= top; i++) {
    const reached = runs.filter((r) => r >= i).length + (open >= i ? 1 : 0);
    const scored = runs.filter((r) => r === i).length;
    if (reached) out.push({ gap: i, times: reached, scored, pct: Math.round((scored / reached) * 100) });
  }
  return out;
}
export function gcol(l) { return "hsl(" + Math.round(130 - (Math.min(l, 8) / 8) * 130) + ",65%,48%)"; }

// Bankroll needed to reach the bail limit, and the ladder rows.
export function ladderRows(base, mult, max, bail, odds) {
  let total = 0;
  const rows = [];
  for (let n = 1; n <= bail; n++) {
    const amt = ladderAmount(base, mult, max, n);
    total += amt;
    rows.push({ n, amt, total, win: profitFor(amt, odds) - (total - amt) });
  }
  return rows;
}

export const PRESETS = {
  classic: { name: "Classic", base_bet: 5, mult: 2, max_bet: 160, bail_after: 5, odds: 120 },
  conservative: { name: "Conservative", base_bet: 2, mult: 1.5, max_bet: 40, bail_after: 4, odds: 120 },
};

export const LISTS = [
  { id: "smash", name: "Smash Bros", note: "Bets from gap 0, $10 base", mode: "bet", trigger: 0, base: 10, alert: null,
    players: [["Leon Draisaitl", "", 8477934], ["Cutter Gauthier", "", 8483445]] },
  { id: "t1", name: "Tier 1", note: "Bets from gap 0, $5 base", mode: "bet", trigger: 0, base: 5, alert: null,
    players: [["Kyle Connor", "", 8478398], ["Connor McDavid", "", 8478402], ["Tage Thompson", "", 8479420], ["Kirill Kaprizov", "", 8478864], ["Nathan MacKinnon", "", 8477492]] },
  { id: "t2", name: "Tier 2", note: "Bets from gap 3, $5 base", mode: "bet", trigger: 3, base: 5, alert: null,
    players: [["Brandon Hagel", "", 8479542], ["Jason Robertson", "", 8480027], ["Wyatt Johnston", "", 8482740], ["Matt Boldy", "", 8481557], ["Macklin Celebrini", "", 8484801], ["Sebastian Aho", "", 8478427], ["Jack Hughes", "", 8481559]] },
  { id: "t3", name: "Tier 3", note: "Bets from gap 4, $5 base", mode: "bet", trigger: 4, base: 5, alert: null,
    players: [["Artturi Lehkonen", "", 8477476], ["Auston Matthews", "", 8479318], ["Alex Tuch", "", 8477949], ["Sam Reinhart", "", 8477933], ["Tim Stützle", "", 8482116], ["Jake Guentzel", "", 8477404]] },
  { id: "t4", name: "Tier 4", note: "Watching, alert at gap 7", mode: "watch", trigger: 7, alert: 7,
    players: [["Jimmy Snuggerud", "", 8483516], ["Adrian Kempe", "", 8477960], ["Nikita Kucherov", "", 8476453], ["Beckett Sennecke", "", 8484762], ["Artemi Panarin", "", 8478550], ["Mikko Rantanen", "", 8478420], ["Steven Stamkos", "", 8474564], ["Brady Tkachuk", "", 8480801], ["Alex DeBrincat", "", 8479337], ["Nick Suzuki", "", 8480018], ["Andrei Svechnikov", "", 8480830], ["Logan Cooley", "", 8483431], ["Filip Forsberg", "", 8476887], ["Bo Horvat", "", 8477500], ["Jack Quinn", "", 8482097], ["Alex Laferriere", "", 8482155], ["Nico Hischier", "", 8480002], ["Timo Meier", "", 8478414], ["Cole Caufield", "", 8481540], ["David Pastrnak", "", 8477956], ["Lucas Raymond", "", 8482078], ["Jack Eichel", "", 8478403], ["Will Smith", "", 8484227], ["Martin Necas", "", 8480039], ["Mark Stone", "", 8475913], ["Boone Jenner", "", 8476432], ["Vasily Podkolzin", "", 8481617]] },
  { id: "t5", name: "Tier 5", note: "Watching, alert at gap 7", mode: "watch", trigger: 7, alert: 7,
    players: [["Alexis Lafrenière", "", 8482109], ["Carter Verhaeghe", "", 8477409], ["Joel Eriksson Ek", "", 8478493], ["Jackson Blake", "", 8482809], ["Nick Schmaltz", "", 8477951], ["Brock Nelson", "", 8475754], ["Victor Olofsson", "", 8478109], ["Dylan Guenther", "", 8482699], ["Shane Pinto", "", 8481596], ["Mika Zibanejad", "", 8476459], ["Mark Scheifele", "", 8476460], ["Adam Fantilli", "", 8484166], ["Frank Nazar", "", 8483493], ["Pavel Dorofeyev", "", 8481604], ["Zach Benson", "", 8484145], ["Drake Batherson", "", 8480208], ["Jordan Eberle", "", 8474586], ["Logan Stankoven", "", 8482702], ["Roman Kantserov", "", 8484390], ["Connor Brown", "", 8477015], ["Ryan Leonard", "", 8484186], ["Rickard Rakell", "", 8476483], ["Leo Carlsson", "", 8484153], ["Ivar Stenberg", "", 8486103], ["Evgeni Malkin", "", 8471215], ["William Nylander", "", 8477939], ["Sam Bennett", "", 8477935]] },
  { id: "t6", name: "Tier 6", note: "Watching, alert at gap 7", mode: "watch", trigger: 7, alert: 7,
    players: [["Joel Farabee", "", 8480797], ["Arseny Gritsyuk", "", 8481721], ["Elias Lindholm", "", 8477496], ["Dylan Holloway", "", 8482077], ["Seth Jarvis", "", 8482093], ["Matty Beniers", "", 8482665], ["Matvei Michkov", "", 8484387], ["Sidney Crosby", "", 8471675], ["Jack Roslovic", "", 8478458], ["JJ Peterka", "", 8482175], ["Quinton Byfield", "", 8482124], ["Ryan O'Reilly", "", 8475158], ["Morgan Geekie", "", 8479987], ["Tomas Hertl", "", 8476881], ["Matthew Knies", "", 8482720], ["Viktor Arvidsson", "", 8478042], ["William Karlsson", "", 8476448], ["Jake DeBrusk", "", 8478498], ["Blake Coleman", "", 8476399], ["Kevin Fiala", "", 8477942], ["Matthew Tkachuk", "", 8479314], ["Mitch Marner", "", 8478483], ["John Tavares", "", 8475166], ["Anton Lundell", "", 8482113], ["Dylan Cozens", "", 8481528], ["Simon Holmstrom", "", 8481601]] },
  { id: "dmen", name: "Top scoring defensemen", note: "Watching, alert at gap 7", mode: "watch", trigger: 7, alert: 7,
    players: [["Evan Bouchard"], ["Luke Hughes"], ["Lane Hutson"], ["Matthew Schaefer"], ["Devon Toews", "D"]] },
];

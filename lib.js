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
  { id: "smash", name: "This season's Smash Bros", note: "Betting from gap 0", mode: "bet", trigger: 0, alert: null,
    players: [["Leon Draisaitl"], ["Cutter Gauthier"], ["Connor McDavid"], ["Kirill Kaprizov"], ["Kyle Connor"]] },
  { id: "tier2", name: "Tier 2", note: "Betting from gap 2", mode: "bet", trigger: 2, alert: null,
    players: [["Tage Thompson"], ["Artturi Lehkonen"], ["Tim Stützle"], ["Jimmy Snuggerud"], ["Sebastian Aho", "F"]] },
  { id: "dmen", name: "Top scoring defensemen", note: "Watching, alert at gap 7", mode: "watch", trigger: 7, alert: 7,
    players: [["Evan Bouchard"], ["Luke Hughes"], ["Lane Hutson"], ["Matthew Schaefer"], ["Devon Toews", "D"]] },
];

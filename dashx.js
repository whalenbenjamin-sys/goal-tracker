// Dashboard ordering: players with a game today first (earliest puck drop on top), then a divider, then the rest.
import { etDate } from "./lib.js";

const startOf = (p, D, today) => {
  const g = (D.games[p.team] || []).find((x) => x.date === today);
  return g ? (g.start ? Date.parse(g.start) : 9e15) : null;
};
export function sortedD(D) {
  const today = etDate(0);
  const k = D.roster.map((p, i) => ({ p, i, s: startOf(p, D, today) }));
  k.sort((a, b) => {
    const A = a.s === null ? 2 : 1, B = b.s === null ? 2 : 1;
    if (A !== B) return A - B;
    if (A === 1 && a.s !== b.s) return a.s - b.s;
    return a.i - b.i;
  });
  return { ...D, roster: k.map((x) => x.p) };
}
export function decorate(root, D) {
  const today = etDate(0);
  root.querySelectorAll(".cards").forEach((cards) => {
    let seenPlay = false, divided = false;
    [...cards.querySelectorAll(":scope > .cd")].forEach((c) => {
      const p = D.roster.find((x) => x.player_id === +c.dataset.pid);
      if (p && startOf(p, D, today) !== null) {
        if (!seenPlay) { const n = document.createElement("div"); n.className = "dv2"; n.textContent = "Playing today, earliest puck drop first"; cards.insertBefore(n, c); }
        seenPlay = true;
        const g = c.querySelector(".grip"); if (g) g.style.display = "none";
      } else if (seenPlay && !divided) {
        divided = true;
        const d = document.createElement("div"); d.className = "dv"; d.textContent = "No game today"; cards.insertBefore(d, c);
      }
    });
  });
}

// "Mes paris": combinés actually played, kept on this device (localStorage) and settled
// automatically from the official box score once the games are over.
import { MARKETS } from './model.js';

const KEY = 'statsnhl-tickets', FAV = 'statsnhl-favs';
const MK = Object.fromEntries(MARKETS.map((m) => [m.id, m]));
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const loadTickets = () => read(KEY, []);
export const saveTickets = (t) => write(KEY, t);

export function addTicket(legs, stake) {
  const t = loadTickets();
  const ticket = { id: Date.now().toString(36), placed: new Date().toISOString(), stake, legs: legs.map((l) => ({ ...l, result: 'pending' })), status: 'pending' };
  t.unshift(ticket); saveTickets(t);
  return ticket;
}
export function removeTicket(id) { saveTickets(loadTickets().filter((t) => t.id !== id)); }

// Box score line of one player ({ goals, assists, points, sog }) or null if he did not play.
export function boxLine(box, playerId) {
  const p = box?.playerByGameStats;
  if (!p) return null;
  for (const side of ['awayTeam', 'homeTeam']) for (const grp of ['forwards', 'defense']) {
    const hit = (p[side]?.[grp] || []).find((x) => x.playerId === playerId);
    if (hit) return { goals: hit.goals || 0, assists: hit.assists || 0, points: hit.points ?? (hit.goals || 0) + (hit.assists || 0), shots: hit.sog ?? hit.shots ?? 0 };
  }
  return null;
}

// 'won' as soon as the target is reached (even mid-game), 'lost' only once the game is over,
// 'void' if the player did not dress (bookmakers refund that leg, so its odds count as 1).
export function settleLeg(leg, box) {
  if (!box) return { result: 'pending' };
  const over = ['OFF', 'FINAL'].includes(box.gameState);
  const line = boxLine(box, leg.id);
  const m = MK[leg.market];
  if (!line) return { result: over ? 'void' : 'pending' };
  const value = line[m.stat] ?? 0;
  if (value >= m.k) return { result: 'won', value };
  return { result: over ? 'lost' : 'pending', value };
}

export function ticketStatus(t) {
  const r = t.legs.map((l) => l.result);
  if (r.includes('lost')) return 'lost';
  if (r.every((x) => x === 'won' || x === 'void')) return r.every((x) => x === 'void') ? 'void' : 'won';
  return 'pending';
}
export const ticketOdds = (t) => t.legs.reduce((a, l) => a * (l.result === 'void' ? 1 : l.odds || 1), 1);
export const ticketReturn = (t) => (t.status === 'won' ? t.stake * ticketOdds(t) : t.status === 'void' ? t.stake : 0);

// Settle every pending leg. getBox(gameId) -> box score (or null).
export async function settleAll(getBox) {
  const tickets = loadTickets();
  const ids = [...new Set(tickets.filter((t) => t.status === 'pending').flatMap((t) => t.legs.filter((l) => l.result === 'pending').map((l) => l.gameId)))];
  if (!ids.length) return { tickets, changed: false };
  const boxes = new Map(await Promise.all(ids.map(async (id) => [id, await getBox(id).catch(() => null)])));
  let changed = false;
  for (const t of tickets) {
    for (const l of t.legs) {
      if (l.result !== 'pending') continue;
      const s = settleLeg(l, boxes.get(l.gameId));
      if (s.value != null) l.value = s.value;
      if (s.result !== 'pending') { l.result = s.result; changed = true; }
    }
    const st = ticketStatus(t);
    if (st !== t.status) { t.status = st; changed = true; }
  }
  saveTickets(tickets);
  return { tickets, changed };
}

export function summary(tickets) {
  const done = tickets.filter((t) => t.status !== 'pending');
  const staked = done.reduce((a, t) => a + t.stake, 0);
  const back = done.reduce((a, t) => a + ticketReturn(t), 0);
  const legs = tickets.flatMap((t) => t.legs).filter((l) => l.result === 'won' || l.result === 'lost');
  const byMarket = MARKETS.map((m) => { const ls = legs.filter((l) => l.market === m.id); return { label: m.label, n: ls.length, won: ls.filter((l) => l.result === 'won').length, expected: ls.reduce((a, l) => a + (l.prob || 0), 0) }; }).filter((x) => x.n);
  return { n: done.length, won: done.filter((t) => t.status === 'won').length, pending: tickets.length - done.length, staked, back, profit: back - staked, roi: staked ? (back - staked) / staked : null, legsN: legs.length, legsWon: legs.filter((l) => l.result === 'won').length, byMarket };
}

// Favourite players: { [id]: name }
export const loadFavs = () => read(FAV, {});
export function toggleFav(id, name) { const f = loadFavs(); if (f[id]) delete f[id]; else f[id] = name; write(FAV, f); return !!f[id]; }

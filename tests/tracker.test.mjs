import test from 'node:test';
import assert from 'node:assert/strict';
import { settleLeg, ticketStatus, ticketOdds, summary } from '../public/js/tracker.js';

const box = (state, line) => ({ gameState: state, playerByGameStats: { awayTeam: { forwards: [{ playerId: 1, ...line }], defense: [] }, homeTeam: { forwards: [], defense: [] } } });

test('legs are settled from the box score', () => {
  assert.equal(settleLeg({ id: 1, market: 'point' }, box('LIVE', { goals: 0, assists: 1, points: 1, sog: 2 })).result, 'won');
  assert.equal(settleLeg({ id: 1, market: 'shots3' }, box('LIVE', { goals: 0, assists: 0, points: 0, sog: 2 })).result, 'pending');
  assert.equal(settleLeg({ id: 1, market: 'shots3' }, box('OFF', { goals: 0, assists: 0, points: 0, sog: 2 })).result, 'lost');
  assert.equal(settleLeg({ id: 9, market: 'goal' }, box('FINAL', { goals: 1 })).result, 'void');
  assert.equal(settleLeg({ id: 9, market: 'goal' }, null).result, 'pending');
});

test('ticket status, odds and summary', () => {
  const t = { stake: 10, legs: [{ result: 'won', odds: 2, market: 'point', prob: 0.5 }, { result: 'void', odds: 3, market: 'goal', prob: 0.3 }] };
  t.status = ticketStatus(t);
  assert.equal(t.status, 'won');
  assert.equal(ticketOdds(t), 2);
  const l = { stake: 10, legs: [{ result: 'lost', odds: 2, market: 'point', prob: 0.6 }, { result: 'pending', odds: 2, market: 'point' }] };
  l.status = ticketStatus(l);
  assert.equal(l.status, 'lost');
  const S = summary([t, l]);
  assert.equal(S.staked, 20); assert.equal(S.back, 20); assert.equal(S.profit, 0); assert.equal(S.won, 1);
});

test('export / import round trip merges without duplicates', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const T = await import('../public/js/tracker.js');
  T.addTicket([{ id: 1, name: 'A', market: 'point', odds: 1.5, gameId: 9 }], 10);
  T.toggleFav(7, 'B');
  const code = await T.exportCode();
  store.clear();
  T.addTicket([{ id: 2, name: 'C', market: 'goal', odds: 3, gameId: 9 }], 5);
  const r = await T.importCode(code);
  assert.equal(r.tickets, 1);
  assert.equal(T.loadTickets().length, 2);
  assert.equal((await T.importCode(code)).tickets, 0);
  assert.equal(T.loadFavs()[7], 'B');
});

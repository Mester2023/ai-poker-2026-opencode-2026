import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, startHand, applyAction, getStateLegalActions } from '../game-engine';
import { getLegalActions } from '../betting-round';
import { createSequenceRng } from '../rng';

function makeState() {
  return createInitialState({
    config: { playerName: 'Hero', botCount: 1, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
    dealerIndex: 0,
  });
}

test('heads-up preflop: dealer posts SB and acts first', () => {
  const state = startHand(makeState(), createSequenceRng([0.1, 0.2, 0.3, 0.4]));
  assert.equal(state.players.length, 2);
  // dealerIndex 0 is SB in heads-up
  const dealer = state.players[state.dealerIndex];
  const other = state.players[(state.dealerIndex + 1) % 2];
  assert.equal(dealer.betThisRound, 10);
  assert.equal(other.betThisRound, 20);
  assert.equal(state.activePlayerIndex, state.dealerIndex);
});

test('heads-up postflop: BB (non-dealer) acts first', () => {
  let state = startHand(makeState(), createSequenceRng([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]));
  // preflop: dealer/SB acts first. call.
  state = applyAction(state, { playerId: state.players[state.activePlayerIndex].id, type: 'call' });
  // BB can check
  state = applyAction(state, { playerId: state.players[state.activePlayerIndex].id, type: 'check' });
  assert.equal(state.phase, 'flop');
  // postflop: first active left of dealer => the other player (BB)
  const expected = (state.dealerIndex + 1) % 2;
  assert.equal(state.activePlayerIndex, expected);
});

test('min-raise enforcement and short all-in raise does not reopen action', () => {
  // 3 players to make reopen logic clear.
  let state = createInitialState({
    config: { playerName: 'Hero', botCount: 2, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
    dealerIndex: 0,
  });
  state = startHand(state, createSequenceRng([0.11, 0.22, 0.33, 0.44, 0.55, 0.66, 0.77, 0.88]));
  // Force stacks for scenario: make player C short.
  state = {
    ...state,
    players: state.players.map((p, i) => (i === 2 ? { ...p, stack: 35, betThisRound: 0, committed: 0 } : p)),
  };
  // Re-post blinds manually not practical; easier to craft a post-blind like state by starting fresh with stacks.
  state = createInitialState({
    config: { playerName: 'A', botCount: 2, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
    dealerIndex: 0,
  });
  state = {
    ...state,
    players: state.players.map((p, i) =>
      i === 0 ? { ...p, name: 'A', stack: 1000 } : i === 1 ? { ...p, name: 'B', stack: 1000 } : { ...p, name: 'C', stack: 30 },
    ),
  };
  state = startHand(state, createSequenceRng([0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1]));
  // After blinds (SB 10, BB 20), C has 30-? wait C is seat 2; in 3-handed dealer=0 => SB seat1, BB seat2.
  // So C posted BB 20 and has 10 left.
  const c = state.players[2];
  assert.equal(c.name, 'C');
  assert.equal(c.betThisRound, 20);
  assert.equal(c.stack, 10);

  // Action starts at seat 0 (left of BB in 3-handed). A raises to 60 (full raise).
  assert.equal(state.players[state.activePlayerIndex].id, state.players[0].id);
  state = applyAction(state, { playerId: state.players[0].id, type: 'raise', amount: 60 });
  // B calls 60.
  state = applyAction(state, { playerId: state.players[1].id, type: 'call' });
  // C goes all-in to 30 total (short raise/all-in). This is not a full raise over 60.
  const legalForC = getLegalActions(state, state.players[2].id);
  const raise = legalForC.find((a) => a.type === 'raise');
  // short all-in raise may be represented as raise to 30 or all-in; ensure it's allowed
  assert.ok(legalForC.some((a) => a.type === 'all-in' || a.type === 'raise' || a.type === 'call'));
  state = applyAction(state, { playerId: state.players[2].id, type: 'all-in' });

  // Because C's all-in to 30 is not a full raise above 60, action should NOT reopen for A/B.
  // The round should be complete and advance to flop.
  assert.equal(state.phase, 'flop');
});

test('min raise amount is enforced for standard raise', () => {
  let state = createInitialState({
    config: { playerName: 'A', botCount: 2, startingStack: 1000, smallBlind: 10, bigBlind: 20 },
    dealerIndex: 0,
  });
  state = startHand(state, createSequenceRng([0.01, 0.02, 0.03, 0.04, 0.05, 0.06]));
  // A (seat0) acts first, min raise target is 40 (BB 20 + minRaise 20)
  const legal = getLegalActions(state, state.players[0].id);
  const raise = legal.find((a) => a.type === 'raise');
  assert.ok(raise);
  assert.equal(raise?.minAmount, 40);
  assert.throws(() => applyAction(state, { playerId: state.players[0].id, type: 'raise', amount: 30 }));
});

test('uncontested pot awards immediately on fold', () => {
  let state = makeState();
  state = startHand(state, createSequenceRng([0.1, 0.2, 0.3, 0.4]));
  const actor = state.players[state.activePlayerIndex];
  state = applyAction(state, { playerId: actor.id, type: 'fold' });
  assert.equal(state.status, 'hand-complete');
  assert.equal(state.phase, 'complete');
  assert.ok(state.winners && state.winners.length === 1);
  const winnerId = state.winners![0].playerId;
  const winner = state.players.find((p) => p.id === winnerId)!;
  // Winner started 1000, posted 20 BB or 10 SB, won 30 total pot => 1010
  assert.equal(winner.stack, 1010);
});

test('getStateLegalActions returns empty when not player turn', () => {
  const state = makeState();
  // status setup, no active player
  assert.deepEqual(getStateLegalActions(state), []);
});

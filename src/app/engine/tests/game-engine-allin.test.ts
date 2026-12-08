import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, startHand, applyAction } from "../game-engine";
import { createSequenceRng } from "../rng";

test("all-in preflop runs out board to showdown and awards pot", () => {
  let state = createInitialState({
    config: { playerName: "A", botCount: 1, startingStack: 100, smallBlind: 10, bigBlind: 20 },
    dealerIndex: 0,
  });
  state = startHand(state, createSequenceRng(Array.from({length: 60}, (_, i) => (i * 0.017) % 1)));
  // heads up: dealer/SB acts first preflop
  const first = state.players[state.activePlayerIndex];
  state = applyAction(state, { playerId: first.id, type: "all-in" });
  // other player calls all-in
  if (state.status === "playing" && state.activePlayerIndex >= 0) {
    const second = state.players[state.activePlayerIndex];
    state = applyAction(state, { playerId: second.id, type: "call" });
  }
  assert.equal(state.status, "hand-complete");
  assert.equal(state.phase, "complete");
  assert.ok(state.winners && state.winners.length >= 1);
  const total = state.players.reduce((s,p)=>s+p.stack,0);
  assert.equal(total, 200);
  assert.equal(state.communityCards.length, 5);
});

import type {
  CapsuleState,
  GameStateDelta,
  PublicGameState,
} from '@capsule-claw/shared';

export function applyStateDelta(
  state: PublicGameState,
  delta: GameStateDelta,
): PublicGameState {
  const removed = new Set(delta.removed);
  const updates = new Map(delta.bodies.map((body) => [body.id, body]));
  const merge = (bodies: CapsuleState[], prefix: string): CapsuleState[] => {
    const next = bodies
      .filter((body) => !removed.has(body.id))
      .map((body) => updates.get(body.id) ?? body);
    const known = new Set(next.map((body) => body.id));
    for (const body of delta.bodies) {
      if (body.id.startsWith(prefix) && !known.has(body.id)) {
        next.push(body);
      }
    }
    return next;
  };

  return {
    ...state,
    serverTime: delta.serverTime,
    capsules: merge(state.capsules, 'capsule-'),
    balls: merge(state.balls, 'ball-'),
    claws: delta.claws ?? state.claws,
    players: delta.players ?? state.players,
    recentWins: delta.recentWins ?? state.recentWins,
  };
}

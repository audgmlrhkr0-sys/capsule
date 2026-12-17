import { describe, expect, it } from 'vitest';
import { FIXED_TIMESTEP_MS } from './constants.js';
import { GameRoom } from './GameRoom.js';
import { SnapshotDiffer } from './SnapshotDiffer.js';

function setup() {
  let now = 0;
  const game = new GameRoom('1234', () => 0.5, () => now);
  return {
    game,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('snapshot differ', () => {
  it('sends every body first, then nothing until something moves or a heartbeat is due', () => {
    const { game, advance } = setup();
    const differ = new SnapshotDiffer();
    const state = game.serialize();
    const first = differ.diff(state);
    expect(first?.delta.bodies).toHaveLength(state.capsules.length + state.balls.length);

    expect(differ.diff(game.serialize())).toBeNull();

    advance(1_000);
    const heartbeat = differ.diff(game.serialize());
    expect(heartbeat?.metaChanged).toBe(true);
    expect(heartbeat?.delta.bodies).toHaveLength(0);
  });

  it('reports removed capsules', () => {
    const { game } = setup();
    const differ = new SnapshotDiffer();
    differ.diff(game.serialize());
    const [capsule] = game.physics.serialize();
    game.physics.removeCapsule(capsule!.id);
    expect(differ.diff(game.serialize())?.delta.removed).toEqual([capsule!.id]);
  });

  it('sends far less data than full snapshots once the pile settles', () => {
    const { game, advance } = setup();
    const differ = new SnapshotDiffer();
    let fullBytes = 0;
    let deltaBytes = 0;
    for (let frame = 0; frame < 60 * 60; frame += 1) {
      advance(FIXED_TIMESTEP_MS);
      game.tick(FIXED_TIMESTEP_MS);
      if (frame % 3 !== 0) continue;
      const state = game.serialize();
      fullBytes += JSON.stringify(state).length;
      const result = differ.diff(state);
      if (result) deltaBytes += JSON.stringify(result.delta).length;
    }
    expect(deltaBytes).toBeLessThan(fullBytes / 20);
  }, 60_000);
});

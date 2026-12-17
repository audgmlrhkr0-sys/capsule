import type {
  CapsuleState,
  ClawState,
  GameStateDelta,
  PublicGameState,
} from '@capsule-claw/shared';

const POSITION_EPSILON = 1.5;
const ANGLE_EPSILON = 0.05;
const HEARTBEAT_MS = 1_000;

export interface DiffResult {
  delta: GameStateDelta;
  metaChanged: boolean;
}

export class SnapshotDiffer {
  private readonly sentBodies = new Map<string, CapsuleState>();
  private sentMeta = '';
  private lastEmitAt = Number.NEGATIVE_INFINITY;

  diff(state: PublicGameState): DiffResult | null {
    const bodies: CapsuleState[] = [];
    const present = new Set<string>();
    for (const body of [...state.capsules, ...state.balls]) {
      present.add(body.id);
      const sent = this.sentBodies.get(body.id);
      if (!sent || moved(sent, body)) {
        const compact = compactBody(body);
        bodies.push(compact);
        this.sentBodies.set(body.id, compact);
      }
    }
    const removed = [...this.sentBodies.keys()].filter((id) => !present.has(id));
    for (const id of removed) {
      this.sentBodies.delete(id);
    }

    const claws = state.claws.map(compactClaw);
    const meta = JSON.stringify([claws, state.players, state.recentWins]);
    const heartbeatDue = state.serverTime - this.lastEmitAt >= HEARTBEAT_MS;
    const metaChanged = meta !== this.sentMeta || heartbeatDue;
    if (bodies.length === 0 && removed.length === 0 && !metaChanged) {
      return null;
    }
    this.sentMeta = meta;
    this.lastEmitAt = state.serverTime;
    return {
      metaChanged,
      delta: {
        roomCode: state.roomCode,
        serverTime: state.serverTime,
        bodies,
        removed,
        ...(metaChanged
          ? { claws, players: state.players, recentWins: state.recentWins }
          : {}),
      },
    };
  }
}

function moved(sent: CapsuleState, body: CapsuleState): boolean {
  return (
    Math.abs(sent.x - body.x) >= POSITION_EPSILON ||
    Math.abs(sent.y - body.y) >= POSITION_EPSILON ||
    Math.abs(sent.angle - body.angle) >= ANGLE_EPSILON ||
    sent.z !== body.z ||
    sent.radius !== body.radius ||
    sent.color !== body.color
  );
}

function compactBody(body: CapsuleState): CapsuleState {
  return {
    ...body,
    x: Math.round(body.x),
    y: Math.round(body.y),
    angle: Math.round(body.angle * 100) / 100,
  };
}

function compactClaw(claw: ClawState): ClawState {
  return {
    ...claw,
    x: Math.round(claw.x * 10) / 10,
    z: Math.round(claw.z * 10) / 10,
    height: Math.round(claw.height * 10) / 10,
  };
}

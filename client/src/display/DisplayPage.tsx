import type {
  DisplayJoined,
  GameStateDelta,
  PlayerState,
  PublicGameState,
  SlotId,
} from '@capsule-claw/shared';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { socket } from '../socket/client';
import { SERVER_URL } from '../socket/serverUrl';
import { GameCanvas } from './GameCanvas';
import { applyStateDelta } from './stateDelta';

const DISPLAY_TOKEN_KEY = 'capsule-claw:display-token';
const TITLE = '경북대미술관 소장품 캡슐 뽑기';
const KEEP_AWAKE_INTERVAL_MS = 5 * 60_000;
const WIN_VISIBLE_MS = 60_000;
const MAX_VISIBLE_WINS = 3;

export function DisplayPage() {
  const [display, setDisplay] = useState<DisplayJoined | null>(null);
  const [snapshot, setSnapshot] = useState<PublicGameState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const createOrReconnect = () => {
      const displayToken = sessionStorage.getItem(DISPLAY_TOKEN_KEY) ?? undefined;
      socket.emit('display:create', { displayToken }, (result) => {
        if (!result.ok) {
          setError(result.error);
          return;
        }
        sessionStorage.setItem(DISPLAY_TOKEN_KEY, result.data.displayToken);
        setDisplay(result.data);
        setError(null);
      });
    };

    const receiveSnapshot = (state: PublicGameState) => setSnapshot(state);
    const receiveDelta = (delta: GameStateDelta) => {
      setSnapshot((current) =>
        current && current.roomCode === delta.roomCode
          ? applyStateDelta(current, delta)
          : current,
      );
    };
    const playerJoined = (player: PlayerState) => {
      setSnapshot((current) => {
        if (!current) return current;
        const players = [...current.players];
        players[player.slot] = player;
        return { ...current, players };
      });
    };
    const playerLeft = ({ slot }: { slot: SlotId }) => {
      setSnapshot((current) => {
        if (!current) return current;
        const players = [...current.players];
        players[slot] = null;
        return { ...current, players };
      });
    };
    socket.on('connect', createOrReconnect);
    socket.on('state:update', receiveSnapshot);
    socket.on('state:delta', receiveDelta);
    socket.on('player:joined', playerJoined);
    socket.on('player:left', playerLeft);
    socket.connect();

    return () => {
      socket.off('connect', createOrReconnect);
      socket.off('state:update', receiveSnapshot);
      socket.off('state:delta', receiveDelta);
      socket.off('player:joined', playerJoined);
      socket.off('player:left', playerLeft);
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    // Free hosting sleeps after 15 idle minutes; WebSocket frames may not count as traffic.
    const timer = window.setInterval(() => {
      void fetch(`${SERVER_URL}/health`, { cache: 'no-store' }).catch(() => undefined);
    }, KEEP_AWAKE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  if (error) {
    return <main className="center-panel error-panel">{error}</main>;
  }

  if (!display) {
    return <main className="center-panel">{TITLE}</main>;
  }

  const recentWins = snapshot
    ? snapshot.recentWins
        .filter((win) => snapshot.serverTime - Date.parse(win.wonAt) < WIN_VISIBLE_MS)
        .slice(0, MAX_VISIBLE_WINS)
    : [];

  return (
    <main className="display-page">
      <header className="machine-marquee">
        <h1>{TITLE}</h1>
      </header>

      <div className="machine-window">
        <GameCanvas snapshot={snapshot} />
      </div>

      <aside className="machine-side">
        <section className="win-board" aria-label="상품 결과">
          <p className="win-board-title">상품 결과</p>
          {recentWins.length > 0 ? (
            <ol className="win-list">
              {recentWins.map((win) => (
                <li className={`win-item slot-${win.slot + 1}`} key={`${win.wonAt}-${win.slot}`}>
                  <span className="slot-badge">{win.slot + 1}P</span>
                  <div>
                    <strong>{win.nickname}</strong>
                    <span>{win.prizeName}</span>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="win-empty">아직 당첨 기록이 없어요</p>
          )}
        </section>

        <div className="qr-block">
          <p className="qr-title">조작하기</p>
          <div className="qr-frame">
            <QRCodeSVG value={display.playUrl} size={256} level="M" fgColor="#2c4c17" />
          </div>
          <p className="room-code">ROOM {display.roomCode}</p>
        </div>
      </aside>

      <footer className="machine-base" aria-label="참여 중인 플레이어">
        {[0, 1, 2].map((slot) => {
          const player = snapshot?.players[slot] ?? null;
          return (
            <div
              className={`player-slot slot-${slot + 1}${player ? ' occupied' : ''}`}
              key={slot}
            >
              <span className="slot-badge">{slot + 1}P</span>
              <strong>{player?.nickname ?? '대기 중'}</strong>
            </div>
          );
        })}
      </footer>
    </main>
  );
}

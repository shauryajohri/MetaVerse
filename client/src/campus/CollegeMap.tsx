import { useEffect, useRef, useState } from 'react';
import type { User } from '../api';
import PixelTown from '../town/PixelTown';
import { ART_PROBE, AVATARS } from './art';
import type { Room } from './CollegeScene';
import './campus.css';

const onCampus = () => location.hash === '' || location.hash === '#campus';
const typing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};
const open = (room: Room) => {
  if (room.opens) location.hash = room.opens;
};

/**
 * The walkable college interior behind the student dashboard. Falls back to the pixel town
 * when the LimeZu art isn't unzipped on this machine (it isn't in git).
 */
export default function CollegeMap({ user }: { user: User }) {
  const [art, setArt] = useState<'checking' | 'ready' | 'missing'>('checking');
  const [room, setRoom] = useState<Room | null>(null);
  const [campus, setCampus] = useState(onCampus);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const probe = new Image();
    probe.onload = () => setArt('ready');
    probe.onerror = () => setArt('missing');
    probe.src = ART_PROBE;
  }, []);

  useEffect(() => {
    const onHash = () => setCampus(onCampus());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (art !== 'ready' || !host.current) return;
    const parent = host.current;
    let game: { destroy(removeCanvas: boolean): void } | null = null;
    let cancelled = false;
    // Phaser is only downloaded once a student is in
    import('./CollegeScene').then(({ startCollege }) => {
      if (cancelled) return;
      game = startCollege(parent, { onRoom: setRoom, onOpen: open, isActive: () => onCampus() && !typing() }, AVATARS[user.id % AVATARS.length]);
    });
    return () => {
      cancelled = true;
      game?.destroy(true);
    };
  }, [art, user.id]);

  if (art !== 'ready') return <PixelTown />;

  return (
    <>
      <div ref={host} className="college" />
      {campus &&
        (room ? (
          <button
            className="room-prompt"
            onClick={() => open(room)}
            disabled={!room.opens}
            aria-label={room.opens ? `${room.name}: open ${room.label} (or press E)` : `${room.name}: ${room.label}`}
          >
            <strong>{room.name}</strong>
            {room.opens ? (
              <span>
                Press <kbd>E</kbd> to open {room.label}
              </span>
            ) : (
              <span>{room.label}</span>
            )}
          </button>
        ) : (
          <p className="walk-hint">
            Walk with <kbd>W A S D</kbd> or the arrow keys. Walk into a room and press <kbd>E</kbd>.
          </p>
        ))}
    </>
  );
}

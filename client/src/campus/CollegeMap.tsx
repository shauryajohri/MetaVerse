import { useEffect, useRef, useState } from 'react';
import type { User } from '../api';
import PixelTown from '../town/PixelTown';
import { ART_PROBE, AVATARS } from './art';
import type { College, Floor, Room, Via } from './CollegeScene';
import './campus.css';

const onCampus = () => location.hash === '' || location.hash === '#campus';
const typing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

interface Picker {
  via: Via;
  title: string;
  options: Floor[];
}

/**
 * The walkable GEHU main building behind the student dashboard: seven floors joined by stairs and
 * lifts. Falls back to the pixel town when the LimeZu art isn't unzipped here (it isn't in git).
 */
export default function CollegeMap({ user }: { user: User }) {
  const [art, setArt] = useState<'checking' | 'ready' | 'missing'>('checking');
  const [floors, setFloors] = useState<Floor[]>([]);
  const [floor, setFloor] = useState<Floor | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [campus, setCampus] = useState(onCampus);
  const host = useRef<HTMLDivElement>(null);
  const college = useRef<College | null>(null);
  const pickerOpen = useRef(false);
  pickerOpen.current = !!picker;
  const floorsRef = useRef<Floor[]>([]);
  floorsRef.current = floors;
  const floorRef = useRef<Floor | null>(null);
  floorRef.current = floor;

  useEffect(() => {
    const probe = new Image();
    probe.onload = () => setArt('ready');
    probe.onerror = () => setArt('missing');
    probe.src = ART_PROBE;
  }, []);

  useEffect(() => {
    const onHash = () => {
      setCampus(onCampus());
      setPicker(null);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  /** E or a click on the prompt: open the room's page, or the floor menu at stairs and lifts. */
  const openRoom = (r: Room) => {
    if (r.kind === 'lift' || r.kind === 'stairs') {
      const all = floorsRef.current;
      const here = all.findIndex((f) => f.id === floorRef.current?.id);
      // listed bottom-up here; the menu shows them top floor first
      const options = r.kind === 'lift' ? all.filter((_, i) => i !== here) : [all[here - 1], all[here + 1]].filter(Boolean);
      setPicker({ via: r.via ?? 'stairs', title: r.kind === 'lift' ? r.name : 'Stairs', options });
    } else if (r.opens) {
      location.hash = r.opens;
    }
  };
  const openRef = useRef(openRoom);
  openRef.current = openRoom;

  useEffect(() => {
    if (art !== 'ready' || !host.current) return;
    const parent = host.current;
    let cancelled = false;
    // Phaser is only downloaded once a student is in
    import('./CollegeScene').then(({ startCollege }) => {
      if (cancelled) return;
      college.current = startCollege(
        parent,
        { onFloors: setFloors, onFloor: setFloor, onRoom: setRoom, onOpen: (r) => openRef.current(r), isActive: () => onCampus() && !typing() && !pickerOpen.current },
        AVATARS[user.id % AVATARS.length],
      );
    });
    return () => {
      cancelled = true;
      college.current?.destroy();
      college.current = null;
    };
  }, [art, user.id]);

  // lift and stairs menu: number keys pick a floor, Escape closes it
  useEffect(() => {
    if (!picker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicker(null);
      const hit = picker.options.find((f) => f.id.toLowerCase() === e.key.toLowerCase());
      if (hit) go(hit);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  function go(f: Floor) {
    if (!picker) return;
    college.current?.goTo(f.id, picker.via);
    setPicker(null);
  }

  if (art !== 'ready') return <PixelTown />;

  const isMove = room?.kind === 'lift' || room?.kind === 'stairs';
  return (
    <>
      <div ref={host} className="college" />
      {campus && floor && (
        <div className="floor-badge" aria-live="polite">
          <strong>{floor.id}</strong>
          <span>
            {floor.name}
            <small>{floor.title}</small>
          </span>
        </div>
      )}

      {campus && picker && (
        <div className="lift-menu" role="dialog" aria-label={`${picker.title}: choose a floor`}>
          <h3>{picker.title}</h3>
          <p>{picker.options.length > 2 ? 'Which floor?' : 'Go up or down a floor'}</p>
          <div className="lift-buttons">
            {[...picker.options].reverse().map((f) => (
              <button key={f.id} onClick={() => go(f)} title={f.title}>
                <strong>{f.id}</strong>
                <span>{f.name}</span>
              </button>
            ))}
          </div>
          <button className="btn-small" onClick={() => setPicker(null)}>
            Stay here (Esc)
          </button>
        </div>
      )}

      {campus &&
        !picker &&
        (room ? (
          <button
            className="room-prompt"
            onClick={() => openRoom(room)}
            disabled={!room.opens && !isMove}
            aria-label={isMove ? `${room.name}: press E to choose a floor` : room.opens ? `${room.name}: open ${room.label} (or press E)` : `${room.name}: ${room.label}`}
          >
            <strong>{room.name}</strong>
            {isMove ? (
              <span>
                Press <kbd>E</kbd> to {room.kind === 'lift' ? 'choose a floor' : 'go up or down'}
              </span>
            ) : room.opens ? (
              <span>
                Press <kbd>E</kbd> to open {room.label}
              </span>
            ) : (
              room.label && <span>{room.label}</span>
            )}
          </button>
        ) : (
          <p className="walk-hint">
            Walk with <kbd>W A S D</kbd> or the arrow keys. Press <kbd>E</kbd> in a room, on the stairs or at a lift.
          </p>
        ))}
    </>
  );
}

import { type CSSProperties, type FormEvent, Fragment, useEffect, useRef, useState } from 'react';
import { type Role, type Slot, type Timetable as Data, fetchTimetable, removeSlot, saveSlot } from '../api';
import { useLoad } from './useLoad';
import './timetable.css';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const LEDE: Record<Role, string> = {
  student: 'Your week, as set by your teachers and the admin.',
  teacher: 'Pick a free period to add one of your classes, or pick one of your classes to change it.',
  admin: 'Pick a free period to add a class, or pick a class to change it.',
};

// one soft colour per subject so the grid reads at a glance; PBL groups share one
const TINTS = ['#e1edf8', '#fdf0cf', '#efe6fa', '#fbe2e0', '#d9f2ef', '#eceaf2'];
const PBL_TINT = '#e3f5dc';

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** A cell being edited: an empty period, or the slot already in it. */
interface Editing {
  day: number;
  period: number;
  slot?: Slot;
}

function SlotEditor({ data, at, onDone, onClose }: { data: Data; at: Editing; onDone: (d: Data, msg: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(at.slot?.key ?? data.classes[0].key);
  const [room, setRoom] = useState(at.slot?.room ?? data.classes[0].room);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => ref.current?.showModal(), []);

  const p = data.periods[at.period];
  const where = `${DAY[at.day]} period ${at.period + 1}`;
  const find = (k: string) => data.classes.find((c) => c.key === k)!;

  const pick = (k: string) => {
    setKey(k);
    if (!at.slot) setRoom(find(k).room);
  };

  const run = async (action: Promise<Data>, msg: string) => {
    setBusy(true);
    setError('');
    try {
      onDone(await action, msg);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(saveSlot({ key, day: at.day, period: at.period, room: room.trim() }, at.slot?.id), `${find(key).label} is on ${where}.`);
  };

  return (
    // the form carries the padding, so a click on the dialog itself can only be the backdrop
    <dialog ref={ref} className="tt-dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <form onSubmit={submit}>
        <h3>{at.slot ? 'Change class' : 'Add a class'}</h3>
        <p className="muted-text">
          {where} · {p.start}–{p.end}
        </p>
        <label className="field">
          <span>Class</span>
          <select value={key} onChange={(e) => pick(e.target.value)}>
            {data.classes.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label} — {c.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Room</span>
          <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="e.g. LT-201" maxLength={20} />
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="tt-actions">
          <button className="btn-primary slim" disabled={busy}>
            {busy ? 'SAVING…' : 'SAVE'}
          </button>
          {at.slot && (
            <button type="button" className="btn-small" disabled={busy} onClick={() => run(removeSlot(at.slot!.id), `${at.slot!.label} removed from ${where}.`)}>
              Remove from timetable
            </button>
          )}
          <button type="button" className="btn-small" onClick={onClose}>
            Cancel
          </button>
        </div>
        <p className="muted-text">Attendance sessions follow the timetable from today. Earlier sessions keep their records.</p>
      </form>
    </dialog>
  );
}

/**
 * The weekly timetable. Everyone reads it; whoever the server hands `classes` to — teachers for
 * the classes they teach, admins for all of them — can also put those classes on the grid.
 */
export default function Timetable({ role, onChange }: { role: Role; onChange?: () => void }) {
  const { data, setData, error } = useLoad(fetchTimetable);
  const [edit, setEdit] = useState<Editing | null>(null);
  const [note, setNote] = useState('');
  const now = useNow();

  if (error) return <p className="loading">{error}</p>;
  if (!data) return <p className="loading blink">Loading…</p>;

  const canAdd = data.classes.length > 0;
  const today = now.getDay();
  const clock = now.toTimeString().slice(0, 5); // HH:MM, comparable with period times

  // every class on the grid, plus any this user could add but hasn't yet
  const legend = new Map<string, Data['classes'][number] & { count: number }>(data.classes.map((c) => [c.key, { ...c, count: 0 }]));
  for (const s of data.slots) legend.set(s.key, { ...s, count: (legend.get(s.key)?.count ?? 0) + 1 });
  const classes = [...legend.values()].sort((a, b) => Number(a.kind === 'pbl') - Number(b.kind === 'pbl') || a.label.localeCompare(b.label));
  const tint = new Map(classes.map((c, i) => [c.key, c.kind === 'pbl' ? PBL_TINT : TINTS[i % TINTS.length]]));

  const mine = data.slots.filter((s) => s.mine && s.day === today).sort((a, b) => a.period - b.period);
  const next = mine.find((s) => data.periods[s.period].end > clock);

  const done = (d: Data, msg: string) => {
    setData(d);
    setNote(msg);
    setEdit(null);
    onChange?.();
  };

  return (
    <>
      <header className="view-head">
        <h2>Timetable</h2>
        <p>{LEDE[role]}</p>
      </header>

      {note && (
        <p className="banner ok" role="status">
          {note}
        </p>
      )}

      {role !== 'admin' && (
        <section className="card">
          <h3>Today · {DAY[today]}</h3>
          {mine.length === 0 ? (
            <p className="empty">No classes today.</p>
          ) : (
            <ul className="list">
              {mine.map((s) => {
                const p = data.periods[s.period];
                return (
                  <li key={s.id} className={p.end <= clock ? 'tt-over' : undefined}>
                    <div>
                      <strong>{s.title}</strong>
                      <small>
                        {p.start}–{p.end} · {s.label}
                        {s.room && ` · ${s.room}`}
                        {role === 'student' && ` · ${s.teacher}`}
                      </small>
                    </div>
                    {s === next && <span className={`chip ${p.start <= clock ? 'in-progress' : 'upcoming'}`}>{p.start <= clock ? 'Now' : 'Next'}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="card flush">
        <table className="tt">
          <thead>
            <tr>
              <th className="tt-time" aria-label="Period" />
              {data.days.map((d) => (
                <th key={d} className={d === today ? 'today' : undefined}>
                  {DAY[d].slice(0, 3)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.periods.map((p, i) => (
              <Fragment key={p.start}>
                {i > 0 && data.periods[i - 1].end !== p.start && (
                  <tr className="tt-break">
                    <td colSpan={data.days.length + 1}>
                      Break · {data.periods[i - 1].end}–{p.start}
                    </td>
                  </tr>
                )}
                <tr>
                  <th className="tt-time">
                    <strong>{i + 1}</strong>
                    <small>{p.start}</small>
                  </th>
                  {data.days.map((d) => {
                    const cell = data.slots.filter((s) => s.day === d && s.period === i);
                    return (
                      <td key={d} className={d === today ? 'today' : undefined}>
                        {/* several PBL groups can share a period: show them as compact chips */}
                        <div className={cell.length > 1 ? 'tt-cell crowded' : 'tt-cell'}>
                          {cell.map((s) => {
                            const Tag = s.editable ? 'button' : 'div';
                            return (
                              <Tag
                                key={s.id}
                                className={role === 'teacher' && !s.mine ? 'tt-slot other' : 'tt-slot'}
                                style={{ '--tint': tint.get(s.key) } as CSSProperties}
                                title={`${s.title} · ${s.teacher}${s.room && ` · ${s.room}`}`}
                                onClick={s.editable ? () => setEdit({ day: d, period: i, slot: s }) : undefined}
                              >
                                <strong>{s.label}</strong>
                                <span className="tt-title">{s.title}</span>
                                {s.room && <small>{s.room}</small>}
                              </Tag>
                            );
                          })}
                          {/* a subject takes the whole section, so nothing else fits beside it */}
                          {canAdd && !cell.some((s) => s.kind === 'subject') && (
                            <button className="tt-add" onClick={() => setEdit({ day: d, period: i })} aria-label={`Add a class on ${DAY[d]}, period ${i + 1}`}>
                              +
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h3>Classes</h3>
        <ul className="list compact tt-legend">
          {classes.map((c) => (
            <li key={c.key}>
              <div>
                <strong>
                  <i className="tt-swatch" style={{ background: tint.get(c.key) }} aria-hidden />
                  {c.label} · {c.title}
                </strong>
                <small>{c.teacher}</small>
              </div>
              <span className={`chip ${c.count ? 'upcoming' : 'in-progress'}`}>{c.count ? `${c.count} a week` : 'Not on the timetable'}</span>
            </li>
          ))}
        </ul>
      </section>

      {edit && <SlotEditor data={data} at={edit} onDone={done} onClose={() => setEdit(null)} />}
    </>
  );
}

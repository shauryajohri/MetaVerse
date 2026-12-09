import { type FormEvent, useState } from 'react';
import { type Audience, type Notices as NoticeBoard, deleteNotice, fetchNotices, postNotice } from '../../api';
import { useLoad } from '../useLoad';
import { Failed, Head, Seg, StatusChip, day, todayIso, useAction } from './ui';

type View = 'circulars' | 'calendar';

const AUDIENCE: Record<Audience, string> = { all: 'Everyone', students: 'Students', teachers: 'Teachers' };

/** Circulars plus the academic calendar. Teachers post to students; admins post to anyone. */
export default function Notices() {
  const { data, setData, error, reload } = useLoad(fetchNotices);
  const [view, setView] = useState<View>('circulars');
  const [writing, setWriting] = useState(false);
  const remove = useAction();

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading notices…</p>;

  const today = todayIso();
  const current = data.notices.filter((n) => !n.to || n.to >= today);
  const older = data.notices.filter((n) => n.to && n.to < today);

  async function drop(id: number) {
    if (!confirm('Take this notice down for everyone?')) return;
    const d = await remove.run(() => deleteNotice(id));
    if (d) setData(d);
  }

  const card = (n: NoticeBoard['notices'][number]) => (
    <section key={n.id} className="card item">
      <div className="item-top">
        <div>
          <span className="eyebrow">
            Notice {n.no} · {day(n.from)} · {n.byName}
          </span>
          <h4>{n.title}</h4>
          {n.to && <span className="meta">Valid until {day(n.to)}</span>}
        </div>
        {data.canPost && <StatusChip status={n.audience === 'all' ? 'upcoming' : 'applied'} label={AUDIENCE[n.audience]} />}
      </div>
      <p>{n.body}</p>
      {n.canDelete && (
        <div className="actions">
          <button className="btn-small" disabled={remove.busy} onClick={() => drop(n.id)}>
            Take down
          </button>
        </div>
      )}
    </section>
  );

  return (
    <>
      <Head title="Notices" sub="Circulars from the university, events and holidays">
        {data.canPost && (
          <button className="btn-primary slim" onClick={() => setWriting((w) => !w)}>
            {writing ? 'CANCEL' : '+ NEW NOTICE'}
          </button>
        )}
      </Head>

      {writing && (
        <Compose
          audiences={data.audiences}
          onPosted={(d) => {
            setData(d);
            setWriting(false);
            setView('circulars');
          }}
        />
      )}
      {remove.error && <p className="banner err">{remove.error}</p>}

      <Seg
        label="Notices"
        value={view}
        onChange={setView}
        options={[
          ['circulars', `Circulars (${data.notices.length})`],
          ['calendar', 'Events & holidays'],
        ]}
      />

      {view === 'circulars' ? (
        <div className="items">
          {current.length === 0 && (
            <section className="card">
              <p className="empty">No current notices.</p>
            </section>
          )}
          {current.map(card)}
          {older.length > 0 && <h3 className="section-title">Earlier</h3>}
          {older.map(card)}
        </div>
      ) : (
        <div className="cols">
          <section className="card">
            <h3>Upcoming events</h3>
            {data.events.length === 0 ? (
              <p className="empty">No upcoming events.</p>
            ) : (
              <ul className="mini">
                {data.events.map((e) => (
                  <li key={e.date + e.title}>
                    <span>
                      <strong>{e.title}</strong>
                      <small>{e.place}</small>
                    </span>
                    <span className="when">{day(e.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h3>Holidays</h3>
            <ul className="mini">
              {data.holidays.map((h) => (
                <li key={h.from} style={h.past ? { opacity: 0.5 } : undefined}>
                  <span>
                    <strong>{h.name}</strong>
                    {h.to && <small>until {day(h.to)}</small>}
                  </span>
                  <span className="when">{day(h.from)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}

function Compose({ audiences, onPosted }: { audiences: Audience[]; onPosted: (d: NoticeBoard) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>(audiences[0]);
  const [to, setTo] = useState('');
  const { busy, error, run } = useAction();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const d = await run(() => postNotice({ title, body, audience, to: to || null }));
    if (d) onPosted(d);
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>New notice</h3>
      {error && <p className="error">{error}</p>}
      <label className="field">
        <span>Subject</span>
        <input className="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder="e.g. DBMS lab moved to Thursday" />
      </label>
      <label className="field">
        <span>Notice</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={3000} />
      </label>
      <div className="form-2">
        <label className="field">
          <span>Who sees it</span>
          {audiences.length > 1 ? (
            <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
              {audiences.map((a) => (
                <option key={a} value={a}>
                  {AUDIENCE[a]}
                </option>
              ))}
            </select>
          ) : (
            <input className="text" value={AUDIENCE[audiences[0]]} disabled />
          )}
        </label>
        <label className="field">
          <span>Show until (optional)</span>
          <input className="text" type="date" value={to} min={todayIso()} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <button className="btn-primary slim" disabled={busy || title.trim().length < 5 || body.trim().length < 10}>
        {busy ? 'POSTING…' : 'POST NOTICE'}
      </button>
    </form>
  );
}

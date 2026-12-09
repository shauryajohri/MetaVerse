import { type FormEvent, type ReactNode, useState } from 'react';
import { type Grievance, type GrievanceStatus, fetchAllGrievances, fetchMyGrievances, fileGrievance, updateGrievance } from '../../api';
import { useLoad } from '../useLoad';
import { Failed, Head, Seg, StatusChip, day, useAction } from './ui';

const STATUS_LABEL: Record<GrievanceStatus, string> = { open: 'Open', 'in-progress': 'In progress', resolved: 'Resolved' };

function Thread({ g, showStudent = false, children }: { g: Grievance; showStudent?: boolean; children?: ReactNode }) {
  return (
    <section className={`card item ${g.status === 'open' ? 'warn' : ''}`}>
      <div className="item-top">
        <div>
          <span className="eyebrow">
            {g.no} · {g.category} · {day(g.date)}
            {showStudent && g.student && ` · ${g.student.name} (${g.student.rollNo})`}
          </span>
          <h4>{g.subject}</h4>
          {g.location && <span className="meta">At: {g.location}</span>}
        </div>
        <StatusChip status={g.status} label={STATUS_LABEL[g.status]} />
      </div>
      <p>{g.description}</p>
      {g.replies.map((r, i) => (
        <div key={i} className="reply">
          <strong>
            {r.byName} · {day(r.at)}
          </strong>
          {r.text}
        </div>
      ))}
      {children}
    </section>
  );
}

/** Student: raise a grievance and follow its replies. */
export function StudentGrievances() {
  const { data, setData, error, reload } = useLoad(fetchMyGrievances);
  const [writing, setWriting] = useState(false);

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading grievances…</p>;

  return (
    <>
      <Head title="Grievances" sub="Raise a complaint and follow it until it's resolved">
        <button className="btn-primary slim" onClick={() => setWriting((w) => !w)}>
          {writing ? 'CANCEL' : '+ NEW GRIEVANCE'}
        </button>
      </Head>

      {writing && (
        <NewGrievance
          categories={data.categories}
          onFiled={(d) => {
            setData(d);
            setWriting(false);
          }}
        />
      )}

      {data.grievances.length === 0 ? (
        <section className="card">
          <p className="empty">You haven't raised any grievances.</p>
        </section>
      ) : (
        <div className="items">
          {data.grievances.map((g) => (
            <Thread key={g.id} g={g} />
          ))}
        </div>
      )}
    </>
  );
}

function NewGrievance({ categories, onFiled }: { categories: string[]; onFiled: (d: Awaited<ReturnType<typeof fetchMyGrievances>>) => void }) {
  const [category, setCategory] = useState(categories[0]);
  const [subject, setSubject] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const { busy, error, run } = useAction();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const d = await run(() => fileGrievance({ category, subject, location, description }));
    if (d) onFiled(d);
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>New grievance</h3>
      {error && <p className="error">{error}</p>}
      <div className="form-2">
        <label className="field">
          <span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Where (optional)</span>
          <input className="text" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} placeholder="e.g. LT-201, Block B" />
        </label>
      </div>
      <label className="field">
        <span>Subject</span>
        <input className="text" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={120} />
      </label>
      <label className="field">
        <span>What happened</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
      </label>
      <button className="btn-primary slim" disabled={busy || subject.trim().length < 5 || description.trim().length < 15}>
        {busy ? 'SENDING…' : 'SEND'}
      </button>
    </form>
  );
}

type Filter = GrievanceStatus | 'all';

/** Admin: every grievance, with status changes and replies. */
export function AdminGrievances() {
  const { data, setData, error, reload } = useLoad(fetchAllGrievances);
  const [filter, setFilter] = useState<Filter>('open');

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading grievances…</p>;

  const count = (s: GrievanceStatus) => data.grievances.filter((g) => g.status === s).length;
  const shown = data.grievances.filter((g) => filter === 'all' || g.status === filter);

  return (
    <>
      <Head title="Grievances" sub="Complaints raised by students. Reply, and move each one along until it's resolved." />
      <Seg
        label="Filter by status"
        value={filter}
        onChange={setFilter}
        options={[
          ['open', `Open (${count('open')})`],
          ['in-progress', `In progress (${count('in-progress')})`],
          ['resolved', `Resolved (${count('resolved')})`],
          ['all', `All (${data.grievances.length})`],
        ]}
      />
      {shown.length === 0 ? (
        <section className="card">
          <p className="empty">Nothing here.</p>
        </section>
      ) : (
        <div className="items">
          {shown.map((g) => (
            <Thread key={g.id} g={g} showStudent>
              <Respond g={g} statuses={data.statuses} onSaved={setData} />
            </Thread>
          ))}
        </div>
      )}
    </>
  );
}

function Respond({ g, statuses, onSaved }: { g: Grievance; statuses: GrievanceStatus[]; onSaved: (d: Awaited<ReturnType<typeof fetchAllGrievances>>) => void }) {
  const [status, setStatus] = useState(g.status);
  const [reply, setReply] = useState('');
  const { busy, error, run } = useAction();

  async function save() {
    const d = await run(() => updateGrievance(g.id, { status, reply }));
    if (d) {
      setReply('');
      onSaved(d);
    }
  }

  return (
    <div className="actions" style={{ display: 'block' }}>
      {error && <p className="error">{error}</p>}
      <label className="field" style={{ marginBottom: 10 }}>
        <span>Reply to the student (optional)</span>
        <textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={1000} style={{ minHeight: 70 }} />
      </label>
      <div className="form-actions">
        <select className="inline-select" value={status} onChange={(e) => setStatus(e.target.value as GrievanceStatus)} aria-label="Status">
          {statuses.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button className="btn-small" disabled={busy || (status === g.status && !reply.trim())} onClick={save}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

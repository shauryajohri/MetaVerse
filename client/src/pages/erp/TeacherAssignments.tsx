import { type FormEvent, useCallback, useState } from 'react';
import {
  type AssignmentRoster,
  type TeacherAssignments as Data,
  type WorkType,
  createAssignment,
  deleteAssignment,
  fetchAssignmentRoster,
  fetchTeacherAssignments,
  reviewSubmission,
} from '../../api';
import { useLoad } from '../useLoad';
import { WORK_LABEL } from './Assignments';
import { Failed, Head, StatusChip, day, dayShort, todayIso, useAction } from './ui';

/** Teacher: set work for their subjects and mark what students hand in. */
export default function TeacherAssignments() {
  const { data, setData, error, reload } = useLoad(fetchTeacherAssignments);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const remove = useAction();

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading assignments…</p>;

  async function drop(id: number, title: string) {
    if (!confirm(`Delete “${title}” and every submission for it?`)) return;
    const d = await remove.run(() => deleteAssignment(id));
    if (d) setData(d);
  }

  return (
    <>
      <Head title="Assignments" sub="Set assignments, quizzes and study material, then review what students submit">
        {data.subjects.length > 0 && (
          <button className="btn-primary slim" onClick={() => setAdding((a) => !a)}>
            {adding ? 'CANCEL' : '+ NEW'}
          </button>
        )}
      </Head>

      {adding && (
        <NewWork
          subjects={data.subjects}
          onSaved={(d) => {
            setData(d);
            setAdding(false);
          }}
        />
      )}
      {remove.error && <p className="banner err">{remove.error}</p>}

      {data.assignments.length === 0 ? (
        <section className="card">
          <p className="empty">{data.subjects.length ? 'Nothing set yet. Use + NEW to add the first one.' : "You don't teach any subjects yet."}</p>
        </section>
      ) : (
        <div className="items">
          {data.assignments.map((a) => (
            <section key={a.id} className={`card item ${a.counts.submitted ? 'warn' : ''}`}>
              <div className="item-top">
                <div>
                  <span className="eyebrow">
                    {a.subject} · {WORK_LABEL[a.type]}
                    {a.maxMarks ? ` · ${a.maxMarks} marks` : ''}
                  </span>
                  <h4>{a.title}</h4>
                  <span className="meta">{a.due ? `Due ${dayShort(a.due)}${a.due < todayIso() ? ' · closed' : ''}` : `Shared ${day(a.createdAt)}`}</span>
                </div>
                {a.type !== 'material' && a.counts.submitted > 0 && <StatusChip status="submitted" label={`${a.counts.submitted} to review`} />}
              </div>
              <p>{a.brief}</p>
              {a.type !== 'material' && (
                <div className="pill-row">
                  <span className="pill">{a.counts.accepted} accepted</span>
                  <span className="pill">{a.counts.submitted} awaiting review</span>
                  <span className="pill">{a.counts.rejected} returned</span>
                  <span className="pill">{a.counts.notSubmitted} not submitted</span>
                </div>
              )}
              <div className="actions">
                {a.type !== 'material' && (
                  <button className="btn-small" onClick={() => setOpenId(openId === a.id ? null : a.id)}>
                    {openId === a.id ? 'Hide submissions' : 'Review submissions'}
                  </button>
                )}
                <button className="btn-small" disabled={remove.busy} onClick={() => drop(a.id, a.title)}>
                  Delete
                </button>
              </div>
              {openId === a.id && <Roster id={a.id} onChanged={reload} />}
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function NewWork({ subjects, onSaved }: { subjects: Data['subjects']; onSaved: (d: Data) => void }) {
  const [key, setKey] = useState(subjects[0].code);
  const [type, setType] = useState<WorkType>('assignment');
  const [title, setTitle] = useState('');
  const [brief, setBrief] = useState('');
  const [due, setDue] = useState('');
  const [maxMarks, setMaxMarks] = useState('20');
  const { busy, error, run } = useAction();
  const material = type === 'material';

  async function submit(e: FormEvent) {
    e.preventDefault();
    const d = await run(() => createAssignment({ key, type, title, brief, due: material ? null : due, maxMarks: material ? null : Number(maxMarks) }));
    if (d) onSaved(d);
  }

  return (
    <form className="card" onSubmit={submit}>
      <h3>New assignment</h3>
      {error && <p className="error">{error}</p>}
      <div className="form-2">
        <label className="field">
          <span>Subject</span>
          <select value={key} onChange={(e) => setKey(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value as WorkType)}>
            {Object.entries(WORK_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Title</span>
        <input className="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} />
      </label>
      <label className="field">
        <span>{material ? 'What is it?' : 'Instructions'}</span>
        <textarea value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={1000} />
      </label>
      {!material && (
        <div className="form-2">
          <label className="field">
            <span>Due date</span>
            <input className="text" type="date" value={due} min={todayIso()} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="field">
            <span>Maximum marks</span>
            <input className="text" inputMode="numeric" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value.replace(/\D/g, ''))} />
          </label>
        </div>
      )}
      <button className="btn-primary slim" disabled={busy || title.trim().length < 3 || (!material && (!due || !maxMarks))}>
        {busy ? 'SAVING…' : material ? 'SHARE' : 'SET ASSIGNMENT'}
      </button>
    </form>
  );
}

function Roster({ id, onChanged }: { id: number; onChanged: () => void }) {
  const load = useCallback(() => fetchAssignmentRoster(id), [id]);
  const { data, setData, error } = useLoad(load);

  if (error) return <p className="banner err">{error}</p>;
  if (!data) return <p className="empty blink">Loading submissions…</p>;

  const handedIn = data.students.filter((s) => s.answer);
  const rest = data.students.filter((s) => !s.answer);
  return (
    <div className="tbl-wrap" style={{ marginTop: 12 }}>
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Student & submission</th>
            <th>Review</th>
          </tr>
        </thead>
        <tbody>
          {handedIn.map((s) => (
            <ReviewRow
              key={s.userId}
              id={id}
              s={s}
              max={data.assignment.maxMarks ?? 0}
              onSaved={(d) => {
                setData(d);
                onChanged();
              }}
            />
          ))}
        </tbody>
      </table>
      {rest.length > 0 && (
        <p className="toolbar">
          Not submitted ({rest.length}): {rest.map((s) => s.name).join(', ')}
        </p>
      )}
    </div>
  );
}

function ReviewRow({ id, s, max, onSaved }: { id: number; s: AssignmentRoster['students'][number]; max: number; onSaved: (d: AssignmentRoster) => void }) {
  const [marks, setMarks] = useState(s.marks === null ? '' : String(s.marks));
  const [remark, setRemark] = useState(s.remark ?? '');
  const { busy, error, run } = useAction();

  async function review(status: 'accepted' | 'rejected') {
    const d = await run(() => reviewSubmission(id, s.userId, { status, marks: status === 'accepted' ? Number(marks) : undefined, remark }));
    if (d) onSaved(d);
  }

  return (
    <tr>
      <td>
        <div className="item-top">
          <span>
            <strong>{s.name}</strong>
            <small>
              {s.rollNo}
              {s.at && ` · handed in ${day(s.at)}`}
            </small>
          </span>
          <StatusChip status={s.status} />
        </div>
        <div className="answer-line">{s.answer}</div>
      </td>
      <td>
        <div className="review-controls">
          <input className="mark-input" inputMode="numeric" placeholder={`/${max}`} value={marks} onChange={(e) => setMarks(e.target.value.replace(/\D/g, ''))} aria-label={`Marks for ${s.name}`} />
          <input className="note" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Remark (needed to return)" maxLength={300} aria-label={`Remark for ${s.name}`} />
          <button className="btn-small" disabled={busy || marks === '' || Number(marks) > max} onClick={() => review('accepted')}>
            Accept
          </button>
          <button className="btn-small" disabled={busy || !remark.trim()} onClick={() => review('rejected')}>
            Return
          </button>
        </div>
        {error && <small className="c-bad">{error}</small>}
      </td>
    </tr>
  );
}

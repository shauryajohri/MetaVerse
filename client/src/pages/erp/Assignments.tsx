import { useState } from 'react';
import { type StudentAssignment, type WorkCounts, fetchAssignments, submitAssignment } from '../../api';
import { useLoad } from '../useLoad';
import { Failed, Head, Seg, Stat, StatusChip, day, dayShort, useAction } from './ui';

type View = 'active' | 'done' | 'material';

export const WORK_LABEL: Record<string, string> = {
  assignment: 'Assignment',
  quiz: 'Quiz',
  'class-test': 'Class test',
  tutorial: 'Tutorial',
  material: 'Study material',
};

const isActive = (a: StudentAssignment) => a.type !== 'material' && a.canSubmit;

/** Student assignments: what's due, what's waiting for the teacher, marks, and study material. */
export default function Assignments() {
  const { data, setData, error, reload } = useLoad(fetchAssignments);
  const [view, setView] = useState<View>('active');

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading assignments…</p>;

  const c: WorkCounts = data.counts;
  const lists: Record<View, StudentAssignment[]> = {
    active: data.assignments.filter(isActive),
    done: data.assignments.filter((a) => a.type !== 'material' && !isActive(a)).reverse(),
    material: data.assignments.filter((a) => a.type === 'material'),
  };

  return (
    <>
      <Head title="Assignments" sub="Work your teachers have set, what you've handed in, and study material" />

      <div className="stats">
        <Stat label="To do" value={c.todo} tone={c.todo ? 'warn' : 'good'} sub="not submitted yet" />
        <Stat label="Awaiting review" value={c.submitted} sub="submitted, not marked" />
        <Stat label="Accepted" value={c.accepted} tone="good" sub="marked by the teacher" />
        <Stat label="Needs redoing" value={c.actionNeeded} tone={c.actionNeeded ? 'bad' : 'good'} sub={c.missed ? `${c.missed} missed deadline${c.missed > 1 ? 's' : ''}` : 'resubmit before the deadline'} />
      </div>

      <Seg
        label="Assignments"
        value={view}
        onChange={setView}
        options={[
          ['active', `Open (${lists.active.length})`],
          ['done', `Closed & marked (${lists.done.length})`],
          ['material', `Study material (${lists.material.length})`],
        ]}
      />

      {lists[view].length === 0 ? (
        <section className="card">
          <p className="empty">{view === 'active' ? 'Nothing open right now.' : view === 'done' ? 'Nothing here yet.' : 'No study material shared yet.'}</p>
        </section>
      ) : (
        <div className="items">
          {lists[view].map((a) => (
            <Item key={a.id} a={a} onChange={setData} />
          ))}
        </div>
      )}
    </>
  );
}

function Item({ a, onChange }: { a: StudentAssignment; onChange: (d: Awaited<ReturnType<typeof fetchAssignments>>) => void }) {
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState('');
  const { busy, error, run } = useAction();
  const sub = a.submission;

  async function submit() {
    const d = await run(() => submitAssignment(a.id, answer));
    if (d) {
      setOpen(false);
      setAnswer('');
      onChange(d);
    }
  }

  const tone = a.status === 'rejected' && a.canSubmit ? 'bad' : a.status === 'pending' ? 'warn' : '';
  return (
    <section className={`card item ${tone}`}>
      <div className="item-top">
        <div>
          <span className="eyebrow">
            {a.subject} · {WORK_LABEL[a.type]}
            {a.maxMarks ? ` · ${a.maxMarks} marks` : ''}
          </span>
          <h4>{a.title}</h4>
          <span className="meta">
            {a.due ? `Due ${dayShort(a.due)}` : `Shared ${day(a.createdAt)}`} · by {a.byName}
          </span>
        </div>
        <StatusChip status={a.status} />
      </div>
      <p>{a.brief}</p>

      {sub && (
        <div className="answer">
          <strong>Your submission</strong> · {day(sub.at)}
          <br />
          {sub.answer}
        </div>
      )}
      {sub?.status === 'accepted' && (
        <div className="reply">
          <strong>Marks</strong>
          {sub.marks} / {a.maxMarks}
          {sub.remark && ` — ${sub.remark}`}
        </div>
      )}
      {sub?.status === 'rejected' && sub.remark && (
        <div className="reply" style={{ boxShadow: 'inset 3px 0 0 0 var(--danger)' }}>
          <strong>Returned by the teacher</strong>
          {sub.remark}
        </div>
      )}

      {a.canSubmit && (
        <div className="actions">
          {!open ? (
            <button className="btn-small" onClick={() => setOpen(true)}>
              {sub ? 'Resubmit' : 'Submit answer'}
            </button>
          ) : (
            <div style={{ width: '100%' }}>
              {error && <p className="error">{error}</p>}
              <label className="field">
                <span>Your answer, or a link to your file</span>
                <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="e.g. https://drive.example.com/my-assignment.pdf" />
              </label>
              <div className="form-actions">
                <button className="btn-primary slim" disabled={busy || answer.trim().length < 3} onClick={submit}>
                  {busy ? 'SENDING…' : 'SUBMIT'}
                </button>
                <button className="btn-small" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

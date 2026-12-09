import { Fragment, useState } from 'react';
import { type Exams as ExamRecord, fetchExams } from '../../api';
import { daysUntil } from '../student/ui';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Failed, Head, Seg, Stat, StatusChip, dayShort, todayIso } from './ui';

type View = 'marks' | 'schedule' | 'results' | 'backs';

/** Student exams: this semester's marks, the exam timetable, past results and back papers. */
export default function Exams() {
  const { data, error, reload } = useLoad(fetchExams);
  const [view, setView] = useState<View>('marks');

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading your exam record…</p>;

  const next = data.schedule.find((x) => x.date >= todayIso());
  const pendingBacks = data.backPapers.filter((b) => !b.clearedIn).length;

  return (
    <>
      <Head title="Exams & results" sub={`Semester ${data.semester} · marks, exam timetable and results`} />
      <p className="demo-note">{DEMO_NOTE}</p>

      <div className="stats">
        <Stat label="CGPA" value={data.cgpa.toFixed(2)} tone={data.cgpa >= 7 ? 'good' : data.cgpa >= 6 ? 'warn' : 'bad'} sub={`after ${data.results.length} semesters`} />
        <Stat label="Latest SGPA" value={data.results.at(-1)?.sgpa.toFixed(2) ?? '—'} sub={`Semester ${data.results.at(-1)?.sem ?? '—'}`} />
        <Stat label="Active backlogs" value={data.activeBacklogs} tone={data.activeBacklogs ? 'bad' : 'good'} sub={data.activeBacklogs ? 'clear them in the next back exam' : 'none'} />
        <Stat
          label="Next exam"
          value={next ? `${Math.max(0, daysUntil(next.date))}d` : '—'}
          sub={next ? `${next.name} · ${dayShort(next.date)}` : 'No exams scheduled'}
        />
      </div>

      <Seg
        label="Exam record"
        value={view}
        onChange={setView}
        options={[
          ['marks', 'Marks'],
          ['schedule', 'Exam schedule'],
          ['results', 'Results'],
          ['backs', `Back papers${pendingBacks ? ` (${pendingBacks})` : ''}`],
        ]}
      />

      {view === 'marks' && <Marks data={data} />}
      {view === 'schedule' && <Schedule data={data} />}
      {view === 'results' && <Results data={data} />}
      {view === 'backs' && <Backs data={data} />}
    </>
  );
}

function Marks({ data }: { data: ExamRecord }) {
  return (
    <section className="card flush tbl-wrap">
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Course</th>
            <th>Marks so far</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.current.map((c) => {
            const shown = c.parts.filter((p) => c.marks[p.key] !== null);
            const got = shown.reduce((n, p) => n + (c.marks[p.key] ?? 0), 0);
            const max = shown.reduce((n, p) => n + p.max, 0);
            return (
              <tr key={c.code}>
                <td>
                  <strong>{c.name}</strong>
                  <small>
                    {c.code} · {c.faculty}
                  </small>
                </td>
                <td>
                  <div className="pill-row" style={{ marginTop: 0 }}>
                    {c.parts.map((p) => (
                      <span key={p.key} className="pill">
                        {p.label}: {c.marks[p.key] === null ? 'not held yet' : `${c.marks[p.key]}/${p.max}`}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="num money strong">{max ? `${got}/${max}` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function Schedule({ data }: { data: ExamRecord }) {
  const today = todayIso();
  const seat = data.schedule.find((x) => x.seat)?.seat;
  return (
    <section className="card flush tbl-wrap">
      {seat && (
        <p className="toolbar">
          Seat number <strong className="mono">{seat}</strong>
          <span className="count">Carry your ID card to every paper</span>
        </p>
      )}
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Date</th>
            <th>Course</th>
            <th>Shift</th>
            <th>Room</th>
          </tr>
        </thead>
        <tbody>
          {data.schedule.map((x) => (
            <tr key={x.code + x.exam} style={x.date < today ? { opacity: 0.55 } : undefined}>
              <td>
                <strong>{dayShort(x.date)}</strong>
                <small>{x.date < today ? 'Done' : `in ${daysUntil(x.date)} days`}</small>
              </td>
              <td>
                <strong>{x.name}</strong>
                <small>
                  {x.code} · {x.exam}
                </small>
              </td>
              <td>{x.shift}</td>
              <td>{x.room}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Results({ data }: { data: ExamRecord }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <section className="card flush tbl-wrap">
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Semester</th>
            <th className="num">SGPA</th>
            <th className="num">Credits</th>
            <th>Back papers</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {data.results.map((r) => (
            <Fragment key={r.sem}>
              <tr className={`clickable ${open === r.sem ? 'picked' : ''}`} onClick={() => setOpen(open === r.sem ? null : r.sem)} title="Show grades">
                <td>
                  <strong>
                    {open === r.sem ? '▾' : '▸'} Semester {r.sem}
                  </strong>
                  <small>{r.session}</small>
                </td>
                <td className="num money strong">{r.sgpa.toFixed(2)}</td>
                <td className="num">{r.credits}</td>
                <td>{r.backs ? `${r.backs} back${r.backs > 1 ? 's' : ''}` : 'None'}</td>
                <td>
                  <StatusChip status={r.status} />
                </td>
              </tr>
              {open === r.sem &&
                r.subjects.map((s) => (
                  <tr key={s.code} className="picked">
                    <td colSpan={2}>
                      <strong>{s.name}</strong>
                      <small>{s.code}</small>
                    </td>
                    <td className="num">{s.credits}</td>
                    <td className={s.back ? 'c-bad' : undefined}>
                      Grade {s.grade}
                      {s.back && <small>{s.clearedIn ? `cleared ${s.clearedIn}` : 'not cleared yet'}</small>}
                    </td>
                    <td className="num">{s.points} pts</td>
                  </tr>
                ))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>CGPA</td>
            <td className="num money">{data.cgpa.toFixed(2)}</td>
            <td className="num">{data.results.reduce((n, r) => n + r.credits, 0)}</td>
            <td colSpan={2}>{data.activeBacklogs ? `${data.activeBacklogs} active backlog${data.activeBacklogs > 1 ? 's' : ''}` : 'No active backlogs'}</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function Backs({ data }: { data: ExamRecord }) {
  if (!data.backPapers.length)
    return (
      <section className="card">
        <h3>No back papers</h3>
        <p className="empty">You have passed every course first time.</p>
      </section>
    );
  return (
    <section className="card flush tbl-wrap">
      <table className="tbl compact">
        <thead>
          <tr>
            <th>Course</th>
            <th>Semester</th>
            <th>Failed in</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {data.backPapers.map((b) => (
            <tr key={b.code}>
              <td>
                <strong>{b.name}</strong>
                <small>{b.code}</small>
              </td>
              <td>{b.sem}</td>
              <td>{b.failedIn}</td>
              <td>{b.clearedIn ? <StatusChip status="Pass" label={`Cleared ${b.clearedIn}`} /> : <StatusChip status="Back paper" label="Pending" />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="toolbar">Back-paper exam forms open after the end-term results. Watch Notices for the dates.</p>
    </section>
  );
}


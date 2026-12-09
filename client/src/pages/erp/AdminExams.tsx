import { useState } from 'react';
import { fetchAdminExams } from '../../api';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Failed, Head, Seg, Stat, dayShort, todayIso } from './ui';

type View = 'schedule' | 'marks' | 'results';

/** Admin: the section's exam timetable, marks entered so far, and results. */
export default function AdminExams() {
  const { data, error, reload } = useLoad(fetchAdminExams);
  const [view, setView] = useState<View>('schedule');

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading exams…</p>;

  const today = todayIso();
  const next = data.schedule.find((x) => x.date >= today);
  const r = data.results;

  return (
    <>
      <Head title="Exams & results" sub="CSE · Semester 5 · section A" />
      <p className="demo-note">{DEMO_NOTE}</p>

      <div className="stats">
        <Stat label="Next paper" value={next ? dayShort(next.date) : '—'} sub={next ? `${next.code} · ${next.exam}` : 'Nothing scheduled'} />
        <Stat label="Average CGPA" value={r.averageCgpa?.toFixed(2) ?? '—'} sub="across the section" />
        <Stat label="With backlogs" value={r.withBacklogs} tone={r.withBacklogs ? 'warn' : 'good'} sub="students with an uncleared back paper" />
        <Stat label="Topper" value={r.toppers[0]?.cgpa.toFixed(2) ?? '—'} sub={r.toppers[0]?.name} />
      </div>

      <Seg
        label="Exams"
        value={view}
        onChange={setView}
        options={[
          ['schedule', 'Exam timetable'],
          ['marks', 'Marks entered'],
          ['results', 'Results'],
        ]}
      />

      {view === 'schedule' && (
        <section className="card flush tbl-wrap">
          <table className="tbl compact">
            <thead>
              <tr>
                <th>Date</th>
                <th>Course</th>
                <th>Exam</th>
                <th>Shift</th>
                <th>Rooms</th>
              </tr>
            </thead>
            <tbody>
              {data.schedule.map((x) => (
                <tr key={x.code + x.exam} style={x.date < today ? { opacity: 0.55 } : undefined}>
                  <td>
                    <strong>{dayShort(x.date)}</strong>
                    <small>{x.date < today ? 'Done' : 'Upcoming'}</small>
                  </td>
                  <td>
                    <strong>{x.name}</strong>
                    <small>{x.code}</small>
                  </td>
                  <td>{x.exam}</td>
                  <td>{x.shift}</td>
                  <td>{x.room}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {view === 'marks' && (
        <section className="card flush tbl-wrap">
          <table className="tbl compact">
            <thead>
              <tr>
                <th>Course</th>
                <th>Component</th>
                <th className="num">Entered</th>
                <th className="num">Average</th>
                <th className="num">Highest</th>
              </tr>
            </thead>
            <tbody>
              {data.subjects.flatMap((s) =>
                s.parts.map((p, i) => (
                  <tr key={s.code + p.key}>
                    <td>
                      {i === 0 && (
                        <>
                          <strong>{s.name}</strong>
                          <small>
                            {s.code} · {s.teacher}
                          </small>
                        </>
                      )}
                    </td>
                    <td>
                      {p.label} /{p.max}
                    </td>
                    <td className="num">{p.entered ? p.entered : <span className="muted-inline">not held</span>}</td>
                    <td className="num">{p.average ?? '—'}</td>
                    <td className="num">{p.highest ?? '—'}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </section>
      )}

      {view === 'results' && (
        <div className="cols">
          <section className="card">
            <h3>Top CGPA</h3>
            <ul className="mini">
              {r.toppers.map((s, i) => (
                <li key={s.userId}>
                  <span>
                    <strong>
                      {i + 1}. {s.name}
                    </strong>
                    <small>{s.rollNo}</small>
                  </span>
                  <span className="when c-good">{s.cgpa.toFixed(2)}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h3>Active backlogs</h3>
            {r.backlogs.length === 0 ? (
              <p className="empty">No student has an uncleared back paper.</p>
            ) : (
              <ul className="mini">
                {r.backlogs.map((s) => (
                  <li key={s.userId}>
                    <span>
                      <strong>{s.name}</strong>
                      <small>
                        {s.rollNo} · CGPA {s.cgpa.toFixed(2)}
                      </small>
                    </span>
                    <span className="when c-bad">
                      {s.activeBacklogs} back{s.activeBacklogs > 1 ? 's' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}

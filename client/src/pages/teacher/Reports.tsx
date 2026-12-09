import { useEffect, useState } from 'react';
import { type ClassReport, type TeacherClass, fetchClassReport } from '../../api';
import { Dots, Percent } from '../student/ui';
import ClassPicker from './ClassPicker';

/** Read-only view of how every student is doing in one of the teacher's classes. */
export default function Reports({ classes }: { classes: TeacherClass[] }) {
  const [key, setKey] = useState(classes[0].key);
  const [data, setData] = useState<ClassReport | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true; // a slow answer for the class we just left must not overwrite this one
    setData(null);
    setError('');
    fetchClassReport(key)
      .then((d) => live && setData(d))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [key]);

  const cls = classes.find((c) => c.key === key) ?? classes[0];
  const rows = data?.students ?? [];
  const held = rows[0]?.held ?? 0;
  const average = rows.length ? Math.round((rows.reduce((n, s) => n + s.percent, 0) / rows.length) * 10) / 10 : 0;
  const short = data ? rows.filter((s) => s.percent < data.threshold).length : 0;

  return (
    <>
      <header className="view-head">
        <h2>Attendance report</h2>
        <p>How each student is doing in your classes, lowest attendance first.</p>
      </header>

      <ClassPicker classes={classes} value={key} onPick={setKey} />

      <section className="card flush">
        <div className="toolbar">
          <strong>{cls.kind === 'pbl' ? cls.subtitle : cls.title}</strong>
          {data && held > 0 && (
            <>
              <span>
                {held} sessions held · class average {average}%
              </span>
              <span className="count">
                {short} of {rows.length} below {data.threshold}%
              </span>
            </>
          )}
        </div>

        {error ? (
          <p className="loading-inline">{error}</p>
        ) : !data ? (
          <p className="loading-inline blink">Loading…</p>
        ) : held === 0 ? (
          <p className="loading-inline">No sessions have been held yet.</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Student</th>
                <th className="num">Attended</th>
                <th className="num">Attendance</th>
                <th>Last {rows[0].records.length}</th>
                <th>To stay above {data.threshold}%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.userId}>
                  <td>
                    <strong>{s.name}</strong>
                    <small>{s.rollNo}</small>
                  </td>
                  <td className="num">
                    {s.attended}/{s.held}
                  </td>
                  <td className="num">
                    <Percent value={s.percent} threshold={data.threshold} />
                  </td>
                  <td>
                    <Dots records={s.records} />
                  </td>
                  <td>{s.mustAttend > 0 ? <span className="chip absent">Needs the next {s.mustAttend}</span> : <span className="muted-inline">Can miss {s.canMiss}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

import { useMemo, useState } from 'react';
import { fetchAdminFees } from '../../api';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Failed, Head, Stat, day, money } from './ui';

/** Admin: fee collection for the session, with who still owes what. */
export default function AdminFees() {
  const { data, error, reload } = useLoad(fetchAdminFees);
  const [dueOnly, setDueOnly] = useState(true);
  const [q, setQ] = useState('');

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data?.students ?? []).filter((s) => (!dueOnly || s.balance > 0) && (!needle || s.name.toLowerCase().includes(needle) || s.rollNo.includes(needle)));
  }, [data, dueOnly, q]);

  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading fee collection…</p>;

  const t = data.totals;
  const collected = t.net ? Math.round((t.paid / t.net) * 1000) / 10 : 100;

  return (
    <>
      <Head title="Fees" sub={`Session ${data.session} · last date ${day(data.lastDate)}`} />
      <p className="demo-note">{DEMO_NOTE}</p>

      <div className="stats">
        <Stat label="Collected" value={money(t.paid)} tone="good" sub={`${collected}% of ${money(t.net)} due`} />
        <Stat label="Outstanding" value={money(t.balance)} tone={t.balance ? 'bad' : 'good'} sub={`${data.defaulters} student${data.defaulters === 1 ? '' : 's'} with dues`} />
        <Stat label="Scholarships" value={money(t.scholarship)} sub={`${data.students.filter((s) => s.scholarshipName).length} students`} />
        <Stat label="Billed" value={money(t.total)} sub="before scholarships" />
      </div>

      <section className="card flush">
        <div className="toolbar">
          <input className="search" placeholder="Search name or roll number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
          <div className="seg">
            <button className={dueOnly ? 'on' : undefined} onClick={() => setDueOnly(true)}>
              With dues
            </button>
            <button className={!dueOnly ? 'on' : undefined} onClick={() => setDueOnly(false)}>
              Everyone
            </button>
          </div>
          <span className="count">
            {rows.length} of {data.students.length}
          </span>
        </div>
        <div className="tbl-wrap">
          <table className="tbl compact">
            <thead>
              <tr>
                <th>Student</th>
                <th>Scholarship</th>
                <th className="num">Payable</th>
                <th className="num">Paid</th>
                <th className="num">Balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.userId}>
                  <td>
                    <strong>{s.name}</strong>
                    <small>
                      {s.rollNo} · {s.residence}
                    </small>
                  </td>
                  <td className="muted-inline">{s.scholarshipName ?? '—'}</td>
                  <td className="num money">{money(s.net)}</td>
                  <td className="num money">{money(s.paid)}</td>
                  <td className={`num money strong ${s.balance ? 'c-bad' : 'c-good'}`}>{money(s.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

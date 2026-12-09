import { type Attendance, type Pbl, type Profile, fetchHome } from '../../api';
import { WORK_LABEL } from '../erp/Assignments';
import { day, dayShort, money } from '../erp/ui';
import { useLoad } from '../useLoad';
import { initials } from './ProfileView';
import { Bar, Percent, advice, daysUntil, fmtDate } from './ui';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const inDays = (iso: string) => {
  const n = daysUntil(iso);
  return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
};

export default function Overview({ profile, attendance, pbl }: { profile: Profile; attendance: Attendance; pbl: Pbl | null }) {
  const { data: home } = useLoad(fetchHome);
  const t = attendance.threshold;
  const low = attendance.subjects.filter((s) => s.percent < t);
  const next = pbl?.milestones.find((m) => m.status !== 'completed');
  const recent = attendance.subjects
    .flatMap((s) => s.records.map((r) => ({ ...r, subject: s.name })))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);
  const d = profile.details;

  return (
    <>
      <header className="view-head">
        <h2>
          {greeting()}, {profile.name.split(' ')[0]}
        </h2>
        <p>
          {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · Semester {profile.semester} ·{' '}
          {profile.branch}-{profile.section}
        </p>
      </header>

      <section className="id-card" aria-label="Student card">
        <div className="avatar" aria-hidden>
          {initials(profile.name)}
        </div>
        <div>
          <span className="eyebrow">Student card · {d.status}</span>
          <h3>{profile.name}</h3>
          <span>
            {profile.course} {profile.branch} · Semester {profile.semester} · Section {profile.section}
          </span>
          <dl>
            <div>
              <dt>Roll no.</dt>
              <dd>{profile.rollNo}</dd>
            </div>
            <div>
              <dt>Student ID</dt>
              <dd>{d.studentId}</dd>
            </div>
            <div>
              <dt>Enrollment no.</dt>
              <dd>{d.enrollmentNo}</dd>
            </div>
            <div>
              <dt>Class coordinator</dt>
              <dd>{d.classCoordinator}</dd>
            </div>
            <div>
              <dt>PBL mentor</dt>
              <dd>{home?.mentor ?? pbl?.mentor.name ?? '—'}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd style={{ overflowWrap: 'anywhere' }}>{d.officialEmail}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="stats">
        <div className="card stat">
          <span className="stat-label">Class attendance</span>
          <Percent value={attendance.overall.percent} threshold={t} />
          <Bar percent={attendance.overall.percent} threshold={t} />
          <span className="stat-sub">{low.length ? `Below ${t}% in ${low.map((s) => s.code).join(', ')}` : `${attendance.overall.attended} of ${attendance.overall.held} classes`}</span>
        </div>

        <a className="card stat stat-link" href="#assignments">
          <span className="stat-label">Assignments</span>
          <span className={`pct ${home?.assignments.todo ? 'warn' : 'good'}`}>{home ? `${home.assignments.todo} to do` : '…'}</span>
          <span className="stat-sub">{home ? `${home.assignments.submitted} awaiting review · ${home.assignments.accepted} marked` : ''}</span>
        </a>

        <a className="card stat stat-link" href="#fees">
          <span className="stat-label">Fee pending</span>
          <span className={`pct ${home?.fees.balance ? 'bad' : 'good'}`}>{home ? money(home.fees.balance) : '…'}</span>
          <span className="stat-sub">{home ? (home.fees.balance ? `Pay by ${day(home.fees.lastDate)}` : 'All dues cleared') : ''}</span>
        </a>

        <a className="card stat stat-link" href="#exams">
          <span className="stat-label">CGPA</span>
          <span className="pct neutral">{home ? home.exams.cgpa.toFixed(2) : '…'}</span>
          <span className="stat-sub">{home ? (home.exams.activeBacklogs ? `${home.exams.activeBacklogs} active backlog(s)` : 'No active backlogs') : ''}</span>
        </a>
      </div>

      <div className="cols">
        <section className="card">
          <h3>Coming up</h3>
          {!home ? (
            <p className="empty blink">Loading…</p>
          ) : (
            <ul className="mini">
              {home.exams.upcoming.slice(0, 3).map((x) => (
                <li key={x.code + x.exam}>
                  <span>
                    <strong>{x.name}</strong>
                    <small>
                      {x.exam} · {x.room}
                    </small>
                  </span>
                  <span className="when">{dayShort(x.date)}</span>
                </li>
              ))}
              {home.assignments.due.slice(0, 3).map((a) => (
                <li key={a.id}>
                  <span>
                    <strong>{a.title}</strong>
                    <small>
                      {WORK_LABEL[a.type]} · {a.subject}
                    </small>
                  </span>
                  <span className="when">{a.due ? `due ${inDays(a.due)}` : ''}</span>
                </li>
              ))}
              {next && (
                <li>
                  <span>
                    <strong>{next.title}</strong>
                    <small>PBL milestone</small>
                  </span>
                  <span className="when">{daysUntil(next.due) < 0 ? 'overdue' : `due ${inDays(next.due)}`}</span>
                </li>
              )}
            </ul>
          )}
        </section>

        <section className="card">
          <h3>Needs attention</h3>
          {low.length === 0 && (!pbl || pbl.attendance.percent >= t) && !home?.assignments.actionNeeded ? (
            <p className="empty">You're above {t}% everywhere. Keep it up.</p>
          ) : (
            <ul className="list">
              {low.map((s) => (
                <li key={s.code}>
                  <div>
                    <strong>{s.name}</strong>
                    <small>{advice(s, t)}</small>
                  </div>
                  <Percent value={s.percent} threshold={t} />
                </li>
              ))}
              {pbl && pbl.attendance.percent < t && (
                <li>
                  <div>
                    <strong>PBL sessions</strong>
                    <small>{advice(pbl.attendance, t, 'sessions')}</small>
                  </div>
                  <Percent value={pbl.attendance.percent} threshold={t} />
                </li>
              )}
              {!!home?.assignments.actionNeeded && (
                <li>
                  <div>
                    <strong>Returned assignments</strong>
                    <small>Your teacher sent {home.assignments.actionNeeded} back — resubmit before the deadline</small>
                  </div>
                  <a className="chip absent" href="#assignments">
                    redo
                  </a>
                </li>
              )}
            </ul>
          )}
        </section>
      </div>

      <div className="cols">
        <section className="card">
          <h3>Notices</h3>
          {!home ? (
            <p className="empty blink">Loading…</p>
          ) : (
            <ul className="mini">
              {home.notices.map((n) => (
                <li key={n.id}>
                  <span>
                    <strong>{n.title}</strong>
                    <small>{n.byName}</small>
                  </span>
                  <span className="when">{day(n.from, { day: 'numeric', month: 'short' })}</span>
                </li>
              ))}
            </ul>
          )}
          <a className="more" href="#notices">
            All notices →
          </a>
        </section>

        <section className="card">
          <h3>Holidays & events</h3>
          {!home ? (
            <p className="empty blink">Loading…</p>
          ) : (
            <ul className="mini">
              {[
                ...home.events.map((e) => ({ date: e.date, title: e.title, sub: e.place })),
                ...home.holidays.map((h) => ({ date: h.from, title: h.name, sub: `Holiday${h.to ? ` until ${day(h.to, { day: 'numeric', month: 'short' })}` : ''}` })),
              ]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((x) => (
                  <li key={x.date + x.title}>
                    <span>
                      <strong>{x.title}</strong>
                      <small>{x.sub}</small>
                    </span>
                    <span className="when">{dayShort(x.date)}</span>
                  </li>
                ))}
            </ul>
          )}
          {home && (
            <p className="muted-text">
              Placement: {home.placement.open} open drive{home.placement.open === 1 ? '' : 's'}, {home.placement.eligible} you can apply to ·{' '}
              <a href="#placement">see drives</a>
            </p>
          )}
        </section>
      </div>

      <section className="card">
        <h3>Recent classes</h3>
        <ul className="list">
          {recent.map((r) => (
            <li key={r.subject + r.date}>
              <div>
                <strong>{r.subject}</strong>
                <small>{fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}</small>
              </div>
              <span className={`chip ${r.status}`}>{r.status}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

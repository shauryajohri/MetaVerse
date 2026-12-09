import { fetchTeacherProfile } from '../../api';
import { initials } from '../student/ProfileView';
import { useLoad } from '../useLoad';
import { DEMO_NOTE, Details, Failed, Head, Stat, day } from './ui';

export default function TeacherProfile() {
  const { data, error, reload } = useLoad(fetchTeacherProfile);
  if (error) return <Failed error={error} retry={reload} />;
  if (!data) return <p className="loading blink">Loading your profile…</p>;

  const d = data.details;
  const subjects = data.classes.filter((c) => c.kind === 'subject');
  return (
    <>
      <Head title="My profile" sub="Your staff record and teaching load" />
      <p className="demo-note">{DEMO_NOTE}</p>

      <section className="card profile">
        <div className="avatar" aria-hidden>
          {initials(data.user.name)}
        </div>
        <div>
          <h3>{data.user.name}</h3>
          <p className="muted-text" style={{ marginTop: -8 }}>
            {d.designation} · {d.department}
          </p>
          <Details
            rows={[
              ['Employee ID', d.employeeId],
              ['Qualification', d.qualification],
              ['Experience', d.experience],
              ['Joined', day(d.joined)],
              ['Cabin', d.cabin],
              ['Email', d.officialEmail],
              ['Mobile', d.mobile],
            ]}
          />
        </div>
      </section>

      <div className="stats">
        <Stat label="Subjects" value={subjects.length} sub="this semester" />
        <Stat label="PBL groups" value={data.mentees.length} sub="you mentor" />
        <Stat label="Students" value={subjects.reduce((n, c) => Math.max(n, c.students), 0)} sub="in your section" />
        <Stat label="Student feedback" value={`${data.feedback.rating}/5`} tone={data.feedback.rating >= 4 ? 'good' : 'warn'} sub={`${data.feedback.responses} anonymous responses`} />
      </div>

      <div className="cols">
        <section className="card">
          <h3>Teaching</h3>
          {subjects.length === 0 ? (
            <p className="empty">No subjects assigned yet.</p>
          ) : (
            <ul className="mini">
              {subjects.map((c) => (
                <li key={c.key}>
                  <span>
                    <strong>{c.title}</strong>
                    <small>{c.subtitle}</small>
                  </span>
                  <span className="when">{c.students} students</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h3>PBL mentoring</h3>
          {data.mentees.length === 0 ? (
            <p className="empty">You don't mentor a PBL group.</p>
          ) : (
            <ul className="mini">
              {data.mentees.map((g) => (
                <li key={g.id}>
                  <span>
                    <strong>Group {g.id}</strong>
                    <small>{g.title}</small>
                  </span>
                  <span className="when">{g.members} members</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { type TeacherClass, type User, fetchTeacherClasses } from '../../api';
import DashShell from '../DashShell';
import Settings from '../Settings';
import Timetable from '../Timetable';
import { useHashTab } from '../useHashTab';
import MarkAttendance from './MarkAttendance';
import Reports from './Reports';
import Notices from '../erp/Notices';
import TeacherAssignments from '../erp/TeacherAssignments';
import TeacherMarks from '../erp/TeacherMarks';
import TeacherProfile from '../erp/TeacherProfile';
import './teacher.css';

const TABS = ['attendance', 'marks', 'assignments', 'reports', 'timetable', 'notices', 'profile', 'settings'];

export default function TeacherDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const tab = useHashTab(TABS);
  const [data, setData] = useState<{ threshold: number; classes: TeacherClass[] } | null>(null);
  const [error, setError] = useState('');
  const [rev, setRev] = useState(0); // bumped when the timetable changes, because that changes which sessions exist

  const load = () =>
    fetchTeacherClasses()
      .then((d) => {
        setError('');
        setData(d);
      })
      .catch((e: Error) => (e.message.startsWith('Session expired') ? onLogout() : setError(e.message)));
  useEffect(() => void load(), []);

  const pending = data?.classes.reduce((n, c) => n + c.pending, 0) ?? 0;
  const tabs = [
    { id: 'attendance', label: 'Attendance', icon: '▦', badge: pending },
    { id: 'marks', label: 'Marks', icon: '★' },
    { id: 'assignments', label: 'Assignments', icon: '✎' },
    { id: 'reports', label: 'Reports', icon: '▲' },
    { id: 'timetable', label: 'Timetable', icon: '▤' },
    { id: 'notices', label: 'Notices', icon: '✉' },
    { id: 'profile', label: 'Profile', icon: '☺' },
    { id: 'settings', label: 'Settings', icon: '⚙' },
  ];
  const onClasses = tab === 'attendance' || tab === 'reports' || tab === 'marks';

  return (
    <DashShell user={user} onLogout={onLogout} tabs={tabs} active={tab}>
      {tab === 'timetable' && (
        <Timetable
          role="teacher"
          onChange={() => {
            load();
            setRev((r) => r + 1);
          }}
        />
      )}
      {tab === 'settings' && <Settings user={user} />}
      {tab === 'assignments' && <TeacherAssignments />}
      {tab === 'notices' && <Notices />}
      {tab === 'profile' && <TeacherProfile />}

      {!onClasses ? null : error ? (
        <section className="card">
          <h3>Couldn't load your classes</h3>
          <p className="empty">{error}</p>
        </section>
      ) : !data ? (
        <p className="loading blink">Loading your classes…</p>
      ) : data.classes.length === 0 ? (
        <section className="card">
          <h3>No classes yet</h3>
          <p className="empty">You aren't assigned to any class or PBL group. Ask the admin to assign you.</p>
        </section>
      ) : null}

      {!error && !!data?.classes.length && (
        <>
          {/* stays mounted, so half-marked attendance survives a look at another tab */}
          <div hidden={tab !== 'attendance'}>
            <MarkAttendance key={rev} classes={data.classes} threshold={data.threshold} onSaved={load} />
          </div>
          {tab === 'reports' && <Reports classes={data.classes} />}
          {tab === 'marks' && <TeacherMarks classes={data.classes} />}
        </>
      )}
    </DashShell>
  );
}

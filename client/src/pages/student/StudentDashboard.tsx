import { type ReactNode, useEffect, useState } from 'react';
import { type Attendance, type Pbl, type Profile, type User, fetchAttendance, fetchPbl, fetchProfile } from '../../api';
import DashShell from '../DashShell';
import Timetable from '../Timetable';
import { useHashTab } from '../useHashTab';
import Overview from './Overview';
import AttendanceView from './AttendanceView';
import PblView from './PblView';
import ProfileView from './ProfileView';
import Assignments from '../erp/Assignments';
import Exams from '../erp/Exams';
import Fees from '../erp/Fees';
import { StudentGrievances } from '../erp/Grievances';
import Notices from '../erp/Notices';
import { StudentPlacement } from '../erp/Placement';

// 'campus' is the bare map; the rest open as a panel over it
const TABS = [
  { id: 'campus', label: 'Campus', icon: '⌂' },
  { id: 'overview', label: 'Overview', icon: '◆' },
  { id: 'timetable', label: 'Timetable', icon: '▤' },
  { id: 'attendance', label: 'Attendance', icon: '▦' },
  { id: 'assignments', label: 'Assignments', icon: '✎' },
  { id: 'exams', label: 'Exams', icon: '★' },
  { id: 'fees', label: 'Fees', icon: '₹' },
  { id: 'pbl', label: 'PBL', icon: '⚑' },
  { id: 'notices', label: 'Notices', icon: '✉' },
  { id: 'grievances', label: 'Grievances', icon: '!' },
  { id: 'placement', label: 'Placement', icon: '↗' },
  { id: 'profile', label: 'Profile', icon: '☺' },
];

// sections that load their own data, so they don't wait for the profile/attendance fetch
const SELF_LOADING: Record<string, () => ReactNode> = {
  timetable: () => <Timetable role="student" />,
  assignments: () => <Assignments />,
  exams: () => <Exams />,
  fees: () => <Fees />,
  notices: () => <Notices />,
  grievances: () => <StudentGrievances />,
  placement: () => <StudentPlacement />,
};

interface Data {
  profile: Profile;
  attendance: Attendance;
  pbl: Pbl | null;
}

export default function StudentDashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const tab = useHashTab(TABS.map((t) => t.id));
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    Promise.all([fetchProfile(), fetchAttendance(), fetchPbl().catch(() => null)])
      .then(([profile, attendance, pbl]) => setData({ profile, attendance, pbl }))
      .catch((e: Error) => (e.message.startsWith('Session expired') ? onLogout() : setError(e.message)));
  };
  useEffect(load, []);

  return (
    <DashShell user={user} onLogout={onLogout} tabs={TABS} active={tab} home="campus">
      {SELF_LOADING[tab] ? (
        SELF_LOADING[tab]()
      ) : error ? (
        <section className="card">
          <h3>Couldn't load your records</h3>
          <p className="empty">{error}</p>
          <button className="btn-primary slim" onClick={load}>
            TRY AGAIN
          </button>
        </section>
      ) : !data ? (
        <p className="loading blink">Loading your records…</p>
      ) : tab === 'overview' ? (
        <Overview {...data} />
      ) : tab === 'attendance' ? (
        <AttendanceView attendance={data.attendance} />
      ) : tab === 'pbl' ? (
        <PblView pbl={data.pbl} />
      ) : (
        <ProfileView profile={data.profile} />
      )}
    </DashShell>
  );
}

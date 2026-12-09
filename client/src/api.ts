// Web: same-origin (Vite proxies /api). Desktop build loads from file://, so it needs an absolute URL.
const BASE = import.meta.env.VITE_API_URL ?? (location.protocol === 'file:' ? 'http://localhost:4000' : '');

export type Role = 'student' | 'teacher' | 'admin';
export interface User {
  id: number;
  rollNo: string;
  name: string;
  role: Role;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, init);
  } catch {
    throw new Error("Can't reach the campus server. Is it running?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error && res.status >= 502) throw new Error("Can't reach the campus server. Is it running?");
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export const login = (rollNo: string, password: string, role: Role) =>
  request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rollNo, password, role }),
  });

export const fetchMe = (token: string) =>
  request<{ user: User }>('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });

// ---- student ----

export interface Profile extends User {
  course: string;
  branch: string;
  department: string;
  semester: number;
  section: string;
  batch: string;
  email: string;
  pblGroup: string | null;
  details: StudentDetails;
}

/** The rest of a student's university record (all demo data). */
export interface StudentDetails {
  studentId: string;
  enrollmentNo: string;
  classRollNo: number;
  abcId: string;
  dob: string;
  bloodGroup: string;
  nationality: string;
  admissionDate: string;
  courseType: string;
  studentType: string;
  status: string;
  hostel: boolean;
  residence: string;
  classCoordinator: string;
  hod: string;
  mobile: string;
  personalEmail: string;
  officialEmail: string;
  fatherName: string;
  motherName: string;
  parentMobile: string;
  permanentAddress: string;
  currentAddress: string;
}

export interface AttendanceRecord {
  date: string; // YYYY-MM-DD
  status: 'present' | 'absent';
  source: 'metaverse' | 'erp';
}

export interface Summary {
  held: number;
  attended: number;
  percent: number;
  canMiss: number;
  mustAttend: number;
}

export interface SubjectAttendance extends Summary {
  code: string;
  name: string;
  faculty: string;
  records: AttendanceRecord[];
}

export interface Attendance {
  threshold: number;
  overall: Summary;
  subjects: SubjectAttendance[];
}

export type MilestoneStatus = 'completed' | 'in-progress' | 'upcoming';

export interface Pbl {
  id: string;
  mentor: { name: string; department: string };
  members: { name: string; rollNo: string; role: string; you: boolean }[];
  project: { title: string; domain: string; summary: string };
  milestones: { title: string; due: string; status: MilestoneStatus; remarks: string | null }[];
  attendance: Summary & { threshold: number; sessions: (AttendanceRecord & { topic: string })[] };
}

const authed = <T,>(path: string, init: RequestInit = {}) =>
  request<T>(path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${session.load() ?? ''}` },
  });

export const fetchProfile = () => authed<Profile>('/api/student/profile');
export const fetchAttendance = () => authed<Attendance>('/api/student/attendance');
export const fetchPbl = () => authed<Pbl>('/api/student/pbl');

// ---- teacher ----

export type Status = 'present' | 'absent';

export interface TeacherClass {
  key: string;
  kind: 'subject' | 'pbl';
  title: string;
  subtitle: string;
  students: number;
  pending: number;
}

export interface SessionInfo {
  date: string;
  state: 'marked' | 'pending' | 'demo';
  markedAt: string | null;
}

export interface RosterEntry {
  userId: number;
  rollNo: string;
  name: string;
  status: Status | null;
  percent: number;
}

export const changePassword = (current: string, next: string) =>
  authed<{ ok: true }>('/api/auth/password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current, next }),
  });

// ---- admin ----

export interface AdminOverview {
  fees: { balance: number; paid: number; defaulters: number };
  grievances: { open: number };
  placement: { open: number; applications: number };
  threshold: number;
  counts: { students: number; teachers: number; subjects: number; pblGroups: number };
  averageAttendance: number;
  belowThreshold: number;
  withShortSubjects: number;
  unassigned: number;
  pendingByTeacher: { userId: number; name: string; pending: number }[];
}

export interface StudentStanding {
  userId: number;
  rollNo: string;
  name: string;
  section: string;
  pblGroup: string | null;
  overall: number;
  pbl: number | null;
  short: { code: string; name: string; percent: number; mustAttend: number }[];
}

export interface AdminUser extends User {
  detail: string;
}

export interface AdminClasses {
  subjects: { code: string; name: string; section: string; days: number[]; teacherId: number | null; faculty: string; pending: number }[];
  pblGroups: { id: string; title: string; mentorId: number | null; mentor: string; members: string[]; pending: number }[];
  teachers: { id: number; name: string; rollNo: string }[];
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const fetchAdminOverview = () => authed<AdminOverview>('/api/admin/overview');
export const fetchStandings = () => authed<{ students: StudentStanding[] }>('/api/admin/students');
export const fetchUsers = () => authed<{ users: AdminUser[] }>('/api/admin/users');
export const createUser = (u: { role: Role; rollNo: string; name: string; password: string }) =>
  authed<{ user: User }>('/api/admin/users', json('POST', u));
export const resetPassword = (id: number, password: string) => authed<{ ok: true }>(`/api/admin/users/${id}/password`, json('POST', { password }));
export const fetchAdminClasses = () => authed<AdminClasses>('/api/admin/classes');
export const assignTeacher = (kind: 'subject' | 'pbl', id: string, teacherId: number | null) =>
  authed<Omit<AdminClasses, 'teachers'>>(`/api/admin/classes/${kind}/${encodeURIComponent(id)}/teacher`, json('PUT', { teacherId }));

// ---- timetable (every role) ----

export interface Slot {
  id: number;
  day: number; // 0=Sun … 6=Sat
  period: number; // index into Timetable.periods
  room: string;
  key: string;
  kind: 'subject' | 'pbl';
  label: string;
  title: string;
  teacher: string;
  mine: boolean; // a class this user attends or teaches
  editable: boolean;
}

export interface Timetable {
  days: number[];
  periods: { start: string; end: string }[];
  slots: Slot[];
  /** Classes this user may put on the grid — empty for students. `room` is where the class usually meets. */
  classes: (Pick<Slot, 'key' | 'kind' | 'label' | 'title' | 'teacher'> & { room: string })[];
}

export const fetchTimetable = () => authed<Timetable>('/api/timetable');
export const saveSlot = (slot: Pick<Slot, 'key' | 'day' | 'period' | 'room'>, id?: number) =>
  authed<Timetable>(id === undefined ? '/api/timetable' : `/api/timetable/${id}`, json(id === undefined ? 'POST' : 'PUT', slot));
export const removeSlot = (id: number) => authed<Timetable>(`/api/timetable/${id}`, { method: 'DELETE' });

const cls = (key: string) => `/api/teacher/classes/${encodeURIComponent(key)}/sessions`;

export interface ClassReport {
  threshold: number;
  students: (Summary & { userId: number; rollNo: string; name: string; records: AttendanceRecord[] })[];
}

export const fetchTeacherClasses = () => authed<{ threshold: number; classes: TeacherClass[] }>('/api/teacher/classes');
export const fetchClassReport = (key: string) => authed<ClassReport>(`/api/teacher/classes/${encodeURIComponent(key)}/report`);
export const fetchSessions = (key: string) => authed<{ sessions: SessionInfo[] }>(cls(key));
export const fetchRoster = (key: string, date: string) => authed<{ date: string; roster: RosterEntry[] }>(`${cls(key)}/${date}`);
export const saveRoster = (key: string, date: string, statuses: Record<number, Status>) =>
  authed<{ date: string; roster: RosterEntry[]; sessions: SessionInfo[] }>(`${cls(key)}/${date}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ statuses }),
  });

// ---- university records: fees, exams, assignments, notices, grievances, placement ----

export interface FeeTotals {
  total: number;
  scholarship: number;
  net: number;
  paid: number;
  balance: number;
}

export interface Fees {
  session: string;
  plan: string;
  lastDate: string;
  residence: string;
  scholarship: { name: string; amount: number } | null;
  totals: FeeTotals;
  heads: { head: string; due: number; scholarship: number; paid: number; balance: number }[];
  instalments: { name: string; due: string; amount: number; paid: number; balance: number; status: 'paid' | 'part-paid' | 'due' | 'overdue' }[];
  receipts: { no: string; date: string; amount: number; session: string; remarks: string }[];
  transactions: { status: 'SUCCESS' | 'FAILED' | 'NOT COMPLETED'; ref: string; date: string; time: string; amount: number; type: string; bankRef: string | null }[];
}

export interface MarkPart {
  key: string;
  label: string;
  max: number;
}

export interface ExamSlot {
  code: string;
  name: string;
  exam: string;
  date: string;
  shift: string;
  room: string;
  seat: string | null;
}

export interface SemResult {
  sem: number;
  session: string;
  sgpa: number;
  credits: number;
  backs: number;
  status: string;
  subjects: { code: string; name: string; credits: number; grade: string; points: number; back: boolean; clearedIn: string | null }[];
}

export interface Exams {
  semester: number;
  current: { code: string; name: string; faculty: string; parts: MarkPart[]; marks: Record<string, number | null> }[];
  results: SemResult[];
  cgpa: number;
  activeBacklogs: number;
  schedule: ExamSlot[];
  backPapers: { sem: number; code: string; name: string; failedIn: string; clearedIn: string | null }[];
}

export type WorkType = 'assignment' | 'quiz' | 'class-test' | 'tutorial' | 'material';
export type WorkStatus = 'pending' | 'submitted' | 'accepted' | 'rejected' | 'missed' | 'material';

export interface Assignment {
  id: number;
  key: string;
  type: WorkType;
  title: string;
  brief: string;
  due: string | null;
  maxMarks: number | null;
  byName: string;
  createdAt: string;
  subject: string;
}

export interface StudentAssignment extends Assignment {
  status: WorkStatus;
  submission: { answer: string; at: string; status: WorkStatus; marks?: number | null; remark?: string | null } | null;
  canSubmit: boolean;
}

export interface WorkCounts {
  todo: number;
  submitted: number;
  accepted: number;
  actionNeeded: number;
  missed: number;
}

export type Audience = 'all' | 'students' | 'teachers';

export interface Notice {
  id: number;
  no: number;
  title: string;
  body: string;
  byName: string;
  audience: Audience;
  from: string;
  to: string | null;
  mine: boolean;
  canDelete: boolean;
}

export interface Notices {
  notices: Notice[];
  events: { date: string; title: string; place: string }[];
  holidays: { from: string; to: string | null; name: string; past: boolean }[];
  canPost: boolean;
  audiences: Audience[];
}

export type GrievanceStatus = 'open' | 'in-progress' | 'resolved';

export interface Grievance {
  id: number;
  no: string;
  category: string;
  subject: string;
  description: string;
  location: string;
  date: string;
  status: GrievanceStatus;
  replies: { byName: string; at: string; text: string }[];
  student: { name: string; rollNo: string } | null;
}

export type AppStatus = 'applied' | 'shortlisted' | 'selected' | 'not-selected';

export interface Drive {
  id: number;
  company: string;
  role: string;
  kind: string;
  pay: string;
  location: string;
  minCgpa: number;
  maxBacklogs: number;
  from: string;
  lastDate: string;
  about: string;
  open: boolean;
}

export interface Standing {
  cgpa: number;
  activeBacklogs: number;
}

export interface StudentPlacement extends Standing {
  drives: (Drive & { eligible: boolean; why: string | null; application: { status: AppStatus; at: string } | null })[];
}

export interface StudentHome {
  details: StudentDetails;
  mentor: string | null;
  fees: FeeTotals & { lastDate: string };
  assignments: WorkCounts & { due: StudentAssignment[] };
  exams: Standing & { upcoming: ExamSlot[] };
  notices: Notice[];
  holidays: Notices['holidays'];
  events: Notices['events'];
  placement: { open: number; eligible: number; applied: number };
}

export const fetchHome = () => authed<StudentHome>('/api/student/home');
export const fetchFees = () => authed<Fees>('/api/student/fees');
export const payFees = (amount: number) => authed<Fees>('/api/student/fees/pay', json('POST', { amount }));
export const fetchExams = () => authed<Exams>('/api/student/exams');
export const fetchAssignments = () => authed<{ counts: WorkCounts; assignments: StudentAssignment[] }>('/api/student/assignments');
export const submitAssignment = (id: number, answer: string) =>
  authed<{ counts: WorkCounts; assignments: StudentAssignment[] }>(`/api/student/assignments/${id}/submit`, json('POST', { answer }));
export const fetchMyGrievances = () => authed<{ categories: string[]; grievances: Grievance[] }>('/api/student/grievances');
export const fileGrievance = (g: { category: string; subject: string; description: string; location: string }) =>
  authed<{ categories: string[]; grievances: Grievance[] }>('/api/student/grievances', json('POST', g));
export const fetchPlacement = () => authed<StudentPlacement>('/api/student/placement');
export const applyToDrive = (id: number) => authed<StudentPlacement>(`/api/student/placement/${id}/apply`, { method: 'POST' });

export const fetchNotices = () => authed<Notices>('/api/notices');
export const postNotice = (n: { title: string; body: string; audience: Audience; to: string | null }) => authed<Notices>('/api/notices', json('POST', n));
export const deleteNotice = (id: number) => authed<Notices>(`/api/notices/${id}`, { method: 'DELETE' });

// teacher

export interface TeacherProfile {
  user: { id: number; name: string; rollNo: string };
  details: {
    employeeId: string;
    designation: string;
    department: string;
    qualification: string;
    experience: string;
    joined: string;
    cabin: string;
    officialEmail: string;
    mobile: string;
  };
  classes: TeacherClass[];
  mentees: { id: string; title: string; members: number }[];
  feedback: { rating: number; responses: number };
}

export interface MarksSheet {
  code: string;
  name: string;
  parts: (MarkPart & { editable: boolean })[];
  students: { userId: number; rollNo: string; name: string; marks: Record<string, number | null> }[];
}

export interface TeacherAssignment extends Assignment {
  counts: { submitted: number; accepted: number; rejected: number; notSubmitted: number };
}

export interface TeacherAssignments {
  subjects: { code: string; name: string }[];
  assignments: TeacherAssignment[];
}

export interface AssignmentRoster {
  assignment: Assignment;
  students: { userId: number; rollNo: string; name: string; status: WorkStatus; answer: string | null; at: string | null; marks: number | null; remark: string | null }[];
}

const enc = encodeURIComponent;
export const fetchTeacherProfile = () => authed<TeacherProfile>('/api/teacher/profile');
export const fetchMarksSheet = (key: string) => authed<MarksSheet>(`/api/teacher/marks/${enc(key)}`);
export const saveMarks = (key: string, marks: Record<number, Record<string, number | null>>) => authed<MarksSheet>(`/api/teacher/marks/${enc(key)}`, json('PUT', { marks }));
export const fetchTeacherAssignments = () => authed<TeacherAssignments>('/api/teacher/assignments');
export const createAssignment = (a: { key: string; type: WorkType; title: string; brief: string; due: string | null; maxMarks: number | null }) =>
  authed<TeacherAssignments>('/api/teacher/assignments', json('POST', a));
export const deleteAssignment = (id: number) => authed<TeacherAssignments>(`/api/teacher/assignments/${id}`, { method: 'DELETE' });
export const fetchAssignmentRoster = (id: number) => authed<AssignmentRoster>(`/api/teacher/assignments/${id}`);
export const reviewSubmission = (id: number, userId: number, r: { status: 'accepted' | 'rejected'; marks?: number; remark: string }) =>
  authed<AssignmentRoster>(`/api/teacher/assignments/${id}/review/${userId}`, json('PUT', r));

// admin

export interface AdminFees {
  session: string;
  lastDate: string;
  totals: FeeTotals;
  defaulters: number;
  students: (FeeTotals & { userId: number; rollNo: string; name: string; residence: string; scholarshipName: string | null })[];
}

export type RankedStudent = Standing & { userId: number; rollNo: string; name: string };

export interface AdminExams {
  schedule: ExamSlot[];
  subjects: { code: string; name: string; teacher: string; parts: (MarkPart & { entered: number; average: number | null; highest: number | null })[] }[];
  results: { averageCgpa: number | null; withBacklogs: number; toppers: RankedStudent[]; backlogs: RankedStudent[] };
}

export interface AdminPlacement {
  statuses: AppStatus[];
  drives: (Drive & { applicants: (RankedStudent & { driveId: number; at: string; status: AppStatus })[] })[];
}

export const fetchAdminFees = () => authed<AdminFees>('/api/admin/fees');
export const fetchAdminExams = () => authed<AdminExams>('/api/admin/exams');
export const fetchAllGrievances = () => authed<{ statuses: GrievanceStatus[]; grievances: Grievance[] }>('/api/admin/grievances');
export const updateGrievance = (id: number, u: { status: GrievanceStatus; reply: string }) =>
  authed<{ statuses: GrievanceStatus[]; grievances: Grievance[] }>(`/api/admin/grievances/${id}`, json('PUT', u));
export const fetchAdminPlacement = () => authed<AdminPlacement>('/api/admin/placement');
export const createDrive = (d: Record<string, string | number>) => authed<AdminPlacement>('/api/admin/placement', json('POST', d));
export const setApplicationStatus = (driveId: number, userId: number, status: AppStatus) =>
  authed<AdminPlacement>(`/api/admin/placement/${driveId}/applicants/${userId}`, json('PUT', { status }));

// "Remember me" keeps the token across restarts; otherwise it dies with the tab/window.
const KEY = 'metaverse.token';
export const session = {
  load: () => localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY),
  save: (token: string, remember: boolean) => (remember ? localStorage : sessionStorage).setItem(KEY, token),
  clear: () => {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  },
};

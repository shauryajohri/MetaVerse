// Academic records: student profiles, classes, PBL groups, the timetable and attendance, read from the store.
//
// Attendance has two sources:
//   - marks saved by teachers (db.marks), and
//   - generated demo history for sessions up to DEMO_UNTIL,
// so sessions after DEMO_UNTIL stay "pending" until a teacher marks them.
// Every record carries `source` so rows imported from the GEHU ERP later can sit alongside.

import { db, save } from './store.js';
import { findById, usersByRole } from './users.js';

export const THRESHOLD = 75; // % attendance required

const TERM_START = '2026-07-20';
const DEMO_UNTIL = '2026-09-18'; // last day of generated demo history
const PBL_RATE = 0.88;
const PBL_ROLES = ['Team Lead', 'Frontend', 'Backend', 'ML & Testing'];

// The weekly grid. Days: 0=Sun … 6=Sat; a slot's `period` is an index into PERIODS.
const DAYS = [1, 2, 3, 4, 5, 6];
const DAY_NAME = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [
  { start: '09:00', end: '09:55' },
  { start: '09:55', end: '10:50' },
  { start: '11:10', end: '12:05' },
  { start: '12:05', end: '13:00' },
  { start: '14:00', end: '14:55' },
  { start: '14:55', end: '15:50' },
  { start: '15:50', end: '16:45' },
];

// ---- demo generator -----------------------------------------------------------

export function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  // murmur3 finaliser — FNV alone clusters on strings that differ only at the end
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const iso = (d) => d.toISOString().slice(0, 10);

/** Local calendar date (the server's timezone), not UTC. */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Dates the class met on, from term start up to and including today. */
function sessionDates(c) {
  const out = [];
  const end = today();
  for (let d = new Date(`${TERM_START}T00:00:00Z`); iso(d) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = iso(d);
    // the weekly pattern in force on that date; a session somebody marked always counts
    const days = c.schedule.findLast((s) => s.from <= date)?.days;
    if (days?.includes(d.getUTCDay()) || db.marks[c.key]?.[date]) out.push(date);
  }
  return out;
}

/** A student's record for one session, or null if nobody has marked it yet. */
function recordFor(userId, key, date, rate) {
  const saved = db.marks[key]?.[date]?.statuses[userId];
  if (saved) return { date, status: saved, source: 'metaverse' };
  if (date > DEMO_UNTIL) return null;
  return { date, status: hash(`${userId}:${key}:${date}`) < rate ? 'present' : 'absent', source: 'metaverse' };
}

export function summarise(records) {
  const held = records.length;
  const attended = records.filter((r) => r.status === 'present').length;
  const t = THRESHOLD / 100;
  return {
    held,
    attended,
    percent: held ? Math.round((attended / held) * 1000) / 10 : 100,
    canMiss: Math.max(0, Math.floor(attended / t - held)), // classes you can skip and stay ≥ threshold
    mustAttend: Math.max(0, Math.ceil((t * held - attended) / (1 - t))), // consecutive classes needed to reach it
  };
}

// ---- lookups --------------------------------------------------------------------

const students = () => usersByRole('student');
const findGroup = (id) => db.pblGroups.find((g) => g.id === id);
const findSubject = (code) => db.subjects.find((s) => s.code === code);
const pblKey = (groupId) => `PBL-${groupId}`;

export const facultyName = (s) => (s.teacherId ? findById(s.teacherId)?.name : s.faculty) ?? 'Unassigned';
export const mentorName = (g) => (g.mentorId ? findById(g.mentorId)?.name : g.mentorName) ?? 'Unassigned';

/** Anything a teacher takes attendance for: a subject or a PBL group. */
function classByKey(key) {
  const s = findSubject(key);
  if (s) {
    return {
      key,
      kind: 'subject',
      label: s.code,
      title: s.name,
      subtitle: `${s.code} · CSE ${s.section}`,
      teacherId: s.teacherId,
      teacher: facultyName(s),
      room: s.room ?? 'LT-201',
      schedule: s.schedule,
      rate: s.rate,
      roster: students().map((u) => u.id),
    };
  }
  const g = key.startsWith('PBL-') && findGroup(key.slice(4));
  if (g) {
    return {
      key,
      kind: 'pbl',
      label: `PBL ${g.id}`,
      title: g.project.title,
      subtitle: `PBL group ${g.id}`,
      teacherId: g.mentorId,
      teacher: mentorName(g),
      room: g.room ?? 'PBL Lab',
      schedule: g.schedule,
      rate: PBL_RATE,
      roster: g.memberIds,
    };
  }
  return null;
}

const allClassKeys = () => [...db.subjects.map((s) => s.code), ...db.pblGroups.map((g) => pblKey(g.id))];
const recordsFor = (userId, c) => sessionDates(c).map((d) => recordFor(userId, c.key, d, c.rate)).filter(Boolean);
const pendingSessions = (c) => sessionDates(c).filter((d) => d > DEMO_UNTIL && !db.marks[c.key]?.[d]).length;

// ---- timetable ------------------------------------------------------------------
//
// db.timetable is the weekly grid: slots of { id, key, day, period, room }.
// Each class also keeps `schedule`, the history of which weekdays it has met on, so
// moving a class changes its sessions from that day on and leaves earlier attendance alone.

const slotsOf = (key) => db.timetable.filter((s) => s.key === key);
const weekdays = (key) => [...new Set(slotsOf(key).map((s) => s.day))].sort((a, b) => a - b);
const slotName = (s) => `${DAY_NAME[s.day]} period ${s.period + 1}`;
const canSchedule = (user, c) => user.role === 'admin' || (user.role === 'teacher' && c.teacherId === user.id);

/** The slot that would put this class's teacher, or one of its students, in two places at once. */
function clash(c, day, period, ignoreId) {
  return db.timetable.find((s) => {
    if (s.id === ignoreId || s.day !== day || s.period !== period) return false;
    const o = classByKey(s.key);
    return o && ((c.teacherId && o.teacherId === c.teacherId) || o.roster.some((id) => c.roster.includes(id)));
  });
}

// First run, or a data file from before timetables: give each class a period on every weekday it meets.
if (!db.timetable) {
  db.timetable = [];
  for (const item of [...db.subjects, ...db.pblGroups]) {
    const days = item.days ?? [item.day];
    item.schedule = [{ from: TERM_START, days }];
    delete item.days;
    delete item.day;
    const c = classByKey(item.code ?? pblKey(item.id));
    for (const day of days) {
      const period = PERIODS.findIndex((_, p) => !clash(c, day, p));
      if (period >= 0) db.timetable.push({ id: db.nextId++, key: c.key, day, period, room: c.room });
    }
  }
  db.version = 2;
  save();
}

/** After a class's slots change, record its new weekly pattern as starting today. */
function syncSchedule(key) {
  const { schedule } = classByKey(key);
  const days = weekdays(key);
  const last = schedule.at(-1);
  if (String(last.days) === String(days)) return;
  if (last.from === today()) last.days = days;
  else schedule.push({ from: today(), days });
  // changed and changed back on the same day: nothing to remember
  if (String(schedule.at(-2)?.days) === String(days)) schedule.pop();
}

/**
 * The timetable as one user sees it: students get their own classes, teachers the section's
 * subjects plus the PBL groups they mentor, admins everything.
 */
export function getTimetable(user) {
  const teaches = (c) => c.teacherId === user.id;
  const sees = (c) => (user.role === 'admin' ? true : user.role === 'teacher' ? c.kind === 'subject' || teaches(c) : c.roster.includes(user.id));
  const view = ({ key, kind, label, title, teacher }) => ({ key, kind, label, title, teacher });
  return {
    days: DAYS,
    periods: PERIODS,
    slots: db.timetable.flatMap((s) => {
      const c = classByKey(s.key);
      return c && sees(c) ? [{ ...s, ...view(c), mine: user.role === 'student' || teaches(c), editable: canSchedule(user, c) }] : [];
    }),
    // what this user may put on the grid; `room` is where the class usually meets
    classes: allClassKeys()
      .map(classByKey)
      .filter((c) => canSchedule(user, c))
      .map((c) => ({ ...view(c), room: slotsOf(c.key).at(-1)?.room ?? c.room })),
  };
}

/** Add a slot (id null) or change an existing one. Returns an error message, or null once saved. */
export function putSlot(user, id, { key, day, period, room }) {
  const old = id === null ? null : db.timetable.find((s) => s.id === id);
  if (id !== null && !old) return 'That class is no longer on the timetable.';
  const c = classByKey(key);
  if (!c) return 'Pick a class.';
  if (!canSchedule(user, c) || (old && !canSchedule(user, classByKey(old.key)))) return 'You can only schedule classes you teach.';
  if (!DAYS.includes(day) || !PERIODS[period]) return 'Pick a day and period on the timetable.';

  const hit = clash(c, day, period, id);
  if (hit) {
    const o = classByKey(hit.key);
    if (o.key === key) return `${c.label} is already in ${slotName(hit)}.`;
    const why = c.teacherId && o.teacherId === c.teacherId ? `${c.teacher} teaches both` : 'the same students attend both';
    return `${slotName(hit)} is taken by ${o.label} — ${why}.`;
  }

  const oldKey = old?.key;
  if (old) Object.assign(old, { key, day, period, room });
  else db.timetable.push({ id: db.nextId++, key, day, period, room });
  syncSchedule(key);
  if (oldKey && oldKey !== key) syncSchedule(oldKey);
  save();
  return null;
}

/** Take a slot off the grid. Returns an error message, or null once done. */
export function removeSlot(user, id) {
  const i = db.timetable.findIndex((s) => s.id === id);
  const c = i >= 0 && classByKey(db.timetable[i].key);
  if (!c) return 'That class is no longer on the timetable.';
  if (!canSchedule(user, c)) return 'You can only change classes you teach.';
  db.timetable.splice(i, 1);
  syncSchedule(c.key);
  save();
  return null;
}

// ---- student queries ------------------------------------------------------------

export const getStudent = (userId) => findById(userId)?.profile ?? null;

export function getAttendance(userId) {
  const list = db.subjects.map((s) => {
    const records = recordsFor(userId, classByKey(s.code));
    return { code: s.code, name: s.name, faculty: facultyName(s), ...summarise(records), records };
  });
  return { threshold: THRESHOLD, overall: summarise(list.flatMap((s) => s.records)), subjects: list };
}

export function getPbl(userId) {
  const g = findGroup(getStudent(userId)?.pblGroup);
  if (!g) return null;
  const topics = ['Stand-up & task review', 'Design walkthrough', 'Code review', 'Mentor feedback', 'Demo & planning'];
  const sessions = sessionDates(classByKey(pblKey(g.id)))
    .map((d, i) => {
      const r = recordFor(userId, pblKey(g.id), d, PBL_RATE);
      return r && { ...r, topic: topics[i % topics.length] };
    })
    .filter(Boolean);
  return {
    id: g.id,
    mentor: { name: mentorName(g), department: 'CSE' },
    project: g.project,
    milestones: g.milestones,
    members: g.memberIds.map((id, i) => {
      const u = findById(id);
      return { name: u.name, rollNo: u.rollNo, role: PBL_ROLES[i] ?? 'Member', you: id === userId };
    }),
    attendance: { threshold: THRESHOLD, ...summarise(sessions), sessions },
  };
}

// ---- teacher queries -----------------------------------------------------------

/** Classes this teacher takes attendance for, with how many sessions still need marking. */
export function getTeacherClasses(teacherId) {
  return allClassKeys()
    .map(classByKey)
    .filter((c) => c.teacherId === teacherId)
    .map((c) => ({ key: c.key, kind: c.kind, title: c.title, subtitle: c.subtitle, students: c.roster.length, pending: pendingSessions(c) }));
}

/** Returns the class if this teacher may mark it, else null. */
export function teacherClass(teacherId, key) {
  const c = classByKey(key);
  return c && c.teacherId === teacherId ? c : null;
}

/** Recent scheduled sessions, newest first, with whether each has been marked. */
export function getSessions(c) {
  return sessionDates(c)
    .reverse()
    .slice(0, 14)
    .map((date) => {
      const m = db.marks[c.key]?.[date];
      return { date, state: m ? 'marked' : date > DEMO_UNTIL ? 'pending' : 'demo', markedAt: m?.at ?? null };
    });
}

export const isSessionDate = (c, date) => sessionDates(c).includes(date);

/** Roster for one session: each student's mark for that date plus their running percentage. */
export function getRoster(c, date) {
  return c.roster.map((id) => {
    const u = findById(id);
    const rec = recordFor(id, c.key, date, c.rate);
    return { userId: id, rollNo: u.rollNo, name: u.name, status: rec?.status ?? null, percent: summarise(recordsFor(id, c)).percent };
  });
}

/** Every student's running attendance in one class, lowest first. */
export function getClassReport(c) {
  return c.roster
    .map((id) => {
      const u = findById(id);
      const records = recordsFor(id, c);
      return { userId: id, rollNo: u.rollNo, name: u.name, ...summarise(records), records: records.slice(-12) };
    })
    .sort((a, b) => a.percent - b.percent);
}

export function saveSession(c, date, statuses, teacherId) {
  db.marks[c.key] ??= {};
  db.marks[c.key][date] = { by: teacherId, at: new Date().toISOString(), statuses };
  save();
}

// ---- admin queries ---------------------------------------------------------------

/** Per-student overall attendance plus the subjects they're short in. */
export function getStudentStandings() {
  return students().map((u) => {
    const a = getAttendance(u.id);
    const pbl = getPbl(u.id);
    return {
      userId: u.id,
      rollNo: u.rollNo,
      name: u.name,
      section: u.profile?.section ?? '—',
      pblGroup: u.profile?.pblGroup ?? null,
      overall: a.overall.percent,
      pbl: pbl?.attendance.percent ?? null,
      short: a.subjects.filter((s) => s.percent < THRESHOLD).map((s) => ({ code: s.code, name: s.name, percent: s.percent, mustAttend: s.mustAttend })),
    };
  });
}

export function getOverview() {
  const standings = getStudentStandings();
  const teachers = usersByRole('teacher');
  const classes = allClassKeys().map(classByKey);
  const pendingByTeacher = teachers
    .map((t) => ({ userId: t.id, name: t.name, pending: classes.filter((c) => c.teacherId === t.id).reduce((n, c) => n + pendingSessions(c), 0) }))
    .filter((t) => t.pending > 0)
    .sort((a, b) => b.pending - a.pending);
  const avg = standings.length ? Math.round((standings.reduce((n, s) => n + s.overall, 0) / standings.length) * 10) / 10 : 0;
  return {
    threshold: THRESHOLD,
    counts: { students: standings.length, teachers: teachers.length, subjects: db.subjects.length, pblGroups: db.pblGroups.length },
    averageAttendance: avg,
    belowThreshold: standings.filter((s) => s.overall < THRESHOLD).length,
    withShortSubjects: standings.filter((s) => s.short.length).length,
    unassigned: db.subjects.filter((s) => !s.teacherId).length + db.pblGroups.filter((g) => !g.mentorId).length,
    pendingByTeacher,
  };
}

export function getClassesAdmin() {
  return {
    subjects: db.subjects.map((s) => ({ code: s.code, name: s.name, section: s.section, days: weekdays(s.code), teacherId: s.teacherId, faculty: facultyName(s), pending: pendingSessions(classByKey(s.code)) })),
    pblGroups: db.pblGroups.map((g) => ({
      id: g.id,
      title: g.project.title,
      mentorId: g.mentorId,
      mentor: mentorName(g),
      members: g.memberIds.map((id) => findById(id)?.name).filter(Boolean),
      pending: pendingSessions(classByKey(pblKey(g.id))),
    })),
  };
}

/** Why this teacher can't take the class — they already teach another one in the same period — or null. */
export function teacherClash(kind, id, teacherId) {
  const key = kind === 'subject' ? id : pblKey(id);
  for (const s of teacherId === null ? [] : slotsOf(key)) {
    const hit = db.timetable.find((o) => o.key !== key && o.day === s.day && o.period === s.period && classByKey(o.key)?.teacherId === teacherId);
    if (hit) return `${findById(teacherId).name} already teaches ${classByKey(hit.key).label} in ${slotName(s)}. Move one of them on the timetable first.`;
  }
  return null;
}

/** Assign (or clear, with null) the teacher account for a subject or PBL group. */
export function assignTeacher(kind, id, teacherId) {
  const item = kind === 'subject' ? findSubject(id) : findGroup(id);
  if (!item) return false;
  if (kind === 'subject') item.teacherId = teacherId;
  else item.mentorId = teacherId;
  save();
  return true;
}

export const teachingLoad = (teacherId) => allClassKeys().map(classByKey).filter((c) => c.teacherId === teacherId).length;

// University-portal records — personal details, fees, exams, assignments, notices, grievances and
// placement drives — laid out like the GEHU student ERP so real records can be imported later.
// Every value here is made up.
//
// Two kinds of data:
//   - derived: personal details, the fee structure, past results and demo marks are computed from
//     the roll number, so every student (including ones the admin adds later) gets a steady record;
//   - stored: anything somebody does (payments, marks a teacher enters, submissions, notices,
//     grievances, applications) lives in db and wins over the derived value.

import { db, save } from './store.js';
import { findById, usersByRole } from './users.js';
import { facultyName, getPbl, getTeacherClasses, hash, mentorName, today } from './academics.js';

const pick = (list, seed) => list[Math.floor(hash(seed) * list.length)];
const round100 = (n) => Math.round(n / 100) * 100;
const sum = (list, f = (x) => x) => list.reduce((n, x) => n + f(x), 0);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const students = () => usersByRole('student');
const digits = (rollNo) => String(rollNo).replace(/\D/g, '').padStart(5, '0');
const seqOf = (u) => Number(digits(u.rollNo).slice(-3)) || 1; // class roll number
const now = () => new Date().toISOString();

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---- personal details -------------------------------------------------------------

const FATHERS = ['Rajesh', 'Sunil', 'Anil', 'Manoj', 'Rakesh', 'Vinod', 'Sanjay', 'Pradeep', 'Mahesh', 'Dinesh'];
const MOTHERS = ['Sunita', 'Anita', 'Meena', 'Rekha', 'Kavita', 'Seema', 'Neelam', 'Geeta', 'Usha', 'Kamla'];
const STREETS = ['Rajpur Road', 'Clement Town', 'Prem Nagar', 'Ballupur', 'Dalanwala', 'Sahastradhara Road', 'Patel Nagar', 'Vasant Vihar'];
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O+', 'B+'];
const HOSTELS = ['Kailash Hostel', 'Nanda Devi Hostel', 'Trishul Hostel'];

// "Demo Student" has no real surname to hand down to dummy parents
const surname = (name) => name.split(' ').slice(1).join(' ').replace(/^(Student|Teacher|Admin)$/, 'Sharma') || 'Sharma';
/** Phone numbers use the well-known dummy prefix 98765 so they can't be mistaken for real ones. */
const dummyPhone = (prefix, rollNo) => `+91 ${prefix} ${digits(rollNo).slice(-5)}`;
const isHosteller = (u) => hash(`hostel:${u.rollNo}`) < 0.45;

export function studentDetails(u) {
  const r = u.rollNo;
  const seq = seqOf(u);
  const last = surname(u.name);
  const first = u.name.split(' ')[0];
  const hostel = isHosteller(u);
  const hostelName = pick(HOSTELS, `hn:${r}`);
  const home = `${1 + Math.floor(hash(`house:${r}`) * 240)}, ${pick(STREETS, `street:${r}`)}, Dehradun, Uttarakhand 248001`;
  return {
    studentId: `23CSE${digits(r).slice(-4)}`,
    enrollmentNo: `EN-2023-${digits(r).slice(-4)}`,
    classRollNo: seq,
    abcId: String(100000000000 + Math.floor(hash(`abc:${r}`) * 899999999999)),
    dob: addDays('2004-09-01', Math.floor(hash(`dob:${r}`) * 540)),
    bloodGroup: pick(BLOOD, `blood:${r}`),
    nationality: 'Indian',
    admissionDate: '2023-08-07',
    courseType: 'UG',
    studentType: 'Regular',
    status: 'Active',
    hostel,
    residence: hostel ? `${hostelName}, Room ${100 + Math.floor(hash(`room:${r}`) * 220)}` : `Day scholar · Bus route ${1 + Math.floor(hash(`bus:${r}`) * 12)}`,
    classCoordinator: 'Dr. Meenakshi Joshi',
    hod: 'Prof. Rakesh Kumar Singh',
    mobile: dummyPhone('98765', r),
    personalEmail: `${first}.${last}${seq}@example.com`.toLowerCase().replace(/\s+/g, ''),
    officialEmail: u.profile?.email ?? '—',
    fatherName: `${pick(FATHERS, `f:${r}`)} ${last}`,
    motherName: `${pick(MOTHERS, `m:${r}`)} ${last}`,
    parentMobile: dummyPhone('98764', r),
    permanentAddress: home,
    currentAddress: hostel ? `${hostelName}, GEHU campus, Clement Town, Dehradun 248002` : home,
  };
}

export function teacherDetails(u) {
  const r = u.rollNo;
  const [first, ...rest] = u.name.split(' ');
  return {
    employeeId: r,
    designation: pick(['Assistant Professor', 'Assistant Professor', 'Associate Professor'], `des:${r}`),
    department: 'Computer Science & Engineering',
    qualification: pick(['M.Tech (CSE)', 'M.Tech (CSE), Ph.D. pursuing', 'Ph.D. (Computer Science)'], `q:${r}`),
    experience: `${3 + Math.floor(hash(`exp:${r}`) * 12)} years`,
    joined: addDays('2016-07-01', Math.floor(hash(`join:${r}`) * 2500)),
    cabin: `Block B, Room ${201 + Math.floor(hash(`cabin:${r}`) * 30)}`,
    officialEmail: `${first}.${rest.join('') || 'faculty'}@gehu.ac.in`.toLowerCase(),
    mobile: dummyPhone('98763', r),
  };
}

// ---- fees -----------------------------------------------------------------------

export const FEE_SESSION = '2026-27';
const TUITION = 214000;
const COURSE_HEADS = [
  ['Tuition Fee', TUITION],
  ['Examination Fee', 9000],
  ['Library Fee', 7000],
  ['Student Welfare Fee', 1500],
  ['Sports Fee', 1000],
  ['Insurance Cover', 1000],
  ['Online Services', 1000],
];
const INSTALMENTS = [
  ['1st instalment', '2026-07-31', 0.6],
  ['2nd instalment', '2026-12-31', 0.4],
];
const LAST_DATE = INSTALMENTS.at(-1)[1];

/** The year's dues and what was paid before METAVERSE existed — all derived from the roll number. */
function feePlan(u) {
  const r = u.rollNo;
  const seq = seqOf(u);
  const heads = [...COURSE_HEADS, isHosteller(u) ? ['Hostel & Mess Fee', 125000] : ['Transport Fee', 33000]];
  const h = hash(`sch:${r}`);
  const scholarship =
    h < 0.2
      ? { name: 'Merit scholarship · 50% of tuition', amount: TUITION / 2 }
      : h < 0.45
        ? { name: 'Merit scholarship · 25% of tuition', amount: TUITION / 4 }
        : h < 0.55
          ? { name: 'Sports quota concession', amount: 15000 }
          : null;
  const total = sum(heads, ([, due]) => due);
  const net = total - (scholarship?.amount ?? 0);

  // most paid in full, some still owe part of the 2nd instalment, a few only paid the 1st.
  // The demo account always owes a little, so the Fees page has something to pay.
  const p = r === '2301001' ? 0.7 : hash(`paid:${r}`);
  const first = round100(net * INSTALMENTS[0][2]);
  const paid = p < 0.55 ? net : p < 0.85 ? net - round100(net * (0.04 + 0.12 * hash(`due:${r}`))) : first;
  const payments = [{ date: '2026-07-24', amount: first, session: FEE_SESSION }];
  if (paid > first) payments.push({ date: addDays('2026-11-08', Math.floor(hash(`d2:${r}`) * 20)), amount: paid - first, session: FEE_SESSION });
  // earlier sessions, paid in full
  for (const y of [2025, 2024, 2023]) {
    payments.push({ date: `${y}-07-${String(18 + Math.floor(hash(`py:${r}:${y}`) * 10)).padStart(2, '0')}`, amount: round100(net * (0.9 + 0.06 * (y - 2023))), session: `${y}-${String(y + 1).slice(2)}` });
  }
  return { seq, heads, scholarship, total, net, payments };
}

const ymd = (iso) => iso.slice(2, 10).replace(/-/g, '');

export function getFees(u) {
  const plan = feePlan(u);
  const extra = db.feePayments[u.id] ?? [];
  const payments = [...plan.payments, ...extra.map((x) => ({ ...x, session: FEE_SESSION, demo: true }))].sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? '').localeCompare(a.at ?? ''));
  const paid = sum(payments.filter((x) => x.session === FEE_SESSION), (x) => x.amount);

  // payments clear the small heads first and tuition last, as the accounts office does
  let left = paid;
  const rows = plan.heads.map(([head, due]) => ({ head, due, scholarship: head === 'Tuition Fee' ? (plan.scholarship?.amount ?? 0) : 0, paid: 0, balance: 0 }));
  for (const row of [...rows.slice(1), rows[0]]) {
    row.paid = Math.min(row.due - row.scholarship, left);
    row.balance = row.due - row.scholarship - row.paid;
    left -= row.paid;
  }

  let toAllocate = paid;
  let allotted = 0;
  const instalments = INSTALMENTS.map(([name, due, share], i) => {
    const amount = i === INSTALMENTS.length - 1 ? plan.net - allotted : round100(plan.net * share);
    allotted += amount;
    const got = Math.min(amount, toAllocate);
    toAllocate -= got;
    return { name, due, amount, paid: got, balance: amount - got, status: got >= amount ? 'paid' : got > 0 ? 'part-paid' : due < today() ? 'overdue' : 'due' };
  });

  const receipts = payments.map((x, i) => ({
    no: `R${ymd(x.date)}${String(plan.seq).padStart(3, '0')}${x.demo ? `-${payments.length - i}` : ''}`,
    date: x.date,
    amount: x.amount,
    session: x.session,
    remarks: x.demo ? 'Paid online in METAVERSE (demo)' : x.session === '2023-24' && x.date.startsWith('2023') ? 'Admission & 1st year academic fee' : `Academic fee ${x.session}`,
  }));

  const transactions = [];
  for (const [i, x] of payments.entries()) {
    const ref = `MVTXN${ymd(x.date)}${String(plan.seq).padStart(3, '0')}${i}`;
    const time = x.at ? x.at.slice(11, 16) : `${10 + Math.floor(hash(`t:${ref}`) * 8)}:${String(Math.floor(hash(`m:${ref}`) * 60)).padStart(2, '0')}`;
    transactions.push({ status: 'SUCCESS', ref, date: x.date, time, amount: x.amount, type: 'Course fee', bankRef: String(600000000000 + Math.floor(hash(`b:${ref}`) * 99999999999)) });
    // the odd failed or abandoned attempt before a payment went through
    const f = hash(`fail:${ref}`);
    if (!x.demo && f < 0.3) transactions.push({ status: f < 0.15 ? 'FAILED' : 'NOT COMPLETED', ref: `${ref}F`, date: x.date, time: '09:58', amount: x.amount, type: 'Course fee', bankRef: null });
  }

  return {
    session: FEE_SESSION,
    plan: 'Yearly',
    lastDate: LAST_DATE,
    residence: isHosteller(u) ? 'Hosteller' : 'Day scholar',
    scholarship: plan.scholarship,
    totals: { total: plan.total, scholarship: plan.scholarship?.amount ?? 0, net: plan.net, paid, balance: plan.net - paid },
    heads: rows,
    instalments,
    receipts,
    transactions,
  };
}

/** Demo payment: records a successful online payment. Returns an error message, or null. */
export function payFees(u, amount) {
  const { totals } = getFees(u);
  if (!Number.isInteger(amount) || amount < 1) return 'Enter an amount in whole rupees.';
  if (amount > totals.balance) return `You only owe ₹${totals.balance.toLocaleString('en-IN')}.`;
  (db.feePayments[u.id] ??= []).push({ date: today(), at: now(), amount });
  save();
  return null;
}

// ---- exams ----------------------------------------------------------------------

const THEORY = [
  { key: 'internal', label: 'Sessional', max: 25 },
  { key: 'mid', label: 'Mid-term', max: 50 },
  { key: 'external', label: 'End-term', max: 100 },
];
const LAB = [
  { key: 'internal', label: 'Lab record & viva', max: 50 },
  { key: 'external', label: 'End-term practical', max: 50 },
];
const RELEASED = ['internal', 'mid']; // the end-term hasn't been held yet
/** Parts a teacher enters; the end-term comes from the exam cell. */
export const TEACHER_PARTS = ['internal', 'mid'];

const isLab = (s) => /lab/i.test(s.name);
export const schemeOf = (s) => (isLab(s) ? LAB : THEORY);
const ability = (u) => 0.48 + 0.47 * hash(`ability:${u.rollNo}`); // 0.48–0.95, steady per student

function demoMark(u, code, part) {
  const f = clamp(ability(u) + 0.3 * (hash(`${u.rollNo}:${code}:${part.key}`) - 0.5), 0.12, 0.98);
  return Math.round(part.max * f);
}

export function marksOf(u, s) {
  const saved = db.examMarks[s.code]?.[u.id] ?? {};
  return Object.fromEntries(schemeOf(s).map((p) => [p.key, p.key in saved ? saved[p.key] : RELEASED.includes(p.key) ? demoMark(u, s.code, p) : null]));
}

const PAST = {
  1: [['TMA101', 'Engineering Mathematics-I', 4], ['TPH101', 'Engineering Physics', 4], ['TCS101', 'Programming for Problem Solving', 4], ['TEE101', 'Basic Electrical Engineering', 3], ['TME101', 'Engineering Graphics', 2], ['PCS151', 'Programming Lab', 2]],
  2: [['TMA201', 'Engineering Mathematics-II', 4], ['TCH201', 'Engineering Chemistry', 4], ['TCS201', 'Object Oriented Programming', 4], ['TEC201', 'Basic Electronics', 3], ['TEN201', 'Professional Communication', 2], ['PCS251', 'OOP Lab', 2]],
  3: [['TCS301', 'Data Structures', 4], ['TCS302', 'Discrete Mathematics', 4], ['TCS303', 'Digital Logic Design', 3], ['TCS304', 'Computer Organization', 4], ['TMA301', 'Probability & Statistics', 3], ['PCS351', 'Data Structures Lab', 2]],
  4: [['TCS401', 'Theory of Computation', 4], ['TCS402', 'Microprocessors', 3], ['TCS403', 'Software Engineering', 3], ['TCS404', 'Python Programming', 3], ['TCS405', 'Java Programming', 4], ['PCS451', 'Java Lab', 2]],
};
const EXAM_SESSION = { 1: 'Dec 2024', 2: 'Jun 2025', 3: 'Dec 2025', 4: 'Jun 2026' };
const BACK_SESSION = { 1: 'Jun 2025', 2: 'Dec 2025', 3: 'Jun 2026', 4: null }; // the next back-paper exam after each semester
const GRADES = [
  [90, 'O', 10],
  [80, 'A+', 9],
  [70, 'A', 8],
  [60, 'B+', 7],
  [50, 'B', 6],
  [40, 'C', 5],
  [0, 'F', 0],
];
const round2 = (n) => Math.round(n * 100) / 100;

function pastResults(u) {
  const a = ability(u);
  return Object.entries(PAST).map(([semKey, list]) => {
    const sem = Number(semKey);
    const subjects = list.map(([code, name, credits]) => {
      const score = clamp(Math.round(100 * (a + 0.3 * (hash(`${u.rollNo}:${code}`) - 0.5))), 18, 98);
      const [, grade, points] = GRADES.find(([min]) => score >= min);
      const back = points === 0;
      const clearedIn = back && BACK_SESSION[sem] && hash(`back:${u.rollNo}:${code}`) < 0.65 ? BACK_SESSION[sem] : null;
      return { code, name, credits, grade, points, back, clearedIn };
    });
    const credits = sum(subjects, (s) => s.credits);
    const backs = subjects.filter((s) => s.back);
    const active = backs.filter((s) => !s.clearedIn).length;
    return {
      sem,
      session: EXAM_SESSION[sem],
      sgpa: round2(sum(subjects, (s) => s.points * s.credits) / credits),
      credits,
      backs: backs.length,
      status: active ? 'Back paper' : backs.length ? 'Pass · back cleared' : 'Pass',
      subjects,
    };
  });
}

function standing(results) {
  const all = results.flatMap((r) => r.subjects);
  // a cleared back paper counts as a C (5 points)
  const points = sum(all, (s) => (s.back && s.clearedIn ? 5 : s.points) * s.credits);
  return { cgpa: round2(points / sum(all, (s) => s.credits)), activeBacklogs: all.filter((s) => s.back && !s.clearedIn).length };
}

export const academicStanding = (u) => standing(pastResults(u));

const THEORY_DATES = ['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23', '2026-12-26'];
const MID_DATES = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26'];

/** Exam timetable for the section; with a student, their room and seat. */
function examSchedule(u) {
  const seq = u ? seqOf(u) : null;
  const room = seq ? `Block C · Room ${301 + Math.floor((seq - 1) / 12)}` : 'Block C · Rooms 301–302';
  const theory = db.subjects.filter((s) => !isLab(s));
  const labs = db.subjects.filter(isLab);
  const row = (s, date, exam, shift, where) => ({ code: s.code, name: s.name, exam, date, shift, room: where, seat: seq ? `C-${String(seq).padStart(2, '0')}` : null });
  return [
    ...theory.map((s, i) => row(s, MID_DATES[i % MID_DATES.length], 'Mid-term', 'Shift 1 · 09:30 – 11:00', room)),
    ...labs.map((s, i) => row(s, addDays('2026-12-11', -i), 'End-term practical', 'Shift 2 · 13:30 – 16:30', s.room ?? 'CS Lab 2')),
    ...theory.map((s, i) => row(s, THEORY_DATES[i % THEORY_DATES.length], 'End-term theory', 'Shift 1 · 09:30 – 12:30', room)),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export function getExams(u) {
  const results = pastResults(u);
  const backPapers = results.flatMap((r) => r.subjects.filter((s) => s.back).map((s) => ({ sem: r.sem, code: s.code, name: s.name, failedIn: r.session, clearedIn: s.clearedIn })));
  return {
    semester: u.profile?.semester ?? 5,
    current: db.subjects.map((s) => ({ code: s.code, name: s.name, faculty: facultyName(s), parts: schemeOf(s), marks: marksOf(u, s) })),
    results,
    ...standing(results),
    schedule: examSchedule(u),
    backPapers,
  };
}

// ---- assignments ----------------------------------------------------------------

export const WORK_TYPES = ['assignment', 'quiz', 'class-test', 'tutorial', 'material'];

const WORK = {
  'CS-501': [
    ['assignment', 'Assignment 1 — Greedy vs dynamic programming', 'Solve the five problems on the sheet. For each, argue whether a greedy choice works and write the DP recurrence if not.', '2026-09-05', 20],
    ['quiz', 'Quiz 2 — Graph algorithms', 'Ten questions on BFS, DFS, Dijkstra and minimum spanning trees. Answer in one line each.', '2026-11-14', 10],
    ['assignment', 'Assignment 3 — NP-completeness reductions', 'Show that 3-SAT reduces to Clique and that Vertex Cover reduces to Set Cover. Draw the gadget for each.', '2026-12-15', 20],
  ],
  'CS-502': [
    ['assignment', 'ER diagram for a hospital system', 'Model patients, doctors, wards, appointments and bills. Mark keys, cardinalities and weak entities.', '2026-08-28', 20],
    ['class-test', 'Class test — SQL joins and subqueries', 'Written test on the university schema: eight queries using joins, GROUP BY and correlated subqueries.', '2026-10-30', 25],
    ['assignment', 'Normalisation up to BCNF', 'Take the library relation from the handout to 3NF and BCNF. Show every functional dependency you use.', '2026-12-12', 20],
    ['material', 'Lecture notes — Transactions and concurrency control', 'Notes for units 4 and 5: ACID, schedules, conflict serialisability, two-phase locking and timestamp ordering.', null, null],
  ],
  'CS-503': [
    ['assignment', 'Subnetting worksheet', 'Divide 172.16.0.0/16 for the six departments on the sheet with VLSM. Give network, broadcast and usable range for each.', '2026-09-12', 15],
    ['tutorial', 'Tutorial — TCP congestion control', 'Trace cwnd and ssthresh for the loss pattern given in class. Plot both against RTT.', '2026-11-21', 10],
  ],
  'CS-504': [
    ['assignment', 'CPU scheduling simulator', 'Write a program that runs FCFS, SJF, round robin and priority scheduling on the given process set and prints Gantt charts.', '2026-09-19', 20],
    ['quiz', 'Quiz — Deadlocks', 'Banker’s algorithm on two snapshots, plus five short questions on deadlock conditions.', '2026-11-07', 10],
    ['assignment', 'Page replacement analysis', 'Compare FIFO, LRU and Optimal for three reference strings and 3–5 frames. Comment on Belady’s anomaly.', '2026-12-18', 20],
  ],
  'CS-505': [
    ['assignment', 'Linear regression from scratch', 'Implement gradient descent for linear regression in NumPy on the housing dataset. Report RMSE and plot the loss curve.', '2026-08-30', 20],
    ['assignment', 'Mini project — comparing classifiers', 'Train logistic regression, a decision tree and k-NN on the same dataset. Compare them with a confusion matrix and F1 score.', '2026-12-20', 30],
    ['material', 'Slides — Ensemble methods', 'Bagging, random forests, boosting and stacking, with the worked examples from the lecture.', null, null],
  ],
  'CS-551': [
    ['assignment', 'Lab record — experiments 1 to 6', 'Upload the lab record for DDL, DML, constraints, joins, views and triggers with screenshots of the output.', '2026-10-15', 25],
    ['assignment', 'Lab record — experiments 7 to 10', 'Stored procedures, cursors, indexing and a mini database project. Include the schema diagram.', '2026-12-10', 25],
  ],
};
const REJECT_REMARKS = ['Incomplete — add the output screenshots and resubmit.', 'Copied from another submission. Redo it in your own words.', 'Wrong file attached. Please resubmit.'];
const DEMO_ANSWER = 'Submitted through METAVERSE (demo answer).';

function seedAssignments() {
  db.assignments = [];
  db.submissions = {};
  for (const s of db.subjects) {
    for (const [type, title, brief, due, maxMarks] of WORK[s.code] ?? []) {
      const a = { id: db.nextId++, key: s.code, type, title, brief, due, maxMarks, by: s.teacherId ?? null, byName: facultyName(s), createdAt: due ? addDays(due, -14) : '2026-10-01' };
      db.assignments.push(a);
      if (type === 'material') continue;
      const subs = (db.submissions[a.id] = {});
      const past = due < today();
      const recent = due >= addDays(today(), -21);
      for (const u of students()) {
        const h = hash(`sub:${s.code}:${title}:${u.rollNo}`);
        const handedIn = addDays(due, -1 - Math.floor(h * 4));
        // never dated after today, even for work that isn't due yet
        const at = `${handedIn < today() ? handedIn : addDays(today(), -1)}T18:${String(Math.floor(h * 60)).padStart(2, '0')}:00.000Z`;
        if (!past) {
          if (h < 0.35) subs[u.id] = { answer: DEMO_ANSWER, at, status: 'submitted' };
        } else if (h < 0.72) {
          subs[u.id] =
            recent && h > 0.4
              ? { answer: DEMO_ANSWER, at, status: 'submitted' }
              : { answer: DEMO_ANSWER, at, status: 'accepted', marks: Math.round(maxMarks * (0.55 + 0.45 * hash(`marks:${a.id}:${u.rollNo}`))), remark: null };
        } else if (h < 0.82) {
          subs[u.id] = { answer: DEMO_ANSWER, at, status: 'rejected', remark: pick(REJECT_REMARKS, `rr:${a.id}:${u.rollNo}`) };
        }
      }
    }
  }
}

const subjectOf = (key) => db.subjects.find((s) => s.code === key);
const canStillSubmit = (a) => a.type !== 'material' && (!a.due || a.due >= today());

function studentStatus(a, sub) {
  if (a.type === 'material') return 'material';
  if (sub) return sub.status;
  return canStillSubmit(a) ? 'pending' : 'missed';
}

export function getStudentAssignments(u) {
  const list = db.assignments
    .filter((a) => subjectOf(a.key))
    .map((a) => {
      const sub = db.submissions[a.id]?.[u.id] ?? null;
      const status = studentStatus(a, sub);
      return {
        ...a,
        subject: subjectOf(a.key).name,
        status,
        submission: sub,
        canSubmit: canStillSubmit(a) && status !== 'accepted',
      };
    })
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
  const count = (f) => list.filter(f).length;
  return {
    counts: {
      todo: count((a) => a.status === 'pending'),
      submitted: count((a) => a.status === 'submitted'),
      accepted: count((a) => a.status === 'accepted'),
      actionNeeded: count((a) => a.status === 'rejected' && a.canSubmit),
      missed: count((a) => a.status === 'missed'),
    },
    assignments: list,
  };
}

export function submitAssignment(u, id, answer) {
  const a = db.assignments.find((x) => x.id === id);
  if (!a || !subjectOf(a.key)) return 'Assignment not found.';
  if (a.type === 'material') return 'Study material has nothing to submit.';
  if (!canStillSubmit(a)) return 'The deadline has passed.';
  const text = String(answer ?? '').trim();
  if (text.length < 3) return 'Write your answer or paste a link to it.';
  if (text.length > 2000) return 'Keep the answer under 2,000 characters — link to a file for anything longer.';
  const subs = (db.submissions[a.id] ??= {});
  if (subs[u.id]?.status === 'accepted') return 'This one is already accepted.';
  subs[u.id] = { answer: text, at: now(), status: 'submitted' };
  save();
  return null;
}

// teacher side

const teaches = (teacherId, key) => subjectOf(key)?.teacherId === teacherId;

export function getTeacherAssignments(teacherId) {
  const mine = db.assignments.filter((a) => teaches(teacherId, a.key));
  return {
    subjects: db.subjects.filter((s) => s.teacherId === teacherId).map((s) => ({ code: s.code, name: s.name })),
    assignments: mine
      .map((a) => {
        const subs = Object.values(db.submissions[a.id] ?? {});
        const by = (st) => subs.filter((x) => x.status === st).length;
        return { ...a, subject: subjectOf(a.key).name, counts: { submitted: by('submitted'), accepted: by('accepted'), rejected: by('rejected'), notSubmitted: a.type === 'material' ? 0 : students().length - subs.length } };
      })
      .sort((a, b) => (b.due ?? '').localeCompare(a.due ?? '')),
  };
}

export function createAssignment(teacher, input) {
  const key = String(input?.key ?? '');
  const type = String(input?.type ?? '');
  const title = String(input?.title ?? '').trim();
  const brief = String(input?.brief ?? '').trim();
  const due = input?.due ? String(input.due) : null;
  const maxMarks = input?.maxMarks === '' || input?.maxMarks == null ? null : Number(input.maxMarks);
  if (!teaches(teacher.id, key)) return 'Pick one of your subjects.';
  if (!WORK_TYPES.includes(type)) return 'Pick a type.';
  if (title.length < 3 || title.length > 120) return 'Give it a title (3–120 characters).';
  if (type !== 'material') {
    if (!due || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return 'Set a due date.';
    if (due < today()) return 'The due date is in the past.';
    if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > 100) return 'Maximum marks must be 1–100.';
  }
  const a = { id: db.nextId++, key, type, title, brief: brief.slice(0, 1000), due: type === 'material' ? null : due, maxMarks: type === 'material' ? null : maxMarks, by: teacher.id, byName: teacher.name, createdAt: today() };
  db.assignments.push(a);
  db.submissions[a.id] = {};
  save();
  return null;
}

export function deleteAssignment(teacher, id) {
  const i = db.assignments.findIndex((a) => a.id === id);
  if (i < 0 || !teaches(teacher.id, db.assignments[i].key)) return 'Assignment not found.';
  db.assignments.splice(i, 1);
  delete db.submissions[id];
  save();
  return null;
}

export function getAssignmentRoster(teacherId, id) {
  const a = db.assignments.find((x) => x.id === id);
  if (!a || !teaches(teacherId, a.key)) return null;
  const subs = db.submissions[a.id] ?? {};
  return {
    assignment: { ...a, subject: subjectOf(a.key).name },
    students: students().map((u) => {
      const s = subs[u.id];
      return { userId: u.id, rollNo: u.rollNo, name: u.name, status: s?.status ?? (canStillSubmit(a) ? 'pending' : 'missed'), answer: s?.answer ?? null, at: s?.at ?? null, marks: s?.marks ?? null, remark: s?.remark ?? null };
    }),
  };
}

export function reviewSubmission(teacherId, id, userId, input) {
  const a = db.assignments.find((x) => x.id === id);
  if (!a || !teaches(teacherId, a.key)) return 'Assignment not found.';
  const sub = db.submissions[a.id]?.[userId];
  if (!sub) return 'That student has not submitted anything.';
  const status = input?.status;
  const remark = String(input?.remark ?? '').trim().slice(0, 300) || null;
  if (status === 'accepted') {
    const marks = Number(input?.marks);
    if (!Number.isInteger(marks) || marks < 0 || marks > a.maxMarks) return `Marks must be 0–${a.maxMarks}.`;
    Object.assign(sub, { status, marks, remark, reviewedAt: now() });
  } else if (status === 'rejected') {
    if (!remark) return 'Tell the student what to fix.';
    Object.assign(sub, { status, marks: null, remark, reviewedAt: now() });
  } else return 'Accept or reject the submission.';
  save();
  return null;
}

// teacher marks entry

export function getMarksSheet(c) {
  const s = subjectOf(c.key);
  if (!s) return null;
  const parts = schemeOf(s).map((p) => ({ ...p, editable: TEACHER_PARTS.includes(p.key) }));
  return {
    code: s.code,
    name: s.name,
    parts,
    students: c.roster.map((id) => {
      const u = findById(id);
      return { userId: id, rollNo: u.rollNo, name: u.name, marks: marksOf(u, s) };
    }),
  };
}

export function saveMarks(c, input) {
  const s = subjectOf(c.key);
  if (!s) return 'Marks are entered for subjects, not PBL groups.';
  const parts = schemeOf(s).filter((p) => TEACHER_PARTS.includes(p.key));
  const updates = {};
  for (const id of c.roster) {
    const row = input?.[id];
    if (!row) continue;
    updates[id] = {};
    for (const p of parts) {
      if (!(p.key in row)) continue;
      const v = row[p.key];
      if (v === null || v === '') updates[id][p.key] = null;
      else if (!Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > p.max) return `${p.label} marks must be whole numbers from 0 to ${p.max}.`;
      else updates[id][p.key] = Number(v);
    }
  }
  db.examMarks[s.code] ??= {};
  for (const [id, row] of Object.entries(updates)) db.examMarks[s.code][id] = { ...db.examMarks[s.code][id], ...row };
  save();
  return null;
}

// ---- notices, events, holidays --------------------------------------------------

export const AUDIENCES = ['all', 'students', 'teachers'];

const NOTICES = [
  [101, 'End-term examination schedule — December 2026', 'The odd-semester end-term theory examinations begin on 14 December 2026. Your exam dates, room and seat number are in the Exams section. Carry your university ID card to every paper; phones are not allowed in the hall.', 'Controller of Examinations', 'all', '2026-11-28', '2026-12-26'],
  [100, 'Last date for the 2nd instalment of the academic fee', 'The 2nd instalment of the 2026-27 academic fee is due by 31 December 2026. A late fee of ₹100 per day applies after that. Raise a grievance under Fee & Accounts if your dues look wrong.', 'Accounts Office', 'students', '2026-11-20', '2026-12-31'],
  [98, 'Winter break', 'The university will be closed for students from 26 December 2026 to 3 January 2027. Even-semester classes begin on Monday, 4 January 2027.', 'Registrar', 'all', '2026-11-15', '2027-01-03'],
  [96, 'CodeSprint 2026 — inter-college hackathon', 'Register a team of 2–4 by 15 December. The 24-hour hackathon runs in the Main Auditorium on 19–20 December, with prizes worth ₹1,50,000.', 'Dean, Student Welfare', 'students', '2026-11-10', '2026-12-15'],
  [94, 'Library hours extended during exams', 'The central library stays open from 8:00 AM to 10:00 PM, 1–23 December 2026, including Sundays.', 'Librarian', 'all', '2026-11-30', '2026-12-23'],
  [91, 'Faculty development programme on generative AI', 'A five-day FDP on using generative AI in teaching runs from 14 to 18 December 2026. Register through the HOD office by 12 December.', 'Dean, Academics', 'teachers', '2026-11-25', '2026-12-12'],
  [88, 'Mid-term marks published', 'Sessional and mid-term marks for all odd-semester courses are now in the Exams section. Report any mistake to your course teacher within seven days.', 'Controller of Examinations', 'students', '2026-10-12', '2026-10-19'],
  [85, 'Last date to enter sessional and mid-term marks', 'Course teachers must enter sessional and mid-term marks in METAVERSE by 10 October 2026.', 'Controller of Examinations', 'teachers', '2026-09-28', '2026-10-10'],
  [83, 'Blood donation camp', 'NSS is holding a blood donation camp in the Convention Centre on 2 October, 10 AM – 4 PM. Donors get a certificate and refreshments.', 'NSS Coordinator', 'all', '2026-09-25', '2026-10-02'],
  [80, 'Anti-ragging undertaking', 'Every student must submit the anti-ragging undertaking, signed by a parent, to the proctor’s office by 30 September.', 'Proctor', 'students', '2026-09-01', '2026-09-30'],
];

const EVENTS = [
  ['2026-12-19', 'CodeSprint 2026 hackathon', 'Main Auditorium'],
  ['2027-01-09', 'Alumni meet', 'Convention Centre'],
  ['2027-02-12', 'Annual cultural fest — opening night', 'Open-air theatre'],
  ['2027-03-06', 'PBL project showcase', 'Block A atrium'],
];

const HOLIDAYS = [
  ['2026-08-15', null, 'Independence Day'],
  ['2026-10-02', null, 'Gandhi Jayanti'],
  ['2026-12-25', null, 'Christmas Day'],
  ['2026-12-26', '2027-01-03', 'Winter break'],
  ['2027-01-26', null, 'Republic Day'],
  ['2027-04-14', null, 'Dr. B. R. Ambedkar Jayanti'],
];

function seedNotices() {
  db.notices = NOTICES.map(([no, title, body, byName, audience, from, to]) => ({ id: db.nextId++, no, title, body, by: null, byName, audience, from, to }));
}

const seesNotice = (user, n) => user.role === 'admin' || n.audience === 'all' || n.audience === `${user.role}s` || n.by === user.id;

export function getNotices(user) {
  const t = today();
  return {
    notices: db.notices
      .filter((n) => seesNotice(user, n))
      .sort((a, b) => b.from.localeCompare(a.from) || b.no - a.no)
      .map((n) => ({ ...n, mine: n.by === user.id, canDelete: user.role === 'admin' || n.by === user.id })),
    events: EVENTS.filter(([date]) => date >= t).map(([date, title, place]) => ({ date, title, place })),
    holidays: HOLIDAYS.map(([from, to, name]) => ({ from, to, name, past: (to ?? from) < t })),
    canPost: user.role !== 'student',
    audiences: user.role === 'admin' ? AUDIENCES : ['students'],
  };
}

export function postNotice(user, input) {
  const title = String(input?.title ?? '').trim();
  const body = String(input?.body ?? '').trim();
  const audience = user.role === 'admin' ? input?.audience : 'students';
  const to = input?.to ? String(input.to) : null;
  if (!AUDIENCES.includes(audience)) return 'Pick who should see it.';
  if (title.length < 5 || title.length > 140) return 'The subject must be 5–140 characters.';
  if (body.length < 10 || body.length > 3000) return 'Write the notice (10–3,000 characters).';
  if (to && (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to < today())) return 'The "show until" date must be today or later.';
  const no = Math.max(0, ...db.notices.map((n) => n.no)) + 1;
  db.notices.push({ id: db.nextId++, no, title, body, by: user.id, byName: user.role === 'admin' ? `${user.name} (Admin)` : `${user.name} (Faculty)`, audience, from: today(), to });
  save();
  return null;
}

export function deleteNotice(user, id) {
  const i = db.notices.findIndex((n) => n.id === id);
  if (i < 0) return 'Notice not found.';
  if (user.role !== 'admin' && db.notices[i].by !== user.id) return 'You can only remove notices you posted.';
  db.notices.splice(i, 1);
  save();
  return null;
}

// ---- grievances -----------------------------------------------------------------

export const GRIEVANCE_CATEGORIES = ['Academic', 'Examination', 'Fee & Accounts', 'Hostel', 'Transport', 'Library', 'Infrastructure', 'Other'];
export const GRIEVANCE_STATUSES = ['open', 'in-progress', 'resolved'];

const GRIEVANCES = [
  [100, 'Examination', 'Mid-term marks for CS-503 show as absent', 'I sat the Computer Networks mid-term on 23 September (Room 301, seat C-01) but the marks page shows me absent.', 'Exam cell', '2026-10-14', 'resolved', [['Controller of Examinations', '2026-10-16', 'Your answer sheet was filed under the wrong roll number. The marks are corrected — please check the Exams section.']]],
  [100, 'Infrastructure', 'Projector flickering in LT-201', 'The projector in LT-201 has been flickering for a week, so the slides are hard to read in the morning lectures.', 'LT-201, Block B', '2026-12-02', 'in-progress', [['Estate Office', '2026-12-04', 'A replacement lamp has been ordered and should be fitted by 12 December.']]],
  [104, 'Hostel', 'No hot water on the 2nd floor', 'The geysers on the 2nd floor have not worked since Monday.', 'Kailash Hostel, 2nd floor', '2026-12-05', 'open', []],
  [111, 'Fee & Accounts', 'Scholarship not shown in my fee', 'My merit scholarship was approved in August but the fee page still shows the full tuition fee.', 'Accounts Office', '2026-11-26', 'in-progress', [['Accounts Office', '2026-11-28', 'We are checking with the scholarship committee and will update your account this week.']]],
  [117, 'Transport', 'Bus on route 7 leaves before the last class ends', 'Route 7 leaves at 4:45 PM but our last class ends at 4:45, so we miss the bus every Thursday.', 'Main gate bus stand', '2026-11-18', 'open', []],
  [108, 'Library', 'Fine charged for a book I returned', 'I was fined ₹60 for “Operating System Concepts”, which I returned on 20 October.', 'Central Library', '2026-10-30', 'resolved', [['Librarian', '2026-11-02', 'The return was not scanned. The fine has been waived.']]],
];

function seedGrievances() {
  db.grievances = [];
  for (const [userId, category, subject, description, location, date, status, replies] of GRIEVANCES) {
    if (!findById(userId)) continue;
    db.grievances.push({
      id: db.nextId++,
      no: `GR-26-${String(db.grievances.length + 1).padStart(4, '0')}`,
      userId,
      category,
      subject,
      description,
      location,
      date,
      status,
      replies: replies.map(([byName, at, text]) => ({ byName, at, text })),
    });
  }
}

const grievanceView = (g) => {
  const u = findById(g.userId);
  return { ...g, student: u ? { name: u.name, rollNo: u.rollNo } : null };
};

export const getStudentGrievances = (u) => ({
  categories: GRIEVANCE_CATEGORIES,
  grievances: db.grievances.filter((g) => g.userId === u.id).sort((a, b) => b.date.localeCompare(a.date)).map(grievanceView),
});

export const getAllGrievances = () => ({
  statuses: GRIEVANCE_STATUSES,
  grievances: [...db.grievances].sort((a, b) => GRIEVANCE_STATUSES.indexOf(a.status) - GRIEVANCE_STATUSES.indexOf(b.status) || b.date.localeCompare(a.date)).map(grievanceView),
});

export function fileGrievance(u, input) {
  const category = input?.category;
  const subject = String(input?.subject ?? '').trim();
  const description = String(input?.description ?? '').trim();
  const location = String(input?.location ?? '').trim().slice(0, 80);
  if (!GRIEVANCE_CATEGORIES.includes(category)) return 'Pick a category.';
  if (subject.length < 5 || subject.length > 120) return 'The subject must be 5–120 characters.';
  if (description.length < 15 || description.length > 2000) return 'Describe the problem (15–2,000 characters).';
  db.grievances.push({ id: db.nextId++, no: `GR-26-${String(db.grievances.length + 1).padStart(4, '0')}`, userId: u.id, category, subject, description, location, date: today(), status: 'open', replies: [] });
  save();
  return null;
}

export function updateGrievance(admin, id, input) {
  const g = db.grievances.find((x) => x.id === id);
  if (!g) return 'Grievance not found.';
  const status = input?.status ?? g.status;
  const reply = String(input?.reply ?? '').trim();
  if (!GRIEVANCE_STATUSES.includes(status)) return 'Unknown status.';
  if (reply.length > 1000) return 'Keep the reply under 1,000 characters.';
  if (status === g.status && !reply) return 'Change the status or write a reply.';
  g.status = status;
  if (reply) g.replies.push({ byName: `${admin.name} (Admin)`, at: today(), text: reply });
  save();
  return null;
}

// ---- placement ------------------------------------------------------------------

export const APPLICATION_STATUSES = ['applied', 'shortlisted', 'selected', 'not-selected'];

// Fictional companies.
const DRIVES = [
  ['Himalaya Softworks', 'Software Engineer Intern', 'Internship', '₹40,000 / month', 'Dehradun · on-site', 7.0, 0, '2026-11-25', '2026-12-18', 'Eight-week summer 2027 internship in the platform team. Online test on data structures and SQL, then two technical interviews.'],
  ['Cloudpeak Systems', 'Cloud Engineer Intern', 'Internship', '₹35,000 / month', 'Noida · hybrid', 6.5, 1, '2026-12-01', '2026-12-22', 'Work on infrastructure automation with Terraform and Kubernetes. Basic Linux and networking expected.'],
  ['Pinecone Analytics', 'Data Analyst Intern', 'Internship', '₹25,000 / month', 'Remote', 6.0, 2, '2026-11-20', '2026-12-30', 'Dashboards and reporting for retail clients. Test on SQL, Excel and basic statistics.'],
  ['Ganga Fintech', 'Backend Developer — PPO track', 'Internship + PPO', '₹50,000 / month · ₹12 LPA on conversion', 'Gurugram', 7.5, 0, '2026-12-05', '2027-01-10', 'Six-month internship on payment APIs, converting to a full-time offer on performance. Java or Go preferred.'],
  ['Byteforge Labs', 'Graduate Engineer Trainee', 'Full-time · 2027 batch', '₹6.5 LPA', 'Bengaluru', 6.0, 1, '2026-12-08', '2027-01-15', 'Pre-placement talk on 7 January, followed by an aptitude test and group discussion.'],
  ['Doon Robotics', 'Embedded Systems Intern', 'Internship', '₹20,000 / month', 'Dehradun', 6.0, 1, '2026-10-01', '2026-10-20', 'Firmware for agricultural drones. Applications closed.'],
];

function seedPlacement() {
  db.drives = DRIVES.map(([company, role, kind, pay, location, minCgpa, maxBacklogs, from, lastDate, about]) => ({ id: db.nextId++, company, role, kind, pay, location, minCgpa, maxBacklogs, from, lastDate, about }));
  db.applications = [];
  const [, , pinecone, , , doon] = db.drives;
  for (const u of students()) {
    const { cgpa, activeBacklogs } = academicStanding(u);
    const h = hash(`apply:${u.rollNo}`);
    if (cgpa >= doon.minCgpa && activeBacklogs <= doon.maxBacklogs && h < 0.5) {
      db.applications.push({ driveId: doon.id, userId: u.id, at: '2026-10-12', status: h < 0.12 ? 'selected' : h < 0.3 ? 'not-selected' : 'shortlisted' });
    }
    if (cgpa >= pinecone.minCgpa && activeBacklogs <= pinecone.maxBacklogs && h > 0.45) db.applications.push({ driveId: pinecone.id, userId: u.id, at: '2026-11-28', status: 'applied' });
  }
}

const isOpen = (d) => d.lastDate >= today() && d.from <= today();

function eligibility(d, st) {
  if (st.cgpa < d.minCgpa) return `Needs CGPA ${d.minCgpa.toFixed(1)} — yours is ${st.cgpa.toFixed(2)}`;
  if (st.activeBacklogs > d.maxBacklogs) return d.maxBacklogs ? `Allows at most ${d.maxBacklogs} active backlog${d.maxBacklogs > 1 ? 's' : ''}` : 'No active backlogs allowed';
  return null;
}

export function getStudentPlacement(u) {
  const st = academicStanding(u);
  const drives = [...db.drives]
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate))
    .map((d) => {
      const app = db.applications.find((x) => x.driveId === d.id && x.userId === u.id);
      const why = eligibility(d, st);
      return { ...d, open: isOpen(d), eligible: !why, why, application: app ?? null };
    });
  return { ...st, drives };
}

export function applyToDrive(u, id) {
  const d = db.drives.find((x) => x.id === id);
  if (!d) return 'Drive not found.';
  if (!isOpen(d)) return 'Applications for this drive are closed.';
  const why = eligibility(d, academicStanding(u));
  if (why) return `You aren't eligible: ${why}.`;
  if (db.applications.some((x) => x.driveId === id && x.userId === u.id)) return 'You have already applied.';
  db.applications.push({ driveId: id, userId: u.id, at: today(), status: 'applied' });
  save();
  return null;
}

export function getAdminPlacement() {
  return {
    statuses: APPLICATION_STATUSES,
    drives: [...db.drives]
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate))
      .map((d) => ({
        ...d,
        open: isOpen(d),
        applicants: db.applications
          .filter((x) => x.driveId === d.id)
          .map((x) => {
            const u = findById(x.userId);
            return u && { ...x, rollNo: u.rollNo, name: u.name, ...academicStanding(u) };
          })
          .filter(Boolean),
      })),
  };
}

export function createDrive(input) {
  const text = (k, max) => String(input?.[k] ?? '').trim().slice(0, max);
  const d = {
    company: text('company', 80),
    role: text('role', 80),
    kind: text('kind', 40) || 'Internship',
    pay: text('pay', 60) || '—',
    location: text('location', 60) || '—',
    minCgpa: Number(input?.minCgpa),
    maxBacklogs: Number(input?.maxBacklogs),
    from: today(),
    lastDate: text('lastDate', 10),
    about: text('about', 1000),
  };
  if (d.company.length < 2) return 'Enter the company name.';
  if (d.role.length < 2) return 'Enter the role.';
  if (!(d.minCgpa >= 0 && d.minCgpa <= 10)) return 'Minimum CGPA must be 0–10.';
  if (!Number.isInteger(d.maxBacklogs) || d.maxBacklogs < 0 || d.maxBacklogs > 10) return 'Allowed backlogs must be 0–10.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.lastDate) || d.lastDate < today()) return 'The last date to apply must be today or later.';
  db.drives.push({ id: db.nextId++, ...d });
  save();
  return null;
}

export function setApplicationStatus(driveId, userId, status) {
  const app = db.applications.find((x) => x.driveId === driveId && x.userId === userId);
  if (!app) return 'Application not found.';
  if (!APPLICATION_STATUSES.includes(status)) return 'Unknown status.';
  app.status = status;
  save();
  return null;
}

// ---- dashboards and admin summaries ----------------------------------------------

export function getStudentHome(u) {
  const t = today();
  const fees = getFees(u);
  const work = getStudentAssignments(u);
  const exams = getExams(u);
  const n = getNotices(u);
  const placement = getStudentPlacement(u);
  const open = placement.drives.filter((d) => d.open);
  return {
    details: studentDetails(u),
    mentor: getPbl(u.id)?.mentor.name ?? null,
    fees: { ...fees.totals, lastDate: fees.lastDate },
    assignments: { ...work.counts, due: work.assignments.filter((a) => a.status === 'pending' || (a.status === 'rejected' && a.canSubmit)).slice(0, 4) },
    exams: { cgpa: exams.cgpa, activeBacklogs: exams.activeBacklogs, upcoming: exams.schedule.filter((x) => x.date >= t).slice(0, 4) },
    notices: n.notices.slice(0, 4),
    holidays: n.holidays.filter((h) => !h.past).slice(0, 3),
    events: n.events.slice(0, 2),
    placement: { open: open.length, eligible: open.filter((d) => d.eligible).length, applied: placement.drives.filter((d) => d.application).length },
  };
}

export function getTeacherProfile(u) {
  const rating = 3.6 + 1.3 * hash(`rating:${u.rollNo}`); // demo student feedback
  return {
    user: { id: u.id, name: u.name, rollNo: u.rollNo },
    details: teacherDetails(u),
    classes: getTeacherClasses(u.id),
    mentees: db.pblGroups.filter((g) => g.mentorId === u.id).map((g) => ({ id: g.id, title: g.project.title, mentor: mentorName(g), members: g.memberIds.length })),
    feedback: { rating: Math.round(rating * 10) / 10, responses: 18 + Math.floor(hash(`resp:${u.rollNo}`) * 40) },
  };
}

export function getAdminFees() {
  const rows = students().map((u) => {
    const f = getFees(u);
    return { userId: u.id, rollNo: u.rollNo, name: u.name, residence: f.residence, scholarshipName: f.scholarship?.name ?? null, ...f.totals };
  });
  const total = (k) => sum(rows, (r) => r[k]);
  return {
    session: FEE_SESSION,
    lastDate: LAST_DATE,
    totals: { total: total('total'), scholarship: total('scholarship'), net: total('net'), paid: total('paid'), balance: total('balance') },
    defaulters: rows.filter((r) => r.balance > 0).length,
    students: rows.sort((a, b) => b.balance - a.balance || a.rollNo.localeCompare(b.rollNo)),
  };
}

export function getAdminExams() {
  const list = students();
  const standings = list.map((u) => ({ userId: u.id, rollNo: u.rollNo, name: u.name, ...academicStanding(u) }));
  const avg = (xs) => (xs.length ? Math.round((sum(xs) / xs.length) * 10) / 10 : null);
  return {
    schedule: examSchedule(null),
    subjects: db.subjects.map((s) => {
      const marks = list.map((u) => marksOf(u, s));
      const parts = schemeOf(s).map((p) => {
        const got = marks.map((m) => m[p.key]).filter((v) => v !== null);
        return { ...p, entered: got.length, average: avg(got), highest: got.length ? Math.max(...got) : null };
      });
      return { code: s.code, name: s.name, teacher: facultyName(s), parts };
    }),
    results: {
      averageCgpa: avg(standings.map((s) => s.cgpa)),
      withBacklogs: standings.filter((s) => s.activeBacklogs > 0).length,
      toppers: [...standings].sort((a, b) => b.cgpa - a.cgpa).slice(0, 5),
      backlogs: standings.filter((s) => s.activeBacklogs > 0).sort((a, b) => b.activeBacklogs - a.activeBacklogs),
    },
  };
}

export function getAdminExtras() {
  const fees = getAdminFees();
  return {
    fees: { balance: fees.totals.balance, paid: fees.totals.paid, defaulters: fees.defaulters },
    grievances: { open: db.grievances.filter((g) => g.status !== 'resolved').length },
    placement: { open: db.drives.filter(isOpen).length, applications: db.applications.length },
  };
}

// First run, or a data file from before these records: seed the stored parts.
if (!db.records) {
  db.feePayments ??= {};
  db.examMarks ??= {};
  seedAssignments();
  seedNotices();
  seedGrievances();
  seedPlacement();
  db.records = 1;
  save();
}

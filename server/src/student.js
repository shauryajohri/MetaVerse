import { Router } from 'express';
import { requireAuth, requireRole } from './auth.js';
import { getAttendance, getPbl, getStudent } from './academics.js';
import {
  applyToDrive,
  fileGrievance,
  getExams,
  getFees,
  getStudentAssignments,
  getStudentGrievances,
  getStudentHome,
  getStudentPlacement,
  payFees,
  studentDetails,
  submitAssignment,
} from './records.js';
import { publicUser } from './users.js';

// Everything here is scoped to the logged-in student — no roll number in the URL,
// so one student can never request another's records.
export const studentRouter = Router();
studentRouter.use(requireAuth, requireRole('student'));

/** Runs a change; answers 400 with its error message, or with `view()` once it worked. */
const change = (res, error, view) => (error ? res.status(400).json({ error }) : res.json(view()));

studentRouter.get('/profile', (req, res) => {
  res.json({ ...publicUser(req.user), ...getStudent(req.user.id), details: studentDetails(req.user) });
});

studentRouter.get('/home', (req, res) => res.json(getStudentHome(req.user)));

studentRouter.get('/attendance', (req, res) => res.json(getAttendance(req.user.id)));

studentRouter.get('/pbl', (req, res) => {
  const pbl = getPbl(req.user.id);
  if (!pbl) return res.status(404).json({ error: 'You are not in a PBL group yet.' });
  res.json(pbl);
});

studentRouter.get('/fees', (req, res) => res.json(getFees(req.user)));
studentRouter.post('/fees/pay', (req, res) => change(res, payFees(req.user, Number(req.body?.amount)), () => getFees(req.user)));

studentRouter.get('/exams', (req, res) => res.json(getExams(req.user)));

studentRouter.get('/assignments', (req, res) => res.json(getStudentAssignments(req.user)));
studentRouter.post('/assignments/:id/submit', (req, res) =>
  change(res, submitAssignment(req.user, Number(req.params.id), req.body?.answer), () => getStudentAssignments(req.user)),
);

studentRouter.get('/grievances', (req, res) => res.json(getStudentGrievances(req.user)));
studentRouter.post('/grievances', (req, res) => change(res, fileGrievance(req.user, req.body), () => getStudentGrievances(req.user)));

studentRouter.get('/placement', (req, res) => res.json(getStudentPlacement(req.user)));
studentRouter.post('/placement/:id/apply', (req, res) => change(res, applyToDrive(req.user, Number(req.params.id)), () => getStudentPlacement(req.user)));

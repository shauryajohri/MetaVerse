import { Router } from 'express';
import { requireAuth, requireRole } from './auth.js';
import { getTimetable, putSlot, removeSlot } from './academics.js';

// One weekly timetable, seen through each role: students only read theirs, teachers schedule
// the classes they teach, admins schedule anything. putSlot/removeSlot re-check ownership.
export const timetableRouter = Router();
timetableRouter.use(requireAuth);

timetableRouter.get('/', (req, res) => res.json(getTimetable(req.user)));

const canEdit = requireRole('teacher', 'admin');
const slot = (b) => ({ key: String(b?.key ?? ''), day: Number(b?.day), period: Number(b?.period), room: String(b?.room ?? '').trim().slice(0, 20) });
// every change answers with the timetable as it now stands
const reply = (req, res, error) => (error ? res.status(400).json({ error }) : res.json(getTimetable(req.user)));

timetableRouter.post('/', canEdit, (req, res) => reply(req, res, putSlot(req.user, null, slot(req.body))));
timetableRouter.put('/:id', canEdit, (req, res) => reply(req, res, putSlot(req.user, Number(req.params.id), slot(req.body))));
timetableRouter.delete('/:id', canEdit, (req, res) => reply(req, res, removeSlot(req.user, Number(req.params.id))));

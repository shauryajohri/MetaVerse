import { Router } from 'express';
import { requireAuth, requireRole } from './auth.js';
import { deleteNotice, getNotices, postNotice } from './records.js';

// Circulars, events and holidays. Everyone reads the notices meant for them; teachers post to
// students, admins post to anyone and can take any notice down.
export const noticesRouter = Router();
noticesRouter.use(requireAuth);

const reply = (req, res, error) => (error ? res.status(400).json({ error }) : res.json(getNotices(req.user)));

noticesRouter.get('/', (req, res) => res.json(getNotices(req.user)));
noticesRouter.post('/', requireRole('teacher', 'admin'), (req, res) => reply(req, res, postNotice(req.user, req.body)));
noticesRouter.delete('/:id', requireRole('teacher', 'admin'), (req, res) => reply(req, res, deleteNotice(req.user, Number(req.params.id))));

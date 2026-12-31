import express, { Router } from 'express';
import mongoose from 'mongoose';
import { protect } from '../middlewares/auth.middleware.js';
import Task from '../models/task.model.js';
import { Event, Meeting, Goal, Folder, WorkspaceDocument } from '../models/workspace.model.js';
import { readWordPreview } from '../services/documentText.js';
import { assertGoalAccess, findGoalAccess } from '../services/goalAccess.js';
import { calendarDateKey, isDateKey } from '../services/dates.js';

const router = Router();
router.use(['/events', '/meetings', '/goals', '/folders', '/documents', '/workspace'], protect);

export const httpError = (statusCode, message) => Object.assign(new Error(message), { statusCode });
export const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
export const fieldsFrom = (body, names) => Object.fromEntries(names.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]));
const own = (req) => ({ user: req.userId });
const pathId = (req) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw httpError(400, 'Invalid resource ID.');
  return { ...own(req), _id: req.params.id };
};

function resource(path, Model, fields, sort, { validateWrite, afterDelete, afterUpdate } = {}) {
  router.get(path, handle(async (req, res) => res.json({ items: await Model.find(own(req)).sort(sort) })));
  router.post(path, handle(async (req, res) => {
    const input = fieldsFrom(req.body, fields);
    validateWrite?.(req, input);
    const item = await Model.create({ ...input, ...own(req) });
    res.status(201).json({ item });
  }));
  router.put(path + '/:id', handle(async (req, res) => {
    const item = await Model.findOne(pathId(req));
    if (!item) throw httpError(404, 'Item not found.');
    const input = fieldsFrom(req.body, fields);
    validateWrite?.(req, input, item);
    item.set(input);
    await item.save();
    if (afterUpdate) await afterUpdate(item, req.userId);
    res.json({ item });
  }));
  router.delete(path + '/:id', handle(async (req, res) => {
    const item = await Model.findOneAndDelete(pathId(req));
    if (!item) throw httpError(404, 'Item not found.');
    if (afterDelete) await afterDelete(item, req.userId);
    res.status(204).end();
  }));
}

const scheduleRules = {
  validateWrite(req, input, existing) {
    if (isDateKey(input.date) && input.date !== existing?.date && input.date < calendarDateKey(req.body.timezone)) {
      throw httpError(400, 'Choose today or a future date.');
    }
  }
};
const scheduleFields = ['title', 'description', 'date', 'startTime', 'endTime', 'reminderMinutes'];
resource('/events', Event, [...scheduleFields, 'endDate', 'category', 'color'], { date: 1, startTime: 1 }, scheduleRules);
resource('/meetings', Meeting, [...scheduleFields, 'participants', 'location', 'link', 'notes'], { date: 1, startTime: 1 }, scheduleRules);
router.use('/goals', (req, res, next) => { assertGoalAccess(req).then(() => next(), next); });
resource('/goals', Goal, ['title', 'description', 'category', 'targetDate', 'progress', 'milestones'], { updatedAt: -1 }, {
  afterDelete: (goal, user) => Task.updateMany({ user, goal: goal._id }, { $set: { goal: null, milestone: null } }),
  afterUpdate: (goal, user) => Task.updateMany({
    user, goal: goal._id, milestone: { $ne: null, $nin: goal.milestones.map((milestone) => milestone._id) }
  }, { $set: { milestone: null } })
});
resource('/folders', Folder, ['name'], { name: 1 }, {
  afterDelete: (folder, user) => WorkspaceDocument.updateMany({ user, folder: folder._id }, { $set: { folder: null } })
});

const fileTypes = {
  pdf: { mime: 'application/pdf', matches: (data) => data.subarray(0, 5).toString('ascii') === '%PDF-' },
  doc: { mime: 'application/msword', matches: (data) => data.subarray(0, 8).toString('hex') === 'd0cf11e0a1b11ae1' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    matches: (data) => data.subarray(0, 4).toString('hex') === '504b0304' &&
      data.includes(Buffer.from('[Content_Types].xml')) && data.includes(Buffer.from('word/document.xml')) }
};

async function folderFor(user, value) {
  if (!value) return null;
  if (!mongoose.isObjectIdOrHexString(value) || !(await Folder.exists({ _id: value, user }))) {
    throw httpError(404, 'Folder not found.');
  }
  return value;
}

router.get('/documents', handle(async (req, res) => {
  const filter = own(req);
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const query = req.query.q.trim().slice(0, 160).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = ['title', 'filename', 'category', 'description'].map((key) => ({ [key]: new RegExp(query, 'i') }));
  }
  if (req.query.folder) filter.folder = req.query.folder === 'unfiled' ? null : await folderFor(req.userId, req.query.folder);
  res.json({ items: await WorkspaceDocument.find(filter).sort({ updatedAt: -1 }) });
}));

router.post('/documents', express.raw({ type: 'application/octet-stream', limit: '3500kb' }), handle(async (req, res) => {
  let filename;
  try { filename = decodeURIComponent(req.get('X-File-Name') || ''); } catch { throw httpError(400, 'Invalid filename.'); }
  // oxlint-disable-next-line eslint/no-control-regex
  filename = filename.split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').slice(-240);
  const type = fileTypes[filename.split('.').pop()?.toLowerCase()];
  if (!type || !Buffer.isBuffer(req.body) || !type.matches(req.body)) {
    throw httpError(415, 'Upload a valid PDF, DOC or DOCX file.');
  }
  const file = await WorkspaceDocument.create({
    ...fieldsFrom(req.query, ['title', 'category', 'description']),
    title: req.query.title || filename.slice(0, 160),
    folder: await folderFor(req.userId, req.query.folder),
    filename, mimeType: type.mime, size: req.body.length, data: req.body, ...own(req)
  });
  const item = file.toJSON();
  delete item.data;
  res.status(201).json({ item });
}));

router.get('/documents/:id/content', handle(async (req, res) => {
  const item = await WorkspaceDocument.findOne(pathId(req)).select('+data');
  if (!item) throw httpError(404, 'Document not found.');
  res.set('Cache-Control', 'private, no-store');
  if (req.query.preview === '1' && item.mimeType === 'application/pdf') {
    res.type(item.mimeType);
  } else {
    res.attachment(item.filename).type(item.mimeType);
  }
  res.send(Buffer.from(item.data));
}));

router.get('/documents/:id/preview', handle(async (req, res) => {
  const item = await WorkspaceDocument.findOne(pathId(req)).select('+data');
  if (!item) throw httpError(404, 'Document not found.');
  if (![fileTypes.doc.mime, fileTypes.docx.mime].includes(item.mimeType)) {
    throw httpError(415, 'Text previews are available for Word documents.');
  }
  let preview;
  try {
    preview = await readWordPreview(Buffer.from(item.data), item.mimeType === fileTypes.docx.mime);
  } catch {
    throw httpError(422, 'This Word file could not be previewed. It may be protected, damaged, or too large to open safely.');
  }
  res.set('Cache-Control', 'private, no-store').json(preview);
}));

router.put('/documents/:id', handle(async (req, res) => {
  const item = await WorkspaceDocument.findOne(pathId(req));
  if (!item) throw httpError(404, 'Document not found.');
  item.set(fieldsFrom(req.body, ['title', 'category', 'description']));
  if (Object.hasOwn(req.body, 'folder')) item.folder = await folderFor(req.userId, req.body.folder);
  await item.save();
  res.json({ item });
}));

router.delete('/documents/:id', handle(async (req, res) => {
  if (!(await WorkspaceDocument.findOneAndDelete(pathId(req)))) throw httpError(404, 'Document not found.');
  res.status(204).end();
}));

router.get('/workspace', handle(async (req, res) => {
  const filter = own(req);
  const goalAccess = await findGoalAccess(req);
  const [events, meetings, goals, documents, folders] = await Promise.all([
    Event.find(filter).sort({ date: 1, startTime: 1 }),
    Meeting.find(filter).sort({ date: 1, startTime: 1 }),
    goalAccess ? Goal.find(filter).sort({ updatedAt: -1 }) : [],
    WorkspaceDocument.find(filter).sort({ updatedAt: -1 }),
    Folder.find(filter).sort({ name: 1 })
  ]);
  res.json({ events, meetings, goals, documents, folders });
}));

export default router;

import { Router } from 'express';
import mongoose from 'mongoose';
import { config } from '../config/environment.js';
import { protect } from '../middlewares/auth.middleware.js';
import { rateLimit } from '../middlewares/rateLimit.js';
import Task from '../models/task.model.js';
import { Event, Meeting, Goal, WorkspaceDocument } from '../models/workspace.model.js';
import { AssistantProviderError, requestAssistantReply, selectAssistantProvider } from '../services/assistantProvider.js';
import { isDateKey } from '../services/dates.js';
import { assistantDocumentLimit, readPdfExcerpt, readWordPreview } from '../services/documentText.js';
import { findGoalAccess } from '../services/goalAccess.js';
import { handle, httpError } from './workspace.routes.js';

const router = Router();
const setupMessage = config.nodeEnv === 'production'
  ? 'Groq needs an API key. Set GROQ_API_KEY in the backend’s production environment, redeploy the backend, and retry.'
  : 'Groq needs an API key. Set GROQ_API_KEY in backend/.env, restart the backend, and retry.';

router.use(protect);
router.get('/', (req, res) => {
  const provider = selectAssistantProvider(config);
  res.json(provider
    ? { available: true, provider: provider.name }
    : { available: false, provider: null, message: setupMessage });
});

const pdfType = 'application/pdf';
const docType = 'application/msword';
const docxType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function selectedDocument(id, user, provider) {
  if (!mongoose.isObjectIdOrHexString(id)) throw httpError(400, 'Invalid document ID.');
  const doc = await WorkspaceDocument.findOne({ user, _id: id }).select('filename mimeType +data');
  if (!doc) throw httpError(404, 'Document not found.');
  if (provider.name === 'openai') {
    if (doc.mimeType === docType) throw httpError(415, 'Convert this DOC file to PDF or DOCX to summarize it.');
    return { type: 'input_file', filename: doc.filename, file_data: 'data:' + doc.mimeType + ';base64,' + Buffer.from(doc.data).toString('base64') };
  }

  if (![pdfType, docType, docxType].includes(doc.mimeType)) throw httpError(415, 'Choose a PDF, DOC or DOCX document.');
  const bytes = Buffer.from(doc.data);
  let excerpt;
  try {
    excerpt = await (doc.mimeType === pdfType ? readPdfExcerpt(bytes) : readWordPreview(bytes, doc.mimeType === docxType));
  } catch {
    throw httpError(422, 'This document could not be read. It may be protected, damaged, or too large.');
  }
  if (!excerpt.text.trim()) throw httpError(422, 'No readable text was found in this document. Choose a text-based PDF or Word file.');
  return {
    filename: doc.filename,
    text: excerpt.text.slice(0, assistantDocumentLimit),
    truncated: excerpt.truncated || excerpt.text.length > assistantDocumentLimit
  };
}

router.post('/', rateLimit({ limit: 15, windowMs: 60_000, key: (req) => req.userId }), handle(async (req, res) => {
  const provider = selectAssistantProvider(config);
  if (!provider) return res.status(503).json({ success: false, message: setupMessage });

  const { question, documentId, today, history, timezone } = req.body;
  if (typeof question !== 'string' || !question.trim() || question.length > 2000 || !isDateKey(today)) {
    throw httpError(400, 'Enter a message of up to 2,000 characters and a valid local date.');
  }
  const user = req.userId;
  const goalAccess = await findGoalAccess(req);

  const [tasks, events, meetings, goals, document] = await Promise.all([
    Task.find({ user, completed: false }).sort({ date: 1 }).limit(35).select('-_id title date deadline priority').lean(),
    Event.find({ user, $or: [{ date: { $gte: today } }, { endDate: { $gte: today } }] })
      .sort({ date: 1 }).limit(20).select('-_id title date endDate startTime endTime').lean(),
    Meeting.find({ user, date: { $gte: today } }).sort({ date: 1 }).limit(20).select('-_id title date startTime endTime').lean(),
    goalAccess ? Goal.find({ user, progress: { $lt: 100 } }).sort({ updatedAt: -1 }).limit(12).select('-_id title category targetDate progress').lean() : [],
    documentId ? selectedDocument(documentId, user, provider) : null
  ]);

  const context = { today, timezone: typeof timezone === 'string' ? timezone.slice(0, 80) : '', tasks, events, meetings, goals };
  const prior = Array.isArray(history) ? history.slice(-8).flatMap((message) =>
    ['user', 'assistant'].includes(message?.role) && typeof message.text === 'string'
      ? [{ role: message.role, content: message.text.slice(0, 2000) }] : []) : [];

  try {
    const result = await requestAssistantReply(provider, { question: question.trim(), context, history: prior, document });
    res.json(result);
  } catch (error) {
    if (!(error instanceof AssistantProviderError)) throw error;
    res.status(error.status).json({ success: false, message: error.message });
  }
}));

export default router;

import mongoose from 'mongoose';
import { isDateKey } from '../services/dates.js';

const owner = () => ({ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true });
const text = (maxlength, fallback = '') => ({ type: String, trim: true, maxlength, default: fallback });
const title = { ...text(160), required: true };
const date = (required = true) => ({
  type: String, required, default: required ? undefined : null,
  validate: { validator: (value) => value == null || isDateKey(value), message: 'Enter a valid calendar date.' }
});
const time = {
  type: String, default: '',
  match: [/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/, 'Enter a valid time.']
};
const reminder = {
  type: Number, default: null, min: 0, max: 10080,
  validate: { validator: (value) => value == null || Number.isInteger(value), message: 'Enter whole minutes for the reminder.' }
};
const options = { timestamps: true, toJSON: { virtuals: true, versionKey: false } };

const eventSchema = new mongoose.Schema({
  user: owner(),
  title,
  description: text(4000),
  date: date(),
  endDate: date(false),
  startTime: time,
  endTime: time,
  category: text(70, 'Personal'),
  color: { type: String, enum: ['violet', 'blue', 'teal', 'amber', 'rose'], default: 'violet' },
  reminderMinutes: reminder
}, options);

eventSchema.pre('validate', function () {
  const lastDay = this.endDate || this.date;
  if (lastDay < this.date) this.invalidate('endDate', 'End date must be on or after the start date.');
  if (this.endTime && !this.startTime) this.invalidate('startTime', 'Enter a start time for a timed event.');
  if (lastDay === this.date && this.endTime && this.endTime <= this.startTime) {
    this.invalidate('endTime', 'End time must be after start time.');
  }
});

const meetingSchema = new mongoose.Schema({
  user: owner(),
  title,
  description: text(4000),
  date: date(),
  startTime: { ...time, required: true },
  endTime: { ...time, required: true },
  participants: { type: [text(160)], validate: (values) => values.length <= 50 },
  location: text(250),
  link: {
    ...text(1500),
    validate: { validator: (value) => {
      if (!value) return true;
      try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; }
    }, message: 'Enter an HTTP or HTTPS meeting link.' }
  },
  notes: text(8000),
  reminderMinutes: reminder
}, options);

meetingSchema.pre('validate', function () {
  if (this.endTime <= this.startTime) this.invalidate('endTime', 'End time must be after start time.');
});

const milestoneSchema = new mongoose.Schema({
  title,
  completed: { type: Boolean, default: false },
  targetDate: date(false)
}, { toJSON: { virtuals: true } });

const goalSchema = new mongoose.Schema({
  user: owner(),
  title,
  description: text(4000),
  category: text(70, 'Personal'),
  targetDate: date(false),
  progress: { type: Number, default: 0, min: 0, max: 100 },
  milestones: { type: [milestoneSchema], validate: (values) => values.length <= 100 }
}, options);

const folderSchema = new mongoose.Schema({ user: owner(), name: { ...text(100), required: true } }, options);
folderSchema.index({ user: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const documentSchema = new mongoose.Schema({
  user: owner(),
  title,
  filename: { ...text(240), required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true, select: false },
  folder: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
  category: text(70, 'General'),
  description: text(4000)
}, options);

eventSchema.index({ user: 1, date: 1 });
meetingSchema.index({ user: 1, date: 1, startTime: 1 });
goalSchema.index({ user: 1, targetDate: 1 });
documentSchema.index({ user: 1, folder: 1, updatedAt: -1 });

export const Event = mongoose.model('Event', eventSchema);
export const Meeting = mongoose.model('Meeting', meetingSchema);
export const Goal = mongoose.model('Goal', goalSchema);
export const Folder = mongoose.model('Folder', folderSchema);
export const WorkspaceDocument = mongoose.model('WorkspaceDocument', documentSchema);

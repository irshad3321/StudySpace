import mongoose from 'mongoose';
import { isDateKey, utcDateKey } from '../services/dates.js';

const subtopicSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      default: () => `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    },
    text: {
      type: String,
      required: true,
      trim: true
    },
    completed: {
      type: Boolean,
      default: false
    }
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Please provide a task title'],
      maxlength: 160,
      trim: true
    },
    subtopics: {
      type: [subtopicSchema],
      default: []
    },
    date: {
      type: String,
      required: true,
      default: utcDateKey,
      validate: isDateKey,
      index: true
    },
    completed: {
      type: Boolean,
      default: false
    },
    learnedDate: {
      type: String,
      default: null,
      validate: (value) => value == null || isDateKey(value)
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: 70
    },
    priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' },
    deadline: { type: String, default: null, validate: (value) => value == null || isDateKey(value) },
    recurrence: { type: String, enum: ['none', 'daily', 'weekly', 'monthly'], default: 'none' },
    recurrenceDay: { type: Number, min: 1, max: 31 },
    recurrenceDeadlineDay: { type: Number, min: 1, max: 31 },
    previousOccurrence: { type: mongoose.Schema.Types.ObjectId, select: false },
    goal: { type: mongoose.Schema.Types.ObjectId, ref: 'Goal', default: null },
    milestone: { type: mongoose.Schema.Types.ObjectId, default: null }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        return ret;
      }
    },
    toObject: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret._id.toString();
        return ret;
      }
    }
  }
);

// Virtual id mapping for frontend consistency
taskSchema.virtual('id').get(function () {
  return this._id ? this._id.toString() : undefined;
});

taskSchema.index({ user: 1, previousOccurrence: 1 }, {
  unique: true,
  partialFilterExpression: { previousOccurrence: { $exists: true } }
});
taskSchema.index({ user: 1, goal: 1 });

const Task = mongoose.model('Task', taskSchema);

export default Task;

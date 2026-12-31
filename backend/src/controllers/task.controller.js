import mongoose from 'mongoose';
import Task from '../models/task.model.js';
import { Goal } from '../models/workspace.model.js';
import { advanceDate, utcDateKey } from '../services/dates.js';
import { findGoalAccess } from '../services/goalAccess.js';

const taskFields = ['title', 'subtopics', 'date', 'completed', 'category', 'learnedDate', 'priority', 'deadline', 'recurrence', 'goal', 'milestone'];
const errorWithStatus = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const ownedTasks = (user) => Task.find({ user }).sort({ date: 1, createdAt: 1 });
const hasGoalFields = (fields) => 'goal' in fields || 'milestone' in fields;

function taskForResponse(task, goalAccess) {
  const data = task.toJSON();
  if (!goalAccess) {
    delete data.goal;
    delete data.milestone;
  }
  return data;
}

async function taskGoalAccess(req, fields) {
  const goalAccess = await findGoalAccess(req);
  if (!goalAccess && hasGoalFields(fields)) throw errorWithStatus(423, 'Unlock Goals to change a task’s goal link.');
  return goalAccess;
}

function taskInput(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw errorWithStatus(400, 'Invalid task data.');
  const fields = {};
  for (const name of taskFields) if (Object.hasOwn(source, name)) fields[name] = source[name];
  if ('title' in fields && (typeof fields.title !== 'string' || !fields.title.trim() || fields.title.length > 160)) {
    throw errorWithStatus(400, 'Enter a task title of up to 160 characters.');
  }
  if ('category' in fields && typeof fields.category !== 'string') throw errorWithStatus(400, 'Enter a valid category.');
  if ('completed' in fields && typeof fields.completed !== 'boolean') throw errorWithStatus(400, 'Completion must be true or false.');
  if ('subtopics' in fields && (!Array.isArray(fields.subtopics) || fields.subtopics.length > 100)) {
    throw errorWithStatus(400, 'Use up to 100 checklist items.');
  }
  for (const key of ['goal', 'milestone', 'deadline', 'learnedDate']) if (fields[key] === '') fields[key] = null;
  return fields;
}

async function checkGoal(task, user) {
  if (!task.goal && !task.milestone) return;
  const goal = task.goal && await Goal.findOne({ _id: task.goal, user });
  if (!goal) throw errorWithStatus(404, 'Goal not found.');
  if (task.milestone && !goal.milestones.id(task.milestone)) throw errorWithStatus(404, 'Milestone not found.');
}

function setRecurrenceAnchor(task) {
  if (task.recurrence !== 'monthly') return;
  if (!task.recurrenceDay || task.isModified('date')) task.recurrenceDay = Number(task.date?.slice(-2));
  if (!task.recurrenceDeadlineDay || task.isModified('deadline')) {
    task.recurrenceDeadlineDay = task.deadline ? Number(task.deadline.slice(-2)) : undefined;
  }
}

async function nextOccurrence(task) {
  if (!task.completed || !task.recurrence || task.recurrence === 'none') return;
  const date = advanceDate(task.date, task.recurrence, task.recurrenceDay);
  const deadline = task.deadline ? advanceDate(task.deadline, task.recurrence, task.recurrenceDeadlineDay) : null;
  const filter = { user: task.user, previousOccurrence: task._id };
  try {
    await Task.updateOne(filter, {
      $setOnInsert: {
        title: task.title, category: task.category, priority: task.priority, date, deadline,
        recurrence: task.recurrence, goal: task.goal, milestone: task.milestone,
        recurrenceDay: task.recurrenceDay, recurrenceDeadlineDay: task.recurrenceDeadlineDay,
        subtopics: task.subtopics.map(({ id, text }) => ({ id, text, completed: false })),
        completed: false, learnedDate: null, createdAt: new Date(), updatedAt: new Date()
      }
    }, { upsert: true, runValidators: true, timestamps: false });
  } catch (error) {
    if (error.code !== 11000 || !(await Task.exists(filter))) throw error;
  }
}

export async function getTasks(req, res, next) {
  try {
    const goalAccess = await findGoalAccess(req);
    const tasks = await ownedTasks(req.userId);
    res.json({ success: true, count: tasks.length, tasks: tasks.map((task) => taskForResponse(task, goalAccess)) });
  } catch (error) { next(error); }
}

export async function createTask(req, res, next) {
  try {
    const fields = taskInput(req.body);
    const goalAccess = await taskGoalAccess(req, fields);
    const task = new Task({ ...fields, user: req.userId });
    if (task.completed) task.learnedDate ||= utcDateKey();
    setRecurrenceAnchor(task);
    await checkGoal(task, req.userId);
    await task.save();
    await nextOccurrence(task);
    res.status(201).json({ success: true, task: taskForResponse(task, goalAccess) });
  } catch (error) { next(error); }
}

export async function updateTask(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) throw errorWithStatus(400, 'Invalid task ID.');
    const task = await Task.findOne({ _id: req.params.id, user: req.userId });
    if (!task) throw errorWithStatus(404, 'Task not found.');
    const fields = taskInput(req.body);
    const goalAccess = await taskGoalAccess(req, fields);
    task.set(fields);
    if ('completed' in fields) task.learnedDate = task.completed ? task.learnedDate || utcDateKey() : null;
    if (hasGoalFields(fields)) await checkGoal(task, req.userId);
    if ('recurrence' in fields || 'date' in fields || 'deadline' in fields) setRecurrenceAnchor(task);
    await task.save();
    if (fields.completed === true || 'recurrence' in fields) await nextOccurrence(task);
    res.json({ success: true, task: taskForResponse(task, goalAccess) });
  } catch (error) { next(error); }
}

export async function deleteTask(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) throw errorWithStatus(400, 'Invalid task ID.');
    const task = await Task.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!task) throw errorWithStatus(404, 'Task not found.');
    res.json({ success: true, id: req.params.id });
  } catch (error) { next(error); }
}

export async function bulkSyncTasks(req, res, next) {
  try {
    const incoming = req.body.tasks;
    if (Array.isArray(incoming) && incoming.length) {
      const current = await ownedTasks(req.userId);
      const keys = new Set(current.map(({ title, date }) => title.toLowerCase().trim() + '|' + date));
      const tasks = [];
      for (const value of incoming) {
        if (typeof value?.title !== 'string' || !value.title.trim()) continue;
        const fields = taskInput(value);
        fields.date ||= utcDateKey();
        const key = fields.title.toLowerCase().trim() + '|' + fields.date;
        if (keys.has(key)) continue;
        delete fields.goal;
        delete fields.milestone;
        tasks.push({ ...fields, user: req.userId });
        keys.add(key);
      }
      if (tasks.length) await Task.insertMany(tasks);
    }
    const goalAccess = await findGoalAccess(req);
    const tasks = await ownedTasks(req.userId);
    res.json({ success: true, count: tasks.length, tasks: tasks.map((task) => taskForResponse(task, goalAccess)) });
  } catch (error) { next(error); }
}

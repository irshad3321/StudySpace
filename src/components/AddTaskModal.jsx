import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { localDate } from '../lib/dates';
import { Editor, Field, Select } from './life/shared';

export default function AddTaskModal({ taskToEdit: task = {}, goals, goalAccess = false, onClose, onSave }) {
  const [values, setValues] = useState({
    title: task.title || '', date: task.date || localDate(), deadline: task.deadline || '', priority: task.priority || 'normal',
    category: task.category || 'General', recurrence: task.recurrence || 'none', goal: task.goal || '', milestone: task.milestone || ''
  });
  const [checklist, setChecklist] = useState(() => task.subtopics?.length ? task.subtopics : task.details ? [{ id: crypto.randomUUID(), text: task.details, completed: Boolean(task.completed) }] : []);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const selectedGoal = goals.find((goal) => goal.id === values.goal);
  const field = (key) => ({ value: values[key], onChange: (event) => setValues((current) => ({
    ...current, [key]: event.target.value, ...(key === 'goal' ? { milestone: '' } : {})
  })) });
  const newItem = () => ({ id: crypto.randomUUID(), text: draft.trim(), completed: false });
  const addItem = () => {
    if (!draft.trim() || checklist.length >= 100) return;
    setChecklist((current) => [...current, newItem()]);
    setDraft('');
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!values.title.trim()) return;
    setError('');
    setSaving(true);
    const subtopics = draft.trim() && checklist.length < 100 ? [...checklist, newItem()] : checklist;
    const completed = subtopics.length ? subtopics.every((entry) => entry.completed) : Boolean(task.completed);
    const { goal, milestone, ...taskFields } = values;
    try {
      await onSave({
        ...taskFields, title: values.title.trim(), deadline: values.deadline || null,
        ...(goalAccess ? { goal: selectedGoal ? goal : null,
          milestone: selectedGoal?.milestones.some((entry) => entry.id === milestone) ? milestone : null } : {}),
        subtopics, completed, learnedDate: completed ? task.learnedDate || localDate() : null
      }, task.id || task._id);
      onClose();
    } catch (error) { setError(error.message); } finally { setSaving(false); }
  };

  return <Editor title={task.id ? 'Edit task' : 'New task'} onClose={onClose} onSubmit={submit} saving={saving} error={error}>
    <div className="life-form-grid">
      <Field label="Task title" wide><input autoFocus required maxLength={160} {...field('title')} /></Field>
      <Field label="Scheduled date"><input required type="date" {...field('date')} /></Field>
      <Field label="Deadline"><input type="date" {...field('deadline')} /></Field>
      <Field label="Priority"><Select {...field('priority')}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></Select></Field>
      <Field label="Category"><input maxLength={70} {...field('category')} /></Field>
      <Field label="Repeat when completed"><Select {...field('recurrence')}><option value="none">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></Select></Field>
      {goalAccess && <Field label="Goal"><Select {...field('goal')}><option value="">No goal</option>{goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</Select></Field>}
      {goalAccess && selectedGoal?.milestones.length > 0 && <Field label="Milestone" wide><Select {...field('milestone')}><option value="">No milestone</option>{selectedGoal.milestones.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}</Select></Field>}
      <div className="wide">
        <div className="life-panel-head"><h3>Checklist</h3></div>
        {checklist.map((entry) => <div key={entry.id} className="life-check-editor"><input type="checkbox" checked={entry.completed} aria-label={'Complete ' + entry.text} onChange={(event) => setChecklist((current) => current.map((item) => item.id === entry.id ? { ...item, completed: event.target.checked } : item))} /><span>{entry.text}</span><button type="button" className="life-icon-button" aria-label={'Remove ' + entry.text} onClick={() => setChecklist((current) => current.filter((item) => item.id !== entry.id))}><Trash2 size={16} /></button></div>)}
        <div className="life-add-check"><input aria-label="New checklist item" value={draft} maxLength={300} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addItem(); } }} /><button className="btn-secondary" type="button" disabled={checklist.length >= 100} onClick={addItem}><Plus size={15} /> Add</button></div>
      </div>
    </div>
  </Editor>;
}

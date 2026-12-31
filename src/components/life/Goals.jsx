import { ArrowUpRight, CalendarDays, Check, KeyRound, LockKeyhole, Plus, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatDate } from '../../lib/dates';
import { Editor, Empty, Field, PageTitle, Select } from './shared';

export function GoalEditor({ item, close, save, remove }) {
  const [goal, setGoal] = useState({
    title: item.title || '', description: item.description || '', category: item.category || 'Personal',
    targetDate: item.targetDate || '', progress: item.progress || 0, milestones: item.milestones || []
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const field = (key) => ({ value: goal[key], onChange: (event) => setGoal((current) => ({ ...current, [key]: event.target.value })) });
  const milestoneUpdate = (index, fields) => setGoal((current) => ({
    ...current, milestones: current.milestones.map((entry, i) => index === i ? { ...entry, ...fields } : entry)
  }));
  const commit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await save('goals', { ...goal, targetDate: goal.targetDate || null, progress: Number(goal.progress), milestones: goal.milestones.map(({ _id, title, targetDate, completed }) => ({ _id, title, targetDate: targetDate || null, completed })) }, item.id);
      close();
    } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  const deleteGoal = async () => {
    if (!window.confirm('Delete this goal? Linked tasks will be kept.')) return;
    setSaving(true);
    try { await remove('goals', item.id); close(); } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  return <Editor title={item.id ? 'Edit goal' : 'New goal'} onClose={close} onSubmit={commit} onDelete={item.id && deleteGoal} saving={saving} error={error}>
    <div className="life-form-grid">
      <Field label="Title" wide><input autoFocus required maxLength={160} {...field('title')} /></Field>
      <Field label="Description" wide><textarea rows={3} maxLength={4000} {...field('description')} /></Field>
      <Field label="Category"><Select {...field('category')}><option>Personal</option><option>Professional</option>{!['Personal', 'Professional'].includes(goal.category) && <option>{goal.category}</option>}</Select></Field>
      <Field label="Target date"><input type="date" {...field('targetDate')} /></Field>
      <Field label="Progress (%)"><input type="number" min={0} max={100} required {...field('progress')} /></Field>
      <div className="wide">
        <div className="life-panel-head"><h3>Milestones</h3><button type="button" className="life-text-button" disabled={goal.milestones.length >= 100} onClick={() => setGoal((current) => ({ ...current, milestones: [...current.milestones, { key: crypto.randomUUID(), title: '', completed: false }] }))}><Plus size={15} /> Add milestone</button></div>
        {goal.milestones.map((milestone, index) => <div className="life-milestone-editor" key={milestone.id || milestone._id || milestone.key}>
          <input type="checkbox" aria-label="Milestone completed" checked={milestone.completed} onChange={(event) => milestoneUpdate(index, { completed: event.target.checked })} />
          <input aria-label="Milestone title" required maxLength={160} value={milestone.title} onChange={(event) => milestoneUpdate(index, { title: event.target.value })} />
          <input type="date" aria-label="Milestone target date" value={milestone.targetDate || ''} onChange={(event) => milestoneUpdate(index, { targetDate: event.target.value })} />
          <button type="button" className="life-icon-button" aria-label="Remove milestone" onClick={() => setGoal((current) => ({ ...current, milestones: current.milestones.filter((_, i) => i !== index) }))}><Trash2 size={16} /></button>
        </div>)}
      </div>
    </div>
  </Editor>;
}

export default function Goals({ goals, tasks, edit, addTask, openTask, onLock, onPasswordSettings }) {
  return <>
    <PageTitle title="Goals" subtitle="Set a direction, then give it milestones and actionable tasks.">
      <div className="life-page-actions">
        <button type="button" className="btn-secondary" aria-haspopup="dialog" onClick={onPasswordSettings}><KeyRound size={16} /> Password settings</button>
        <button type="button" className="btn-secondary" onClick={onLock}><LockKeyhole size={16} /> Lock Goals</button>
        <button type="button" className="btn-primary" onClick={() => edit('goals')}><Plus size={17} /> New goal</button>
      </div>
    </PageTitle>
    {goals.length ? <div className="life-card-grid">{goals.map((goal) => {
      const linkedTasks = tasks.filter((task) => task.goal === goal.id);
      return <article className="life-card life-record-card" key={goal.id}>
        <div className="life-record-top"><span className="life-icon-box teal"><Target size={21} /></span><button className="life-icon-button" aria-label={'Edit ' + goal.title} onClick={() => edit('goals', goal)}><ArrowUpRight size={19} /></button></div>
        <h2><button onClick={() => edit('goals', goal)}>{goal.title}</button></h2>
        <p>{goal.description}</p>
        <span className="life-meta"><CalendarDays size={15} /> {goal.category}{goal.targetDate ? ' · ' + formatDate(goal.targetDate) : ''}</span>
        <div className="life-goal-progress"><progress value={goal.progress} max={100} aria-label="Goal progress" /><strong>{goal.progress}%</strong></div>
        {goal.milestones.length > 0 && <ul className="life-milestones">{goal.milestones.map((milestone) => <li key={milestone.id || milestone._id}>{milestone.completed ? <Check size={15} /> : <span className="life-circle" />}{milestone.title}{milestone.targetDate && <small>{formatDate(milestone.targetDate)}</small>}</li>)}</ul>}
        {linkedTasks.length > 0 && <div className="life-linked-tasks">{linkedTasks.map((task) => <button key={task.id} className="life-text-button" onClick={() => openTask(task)}>{task.completed && <Check size={14} />}{task.title}</button>)}</div>}
        <button className="life-text-button" onClick={() => addTask({ goal: goal.id })}><Plus size={15} /> Add linked task</button>
      </article>;
    })}</div> : <div className="life-card"><Empty icon={Target} title="No goals yet">Create a goal to track its progress and milestones.</Empty></div>}
  </>;
}

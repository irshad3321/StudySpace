import { ArrowRight, ArrowUpRight, CalendarDays, Check, FileText, ListTodo, LockKeyhole, Plus, Video } from 'lucide-react';
import daylight from '../../assets/dashboard-daylight.jpg';
import twilight from '../../assets/dashboard-twilight.jpg';
import { dashboardTaskCounts, formatDate, formatTime, onDay, shiftDate } from '../../lib/dates';
import { Empty } from './shared';

const kindLabels = { event: 'Event', meeting: 'Meeting', task: 'Task' };

function Metric({ icon: Icon, label, value, color, onClick }) {
  return <button className="life-metric" type="button" onClick={onClick}>
    <span className={'life-icon-box ' + color}><Icon size={18} /></span>
    <span className="life-metric-copy"><span className="life-metric-label">{label}</span><strong>{value}</strong></span>
    <ArrowUpRight size={15} className="life-card-arrow" aria-hidden="true" />
  </button>;
}

function Panel({ title, action, onAction, className = '', children }) {
  return <section className={'life-card life-panel ' + className}>
    <div className="life-panel-head"><h2>{title}</h2>{action && <button type="button" onClick={onAction} className="life-text-button">{action}<ArrowRight size={13} /></button>}</div>
    {children}
  </section>;
}

function FocusRow({ entry, open }) {
  const timing = entry.startTime ? formatTime(entry.startTime) : entry.kind === 'task' ? 'Anytime' : 'All day';
  const detail = entry.kind === 'task' ? entry.category || 'Task' : kindLabels[entry.kind];
  return <button className={'life-focus-row ' + entry.color} type="button" onClick={open}>
    <span className="life-focus-time">{timing}</span>
    <span className="life-focus-dot" aria-hidden="true" />
    <span className="life-focus-copy"><strong>{entry.title}</strong><small>{detail}</small></span>
    <ArrowUpRight size={15} className="life-card-arrow" aria-hidden="true" />
  </button>;
}

function ScheduleRow({ entry, open }) {
  const Icon = entry.kind === 'meeting' ? Video : CalendarDays;
  return <button className="life-feed-row" type="button" onClick={open}>
    <span className={'life-icon-box ' + entry.color}><Icon size={17} /></span>
    <span><strong>{entry.title}</strong><small>{formatDate(entry.date)} · {formatTime(entry.startTime)}</small></span>
    <ArrowRight size={14} className="life-card-arrow" aria-hidden="true" />
  </button>;
}

function WeekActivity({ tasks, today }) {
  const counts = new Map();
  for (const task of tasks) {
    const day = task.learnedDate || task.date;
    if (task.completed && day) counts.set(day, (counts.get(day) || 0) + 1);
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(today, index - 6);
    return { date, count: counts.get(date) || 0 };
  });
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const max = Math.max(1, ...days.map((day) => day.count));
  return <>
    <div className="life-week-total"><strong>{total}</strong><span>{total === 1 ? 'task' : 'tasks'} completed</span></div>
    <ul className="life-week-chart" aria-label="Tasks completed over the last seven days">
      {days.map(({ date, count }) => {
        const label = formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' }) + ' · ' + count + ' completed';
        return <li key={date} title={label} aria-label={label} data-today={date === today} data-empty={count === 0}>
          <div className="life-week-track"><span style={{ '--bar-fill': (count / max * 100) + '%' }} /></div>
          <small>{formatDate(date, { weekday: 'short' })}</small>
        </li>;
      })}
    </ul>
  </>;
}

export default function Dashboard({ today, name, tasks, documents, agenda, reminders, navigate, openEntry, addTask }) {
  const { pending, overdue, finished } = dashboardTaskCounts(tasks, today);
  const todaysSchedule = agenda.filter((entry) => entry.kind !== 'task' && onDay(entry, today));
  const upcoming = agenda.filter((entry) => entry.kind !== 'task' && entry.date > today);
  const focus = [...todaysSchedule, ...pending.map((task) => ({ ...task, kind: 'task', color: 'violet' }))];
  const total = pending.length + finished.length;
  const progress = total ? Math.round(finished.length / total * 100) : 0;
  const firstName = name.trim().split(/\s+/)[0] || 'there';

  return <div className="life-dashboard">
    <section className="life-hero" style={{ '--life-daylight': 'url(' + daylight + ')', '--life-twilight': 'url(' + twilight + ')' }}>
      <div className="life-hero-text">
        <div className="life-hero-date"><CalendarDays size={15} /> {formatDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1>Welcome back, {firstName}.</h1>
        <div className="life-hero-actions">
          <button type="button" className="btn-primary" onClick={addTask}><Plus size={16} /> New task</button>
          <button type="button" className="life-hero-link" onClick={() => navigate('calendar')}>View calendar <ArrowRight size={15} /></button>
        </div>
      </div>
    </section>

    <section className="life-overview life-card" aria-label="Workspace overview">
      <Metric icon={ListTodo} label="Tasks due today" value={pending.length} color="violet" onClick={() => navigate('tasks')} />
      <Metric icon={Video} label="Meetings today" value={todaysSchedule.filter((item) => item.kind === 'meeting').length} color="blue" onClick={() => navigate('meetings')} />
      <Metric icon={LockKeyhole} label="Goals" value="Locked" color="teal" onClick={() => navigate('goals')} />
      <Metric icon={FileText} label="Documents" value={documents.length} color="amber" onClick={() => navigate('documents')} />
    </section>

    <div className="life-dashboard-grid">
      <div className="life-dashboard-column">
        <Panel title="Today’s focus" action="Calendar" onAction={() => navigate('calendar')}>
          {focus.length ? <div className="life-focus-list">{focus.slice(0, 6).map((entry) =>
            <FocusRow key={entry.kind + (entry.id || entry._id)} entry={entry} open={() => openEntry(entry)} />)}</div> :
            <Empty icon={CalendarDays} title="Nothing planned for today">Add a task or event to start planning your day.</Empty>}
        </Panel>
        <Panel title="Recent documents" action="View all" onAction={() => navigate('documents')}>
          {documents.length ? documents.slice(0, 4).map((document) => <button className="life-feed-row" type="button" key={document.id} onClick={() => openEntry({ ...document, kind: 'document' })}>
            <span className="life-icon-box amber"><FileText size={17} /></span>
            <span><strong>{document.title}</strong><small>{document.filename.split('.').pop().toUpperCase()} · {document.category}</small></span>
            <ArrowRight size={14} className="life-card-arrow" aria-hidden="true" />
          </button>) : <Empty icon={FileText} title="No documents yet"><button type="button" className="life-text-button" onClick={() => navigate('documents')}>Go to documents <ArrowRight size={13} /></button></Empty>}
        </Panel>
      </div>
      <div className="life-dashboard-column">
        <Panel title="Today’s activity" action="Tasks" onAction={() => navigate('tasks')}>
          <div className="life-progress-summary">
            <div className="life-ring" role="img" aria-label={progress + '% of today’s tasks complete'} style={{ '--progress': progress + '%' }}><strong>{progress}%</strong></div>
            <dl className="life-activity-stats">
              <div className="teal"><dt>Completed</dt><dd>{finished.length}</dd></div>
              <div><dt>Remaining today</dt><dd>{pending.length}</dd></div>
              <div className="rose"><dt>Overdue</dt><dd>{overdue.length}</dd></div>
            </dl>
          </div>
        </Panel>
        <Panel title="Goals" action="Open Goals" onAction={() => navigate('goals')}>
          <Empty icon={LockKeyhole} title="Goals are locked" />
        </Panel>
      </div>
      <div className="life-dashboard-column life-dashboard-column-secondary">
        <Panel title="Upcoming" action="Calendar" onAction={() => navigate('calendar')}>
          {upcoming.length ? upcoming.slice(0, 4).map((entry) => <ScheduleRow key={entry.kind + entry.id} entry={entry} open={() => openEntry(entry)} />) :
            <Empty icon={CalendarDays} title="Nothing upcoming">Future events and meetings will show here.</Empty>}
          {reminders.length > 0 && <div className="life-dashboard-reminders"><button className="life-text-button" type="button" onClick={() => navigate('calendar')}>{reminders.length} active {reminders.length === 1 ? 'reminder' : 'reminders'} <ArrowRight size={13} /></button></div>}
        </Panel>
        <Panel title="Last 7 days">
          <WeekActivity tasks={tasks} today={today} />
          {total > 0 && finished.length === total && <p className="life-week-status"><Check size={14} /> All of today’s tasks are complete</p>}
        </Panel>
      </div>
    </div>
  </div>;
}

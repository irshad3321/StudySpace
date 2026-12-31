import { CalendarDays, ChevronLeft, ChevronRight, Flag, Plus, Video } from 'lucide-react';
import { useState } from 'react';
import { formatDate, formatTime, localDate, onDate, onDay, shiftDate } from '../../lib/dates';
import { publicHolidaysOn, publicHolidaySource } from '../../lib/publicHolidays';
import { Empty, PageTitle } from './shared';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const startOfWeek = (key) => shiftDate(key, -((onDate(key).getDay() + 6) % 7));

function moveMonth(key, amount) {
  const day = onDate(key);
  day.setDate(1);
  day.setMonth(day.getMonth() + amount);
  return localDate(day);
}

function getDays(view, date) {
  if (view === 'Day') return [date];
  if (view === 'Week') return Array.from({ length: 7 }, (_, index) => shiftDate(startOfWeek(date), index));
  const first = moveMonth(date, 0);
  const last = shiftDate(moveMonth(first, 1), -1);
  const start = startOfWeek(first);
  const count = shiftDate(start, 34) >= last ? 35 : 42;
  return Array.from({ length: count }, (_, index) => shiftDate(start, index));
}

export function CalendarEntry({ record, compact, onClick }) {
  return <button type="button" className={'life-calendar-entry ' + (record.completed ? 'completed' : '') + ' ' + record.color} onClick={onClick} title={record.title}>
    {record.kind === 'meeting' ? <Video size={13} /> : <i />}
    {compact && record.startTime && <small>{record.startTime}</small>}
    <span>{record.title}</span>
    {!compact && <small>{record.kind === 'task' ? 'Task deadline' : formatTime(record.startTime) + (record.endTime ? ' – ' + formatTime(record.endTime) : '')}</small>}
  </button>;
}

export function CalendarHoliday({ name, compact }) {
  return <div className="life-calendar-entry life-calendar-holiday">
    <Flag size={13} aria-hidden="true" />
    <span>{name}</span>
    {!compact && <small>Public holiday</small>}
  </div>;
}

export default function Calendar({ today, agenda, openEntry, onSchedule }) {
  const [date, setDate] = useState(today);
  const [view, setView] = useState('Month');
  const days = getDays(view, date);
  const selected = agenda.filter((entry) => onDay(entry, date));
  const selectedHolidays = publicHolidaysOn(date);
  const holidaySource = publicHolidaySource(date);
  const pastDay = date < today;
  const schedule = (day) => {
    setDate(day);
    onSchedule(day);
  };
  const move = (amount) => setDate(view === 'Month' ? moveMonth(date, amount) : shiftDate(date, amount * (view === 'Week' ? 7 : 1)));
  const period = view === 'Day' ? formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' }) :
    view === 'Week' ? formatDate(days[0]) + ' – ' + formatDate(days[6]) : formatDate(date, { month: 'long', year: 'numeric' });

  return <>
    <PageTitle title="Calendar" subtitle="Select today or a future date to schedule an event or meeting." />
    <div className="life-card life-calendar">
      <div className="life-calendar-toolbar">
        <div className="life-calendar-control">
          <button className="life-icon-button" aria-label="Previous period" onClick={() => move(-1)}><ChevronLeft size={19} /></button>
          <h2>{view === 'Day' ? <button type="button" className="life-calendar-period" aria-label={(pastDay ? 'View ' : 'Schedule for ') + period}
            aria-haspopup="dialog" onClick={() => schedule(date)}>{period}{!pastDay && <Plus size={15} aria-hidden="true" />}</button> : period}</h2>
          <button className="life-icon-button" aria-label="Next period" onClick={() => move(1)}><ChevronRight size={19} /></button>
          <button className="btn-secondary" onClick={() => setDate(today)}>Today</button>
        </div>
        <div className="life-calendar-view-controls">
          {holidaySource ? <a className="life-calendar-holiday-key" href={holidaySource} target="_blank" rel="noreferrer"
            title="Published holidays for central government offices in Delhi and New Delhi">
            <Flag size={13} aria-hidden="true" /> India · Central government holidays
          </a> : <span className="life-calendar-holiday-key">
            <Flag size={13} aria-hidden="true" /> India · National holidays
          </span>}
          <div className="life-segments" role="group" aria-label="Calendar view">
            {['Month', 'Week', 'Day'].map((option) => <button type="button" key={option} aria-pressed={option === view} onClick={() => setView(option)}>{option}</button>)}
          </div>
        </div>
      </div>
      {view === 'Day' ? <div className="life-calendar-day-view">
        {selectedHolidays.map((name) => <CalendarHoliday key={name} name={name} />)}
        {selected.map((entry) => <CalendarEntry key={entry.kind + entry.id} record={entry} onClick={() => openEntry(entry)} />)}
        {!selected.length && !selectedHolidays.length &&
          <Empty icon={CalendarDays} title="Nothing scheduled for this day" />}
      </div> : <div className="life-calendar-scroll">
        <div className={'life-calendar-grid ' + view.toLowerCase()}>
          {weekdays.map((name) => <div key={name} className="life-weekday">{name}</div>)}
          {days.map((day) => {
            const entries = agenda.filter((entry) => onDay(entry, day));
            const holidays = publicHolidaysOn(day);
            const holidayNames = holidays.join(', ');
            const limit = view === 'Month' ? Math.max(0, 3 - holidays.length) : entries.length;
            const past = day < today;
            return <div key={day} className={'life-calendar-day' + (day === date ? ' selected' : '') + (past ? ' past' : '') + (view === 'Month' && day.slice(0, 7) !== date.slice(0, 7) ? ' outside' : '')}>
              <button type="button" className="life-day-target" aria-label={(past ? 'View ' : 'Schedule for ') + formatDate(day, { dateStyle: 'full' }) + (holidayNames ? ' · ' + holidayNames : '')}
                title={holidayNames || undefined}
                aria-current={day === today ? 'date' : undefined} aria-haspopup="dialog" onClick={() => schedule(day)}>
                <span className={'life-day-number' + (day === today ? ' current' : '')}>{Number(day.slice(-2))}</span>
              </button>
              {holidays.map((name) => <CalendarHoliday key={name} name={name} compact />)}
              {entries.slice(0, limit).map((entry) => <CalendarEntry key={entry.kind + entry.id} record={entry} compact onClick={() => openEntry(entry)} />)}
              {entries.length > limit && <button type="button" className="life-text-button life-calendar-more" aria-haspopup="dialog" onClick={() => schedule(day)}>+{entries.length - limit} more</button>}
            </div>;
          })}
        </div>
      </div>}
    </div>
  </>;
}

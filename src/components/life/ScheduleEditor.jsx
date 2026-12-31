import { useState } from 'react';
import { formatDate } from '../../lib/dates';
import { publicHolidaysOn } from '../../lib/publicHolidays';
import { CalendarEntry, CalendarHoliday } from './Calendar';
import { Editor, Field, Select } from './shared';

const asText = (value) => value ?? '';

export default function ScheduleEditor({ collection, item, today, save, remove, close, calendarDate, dayEntries = [], onOpenEntry }) {
  const [kind, setKind] = useState(collection);
  const meeting = kind === 'meetings';
  const [values, setValues] = useState({
    title: asText(item.title), description: asText(item.description), date: item.date || today,
    endDate: asText(item.endDate), startTime: item.startTime || (meeting ? '09:00' : ''),
    endTime: item.endTime || (meeting ? '10:00' : ''), category: item.category || 'Personal',
    color: item.color || 'violet', reminderMinutes: asText(item.reminderMinutes),
    participants: Array.isArray(item.participants) ? item.participants.join(', ') : '',
    location: asText(item.location), link: asText(item.link), notes: asText(item.notes)
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const update = (key) => ({ value: values[key], onChange: (event) => setValues((current) => ({ ...current, [key]: event.target.value })) });
  const chooseType = (next) => {
    setKind(next);
    setError('');
    if (next === 'meetings') {
      setValues((current) => current.startTime ? current :
        { ...current, startTime: '09:00', endTime: current.endTime || '10:00' });
    }
  };
  const commit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const { title, description, date, endDate, startTime, endTime, category, color, reminderMinutes, participants, location, link, notes } = values;
    const shared = { title, description, date, startTime, endTime, reminderMinutes: reminderMinutes === '' ? null : Number(reminderMinutes) };
    try {
      await save(kind, meeting
        ? { ...shared, participants: participants.split(',').map((value) => value.trim()).filter(Boolean), location, link, notes }
        : { ...shared, endDate: endDate || null, category, color }, item.id);
      close();
    } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  const deleteItem = async () => {
    if (!window.confirm('Delete this ' + (meeting ? 'meeting' : 'event') + '?')) return;
    setSaving(true);
    try { await remove(kind, item.id); close(); } catch (error) { setError(error.message); } finally { setSaving(false); }
  };
  const details = <>
    {calendarDate && <Field label="Description" wide><textarea rows={3} maxLength={4000} {...update('description')} /></Field>}
    {calendarDate && !meeting && <Field label="End date"><input type="date" min={values.date} {...update('endDate')} /></Field>}
    {meeting ? <>
      <Field label="Participants (comma separated)" wide><input {...update('participants')} /></Field>
      <Field label="Location"><input maxLength={250} {...update('location')} /></Field>
      <Field label="Meeting link"><input type="url" maxLength={1500} {...update('link')} /></Field>
      <Field label="Meeting notes" wide><textarea rows={3} maxLength={8000} {...update('notes')} /></Field>
    </> : <>
      <Field label="Category"><input maxLength={70} list="event-categories" {...update('category')} /><datalist id="event-categories">{['Personal', 'Birthday', 'Family', 'Celebration', 'Appointment', 'Deadline', 'Work'].map((category) => <option key={category}>{category}</option>)}</datalist></Field>
      <Field label="Colour"><Select {...update('color')}>{['violet', 'blue', 'teal', 'amber', 'rose'].map((color) => <option key={color} value={color}>{color[0].toUpperCase() + color.slice(1)}</option>)}</Select></Field>
    </>}
    <Field label="In-app reminder (minutes before)" wide><input type="number" min={0} max={10080} placeholder="Leave blank for no reminder" {...update('reminderMinutes')} /></Field>
  </>;
  const type = meeting ? 'meeting' : 'event';
  const title = calendarDate ? formatDate(calendarDate, { dateStyle: 'full' }) : (item.id ? 'Edit ' : 'New ') + type;
  const holidays = calendarDate ? publicHolidaysOn(calendarDate) : [];

  return <Editor title={title} onClose={close} onSubmit={commit} onDelete={item.id ? deleteItem : null} saving={saving} error={error}
    submitText={calendarDate ? 'Schedule ' + type : 'Save'}>
    <div className="life-form-grid">
      {holidays.length > 0 && <div className="life-calendar-popup-holidays wide">
        {holidays.map((name) => <CalendarHoliday key={name} name={name} />)}
      </div>}
      {calendarDate && <div className="life-segments wide" role="group" aria-label="Schedule type">
        <button type="button" aria-pressed={!meeting} disabled={saving} onClick={() => chooseType('events')}>Event</button>
        <button type="button" aria-pressed={meeting} disabled={saving} onClick={() => chooseType('meetings')}>Meeting</button>
      </div>}
      <Field label="Title" wide><input autoFocus required maxLength={160} {...update('title')} /></Field>
      {!calendarDate && <>
        <Field label="Description" wide><textarea rows={3} maxLength={4000} {...update('description')} /></Field>
        <Field label={meeting ? 'Date' : 'Start date'}><input type="date" required {...update('date')} /></Field>
        {!meeting && <Field label="End date"><input type="date" min={values.date} {...update('endDate')} /></Field>}
      </>}
      <Field label="Start time"><input type="time" required={meeting} {...update('startTime')} /></Field>
      <Field label="End time"><input type="time" required={meeting} {...update('endTime')} /></Field>
      {calendarDate ? <details className="life-calendar-options wide" onInvalidCapture={(event) => { event.currentTarget.open = true; }}>
        <summary>More options</summary>
        <div className="life-form-grid">{details}</div>
      </details> : details}
      {calendarDate && dayEntries.length > 0 && <details className="life-calendar-options wide">
        <summary>{dayEntries.length} scheduled</summary>
        <div className="life-calendar-popup-entries">
          {dayEntries.map((entry) => <CalendarEntry key={entry.kind + entry.id} record={entry} onClick={() => { if (!saving) onOpenEntry(entry); }} />)}
        </div>
      </details>}
    </div>
  </Editor>;
}

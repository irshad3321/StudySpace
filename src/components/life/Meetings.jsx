import { ArrowUpRight, CalendarDays, Link2, MapPin, Plus, Users, Video } from 'lucide-react';
import { useState } from 'react';
import { formatDate, formatTime } from '../../lib/dates';
import { Empty, PageTitle } from './shared';

export default function Meetings({ meetings, today, edit }) {
  const [filter, setFilter] = useState('Upcoming');
  const visible = meetings.filter((meeting) => filter === 'Upcoming' ? meeting.date >= today : meeting.date < today);
  return <>
    <PageTitle title="Meetings" subtitle="Keep conversations, participants and meeting notes together.">
      <button className="btn-primary" onClick={() => edit('meetings')}><Plus size={17} /> New meeting</button>
    </PageTitle>
    <div className="life-segments life-list-filters">
      {['Upcoming', 'Past'].map((option) => <button key={option} aria-pressed={filter === option} onClick={() => setFilter(option)}>{option}</button>)}
    </div>
    {visible.length ? <div className="life-card-grid">{visible.map((meeting) => <article className="life-card life-record-card" key={meeting.id}>
      <div className="life-record-top"><span className="life-icon-box blue"><Video size={20} /></span><button className="life-icon-button" aria-label={'Edit ' + meeting.title} onClick={() => edit('meetings', meeting)}><ArrowUpRight size={19} /></button></div>
      <h2><button onClick={() => edit('meetings', meeting)}>{meeting.title}</button></h2>
      <p>{meeting.description}</p>
      <span className="life-meta"><CalendarDays size={15} /> {formatDate(meeting.date)} · {formatTime(meeting.startTime)}–{formatTime(meeting.endTime)}</span>
      {meeting.participants.length > 0 && <span className="life-meta"><Users size={15} /> {meeting.participants.join(', ')}</span>}
      {meeting.location && <span className="life-meta"><MapPin size={15} /> {meeting.location}</span>}
      {meeting.link && <a href={meeting.link} target="_blank" rel="noreferrer" className="life-text-button"><Link2 size={15} /> Open meeting link</a>}
    </article>)}</div> : <div className="life-card"><Empty icon={Video} title={'No ' + filter.toLowerCase() + ' meetings'}>{filter === 'Upcoming' && 'Schedule a meeting to add it to your calendar.'}</Empty></div>}
  </>;
}

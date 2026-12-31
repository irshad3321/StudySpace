import { ArrowUpRight, Bell, CalendarDays, FileText, ListTodo, Menu, Moon, NotebookPen, Plus, Search, Sun, Target, Video, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { formatDate, formatTime } from '../lib/dates';

const names = { dashboard: 'Dashboard', assistant: 'AI Assistant', calendar: 'Calendar', tasks: 'Tasks', meetings: 'Meetings', goals: 'Goals', expenses: 'Expense Tracker', documents: 'Documents', notes: 'Notes', settings: 'Settings' };
const resources = [
  { key: 'tasks', kind: 'task', label: 'Task', icon: ListTodo, color: 'violet' },
  { key: 'events', kind: 'event', label: 'Event', icon: CalendarDays, color: 'violet' },
  { key: 'meetings', kind: 'meeting', label: 'Meeting', icon: Video, color: 'blue' },
  { key: 'goals', kind: 'goal', label: 'Goal', icon: Target, color: 'teal' },
  { key: 'documents', kind: 'document', label: 'Document', icon: FileText, color: 'amber' },
  { key: 'notes', kind: 'note', label: 'Note', icon: NotebookPen, color: 'violet' }
];

function findMatches(records, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return resources.flatMap((resource) => records[resource.key].filter((item) => {
    const searchable = [item.title, item.category, item.filename, resource.label].filter(Boolean).join(' ').toLowerCase();
    return words.every((word) => searchable.includes(word));
  }).map((item) => ({ item, resource })));
}

function SearchResults({ id, listRef, matches, onSelect, onKeyDown }) {
  const shown = matches.slice(0, 12);
  return <section id={id} className="life-card life-inline-search-results" aria-labelledby={id + '-title'} onKeyDown={onKeyDown}>
    <div className="life-inline-search-heading">
      <h2 id={id + '-title'}>Search results</h2>
      <span role="status">
        {matches.length > shown.length ? `Showing ${shown.length} of ${matches.length}` :
          `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}
      </span>
    </div>
    {shown.length ? <ul ref={listRef}>{shown.map(({ item, resource }) => <li key={resource.kind + (item.id || item._id)}>
      <button type="button" className="life-feed-row" onClick={() => onSelect({ item, resource })}>
        <span className={'life-icon-box ' + resource.color}><resource.icon size={16} /></span>
        <span><strong>{item.title || 'Untitled note'}</strong><small>{item.filename || resource.label}</small></span>
        <ArrowUpRight size={15} className="life-card-arrow" aria-hidden="true" />
      </button>
    </li>)}</ul> : <p>Try another title, category, or filename.</p>}
  </section>;
}

export default function Header({ active, onOpenSidebar, today, dark, onTheme, reminders, openEntry, records, onCreate, loading }) {
  const [popup, setPopup] = useState(null);
  const [query, setQuery] = useState('');
  const panel = useRef(null);
  const searchField = useRef(null);
  const searchResults = useRef(null);
  const resultsId = useId();
  const createTrigger = useRef(null);
  const reminderTrigger = useRef(null);
  const showResults = !loading && Boolean(query.trim());
  const matches = showResults ? findMatches(records, query) : [];

  useEffect(() => {
    if (!popup) return;
    const outside = (event) => {
      if (!panel.current?.contains(event.target)) setPopup(null);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      setPopup(null);
      (popup === 'create' ? createTrigger : reminderTrigger).current?.focus();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, [popup]);

  useEffect(() => {
    const shortcut = (event) => {
      if (loading || document.querySelector('dialog[open]')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPopup(null);
        searchField.current?.focus();
        searchField.current?.select();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [loading]);

  const togglePopup = (value) => setPopup((current) => current === value ? null : value);
  const clearSearch = () => {
    setQuery('');
    searchField.current?.focus();
  };
  const selectResult = ({ item, resource }) => {
    setQuery('');
    openEntry({ ...item, kind: resource.kind });
  };
  const searchKeyDown = (event) => {
    if (event.key === 'Escape' && query) {
      event.preventDefault();
      clearSearch();
    } else if (event.key === 'ArrowDown' && event.target === searchField.current && matches.length) {
      event.preventDefault();
      searchResults.current?.querySelector('button')?.focus();
    }
  };

  return <>
    <header className="top-header life-header">
      <div className="header-left">
        <button type="button" className="mobile-menu-btn" onClick={onOpenSidebar} aria-label="Open navigation"><Menu size={21} /></button>
        <span className="life-header-page">{names[active]}</span>
      </div>
      <form className="life-header-search" role="search" aria-label="Workspace" onKeyDown={searchKeyDown}
        onSubmit={(event) => { event.preventDefault(); if (matches[0]) selectResult(matches[0]); }}>
        <Search size={16} aria-hidden="true" />
        <input ref={searchField} type="search" value={query} placeholder="Search workspace" aria-label="Search workspace"
          aria-keyshortcuts="Control+K Meta+K" aria-controls={showResults ? resultsId : undefined} disabled={loading}
          onChange={(event) => setQuery(event.target.value)} />
        {query ? <button className="life-search-clear" type="button" onClick={clearSearch} aria-label="Clear search"><X size={15} /></button> :
          <kbd aria-hidden="true">Ctrl K</kbd>}
      </form>
      <div className="life-header-actions" ref={panel}>
        <span className="life-header-date"><CalendarDays size={15} /> {formatDate(today, { month: 'short', day: 'numeric' })}</span>
        <button type="button" className="life-icon-button life-theme-button" title={dark ? 'Use light theme' : 'Use dark theme'} aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={onTheme}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <div className="life-notifications">
          <button ref={reminderTrigger} type="button" className="life-icon-button life-bell" aria-label="Reminders" aria-expanded={popup === 'reminders'} onClick={() => togglePopup('reminders')}><Bell size={18} />{reminders.length > 0 && <i />}</button>
          {popup === 'reminders' && <section className="life-notification-menu"><h2>Reminders</h2>
            {reminders.length ? reminders.map((entry) => <button type="button" key={entry.kind + entry.id} onClick={() => { openEntry(entry); setPopup(null); }}><strong>{entry.title}</strong><small>{formatDate(entry.date)} · {formatTime(entry.startTime)}</small></button>) : <p>No active reminders.</p>}
          </section>}
        </div>
        <div className="life-create-wrap">
          <button ref={createTrigger} type="button" className="btn-primary life-create-button" aria-label="Create new item" aria-expanded={popup === 'create'} disabled={loading} onClick={() => togglePopup('create')}><Plus size={17} /><span>New</span></button>
          {popup === 'create' && <section className="life-notification-menu life-create-menu" aria-label="Create new item">
            {resources.map(({ key, label, icon: Icon }) => <button key={key} type="button" onClick={() => { setPopup(null); onCreate(key); }}><Icon size={16} /><span>{label}</span></button>)}
          </section>}
        </div>
      </div>
    </header>
    {showResults && <SearchResults id={resultsId} listRef={searchResults} matches={matches} onSelect={selectResult} onKeyDown={searchKeyDown} />}
  </>;
}

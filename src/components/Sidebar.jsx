import { CalendarDays, FileText, Layers3, LayoutDashboard, ListTodo, LogOut, NotebookPen, Settings, Sparkles, Target, Video, Wallet, X } from 'lucide-react';

const navigation = [
  { label: 'Workspace', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'tasks', label: 'Tasks', icon: ListTodo },
    { id: 'meetings', label: 'Meetings', icon: Video },
    { id: 'goals', label: 'Goals', icon: Target },
    { id: 'expenses', label: 'Expense Tracker', icon: Wallet },
    { id: 'assistant', label: 'AI Assistant', icon: Sparkles }
  ] },
  { label: 'Library', items: [
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'notes', label: 'Notes', icon: NotebookPen }
  ] }
];

export default function Sidebar({ isOpen, onClose, activeNav, onSelectNav, user, logout }) {
  const name = user.name || 'Personal';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const select = (id) => { onSelectNav(id); onClose(); };
  return <>
    <div className={'mobile-overlay ' + (isOpen ? 'active' : '')} onClick={onClose} aria-hidden="true" />
    <aside className={'sidebar life-sidebar ' + (isOpen ? 'open' : '')} aria-label="Workspace navigation">
      <div className="sidebar-header">
        <button type="button" className="brand-wrapper" onClick={() => select('dashboard')}>
          <span className="brand-icon-box"><Layers3 size={22} /></span>
          <span className="brand-title-group"><strong className="brand-name">LIFE OS</strong><small className="brand-tagline">Organise, Plan, Live Better</small></span>
        </button>
        <button className="sidebar-close-btn" aria-label="Close navigation" onClick={onClose}><X size={21} /></button>
      </div>
      <nav className="sidebar-nav-container">
        {navigation.map((group) => <div className="life-nav-group" key={group.label}>
          <span className="nav-section-label">{group.label}</span>
          {group.items.map(({ id, label, icon: Icon }) => <button type="button" key={id} className={'nav-item ' + (id === activeNav ? 'active' : '')}
            aria-current={id === activeNav ? 'page' : undefined} onClick={() => select(id)}>
            <Icon size={17} className="nav-icon" /><span>{label}</span>
          </button>)}
        </div>)}
        <button type="button" className={'nav-item life-nav-settings ' + (activeNav === 'settings' ? 'active' : '')}
          aria-current={activeNav === 'settings' ? 'page' : undefined} onClick={() => select('settings')}>
          <Settings size={17} className="nav-icon" /><span>Settings</span>
        </button>
      </nav>
      <div className="sidebar-footer">
        <div className="user-profile-card">
          <div className="avatar-badge">{initials}</div>
          <div className="user-details"><strong className="user-name">{name}</strong><small className="user-role">Personal workspace</small></div>
          <button className="btn-logout" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
        </div>
      </div>
    </aside>
  </>;
}

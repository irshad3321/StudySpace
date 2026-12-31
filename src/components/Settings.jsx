import { useState } from 'react';
import { Moon, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Feedback, Field, PageTitle } from './life/shared';

export default function Settings({ darkMode, toggleTheme }) {
  const { user, updateUserProfile } = useAuth();
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  return <>
    <PageTitle title="Settings" subtitle="Manage your profile and workspace appearance." />
    <div className="life-card-grid">
      <section className="life-card life-panel">
        <div className="life-panel-head"><h2><UserRound size={19} /> Profile</h2></div>
        <form className="life-settings-form" onSubmit={async (event) => {
          event.preventDefault();
          if (!name.trim()) return;
          setSaving(true); setError(''); setNotice('');
          const result = await updateUserProfile({ name: name.trim() });
          setSaving(false);
          if (!result.success) setError(result.message); else setNotice('Profile saved.');
        }}>
          <Field label="Display name"><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} /></Field>
          <Field label="Email"><input value={user.email} readOnly /></Field>
          <Feedback error={error} />
          {notice && <div className="life-feedback life-success" role="status">{notice}</div>}
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
        </form>
      </section>
      <section className="life-card life-panel">
        <div className="life-panel-head"><h2><Moon size={19} /> Appearance</h2></div>
        <div className="life-settings-option"><span>Dark theme</span><button type="button" role="switch" aria-checked={darkMode} aria-label="Dark theme" className="life-switch" onClick={toggleTheme}><span /></button></div>
      </section>
    </div>
  </>;
}

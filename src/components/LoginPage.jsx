import { ArrowRight, CalendarDays, Layers3, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Feedback, Field, SiteUpdateNotice } from './life/shared';

export default function LoginPage() {
  const { login, register, requestReset, resetPassword, sessionError } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reset'));
  const [mode, setMode] = useState(token ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const changeMode = (next) => {
    setMode(next); setError(''); setNotice(''); setPassword('');
    if (mode === 'reset') history.replaceState(null, '', window.location.pathname + window.location.search);
  };
  const submit = async (event) => {
    event.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    try {
      if (mode === 'register') await register(name, email, password);
      if (mode === 'login') await login(email, password);
      if (mode === 'forgot') setNotice((await requestReset(email)).message);
      if (mode === 'reset') {
        const result = await resetPassword(token, password);
        changeMode('login');
        setNotice(result.message);
      }
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  };

  const titles = { login: 'Sign in', register: 'Create your account', forgot: 'Recover your account', reset: 'Set a new password' };
  const action = mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : titles[mode];
  return <main className="life-login">
    <SiteUpdateNotice>You can still sign in with your existing account.</SiteUpdateNotice>
    <aside className="life-login-brand">
      <div className="life-login-mark"><Layers3 size={27} /> LIFE OS</div>
      <div><h1>Organise, Plan,<br />Live Better</h1><p>One workspace for your schedule, tasks, goals, and important files.</p></div>
      <div className="life-login-footer"><CalendarDays size={17} /> Plan your day <ShieldCheck size={17} /> Keep your workspace private</div>
    </aside>
    <section className="life-login-side">
      <form className="life-login-form" onSubmit={submit}>
        <h2>{titles[mode]}</h2>
        <p>{mode === 'forgot' ? 'We’ll send a one-time link to your registered email.' : mode === 'reset' ? 'Choose a new password for your LIFE OS account.' : 'Access your personal workspace.'}</p>
        <Feedback error={error || sessionError} />
        {notice && <div className="life-feedback life-success" role="status">{notice}</div>}
        {mode === 'register' && <Field label="Name"><input required autoComplete="name" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field>}
        {mode !== 'reset' && <Field label="Email"><input type="email" required autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></Field>}
        {mode !== 'forgot' && <Field label={mode === 'reset' ? 'New password' : 'Password'}><input type="password" required minLength={mode === 'reset' ? 8 : mode === 'register' ? 6 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} /></Field>}
        {mode === 'login' && <button type="button" className="life-text-button" onClick={() => changeMode('forgot')}>Forgot password?</button>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin-animate" /> : <ArrowRight size={17} />}{action}</button>
        <button type="button" className="life-text-button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'Back to sign in'}</button>
      </form>
    </section>
  </main>;
}

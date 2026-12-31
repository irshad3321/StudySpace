import { LockKeyhole, Unlock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchGoalAccessStatus, setGoalPassword, unlockGoalAccess } from '../../services/goalService';
import { Editor, Feedback, Field, PageTitle } from './shared';

function GoalPasswordFields() {
  return <>
    <Field label="Account password">
      <input name="accountPassword" type="password" autoComplete="current-password" required autoFocus
        ref={(input) => { input?.setAttribute('autofocus', ''); }} />
    </Field>
    <Field label="New Goals password"><input name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
    <Field label="Confirm Goals password"><input name="confirmation" type="password" autoComplete="new-password" minLength={8} required /></Field>
  </>;
}

function savePassword(values, signal) {
  const password = values.get('password');
  if (password !== values.get('confirmation')) throw new Error('The Goals passwords do not match.');
  return setGoalPassword(password, values.get('accountPassword'), signal);
}

export function GoalPasswordEditor({ close, onSave }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(null);

  useEffect(() => () => { pending.current?.abort(); }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setSaving(true);
    let saved = false;
    try {
      const grant = await savePassword(values, controller.signal);
      if (controller.signal.aborted) return;
      saved = true;
      form.reset();
      await onSave(grant, controller.signal);
      if (!controller.signal.aborted) close();
    } catch (failure) {
      if (!controller.signal.aborted) setError(saved ? 'Password saved. ' + failure.message : failure.message);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  return <Editor title="Goals password settings" onClose={close} onSubmit={submit} saving={saving} error={error}
    submitText={saving ? 'Saving password…' : 'Save password'}>
    <p className="life-goal-password-hint">Confirm your LIFE OS account password, then choose a new Goals password with at least 8 characters.</p>
    <fieldset className="life-goal-password-fields" disabled={saving}>
      <GoalPasswordFields />
    </fieldset>
  </Editor>;
}

export default function GoalGate({ onUnlock, onPasswordSettings }) {
  const [status, setStatus] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchGoalAccessStatus(controller.signal).then((result) => {
      if (!controller.signal.aborted) setStatus(result);
    }).catch((failure) => {
      if (!controller.signal.aborted) {
        setError(failure.status === 404
          ? 'This backend is missing Goals password support. Connect to the current LIFE OS backend and retry.'
          : failure.message);
      }
    });
    return () => {
      controller.abort();
      pending.current?.abort();
    };
  }, [attempt]);

  const setting = status?.configured === false;
  const submit = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setWaiting(true);
    try {
      const grant = setting ? await savePassword(values, controller.signal) :
        await unlockGoalAccess(values.get('password'), controller.signal);
      if (controller.signal.aborted) return;
      if (setting) setStatus({ configured: true });
      await onUnlock(grant, controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure.message);
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null;
        setWaiting(false);
        if (!setting) form.reset();
      }
    }
  };

  return <>
    <PageTitle title="Goals" />
    <div className="life-card life-goal-gate">
      <span className="life-icon-box violet"><LockKeyhole size={21} /></span>
      <h2>{!status ? (error ? 'Goals access unavailable' : 'Checking Goals access') : setting ? 'Set a Goals password' : 'Unlock Goals'}</h2>
      {status && <p>{setting ? 'Use your account password to set a separate password for Goals.' : 'Enter your Goals password to view your goals and milestones.'}</p>}
      {!status ? <Feedback loading={!error} loadingLabel="Checking Goals access…" error={error}
        retry={() => { setError(''); setAttempt((value) => value + 1); }} /> :
        <form key={setting ? 'set' : 'unlock'} onSubmit={submit}>
          {setting ? <GoalPasswordFields /> : <Field label="Goals password">
            <input name="password" type="password" autoComplete="off" required />
          </Field>}
          <Feedback error={error} />
          <button type="submit" className="btn-primary" disabled={waiting}><Unlock size={16} />
            {waiting ? 'Opening Goals…' : setting ? 'Save password and unlock' : 'Unlock Goals'}
          </button>
          {status.configured && <button type="button" className="life-text-button" aria-haspopup="dialog" disabled={waiting} onClick={onPasswordSettings}>
            Forgot Goals password?
          </button>}
        </form>}
    </div>
  </>;
}

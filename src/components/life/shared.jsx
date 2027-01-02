import { Check, ChevronDown, CircleAlert, Info, LoaderCircle, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

export function SiteUpdateNotice({ children }) {
  return <aside className="life-site-update" aria-label="Site maintenance">
    <Info size={17} aria-hidden="true" />
    <div>
      <strong>LIFE OS is under maintenance.</strong>
      <p>Study Space is now LIFE OS. {children}</p>
    </div>
  </aside>;
}

export function PageTitle({ title, subtitle, children }) {
  return <header className="life-page-title"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{children}</header>;
}

export function Empty({ icon: Icon, title, children }) {
  return <div className="life-empty">{Icon && <div className="life-empty-icon"><Icon size={21} /></div>}<strong>{title}</strong>{children && <p>{children}</p>}</div>;
}

export function Feedback({ loading, loadingLabel = 'Loading workspace…', error, retry }) {
  if (loading) return <div className="life-feedback" role="status"><LoaderCircle className="spin-animate" size={18} /> {loadingLabel}</div>;
  if (!error) return null;
  return <div className="life-feedback life-error" role="alert"><CircleAlert size={18} /> <span>{error}</span>{retry && <button className="btn-secondary" onClick={retry}>Retry</button>}</div>;
}

export function Field({ label, children, wide = false }) {
  return <label className={'life-field' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>;
}

export function Editor({ title, children, onClose, onSubmit, onDelete, saving, error, submitText = 'Save' }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => { if (node?.open) node.close(); };
  }, []);
  return (
    <dialog ref={dialog} className="life-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
      <form onSubmit={onSubmit}>
        <header className="life-dialog-head"><h2 id={titleId}>{title}</h2><button type="button" className="life-icon-button" onClick={onClose} disabled={saving} aria-label="Close dialog"><X size={20} /></button></header>
        <div className="life-dialog-body">{children}<Feedback error={error} /></div>
        <footer className="life-dialog-foot">
          {onDelete && <button type="button" className="life-danger" disabled={saving} onClick={onDelete}>Delete</button>}
          <div className="life-foot-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>{onSubmit ? 'Cancel' : 'Close'}</button>
            {onSubmit && <button type="submit" className="btn-primary" disabled={saving}>{saving ? <LoaderCircle size={16} className="spin-animate" /> : <Check size={16} />}{submitText}</button>}
          </div>
        </footer>
      </form>
    </dialog>
  );
}

export function Select({ children, ...props }) {
  return <span className="life-select"><select {...props}>{children}</select><ChevronDown size={14} aria-hidden="true" /></span>;
}

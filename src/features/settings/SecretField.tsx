import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

/** A token or key field. The value is shown masked; saving an empty value removes it. */
export function SecretField({ id, label, hint, value, onSave, placeholder }: {
  id: string; label: string; hint?: React.ReactNode; value: string | null; placeholder?: string; onSave: (v: string | null) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = draft.trim() !== (value ?? '');
  return (
    <form className="field" onSubmit={(e) => { e.preventDefault(); void Promise.resolve(onSave(draft.trim() || null)).then(() => { setSaved(true); setTimeout(() => setSaved(false), 2000); }); }}>
      <label htmlFor={id}>{label}</label>
      <div className="row">
        <input id={id} className="input grow" type={show ? 'text' : 'password'} autoComplete="off" autoCapitalize="none" spellCheck={false}
          value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} />
        <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? `Hide ${label}` : `Show ${label}`}>
          {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
        </button>
      </div>
      {hint && <p className="small muted">{hint}</p>}
      <div className="row">
        <button className="btn" type="submit" disabled={!dirty}>{draft.trim() || !value ? 'Save' : 'Remove'}</button>
        {saved && <span className="small muted" role="status">Saved on this phone</span>}
      </div>
    </form>
  );
}

import { ArrowLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import { saveEquipment, type Equipment } from '../../state/settings';
import { useApp } from '../../state/store';
import { displayName, matchEquipment, resolveEquipment } from './catalogue';
import './equipment.css';

function Field({ kind, label, value, placeholder }: { kind: 'turntable' | 'cd'; label: string; value: Equipment | null; placeholder: string }) {
  const key = kind === 'turntable' ? 'turntable' : 'cdPlayer';
  const [text, setText] = useState(value?.query ?? '');
  const [focused, setFocused] = useState(false);
  const save = (v: Equipment | null) => { useApp.getState().patchSettings({ [key]: v }); void saveEquipment(key, v); };
  const suggestions = focused ? matchEquipment(text, kind).slice(0, 5) : [];
  const resolved = value ? resolveEquipment(value, kind) : null;
  const id = `equip-${kind}`;
  return (
    <div className="field equip-field">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="row">
        <input id={id} className="input" value={text} placeholder={placeholder} autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={suggestions.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            // Let a tap on a suggestion land first.
            setTimeout(() => setFocused(false), 150);
            const q = text.trim();
            if (q !== (value?.query ?? '')) save(q ? { query: q, id: null } : null);
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        {text && <button className="icon-btn" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { setText(''); save(null); }}><X size={18} aria-hidden /></button>}
      </div>
      {suggestions.length > 0 && (
        <ul className="equip-suggest" id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`}>
          {suggestions.map((m) => (
            <li key={m.model.id} role="option" aria-selected={value?.id === m.model.id}>
              <button className="list-button" onMouseDown={(e) => e.preventDefault()}
                onClick={() => { const name = displayName(m.model); setText(name); save({ query: name, id: m.model.id }); setFocused(false); }}>
                {displayName(m.model)}
                {value?.id === m.model.id && <Check size={16} aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {resolved && !focused && (
        <p className={`small ${resolved.standIn ? 'equip-note' : 'muted'}`}>
          {resolved.standIn ? resolved.note : `Shown as the ${displayName(resolved.model)}.`}
        </p>
      )}
    </div>
  );
}

export function EquipmentScreen() {
  const back = useApp((s) => s.back);
  const tt = useApp((s) => s.settings.turntable);
  const cd = useApp((s) => s.settings.cdPlayer);
  return (
    <div className="screen">
      <header className="screen-header sub-header">
        <button className="icon-btn" onClick={back} aria-label="Back"><ArrowLeft size={22} aria-hidden /></button>
        <h1>My equipment</h1>
      </header>
      <p className="small muted">Records play on your turntable and CDs in your CD player, on a desk. Type the model; pick a suggestion, or keep your own words and Crate shows the closest style.</p>
      <div className="card stack">
        <Field kind="turntable" label="Turntable" value={tt} placeholder="e.g. Audio-Technica AT-LP120X USB" />
        <Field kind="cd" label="CD player" value={cd} placeholder="e.g. Marantz CD6007" />
      </div>
    </div>
  );
}

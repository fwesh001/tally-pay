'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import styles from './stop-picker.module.css';

type StopOption = { value: string; label: string; detail?: string; disabled?: boolean };

type StopPickerProps = {
  label: string;
  title: string;
  placeholder: string;
  options: StopOption[];
  value: string;
  onChange: (value: string) => void;
};

function searchText(text: string) {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function StopPicker({ label, title, placeholder, options, value, onChange }: StopPickerProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find(option => option.value === value);
  const words = searchText(query).split(/\s+/).filter(Boolean);
  const visible = options.filter(option => {
    const searchable = searchText(option.label);
    return words.every(word => searchable.includes(word));
  });

  function show() {
    const pane = dialog.current;
    if (!pane || pane.open || !options.length) return;
    setQuery('');
    pane.showModal();
    setOpen(true);
    if (window.matchMedia('(pointer: fine)').matches) search.current?.focus();
  }

  function choose(next: string) {
    onChange(next);
    dialog.current?.close();
  }

  function navigate(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.current?.close();
      return;
    }
    const target = event.target;
    if (target === search.current && event.key === 'Enter') {
      event.preventDefault();
      if (visible.length === 1 && !visible[0].disabled) choose(visible[0].value);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []);
    const focused = buttons.findIndex(button => button === target);
    if (target !== search.current && focused === -1) return;
    event.preventDefault();
    if (event.key === 'ArrowUp' && focused <= 0) search.current?.focus();
    else buttons[Math.min(buttons.length - 1, focused + (event.key === 'ArrowDown' ? 1 : -1))]?.focus();
  }

  return <div className={styles.picker}>
    <span id={id + '-label'} className={styles.label}>{label}</span>
    <button type="button" ref={trigger} className={styles.trigger} disabled={!options.length}
      aria-labelledby={id + '-label ' + id + '-value'} aria-haspopup="dialog"
      aria-controls={id + '-dialog'} aria-expanded={open} data-selected={Boolean(selected)} onClick={show}>
      <span id={id + '-value'}>{selected?.label ?? placeholder}</span>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    <dialog id={id + '-dialog'} ref={dialog} className={styles.dialog} aria-labelledby={id + '-title'}
      onKeyDown={navigate} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <div className={styles.sheet}>
        <header className={styles.header}>
          <div><p className={styles.kicker}>Shuttle stops</p><h2 id={id + '-title'}>{title}</h2></div>
          <button type="button" className={styles.close} aria-label="Close stop picker" onClick={() => dialog.current?.close()}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.5" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <label className={styles.search}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="5.8" /><path d="m15 15 4 4" /></svg>
          <input type="search" ref={search} aria-label="Search stops" placeholder="Search stops" autoComplete="off"
            spellCheck={false} maxLength={80} value={query} onChange={event => {
              setQuery(event.currentTarget.value);
              if (list.current) list.current.scrollTop = 0;
            }} />
        </label>
        <p className={styles.count} role="status">{visible.length} {visible.length === 1 && !visible[0].disabled ? 'stop' : 'stops'} found</p>
        {visible.length > 0 ? <ul ref={list} className={styles.options} aria-label="Available stops" role="list">
          {visible.map(option => <li key={option.value}>
            <button type="button" className={styles.option} disabled={option.disabled} aria-current={option.value === value ? 'true' : undefined}
              onClick={() => choose(option.value)}>
              <span>{option.label}</span>
              {option.detail && <span className={styles.detail}>{option.detail}</span>}
              {option.value === value && <span className={styles.check} aria-hidden="true">✓</span>}
            </button>
          </li>)}
        </ul> : <p className={styles.empty}>No stops match. Try part of the stop name.</p>}
      </div>
    </dialog>
  </div>;
}

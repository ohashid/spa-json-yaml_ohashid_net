import type { ReactNode } from 'react';
import { t } from '../i18n/core';

export type UiNote = { level: 'info' | 'warn' | 'error'; text: ReactNode };

/**
 * インフォメーションのアイコン (青い丸に白い i)。
 * 文字の「ℹ」は、フォントによってはただの「i」に見えるため、SVG で描く。
 */
function InfoIcon() {
  return (
    <svg className="note-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" fill="var(--accent)" />
      <circle cx="8" cy="4.6" r="1.15" fill="#fff" />
      <rect x="6.95" y="6.8" width="2.1" height="5.6" rx="0.6" fill="#fff" />
    </svg>
  );
}

const ICON: Record<UiNote['level'], ReactNode> = { info: <InfoIcon />, warn: '⚠', error: '✖' };
const LABEL: Record<UiNote['level'], string> = { info: t.noteInfo, warn: t.noteWarn, error: t.noteError };

export function Notes({ notes }: { notes: UiNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="notes">
      {notes.map((n, i) => (
        <li key={i} className={`note note-${n.level}`}>
          <span className="visually-hidden">{LABEL[n.level]}: </span>
          {ICON[n.level]} {n.text}
        </li>
      ))}
    </ul>
  );
}

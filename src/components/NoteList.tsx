import type { ReactNode } from 'react';
import type { Note } from '../lib/process';
import { lineCol } from '../lib/position';
import { Notes, type UiNote } from './Notes';
import { t } from '../i18n/core';

/** 入力の位置へ移動するリンク */
export function JumpLink({ text, pos, onJump, children }: { text: string; pos: number; onJump: (pos: number) => void; children?: ReactNode }) {
  const { line } = lineCol(text, pos);
  return (
    <button type="button" className="link-btn" onClick={() => onJump(pos)} title={t.noteList1}>
      {children ?? t.noteList2(line)}
    </button>
  );
}

/** 解析・変換の注記。位置のあるものは、入力の位置へ移動できる */
export function NoteList({
  notes,
  input,
  onJump,
  extra = [],
}: {
  notes: Note[];
  input: string;
  onJump: (pos: number) => void;
  extra?: UiNote[];
}) {
  const ui: UiNote[] = [
    ...extra,
    ...notes.map((n) => ({
      level: n.level,
      text: (
        <>
          {n.text}
          {n.at && n.at.length > 0 && (
            <ul className="note-at">
              {n.at.map((a, i) => (
                <li key={i}>
                  {a.pos >= 0 && <JumpLink text={input} pos={a.pos} onJump={onJump} />}
                  {a.label && <span className="mono">{a.label}</span>}
                  {a.desc && <span className="at-desc">{a.desc}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      ),
    })),
  ];
  return <Notes notes={ui} />;
}

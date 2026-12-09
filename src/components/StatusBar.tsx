import type { Parsed, Rendered } from '../lib/process';
import { describe as describeValue } from '../lib/process';
import { lineAt, lineCol } from '../lib/position';
import { JumpLink } from './NoteList';
import { t } from '../i18n/core';

const NAME = { json: 'JSON', yaml: 'YAML' } as const;

/** エラーの位置を示す抜き出し (行番号・行の内容・位置の印) */
function Snippet({ text, pos }: { text: string; pos: number }) {
  const { line, col } = lineCol(text, pos);
  const content = lineAt(text, pos);
  const no = String(line);
  // 長い行は、エラーの位置の周りだけを見せる
  const from = Math.max(0, col - 60);
  const shown = (from > 0 ? '…' : '') + content.slice(from, from + 120) + (content.length > from + 120 ? '…' : '');
  const caretCol = col - from - 1 + (from > 0 ? 1 : 0);
  return (
    <pre className="snippet" aria-label={t.statusBar1(line)}>
      {`${no} | ${shown}\n${' '.repeat(no.length)} | ${' '.repeat(Math.max(0, caretCol))}^`}
    </pre>
  );
}

export function StatusBar({
  parsed,
  rendered,
  input,
  outputName,
  onJump,
  onReadAsYaml,
}: {
  parsed: Parsed;
  rendered: Rendered | null;
  input: string;
  outputName: string;
  onJump: (pos: number) => void;
  onReadAsYaml: () => void;
}) {
  if (parsed.status === 'empty') {
    return <p className="status status-empty">{t.statusBar2}</p>;
  }
  const fmt = NAME[parsed.format];
  if (parsed.status === 'error') {
    const { line, col } = lineCol(input, parsed.error.pos);
    return (
      <div className="status status-ng" role="alert">
        <div className="status-head">
          <span className="status-title">{t.statusBar3(fmt)}</span>
          <span>{t.statusBar4(line, col)}</span>
          <JumpLink text={input} pos={parsed.error.pos} onJump={onJump}>{t.statusBar5}</JumpLink>
        </div>
        <p className="status-msg">{parsed.error.message}</p>
        {parsed.error.detail && <p className="status-detail">{t.statusBar6}{' '}{parsed.error.detail}</p>}
        <Snippet text={input} pos={parsed.error.pos} />
        {parsed.readableAsYaml && (
          <p className="status-msg">{t.statusBar7}{' '}
            <button type="button" onClick={onReadAsYaml}>{t.statusBar8}</button>
          </p>
        )}
      </div>
    );
  }
  if (rendered && !rendered.ok) {
    const pos = rendered.error.pos;
    return (
      <div className="status status-ng" role="alert">
        <div className="status-head">
          <span className="status-title">{t.statusBar9(outputName)}</span>
          {pos >= 0 && (
            <>
              <span>{t.statusBar4(lineCol(input, pos).line, lineCol(input, pos).col)}</span>
              <JumpLink text={input} pos={pos} onJump={onJump}>{t.statusBar5}</JumpLink>
            </>
          )}
        </div>
        <p className="status-msg">{rendered.error.message}</p>
        {pos >= 0 && <Snippet text={input} pos={pos} />}
      </div>
    );
  }
  return (
    <p className="status status-ok">
      <span className="status-title">{t.statusBar10(fmt)}</span>
      <span className="sub">
        {describeValue(parsed)}
        {parsed.detected ? t.statusBar11 : ''}
      </span>
    </p>
  );
}

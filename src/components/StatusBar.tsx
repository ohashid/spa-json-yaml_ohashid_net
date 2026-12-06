import type { Parsed, Rendered } from '../lib/process';
import { describe as describeValue } from '../lib/process';
import { lineAt, lineCol } from '../lib/position';
import { JumpLink } from './NoteList';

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
    <pre className="snippet" aria-label={`行 ${line} の内容`}>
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
    return <p className="status status-empty">JSON か YAML を入力するか、ファイルを開いてください (ファイルは入力欄にドラッグ & ドロップもできます)。</p>;
  }
  const fmt = NAME[parsed.format];
  if (parsed.status === 'error') {
    const { line, col } = lineCol(input, parsed.error.pos);
    return (
      <div className="status status-ng" role="alert">
        <div className="status-head">
          <span className="status-title">✖ {fmt} として正しくありません</span>
          <span>
            行 {line}、列 {col}
          </span>
          <JumpLink text={input} pos={parsed.error.pos} onJump={onJump}>
            この位置へ移動
          </JumpLink>
        </div>
        <p className="status-msg">{parsed.error.message}</p>
        {parsed.error.detail && <p className="status-detail">詳細 (英語): {parsed.error.detail}</p>}
        <Snippet text={input} pos={parsed.error.pos} />
        {parsed.readableAsYaml && (
          <p className="status-msg">
            入力の形式を自動判定して JSON として読みましたが、YAML としては読めます (YAML は JSON の書き方の一部を許します)。{' '}
            <button type="button" onClick={onReadAsYaml}>
              YAML として読む
            </button>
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
          <span className="status-title">✖ {outputName} に変換できません</span>
          {pos >= 0 && (
            <>
              <span>
                行 {lineCol(input, pos).line}、列 {lineCol(input, pos).col}
              </span>
              <JumpLink text={input} pos={pos} onJump={onJump}>
                この位置へ移動
              </JumpLink>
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
      <span className="status-title">✔ {fmt} として正しい形式です</span>
      <span className="sub">
        {describeValue(parsed)}
        {parsed.detected ? ' ・ 形式は自動判定' : ''}
      </span>
    </p>
  );
}

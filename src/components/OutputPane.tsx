import type { ReactNode } from 'react';
import type { JsonIndent } from '../lib/jnode';
import type { Format, OutputOptions } from '../lib/process';
import { countLines } from '../lib/position';
import { CopyButton } from './CopyButton';

export function OutputPane({
  text,
  options,
  onOptions,
  inputFormat,
  hasInput,
  fileName,
  onUseAsInput,
  children,
}: {
  /** null: 入力にエラーがあるなどで、出力がない */
  text: string | null;
  options: OutputOptions;
  onOptions: (o: OutputOptions) => void;
  inputFormat: Format;
  hasInput: boolean;
  fileName: string;
  onUseAsInput: () => void;
  children?: ReactNode;
}) {
  const set = <K extends keyof OutputOptions>(k: K, v: OutputOptions[K]) => onOptions({ ...options, [k]: v });
  const action = options.format === inputFormat ? '整形' : '変換';
  const name = options.format === 'json' ? 'JSON' : 'YAML';

  const download = () => {
    if (text === null) return;
    const blob = new Blob([text + '\n'], { type: options.format === 'json' ? 'application/json' : 'application/yaml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="pane" aria-labelledby="output-title">
      <div className="pane-head">
        <h2 id="output-title">
          出力 <span className="sub">({hasInput ? `${name} に${action}` : name})</span>
        </h2>
        <div className="seg" role="radiogroup" aria-label="出力の形式">
          {(['json', 'yaml'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={options.format === f} className={options.format === f ? 'on' : ''} onClick={() => set('format', f)}>
              {f === 'json' ? 'JSON' : 'YAML'}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <CopyButton text={text ?? ''} disabled={text === null} />
        <button type="button" disabled={text === null} onClick={download} title={`${fileName} として保存`}>
          ダウンロード
        </button>
        <button type="button" disabled={text === null} onClick={onUseAsInput} title="出力の内容を入力欄に移します">
          ← 入力へ
        </button>
      </div>
      <div className="options">
        <div className="radio-group" role="radiogroup" aria-label="表示">
          <span>表示</span>
          <label className="inline">
            <input type="radio" name="one-line" checked={!options.oneLine} onChange={() => set('oneLine', false)} />
            複数行
          </label>
          <label className="inline">
            <input type="radio" name="one-line" checked={options.oneLine} onChange={() => set('oneLine', true)} />1 行
          </label>
        </div>
        {options.format === 'json' ? (
          <label className="inline">
            インデント
            <select
              value={String(options.jsonIndent)}
              disabled={options.oneLine}
              onChange={(e) => {
                const v = e.target.value;
                set('jsonIndent', (v === '2' || v === '4' ? Number(v) : v) as JsonIndent);
              }}
            >
              <option value="2">空白 2 つ</option>
              <option value="4">空白 4 つ</option>
              <option value="tab">タブ</option>
            </select>
          </label>
        ) : (
          <label className="inline">
            インデント
            <select value={String(options.yamlIndent)} disabled={options.oneLine} onChange={(e) => set('yamlIndent', Number(e.target.value) as 2 | 4)}>
              <option value="2">空白 2 つ</option>
              <option value="4">空白 4 つ</option>
            </select>
          </label>
        )}
        <label className="inline">
          <input type="checkbox" checked={options.sortKeys} onChange={(e) => set('sortKeys', e.target.checked)} />
          キーを名前順に並べ替える
        </label>
        {options.format === 'yaml' && inputFormat === 'yaml' && !options.oneLine && (
          <label className="inline" title="フロー形式 ({ } や [ ]) で書いたマッピング・シーケンスを、ブロック形式 (1 行に 1 項目) にします">
            <input type="checkbox" checked={options.block} onChange={(e) => set('block', e.target.checked)} />
            {'{ } [ ] の形式を行に分ける'}
          </label>
        )}
      </div>
      <textarea
        className="code output"
        value={text ?? ''}
        readOnly
        spellCheck={false}
        aria-label={`出力 (${name})`}
        placeholder={hasInput ? '入力を直すと、ここに結果が表示されます。' : '入力すると、ここに結果が表示されます。'}
      />
      <div className="pane-foot">
        <span>{text === null ? '—' : `${countLines(text).toLocaleString()} 行`}</span>
        {options.format === 'yaml' && inputFormat === 'yaml' && !options.oneLine && <span>コメント・アンカー・タグは、入力のまま残します。</span>}
      </div>
      {children}
    </section>
  );
}

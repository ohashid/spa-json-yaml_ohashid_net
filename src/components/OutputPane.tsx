import type { ReactNode } from 'react';
import type { JsonIndent } from '../lib/jnode';
import type { Format, OutputOptions } from '../lib/process';
import { countLines } from '../lib/position';
import { CopyButton } from './CopyButton';
import { t } from '../i18n/core';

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
  const action = options.format === inputFormat ? t.outputPane1 : t.outputPane2;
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
        <h2 id="output-title">{t.outputPane3}{' '}<span className="sub">({hasInput ? t.outputPane4(name, action) : name})</span>
        </h2>
        <div className="seg" role="radiogroup" aria-label={t.outputPane5}>
          {(['json', 'yaml'] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={options.format === f} className={options.format === f ? 'on' : ''} onClick={() => set('format', f)}>
              {f === 'json' ? 'JSON' : 'YAML'}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <CopyButton text={text ?? ''} disabled={text === null} />
        <button type="button" disabled={text === null} onClick={download} title={t.outputPane6(fileName)}>{t.outputPane7}</button>
        <button type="button" disabled={text === null} onClick={onUseAsInput} title={t.outputPane8}>{t.outputPane9}</button>
      </div>
      <div className="options">
        <div className="radio-group" role="radiogroup" aria-label={t.outputPane10}>
          <span>{t.outputPane10}</span>
          <label className="inline">
            <input type="radio" name="one-line" checked={!options.oneLine} onChange={() => set('oneLine', false)} />{t.outputPane11}</label>
          <label className="inline">
            <input type="radio" name="one-line" checked={options.oneLine} onChange={() => set('oneLine', true)} />{t.outputPane12}</label>
        </div>
        {options.format === 'json' ? (
          <label className="inline">{t.outputPane13}<select
              value={String(options.jsonIndent)}
              disabled={options.oneLine}
              onChange={(e) => {
                const v = e.target.value;
                set('jsonIndent', (v === '2' || v === '4' ? Number(v) : v) as JsonIndent);
              }}
            >
              <option value="2">{t.outputPane14}</option>
              <option value="4">{t.outputPane15}</option>
              <option value="tab">{t.outputPane16}</option>
            </select>
          </label>
        ) : (
          <label className="inline">{t.outputPane13}<select value={String(options.yamlIndent)} disabled={options.oneLine} onChange={(e) => set('yamlIndent', Number(e.target.value) as 2 | 4)}>
              <option value="2">{t.outputPane14}</option>
              <option value="4">{t.outputPane15}</option>
            </select>
          </label>
        )}
        <label className="inline">
          <input type="checkbox" checked={options.sortKeys} onChange={(e) => set('sortKeys', e.target.checked)} />{t.outputPane17}</label>
        {options.format === 'yaml' && inputFormat === 'yaml' && !options.oneLine && (
          <label className="inline" title={t.outputPane18}>
            <input type="checkbox" checked={options.block} onChange={(e) => set('block', e.target.checked)} />
            {t.outputPane19}
          </label>
        )}
      </div>
      <textarea
        className="code output"
        value={text ?? ''}
        readOnly
        spellCheck={false}
        aria-label={t.outputPane20(name)}
        placeholder={hasInput ? t.outputPane21 : t.outputPane22}
      />
      <div className="pane-foot">
        <span>{text === null ? '—' : t.outputPane23(countLines(text).toLocaleString())}</span>
        {options.format === 'yaml' && inputFormat === 'yaml' && !options.oneLine && <span>{t.outputPane24}</span>}
      </div>
      {children}
    </section>
  );
}

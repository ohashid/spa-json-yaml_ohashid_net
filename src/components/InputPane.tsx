import { useRef, type ReactNode, type RefObject } from 'react';
import type { Format, InputMode } from '../lib/process';
import { countLines } from '../lib/position';
import { t } from '../i18n/core';

const SAMPLE = t.inputPane1;

export function InputPane({
  value,
  onChange,
  mode,
  onMode,
  detected,
  onFile,
  onOpenFile,
  fileError,
  textareaRef,
  children,
}: {
  value: string;
  onChange: (text: string) => void;
  mode: InputMode;
  onMode: (m: InputMode) => void;
  /** 自動判定のときに推定した形式 */
  detected: Format;
  onFile: (name: string | null) => void;
  /** ファイルを読み込む (ドラッグ & ドロップと共通) */
  onOpenFile: (file: File) => void;
  fileError: string | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  children?: ReactNode;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <section className="pane" aria-labelledby="input-title">
      <div className="pane-head">
        <h2 id="input-title">{t.inputPane2}</h2>
        <label className="inline">{t.inputPane3}<select value={mode} onChange={(e) => onMode(e.target.value as InputMode)}>
            <option value="auto">{t.inputPane4}{mode === 'auto' ? ` (${detected === 'json' ? 'JSON' : 'YAML'})` : ''}</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
          </select>
        </label>
        <span className="spacer" />
        <button type="button" onClick={() => fileRef.current?.click()}>{t.inputPane5}</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.yaml,.yml,.txt,application/json,application/yaml,text/yaml,text/plain"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onOpenFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => {
            onChange(SAMPLE);
            onMode('auto');
            onFile(null);
          }}
        >{t.inputPane6}</button>
        <button
          type="button"
          disabled={value === ''}
          onClick={() => {
            onChange('');
            onFile(null);
            textareaRef.current?.focus();
          }}
        >{t.inputPane7}</button>
      </div>
        <textarea
          ref={textareaRef}
          className="code"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-label={t.inputPane8}
          placeholder={t.inputPane9}
        />
      <div className="pane-foot">
        <span>{countLines(value).toLocaleString()}{' '}{t.inputPane10}</span>
        <span>{value.length.toLocaleString()}{' '}{t.inputPane11}</span>
        <span className="spacer" />
        <span>{t.inputPane12}</span>
      </div>
      {fileError && <p className="status status-ng">{fileError}</p>}
      {children}
    </section>
  );
}

import { useRef, type ReactNode, type RefObject } from 'react';
import type { Format, InputMode } from '../lib/process';
import { countLines } from '../lib/position';

const SAMPLE = `# サンプル: Web サーバーの設定 (YAML)
defaults: &defaults
  port: 8080
  timeout: 30
  tls: on
servers:
  - name: web-1
    <<: *defaults
  - name: web-2
    <<: *defaults
    port: 8081
    log_mode: 0644
`;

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
        <h2 id="input-title">入力</h2>
        <label className="inline">
          形式
          <select value={mode} onChange={(e) => onMode(e.target.value as InputMode)}>
            <option value="auto">自動判定{mode === 'auto' ? ` (${detected === 'json' ? 'JSON' : 'YAML'})` : ''}</option>
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
          </select>
        </label>
        <span className="spacer" />
        <button type="button" onClick={() => fileRef.current?.click()}>
          ファイルを開く…
        </button>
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
        >
          サンプル
        </button>
        <button
          type="button"
          disabled={value === ''}
          onClick={() => {
            onChange('');
            onFile(null);
            textareaRef.current?.focus();
          }}
        >
          クリア
        </button>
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
          aria-label="入力 (JSON または YAML)"
          placeholder={'ここに JSON か YAML を貼り付けます。\nファイルは、この画面のどこにドラッグ & ドロップしても読み込めます。'}
        />
      <div className="pane-foot">
        <span>{countLines(value).toLocaleString()} 行</span>
        <span>{value.length.toLocaleString()} 文字</span>
        <span className="spacer" />
        <span>ファイルはドラッグ & ドロップでも読み込めます</span>
      </div>
      {fileError && <p className="status status-ng">{fileError}</p>}
      {children}
    </section>
  );
}

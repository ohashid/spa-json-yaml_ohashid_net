import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AdSlot } from './components/AdSlot';
import { InputPane } from './components/InputPane';
import { NoteList } from './components/NoteList';
import { OutputPane } from './components/OutputPane';
import { StatusBar } from './components/StatusBar';
import { lineCol } from './lib/position';
import { DEFAULT_OPTIONS, embeddedJson, parseInput, render, type InputMode, type OutputOptions } from './lib/process';
import { ReadFileError, modeFromFileName, outputFileName, readTextFile } from './lib/readFile';

/**
 * localStorage に保存するのは、出力の設定だけ。入力した内容は保存しない (docs/design.md)
 */
const OPTIONS_KEY = 'jsonyaml.options';

function loadOptions(): OutputOptions {
  try {
    const v = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
    if (v && typeof v === 'object') {
      const o = { ...DEFAULT_OPTIONS };
      if (v.format === 'json' || v.format === 'yaml') o.format = v.format;
      if ([2, 4, 'tab'].includes(v.jsonIndent)) o.jsonIndent = v.jsonIndent;
      if (typeof v.oneLine === 'boolean') o.oneLine = v.oneLine;
      else if (v.jsonIndent === 'min') o.oneLine = true; // 以前の「インデントなし (1 行に圧縮)」
      if (v.yamlIndent === 2 || v.yamlIndent === 4) o.yamlIndent = v.yamlIndent;
      if (typeof v.sortKeys === 'boolean') o.sortKeys = v.sortKeys;
      if (typeof v.block === 'boolean') o.block = v.block;
      return o;
    }
  } catch {
    /* 無視 */
  }
  return DEFAULT_OPTIONS;
}

export default function App() {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<InputMode>('auto');
  const [options, setOptionsState] = useState<OutputOptions>(loadOptions);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const openFile = async (file: File) => {
    try {
      const text = await readTextFile(file);
      setFileError(null);
      setInput(text);
      setMode(modeFromFileName(file.name));
      setFileName(file.name);
    } catch (e) {
      setFileError(e instanceof ReadFileError ? `${file.name}: ${e.message}` : `${file.name} を読み込めませんでした。`);
    }
  };
  const openFileRef = useRef(openFile);
  openFileRef.current = openFile;

  // ファイルは、画面のどこにドロップしても読み込む (入力欄の外に落としたときに、ブラウザがファイルを開いて入力が消えるのも防ぐ)
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = 'copy';
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const f = e.dataTransfer!.files[0];
      if (f) void openFileRef.current(f);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // 大きな入力でも入力欄の操作を止めないよう、解析は遅らせてよい値で行う
  const deferred = useDeferredValue(input);
  const parsed = useMemo(() => parseInput(deferred, mode), [deferred, mode]);
  const rendered = useMemo(() => (parsed.status === 'ok' ? render(parsed, options) : null), [parsed, options]);
  const output = rendered?.ok ? rendered.text : null;
  const stale = deferred !== input;

  const setOptions = (o: OutputOptions) => {
    setOptionsState(o);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(o));
    } catch {
      /* 無視 */
    }
  };

  /** 入力欄の pos の位置を選択し、見える位置までスクロールする */
  const jumpTo = (pos: number) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const text = ta.value;
    const p = Math.min(Math.max(pos, 0), text.length);
    let end = text.indexOf('\n', p);
    if (end < 0) end = text.length;
    ta.focus();
    ta.setSelectionRange(p, p < end ? p + 1 : p);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
    ta.scrollTop = Math.max(0, (lineCol(text, p).line - 1) * lh - ta.clientHeight / 3);
    ta.scrollIntoView({ block: 'nearest' });
  };

  const inner = parsed.status === 'ok' && parsed.format === 'json' ? embeddedJson(parsed.value) : null;
  const outName = options.format === 'json' ? 'JSON' : 'YAML';

  return (
    <div className="app">
      <header className="app-head">
        <h1>JSON / YAML 整形・変換ツール</h1>
        <p className="tagline">
          JSON と YAML の整形・構文チェック・相互変換をします。入力した内容はブラウザ内で処理し、サーバーへの送信や保存はしません (広告配信のため Google
          のスクリプトを読み込みます)。
        </p>
      </header>

      <AdSlot slot={import.meta.env.VITE_AD_SLOT_TOP} position="top" />

      <div className={`workspace${stale ? ' stale' : ''}`}>
        <InputPane
          value={input}
          onChange={setInput}
          mode={mode}
          onMode={setMode}
          detected={parsed.format}
          onFile={(n) => {
            setFileName(n);
            setFileError(null);
          }}
          onOpenFile={(f) => void openFile(f)}
          fileError={fileError}
          textareaRef={textareaRef}
        >
          <StatusBar
            parsed={parsed}
            rendered={rendered}
            input={deferred}
            outputName={outName}
            onJump={jumpTo}
            onReadAsYaml={() => setMode('yaml')}
          />
          {parsed.status === 'ok' && (
            <NoteList
              notes={parsed.notes}
              input={deferred}
              onJump={jumpTo}
              extra={
                inner
                  ? [
                      {
                        level: 'info',
                        text: (
                          <>
                            入力は、JSON をエスケープして入れた文字列のようです (ログなどでよくある形)。{' '}
                            <button type="button" onClick={() => setInput(inner)}>
                              中身の JSON を入力にする
                            </button>
                          </>
                        ),
                      },
                    ]
                  : []
              }
            />
          )}
        </InputPane>

        <OutputPane
          text={output}
          options={options}
          onOptions={setOptions}
          inputFormat={parsed.format}
          hasInput={parsed.status !== 'empty'}
          fileName={outputFileName(fileName, options.format)}
          onUseAsInput={() => {
            if (output === null) return;
            setInput(output);
            setMode(options.format);
            setFileName((n) => (n ? outputFileName(n, options.format) : n));
            textareaRef.current?.focus();
          }}
        >
          {rendered && <NoteList notes={rendered.notes} input={deferred} onJump={jumpTo} />}
        </OutputPane>
      </div>

      <AdSlot slot={import.meta.env.VITE_AD_SLOT_BOTTOM} position="bottom" />

      {dragging && (
        <div className="drop-overlay" aria-hidden="true">
          <p>ここにドロップすると、ファイルを入力に読み込みます</p>
        </div>
      )}

      <footer className="app-foot">
        <span>
          YAML は YAML 1.2 として解釈します。変換結果の正確さは保証しません。本番環境の設定ファイルなど重要なものは、実際に使うツールでの確認もあわせて行ってください。
        </span>
        <nav className="foot-links">
          <a href="https://ohashid.net/">ohashid.net ツール一覧</a>
          <a href="https://ohashid.net/privacy.html">プライバシーポリシー</a>
        </nav>
      </footer>
    </div>
  );
}

import { useEffect, useState } from 'react';

/** クリップボードにコピーするボタン。text に関数を渡すと、クリックしたときに作る。コピーしたら 1.5 秒「コピーしました」と表示する */
export function CopyButton({ text, label = 'コピー', disabled }: { text: string | (() => string); label?: string; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'done' | 'error'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const t = window.setTimeout(() => setState('idle'), 1500);
    return () => window.clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      className={`copy-btn${state === 'done' ? ' done' : ''}`}
      disabled={disabled}
      onClick={() => {
        navigator.clipboard.writeText(typeof text === 'function' ? text() : text).then(
          () => setState('done'),
          () => setState('error'),
        );
      }}
    >
      {state === 'done' ? '✔ コピーしました' : state === 'error' ? 'コピーできません' : label}
    </button>
  );
}

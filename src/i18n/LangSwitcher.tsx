import { useState } from 'react';
import { browserLang, lang, langHref, LANGS, saveLang, savedLang } from './core';
import { DICTS } from './dicts';

/** 言語の切り替え (ヘッダーの右に置く) */
export function LangSwitcher() {
  return (
    <nav className="lang-switch" aria-label="Language">
      {LANGS.map((l) =>
        l.id === lang ? (
          <span key={l.id} className="on" aria-current="page" lang={l.html}>
            {l.label}
          </span>
        ) : (
          <a key={l.id} href={langHref(l)} hrefLang={l.html} lang={l.html} onClick={() => saveLang(l.id)}>
            {l.label}
          </a>
        ),
      )}
    </nav>
  );
}

/**
 * 日本語のページを、日本語以外の設定のブラウザーで初めて開いたときに、その言語のページを勧める帯。
 * 自動では移らない (検索エンジンのため)。閉じたら、日本語を選んだものとして覚える。
 */
export function LangSuggest() {
  const [hidden, setHidden] = useState(false);
  const target = lang === 'ja' && !savedLang() ? browserLang() : null;
  if (hidden || !target) return null;
  const info = LANGS.find((l) => l.id === target)!;
  const m = DICTS[target];
  return (
    <div className="lang-suggest" lang={info.html}>
      <span>{m.suggestText}</span>
      <a href={langHref(info)} onClick={() => saveLang(target)}>
        {m.suggestGo}
      </a>
      <button
        type="button"
        onClick={() => {
          saveLang('ja');
          setHidden(true);
        }}
        aria-label={m.suggestClose}
        title={m.suggestClose}
      >
        ×
      </button>
    </div>
  );
}

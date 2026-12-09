/**
 * 言語の切り替え (ohashid.net の全ツールで同じファイルを使う)。
 *
 * - 言語は URL のパスで決まる: / (日本語)・/en/・/zh-hans/・/zh-hant/。ページを読み込むたびに 1 つに決まり、途中では変わらない。
 *   そのため、画面の部品からも処理 (lib) からも、`t` (その言語の辞書) をそのまま使える。
 * - / を開いたとき、前に選んだ言語が保存されていれば、その言語のパスへ移る (redirectToSavedLang)。
 * - ブラウザーの外 (テスト) では日本語になる。
 */
import { DICTS, type Messages } from './dicts';

export type Lang = 'ja' | 'en' | 'zh-Hans' | 'zh-Hant';

export type LangInfo = {
  id: Lang;
  /** URL のパス (日本語は '') */
  path: string;
  /** 切り替えに出す名前 (その言語で書く) */
  label: string;
  /** <html lang> と hreflang */
  html: string;
  /** Intl (日付・数) に渡すロケール */
  locale: string;
};

export const LANGS: LangInfo[] = [
  { id: 'ja', path: '', label: '日本語', html: 'ja', locale: 'ja-JP' },
  { id: 'en', path: 'en', label: 'English', html: 'en', locale: 'en-US' },
  { id: 'zh-Hans', path: 'zh-hans', label: '简体中文', html: 'zh-Hans', locale: 'zh-CN' },
  { id: 'zh-Hant', path: 'zh-hant', label: '繁體中文', html: 'zh-Hant', locale: 'zh-TW' },
];

const STORE_KEY = 'ohashid.lang';

/** URL のパスの最初の部分から言語を決める */
export function langFromPath(pathname: string): Lang {
  const seg = pathname.split('/')[1]?.toLowerCase() ?? '';
  return LANGS.find((l) => l.path !== '' && l.path === seg)?.id ?? 'ja';
}

export const lang: Lang = typeof location === 'undefined' ? 'ja' : langFromPath(location.pathname);
export const langInfo: LangInfo = LANGS.find((l) => l.id === lang)!;
export const locale = langInfo.locale;
/** ohashid.net (ツール一覧) の、表示中の言語のページ。末尾は / */
export const rootHref = `https://ohashid.net/${langInfo.path ? `${langInfo.path}/` : ''}`;
export const t: Messages = DICTS[lang];

/** その言語のページの URL (パス)。いまのクエリ・ハッシュを引き継ぐ */
export function langHref(l: LangInfo): string {
  const rest = typeof location === 'undefined' ? '' : location.search + location.hash;
  return `/${l.path ? `${l.path}/` : ''}${rest}`;
}

export function savedLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORE_KEY);
    return LANGS.some((l) => l.id === v) ? (v as Lang) : null;
  } catch {
    return null;
  }
}

export function saveLang(l: Lang) {
  try {
    localStorage.setItem(STORE_KEY, l);
  } catch {
    /* 保存できなくても動く */
  }
}

/** ブラウザーの言語の設定から、日本語以外で合いそうな言語 (なければ null) */
export function browserLang(): Lang | null {
  for (const raw of navigator.languages ?? [navigator.language]) {
    const v = raw.toLowerCase();
    if (v.startsWith('ja')) return null;
    if (v.startsWith('en')) return 'en';
    if (/^zh-(tw|hk|mo)|^zh-hant/.test(v)) return 'zh-Hant';
    if (v.startsWith('zh')) return 'zh-Hans';
  }
  return null;
}

/**
 * / (日本語) を開いたとき、前に別の言語を選んでいたら、その言語のページへ移る。移るときは true。
 * (ブラウザーの言語だけでは移らない。検索エンジンのクローラーが日本語のページを読めなくなるため)
 */
export function redirectToSavedLang(): boolean {
  if (lang !== 'ja' || langFromPath(location.pathname) !== 'ja') return false;
  const saved = savedLang();
  if (!saved || saved === 'ja') return false;
  location.replace(langHref(LANGS.find((l) => l.id === saved)!));
  return true;
}

/** <html lang> と <title> をその言語にする (ビルドで作る言語別の index.html にも入っているが、開発時のため) */
export function applyDocumentLang() {
  document.documentElement.lang = langInfo.html;
  document.title = t.metaTitle;
}

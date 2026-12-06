import type { Document } from 'yaml';
import { isUnsafeInteger, toJsonText, type JNode, type JsonIndent } from './jnode';
import { parseJson, type DuplicateKey } from './jsonParse';
import { docHasComments, formatYaml, jnodeToYaml, parseYaml, yamlToJNode, type At, type Note } from './yamlConvert';

export type { At, Note };
export type Format = 'json' | 'yaml';
export type InputMode = 'auto' | Format;

export type OutputOptions = {
  format: Format;
  jsonIndent: JsonIndent;
  yamlIndent: 2 | 4;
  sortKeys: boolean;
  /** YAML の整形で、フロー形式 ({ } [ ]) をブロック形式にする */
  block: boolean;
  /** 1 行で出力する (JSON は圧縮、YAML はフロー形式) */
  oneLine: boolean;
};

export const DEFAULT_OPTIONS: OutputOptions = { format: 'json', jsonIndent: 2, yamlIndent: 2, sortKeys: false, block: false, oneLine: false };

const MAX_LIST = 20;

/**
 * 入力の形式を推定する。最初の文字が { か [ なら JSON。
 * 「"」で始まり、全体が JSON の文字列として読めるときも JSON (ログからコピーした、エスケープされた JSON など)。
 * それ以外は YAML。
 */
export function detectFormat(text: string): Format {
  const t = stripBom(text).trimStart();
  if (t.startsWith('{') || t.startsWith('[')) return 'json';
  if (t.startsWith('"') && parseJson(t).ok) return 'json';
  return 'yaml';
}

export type Parsed =
  | { status: 'empty'; format: Format; detected: boolean }
  | {
      status: 'error';
      format: Format;
      detected: boolean;
      error: { message: string; detail?: string; pos: number };
      /** JSON としては読めないが、YAML としては読める (自動判定のとき) */
      readableAsYaml: boolean;
    }
  | { status: 'ok'; format: 'json'; detected: boolean; value: JNode; notes: Note[] }
  /** shift: 先頭の BOM を取り除いて解析したときの位置のずれ (YAML のノードの位置に足すと、入力の位置になる) */
  | { status: 'ok'; format: 'yaml'; detected: boolean; docs: Document.Parsed[]; notes: Note[]; shift: number };

function duplicateNote(d: DuplicateKey[]): Note {
  return {
    level: 'warn',
    text: '同じオブジェクトの中で、キーが重複しています。多くの実装 (JSON.parse など) では、あとに書いた値が使われます。YAML への変換でも、あとの値を使います。',
    at: d.slice(0, MAX_LIST).map((x) => ({ pos: x.pos, label: JSON.stringify(x.key) })),
  };
}

/** JSON の文字列の中に、JSON がエスケープされて入っているか (ログなどでよくある形) */
export function embeddedJson(value: JNode): string | null {
  if (value.t !== 'str') return null;
  const t = value.v.trim();
  if (!(t.startsWith('{') || t.startsWith('['))) return null;
  return parseJson(t).ok ? value.v : null;
}

export function parseInput(text: string, mode: InputMode): Parsed {
  const detected = mode === 'auto';
  const format = mode === 'auto' ? detectFormat(text) : mode;
  if (stripBom(text).trim() === '') return { status: 'empty', format, detected };

  if (format === 'json') {
    const r = parseJson(text);
    if (!r.ok) {
      const readableAsYaml = detected && parseYaml(text).ok;
      return { status: 'error', format, detected, error: r.error, readableAsYaml };
    }
    const notes: Note[] = [];
    if (r.bom) notes.push({ level: 'info', text: '先頭の BOM (U+FEFF) は、出力には含めません。' });
    if (r.duplicates.length > 0) notes.push(duplicateNote(r.duplicates));
    return { status: 'ok', format, detected, value: r.value, notes };
  }

  const shift = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const r = parseYaml(shift ? text.slice(1) : text);
  if (!r.ok) {
    return { status: 'error', format, detected, error: { ...r.error, pos: r.error.pos + shift }, readableAsYaml: false };
  }
  const notes = r.notes.map((n) => shiftNote(n, shift));
  if (shift) notes.unshift({ level: 'info', text: '先頭の BOM (U+FEFF) は、出力には含めません。' });
  return { status: 'ok', format, detected, docs: r.docs, notes, shift };
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function shiftNote(n: Note, shift: number): Note {
  if (!shift || !n.at) return n;
  return { ...n, at: n.at.map((a) => ({ ...a, pos: a.pos >= 0 ? a.pos + shift : a.pos })) };
}

function unsafeIntegers(value: JNode): At[] {
  const out: At[] = [];
  const walk = (n: JNode) => {
    if (out.length >= MAX_LIST) return;
    if (n.t === 'num' && isUnsafeInteger(n.raw)) out.push({ pos: n.pos, label: n.raw });
    else if (n.t === 'obj') n.entries.forEach((e) => walk(e.value));
    else if (n.t === 'arr') n.items.forEach(walk);
  };
  walk(value);
  return out;
}

function unsafeNote(at: At[]): Note {
  return {
    level: 'info',
    text: '2^53 (約 9007 兆) を超える整数があります。このツールは桁をそのまま出力しますが、JavaScript など、数値を倍精度浮動小数点数で扱う実装で読み込むと、下の桁が変わることがあります。',
    at,
  };
}

const jsonIndent = (o: OutputOptions): JsonIndent => (o.oneLine ? 'min' : o.jsonIndent);

export type Rendered =
  | { ok: true; text: string; notes: Note[] }
  | { ok: false; error: { message: string; pos: number }; notes: Note[] };

export function render(p: Extract<Parsed, { status: 'ok' }>, o: OutputOptions): Rendered {
  if (p.format === 'json') {
    const notes: Note[] = [];
    const unsafe = unsafeIntegers(p.value);
    if (unsafe.length > 0) notes.push(unsafeNote(unsafe));
    if (o.format === 'json') return { ok: true, text: toJsonText(p.value, { indent: jsonIndent(o), sortKeys: o.sortKeys }), notes };
    return { ok: true, text: jnodeToYaml(p.value, { indent: o.yamlIndent, sortKeys: o.sortKeys, block: true, oneLine: o.oneLine }).replace(/\n$/, ''), notes };
  }

  if (o.format === 'yaml') {
    const notes: Note[] = [];
    if (o.oneLine && docHasComments(p.docs)) notes.push({ level: 'info', text: 'コメントは 1 行には書けないため、1 行の表示では出力しません。' });
    if (o.oneLine && p.docs.length > 1) notes.push({ level: 'info', text: `ドキュメントが ${p.docs.length} 個あるため、ドキュメントごとに 1 行にし、--- で区切っています。` });
    return { ok: true, text: formatYaml(p.docs, { indent: o.yamlIndent, sortKeys: o.sortKeys, block: o.block, oneLine: o.oneLine }).replace(/\n$/, ''), notes };
  }
  const r = yamlToJNode(p.docs);
  if (!r.ok) return { ok: false, error: { ...r.error, pos: r.error.pos >= 0 ? r.error.pos + p.shift : r.error.pos }, notes: [] };
  const notes = r.notes.map((n) => shiftNote(n, p.shift));
  const unsafe = unsafeIntegers(r.value);
  if (unsafe.length > 0) notes.push(shiftNote(unsafeNote(unsafe), p.shift));
  return { ok: true, text: toJsonText(r.value, { indent: jsonIndent(o), sortKeys: o.sortKeys }), notes };
}

/** 状態の表示用: 値の概要 */
export function describe(p: Extract<Parsed, { status: 'ok' }>): string {
  const kind = (n: JNode | null): string => {
    if (!n) return '値なし';
    switch (n.t) {
      case 'obj':
        return `オブジェクト (キー ${n.entries.length} 個)`;
      case 'arr':
        return `配列 (要素 ${n.items.length} 個)`;
      case 'str':
        return '文字列';
      case 'num':
        return '数値';
      case 'bool':
        return '真偽値';
      case 'null':
        return 'null';
    }
  };
  if (p.format === 'json') return kind(p.value);
  return p.docs.length === 1 ? 'ドキュメント 1 個' : `ドキュメント ${p.docs.length} 個`;
}

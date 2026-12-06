/**
 * JSON の値を表す木。数値は元の書き方 (raw) のまま持ち、桁あふれや 1.0 → 1 のような書き換えを起こさない。
 * pos は入力の中の位置 (0 始まり)。変換で作った値は -1。
 */
export type JNode =
  | { t: 'obj'; entries: JEntry[]; pos: number }
  | { t: 'arr'; items: JNode[]; pos: number }
  | { t: 'str'; v: string; pos: number }
  | { t: 'num'; raw: string; pos: number }
  | { t: 'bool'; v: boolean; pos: number }
  | { t: 'null'; pos: number };

export type JEntry = { key: string; value: JNode; pos: number };

export type JsonIndent = 2 | 4 | 'tab' | 'min';

/** JSON の数値の文法 (RFC 8259) */
export const JSON_NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/;

function compareKeys(a: JEntry, b: JEntry): number {
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

export function sortedEntries(entries: JEntry[], sortKeys: boolean): JEntry[] {
  return sortKeys ? [...entries].sort(compareKeys) : entries;
}

/**
 * 同じキーが複数あるとき、最後の値を使い、位置は最初のものにする (JSON.parse と同じ)。
 * YAML への変換のように、重複を許さない出力で使う。
 */
export function dedupEntries(entries: JEntry[]): JEntry[] {
  const idx = new Map<string, number>();
  const out: JEntry[] = [];
  for (const e of entries) {
    const i = idx.get(e.key);
    if (i === undefined) {
      idx.set(e.key, out.length);
      out.push(e);
    } else {
      out[i] = { ...out[i], value: e.value };
    }
  }
  return out;
}

/** JSON のテキストにする。重複したキーも、入力のとおりに残す */
export function toJsonText(node: JNode, opts: { indent: JsonIndent; sortKeys: boolean }): string {
  const unit = opts.indent === 'min' ? '' : opts.indent === 'tab' ? '\t' : ' '.repeat(opts.indent);
  const nl = opts.indent === 'min' ? '' : '\n';
  const colon = opts.indent === 'min' ? ':' : ': ';
  const parts: string[] = [];
  const walk = (n: JNode, ind: string) => {
    switch (n.t) {
      case 'obj': {
        if (n.entries.length === 0) {
          parts.push('{}');
          return;
        }
        const inner = ind + unit;
        parts.push('{', nl);
        sortedEntries(n.entries, opts.sortKeys).forEach((e, i) => {
          if (i > 0) parts.push(',', nl);
          parts.push(inner, JSON.stringify(e.key), colon);
          walk(e.value, inner);
        });
        parts.push(nl, ind, '}');
        return;
      }
      case 'arr': {
        if (n.items.length === 0) {
          parts.push('[]');
          return;
        }
        const inner = ind + unit;
        parts.push('[', nl);
        n.items.forEach((v, i) => {
          if (i > 0) parts.push(',', nl);
          parts.push(inner);
          walk(v, inner);
        });
        parts.push(nl, ind, ']');
        return;
      }
      case 'str':
        parts.push(JSON.stringify(n.v));
        return;
      case 'num':
        parts.push(n.raw);
        return;
      case 'bool':
        parts.push(n.v ? 'true' : 'false');
        return;
      case 'null':
        parts.push('null');
        return;
    }
  };
  walk(node, '');
  return parts.join('');
}

/** 安全に扱える整数の範囲 (2^53 - 1) を超える整数か */
export function isUnsafeInteger(raw: string): boolean {
  if (!/^-?\d+$/.test(raw)) return false;
  const digits = raw.replace(/^-?0*/, '');
  return digits.length > 16 || (digits.length === 16 && digits > '9007199254740991');
}

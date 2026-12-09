import { JSON_NUMBER, type JEntry, type JNode } from './jnode';
import { t } from '../i18n/core';

/**
 * JSON (RFC 8259) のパーサー。JSON.parse ではなく自前で解析するのは、次のため。
 * - エラーの位置と、よくある間違い (末尾のカンマ、コメント、単一引用符など) の説明を出す
 * - 重複したキーを見つける (JSON.parse は黙って最後の値を使う)
 * - 数値を元の書き方のまま持つ (大きな整数の桁が落ちない)
 */

export type JsonError = { message: string; pos: number };
export type DuplicateKey = { key: string; pos: number; firstPos: number };

export type JsonParseResult =
  | { ok: true; value: JNode; duplicates: DuplicateKey[]; bom: boolean }
  | { ok: false; error: JsonError };

/** 入れ子の深さの上限 (スタックあふれを防ぐ) */
export const MAX_DEPTH = 1000;

class Fail extends Error {
  constructor(
    message: string,
    readonly pos: number,
  ) {
    super(message);
  }
}

const show = (c: string) => (c === '\n' ? t.jsonParse1 : c === '\t' ? t.outputPane16 : t.jsonParse2(c));

export function parseJson(input: string): JsonParseResult {
  const bom = input.charCodeAt(0) === 0xfeff;
  const s = input;
  let i = bom ? 1 : 0;
  const duplicates: DuplicateKey[] = [];
  /** 閉じていない { [ の位置 (途中で終わったときの説明用) */
  const open: { ch: string; pos: number }[] = [];

  const ws = () => {
    for (;;) {
      const c = s.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else if (c === 47 && (s[i + 1] === '/' || s[i + 1] === '*')) throw new Fail(t.jsonParse3, i);
      else if (c === 35) throw new Fail(t.jsonParse4, i);
      else if (c === 0xa0 || c === 0x3000 || c === 0xfeff) throw new Fail(t.jsonParse5, i);
      else return;
    }
  };

  const eof = (): never => {
    const last = open[open.length - 1];
    if (last) {
      throw new Fail(
        t.jsonParse8(last.ch === '{' ? t.jsonParse6 : t.jsonParse7),
        last.pos,
      );
    }
    throw new Fail(t.jsonParse9, i);
  };

  const parseString = (): string => {
    const start = i;
    i++; // "
    let out = '';
    let seg = i;
    for (;;) {
      if (i >= s.length) throw new Fail(t.jsonParse10, start);
      const c = s.charCodeAt(i);
      if (c === 34) {
        out += s.slice(seg, i);
        i++;
        return out;
      }
      if (c === 92) {
        out += s.slice(seg, i);
        const e = s[i + 1];
        const map: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e !== undefined && e in map) {
          out += map[e];
          i += 2;
        } else if (e === 'u') {
          const hex = s.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Fail(t.jsonParse11, i);
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (e === undefined) {
          throw new Fail(t.jsonParse10, start);
        } else {
          throw new Fail(t.jsonParse12(e), i);
        }
        seg = i;
        continue;
      }
      if (c < 0x20) {
        if (c === 10 || c === 13) {
          throw new Fail(t.jsonParse13, i);
        }
        throw new Fail(t.jsonParse14(c === 9 ? t.outputPane16 : 'U+' + c.toString(16).toUpperCase().padStart(4, '0'), c === 9 ? '\\t' : '\\u' + c.toString(16).padStart(4, '0')), i);
      }
      i++;
    }
  };

  const parseNumber = (): string => {
    const start = i;
    if (/^-Infinity/.test(s.slice(i, i + 9))) throw new Fail(t.jsonParse15, start);
    const m = /^[-+0-9.eExXa-fA-F_]+/.exec(s.slice(i, i + 400));
    const raw = m ? m[0] : s[i];
    // 「-」のあとに続く 16 進数の英字などを含みすぎないよう、JSON の数値として最長の部分を探す
    const jm = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/.exec(raw);
    const ok = jm ? jm[0] : '';
    if (ok !== '' && ok === raw) {
      i += raw.length;
      return raw;
    }
    if (raw.startsWith('+')) throw new Fail(t.jsonParse16, start);
    if (/^-?0[xX]/.test(raw)) throw new Fail(t.jsonParse17, start);
    if (/^-?0\d/.test(raw)) throw new Fail(t.jsonParse18, start);
    if (/^-?\./.test(raw)) throw new Fail(t.jsonParse19, start);
    if (/^-?\d+\.(?!\d)/.test(raw)) throw new Fail(t.jsonParse20, start + (ok.length || 0));
    if (raw.includes('_')) throw new Fail(t.jsonParse21, start);
    if (ok === '') throw new Fail(t.jsonParse22, start);
    // 数値のあとに英字などが続いている
    i += ok.length;
    return ok;
  };

  const literal = (word: string, start: number) => {
    if (word === 'true' || word === 'false' || word === 'null') return;
    const lower = word.toLowerCase();
    if (lower === 'true' || lower === 'false' || lower === 'null') {
      throw new Fail(t.jsonParse23(word), start);
    }
    if (word === 'NaN' || word === 'Infinity' || word === 'undefined') {
      throw new Fail(t.jsonParse24(word), start);
    }
    throw new Fail(t.jsonParse25(word), start);
  };

  const parseValue = (depth: number): JNode => {
    ws();
    if (i >= s.length) eof();
    if (depth > MAX_DEPTH) throw new Fail(t.jsonParse26(MAX_DEPTH), i);
    const start = i;
    const c = s[i];
    if (c === '{') {
      open.push({ ch: '{', pos: i });
      i++;
      const entries: JEntry[] = [];
      const seen = new Map<string, number>();
      ws();
      if (s[i] === '}') {
        i++;
        open.pop();
        return { t: 'obj', entries, pos: start };
      }
      for (;;) {
        ws();
        if (i >= s.length) eof();
        const kpos = i;
        if (s[i] === '}') throw new Fail(t.jsonParse27, lastComma);
        if (s[i] === "'") throw new Fail(t.jsonParse28, i);
        if (s[i] !== '"') {
          if (/[A-Za-z_$]/.test(s[i])) throw new Fail(t.jsonParse29, i);
          throw new Fail(t.jsonParse30(show(s[i])), i);
        }
        const key = parseString();
        ws();
        if (i >= s.length) eof();
        if (s[i] !== ':') {
          if (s[i] === '=') throw new Fail(t.jsonParse31, i);
          throw new Fail(t.jsonParse32(show(s[i])), i);
        }
        i++;
        const value = parseValue(depth + 1);
        const first = seen.get(key);
        if (first !== undefined) duplicates.push({ key, pos: kpos, firstPos: first });
        else seen.set(key, kpos);
        entries.push({ key, value, pos: kpos });
        ws();
        if (i >= s.length) eof();
        if (s[i] === ',') {
          lastComma = i;
          i++;
          continue;
        }
        if (s[i] === '}') {
          i++;
          open.pop();
          return { t: 'obj', entries, pos: start };
        }
        if (s[i] === '"') throw new Fail(t.jsonParse33, i);
        if (s[i] === ']') throw new Fail(t.jsonParse34, i);
        throw new Fail(t.jsonParse35(show(s[i])), i);
      }
    }
    if (c === '[') {
      open.push({ ch: '[', pos: i });
      i++;
      const items: JNode[] = [];
      ws();
      if (s[i] === ']') {
        i++;
        open.pop();
        return { t: 'arr', items, pos: start };
      }
      for (;;) {
        ws();
        if (s[i] === ']') throw new Fail(t.jsonParse27, lastComma);
        if (s[i] === ',') throw new Fail(t.jsonParse36, i);
        items.push(parseValue(depth + 1));
        ws();
        if (i >= s.length) eof();
        if (s[i] === ',') {
          lastComma = i;
          i++;
          continue;
        }
        if (s[i] === ']') {
          i++;
          open.pop();
          return { t: 'arr', items, pos: start };
        }
        if (s[i] === '}') throw new Fail(t.jsonParse37, i);
        throw new Fail(t.jsonParse38(show(s[i])), i);
      }
    }
    if (c === '"') return { t: 'str', v: parseString(), pos: start };
    if (c === "'") throw new Fail(t.jsonParse39, i);
    if (c === '-' || c === '+' || c === '.' || (c >= '0' && c <= '9')) {
      const raw = parseNumber();
      if (!JSON_NUMBER.test(raw)) throw new Fail(t.jsonParse22, start);
      return { t: 'num', raw, pos: start };
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 100))!;
      literal(m[0], start);
      i += m[0].length;
      if (m[0] === 'null') return { t: 'null', pos: start };
      return { t: 'bool', v: m[0] === 'true', pos: start };
    }
    if (c === '}' || c === ']') throw new Fail(t.jsonParse40(show(c)), i);
    if (c === ',') throw new Fail(t.jsonParse41, i);
    throw new Fail(t.jsonParse40(show(c)), i);
  };

  let lastComma = -1;
  try {
    ws();
    if (i >= s.length) return { ok: false, error: { message: t.jsonParse42, pos: 0 } };
    const value = parseValue(0);
    ws();
    if (i < s.length) {
      const c = s[i];
      const msg =
        c === '{' || c === '[' || c === '"'
          ? t.jsonParse43
          : c === ',' && open.length === 0
            ? t.jsonParse44
            : t.jsonParse45(show(c));
      return { ok: false, error: { message: msg, pos: i } };
    }
    return { ok: true, value, duplicates, bom };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: { message: e.message, pos: e.pos } };
    if (e instanceof RangeError) return { ok: false, error: { message: t.jsonParse46, pos: 0 } };
    throw e;
  }
}

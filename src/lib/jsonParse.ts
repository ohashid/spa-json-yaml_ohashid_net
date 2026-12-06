import { JSON_NUMBER, type JEntry, type JNode } from './jnode';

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

const show = (c: string) => (c === '\n' ? '改行' : c === '\t' ? 'タブ' : `「${c}」`);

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
      else if (c === 47 && (s[i + 1] === '/' || s[i + 1] === '*')) throw new Fail('JSON にはコメント (// や /* */) を書けません。', i);
      else if (c === 35) throw new Fail('JSON にはコメント (#) を書けません。', i);
      else if (c === 0xa0 || c === 0x3000 || c === 0xfeff) throw new Fail('全角スペースや特殊な空白は、JSON の空白として使えません。', i);
      else return;
    }
  };

  const eof = (): never => {
    const last = open[open.length - 1];
    if (last) {
      throw new Fail(
        `途中で終わっています。${last.ch === '{' ? '「{」' : '「[」'}が閉じていません (この位置で開いています)。`,
        last.pos,
      );
    }
    throw new Fail('値がありません。', i);
  };

  const parseString = (): string => {
    const start = i;
    i++; // "
    let out = '';
    let seg = i;
    for (;;) {
      if (i >= s.length) throw new Fail('文字列の「"」が閉じていません (この位置で始まっています)。', start);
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
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Fail('「\\u」のあとには 16 進数を 4 桁書きます (例: \\u3042)。', i);
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (e === undefined) {
          throw new Fail('文字列の「"」が閉じていません (この位置で始まっています)。', start);
        } else {
          throw new Fail(`「\\${e}」は JSON のエスケープではありません。使えるのは \\" \\\\ \\/ \\b \\f \\n \\r \\t \\uXXXX です。`, i);
        }
        seg = i;
        continue;
      }
      if (c < 0x20) {
        if (c === 10 || c === 13) {
          throw new Fail('文字列の中で改行しています。改行は \\n と書くか、文字列の「"」の閉じ忘れがないか確認してください。', i);
        }
        throw new Fail(`文字列の中に制御文字 (${c === 9 ? 'タブ' : 'U+' + c.toString(16).toUpperCase().padStart(4, '0')}) をそのまま書けません。${c === 9 ? '\\t' : '\\u' + c.toString(16).padStart(4, '0')} と書きます。`, i);
      }
      i++;
    }
  };

  const parseNumber = (): string => {
    const start = i;
    if (/^-Infinity/.test(s.slice(i, i + 9))) throw new Fail('JSON では「-Infinity」を使えません。値がない場合は null を使います。', start);
    const m = /^[-+0-9.eExXa-fA-F_]+/.exec(s.slice(i, i + 400));
    const raw = m ? m[0] : s[i];
    // 「-」のあとに続く 16 進数の英字などを含みすぎないよう、JSON の数値として最長の部分を探す
    const jm = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/.exec(raw);
    const ok = jm ? jm[0] : '';
    if (ok !== '' && ok === raw) {
      i += raw.length;
      return raw;
    }
    if (raw.startsWith('+')) throw new Fail('JSON の数値の先頭に「+」は付けられません。', start);
    if (/^-?0[xX]/.test(raw)) throw new Fail('JSON では 16 進数を使えません。10 進数で書きます。', start);
    if (/^-?0\d/.test(raw)) throw new Fail('JSON の数値は、先頭に 0 を付けられません (0 だけ、または 0.5 のような小数は可)。', start);
    if (/^-?\./.test(raw)) throw new Fail('JSON の小数は、小数点の前に数字が必要です (例: 0.5)。', start);
    if (/^-?\d+\.(?!\d)/.test(raw)) throw new Fail('JSON の小数は、小数点のあとに数字が必要です (例: 1.0)。', start + (ok.length || 0));
    if (raw.includes('_')) throw new Fail('JSON の数値に「_」(桁区切り) は使えません。', start);
    if (ok === '') throw new Fail('数値として読めません。', start);
    // 数値のあとに英字などが続いている
    i += ok.length;
    return ok;
  };

  const literal = (word: string, start: number) => {
    if (word === 'true' || word === 'false' || word === 'null') return;
    const lower = word.toLowerCase();
    if (lower === 'true' || lower === 'false' || lower === 'null') {
      throw new Fail(`「${word}」は使えません。true・false・null は小文字で書きます。`, start);
    }
    if (word === 'NaN' || word === 'Infinity' || word === 'undefined') {
      throw new Fail(`JSON では「${word}」を使えません。値がない場合は null を使います。`, start);
    }
    throw new Fail(`「${word}」は JSON の値ではありません。文字列なら「"」で囲みます。`, start);
  };

  const parseValue = (depth: number): JNode => {
    ws();
    if (i >= s.length) eof();
    if (depth > MAX_DEPTH) throw new Fail(`入れ子が深すぎます (${MAX_DEPTH} 段まで)。`, i);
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
        if (s[i] === '}') throw new Fail('最後の要素のあとにカンマ (,) があります。JSON では末尾にカンマを書けません。', lastComma);
        if (s[i] === "'") throw new Fail('キーは二重引用符 (") で囲みます。単一引用符 (\') は使えません。', i);
        if (s[i] !== '"') {
          if (/[A-Za-z_$]/.test(s[i])) throw new Fail('キーは二重引用符 (") で囲みます (例: "name")。', i);
          throw new Fail(`キー (二重引用符で囲んだ文字列) が必要なところに ${show(s[i])} があります。`, i);
        }
        const key = parseString();
        ws();
        if (i >= s.length) eof();
        if (s[i] !== ':') {
          if (s[i] === '=') throw new Fail('キーと値の間は「:」で区切ります。「=」は使えません。', i);
          throw new Fail(`キーのあとに「:」が必要なところに ${show(s[i])} があります。`, i);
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
        if (s[i] === '"') throw new Fail('カンマ (,) が抜けています。要素と要素の間には「,」が必要です。', i);
        if (s[i] === ']') throw new Fail('「{」で始めたオブジェクトを「]」で閉じています。「}」で閉じます。', i);
        throw new Fail(`「,」か「}」が必要なところに ${show(s[i])} があります。`, i);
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
        if (s[i] === ']') throw new Fail('最後の要素のあとにカンマ (,) があります。JSON では末尾にカンマを書けません。', lastComma);
        if (s[i] === ',') throw new Fail('値がないままカンマ (,) が続いています。', i);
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
        if (s[i] === '}') throw new Fail('「[」で始めた配列を「}」で閉じています。「]」で閉じます。', i);
        throw new Fail(`カンマ (,) が抜けているか、「,」か「]」が必要なところに ${show(s[i])} があります。`, i);
      }
    }
    if (c === '"') return { t: 'str', v: parseString(), pos: start };
    if (c === "'") throw new Fail('文字列は二重引用符 (") で囲みます。単一引用符 (\') は使えません。', i);
    if (c === '-' || c === '+' || c === '.' || (c >= '0' && c <= '9')) {
      const raw = parseNumber();
      if (!JSON_NUMBER.test(raw)) throw new Fail('数値として読めません。', start);
      return { t: 'num', raw, pos: start };
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 100))!;
      literal(m[0], start);
      i += m[0].length;
      if (m[0] === 'null') return { t: 'null', pos: start };
      return { t: 'bool', v: m[0] === 'true', pos: start };
    }
    if (c === '}' || c === ']') throw new Fail(`値が必要なところに ${show(c)} があります。`, i);
    if (c === ',') throw new Fail('値がないままカンマ (,) があります。', i);
    throw new Fail(`値が必要なところに ${show(c)} があります。`, i);
  };

  let lastComma = -1;
  try {
    ws();
    if (i >= s.length) return { ok: false, error: { message: '入力が空です。', pos: 0 } };
    const value = parseValue(0);
    ws();
    if (i < s.length) {
      const c = s[i];
      const msg =
        c === '{' || c === '[' || c === '"'
          ? '1 つ目の値のあとに、さらに値が続いています。JSON のテキストには値を 1 つだけ書けます (複数なら配列にします)。'
          : c === ',' && open.length === 0
            ? '値のあとに余分なカンマ (,) があります。'
            : `値のあとに余分な文字 ${show(c)} があります。`;
      return { ok: false, error: { message: msg, pos: i } };
    }
    return { ok: true, value, duplicates, bom };
  } catch (e) {
    if (e instanceof Fail) return { ok: false, error: { message: e.message, pos: e.pos } };
    if (e instanceof RangeError) return { ok: false, error: { message: '入れ子が深すぎるため、解析できません。', pos: 0 } };
    throw e;
  }
}

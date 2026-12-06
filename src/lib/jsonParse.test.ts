import { describe, expect, it } from 'vitest';
import { toJsonText, isUnsafeInteger } from './jnode';
import { parseJson } from './jsonParse';
import { lineCol } from './position';

function err(text: string) {
  const r = parseJson(text);
  if (r.ok) throw new Error('エラーになるはず: ' + text);
  return { ...r.error, ...lineCol(text, r.error.pos) };
}

function fmt(text: string, indent: 2 | 4 | 'tab' | 'min' = 2, sortKeys = false) {
  const r = parseJson(text);
  if (!r.ok) throw new Error(r.error.message);
  return toJsonText(r.value, { indent, sortKeys });
}

describe('parseJson', () => {
  it('正しい JSON を読み、整形する', () => {
    expect(fmt('{"a":1,"b":[true,null,"x"],"c":{}}')).toBe('{\n  "a": 1,\n  "b": [\n    true,\n    null,\n    "x"\n  ],\n  "c": {}\n}');
    expect(fmt('{ "a" : [ 1 , 2 ] }', 'min')).toBe('{"a":[1,2]}');
    expect(fmt('[1]', 'tab')).toBe('[\n\t1\n]');
  });

  it('数値は元の書き方のまま (桁落ち・1.0 → 1 をしない)', () => {
    expect(fmt('[12345678901234567890, 1.0, 1e400, -0, 0.10]', 'min')).toBe('[12345678901234567890,1.0,1e400,-0,0.10]');
  });

  it('キーを並べ替える', () => {
    expect(fmt('{"b":1,"a":{"d":1,"c":2}}', 'min', true)).toBe('{"a":{"c":2,"d":1},"b":1}');
  });

  it('文字列のエスケープを読む', () => {
    const r = parseJson('"a\\n\\t\\"\\u3042\\/"');
    expect(r.ok && r.value.t === 'str' && r.value.v).toBe('a\n\t"あ/');
  });

  it('重複したキーを見つける', () => {
    const r = parseJson('{"a":1,\n"b":2,\n"a":3}');
    expect(r.ok && r.duplicates.map((d) => d.key)).toEqual(['a']);
  });

  it('末尾のカンマの位置を示す', () => {
    const e = err('{\n  "a": 1,\n}');
    expect(e.message).toContain('末尾にカンマ');
    expect([e.line, e.col]).toEqual([2, 9]);
    expect(err('[1, 2,]').message).toContain('末尾にカンマ');
  });

  it('よくある間違いを説明する', () => {
    expect(err('{"a": 1 // c\n}').message).toContain('コメント');
    expect(err("{'a': 1}").message).toContain('二重引用符');
    expect(err('{a: 1}').message).toContain('二重引用符');
    expect(err('{"a": True}').message).toContain('小文字');
    expect(err('{"a": NaN}').message).toContain('NaN');
    expect(err('[-Infinity]').message).toContain('Infinity');
    expect(err('[01]').message).toContain('先頭に 0');
    expect(err('[+1]').message).toContain('+');
    expect(err('[.5]').message).toContain('小数点の前');
    expect(err('[0x1F]').message).toContain('16 進数');
    expect(err('{"a": 1 "b": 2}').message).toContain('カンマ (,) が抜けて');
    expect(err('{"a" 1}').message).toContain('「:」');
    expect(err('"a\nb"').message).toContain('改行');
    expect(err('"a\\x"').message).toContain('\\x');
    expect(err('{"a": 1}{"b": 2}').message).toContain('値を 1 つだけ');
    expect(err('[1}').message).toContain('「]」で閉じます');
  });

  it('途中で終わっているときは、閉じていない括弧の位置を示す', () => {
    const e = err('{\n  "a": [1, 2\n');
    expect(e.message).toContain('「[」が閉じていません');
    expect([e.line, e.col]).toEqual([2, 8]);
    expect(err('"abc').message).toContain('「"」が閉じていません');
    expect(err('   ').message).toContain('空');
  });

  it('深すぎる入れ子はエラーにする (スタックあふれを起こさない)', () => {
    expect(err('['.repeat(5000) + ']'.repeat(5000)).message).toContain('深すぎ');
  });

  it('先頭の BOM を読み飛ばす', () => {
    const r = parseJson(String.fromCharCode(0xfeff) + '{"a":1}');
    expect(r.ok && r.bom).toBe(true);
  });
});

describe('isUnsafeInteger', () => {
  it('2^53 - 1 を超える整数を見分ける', () => {
    expect(isUnsafeInteger('9007199254740991')).toBe(false);
    expect(isUnsafeInteger('9007199254740992')).toBe(true);
    expect(isUnsafeInteger('-12345678901234567890')).toBe(true);
    expect(isUnsafeInteger('1.5')).toBe(false);
  });
});

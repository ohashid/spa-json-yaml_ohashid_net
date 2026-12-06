import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, detectFormat, embeddedJson, parseInput, render, type OutputOptions, type Parsed } from './process';
import { lineCol } from './position';

function ok(text: string, mode: 'auto' | 'json' | 'yaml' = 'auto') {
  const p = parseInput(text, mode);
  if (p.status !== 'ok') throw new Error(p.status === 'error' ? p.error.message : 'empty');
  return p;
}

function out(text: string, o: Partial<OutputOptions>, mode: 'auto' | 'json' | 'yaml' = 'auto') {
  const r = render(ok(text, mode), { ...DEFAULT_OPTIONS, ...o });
  if (!r.ok) throw new Error(r.error.message);
  return r;
}

const notesText = (r: { notes: { text: string; at?: { label?: string }[] }[] }) =>
  r.notes.map((n) => n.text + ' ' + (n.at ?? []).map((a) => a.label).join(' / ')).join('\n');

describe('detectFormat', () => {
  it('{ か [ で始まれば JSON、それ以外は YAML', () => {
    expect(detectFormat('  {"a":1}')).toBe('json');
    expect(detectFormat('\n[1]')).toBe('json');
    expect(detectFormat('a: 1')).toBe('yaml');
    expect(detectFormat('- 1')).toBe('yaml');
    expect(detectFormat('"a"')).toBe('json');
    expect(detectFormat('"a": 1')).toBe('yaml');
  });
});

describe('JSON → YAML', () => {
  it('基本の変換', () => {
    expect(out('{"a":1,"b":[1,"x"],"c":{"d":null},"e":[],"f":{}}', { format: 'yaml' }).text).toBe(
      'a: 1\nb:\n  - 1\n  - x\nc:\n  d: null\ne: []\nf: {}',
    );
  });

  it('YAML 1.1 で別の型になる文字列は引用符で囲む (ノルウェー問題など)', () => {
    const t = out('{"on":"yes","country":"NO","mode":"0755","t":"12:30","d":"2026-12-06","v":"1.0","n":"null","s":"plain"}', { format: 'yaml' }).text;
    expect(t).toBe('"on": "yes"\ncountry: "NO"\nmode: "0755"\nt: "12:30"\nd: "2026-12-06"\nv: "1.0"\n"n": "null"\ns: plain');
  });

  it('数値は元の書き方のまま', () => {
    expect(out('{"big":12345678901234567890,"f":1.0,"e":1e3}', { format: 'yaml' }).text).toBe('big: 12345678901234567890\nf: 1.0\ne: 1e3');
  });

  it('複数行の文字列はブロック形式にし、長い行は折り返さない', () => {
    const long = 'x'.repeat(200) + ' ' + 'y'.repeat(50);
    const t = out(JSON.stringify({ m: 'line1\nline2', l: long }), { format: 'yaml' }).text;
    expect(t).toBe(`m: |-\n  line1\n  line2\nl: ${long}`);
  });

  it('重複したキーは、あとの値を使う', () => {
    const r = out('{"a":1,"b":2,"a":3}', { format: 'yaml' });
    expect(r.text).toBe('a: 3\nb: 2');
  });

  it('インデント 4', () => {
    expect(out('{"a":{"b":[1]}}', { format: 'yaml', yamlIndent: 4 }).text).toBe('a:\n    b:\n        - 1');
  });
});

describe('YAML → JSON', () => {
  it('基本の変換', () => {
    expect(out('a: 1\nb: [x, "y"]\nc:\n  d: ~\n', { format: 'json', jsonIndent: 'min' }).text).toBe('{"a":1,"b":["x","y"],"c":{"d":null}}');
  });

  it('アンカー・エイリアス・マージキーを展開する', () => {
    const r = out('base: &b {x: 1, y: 2}\nc:\n  <<: *b\n  y: 3\n', { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe('{"base":{"x":1,"y":2},"c":{"x":1,"y":3}}');
    expect(notesText(r)).toContain('展開');
  });

  it('CloudFormation の短縮形を変換する', () => {
    const y = 'A: !Ref Foo\nB: !GetAtt Res.Arn\nC: !Sub "${AWS::Region}"\nD: !If [Cond, !Ref X, !Ref "AWS::NoValue"]\nE: !GetAtt [R, Out.Value]\n';
    const r = out(y, { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe(
      '{"A":{"Ref":"Foo"},"B":{"Fn::GetAtt":["Res","Arn"]},"C":{"Fn::Sub":"${AWS::Region}"},"D":{"Fn::If":["Cond",{"Ref":"X"},{"Ref":"AWS::NoValue"}]},"E":{"Fn::GetAtt":["R","Out.Value"]}}',
    );
    expect(notesText(r)).toContain('CloudFormation');
  });

  it('知らないタグは外して値だけにし、注意を出す', () => {
    const r = out('a: !vault abc\n', { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe('{"a":"abc"}');
    expect(notesText(r)).toContain('!vault');
  });

  it('数値: JSON の書き方でないものは書き直す。0755 は 755 (YAML 1.2)', () => {
    const r = out('a: 0x1F\nb: 0o17\nc: +12\nd: 0755\ne: 1.0\nf: 12345678901234567890\n', { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe('{"a":31,"b":15,"c":12,"d":755,"e":1.0,"f":12345678901234567890}');
    expect(notesText(r)).toContain('0x1F → 31');
  });

  it('.inf は JSON にできない', () => {
    const r = render(ok('a: .inf\n'), { ...DEFAULT_OPTIONS, format: 'json' });
    expect(r.ok).toBe(false);
  });

  it('文字列以外のキーは文字列にする', () => {
    const r = out('1: a\ntrue: b\n', { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe('{"1":"a","true":"b"}');
    expect(notesText(r)).toContain('文字列以外のキー');
  });

  it('複数のドキュメントは配列にする', () => {
    const r = out('a: 1\n---\nb: 2\n', { format: 'json', jsonIndent: 'min' });
    expect(r.text).toBe('[{"a":1},{"b":2}]');
  });

  it('コメントが消えることを知らせる', () => {
    expect(notesText(out('# c\na: 1\n', { format: 'json' }))).toContain('コメント');
  });

  it('エイリアスの爆発 (billion laughs) を止める', () => {
    let y = 'a0: &a0 [x, x, x, x, x, x, x, x, x, x]\n';
    for (let i = 1; i < 9; i++) y += `a${i}: &a${i} [${Array(10).fill(`*a${i - 1}`).join(', ')}]\n`;
    const r = render(ok(y), { ...DEFAULT_OPTIONS, format: 'json' });
    expect(r.ok).toBe(false);
  });
});

describe('YAML の整形', () => {
  it('コメント・アンカー・数値の書き方を保ち、インデントをそろえる', () => {
    const y = '# head\na:   &x\n      k: 0755   # mode\n      big: 12345678901234567890\nb: *x\n';
    expect(out(y, { format: 'yaml' }).text).toBe('# head\na: &x\n  k: 0755 # mode\n  big: 12345678901234567890\nb: *x');
  });

  it('フロー形式をブロック形式にする (指定したとき)', () => {
    expect(out('a: {b: 1, c: [1, 2]}\n', { format: 'yaml', block: true }).text).toBe('a:\n  b: 1\n  c:\n    - 1\n    - 2');
    expect(out('a: {b: 1}\n', { format: 'yaml' }).text).toBe('a: { b: 1 }');
  });

  it('CloudFormation のタグを保つ', () => {
    expect(out('A: !Ref Foo\n', { format: 'yaml' }).text).toBe('A: !Ref Foo');
  });

  it('キーを並べ替える', () => {
    expect(out('b: 1\na: 2\n', { format: 'yaml', sortKeys: true }).text).toBe('a: 2\nb: 1');
  });

  it('複数のドキュメント', () => {
    expect(out('a: 1\n---\nb: 2\n', { format: 'yaml' }).text).toBe('a: 1\n---\nb: 2');
  });
});

describe('1 行の表示', () => {
  it('JSON は圧縮して 1 行にする', () => {
    expect(out('{"a": [1, 2], "b": {"c": "x"}}', { format: 'json', oneLine: true }).text).toBe('{"a":[1,2],"b":{"c":"x"}}');
    expect(out('a: [1, 2]\n', { format: 'json', oneLine: true }).text).toBe('{"a":[1,2]}');
  });

  it('JSON → YAML はフロー形式の 1 行にする', () => {
    expect(out('{"a": [1, 2], "b": {"c": "line1\\nline2"}, "on": "yes"}', { format: 'yaml', oneLine: true }).text).toBe(
      '{ a: [ 1, 2 ], b: { c: "line1\\nline2" }, "on": "yes" }',
    );
  });

  it('YAML の整形: コメントとブロック形式の文字列を 1 行に収め、そのことを知らせる', () => {
    const r = out('# c\na: &x\n  k: 0755 # mode\n  t: |\n    x\nb: *x\n', { format: 'yaml', oneLine: true });
    expect(r.text).toBe('{ a: &x { k: 0755, t: "x\\n" }, b: *x }');
    expect(notesText(r)).toContain('コメント');
  });

  it('既定は複数行', () => {
    expect(DEFAULT_OPTIONS.oneLine).toBe(false);
  });
});

describe('エラーと注意', () => {
  function error(text: string, mode: 'auto' | 'json' | 'yaml' = 'auto') {
    const p: Parsed = parseInput(text, mode);
    if (p.status !== 'error') throw new Error('エラーになるはず');
    return { ...p, ...lineCol(text, p.error.pos) };
  }

  it('YAML のエラーを日本語で説明し、位置を示す', () => {
    const e = error('a: 1\na: 2\n');
    expect(e.error.message).toContain('重複');
    expect(e.line).toBe(2);
    expect(error('a:\n\t- 1\n').error.message).toContain('タブ');
    expect(error('a: [1, 2\n').error.message).toBeTruthy();
  });

  it('自動判定で JSON として読めないが YAML なら読める入力を知らせる', () => {
    expect(error('{a: 1}').readableAsYaml).toBe(true);
    expect(error('{"a": 1,}').readableAsYaml).toBe(true);
    expect(error('{"a": 1,}', 'json').readableAsYaml).toBe(false);
  });

  it('YAML 1.1 で意味が変わる値を知らせる', () => {
    const p = ok('country: NO\nmode: 0755\nwhen: 2026-12-06\nname: abc\n');
    const t = notesText(p) + p.notes.flatMap((n) => n.at ?? []).map((a) => a.desc).join(' ');
    expect(t).toContain('NO');
    expect(t).toContain('0755');
    expect(t).toContain('2026-12-06');
    expect(t).not.toContain('abc');
  });

  it('大きな整数を知らせる', () => {
    expect(notesText(out('{"id": 12345678901234567890}', {}))).toContain('2^53');
  });

  it('空の入力', () => {
    expect(parseInput('  \n', 'auto').status).toBe('empty');
  });

  it('BOM 付きの YAML: 位置を入力に合わせる', () => {
    const text = String.fromCharCode(0xfeff) + 'a: 1\na: 2\n';
    const p = parseInput(text, 'auto');
    expect(p.status === 'error' && lineCol(text, p.error.pos).line).toBe(2);
  });

  it('文字列の中の JSON を見つける', () => {
    const p = ok('"{\\"a\\":1}"');
    expect(p.format === 'json' && embeddedJson(p.value)).toBe('{"a":1}');
  });
});

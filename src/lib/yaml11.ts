/**
 * YAML 1.1 との違い。
 * このツールは YAML 1.2 (core スキーマ) として解釈するが、PyYAML・Ansible・古い Ruby などの YAML 1.1 の
 * 読み込み側では、引用符のない次の値の意味が変わる (いわゆる「ノルウェー問題」など)。
 */

const BOOL_11 = /^(y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/;
const BOOL_12 = /^(true|True|TRUE|false|False|FALSE)$/;
const NULL_11 = /^(~|null|Null|NULL)?$/;
const INT_BIN = /^[-+]?0b[01_]+$/;
const INT_OCT = /^[-+]?0[0-7_]+$/;
const INT_DEC = /^[-+]?(0|[1-9][0-9_]*)$/;
const INT_HEX = /^[-+]?0x[0-9a-fA-F_]+$/;
const INT_60 = /^[-+]?[1-9][0-9_]*(:[0-5]?[0-9])+$/;
const FLOAT = /^[-+]?([0-9][0-9_]*)?\.[0-9_]*([eE][-+][0-9]+)?$/;
const FLOAT_60 = /^[-+]?[0-9][0-9_]*(:[0-5]?[0-9])+\.[0-9_]*$/;
const FLOAT_SPECIAL = /^([-+]?\.(inf|Inf|INF)|\.(nan|NaN|NAN))$/;
const TIMESTAMP =
  /^(\d{4}-\d\d-\d\d|\d{4}-\d\d?-\d\d?([Tt]|[ \t]+)\d\d?:\d\d:\d\d(\.\d*)?([ \t]*(Z|[-+]\d\d?(:\d\d)?))?)$/;

/**
 * YAML 1.2 では文字列になる引用符なしの値が、YAML 1.1 では別の型になる場合に、その説明を返す。
 * 該当しなければ null。
 */
export function yaml11ReadsStringAs(v: string): string | null {
  if (BOOL_11.test(v) && !BOOL_12.test(v)) return `真偽値 (${/^(y|yes|on|true)$/i.test(v) ? 'true' : 'false'})`;
  if (INT_60.test(v)) return '60 進数の整数';
  if (FLOAT_60.test(v)) return '60 進数の小数';
  if (INT_BIN.test(v)) return '2 進数の整数';
  if (v.includes('_') && (INT_DEC.test(v) || INT_HEX.test(v) || INT_OCT.test(v) || FLOAT.test(v))) return '数値 (「_」は桁区切り)';
  if (TIMESTAMP.test(v)) return '日付・日時';
  if (v === '=') return '値キー (=)';
  return null;
}

/**
 * YAML 1.2 で数値として読んだ値の書き方が、YAML 1.1 では別の値になる場合に説明を返す。
 * 例: 0755 は YAML 1.2 では 10 進数の 755、YAML 1.1 では 8 進数 (= 493)。
 */
export function yaml11ReadsNumberAs(source: string): string | null {
  const m = /^([-+]?)0([0-7]+)$/.exec(source);
  if (m) return `8 進数 (10 進数の ${m[1] === '-' ? '-' : ''}${parseInt(m[2], 8)})`;
  if (/^[-+]?0[0-9]+$/.test(source)) return '数値として不正 (8 進数に 8・9 は使えない) なため文字列';
  if (/^[-+]?0o[0-7]+$/.test(source)) return '文字列 (YAML 1.1 の 8 進数は 0o ではなく 0 で始める)';
  return null;
}

/**
 * JSON の文字列を YAML に書くとき、引用符で囲む必要があるか。
 * YAML 1.2 で文字列以外になる値は yaml ライブラリが自動で囲むので、ここでは YAML 1.1 で文字列以外になる値を見る。
 */
export function needsQuoteFor11(v: string): boolean {
  return (
    BOOL_11.test(v) ||
    NULL_11.test(v) ||
    INT_BIN.test(v) ||
    INT_OCT.test(v) ||
    INT_DEC.test(v) ||
    INT_HEX.test(v) ||
    INT_60.test(v) ||
    FLOAT.test(v) ||
    FLOAT_60.test(v) ||
    FLOAT_SPECIAL.test(v) ||
    TIMESTAMP.test(v) ||
    v === '=' ||
    v === '<<'
  );
}

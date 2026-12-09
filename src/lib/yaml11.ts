/**
 * YAML 1.1 との違い。
 * このツールは YAML 1.2 (core スキーマ) として解釈するが、PyYAML・Ansible・古い Ruby などの YAML 1.1 の
 * 読み込み側では、引用符のない次の値の意味が変わる (いわゆる「ノルウェー問題」など)。
 */
import { t } from '../i18n/core';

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
  if (BOOL_11.test(v) && !BOOL_12.test(v)) return t.yaml111(/^(y|yes|on|true)$/i.test(v) ? 'true' : 'false');
  if (INT_60.test(v)) return t.yaml112;
  if (FLOAT_60.test(v)) return t.yaml113;
  if (INT_BIN.test(v)) return t.yaml114;
  if (v.includes('_') && (INT_DEC.test(v) || INT_HEX.test(v) || INT_OCT.test(v) || FLOAT.test(v))) return t.yaml115;
  if (TIMESTAMP.test(v)) return t.yaml116;
  if (v === '=') return t.yaml117;
  return null;
}

/**
 * YAML 1.2 で数値として読んだ値の書き方が、YAML 1.1 では別の値になる場合に説明を返す。
 * 例: 0755 は YAML 1.2 では 10 進数の 755、YAML 1.1 では 8 進数 (= 493)。
 */
export function yaml11ReadsNumberAs(source: string): string | null {
  const m = /^([-+]?)0([0-7]+)$/.exec(source);
  if (m) return t.yaml118(m[1] === '-' ? '-' : '', parseInt(m[2], 8));
  if (/^[-+]?0[0-9]+$/.test(source)) return t.yaml119;
  if (/^[-+]?0o[0-7]+$/.test(source)) return t.yaml1110;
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

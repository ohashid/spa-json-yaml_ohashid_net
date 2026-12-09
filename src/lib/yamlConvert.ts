import {
  Document,
  Pair,
  Scalar,
  YAMLMap,
  YAMLSeq,
  isAlias,
  isMap,
  isScalar,
  isSeq,
  parseAllDocuments,
  visit,
  type ToStringOptions,
} from 'yaml';
import { JSON_NUMBER, dedupEntries, isUnsafeInteger, sortedEntries, type JEntry, type JNode } from './jnode';
import { needsQuoteFor11, yaml11ReadsNumberAs, yaml11ReadsStringAs } from './yaml11';
import { t } from '../i18n/core';

/** 注記の対象の位置。label は値など (等幅で表示)、desc はその説明 */
export type At = { pos: number; label?: string; desc?: string };
export type Note = { level: 'info' | 'warn'; text: string; at?: At[] };

/* ------------------------------------------------------------------ */
/* 数値の書き方を保つ                                                   */
/* ------------------------------------------------------------------ */

const NUMBER_TAGS = new Set(['tag:yaml.org,2002:int', 'tag:yaml.org,2002:float']);

/**
 * 数値を元の書き方 (source) のまま出力するタグの設定。
 * yaml ライブラリは数値を値から書き直すため、そのままでは 0755 → 755 や、大きな整数の桁落ちが起きる。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const customTags = (tags: any[]) =>
  tags.map((t) =>
    NUMBER_TAGS.has(t.tag) && typeof t.stringify === 'function'
      ? {
          ...t,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          stringify(item: any, ...rest: any[]) {
            if (isScalar(item) && typeof item.source === 'string' && /^[-+.\w:]+$/.test(item.source)) return item.source;
            return t.stringify(item, ...rest);
          },
        }
      : t,
  );

const PARSE_OPTIONS = { customTags, merge: true, uniqueKeys: true, prettyErrors: false } as const;

/* ------------------------------------------------------------------ */
/* 解析                                                                 */
/* ------------------------------------------------------------------ */

const ERROR_JA: Record<string, string> = {
  DUPLICATE_KEY: t.yamlConvert1,
  BAD_INDENT: t.yamlConvert2,
  TAB_AS_INDENT: t.yamlConvert3,
  BLOCK_AS_IMPLICIT_KEY: t.yamlConvert4,
  MULTILINE_IMPLICIT_KEY: t.yamlConvert4,
  MISSING_CHAR: t.yamlConvert5,
  UNEXPECTED_TOKEN: t.yamlConvert6,
  BAD_SCALAR_START: t.yamlConvert7,
  BAD_DQ_ESCAPE: t.yamlConvert8,
  BAD_ALIAS: t.yamlConvert9,
  ALIAS_PROPS: t.yamlConvert10,
  BAD_PROP_ORDER: t.yamlConvert11,
  MULTIPLE_ANCHORS: t.yamlConvert12,
  MULTIPLE_TAGS: t.yamlConvert13,
  BLOCK_IN_FLOW: t.yamlConvert14,
  KEY_OVER_1024_CHARS: t.yamlConvert15,
  BAD_DIRECTIVE: t.yamlConvert16,
  BAD_COLLECTION_TYPE: t.yamlConvert17,
  RESOURCE_EXHAUSTION: t.yamlConvert18,
  MULTIPLE_DOCS: t.yamlConvert19,
  NON_STRING_KEY: t.yamlConvert20,
};

export type YamlError = { message: string; detail: string; pos: number };

export type YamlParsed =
  | { ok: true; docs: Document.Parsed[]; notes: Note[] }
  | { ok: false; error: YamlError };

/** CloudFormation の短縮形のタグ。!Ref と !Condition 以外は Fn::<名前> になる */
const CFN_TAGS = new Set([
  'Ref',
  'Condition',
  'Base64',
  'Cidr',
  'FindInMap',
  'GetAtt',
  'GetAZs',
  'ImportValue',
  'Join',
  'Select',
  'Split',
  'Sub',
  'Transform',
  'And',
  'Equals',
  'If',
  'Not',
  'Or',
  'Length',
  'ToJsonString',
  'Contains',
  'EachMemberEquals',
  'EachMemberIn',
  'RefAll',
  'ValueOf',
  'ValueOfAll',
]);

const CORE_TAGS = new Set(['str', 'int', 'float', 'bool', 'null', 'map', 'seq'].map((t) => 'tag:yaml.org,2002:' + t));

const MAX_LIST = 20;

const posOf = (n: unknown): number => {
  const r = (n as { range?: [number, number, number] | null } | null)?.range;
  return r ? r[0] : -1;
};

export function parseYaml(text: string): YamlParsed {
  let docs: Document.Parsed[];
  try {
    docs = parseAllDocuments(text, PARSE_OPTIONS) as unknown as Document.Parsed[];
  } catch (e) {
    return { ok: false, error: { message: t.yamlConvert21, detail: String(e), pos: 0 } };
  }
  if (!Array.isArray(docs)) docs = [];
  for (const d of docs) {
    const e = d.errors[0];
    if (e) {
      return { ok: false, error: { message: ERROR_JA[e.code] ?? t.yamlConvert21, detail: e.message, pos: e.pos[0] } };
    }
  }

  const notes: Note[] = [];
  const otherWarnings: At[] = [];
  for (const d of docs) {
    for (const w of d.warnings) {
      // 解釈できないタグ (!Ref など) は、変換のときに扱う
      if (w.code === 'TAG_RESOLVE_FAILED') continue;
      otherWarnings.push({ pos: w.pos[0], label: w.message });
    }
  }
  if (otherWarnings.length > 0) {
    notes.push({ level: 'warn', text: t.yamlConvert22, at: otherWarnings.slice(0, MAX_LIST) });
  }

  // YAML 1.1 との違い
  const diff11: At[] = [];
  for (const d of docs) {
    visit(d, {
      Scalar(_, node) {
        if (node.type !== 'PLAIN' || node.tag || diff11.length >= MAX_LIST) return;
        const src = node.source ?? '';
        const as =
          typeof node.value === 'string'
            ? yaml11ReadsStringAs(node.value)
            : typeof node.value === 'number' || typeof node.value === 'bigint'
              ? yaml11ReadsNumberAs(src)
              : null;
        if (as) {
          const now = typeof node.value === 'string' ? t.process9 : t.yamlConvert23(String(node.value));
          diff11.push({ pos: posOf(node), label: src, desc: t.yamlConvert24(now, as) });
        }
      },
    });
  }
  if (diff11.length > 0) {
    notes.push({
      level: 'warn',
      text: t.yamlConvert25,
      at: diff11,
    });
  }
  return { ok: true, docs, notes };
}

/* ------------------------------------------------------------------ */
/* YAML → JSON の値                                                    */
/* ------------------------------------------------------------------ */

/** エイリアスの展開で値が爆発的に増える入力 (billion laughs) への対策 */
export const MAX_NODES = 1_000_000;

export class ConvertError extends Error {
  constructor(
    message: string,
    readonly pos: number,
  ) {
    super(message);
  }
}

type Ctx = {
  doc: Document.Parsed;
  count: number;
  aliases: number;
  merges: number;
  cfn: At[];
  unknownTags: At[];
  nonStringKeys: At[];
  rewritten: At[];
  /** いま変換している途中のコレクション (循環参照の検出用) */
  stack: Set<unknown>;
};

function scalarToJ(node: Scalar, ctx: Ctx): JNode {
  const pos = posOf(node);
  const v = node.value;
  if (v === null || v === undefined) return { t: 'null', pos };
  if (typeof v === 'boolean') return { t: 'bool', v, pos };
  if (typeof v === 'string') return { t: 'str', v, pos };
  if (typeof v === 'number' || typeof v === 'bigint') {
    const src = node.source ?? '';
    if (JSON_NUMBER.test(src)) return { t: 'num', raw: src, pos };
    let raw: string;
    const m = /^([-+]?)0([xo])([0-9a-fA-F]+)$/.exec(src);
    if (m) {
      raw = (m[1] === '-' ? '-' : '') + BigInt(`0${m[2]}${m[3]}`).toString();
    } else if (typeof v === 'bigint') {
      raw = v.toString();
    } else if (!Number.isFinite(v)) {
      throw new ConvertError(t.yamlConvert28(src, Number.isNaN(v) ? t.yamlConvert26 : t.yamlConvert27), pos);
    } else if (/^[-+]?\d+$/.test(src)) {
      raw = BigInt(src).toString(); // 0755 → 755、+12 → 12 (桁を落とさない)
    } else {
      raw = String(v);
    }
    ctx.rewritten.push({ pos, label: `${src} → ${raw}` });
    return { t: 'num', raw, pos };
  }
  // core スキーマでは来ないが、念のため文字列にする
  return { t: 'str', v: String(v), pos };
}

function keyToString(key: unknown, ctx: Ctx, depth: number): string {
  if (isAlias(key)) {
    const target = key.resolve(ctx.doc);
    if (!target) throw new ConvertError(t.yamlConvert29(key.source), posOf(key));
    return keyToString(target, ctx, depth);
  }
  if (key === null || key === undefined) {
    ctx.nonStringKeys.push({ pos: -1, label: t.yamlConvert30 });
    return 'null';
  }
  if (isScalar(key)) {
    const v = key.value;
    if (typeof v === 'string') return v;
    let s: string;
    if (v === null || v === undefined) s = 'null';
    else if (typeof v === 'number' || typeof v === 'bigint') {
      const j = scalarToJ(key, { ...ctx, rewritten: [] });
      s = j.t === 'num' ? j.raw : String(v);
    } else s = String(v);
    ctx.nonStringKeys.push({ pos: posOf(key), label: `${key.source ?? s} → "${s}"` });
    return s;
  }
  throw new ConvertError(t.yamlConvert31, posOf(key));
}

function toJ(node: unknown, ctx: Ctx, depth: number): JNode {
  if (++ctx.count > MAX_NODES) {
    throw new ConvertError(t.yamlConvert32(MAX_NODES.toLocaleString()), posOf(node));
  }
  if (depth > 1000) throw new ConvertError(t.yamlConvert33, posOf(node));
  if (node === null || node === undefined) return { t: 'null', pos: -1 };

  if (isAlias(node)) {
    ctx.aliases++;
    const target = node.resolve(ctx.doc);
    if (!target) throw new ConvertError(t.yamlConvert34(node.source), posOf(node));
    if (ctx.stack.has(target)) throw new ConvertError(t.yamlConvert35(node.source), posOf(node));
    return toJ(target, ctx, depth + 1);
  }

  const tag = (node as { tag?: string }).tag;
  if (tag && !CORE_TAGS.has(tag)) {
    const name = tag.startsWith('!') && !tag.startsWith('!!') ? tag.slice(1) : '';
    const pos = posOf(node);
    if (CFN_TAGS.has(name)) {
      const inner = untagged(node, ctx, depth);
      let value = inner;
      if (name === 'GetAtt' && inner.t === 'str') {
        const dot = inner.v.indexOf('.');
        value =
          dot > 0
            ? { t: 'arr', items: [{ t: 'str', v: inner.v.slice(0, dot), pos }, { t: 'str', v: inner.v.slice(dot + 1), pos }], pos }
            : inner;
      }
      const key = name === 'Ref' || name === 'Condition' ? name : `Fn::${name}`;
      ctx.cfn.push({ pos, label: `!${name} → ${key}` });
      return { t: 'obj', entries: [{ key, value, pos }], pos };
    }
    ctx.unknownTags.push({ pos, label: tag.replace(/^tag:yaml\.org,2002:/, '!!') });
  }
  return untagged(node, ctx, depth);
}

function untagged(node: unknown, ctx: Ctx, depth: number): JNode {
  if (isScalar(node)) return scalarToJ(node, ctx);
  if (isSeq(node)) {
    ctx.stack.add(node);
    const items = node.items.map((it) => toJ(it, ctx, depth + 1));
    ctx.stack.delete(node);
    return { t: 'arr', items, pos: posOf(node) };
  }
  if (isMap(node)) {
    ctx.stack.add(node);
    const out = new Map<string, JEntry>();
    for (const pair of node.items) {
      const k = pair.key;
      if (isScalar(k) && k.source === '<<' && !k.tag && k.type === 'PLAIN') {
        // マージキー: 明示したキーが優先。複数あるときは先に書いたものが優先
        ctx.merges++;
        const sources = isSeq(pair.value) ? pair.value.items : [pair.value];
        for (const src of sources) {
          const sub = toJ(src, ctx, depth + 1);
          if (sub.t !== 'obj') throw new ConvertError(t.yamlConvert36, posOf(src));
          for (const e of sub.entries) if (!out.has(e.key)) out.set(e.key, e);
        }
        continue;
      }
      const key = keyToString(k, ctx, depth);
      out.set(key, { key, value: toJ(pair.value, ctx, depth + 1), pos: posOf(k) });
    }
    ctx.stack.delete(node);
    return { t: 'obj', entries: [...out.values()], pos: posOf(node) };
  }
  return { t: 'null', pos: posOf(node) };
}

function hasComments(doc: Document.Parsed): boolean {
  if (doc.commentBefore || doc.comment) return true;
  let found = false;
  visit(doc, (_, node) => {
    const n = node as { commentBefore?: string | null; comment?: string | null };
    if (n && (n.commentBefore || n.comment)) {
      found = true;
      return visit.BREAK;
    }
  });
  return found;
}

export type YamlToJsonResult = { ok: true; value: JNode; notes: Note[] } | { ok: false; error: { message: string; pos: number } };

/** YAML のドキュメントを JSON の値にする。ドキュメントが複数なら配列にする */
export function yamlToJNode(docs: Document.Parsed[]): YamlToJsonResult {
  const notes: Note[] = [];
  const values: JNode[] = [];
  const all = { aliases: 0, merges: 0, cfn: [] as At[], unknownTags: [] as At[], nonStringKeys: [] as At[], rewritten: [] as At[], count: 0 };
  let comments = false;
  try {
    for (const doc of docs) {
      const ctx: Ctx = { ...all, doc, stack: new Set() };
      values.push(toJ(doc.contents, ctx, 0));
      Object.assign(all, { aliases: ctx.aliases, merges: ctx.merges, count: ctx.count });
      comments ||= hasComments(doc);
    }
  } catch (e) {
    if (e instanceof ConvertError) return { ok: false, error: { message: e.message, pos: e.pos } };
    if (e instanceof RangeError) return { ok: false, error: { message: t.yamlConvert37, pos: -1 } };
    throw e;
  }

  let value: JNode;
  if (values.length === 0) {
    value = { t: 'null', pos: -1 };
    notes.push({ level: 'info', text: t.yamlConvert38 });
  } else if (values.length === 1) {
    value = values[0];
  } else {
    value = { t: 'arr', items: values, pos: -1 };
    notes.push({ level: 'info', text: t.yamlConvert39(values.length) });
  }
  if (all.cfn.length > 0) {
    notes.push({ level: 'info', text: t.yamlConvert40, at: all.cfn.slice(0, MAX_LIST) });
  }
  if (all.aliases > 0 || all.merges > 0) {
    notes.push({
      level: 'info',
      text: t.yamlConvert42(all.merges > 0 ? t.yamlConvert41 : ''),
    });
  }
  if (comments) notes.push({ level: 'info', text: t.yamlConvert43 });
  if (all.unknownTags.length > 0) {
    notes.push({ level: 'warn', text: t.yamlConvert44, at: all.unknownTags.slice(0, MAX_LIST) });
  }
  if (all.nonStringKeys.length > 0) {
    notes.push({ level: 'warn', text: t.yamlConvert45, at: all.nonStringKeys.slice(0, MAX_LIST) });
  }
  if (all.rewritten.length > 0) {
    notes.push({ level: 'info', text: t.yamlConvert46, at: all.rewritten.slice(0, MAX_LIST) });
  }
  return { ok: true, value, notes };
}

/* ------------------------------------------------------------------ */
/* YAML の出力                                                          */
/* ------------------------------------------------------------------ */

/**
 * block: フロー形式 ({ } [ ]) をブロック形式にする。
 * oneLine: 全体を 1 行 (フロー形式) にする。コメントは出力しない (1 行には書けないため)。
 */
export type YamlOutOptions = { indent: 2 | 4; sortKeys: boolean; block: boolean; oneLine?: boolean };

type Commented = { comment?: string | null; commentBefore?: string | null; spaceBefore?: boolean } | null | undefined;

function stripComments(n: unknown) {
  const c = n as Commented;
  if (c && typeof c === 'object') {
    c.comment = null;
    c.commentBefore = null;
    c.spaceBefore = false;
  }
}

/** ドキュメントにコメントがあるか */
export function docHasComments(docs: Document.Parsed[]): boolean {
  return docs.some((d) => hasComments(d));
}

function toStringOptions(o: YamlOutOptions): ToStringOptions {
  // lineWidth: 0 で、長い文字列を折り返さない
  return { indent: o.indent, lineWidth: 0, minContentWidth: 0 };
}

function keyText(k: unknown): string {
  if (isScalar(k)) return k.source ?? String(k.value);
  if (isAlias(k)) return '*' + k.source;
  return '';
}

/** YAML を整形する。コメント・アンカー・タグ・数値の書き方は保つ */
export function formatYaml(docs: Document.Parsed[], o: YamlOutOptions): string {
  return docs
    .map((d, i) => {
      const doc = d.clone();
      visit(doc, {
        Map(_, n) {
          if (o.oneLine) {
            stripComments(n);
            n.flow = true;
          } else if (o.block && n.items.length > 0) n.flow = false;
          if (o.sortKeys) n.items.sort((a, b) => (keyText(a.key) < keyText(b.key) ? -1 : keyText(a.key) > keyText(b.key) ? 1 : 0));
        },
        Seq(_, n) {
          if (o.oneLine) {
            stripComments(n);
            n.flow = true;
          } else if (o.block && n.items.length > 0) n.flow = false;
        },
        Pair(_, p) {
          if (o.oneLine) {
            stripComments(p.key);
            stripComments(p.value);
          }
        },
        Scalar(_, n) {
          if (!o.oneLine) return;
          stripComments(n);
          // ブロック形式の文字列 (| や >) は 1 行に書けないため、二重引用符の形にする
          if (n.type === Scalar.BLOCK_LITERAL || n.type === Scalar.BLOCK_FOLDED || (typeof n.value === 'string' && /[\n\r]/.test(n.value))) {
            n.type = Scalar.QUOTE_DOUBLE;
          }
        },
        Alias(_, n) {
          if (o.oneLine) stripComments(n);
        },
      });
      if (o.oneLine) stripComments(doc);
      if (i > 0 && doc.directives) doc.directives.docStart = true;
      return doc.toString(toStringOptions(o));
    })
    .join('');
}

function strScalar(v: string): Scalar {
  const s = new Scalar(v);
  // YAML 1.1 の読み込み側でも文字列になるよう、紛らわしい値は引用符で囲む
  if (needsQuoteFor11(v)) s.type = Scalar.QUOTE_DOUBLE;
  return s;
}

function toYamlNode(n: JNode, o: YamlOutOptions): unknown {
  switch (n.t) {
    case 'obj': {
      const m = new YAMLMap();
      for (const e of sortedEntries(dedupEntries(n.entries), o.sortKeys)) m.items.push(new Pair(strScalar(e.key), toYamlNode(e.value, o)));
      if (o.oneLine) m.flow = true;
      return m;
    }
    case 'arr': {
      const s = new YAMLSeq();
      s.items = n.items.map((v) => toYamlNode(v, o));
      if (o.oneLine) s.flow = true;
      return s;
    }
    case 'str': {
      const s = strScalar(n.v);
      // 1 行の表示では、改行を含む文字列を \n の形 (二重引用符) にする
      if (o.oneLine && /[\n\r]/.test(n.v)) s.type = Scalar.QUOTE_DOUBLE;
      return s;
    }
    case 'num': {
      const s = new Scalar(isUnsafeInteger(n.raw) ? BigInt(n.raw) : Number(n.raw));
      s.source = n.raw;
      return s;
    }
    case 'bool':
      return new Scalar(n.v);
    case 'null':
      return new Scalar(null);
  }
}

/** JSON の値を YAML にする */
export function jnodeToYaml(n: JNode, o: YamlOutOptions): string {
  const doc = new Document(null, { customTags });
  doc.contents = toYamlNode(n, o) as Document['contents'];
  return doc.toString(toStringOptions(o));
}

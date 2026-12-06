import type { InputMode } from './process';

/** 読み込めるファイルの大きさの上限 (バイト) */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export class ReadFileError extends Error {}

/**
 * ファイルを UTF-8 のテキストとして読む。JSON (RFC 8259) は UTF-8 と決まっており、YAML もふつうは UTF-8 なので、
 * ほかの文字コードは扱わない。先頭の BOM はそのまま残す (解析の側で取り除き、そのことを知らせる)。
 */
export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new ReadFileError(`ファイルが大きすぎます (${(file.size / 1024 / 1024).toFixed(1)} MB)。${MAX_FILE_BYTES / 1024 / 1024} MB までにしてください。`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    throw new ReadFileError('UTF-16 のファイルは読めません。UTF-8 で保存し直してください。');
  }
  if (bytes.subarray(0, 8000).includes(0)) {
    throw new ReadFileError('テキストファイルではないようです (バイナリのファイルは読めません)。');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ReadFileError('UTF-8 として読めません。Shift_JIS などで保存されている場合は、UTF-8 で保存し直してください。');
  }
}

/** ファイル名の拡張子から、入力の形式を決める。わからなければ自動判定 */
export function modeFromFileName(name: string): InputMode {
  if (/\.json$/i.test(name)) return 'json';
  if (/\.ya?ml$/i.test(name)) return 'yaml';
  return 'auto';
}

/** ダウンロードするファイルの名前。元のファイル名があれば、拡張子だけを変える */
export function outputFileName(sourceName: string | null, ext: 'json' | 'yaml'): string {
  const base = sourceName ? sourceName.replace(/\.[^.]*$/, '') || sourceName : 'output';
  return `${base}.${ext === 'json' ? 'json' : 'yaml'}`;
}

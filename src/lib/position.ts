/** 文字列中の位置 (0 始まりの UTF-16 オフセット) を、1 始まりの行・列にする */
export function lineCol(text: string, pos: number): { line: number; col: number } {
  let line = 1;
  let start = 0;
  const end = Math.min(Math.max(pos, 0), text.length);
  for (let i = 0; i < end; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      start = i + 1;
    }
  }
  return { line, col: end - start + 1 };
}

/** pos を含む行の文字列 */
export function lineAt(text: string, pos: number): string {
  const p = Math.min(Math.max(pos, 0), text.length);
  const s = text.lastIndexOf('\n', p - 1) + 1;
  let e = text.indexOf('\n', p);
  if (e < 0) e = text.length;
  return text.slice(s, e).replace(/\r$/, '');
}

export function countLines(text: string): number {
  if (text === '') return 0;
  let n = 1;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return text.endsWith('\n') ? n - 1 : n;
}

import { describe, expect, it } from 'vitest';
import { langFromPath } from './core';
import { DICTS } from './dicts';

describe('i18n', () => {
  it('すべての言語が同じキーを持ち、関数は文字列を返す', () => {
    const keys = Object.keys(DICTS.ja).sort();
    for (const [lang, d] of Object.entries(DICTS)) {
      expect(Object.keys(d).sort(), lang).toEqual(keys);
      for (const [k, v] of Object.entries(d)) {
        const ref = (DICTS.ja as Record<string, unknown>)[k];
        expect(typeof v, `${lang}.${k}`).toBe(typeof ref);
        if (typeof v === 'function') expect((v as (...a: unknown[]) => string)(...Array(v.length).fill(1)).length, `${lang}.${k}`).toBeGreaterThan(0);
        else if (Array.isArray(v)) expect(v.length, `${lang}.${k}`).toBe((ref as unknown[]).length);
        else expect((v as string).length, `${lang}.${k}`).toBeGreaterThan(0);
      }
    }
  });
  it('パスから言語を決める', () => {
    expect(langFromPath('/')).toBe('ja');
    expect(langFromPath('/en/')).toBe('en');
    expect(langFromPath('/zh-hans/')).toBe('zh-Hans');
    expect(langFromPath('/ZH-HANT')).toBe('zh-Hant');
    expect(langFromPath('/fr/')).toBe('ja');
  });
});

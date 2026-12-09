/** 言語ごとの辞書。日本語 (ja.ts) が基準で、ほかの言語は同じキーをすべて持つ (足りないと型のエラーになる) */
import { en } from './en';
import { ja, type Messages } from './ja';
import { zhHans } from './zh-Hans';
import { zhHant } from './zh-Hant';

export type { Messages };

export const DICTS: Record<'ja' | 'en' | 'zh-Hans' | 'zh-Hant', Messages> = { ja, en, 'zh-Hans': zhHans, 'zh-Hant': zhHant };

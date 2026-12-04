import { zhHK, type Locale } from './zh-HK';

export const LOCALES: Record<string, Locale> = { 'zh-HK': zhHK };

// Only Cantonese for now; zh-TW, zh-CN and en slot in here later.
export const t: Locale = zhHK;

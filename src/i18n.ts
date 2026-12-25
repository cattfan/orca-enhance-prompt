// Panel UI translations. The English text is the key; es, vi, zh and zh-TW map it to their wording.
// `{name}` placeholders are filled from params. Missing entries fall back to English.
// The dictionaries live in src/i18n-dict.ts (no imports, so the worker reads them too).
import { atom, env, read } from 'orca'
import { ES, resolveLanguage, translate, VI, ZH, ZH_TW, type UiLanguage } from './i18n-dict.ts'

export { resolveLanguage, translate, type UiLanguage }
/**
 * The picker's choices: the values of the `uiLanguage` setting, since Orca saves no value its enum
 * does not list. A new language joins both in one release, a changed setting being one every user
 * must approve again (AGENTS.md).
 */
export const UI_LANGUAGES = ['auto', 'en', 'vi', 'zh', 'zh-TW', 'es'] as const

/** The `uiLanguage` setting: 'auto' follows Orca's own language. */
export const uiLanguageSetting = atom<string>('uiLanguage', 'auto')

export function currentLanguage(): UiLanguage {
  return resolveLanguage(read(uiLanguageSetting), env.locale ?? 'en')
}

/** Translates for the current panel language; reading it while rendering re-renders on a switch. */
export function t(text: string, params?: Record<string, string | number>): string {
  return translate(currentLanguage(), text, params)
}

export const dictionaries = { es: ES, vi: VI, zh: ZH, 'zh-TW': ZH_TW }

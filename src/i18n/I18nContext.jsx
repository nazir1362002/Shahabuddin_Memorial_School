import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './en.json';
import bn from './bn.json';

// Simple i18n (FR-019): UI strings live in en.json / bn.json,
// bilingual content items are { en: '...', bn: '...' } objects read with tr().
const dictionaries = { en, bn };
const STORAGE_KEY = 'sms_lang';

const lookup = (obj, path) => path.split('.').reduce((acc, key) => (acc ? acc[key] : undefined), obj);

const I18nContext = createContext(null);

/**
 * fixedLang: used by the admin area, whose UI is English-only
 * (content is still edited in both languages).
 */
export function I18nProvider({ children, fixedLang }) {
  const [stored, setStored] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'bn';
    } catch {
      return 'bn';
    }
  });
  const lang = fixedLang || stored;

  const setLang = useCallback((next) => {
    setStored(next);
    try {
      localStorage.setItem(STORAGE_KEY, next); // persist the choice
    } catch {
      /* storage unavailable – ignore */
    }
  }, []);

  // Keep <html lang> in sync for screen readers and SEO.
  useEffect(() => {
    if (!fixedLang) document.documentElement.lang = lang;
  }, [lang, fixedLang]);

  // t('nav.home') → translated UI string, falls back to English, then to the key.
  const t = useCallback(
    (key, vars) => {
      let text = lookup(dictionaries[lang], key) ?? lookup(dictionaries.en, key) ?? key;
      if (vars) Object.entries(vars).forEach(([k, v]) => (text = text.replace(`{${k}}`, v)));
      return text;
    },
    [lang]
  );

  // tr({ en, bn }) → value for the active language.
  const tr = useCallback(
    (value) => {
      if (value == null) return '';
      if (typeof value === 'string') return value;
      return value[lang] || value.en || value.bn || '';
    },
    [lang]
  );

  const fmtDate = useCallback(
    (date, options = { day: 'numeric', month: 'long', year: 'numeric' }) => {
      if (!date) return '';
      return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', options).format(new Date(date));
    },
    [lang]
  );

  const fmtNum = useCallback(
    (n) => new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(n),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, t, tr, fmtDate, fmtNum }),
    [lang, setLang, t, tr, fmtDate, fmtNum]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}

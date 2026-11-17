import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

// SiteSettings (FR-033) are needed by the header, footer and contact page,
// so they are loaded once here and refreshed after the admin saves them.
const SettingsContext = createContext(null);

const FALLBACK = {
  schoolName: { en: 'Shahabuddin Memorial School and College', bn: 'শাহাবুদ্দিন মেমোরিয়াল স্কুল এন্ড কলেজ' },
  tagline: { en: '', bn: '' },
  logo: '/assets/school_logo.jpg',
  address: { en: '', bn: '' },
  phone: '',
  email: '',
  social: {},
};

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(FALLBACK);

  const refresh = useCallback(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch(() => setSettings(FALLBACK));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return <SettingsContext.Provider value={{ settings, refresh }}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}

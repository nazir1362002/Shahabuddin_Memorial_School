import { useI18n } from '../../i18n/I18nContext.jsx';

// Bangla / English switch (FR-019). The choice is saved by I18nProvider.
export default function LangToggle() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="lang-toggle" role="group" aria-label={t('nav.language')}>
      <button type="button" className={lang === 'bn' ? 'is-active' : ''} aria-pressed={lang === 'bn'} onClick={() => setLang('bn')} lang="bn">
        বাংলা
      </button>
      <button type="button" className={lang === 'en' ? 'is-active' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')} lang="en">
        EN
      </button>
    </div>
  );
}

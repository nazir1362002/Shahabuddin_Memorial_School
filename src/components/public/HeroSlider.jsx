import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';
import Button from '../ui/Button.jsx';

// Home hero. Three slides, manual controls only (no autoplay, so nothing moves unexpectedly).
const SLIDES = [
  { id: 'slide1', to: '/about', image: '/assets/COVER.jpg' },
  { id: 'slide2', to: '/admission', image: '/assets/result.jpg' },
  { id: 'slide3', to: '/notices', image: '/assets/Cover.jpg' },
];

export default function HeroSlider() {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const go = (n) => setIndex((n + SLIDES.length) % SLIDES.length);

  return (
    <section className="hero" aria-roledescription="carousel" aria-label={t('home.heroLabel')}>
      {SLIDES.map((slide, i) => (
        <div key={slide.id} className={`hero__slide ${i === index ? 'is-active' : ''}`} aria-hidden={i !== index} role="group" aria-roledescription="slide">
          <img src={slide.image} alt="" className="hero__img" />
          <div className="hero__overlay" />
          <div className="container hero__content">
            <h1 className="hero__title">{t(`home.${slide.id}Title`)}</h1>
            <p className="hero__text">{t(`home.${slide.id}Text`)}</p>
            <Button to={slide.to} variant="secondary" tabIndex={i === index ? 0 : -1}>
              {t(`home.${slide.id}Cta`)}
            </Button>
          </div>
        </div>
      ))}
      <div className="hero__controls">
        <button type="button" className="hero__arrow" onClick={() => go(index - 1)} aria-label={t('common.previous')}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <div className="hero__dots">
          {SLIDES.map((slide, i) => (
            <button key={slide.id} type="button" className={i === index ? 'is-active' : ''} onClick={() => go(i)} aria-label={`${i + 1} / ${SLIDES.length}`} aria-current={i === index} />
          ))}
        </div>
        <button type="button" className="hero__arrow" onClick={() => go(index + 1)} aria-label={t('common.next')}>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

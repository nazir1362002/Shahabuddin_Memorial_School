import { Link } from 'react-router-dom';
import { Calendar, MapPin } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';
import Card from '../ui/Card.jsx';
import Badge from '../ui/Badge.jsx';

// Card for a News or Event item. item.kind = 'news' | 'event' is added by the page.
export default function NewsCard({ item }) {
  const { tr, fmtDate, t } = useI18n();
  const isEvent = item.kind === 'event';
  const date = isEvent ? item.eventDate : item.date;
  return (
    <Card as="article" className="news-card">
      <Link to={`/news/${item.kind}/${item.id}`} className="news-card__media" tabIndex={-1} aria-hidden="true">
        <img src={item.image} alt="" loading="lazy" />
      </Link>
      <div className="news-card__body">
        <Badge tone={isEvent ? 'info' : 'success'}>{isEvent ? t('news.event') : t('news.news')}</Badge>
        <h3 className="news-card__title">
          <Link to={`/news/${item.kind}/${item.id}`}>{tr(item.title)}</Link>
        </h3>
        <p className="news-card__summary">{tr(item.summary)}</p>
        <p className="news-card__meta">
          <span><Calendar size={14} aria-hidden="true" /> <time dateTime={date}>{fmtDate(date)}</time></span>
          {isEvent && item.location && <span><MapPin size={14} aria-hidden="true" /> {tr(item.location)}</span>}
        </p>
      </div>
    </Card>
  );
}

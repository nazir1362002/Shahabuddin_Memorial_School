/*import { Link } from 'react-router-dom';
import { Paperclip } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';

// One notice in a list: date block + title + category. Links to the notice detail page.
export default function NoticeRow({ notice, category, isNew }) {
  const { tr, fmtDate, fmtNum, t } = useI18n();
  const d = new Date(notice.date);
  return (
    <li className="notice-row">
      <div className="notice-row__date" aria-hidden="true">
        <strong>{fmtNum(d.getDate())}</strong>
        <span>{fmtDate(notice.date, { month: 'short' })}</span>
      </div>
      <div className="notice-row__main">
        <Link to={`/notices/${notice.id}`} className="notice-row__title">
          {tr(notice.title)}
        </Link>
        <p className="notice-row__meta">
          <time dateTime={notice.date}>{fmtDate(notice.date)}</time>
          {category && <span className="notice-row__cat">{tr(category.name)}</span>}
          {notice.attachment && (
            <span className="notice-row__att">
              <Paperclip size={13} aria-hidden="true" /> {t('notices.hasAttachment')}
            </span>
          )}
          {isNew && <span className="notice-row__new">{t('notices.new')}</span>}
        </p>
      </div>
    </li>
  );
}*/

import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';

export default function NoticeRow({ notice, category, isNew }) {
  const { tr, fmtDate, fmtNum, t } = useI18n();
  const date = new Date(notice.date);

  const colors = ['purple', 'blue', 'green', 'orange', 'red'];
  const color = colors[Math.abs(
    new Date(notice.date).getDate() + notice.id.length
  ) % colors.length];

  return (
    <li className="notice-row">
      <Link
        to={`/notices/${notice.id}`}
        className="notice-row__link"
        aria-label={tr(notice.title)}
      >
        <div className={`notice-row__date notice-row__date--${color}`}>
          <strong>{fmtNum(date.getDate())}</strong>
          <span>{fmtDate(notice.date, { month: 'short' })}</span>
        </div>

        <div className="notice-row__main">
          <div className="notice-row__title-wrap">
            <span className="notice-row__title">
              {tr(notice.title)}
            </span>

            {isNew && (
              <span className="notice-row__new">
                {t('notices.new')}
              </span>
            )}
          </div>

          <span className="notice-row__meta">
            <CalendarDays size={14} aria-hidden="true" />
            <time dateTime={notice.date}>
              {fmtDate(notice.date)}
            </time>

          </span>
        </div>

        <ChevronRight
          className="notice-row__arrow"
          size={20}
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}


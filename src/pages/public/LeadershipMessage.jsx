
import { useParams } from 'react-router-dom';
import { LEADERSHIP_MEMBERS } from '../../data/leadership.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import NotFound from './NotFound.jsx';

export default function LeadershipMessage() {
    const { memberId } = useParams();
    const { t, tr } = useI18n();

    const member = LEADERSHIP_MEMBERS.find(
        (item) => item.id === memberId
    );

    useDocumentMeta(
        member ? tr(member.name) : 'Leadership Message',
        member ? tr(member.designation) : undefined
    );

    if (!member) {
        return <NotFound />;
    }

    return (
        <>
            <PageBanner
                title={tr(member.designation)}
                crumbs={[
                    { label: 'Home', to: '/' },
                    { label: 'Leadership', to: '/leadership' },
                    { label: tr(member.name) },
                ]}
            />

            <section className="section">
                <div className="container container--narrow">

                    <article className="leadership-message-page">

                        <div className="leadership-message-page__header">
                            <img
                                src={member.photo}
                                alt={tr(member.name)}
                                className="leadership-message-page__photo"
                            />

                            <div>
                                <span className="leadership-card__designation">
                                    {tr(member.designation)}
                                </span>

                                <h1>{tr(member.name)}</h1>
                            </div>
                        </div>

                        <div className="leadership-message-page__body">
                            <Paragraphs text={tr(member.message)} />
                        </div>

                        <div className="leadership-message-page__footer">
                            <Button to="/" variant="outline">
                                ← {t('common.back')}
                            </Button>
                        </div>

                    </article>

                </div>
            </section>
        </>
    );
}

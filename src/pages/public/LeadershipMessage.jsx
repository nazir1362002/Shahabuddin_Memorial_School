
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import Button from '../../components/ui/Button.jsx';
import NotFound from './NotFound.jsx';

export default function LeadershipMessage() {
    const { id } = useParams();
    const { t, tr } = useI18n();
    const [member, setMember] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    useEffect(() => {
        let active = true;

        async function loadMember() {
            try {
                const data = await api.get(
                    'leadershipMembers',
                    id,
                    { publicOnly: true }
                );

                if (active) setMember(data);
            } catch {
                if (active) setNotFound(true);
            } finally {
                if (active) setLoading(false);
            }
        }

        loadMember();

        return () => {
            active = false;
        };
    }, [id]);

    useDocumentMeta(
        member ? tr(member.name) : 'Leadership Message'
    );

    if (loading) {
        return (
            <section className="section">
                <div className="container">
                    <p>Loading message...</p>
                </div>
            </section>
        );
    }

    if (notFound || !member) {
        return <NotFound />;
    }

    return (
        <>
            <PageBanner
                title={tr(member.designation)}
                crumbs={[
                    { label: 'Home', to: '/' },
                    { label: 'Leadership', to: '/' },
                    { label: tr(member.name) },
                ]}
            />

            <section className="section">
                <div className="container container--narrow">
                    <article className="leadership-message-page">

                        <div className="leadership-message-page__header">
                            <img
                                src={member.photo || '/assets/placeholder.jpg'}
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

import { useState } from 'react';
import { CheckCircle2, MapPin, Phone, Mail, Clock, Navigation } from 'lucide-react';
import { api } from '../../api/client.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useForm } from '../../hooks/useForm.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { required, email, phone, minLen, maxLen, sanitizeAll } from '../../utils/validators.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';

// Contact details, map and enquiry form (FR-017, FR-018).
// Fields: name, email, phone, subject, message.
const EMPTY = { name: '', email: '', phone: '', subject: '', message: '', website: '' };
// Server field errors (400 details) -> the codes the form already translates; unknown codes read as "required".
const KNOWN = ['required', 'email', 'phone', 'minLen', 'maxLen'];
const serverFieldErrors = (err) =>
  Object.fromEntries(Object.entries(err?.fieldErrors || {}).map(([field, code]) => [field.split('.')[0], KNOWN.includes(code) ? code : 'required']));

const SCHOOL_MAP_URL = 'https://maps.app.goo.gl/r3mXGrMZ57334NRu8';

export default function Contact() {
  const { t, tr } = useI18n();
  const { settings } = useSettings();
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  useDocumentMeta(t('contact.title'), t('contact.metaDescription'));

  const form = useForm(EMPTY, {
    name: [required, minLen(2), maxLen(100)],
    email: [required, email],
    phone: [phone],
    subject: [required, minLen(3), maxLen(150)],
    message: [required, minLen(10), maxLen(1000)],
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.validate()) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      await api.submitContactMessage(sanitizeAll(form.values));
      setSent(true);
      form.reset();
    } catch (err) {
      if (err?.status === 400) form.setErrors(serverFieldErrors(err));
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <PageBanner title={t('contact.title')} crumbs={[{ label: t('contact.title') }]} />
      <section className="section">
        <div className="container contact">
          <div>
            <h2 className="article-title">{tr(settings.schoolName)}</h2>
            <ul className="contact-list contact-list--large">
              <li>
                <MapPin size={20} aria-hidden="true" />
                <a
                  href={SCHOOL_MAP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="contact-address-link"
                >
                  {tr(settings.address)}
                </a>
              </li>
              <li><Phone size={20} aria-hidden="true" /> <a href={`tel:${settings.phone}`}>{settings.phone}</a></li>
              <li><Mail size={20} aria-hidden="true" /> <a href={`mailto:${settings.email}`}>{settings.email}</a></li>
              {settings.officeHours && <li><Clock size={20} aria-hidden="true" /> <span>{tr(settings.officeHours)}</span></li>}
            </ul>
            <Card className="map-box">
              {settings.mapEmbedUrl ? (
                <iframe title={t('contact.mapTitle')} src={settings.mapEmbedUrl} loading="lazy" />
              ) : (
                <div className="map-box__placeholder">
                  <MapPin size={30} aria-hidden="true" />
                  <p>{t('contact.mapPlaceholder')}</p>
                </div>
              )}
            </Card>
            <a
              href={SCHOOL_MAP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="map-directions-link"
            >
              <Navigation size={17} aria-hidden="true" />
              {t('contact.getDirections')}
            </a>
          </div>

          <Card as="section" className="form-card" aria-labelledby="contact-heading">
            <h2 id="contact-heading" className="form-card__title">{t('contact.formTitle')}</h2>
            {sent ? (
              <div className="form-success" role="status">
                <CheckCircle2 size={36} aria-hidden="true" />
                <p className="form-success__title">{t('contact.successTitle')}</p>
                <p>{t('contact.successText')}</p>
                <Button variant="outline" onClick={() => setSent(false)}>{t('common.sendAnother')}</Button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                {/* Honeypot: invisible to people, bots fill it and the server then drops the message. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }} value={form.values.website} onChange={(e) => form.set('website', e.target.value)} />
                <FormField label={t('contact.name')} required autoComplete="name" {...form.bind('name')} />
                <div className="form-row">
                  <FormField label={t('contact.email')} type="email" required autoComplete="email" {...form.bind('email')} />
                  <FormField label={t('contact.phone')} type="tel" autoComplete="tel" {...form.bind('phone')} />
                </div>
                <FormField label={t('contact.subject')} required {...form.bind('subject')} />
                <FormField label={t('contact.message')} type="textarea" rows={5} required {...form.bind('message')} />
                {submitError && <p className="field__error" role="alert">{t('state.submitError')}</p>}
                <Button type="submit" disabled={submitting}>{submitting ? t('common.sending') : t('contact.submit')}</Button>
              </form>
            )}
          </Card>
        </div>
      </section>
    </>
  );
}

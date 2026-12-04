import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../../api/client.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useForm } from '../../hooks/useForm.js';
import { usePage } from '../../hooks/usePage.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { required, email, phone, minLen, maxLen, sanitizeAll } from '../../utils/validators.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Admission information + enquiry form (FR-012, FR-013).
// Fields: name, guardianName, phone, email, classApplied, message.
const EMPTY = { name: '', guardianName: '', phone: '', email: '', classApplied: '', message: '', website: '' };
// Server field errors (400 details) -> the codes the form already translates; unknown codes read as "required".
const KNOWN = ['required', 'email', 'phone', 'minLen', 'maxLen'];
const serverFieldErrors = (err) =>
  Object.fromEntries(Object.entries(err?.fieldErrors || {}).map(([field, code]) => [field.split('.')[0], KNOWN.includes(code) ? code : 'required']));


export default function Admission() {
  const { t, tr } = useI18n();
  const info = usePage('admission-info');
  const classes = useAsync(() => api.list('classes'), []);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  useDocumentMeta(t('admission.title'), t('admission.metaDescription'));

  const form = useForm(EMPTY, {
    name: [required, minLen(2), maxLen(100)],
    guardianName: [required, minLen(2), maxLen(100)],
    phone: [required, phone],
    email: [email],
    classApplied: [required],
    message: [maxLen(1000)],
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.validate()) return;
    setSubmitting(true);
    setSubmitError(false);
    try {
      await api.submitAdmissionEnquiry(sanitizeAll(form.values));
      setSent(true);
      form.reset();
    } catch (err) {
      if (err?.status === 400) form.setErrors(serverFieldErrors(err));
      setSubmitError(true);
    } finally {
      setSubmitting(false);
    }
  };

  const classOptions = (classes.data || []).sort((a, b) => a.order - b.order).map((c) => ({ value: c.id, label: tr(c.name) }));
  const steps = ['step1', 'step2', 'step3'];

  return (
    <>
      <PageBanner title={t('admission.title')} crumbs={[{ label: t('admission.title') }]} />
      <section className="section">
        <div className="container admission">
          <div>
            <AsyncView state={info} isEmpty={(d) => !d} rows={2}>
              {(page) => (
                <article>
                  <h2 className="article-title">{tr(page.title)}</h2>
                  <Paragraphs text={tr(page.body)} />
                </article>
              )}
            </AsyncView>
            <h3 className="subheading">{t('admission.howItWorks')}</h3>
            <ol className="steps">
              {steps.map((s) => (
                <li key={s}>
                  <strong>{t(`admission.${s}Title`)}</strong>
                  <span>{t(`admission.${s}Text`)}</span>
                </li>
              ))}
            </ol>
          </div>

          <Card as="section" className="form-card" aria-labelledby="enquiry-heading">
            <h2 id="enquiry-heading" className="form-card__title">{t('admission.formTitle')}</h2>
            {sent ? (
              <div className="form-success" role="status">
                <CheckCircle2 size={36} aria-hidden="true" />
                <p className="form-success__title">{t('admission.successTitle')}</p>
                <p>{t('admission.successText')}</p>
                <Button variant="outline" onClick={() => setSent(false)}>{t('common.sendAnother')}</Button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                {/* Honeypot: invisible to people, bots fill it and the server then drops the message. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }} value={form.values.website} onChange={(e) => form.set('website', e.target.value)} />
                <FormField label={t('admission.name')} required autoComplete="name" {...form.bind('name')} />
                <FormField label={t('admission.guardianName')} required autoComplete="off" {...form.bind('guardianName')} />
                <div className="form-row">
                  <FormField label={t('admission.phone')} type="tel" required autoComplete="tel" hint={t('admission.phoneHint')} {...form.bind('phone')} />
                  <FormField label={t('admission.email')} type="email" autoComplete="email" {...form.bind('email')} />
                </div>
                <FormField label={t('admission.classApplied')} type="select" required options={classOptions} placeholder={t('common.select')} {...form.bind('classApplied')} />
                <FormField label={t('admission.message')} type="textarea" rows={4} {...form.bind('message')} />
                {submitError && <p className="field__error" role="alert">{t('state.submitError')}</p>}
                <Button type="submit" disabled={submitting}>{submitting ? t('common.sending') : t('admission.submit')}</Button>
              </form>
            )}
          </Card>
        </div>
      </section>
    </>
  );
}

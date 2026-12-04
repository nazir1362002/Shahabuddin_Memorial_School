import { useEffect, useState } from 'react';
import { api, fieldErrorsOf } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { required, email, sanitize } from '../../utils/validators.js';
import AdminPageHeader from '../../components/admin/AdminPageHeader.jsx';
import BilingualField from '../../components/admin/BilingualField.jsx';
import FormField from '../../components/ui/FormField.jsx';
import FileInput from '../../components/ui/FileInput.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// SiteSettings: school name, logo, contact info, social links (FR-033). Super Admin only.
function SettingsForm({ initial }) {
  const toast = useToast();
  const { refresh } = useSettings();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => setValues(initial), [initial]);

  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));
  const setSocial = (name, value) => setValues((v) => ({ ...v, social: { ...v.social, [name]: value } }));

  const save = async (e) => {
    e.preventDefault();
    const next = {};
    if (!values.schoolName?.en?.trim() || !values.schoolName?.bn?.trim()) next.schoolName = 'bothLanguages';
    const emailError = required(values.email) || email(values.email);
    if (emailError) next.email = emailError;
    if (required(values.phone)) next.phone = 'required';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const clean = {
        ...values,
        phone: sanitize(values.phone),
        email: sanitize(values.email),
        mapEmbedUrl: sanitize(values.mapEmbedUrl),
      };
      await api.updateSettings(clean);
      refresh(); // header and footer pick up the new values
      toast('Settings saved');
    } catch (err) {
      // Server field errors use the same keys as this form ('schoolName.en' -> 'schoolName', 'phone', 'email').
      const server = fieldErrorsOf(err);
      const mapped = {};
      Object.entries(server).forEach(([key, code]) => {
        mapped[key.startsWith('schoolName') ? 'schoolName' : key.split('.')[0]] = code;
      });
      if (Object.keys(mapped).length) setErrors(mapped);
      toast(Object.keys(mapped).length ? 'Please fix the highlighted fields.' : 'Could not save settings.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="settings-form">
      <Card className="settings-card">
        <h2 className="settings-card__title">School identity</h2>
        <BilingualField label="School name" name="schoolName" required value={values.schoolName} onChange={(v) => set('schoolName', v)} errors={{ en: errors.schoolName, bn: errors.schoolName }} />
        <BilingualField label="Tagline" name="tagline" value={values.tagline} onChange={(v) => set('tagline', v)} />
        <FileInput label="Logo" accept={['png', 'jpg', 'jpeg', 'webp', 'svg']} maxMB={1} context="logo" value={values.logo} onChange={(v) => set('logo', v.url)} />
      </Card>

      <Card className="settings-card">
        <h2 className="settings-card__title">Contact information</h2>
        <BilingualField label="Address" name="address" type="textarea" rows={2} value={values.address} onChange={(v) => set('address', v)} />
        <div className="form-row">
          <FormField label="Phone" name="phone" type="tel" required value={values.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} />
          <FormField label="Email" name="email" type="email" required value={values.email} onChange={(e) => set('email', e.target.value)} error={errors.email} />
        </div>
        <BilingualField label="Office hours" name="officeHours" value={values.officeHours} onChange={(v) => set('officeHours', v)} />
        <FormField label="Google Maps embed URL" name="mapEmbedUrl" value={values.mapEmbedUrl} onChange={(e) => set('mapEmbedUrl', e.target.value)} hint="Optional. Paste the src of the map embed to show it on the contact page." />
      </Card>

      <Card className="settings-card">
        <h2 className="settings-card__title">Social links</h2>
        <div className="form-row">
          <FormField label="Facebook page" name="facebook" type="url" value={values.social?.facebook || ''} onChange={(e) => setSocial('facebook', e.target.value)} />
          <FormField label="YouTube channel" name="youtube" type="url" value={values.social?.youtube || ''} onChange={(e) => setSocial('youtube', e.target.value)} />
        </div>
      </Card>

      <div className="settings-actions">
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
      </div>
    </form>
  );
}

export default function SiteSettings() {
  const state = useAsync(() => api.getSettings(), []);
  return (
    <div>
      <AdminPageHeader title="Site Settings" fr="FR-033" description="Details shown in the website header, footer and contact page." />
      <AsyncView state={state}>{(settings) => <SettingsForm initial={settings} />}</AsyncView>
    </div>
  );
}

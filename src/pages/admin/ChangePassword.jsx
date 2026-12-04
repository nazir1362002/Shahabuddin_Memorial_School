import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useForm } from '../../hooks/useForm.js';
import { I18nProvider } from '../../i18n/I18nContext.jsx';
import { fieldErrorsOf } from '../../api/client.js';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';

// Change password (Phase 7). Shown right after sign-in when a Super Admin gave the account a
// temporary password, and reachable at /admin/change-password for a voluntary change.
const MIN_PASSWORD = 10; // the same minimum the server enforces

const rules = {
  currentPassword: [(v) => (v ? '' : 'required')],
  newPassword: [
    (v) => (v ? '' : 'required'),
    (v) => (v.length >= MIN_PASSWORD ? '' : `Use at least ${MIN_PASSWORD} characters.`),
    (v, all) => (v !== all.currentPassword ? '' : 'Choose a password different from the current one.'),
  ],
  confirm: [(v, all) => (v === all.newPassword ? '' : 'The two passwords do not match.')],
};

function ChangePasswordForm() {
  const { admin, changePassword } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  useDocumentMeta('Change password');

  const form = useForm({ currentPassword: '', newPassword: '', confirm: '' }, rules);

  if (!admin) return <Navigate to="/admin/login" replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.validate()) return;
    setBusy(true);
    setFailed('');
    try {
      await changePassword(form.values.currentPassword, form.values.newPassword);
      navigate('/admin', { replace: true });
    } catch (err) {
      const fields = fieldErrorsOf(err);
      if (fields.currentPassword || fields.newPassword) form.setErrors({ currentPassword: fields.currentPassword, newPassword: fields.newPassword });
      else setFailed('Could not change the password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <Card className="login-card">
        <img src={settings.logo} alt="" width="52" height="52" />
        <h1 className="login-card__title">Change password</h1>
        <p className="muted">
          {admin.mustChangePassword
            ? 'Your account has a temporary password. Choose your own password to continue.'
            : 'Choose a new password for your account.'}
        </p>
        <form onSubmit={submit} noValidate>
          <FormField label="Current password" type="password" required autoComplete="current-password" {...form.bind('currentPassword')} />
          <FormField label="New password" type="password" required autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters.`} {...form.bind('newPassword')} />
          <FormField label="Repeat new password" type="password" required autoComplete="new-password" {...form.bind('confirm')} />
          {failed && <p className="field__error" role="alert">{failed}</p>}
          <Button type="submit" icon={KeyRound} disabled={busy} className="btn--block">{busy ? 'Saving…' : 'Change password'}</Button>
        </form>
        {!admin.mustChangePassword && <p><Link to="/admin">Back to the dashboard</Link></p>}
      </Card>
    </div>
  );
}

export default function ChangePassword() {
  return (
    <I18nProvider fixedLang="en">
      <ChangePasswordForm />
    </I18nProvider>
  );
}

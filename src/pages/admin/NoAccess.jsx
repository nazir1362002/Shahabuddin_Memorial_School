import { Lock } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';

// Shown when a Content Admin opens a module that is not assigned to them.
export default function NoAccess({ moduleName }) {
  return (
    <div className="state state--empty">
      <Lock size={32} aria-hidden="true" />
      <p className="state__title">You don’t have access to {moduleName}</p>
      <p className="state__text">This module is not assigned to your account. Ask a Super Admin to update your permissions.</p>
      <Button to="/admin" variant="outline">Back to dashboard</Button>
    </div>
  );
}

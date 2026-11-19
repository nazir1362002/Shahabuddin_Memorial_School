
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Accessible dialog: Esc closes, focus moves into the dialog, page scroll is locked.
 * size: sm | md | lg
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);

  // Always keep the latest onClose callback without restarting the effect.
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;

    const previous = document.activeElement;

    const onKey = (e) => {
      if (e.key === 'Escape') {
        onCloseRef.current?.();
      }
    };

    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal"
      onMouseDown={(e) =>
        e.target === e.currentTarget && onClose()
      }
    >
      <div
        className={`modal__panel modal__panel--${size}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
      >
        <header className="modal__head">
          <h2 className="modal__title">{title}</h2>

          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="modal__body">{children}</div>

        {footer && (
          <footer className="modal__foot">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

// import { useEffect, useRef } from 'react';
// import { X } from 'lucide-react';

// /**
//  * Accessible dialog: Esc closes, focus moves into the dialog, page scroll is locked.
//  * size: sm | md | lg
//  */
// export default function Modal({ open, onClose, title, children, footer, size = 'md' }) {
//   const panelRef = useRef(null);

//   useEffect(() => {
//     if (!open) return undefined;
//     const previous = document.activeElement;
//     const onKey = (e) => e.key === 'Escape' && onClose();
//     document.addEventListener('keydown', onKey);
//     document.body.style.overflow = 'hidden';
//     panelRef.current?.focus();
//     return () => {
//       document.removeEventListener('keydown', onKey);
//       document.body.style.overflow = '';
//       previous?.focus?.();
//     };
//   }, [open, onClose]);

//   if (!open) return null;
//   return (
//     <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
//       <div className={`modal__panel modal__panel--${size}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panelRef}>
//         <header className="modal__head">
//           <h2 className="modal__title">{title}</h2>
//           <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
//             <X size={18} aria-hidden="true" />
//           </button>
//         </header>
//         <div className="modal__body">{children}</div>
//         {footer && <footer className="modal__foot">{footer}</footer>}
//       </div>
//     </div>
//   );
// }


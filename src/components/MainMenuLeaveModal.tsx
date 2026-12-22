import { X } from 'lucide-react';
import { useTitleDialog } from './ui/useTitleDialog';

interface MainMenuLeaveModalProps {
  open: boolean;
  unsaved?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function MainMenuLeaveModal({
  open,
  unsaved,
  onClose,
  onConfirm,
}: MainMenuLeaveModalProps) {
  const dialog = useTitleDialog(open, onClose);
  if (!open) return null;

  return (
    <div
      className="aether-preview-modal"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialog}
        className="aether-preview-modal__frame aether-preview-modal__frame--leave"
        role="dialog"
        aria-modal="true"
        aria-labelledby="main-menu-leave-title"
      >
        <button
          type="button"
          className="aether-preview-modal__close"
          onClick={onClose}
          aria-label="Close leave game confirmation"
        >
          <X />
        </button>

        <span className="aether-preview-modal__eyebrow">SESSION CONTROL</span>
        <h2 id="main-menu-leave-title">
          <span>LEAVE</span>
          <span>GAME?</span>
        </h2>
        <p className="aether-preview-modal__description">
          {unsaved ? 'Progress is not saving. Keep this tab open to avoid losing your changes.'
            : 'End this session? You can return to the title screen at any time.'}
        </p>
        <div className="aether-preview-modal__actions">
          <button type="button" className="aether-preview-modal__cancel" data-feedback-cue="cancel" data-dialog-initial-focus onClick={onClose}>CANCEL</button>
          <button type="button" className="aether-preview-modal__danger" data-feedback-cue="confirm" onClick={onConfirm}>LEAVE GAME</button>
        </div>
      </section>
    </div>
  );
}

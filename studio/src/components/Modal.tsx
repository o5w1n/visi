import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

type ModalProps = {
  title: string;
  maxWidth?: number;
  onClose: () => void;
  children: ReactNode;
};

/** A native dialog: the browser keeps focus inside, closes on Escape and hands focus back afterwards. */
export function Modal({ title, maxWidth, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement | null>(null);

  // A layout effect cleans up while the dialog is still on the page. Closed any later, it does not hand focus back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal-backdrop"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth }}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  );
}

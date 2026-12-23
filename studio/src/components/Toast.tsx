import { useEffect } from "react";

export type ToastMessage = {
  id: number;
  text: string;
  undo?: () => void;
  /** Undoing would put an earlier draft of the avatar back, so the next edit takes the offer away. */
  replacesDraft?: boolean;
};

export function Toast({ message, onDone }: { message: ToastMessage | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, message.undo ? 7000 : 2400);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {message && (
        <div key={message.id} className="toast">
          <span>{message.text}</span>
          {message.undo && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                onDone();
                message.undo?.();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

import { createRoot, createSignal } from "solid-js";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ActiveConfirm extends ConfirmRequest {
  resolve: (accepted: boolean) => void;
}

function createConfirmStore() {
  const [active, setActive] = createSignal<ActiveConfirm | null>(null);

  return {
    active,

    confirm(request: ConfirmRequest): Promise<boolean> {
      const existing = active();
      if (existing) {
        existing.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        setActive({ ...request, resolve });
      });
    },

    respond(accepted: boolean) {
      const current = active();
      if (!current) return;
      setActive(null);
      current.resolve(accepted);
    },
  };
}

export const confirmStore = createRoot(createConfirmStore);

import { create } from 'zustand';
import { Modal } from './Modal';

interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

const useConfirmState = create<{ req: ConfirmRequest | null }>(() => ({ req: null }));

export function confirmDialog(opts: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useConfirmState.setState({ req: { ...opts, resolve } }));
}

export function ConfirmHost() {
  const req = useConfirmState((s) => s.req);
  const done = (ok: boolean) => {
    req?.resolve(ok);
    useConfirmState.setState({ req: null });
  };
  return (
    <Modal
      open={!!req}
      onClose={() => done(false)}
      title={req?.title}
      width={400}
      footer={
        <>
          <button className="btn" onClick={() => done(false)}>
            Cancel
          </button>
          <button className={req?.danger ? 'btn danger' : 'btn primary'} onClick={() => done(true)} autoFocus>
            {req?.confirmLabel ?? 'Confirm'}
          </button>
        </>
      }
    >
      <p className="confirm-text">{req?.message}</p>
    </Modal>
  );
}

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Button, Modal, Textarea } from '../components/ui';
import type { RuleConfirm } from './policy';

interface PendingPrompt {
  title: string;
  confirm?: RuleConfirm;
  onConfirm: (note: string) => void;
  onCancel?: () => void;
}

interface SubmissionPromptState {
  mounted: boolean;
  pending: PendingPrompt | null;
  setMounted: (mounted: boolean) => void;
  ask: (prompt: PendingPrompt) => void;
  close: () => void;
}

export const useSubmissionPrompt = create<SubmissionPromptState>()((set) => ({
  mounted: false,
  pending: null,
  setMounted: (mounted) => set({ mounted }),
  ask: (pending) => set({ pending }),
  close: () => set({ pending: null }),
}));

export function SubmissionModal() {
  const pending = useSubmissionPrompt((s) => s.pending);
  const setMounted = useSubmissionPrompt((s) => s.setMounted);
  const close = useSubmissionPrompt((s) => s.close);
  const [note, setNote] = useState('');

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, [setMounted]);

  useEffect(() => {
    if (pending) setNote('');
  }, [pending]);

  if (!pending) return null;

  const confirmOn = !!pending.confirm?.enabled;
  const modalTitle = confirmOn ? (pending.confirm?.title?.trim() || 'Confirm submission') : 'Submit for review';
  const submitText = confirmOn ? (pending.confirm?.confirmLabel?.trim() || 'Submit') : 'Submit';

  const cancel = () => {
    const cb = pending.onCancel;
    close();
    cb?.();
  };

  const confirm = () => {
    const cb = pending.onConfirm;
    const trimmed = note.trim();
    close();
    cb(trimmed);
  };

  return (
    <Modal
      open
      title={modalTitle}
      onClose={cancel}
      footer={
        <>
          <Button variant="outline" onClick={cancel}>
            Cancel
          </Button>
          <Button onClick={confirm}>{submitText}</Button>
        </>
      }
    >
      <div data-studio-modal="true" className="space-y-3 text-xs">
        {confirmOn && pending.confirm?.body?.trim() ? (
          <p className="whitespace-pre-wrap text-head">{pending.confirm.body}</p>
        ) : (
          <p className="text-muted">{pending.title}</p>
        )}
        <div>
          <label htmlFor="submission-note" className="mb-1 block text-[11px] font-medium text-head">
            Note to reviewer (optional)
          </label>
          <Textarea
            id="submission-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add context for the reviewer…"
          />
        </div>
      </div>
    </Modal>
  );
}

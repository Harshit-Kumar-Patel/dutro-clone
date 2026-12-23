import { Info } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { FEATURES } from '../lib/features';
import { decisionNoteFor } from './content';
import { guideForUser, useGuide } from './store';

export function GuideNote({ id, value }: { id: string; value?: string }) {
  const userId = useAuth((s) => s.userId);
  const byUser = useGuide((s) => s.byUser);

  if (!FEATURES.selfServe) return null;
  const prefs = guideForUser(byUser, userId);
  if (!prefs.on) return null;

  const text = decisionNoteFor(id, value);
  if (!text) return null;

  return (
    <div className="mt-1.5 flex items-start gap-2 rounded-md border border-primary/20 bg-primary-soft px-2.5 py-2 text-xs leading-relaxed text-head">
      <Info size={14} className="mt-0.5 shrink-0 text-primary" />
      <span>{text}</span>
    </div>
  );
}

import { ROLE_LABELS } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { DEMO_USERS } from '../mock/users';
import type { FeedEntry, Stream } from '../mock/records';
import { useApp } from '../store/app';

/** Compliance-feed stream for an approval task. */
export function streamFor(taskId: string): Stream {
  if (/evidence/.test(taskId)) return 'EVIDENCE';
  if (/vendor/.test(taskId)) return 'VENDOR';
  if (/gap|risk/.test(taskId)) return 'RISK';
  if (/policy|consent|cookie|release|banner/.test(taskId)) return 'POLICY';
  if (/access|user|sign-up|role/.test(taskId)) return 'ACCESS';
  return 'ASSESSMENT';
}

/** Adds an entry to the company's activity, shown in the Dashboard's Compliance Feed. Saved with the rest of the data. */
export function logActivity(taskId: string, text: (name: string) => string, outcome: FeedEntry['outcome'] = 'Success') {
  const { userId, role } = useAuth.getState();
  const name = DEMO_USERS.find((u) => u.id === userId)?.name ?? 'Someone';
  const entry: FeedEntry = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor: name,
    actorRole: role ? ROLE_LABELS[role].toLowerCase() : '',
    stream: streamFor(taskId),
    significance: /wipe|delete|remove/.test(taskId) ? 'High' : 'Medium',
    outcome,
    text: text(name),
    at: new Date().toISOString(),
  };
  const st = useApp.getState();
  st.setRecords({ activity: [entry, ...(st.records.activity ?? [])].slice(0, 300) });
}

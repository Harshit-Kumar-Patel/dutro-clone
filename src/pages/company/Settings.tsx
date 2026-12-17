import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ChevronRight, Clock, KeyRound, Lock, Plus } from 'lucide-react';
import { Avatar, Button, Card, Field, FormModal, Input, PageBody, Pill, Tabs } from '../../components/ui';
import { usePage } from '../../store/ui';
import { toast } from '../../toast/toast';
import { hashPassword, requestDetails, useApp, useCurrentUser } from '../../store/app';
import { userById } from '../../mock/users';
import { Link } from 'react-router-dom';
import { useUi } from '../../store/ui';
import { fmtDate } from '../../lib/util';
import { useAuth } from '../../auth/useAuth';
import { ReviewQueue } from '../../approvals/ReviewQueue';
import { ROLE_LABELS } from '../../auth/permissions';
import { companyById } from '../../mock/companies';

type Tab = 'profile' | 'account' | 'security' | 'notifications';

/** Notification events from the live Notification Preferences page. Events with sub-events show "n of m on" and expand. */
interface NotifEvent { name: string; desc: string; subs?: string[]; on?: number; required?: boolean }
const NOTIF_GROUPS: [string, NotifEvent[]][] = [
  ['Workspace & Evidence', [
    { name: 'Mentions', desc: 'When someone @mentions you in a workspace note.' },
    { name: 'Evidence activity', desc: 'A file is uploaded to the Evidence Bank.' },
    { name: 'Evidence verification', desc: 'Verification is requested or withdrawn, or a reviewer verifies evidence or requests changes.', subs: ['Verification requested', 'Verification withdrawn', 'Evidence verified', 'Changes requested'], on: 2 },
    { name: 'Evidence expiry', desc: 'A piece of evidence is expiring soon or has expired.' },
  ]],
  ['Privacy & Risk', [
    { name: 'Compliance gaps', desc: 'A gap is added to the register, or accepted.', subs: ['Gap added', 'Gap accepted'], on: 1 },
    { name: 'ROPA gap analysis', desc: 'An AI gap-analysis run finishes or fails.', subs: ['Run finished', 'Run failed'], on: 1 },
    { name: 'Privacy impact assessments', desc: 'A PIA finishes or fails.', subs: ['PIA finished', 'PIA failed'], on: 1 },
    { name: 'Website privacy scans', desc: 'A website audit is queued, completes, or fails.', subs: ['Scan completed', 'Scan failed'], on: 1 },
    { name: 'Controls', desc: "Control mapping finishes, or a control's status changes." },
    { name: 'Law unlock requests', desc: 'Someone asks to view a locked law in Regulatory Intelligence, or the request is approved or declined.', subs: ['Unlock requested', 'Request approved', 'Request declined'], on: 1 },
  ]],
  ['Vendor & Policy', [
    { name: 'Vendors', desc: 'A vendor is added, or its risk rating changes.', subs: ['Vendor added', 'Risk rating changed'], on: 1 },
    { name: 'Policy workflow', desc: 'A policy is submitted, approved, archived, or AI-drafted.', subs: ['Policy submitted', 'Policy approved', 'Policy archived', 'AI draft ready'], on: 1 },
    { name: 'Policy review reminders', desc: 'A policy review is coming due or is overdue.' },
  ]],
  ['Reports & System', [
    { name: 'Report exports', desc: 'An exported report finishes generating or fails.' },
    { name: 'Meeting minutes', desc: 'AI-generated minutes of meeting are ready.' },
  ]],
  ['Account & Security', [
    { name: 'Account status', desc: 'Your registration, approval, suspension, or reactivation.' },
    { name: 'Role & permission changes', desc: 'An admin changes your role or your permissions.' },
    { name: 'New user registrations', desc: 'A new user registers and needs approval. (Admins only.)' },
    { name: 'Security alerts', desc: "A suspicious session is revoked and you're signed out everywhere.", required: true },
  ]],
];
const notifDefaults = () =>
  Object.fromEntries(NOTIF_GROUPS.flatMap(([, items]) => items.flatMap((e) => (e.subs ? e.subs.map((x, i) => [`${e.name}/${x}`, i < (e.on ?? 0)]) : [[e.name, true]]))));

function NotificationPreferences() {
  const [prefs, setPrefs] = useState<Record<string, boolean>>(notifDefaults);
  const [open, setOpen] = useState<string[]>([]);
  const set = (patch: Record<string, boolean>, label: string) => {
    setPrefs({ ...prefs, ...patch });
    toast.success('Preference saved', label);
  };
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h3 className="text-[13px] font-semibold text-head">Notification Preferences</h3>
          <p className="mt-0.5 text-xs text-muted">Manage how and when you receive alerts from the platform.</p>
        </div>
        <Button data-action="company.settings.profile.save" variant="outline" onClick={() => { setPrefs(notifDefaults()); toast.success('Preferences reset to defaults'); }}>
          Reset to Defaults
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_80px] border-y border-hair bg-soft/60 px-5 py-2.5 text-[10px] font-semibold tracking-wider text-muted uppercase">
        <span>Notification</span>
        <span className="text-center">Email</span>
      </div>
      {NOTIF_GROUPS.map(([group, items]) => (
        <div key={group}>
          <div className="px-5 pt-4 pb-1 text-[11px] font-semibold text-head">{group}</div>
          {items.map((e) => {
            const keys = e.subs ? e.subs.map((x) => `${e.name}/${x}`) : [e.name];
            const on = keys.filter((k) => prefs[k]).length;
            const expanded = open.includes(e.name);
            return (
              <div key={e.name}>
                <div className="grid grid-cols-[1fr_80px] items-center px-5 py-2 text-xs">
                  <div>
                    <button data-action="company.settings.notifications.toggleGroup" className={clsx('text-left font-medium text-head', e.subs && 'hover:text-primary')} onClick={() => e.subs && setOpen(expanded ? open.filter((x) => x !== e.name) : [...open, e.name])}>
                      {e.subs && <ChevronRight size={11} className={clsx('mr-1 inline transition-transform', expanded && 'rotate-90')} />}
                      {e.name}
                    </button>
                    <div className="text-[11px] text-muted">
                      {e.desc}
                      {e.subs && ` · ${on} of ${keys.length} on`}
                      {e.required && ' · Required'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    aria-label={`Email: ${e.name}`}
                    className="mx-auto h-3.5 w-3.5 accent-primary"
                    disabled={e.required}
                    checked={e.required || on === keys.length}
                    ref={(el) => {
                      if (el) el.indeterminate = on > 0 && on < keys.length;
                    }}
                    onChange={(ev) => set(Object.fromEntries(keys.map((k) => [k, ev.target.checked])), e.name)}
                  />
                </div>
                {expanded &&
                  e.subs!.map((x) => (
                    <label key={x} className="grid grid-cols-[1fr_80px] items-center py-1.5 pr-5 pl-10 text-[11.5px] text-head">
                      {x}
                      <input type="checkbox" className="mx-auto h-3.5 w-3.5 accent-primary" checked={!!prefs[`${e.name}/${x}`]} onChange={(ev) => set({ [`${e.name}/${x}`]: ev.target.checked }, `${e.name}: ${x}`)} />
                    </label>
                  ))}
              </div>
            );
          })}
        </div>
      ))}
      <div className="h-4" />
    </Card>
  );
}

export function SettingsPage() {
  usePage('Settings', 'Manage your account');
  const user = useCurrentUser()!;
  const role = useAuth((s) => s.role)!;
  const lastCompanyId = useApp((st) => st.lastCompanyId);
  const roleLabel = ROLE_LABELS[role];
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'profile';
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [pwOpen, setPwOpen] = useState(false);

  return (
    <PageBody>
      <Tabs
        actionId="company.settings.tab"
        value={tab}
        onChange={(k) => setParams({ tab: k })}
        tabs={[
          { key: 'profile', label: 'Profile' },
          { key: 'account', label: 'Account' },
          { key: 'security', label: 'Security' },
          { key: 'notifications', label: 'Notifications' },
        ]}
      />
      <div className="mt-6 max-w-2xl">
        {tab === 'profile' && (
          <Card className="p-6">
            <div className="mb-6 flex items-center gap-4">
              <Avatar name={user.name} size={64} square />
              <div>
                <div className="text-base font-semibold text-head">{user.name}</div>
                <div className="text-xs text-muted">{user.email}</div>
                <Pill tone="blue" className="mt-1">
                  {roleLabel}
                </Pill>
              </div>
            </div>
            <div className="grid gap-4">
              <Field label="Full Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Email">
                <div className="relative">
                  <Input value={user.email} readOnly className="bg-soft pr-8 text-muted" />
                  <Lock size={13} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
                </div>
              </Field>
              <Field label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <div>
                <Button
                  data-action="company.settings.profile.save"
                  disabled={!name.trim() || (name === user.name && phone === user.phone)}
                  onClick={() => {
                    if (phone && !/^[+\d][\d\s()-]{6,}$/.test(phone)) return toast.error('Check the phone number', 'Use digits, spaces, brackets or a leading +.');
                    useApp.getState().editProfile(user.id, { name: name.trim(), phone: phone.trim() });
                    toast.success('Profile saved');
                  }}
                >
                  Save Profile
                </Button>
              </div>
            </div>
          </Card>
        )}
        {tab === 'profile' && (
          <div className="mt-6">
            <h3 className="mb-3 text-[13px] font-semibold text-head">Reviews</h3>
            <ReviewQueue companyId={lastCompanyId} />
          </div>
        )}
        {tab === 'profile' && (role === 'enterprise_admin' ? <IncomingAccessRequests /> : <MyAccessRequests />)}
        {tab === 'account' && (
          <div className="space-y-4">
            <Card className="p-6">
              <h3 className="mb-4 text-[13px] font-semibold text-head">Account Details</h3>
              <dl className="grid grid-cols-[140px_1fr] gap-y-3 text-xs">
                <dt className="text-muted">Status</dt>
                <dd>
                  <Pill tone="green">{user.status}</Pill>
                </dd>
                <dt className="text-muted">Role</dt>
                <dd className="text-head">{roleLabel}</dd>
              </dl>
            </Card>
            <Card className="p-6">
              <h3 className="mb-3 text-[13px] font-semibold text-head">Your Assignments</h3>
              {user.companyIds.length ? (
                user.companyIds.map((id) => (
                  <div key={id} className="flex justify-between border-b border-hair py-2 text-xs last:border-0">
                    <span className="text-head">{companyById(id)?.name}</span>
                    <Pill tone="blue">{roleLabel}</Pill>
                  </div>
                ))
              ) : (
                <p className="text-xs text-muted">Enterprise Admins can open every company.</p>
              )}
            </Card>
            <Card className="p-6">
              <h3 className="text-[13px] font-semibold text-head">
                Export Account Data <Pill className="ml-1">Coming soon</Pill>
              </h3>
              <p className="mt-1 mb-3 text-xs text-muted">Download a copy of the personal data held about you.</p>
              <Button variant="outline" disabled data-action="company.settings.account.requestExport">
                Request Export
              </Button>
            </Card>
          </div>
        )}
        {tab === 'security' && (
          <Card className="flex items-center justify-between p-6">
            <div>
              <h3 className="text-[13px] font-semibold text-head">Password</h3>
              <p className="mt-0.5 text-xs text-muted">Change the password you use to sign in.</p>
            </div>
            <Button data-action="company.settings.security.openPassword" onClick={() => setPwOpen(true)}>Update Password</Button>
          </Card>
        )}
        {tab === 'notifications' && <NotificationPreferences />}
      </div>
      <FormModal
        open={pwOpen}
        title="Update Password"
        submitLabel="Update Password"
        actionId="company.settings.profile.save"
        fields={[
          { key: 'current', label: 'Current password', type: 'password', required: true },
          { key: 'next', label: 'New password', type: 'password', required: true, placeholder: 'At least 8 characters' },
          { key: 'confirm', label: 'Confirm new password', type: 'password', required: true },
        ]}
        validate={(v) => {
          const e: Record<string, string> = {};
          if (v.next && v.next.length < 8) e.next = 'Use at least 8 characters.';
          if (v.next && v.current && v.next === v.current) e.next = 'Choose a password different from the current one.';
          if (v.confirm && v.confirm !== v.next) e.confirm = 'Passwords do not match.';
          return e;
        }}
        onClose={() => setPwOpen(false)}
        onSubmit={async (v) => {
          const saved = useApp.getState().passwords[user.email.toLowerCase()];
          if (saved && saved !== (await hashPassword(v.current!))) return toast.error('Current password is incorrect', 'Nothing was changed.');
          useApp.getState().setPassword(user.email, await hashPassword(v.next!));
          setPwOpen(false);
          toast.success('Password updated', 'Use it the next time you sign in.');
        }}
      />
    </PageBody>
  );
}

/** Settings → Profile: the signed-in user's access requests, plus a way to raise a new one. */
function MyAccessRequests() {
  const userId = useAuth((s) => s.userId);
  const all = useApp((s) => s.accessRequests);
  const open = useUi((s) => s.openAccessRequest);
  const mine = all.filter((r) => r.userId === userId);
  return (
    <Card className="mt-4 p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-head">
            <KeyRound size={14} /> Access requests
          </h3>
          <p className="mt-0.5 text-xs text-muted">Ask for extra access to a screen. An approver reviews each request.</p>
        </div>
        <Button data-action="company.settings.access.request" onClick={() => open()}>
          <Plus size={13} /> New access request
        </Button>
      </div>
      {mine.length ? (
        <ul className="divide-y divide-hair rounded-sm border border-hair">
          {mine.map((r) => {
            const d = requestDetails(r);
            return (
              <li key={r.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-head">{d.action}</div>
                  <div className="text-[11px] text-muted">
                    {d.landscape} › {d.screen} · to {r.approverRole} · {fmtDate(r.createdAt)}
                  </div>
                  {r.reason && <div className="mt-0.5 truncate text-[11px] text-muted italic">“{r.reason}”</div>}
                </div>
                {r.status === 'Pending' ? (
                  <Pill tone="amber" className="shrink-0">
                    <Clock size={11} className="mr-1 inline" />
                    Request already sent
                  </Pill>
                ) : (
                  <Pill tone={r.status === 'Approved' ? 'green' : 'red'} className="shrink-0">
                    {r.status}
                  </Pill>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-sm border border-dashed border-line py-6 text-center text-xs text-muted">No access requests yet. Use “Request access” on a Forbidden message, or create one here.</p>
      )}
    </Card>
  );
}

/** Settings → Profile for the Enterprise Admin: requests raised by others, waiting for approval. */
function IncomingAccessRequests() {
  const all = useApp((s) => s.accessRequests);
  const decide = useApp((s) => s.decideAccess);
  const pending = all.filter((r) => r.status === 'Pending');
  return (
    <Card className="mt-4 p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-head">
            <KeyRound size={14} /> Incoming access requests
            {pending.length > 0 && <span className="rounded-full bg-danger px-1.5 text-[10px] font-bold text-white">{pending.length}</span>}
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            {pending.length ? `${pending.length} new access request${pending.length === 1 ? ' has' : 's have'} been raised and need${pending.length === 1 ? 's' : ''} your approval.` : 'No requests are waiting for you.'}
          </p>
        </div>
        <Link data-action="company.settings.access.openApprovals" to="/admin?tab=approvals&sub=access" className="shrink-0 text-xs font-semibold text-primary hover:underline">
          Open Approvals
        </Link>
      </div>
      {pending.length ? (
        <ul className="divide-y divide-hair rounded-sm border border-hair">
          {pending.map((r) => {
            const d = requestDetails(r);
            const who = userById(r.userId);
            return (
              <li key={r.id} className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-medium text-head">
                    {d.action} <Pill tone="blue">New</Pill>
                  </div>
                  <div className="text-[11px] text-muted">
                    {d.landscape} › {d.screen} · from {who?.name ?? 'Unknown'} ({who?.role ?? '—'}) · {fmtDate(r.createdAt)}
                  </div>
                  {r.reason && <div className="mt-0.5 truncate text-[11px] text-muted italic">“{r.reason}”</div>}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <Button
                    variant="outline"
                    data-action="company.settings.access.reject"
                    onClick={() => {
                      decide(r.id, false);
                      toast.info('Request declined', `${who?.name ?? 'The requester'} was notified.`);
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    data-action="company.settings.access.approve"
                    onClick={() => {
                      decide(r.id, true);
                      toast.success('Access granted', `${who?.name ?? 'The requester'} was notified.`);
                    }}
                  >
                    Approve
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-sm border border-dashed border-line py-6 text-center text-xs text-muted">You're all caught up. Decided requests are listed under Admin Panel → Approvals.</p>
      )}
    </Card>
  );
}

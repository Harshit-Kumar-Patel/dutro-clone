import { usePersisted } from '../../lib/persisted';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useSearchParams } from 'react-router-dom';
import { ChevronRight, FileSpreadsheet, FileText, Hash, Paperclip, Plus, Send, Trash2 } from 'lucide-react';
import { Avatar, Button, IconButton, Input, Modal, Pill } from '../../components/ui';
import { DEMO_USERS } from '../../mock/users';
import { usePage } from '../../store/ui';
import { useApp, useCurrentUser } from '../../store/app';
import { useAuth } from '../../auth/useAuth';
import { submitLabel, withApproval } from '../../approvals/run';
import { modeFor } from '../../approvals/policy';
import { showForbidden } from '../../toast/toast';
import { PendingBadge, PassBadge } from '../../approvals/PendingBadge';
import { usePendingAdds } from '../../approvals/hooks';
import { GuideNote } from '../../selfserve/GuideNote';
import { CHANNELS, type Channel, type Message } from '../../mock/workspace';
import { uid } from '../../lib/util';
import { toast } from '../../toast/toast';
import { downloadStored, fmtSize, pickFile, saveFile } from '../../lib/files';

/** Renders @mentions as blue chips and **bold** as bold. */
function renderText(text: string): ReactNode[] {
  return text.split(/(@\w+|\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('@') ? (
      <span key={i} className="rounded-sm bg-primary-soft px-1 font-medium text-primary">
        {part}
      </span>
    ) : part.startsWith('**') ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Every channel has these sub-threads, as on the live Workspace. */
const THREADS = ['Questionnaire', 'Business processes', 'Vendors', 'Data flows', 'Controls', 'Gaps & remediation', 'Evidence requests', 'Manual uploads'];
const threadFrom = (t: string | null) => (t ? (THREADS.find((x) => x.toLowerCase().startsWith(t.toLowerCase())) ?? null) : null);
const handleOf = (name: string) => name.split(' ')[0]!.toLowerCase();
/** When this company's workspace was set up (shown as the first system message in General). */
const WORKSPACE_STARTED = '2026-06-02T09:30:00.000Z';

/** The live "Create a channel" dialog: a name and the people to add. */
function CreateChannel({ open, taken, me, onClose, onCreate }: { open: boolean; taken: string[]; me: string; onClose: () => void; onCreate: (name: string, members: string[]) => void }) {
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (open) {
      setName('');
      setQ('');
      setPicked([]);
    }
  }, [open]);
  const clean = name.trim().toLowerCase().replace(/\s+/g, '-').replace(/^#/, '');
  const clash = !!clean && taken.includes(clean);
  const people = DEMO_USERS.filter((u) => u.id !== me && `${u.name} ${handleOf(u.name)}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal
      open={open}
      title="Create a channel"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button data-action="company.workspace.channel.create" disabled={!clean || clash} onClick={() => onCreate(clean, picked)}>Create</Button>
        </>
      }
    >
      <label className="block space-y-1">
        <span className="text-[11px] font-semibold text-head">Channel name</span>
        <Input value={name} placeholder="e.g. q3-audit" onChange={(e) => setName(e.target.value)} autoFocus />
        {clash && <span className="block text-[11px] text-danger">A channel with this name already exists.</span>}
      </label>
      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-head">Add people</span>
        <Input value={q} placeholder="Search people..." onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-56 divide-y divide-hair overflow-y-auto rounded-sm border border-hair">
          {people.map((u) => (
            <label key={u.id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs hover:bg-soft">
              <input type="checkbox" checked={picked.includes(u.id)} onChange={() => setPicked(picked.includes(u.id) ? picked.filter((x) => x !== u.id) : [...picked, u.id])} />
              <Avatar name={u.name} size={22} />
              <span className="text-head">{u.name}</span>
              <span className="text-muted">@{handleOf(u.name)}</span>
            </label>
          ))}
          {!people.length && <div className="py-4 text-center text-xs text-muted">No people match.</div>}
        </div>
        {picked.length > 0 && <span className="text-[11px] text-muted">{picked.length} selected</span>}
      </div>
    </Modal>
  );
}

const short = (t: string) => (t.length > 60 ? `${t.slice(0, 60)}…` : t);

function dayKey(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function WorkspacePage() {
  usePage('Workspace', 'Channels, threads & evidence');
  const user = useCurrentUser()!;
  const [saved, setChannels] = usePersisted<Channel[]>('workspace-channels', CHANNELS);
  const departments = useApp((s) => s.records.departments);
  // Department channels follow Company Profile › Departments; unread counts and custom channels are saved here.
  const channels: Channel[] = [
    ...saved.filter((c) => c.group === 'GENERAL'),
    ...[...departments].sort((a, b) => a.name.localeCompare(b.name)).map((d) => ({ id: d.id, name: d.name, group: 'DEPARTMENTS' as const, unread: saved.find((c) => c.id === d.id)?.unread ?? 0 })),
    ...saved.filter((c) => c.group === 'CUSTOM'),
  ];
  const [params] = useSearchParams();
  const fromUrl = channels.find((c) => c.id === params.get('channel') || c.name.toLowerCase() === (params.get('channel') ?? '').toLowerCase());
  const [active, setActive] = useState(fromUrl?.id ?? 'general');
  const [thread, setThread] = useState<string | null>(fromUrl ? threadFrom(params.get('thread')) : null);
  const [topic, setTopic] = useState<string | null>(fromUrl ? params.get('topic') : null);
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<string[]>(fromUrl ? [fromUrl.id] : []);
  const room = thread ? `${active}::${thread}${topic ? `::${topic}` : ''}` : active;
  const messages = useApp((s) => s.records.messages);
  const setMessages = (list: Message[]) => useApp.getState().setRecords({ messages: list });
  const role = useAuth((s) => s.role);
  const held = usePendingAdds<Message>('messages').filter((p) => p.item.channelId === room);
  const TASK = 'attach-an-evidence-file-in-a-chat-message';
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<Message['attachment']>();
  const endRef = useRef<HTMLDivElement>(null);
  // A channel that no longer exists (or a stale saved id) falls back to General.
  const channel = channels.find((c) => c.id === active) ?? channels[0]!;
  const list = messages.filter((m) => m.channelId === room).sort((a, b) => a.at.localeCompare(b.at));
  // Category view: one row per item (topic) discussed under this channel's category.
  const prefix = `${active}::${thread}::`;
  const items = thread && !topic
    ? Object.values(
        messages.filter((m) => m.channelId.startsWith(prefix)).reduce<Record<string, { topic: string; count: number; last: Message }>>((acc, m) => {
          const t = m.channelId.slice(prefix.length);
          const cur = acc[t];
          acc[t] = { topic: t, count: (cur?.count ?? 0) + 1, last: !cur || m.at > cur.last.at ? m : cur.last };
          return acc;
        }, {}),
      ).sort((a, b) => b.last.at.localeCompare(a.last.at))
    : [];
  const mention = /@(\w*)$/.exec(draft)?.[1] ?? null;
  const mentionMatches = mention === null ? [] : DEMO_USERS.filter((u) => handleOf(u.name).startsWith(mention.toLowerCase()) || u.name.toLowerCase().includes(mention.toLowerCase())).slice(0, 6);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [room, list.length]);

  const send = () => {
    if (!draft.trim() && !attachment) return;
    const msg: Message = { id: uid('m'), channelId: room, author: user.name, handle: user.name.split(' ')[0]!.toLowerCase(), at: new Date().toISOString(), text: draft.trim(), attachment };
    if (attachment) {
      // Evidence shared in chat goes through approval; the message is posted once it is approved.
      withApproval(
        {
          actionId: 'company.workspace.message.attachEvidence',
          taskId: TASK, target: `message:${msg.id}`, title: `Evidence "${attachment.name}" in #${channel.name}`,
          changes: [{ label: 'Attachment', to: `${attachment.name} (${attachment.size})` }, ...(msg.text ? [{ label: 'Message', to: msg.text }] : [])],
          action: { kind: 'list.add', list: 'messages', item: msg as unknown as { id: string } },
        },
        () => setMessages([...useApp.getState().records.messages, msg]),
        'attach evidence in chat',
      );
    } else {
      withApproval(
        {
          actionId: 'company.workspace.message.send',
          kind: 'send',
          target: `channel:${room}`,
          title: `Send message in #${channel.name}`,
          changes: [{ label: 'Message', to: msg.text }],
          action: { kind: 'list.add', list: 'messages', item: msg as unknown as { id: string } },
        },
        () => setMessages([...useApp.getState().records.messages, msg]),
        'send message',
      );
    }
    setDraft('');
    setAttachment(undefined);
  };

  const open = (id: string, t: string | null = null) => {
    setActive(id);
    setThread(t);
    setTopic(null);
    setChannels(saved.some((c) => c.id === id) ? saved.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) : [...saved, { ...channels.find((c) => c.id === id)!, unread: 0 }]);
  };

  let lastDay = '';
  return (
    <div className="flex h-full">
      <div className="w-60 shrink-0 overflow-y-auto border-r border-hair bg-card py-3">
        <div className="mb-2 flex items-center justify-between px-4 text-[11px] font-semibold tracking-[0.08em] text-head">
          CHANNELS
          <button
            aria-label="Create a channel"
            title="Create a channel"
            data-action="company.workspace.channel.create"
            onClick={() => {
              if (modeFor(role, 'company.workspace.channel.create') === 'denied') return showForbidden('create channel');
              setCreating(true);
            }}
            className="text-muted hover:text-primary"
          >
            <Plus size={14} />
          </button>
        </div>
        {(['GENERAL', 'DEPARTMENTS', 'CUSTOM'] as const).filter((g) => g !== 'CUSTOM' || channels.some((c) => c.group === 'CUSTOM')).map((g) => (
          <div key={g} className="mb-3">
            <div className="flex items-center justify-between px-4 py-1 text-[10px] font-semibold tracking-[0.08em] text-muted">
              {g === 'CUSTOM' ? 'CHANNELS YOU CREATED' : g}
            </div>
            {channels
              .filter((c) => c.group === g)
              .map((c) => (
                <Fragment key={c.id}>
                  <div className={clsx('flex w-full items-center text-[13px]', active === c.id && !thread ? 'bg-primary-soft font-medium text-primary' : 'text-head hover:bg-soft')}>
                    <button
                      aria-label={`${expanded.includes(c.id) ? 'Collapse' : 'Expand'} ${c.name}`}
                      data-action="company.workspace.channel.toggle"
                      className="py-1.5 pr-0.5 pl-2 text-muted"
                      onClick={() => setExpanded(expanded.includes(c.id) ? expanded.filter((x) => x !== c.id) : [...expanded, c.id])}
                    >
                      <ChevronRight size={12} className={clsx('transition-transform', expanded.includes(c.id) && 'rotate-90')} />
                    </button>
                    <button data-action="company.workspace.channel.open" onClick={() => open(c.id)} className="flex flex-1 items-center gap-1.5 py-1.5 pr-4">
                      <Hash size={13} className="text-muted" />
                      <span className="flex-1 truncate text-left">{c.name}</span>
                      {c.unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-white">{c.unread}</span>}
                    </button>
                  </div>
                  {expanded.includes(c.id) &&
                    THREADS.map((t) => (
                      <button
                        key={t}
                        data-action="company.workspace.thread.open"
                        onClick={() => open(c.id, t)}
                        className={clsx('block w-full py-1 pr-4 pl-11 text-left text-xs', active === c.id && thread === t ? 'bg-primary-soft font-medium text-primary' : 'text-muted hover:bg-soft hover:text-head')}
                      >
                        {t}
                      </button>
                    ))}
                </Fragment>
              ))}
          </div>
        ))}
      </div>

      <CreateChannel
        open={creating}
        taken={channels.map((c) => c.name.toLowerCase())}
        me={user.id}
        onClose={() => setCreating(false)}
        onCreate={(name, members) => {
          const id = uid('ch');
          setCreating(false);
          withApproval(
            {
              actionId: 'company.workspace.channel.create',
              kind: 'data',
              target: `channel:${id}`,
              title: `Create channel #${name}`,
              changes: [{ label: 'Channel', to: `#${name}` }],
              action: { kind: 'pass.grant' },
            },
            () => {
              setChannels([...saved, { id, name, group: 'CUSTOM', unread: 0, members: [user.id, ...members], createdAt: new Date().toISOString() }]);
              setActive(id);
              setThread(null);
              setTopic(null);
              toast.success('Channel created', `#${name}`);
            },
            'create channel',
          );
        }}
      />
      <div className="flex min-w-0 flex-1 flex-col bg-card">
        <div className="flex items-center gap-2 border-b border-hair px-6 py-3">
          <span className="text-sm font-semibold text-head"># {channel.name}</span>
          {thread && (
            <span className="truncate text-xs text-muted">
              › {thread}
              {topic && ` › ${short(topic)}`}
            </span>
          )}
          <span className="flex-1" />
          <span className="text-xs text-muted">{channel.members?.length ? `${channel.members.length} members · ` : ''}1 member online</span>
          <span className="relative">
            <Avatar name={user.name} size={22} />
            <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full border border-card bg-ok" />
          </span>
          <Pill tone="green">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Live
          </Pill>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {active === 'general' && !thread && (
            <div className="mb-4 flex justify-center">
              <span className="rounded-full bg-soft px-3 py-1 text-[11px] text-muted">
                Workspace initialized. · {new Date(WORKSPACE_STARTED).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          )}
          {thread && !topic && items.length > 0 && (
            <div className="divide-y divide-hair rounded-sm border border-hair">
              {items.map((it) => (
                <button key={it.topic} data-action="company.workspace.topic.open" onClick={() => setTopic(it.topic)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-soft">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-head">{it.topic}</div>
                    <div className="truncate text-[11px] text-muted">{it.last.author}: {it.last.text || it.last.attachment?.name}</div>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">{it.count} message{it.count === 1 ? '' : 's'}</span>
                </button>
              ))}
            </div>
          )}
          {!list.length && !(thread && !topic && items.length) &&
            (thread ? (
              <div className="py-16 text-center text-xs text-muted">
                <div className="font-medium text-head">
                  No {(topic ? `${thread} › ${short(topic)}` : thread).toLowerCase()} items yet
                </div>
                Evidence and threads from {(topic ? `${thread} › ${short(topic)}` : thread).toLowerCase()} in {channel.name} will appear here.
                {!topic && <p className="mt-6 text-[11px]">Items in this category are added from their pages in the product. Reply on an item to discuss it.</p>}
              </div>
            ) : (
              <div className="py-16 text-center text-xs text-muted">
                <div className="font-medium text-head">Welcome to the {channel.name} workspace</div>
                Start a discussion, mention teammates with @, or attach evidence using the paperclip below.
              </div>
            ))}
          {list.map((m) => {
            const day = dayKey(m.at);
            const divider = day !== lastDay;
            lastDay = day;
            return (
              <Fragment key={m.id}>
                {divider && (
                  <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-muted">
                    <span className="h-px flex-1 bg-hair" />
                    {day}
                    <span className="h-px flex-1 bg-hair" />
                  </div>
                )}
                <div className="mb-4 flex gap-3">
                  <Avatar name={m.author} size={32} square />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[13px] font-semibold text-head">{m.author}</span>
                      <span className="text-[11px] text-muted">@{m.handle}</span>
                      <span className="text-[11px] text-muted">{new Date(m.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {m.text && <div className="mt-0.5 text-[13px] leading-relaxed text-ink">{renderText(m.text)}</div>}
                    {m.attachment && (
                      <div className="mt-2 flex items-center gap-1">
                      <button data-action="company.workspace.evidence.download" onClick={() => void downloadStored(m.attachment!, [`Shared by: ${m.author}`, `Channel: #${channel.name}`])} className="flex w-72 items-center gap-3 rounded-sm border border-hair bg-page p-3 text-left hover:border-primary">
                        {m.attachment.type === 'PDF' ? <FileText size={22} className="text-danger" /> : <FileSpreadsheet size={22} className="text-ok" />}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-head">{m.attachment.name}</div>
                          <div className="text-[11px] text-muted">
                            {m.attachment.size} · {m.attachment.type} · click to download
                          </div>
                        </div>
                      </button>
                      <IconButton
                        aria-label={`Delete evidence ${m.attachment.name}${submitLabel(role, 'delete-evidence', '') ? ' (submit for review)' : ''}`}
                        data-action="company.workspace.evidence.delete"
                        className="hover:text-danger"
                        onClick={() =>
                          withApproval(
                            {
                              actionId: 'company.workspace.evidence.delete',
                              taskId: 'delete-evidence', target: `message:${m.id}`, title: `Delete evidence "${m.attachment!.name}" from #${channel.name}`,
                              changes: [{ label: 'Evidence', from: m.attachment!.name, to: 'Deleted' }],
                              action: { kind: 'list.remove', list: 'messages', id: m.id },
                            },
                            () => {
                              setMessages(messages.filter((x) => x.id !== m.id));
                              toast.success('Evidence deleted', m.attachment!.name);
                            },
                            'delete evidence',
                          )
                        }
                      >
                        <Trash2 size={14} />
                      </IconButton>
                      <PendingBadge target={`message:${m.id}`} />
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
          {held.map(({ req, item }) => (
            <div key={req.id} className="mt-3 rounded-sm border border-dashed border-hair p-3 text-xs opacity-80">
              <div className="flex flex-wrap items-center gap-2 text-head">
                <Paperclip size={12} /> {item.attachment?.name} <PendingBadge target={req.target} />
              </div>
              <div className="mt-1 text-[11px] text-muted">{item.text || 'No message'} · posted once approved</div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        {thread && !topic ? (
          <div className="border-t border-hair px-6 py-3 text-[11px] text-muted">Items in this category are added from their pages in the product. Reply on an item to discuss it.</div>
        ) : (
        <div className="border-t border-hair px-6 py-3">
          {mention !== null && mentionMatches.length > 0 && (
            <div className="mb-2 w-64 overflow-hidden rounded-sm border border-line bg-card shadow-lg">
              {mentionMatches.map((u) => (
                <button
                  key={u.id}
                  data-action="company.workspace.mention.select"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraft(draft.replace(/@(\w*)$/, `@${handleOf(u.name)} `));
                  }}
                  className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-soft"
                >
                  <Avatar name={u.name} size={20} /> <span className="text-head">{u.name}</span> <span className="text-muted">@{handleOf(u.name)}</span>
                </button>
              ))}
            </div>
          )}
          {attachment && (
            <div className="mb-2 space-y-1">
              <div className="inline-flex items-center gap-2 rounded-sm bg-soft px-2 py-1 text-[11px] text-head">
                <Paperclip size={12} /> {attachment.name}
                <button data-action="company.workspace.attachment.clear" onClick={() => setAttachment(undefined)} className="text-muted">
                  ×
                </button>
              </div>
              <GuideNote id="workspace.attachment" />
            </div>
          )}
          <div className="flex items-end gap-2 rounded-sm border-[1.5px] border-line bg-card p-2 focus-within:border-primary">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={2}
              placeholder="Send a note. Type @ to mention a teammate."
              className="flex-1 resize-none bg-transparent text-[13px] text-head outline-none placeholder:text-muted"
            />
            <button
              aria-label="Attach evidence file"
              title="Attach evidence file"
              data-action="company.workspace.attachment.pick"
              onClick={async () => {
                const f = await pickFile();
                if (!f) return;
                const stored = await saveFile(f);
                const ext = f.name.split('.').pop()?.toUpperCase() ?? 'File';
                setAttachment({ name: f.name, size: fmtSize(f.size), type: /^(XLSX|XLS|CSV)$/.test(ext) ? 'Spreadsheet' : ext, id: stored.id });
              }}
              className="p-1.5 text-muted hover:text-head"
            >
              <Paperclip size={16} />
            </button>
            <PassBadge actionId="company.workspace.message.send" target={`channel:${room}`} />
            <Button onClick={send} disabled={!draft.trim() && !attachment} data-action={attachment ? 'company.workspace.message.attachEvidence' : 'company.workspace.message.send'}>
              <Send size={13} /> {attachment ? submitLabel(role, TASK, 'Send') : 'Send'}
            </Button>
          </div>
          <div className="mt-1.5 text-[11px] text-muted">Markdown supported · Enter to send · Shift+Enter for new line</div>
        </div>
        )}
      </div>
    </div>
  );
}

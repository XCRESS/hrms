import { useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useSendAssistantWhatsApp } from '@/hooks/queries/useAssistant';
import type { WhatsAppFields, WhatsAppRecipient } from '../types';
import { type DraftEntry, lastOf } from './draftEntries';
import { useDraftVersions } from './useDraftVersions';
import { useDraftCommit, useReviseDraft } from './useDraftActions';
import { DraftFrame } from './DraftFrame';
import { BodyEditor } from './BodyEditor';
import { ConfirmBulk } from './ConfirmBulk';
import { Receipt } from './Receipt';

const digitsOf = (value: string) => value.replace(/\D/g, '');

function RecipientField({ fields, onChange }: { fields: WhatsAppFields; onChange: (patch: Partial<WhatsAppFields>) => void }) {
  const [typed, setTyped] = useState('');
  const add = (r: WhatsAppRecipient) => {
    if (fields.to.some((t) => t.phone === r.phone)) return;
    onChange({ to: [...fields.to, r] });
  };
  const addTyped = () => {
    const phone = digitsOf(typed);
    if (phone.length < 10 || phone.length > 15) return;
    add({ name: typed.trim(), phone });
    setTyped('');
  };

  return (
    <div className="space-y-2">
      <Label htmlFor="whatsapp-to">To</Label>
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-input px-2 py-1.5">
        {fields.to.map((r) => (
          <span key={r.phone} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs" title={r.phone}>
            {r.name}
            <button type="button" onClick={() => onChange({ to: fields.to.filter((t) => t.phone !== r.phone) })} aria-label={`Remove ${r.name}`} className="rounded-full hover:text-destructive">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id="whatsapp-to"
          inputMode="tel"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTyped();
            }
          }}
          onBlur={addTyped}
          placeholder={fields.to.length ? '' : 'Type a phone number'}
          className="min-w-40 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      {fields.unresolved.map((u) => (
        <div key={u.query} className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <p className="mb-1.5 text-foreground">
            Who is “{u.query}”?{u.candidates.length === 0 && ' No WhatsApp number in the directory — type it above.'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {u.candidates.map((c) => (
              <Button
                key={c.phone}
                type="button"
                size="sm"
                variant="outline"
                className="h-7"
                onClick={() => onChange({ to: [...fields.to, c], unresolved: fields.unresolved.filter((x) => x.query !== u.query) })}
              >
                {c.name} · {c.phone}
              </Button>
            ))}
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => onChange({ unresolved: fields.unresolved.filter((x) => x.query !== u.query) })}>
              Skip
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function WhatsAppBlock({ entries }: { entries: DraftEntry[] }) {
  const latest = lastOf(entries);
  const versions = useDraftVersions(entries.map((e) => e.draft.fields as unknown as WhatsAppFields));
  const fields = versions.current;
  const revise = useReviseDraft(latest.draft);
  const { commit, pending, error, receipt } = useDraftCommit(latest);
  const sendWhatsApp = useSendAssistantWhatsApp();
  const [expanded, setExpanded] = useState(false);

  if (receipt) return <Receipt receipt={receipt} title="WhatsApp" />;

  const set = (patch: Partial<WhatsAppFields>) => versions.edit({ ...fields, ...patch });
  const onRevise = (instruction: string, selection?: string) => {
    versions.followLatest();
    setExpanded(false);
    revise(instruction, fields, selection);
  };
  const issues = [
    ...(fields.to.length === 0 ? ['Add at least one recipient'] : []),
    ...(fields.unresolved.length ? ['Choose or skip the recipients above'] : []),
    ...(!fields.body.trim() ? ['Write the message'] : []),
  ];
  const send = () =>
    commit(async () => {
      const result = await sendWhatsApp.mutateAsync({ to: fields.to.map((r) => r.phone), body: fields.body.trim() });
      const nameOf = (phone: string) => fields.to.find((r) => digitsOf(r.phone).endsWith(phone.slice(-10)))?.name ?? phone;
      const failed = result.failed.length ? ` (failed: ${result.failed.map((f) => nameOf(f.phone)).join(', ')})` : '';
      return {
        summary: `WhatsApp sent to ${result.sent.length} recipient${result.sent.length === 1 ? '' : 's'}${failed}`,
        committedFields: { to: result.sent.map(nameOf), body: fields.body.trim() },
      };
    });

  const editor = (idPrefix: string) => (
    <div className="space-y-3">
      <RecipientField fields={fields} onChange={set} />
      <BodyEditor id={`${idPrefix}-body`} label="Message" value={fields.body} onChange={(body) => set({ body })} onRevise={onRevise} minRows={idPrefix === 'full' ? 12 : 4} />
    </div>
  );

  return (
    <>
      <DraftFrame
        anchorId={`draft-${latest.draft.draftId}`}
        title="WhatsApp"
        subtitle={entries.length > 1 ? `Version ${entries.length}` : undefined}
        issues={issues}
        error={error}
        versions={versions}
        onExpand={() => setExpanded(true)}
        footer={
          <>
            <MessageCircle className="size-4 text-muted-foreground" aria-hidden />
            <span className="mr-auto text-xs text-muted-foreground">Sent from the company WhatsApp number</span>
            <ConfirmBulk label="Send" confirmLabel="Yes, send" warning="" requireSecondPress={false} disabled={issues.length > 0} pending={pending} onConfirm={send} />
          </>
        }
      >
        {editor('inline')}
      </DraftFrame>
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent className="flex h-[90dvh] max-w-3xl flex-col overflow-y-auto">
          <DialogTitle>WhatsApp</DialogTitle>
          {editor('full')}
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useState } from 'react';
import {
  Check,
  CheckCheck,
  ClipboardCopy,
  Loader2,
  Mail,
  MessageSquareReply,
  Pencil,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { analyzeReply, draftMessage } from '@/lib/ai';
import { useI18n } from '@/lib/i18n';
import { useStore } from '@/lib/store';
import type { Contract, Language, Negotiation, ReplyAnalysis } from '@/lib/types';
import { cn, formatMoney, annualValue } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { SectionHeading } from '@/components/ui/misc';
import { TACTIC_TITLES } from '@/lib/ai';

const STATUS_TONE = {
  draft: 'neutral',
  approved: 'primary',
  sent: 'success',
} as const;

export function DraftPanel({ contract, negotiation }: { contract: Contract; negotiation: Negotiation }) {
  const { t, lang, locale } = useI18n();
  const {
    db,
    messagesFor,
    vendorName,
    addMessage,
    updateMessage,
    updateNegotiation,
    closeNegotiation,
    logEvent,
  } = useStore();

  const messages = messagesFor(negotiation.id);
  const latestOutbound = [...messages].reverse().find((message) => message.direction === 'outbound');
  const latestInbound = [...messages].reverse().find((message) => message.direction === 'inbound');

  const [language, setLanguage] = useState<Language>(db.company.default_language);
  const [busy, setBusy] = useState(false);
  const [instruction, setInstruction] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [draftSubject, setDraftSubject] = useState(latestOutbound?.subject ?? '');
  const [draftBody, setDraftBody] = useState(latestOutbound?.body ?? '');
  const [copied, setCopied] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyResult, setReplyResult] = useState<ReplyAnalysis | null>(null);

  const [finalPrice, setFinalPrice] = useState<number | ''>(contract.price_amount);

  const generate = async (nextInstruction?: string) => {
    setBusy(true);
    setError('');
    try {
      const result = await draftMessage({
        contractId: contract.id,
        language,
        tactics: negotiation.tactics as never,
        targetPrice: negotiation.target_price,
        instruction: nextInstruction ?? undefined,
      });
      const created = await addMessage(negotiation.id, {
        direction: 'outbound',
        subject: result.data.subject,
        body: result.data.body,
        status: 'draft',
        language,
      });
      setDraftSubject(created.subject);
      setDraftBody(created.body);
      setEditing(false);
      if (negotiation.status === 'draft') {
        await updateNegotiation(negotiation.id, { status: 'awaiting_approval' });
      }
    } catch {
      setError(t('draft.errors'));
    } finally {
      setBusy(false);
    }
  };

  const saveEdits = async () => {
    if (!latestOutbound) return;
    await updateMessage(latestOutbound.id, { subject: draftSubject, body: draftBody });
    setEditing(false);
  };

  const approve = async () => {
    if (!latestOutbound) return;
    if (editing) await saveEdits();
    await updateMessage(latestOutbound.id, { status: 'approved' });
    await updateNegotiation(negotiation.id, { status: 'awaiting_approval' });
  };

  const markSent = async () => {
    if (!latestOutbound) return;
    await updateMessage(latestOutbound.id, { status: 'sent' });
    await updateNegotiation(negotiation.id, { status: 'sent' });
  };

  const copy = async () => {
    const text = latestOutbound ? `${latestOutbound.subject}\n\n${latestOutbound.body}` : '';
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const analyze = async () => {
    if (!replyText.trim()) return;
    setReplyBusy(true);
    try {
      const result = await analyzeReply({
        negotiationId: negotiation.id,
        text: replyText,
        language,
      });
      setReplyResult(result.data);
      await addMessage(negotiation.id, {
        direction: 'inbound',
        subject: `Re: ${latestOutbound?.subject ?? 'renewal'}`,
        body: replyText.trim(),
        status: 'sent',
        language,
      });
      await updateNegotiation(negotiation.id, { status: 'counter_received' });
      void logEvent('reply.logged', { negotiation_id: negotiation.id, stance: result.data.vendor_stance });
    } catch {
      setError(t('draft.errors'));
    } finally {
      setReplyBusy(false);
      setReplyText('');
    }
  };

  const useCounter = async () => {
    if (!replyResult) return;
    const created = await addMessage(negotiation.id, {
      direction: 'outbound',
      subject: replyResult.counter_subject,
      body: replyResult.counter_body,
      status: 'draft',
      language,
    });
    setDraftSubject(created.subject);
    setDraftBody(created.body);
    setReplyResult(null);
    setEditing(false);
  };

  const close = async () => {
    if (typeof finalPrice !== 'number') return;
    await closeNegotiation(negotiation.id, finalPrice);
  };

  const annualNow = annualValue(contract.price_amount, contract.billing_cycle);
  const projectedSavings =
    typeof finalPrice === 'number'
      ? Math.max(0, Math.round(negotiation.original_price - annualValue(finalPrice, contract.billing_cycle)))
      : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <SectionHeading
          title={t('draft.title')}
          description={t('draft.subtitle')}
          action={
            <div className="flex items-center gap-2">
              <Badge tone={unknownTone(negotiation.status)}>
                {t(`draft.negotiationStatus.${negotiation.status}` as const)}
              </Badge>
            </div>
          }
        />
      </CardHeader>

      <CardContent className="space-y-4 pt-2">
        {error ? (
          <p className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-[12.5px] text-danger">{error}</p>
        ) : null}

        {!latestOutbound ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
            <p className="text-[13px] text-muted-foreground">{t('draft.noDraft')}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Select
                value={language}
                onChange={(event) => setLanguage(event.target.value as Language)}
                className="w-auto"
                aria-label={t('draft.language')}
              >
                <option value="sk">Slovenčina</option>
                <option value="en">English</option>
                <option value="cz">Čeština</option>
              </Select>
              <Button onClick={() => generate()} disabled={busy}>
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {t('draft.generate')}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[latestOutbound.status]}>{t(`draft.status.${latestOutbound.status}`)}</Badge>
              <span className="text-[11.5px] uppercase text-muted-foreground">{latestOutbound.language}</span>
              {negotiation.tactics.length ? (
                <span className="flex flex-wrap gap-1">
                  {(negotiation.tactics as TacticKey[]).map((id) => (
                    <Badge key={id} tone="outline">
                      {TACTIC_TITLES[id]?.[lang] ?? t(`tactic.${id}`)}
                    </Badge>
                  ))}
                </span>
              ) : null}
            </div>

            {editing ? (
              <div className="space-y-3">
                <Field label={t('draft.subject')}>
                  <Input value={draftSubject} onChange={(event) => setDraftSubject(event.target.value)} />
                </Field>
                <Field label={t('draft.body')}>
                  <Textarea
                    rows={16}
                    value={draftBody}
                    onChange={(event) => setDraftBody(event.target.value)}
                    className="font-[450]"
                  />
                </Field>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button size="sm" onClick={saveEdits}>
                    {t('draft.save')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-muted/20">
                <p className="border-b border-border px-3.5 py-2 text-[13px] font-medium">
                  {latestOutbound.subject}
                </p>
                <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap px-3.5 py-3 font-sans text-[13px] leading-relaxed text-foreground/90 scroll-area">
                  {latestOutbound.body}
                </pre>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {latestOutbound.status === 'draft' ? (
                <Button size="sm" onClick={approve}>
                  <Check className="h-3.5 w-3.5" />
                  {t('draft.approve')}
                </Button>
              ) : null}
              {latestOutbound.status === 'approved' ? (
                <>
                  <Badge tone="primary" className="h-7 px-2">
                    <CheckCheck className="h-3.5 w-3.5" />
                    {t('draft.approved')}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={markSent}>
                    <Send className="h-3.5 w-3.5" />
                    {t('draft.markSent')}
                  </Button>
                </>
              ) : null}
              {latestOutbound.status === 'sent' && messages.filter((message) => message.status === 'sent').length > 0 ? (
                <Badge tone="success" className="h-7 px-2">
                  <Send className="h-3.5 w-3.5" />
                  {t('draft.sentOn')}
                </Badge>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={editing}>
                <Pencil className="h-3.5 w-3.5" />
                {t('draft.edit')}
              </Button>
              <Button size="sm" variant="outline" onClick={copy}>
                <ClipboardCopy className="h-3.5 w-3.5" />
                {copied ? t('draft.copied') : t('draft.copy')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => {
                const href = `mailto:?subject=${encodeURIComponent(latestOutbound.subject)}&body=${encodeURIComponent(latestOutbound.body)}`;
                window.location.href = href;
              }}>
                <Mail className="h-3.5 w-3.5" />
                {t('draft.mailto')}
              </Button>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <p className="mb-2 text-[12px] font-medium text-muted-foreground">{t('draft.regenerateHint')}</p>
              <div className="flex flex-wrap gap-2">
                <Input
                  value={instruction}
                  onChange={(event) => setInstruction(event.target.value)}
                  placeholder={t('draft.regeneratePlaceholder')}
                  className="min-w-0 flex-1"
                />
                <Button variant="outline" size="sm" onClick={() => generate(instruction)} disabled={busy}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  {t('draft.regenerate')}
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Select
                  value={language}
                  onChange={(event) => setLanguage(event.target.value as Language)}
                  className="w-auto"
                  aria-label={t('draft.language')}
                >
                  <option value="sk">Slovenčina</option>
                  <option value="en">English</option>
                  <option value="cz">Čeština</option>
                </Select>
                <span className="text-[11.5px] text-muted-foreground">{t('draft.nothingSent')}</span>
              </div>
            </div>
          </>
        )}

        {/* Reply logging */}
        <div className="border-t border-border pt-4">
          <p className="flex items-center gap-1.5 text-[13px] font-medium">
            <MessageSquareReply className="h-3.5 w-3.5 text-primary" />
            {t('draft.logReply')}
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">{t('draft.logReplyHint')}</p>
          <Textarea
            rows={3}
            className="mt-2"
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            placeholder={latestInbound ? latestInbound.body.slice(0, 160) : '…'}
          />
          <div className="mt-2 flex justify-end">
            <Button size="sm" variant="outline" onClick={analyze} disabled={replyBusy || !replyText.trim()}>
              {replyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {t('draft.analyzeReply')}
            </Button>
          </div>

          {replyResult ? (
            <div className="mt-3 space-y-2 rounded-lg border border-primary/25 bg-accent/40 p-3">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-medium text-muted-foreground">{t('draft.vendorStance')}</span>
                <Badge tone={replyResult.vendor_stance === 'accepting' ? 'success' : replyResult.vendor_stance === 'resisting' ? 'danger' : 'warning'}>
                  {t(`draft.stance.${replyResult.vendor_stance}`)}
                </Badge>
              </div>
              <div>
                <p className="text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('draft.replySummary')}
                </p>
                <p className="text-[12.5px] leading-relaxed">{replyResult.summary}</p>
              </div>
              <div>
                <p className="text-[11.5px] font-medium uppercase tracking-wide text-muted-foreground">
                  {t('draft.counterDraft')}
                </p>
                <pre className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap rounded-md border border-border bg-card px-3 py-2 font-sans text-[12.5px] leading-relaxed scroll-area">
                  {replyResult.counter_body}
                </pre>
              </div>
              <Button size="sm" onClick={useCounter}>
                {t('draft.useCounter')}
              </Button>
            </div>
          ) : null}
        </div>

        {/* Close deal */}
        {negotiation.status !== 'closed' ? (
          <div className="border-t border-border pt-4">
            <p className="text-[13px] font-medium">{t('draft.closeDeal')}</p>
            <p className="mt-0.5 text-[12px] text-muted-foreground">{t('draft.closeHint')}</p>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <Field label={`${t('draft.finalPrice')} (${contract.currency})`} className="min-w-[10rem] flex-1">
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={finalPrice}
                  onChange={(event) => setFinalPrice(event.target.value === '' ? '' : Number(event.target.value))}
                />
              </Field>
              <div className="pb-1 text-[12.5px] text-muted-foreground">
                {t('draft.savingsComputed')}:{' '}
                <span className="font-semibold text-success">
                  {projectedSavings != null ? formatMoney(projectedSavings, contract.currency, locale) : '—'}
                </span>
                <span className="ml-1 text-[11px]">({formatMoney(annualNow, contract.currency, locale)} → {typeof finalPrice === 'number' ? formatMoney(annualValue(finalPrice, contract.billing_cycle), contract.currency, locale) : '—'})</span>
              </div>
              <Button size="sm" variant="secondary" onClick={close}>
                {t('draft.closeConfirm')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-success/30 bg-success/5 px-3 py-2.5">
            <p className="text-[12.5px] text-success">
              {t('draft.savingsComputed')}:{' '}
              <span className="font-semibold">
                {formatMoney(negotiation.savings_amount, contract.currency, locale)}
              </span>
            </p>
          </div>
        )}

        {/* History */}
        {messages.length > 0 ? (
          <div className="border-t border-border pt-4">
            <p className="mb-2 text-[12px] font-medium text-muted-foreground">{t('draft.messages')}</p>
            <ul className="space-y-1.5">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={cn(
                    'flex items-start gap-2 rounded-md border border-border px-3 py-2 text-[12.5px]',
                    message.direction === 'inbound' ? 'bg-muted/40' : 'bg-card'
                  )}
                >
                  <Badge tone={message.direction === 'inbound' ? 'neutral' : 'primary'}>
                    {message.direction === 'inbound' ? t('draft.inbound') : t('draft.outbound')}
                  </Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{message.subject}</span>
                    <span className="text-[11.5px] text-muted-foreground">
                      {new Date(message.created_at).toLocaleDateString(locale)} · {t(`draft.status.${message.status}`)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

type TacticKey = keyof typeof TACTIC_TITLES;

function unknownTone(status: Negotiation['status']): 'neutral' | 'primary' | 'warning' | 'success' | 'danger' {
  switch (status) {
    case 'awaiting_approval':
      return 'warning';
    case 'sent':
      return 'primary';
    case 'counter_received':
      return 'warning';
    case 'closed':
      return 'success';
    default:
      return 'neutral';
  }
}

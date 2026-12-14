import { useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import { Button } from './ui/button';
import { Modal } from './ui/misc';

export function FeedbackButton({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const { path } = useRouter();
  const { sendFeedback } = useStore();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');

  const submit = async () => {
    if (message.trim().length < 3) return;
    setState('busy');
    try {
      await sendFeedback(message.trim(), path);
      setState('sent');
      setMessage('');
      window.setTimeout(() => {
        setOpen(false);
        setState('idle');
      }, 1400);
    } catch {
      setState('error');
    }
  };

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground"
          aria-label={t('feedback.open')}
        >
          <MessageSquarePlus className="h-4 w-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-1.5 text-[11.5px] text-muted-foreground hover:text-foreground"
        >
          <MessageSquarePlus className="h-3 w-3" />
          {t('feedback.open')}
        </button>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t('feedback.title')} description={t('feedback.hint')}>
        <div className="space-y-3">
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={4}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-[13px] outline-none focus:ring-2 focus:ring-ring"
            placeholder={t('feedback.placeholder')}
          />
          {state === 'sent' ? <p className="text-[12px] text-success">{t('feedback.sent')}</p> : null}
          {state === 'error' ? <p className="text-[12px] text-danger">{t('common.error')}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t('common.close')}
            </Button>
            <Button onClick={() => void submit()} disabled={state === 'busy' || message.trim().length < 3}>
              {t('feedback.send')}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

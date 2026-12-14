import { useEffect, useState } from 'react';
import { KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { isSupabaseConfigured } from '@/lib/supabase';

type Mode = 'signin' | 'signup' | 'magic' | 'reset';

export function AuthPage() {
  const { t } = useI18n();
  const { signIn, signUp, magicLink, resetPassword, session } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (session) window.location.replace('/');
  }, [session]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else if (mode === 'signup') {
        if (companyName.trim().length < 2) throw new Error(t('auth.companyRequired'));
        if (password.length < 8) throw new Error(t('auth.passwordShort'));
        const result = await signUp(email, password, companyName);
        if (result.needsConfirmation) setInfo(t('auth.confirmEmail'));
      } else if (mode === 'magic') {
        await magicLink(email);
        setInfo(t('auth.magicSent'));
      } else {
        await resetPassword(email);
        setInfo(t('auth.resetSent'));
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" aria-hidden>
              <path d="M5 6.5 12 19l7-12.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <div>
            <p className="text-[15px] font-semibold tracking-tight">Vertex Renew</p>
            <p className="text-[11.5px] text-muted-foreground">{t('app.tagline')}</p>
          </div>
        </div>

        <Card>
          <CardContent className="space-y-4 py-5">
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight">
                {mode === 'signup' ? t('auth.signupTitle') : mode === 'reset' ? t('auth.resetTitle') : t('auth.title')}
              </h1>
              <p className="mt-1 text-[12.5px] text-muted-foreground">{t('auth.subtitle')}</p>
            </div>

            {!isSupabaseConfigured ? (
              <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] text-danger">
                {t('auth.notConfigured')}
              </p>
            ) : null}

            <form className="space-y-3" onSubmit={submit}>
              <Field label={t('auth.email')}>
                <Input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="meno@firma.sk"
                />
              </Field>

              {mode === 'signup' ? (
                <Field label={t('auth.company')}>
                  <Input
                    required
                    value={companyName}
                    onChange={(event) => setCompanyName(event.target.value)}
                    placeholder={t('auth.companyPlaceholder')}
                  />
                </Field>
              ) : null}

              {mode === 'signin' || mode === 'signup' ? (
                <Field label={t('auth.password')}>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </Field>
              ) : null}

              {error ? <p className="text-[12px] text-danger">{error}</p> : null}
              {info ? <p className="text-[12px] text-success">{info}</p> : null}

              <Button type="submit" className="w-full" disabled={busy || !isSupabaseConfigured}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {mode === 'signin'
                  ? t('auth.signin')
                  : mode === 'signup'
                    ? t('auth.signup')
                    : mode === 'magic'
                      ? t('auth.sendMagic')
                      : t('auth.sendReset')}
              </Button>
            </form>

            <div className="space-y-1.5 border-t border-border pt-3 text-[12.5px]">
              {mode !== 'magic' ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 text-left text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setMode('magic');
                    setError('');
                    setInfo('');
                  }}
                >
                  <Mail className="h-3.5 w-3.5" />
                  {t('auth.useMagic')}
                </button>
              ) : (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 text-left text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setInfo('');
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {t('auth.usePassword')}
                </button>
              )}
              {mode === 'signin' ? (
                <>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 text-left text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                      setInfo('');
                    }}
                  >
                    {t('auth.createAccount')}
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 text-left text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setMode('reset');
                      setError('');
                      setInfo('');
                    }}
                  >
                    {t('auth.forgot')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 text-left text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setInfo('');
                  }}
                >
                  {t('auth.backToSignin')}
                </button>
              )}
            </div>

            <p className="flex items-start gap-1.5 border-t border-border pt-3 text-[11px] leading-snug text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {t('auth.privacyNote')}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

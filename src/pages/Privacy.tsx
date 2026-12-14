import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';

export function PrivacyPage({ standalone = false }: { standalone?: boolean }) {
  const { t } = useI18n();
  const { navigate } = useRouter();

  const content = (
    <Card>
      <CardContent className="space-y-4 py-5 text-[13px] leading-relaxed">
        {(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] as const).map((key) => (
          <p key={key}>
            <span className="font-medium">{t(`privacy.${key}.title`)} </span>
            {t(`privacy.${key}.body`)}
          </p>
        ))}
      </CardContent>
    </Card>
  );

  if (standalone) {
    return (
      <div className="mx-auto min-h-screen w-full max-w-[760px] px-4 py-10">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('detail.back')}
        </button>
        <h1 className="mb-1 text-[22px] font-semibold tracking-tight">{t('privacy.title')}</h1>
        <p className="mb-5 text-[13px] text-muted-foreground">{t('privacy.subtitle')}</p>
        {content}
      </div>
    );
  }

  return (
    <>
      <PageHeader title={t('privacy.title')} subtitle={t('privacy.subtitle')} />
      {content}
    </>
  );
}

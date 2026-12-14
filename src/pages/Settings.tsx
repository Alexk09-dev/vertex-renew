import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Database, Download, Loader2, Mail, Trash2, Users } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useRouter } from '@/lib/router';
import { useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import type { Language } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';

const LEAD_OPTIONS = [120, 90, 60, 30, 7];
const TIMEZONES = ['Europe/Bratislava', 'Europe/Prague', 'Europe/Berlin', 'Europe/London', 'UTC'];

export function SettingsPage() {
  const { t, locale, setLang } = useI18n();
  const { navigate } = useRouter();
  const { profile, session } = useAuth();
  const { db, updateCompany, inviteMember, removeMember, exportCompanyData, deleteCompany, reload } = useStore();

  const [name, setName] = useState(db.company.name);
  const [employees, setEmployees] = useState(db.company.size_employees);
  const [language, setLanguage] = useState<Language>(db.company.default_language);
  const [timezone, setTimezone] = useState((db.company as { timezone?: string }).timezone ?? 'Europe/Bratislava');
  const [feeRate, setFeeRate] = useState((db.company as { fee_rate?: number }).fee_rate ?? 20);
  const [leadDays, setLeadDays] = useState<number[]>(db.company.alert_lead_days);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [email, setEmail] = useState('');
  const [teamError, setTeamError] = useState('');
  const [teamNote, setTeamNote] = useState('');
  const [inviting, setInviting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);

  useEffect(() => {
    if (!session) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    void supabase
      .from('llm_usage')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', start.toISOString())
      .then(({ count }) =>
        setUsage({ used: count ?? 0, limit: (db.company as { llm_daily_limit?: number }).llm_daily_limit ?? 100 })
      );
  }, [db.company, session]);

  const save = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await updateCompany({
        name: name.trim() || db.company.name,
        size_employees: Number(employees) || db.company.size_employees,
        default_language: language,
        alert_lead_days: leadDays.slice().sort((a, b) => b - a),
        timezone,
        fee_rate: Number(feeRate) || 0,
      } as never);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch (saveFailure) {
      setSaveError(saveFailure instanceof Error ? saveFailure.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const invite = async () => {
    setTeamError('');
    setTeamNote('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setTeamError(t('settings.invalidEmail'));
      return;
    }
    setInviting(true);
    try {
      const result = await inviteMember(email);
      setEmail('');
      setTeamNote(result.warning ? t('settings.inviteRowOnly') : t('settings.inviteSent'));
      await reload();
    } catch (inviteError) {
      const message = inviteError instanceof Error ? inviteError.message : t('common.error');
      setTeamError(message.includes('already_invited') ? t('settings.alreadyInvited') : message);
    } finally {
      setInviting(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteCompany();
      await supabase.auth.signOut();
      window.location.replace('/');
    } catch (deleteFailure) {
      setDeleteError(deleteFailure instanceof Error ? deleteFailure.message : t('common.error'));
      setDeleting(false);
    }
  };

  const isOwner = profile?.role === 'owner';

  return (
    <>
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-[13.5px]">{t('settings.company')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Field label={t('settings.companyName')}>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('settings.employees')}>
                <Input
                  type="number"
                  min={1}
                  value={employees}
                  onChange={(event) => setEmployees(Number(event.target.value))}
                />
              </Field>
              <Field label={t('settings.language')}>
                <Select
                  value={language}
                  onChange={(event) => {
                    const next = event.target.value as Language;
                    setLanguage(next);
                    if (next === 'sk' || next === 'en') setLang(next);
                  }}
                >
                  <option value="sk">Slovenčina</option>
                  <option value="en">English</option>
                  <option value="cz">Čeština</option>
                </Select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('settings.timezone')} hint={t('settings.timezoneHint')}>
                <Select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
                  {TIMEZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('settings.feeRate')} hint={t('settings.feeRateHint')}>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={feeRate}
                  onChange={(event) => setFeeRate(Number(event.target.value))}
                />
              </Field>
            </div>

            <div className="rounded-lg border border-border p-3">
              <p className="text-[13px] font-medium">{t('settings.alertLead')}</p>
              <p className="text-[11.5px] text-muted-foreground">{t('settings.alertLeadHint')}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LEAD_OPTIONS.map((days) => {
                  const active = leadDays.includes(days);
                  return (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setLeadDays(active ? leadDays.filter((value) => value !== days) : [...leadDays, days])}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[12px] font-medium transition-colors',
                        active
                          ? 'border-primary/40 bg-accent text-accent-foreground'
                          : 'border-border text-muted-foreground hover:bg-muted'
                      )}
                      aria-pressed={active}
                    >
                      T-{days}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11.5px] text-muted-foreground">
                {saved ? (
                  <span className="inline-flex items-center gap-1 text-success">
                    <Check className="h-3 w-3" />
                    {t('settings.saved')}
                  </span>
                ) : null}
              </span>
              <Button onClick={() => void save()} disabled={saving}>
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {t('settings.save')}
              </Button>
            </div>
            {saveError ? <p className="text-[12px] text-danger">{saveError}</p> : null}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Users className="h-3.5 w-3.5 text-primary" />
                {t('settings.team')}
              </CardTitle>
              <p className="text-[12px] text-muted-foreground">{t('settings.teamHint')}</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="divide-y divide-border">
                {db.team.map((member) => (
                  <li key={member.id} className="flex items-center justify-between gap-2 py-2 first:pt-0">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium">{member.email}</p>
                      <p className="text-[11.5px] text-muted-foreground">
                        {t(`settings.role.${member.role}`)} · {formatDate(member.invited_at.slice(0, 10), locale)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={member.status === 'active' ? 'success' : 'warning'}>
                        {t(`settings.status.${member.status}`)}
                      </Badge>
                      {member.role !== 'owner' && isOwner ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-danger"
                          aria-label={t('settings.remove')}
                          onClick={() => void removeMember(member.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              {isOwner ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={t('settings.inviteEmail')}
                      className="min-w-0 flex-1"
                    />
                    <Button variant="outline" onClick={() => void invite()} disabled={inviting}>
                      {inviting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
                      {t('settings.invite')}
                    </Button>
                  </div>
                  {teamError ? <p className="text-[12px] text-danger">{teamError}</p> : null}
                  {teamNote ? <p className="text-[12px] text-success">{teamNote}</p> : null}
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[13.5px]">
                <Database className="h-3.5 w-3.5 text-primary" />
                {t('settings.data')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] text-muted-foreground">{t('settings.aiUsage')}</span>
                <Badge tone={usage && usage.used >= usage.limit ? 'danger' : 'neutral'}>
                  {usage ? `${usage.used} / ${usage.limit}` : '—'}
                </Badge>
              </div>
              <p className="text-[11.5px] text-muted-foreground">{t('settings.aiUsageHint')}</p>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <div>
                  <p className="text-[12.5px] font-medium">{t('settings.export')}</p>
                  <p className="text-[11.5px] text-muted-foreground">{t('settings.exportHint')}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => void exportCompanyData()}>
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[12.5px] font-medium">{t('privacy.title')}</p>
                  <p className="text-[11.5px] text-muted-foreground">{t('privacy.subtitle')}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate('/privacy')}>
                  {t('common.open')}
                </Button>
              </div>

              {isOwner ? (
                <div className="space-y-2 border-t border-danger/30 pt-2">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-danger">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {t('settings.deleteCompany')}
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">{t('settings.deleteHint')}</p>
                  {!deleteOpen ? (
                    <Button variant="outline" size="sm" className="text-danger" onClick={() => setDeleteOpen(true)}>
                      {t('settings.deleteCompany')}
                    </Button>
                  ) : (
                    <div className="space-y-2">
                      <Field label={`${t('settings.typeToConfirm')} ${db.company.name}`}>
                        <Input value={deleteText} onChange={(event) => setDeleteText(event.target.value)} />
                      </Field>
                      {deleteError ? <p className="text-[12px] text-danger">{deleteError}</p> : null}
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
                          {t('common.cancel')}
                        </Button>
                        <Button
                          size="sm"
                          className="bg-danger text-white hover:bg-danger/90"
                          disabled={deleteText !== db.company.name || deleting}
                          onClick={() => void remove()}
                        >
                          {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                          {t('settings.deleteForever')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

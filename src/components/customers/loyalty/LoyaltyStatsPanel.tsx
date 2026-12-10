import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  formatRate,
  lastDaysPeriod,
  loyaltyErrorMessage,
  loyaltyService,
  type LoyaltyReturnRate,
  type LoyaltyStats,
} from '@/services/loyaltyService';

const PERIODS = [
  { days: 30, label: '30 derniers jours' },
  { days: 90, label: '90 derniers jours' },
  { days: 365, label: '12 derniers mois' },
];

const euros = (cents: number) => (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

/**
 * Statistiques de la fidélité : récompenses émises, utilisées, expirées, coût
 * offert, taux de retour et messages, par programme.
 */
export function LoyaltyStatsPanel() {
  const [days, setDays] = useState(90);
  const [stats, setStats] = useState<LoyaltyStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStats(null);
    setError(null);
    const { from, to } = lastDaysPeriod(days);
    loyaltyService
      .getStats(from, to)
      .then((s) => !cancelled && setStats(s))
      .catch((err) => !cancelled && setError(loyaltyErrorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [days]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Coût offert : ce que les récompenses ont retiré des commandes closes. Retour : part des récompenses suivies
          d'une nouvelle commande du client.
        </p>
        <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
          <SelectTrigger className="w-48 shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.days} value={String(p.days)}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!stats && !error && <Skeleton className="h-64 rounded-lg" />}
      {stats && <StatsContent stats={stats} />}
    </div>
  );
}

function StatsContent({ stats }: { stats: LoyaltyStats }) {
  const t = stats.totals;
  const programs = stats.programs ?? [];
  const m = stats.messages;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi title="Récompenses émises" value={String(t.issued)} hint={`${stats.available} disponibles aujourd'hui`} />
        <Kpi
          title="Utilisées"
          value={String(t.used)}
          hint={t.issued > 0 ? `${formatRate(stats.use_rate)} des émises` : 'Aucune émise sur la période'}
        />
        <Kpi title="Coût offert" value={euros(t.cost_offered)} hint={`${t.expired} expirées, ${t.revoked} supprimées`} />
        <ReturnKpi r30={stats.return_30} r60={stats.return_60} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Par programme</CardTitle>
        </CardHeader>
        <CardContent>
          {programs.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune récompense sur la période.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Programme</TableHead>
                  <TableHead className="text-right">Émises</TableHead>
                  <TableHead className="text-right">Utilisées</TableHead>
                  <TableHead className="text-right">Expirées</TableHead>
                  <TableHead className="text-right">Coût offert</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {programs.map((p) => (
                  <TableRow key={p.program_id || 'manual'}>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-right">{p.issued}</TableCell>
                    <TableCell className="text-right">{p.used}</TableCell>
                    <TableCell className="text-right">{p.expired}</TableCell>
                    <TableCell className="text-right">{euros(p.cost_offered)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Messages envoyés</CardTitle>
          <CardDescription>
            {m.sms_sent} par SMS, {m.emails_sent} par e-mail.
            {m.skipped_no_consent + m.skipped_no_contact > 0 &&
              ` Non envoyés : ${m.skipped_no_consent} clients non consentants, ${m.skipped_no_contact} sans mobile ni e-mail.`}
            {m.failed > 0 && ` ${m.failed} en échec.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Kpi title="Annonces" value={String(m.announcements_sent)} />
          <Kpi title="Rappels avant la fin" value={String(m.reminders_sent)} />
        </CardContent>
      </Card>
    </>
  );
}

function Kpi({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="space-y-1 pt-6">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="text-2xl font-bold text-foreground">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}

function ReturnKpi({ r30, r60 }: { r30: LoyaltyReturnRate; r60: LoyaltyReturnRate }) {
  const show = (r: LoyaltyReturnRate) => (r.eligible > 0 ? formatRate(r.rate) : '—');
  return (
    <Card>
      <CardContent className="space-y-1 pt-6">
        <p className="text-sm text-muted-foreground">Retour du client</p>
        <p className="text-2xl font-bold text-foreground">{show(r30)}</p>
        <p className="text-xs text-muted-foreground">
          sous 30 jours ({r30.returned}/{r30.eligible}), {show(r60)} sous 60 jours
        </p>
      </CardContent>
    </Card>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tile } from '@/components/shared/Tile';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTooltipProps } from '@/components/analytics/chartTooltip';
import {
  analyticsService,
  BookingAnalyticsResponse,
  BookingCountRow,
  ComparisonMode,
} from '@/services/analyticsService';
import { AudienceFunnel } from '@/components/analytics/AudienceFunnel';
import { funnelSteps } from '@/components/analytics/bookingFunnel';
import { dayLabel, eur, frDate, pct, sourceLabel } from '@/components/analytics/channelFormat';
import { isApiHttpError } from '@/services/apiClient';
import { ScopeSummary } from '@/components/analytics/ScopeNotice';
import { bookingChannelLabel, bookingStatusLabel } from '@/components/reservations/bookingSourceLabels';

interface BookingAnalyticsTabProps {
  dateRange: { from: Date; to: Date };
  merchantIds?: string[];
  comparisonMode?: ComparisonMode;
  merchantsById?: Record<string, string>;
}

const BOOKING_COLOR = '#0d9488';
const COVERS_COLOR = '#94a3b8';

const SOURCE_OVERRIDES: Record<string, string> = { direct: 'Accès direct' };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function CountTable({
  rows,
  label,
  header,
  total,
  empty,
}: {
  rows: BookingCountRow[];
  label: (key: string) => string;
  header: string;
  total: number;
  empty: string;
}) {
  if (rows.length === 0) return <p className="px-6 py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="w-full overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{header}</TableHead>
            <TableHead className="text-right">Réservations</TableHead>
            <TableHead className="text-right">Couverts</TableHead>
            <TableHead className="text-right">Part</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>
              <TableCell className="font-medium">{label(row.key)}</TableCell>
              <TableCell className="text-right">{row.bookings}</TableCell>
              <TableCell className="text-right">{row.covers}</TableCell>
              <TableCell className="text-right">{pct(row.bookings, total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Onglet Réservation : réservations du périmètre (date du repas), absences,
 * canaux, et mesure d'audience anonyme du parcours en ligne et du widget
 * (date de la demande) — ib-welloresto-api docs/reservation-widget.md §7.3.
 */
export const BookingAnalyticsTab = ({
  dateRange,
  merchantIds = [],
  comparisonMode = 'cumule',
  merchantsById = {},
}: BookingAnalyticsTabProps) => {
  const [data, setData] = useState<BookingAnalyticsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const [channel, setChannel] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);
    setIsForbidden(false);
    setFailed(false);
    analyticsService
      .getBookingAnalytics(dateRange.from, dateRange.to, merchantIds)
      .then((result) => {
        if (!isMounted) return;
        setData(result);
        setIsLoading(false);
      })
      .catch((error) => {
        if (!isMounted) return;
        if (isApiHttpError(error) && error.status === 403) setIsForbidden(true);
        else setFailed(true);
        setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange.from, dateRange.to, merchantIds.join(',')]);

  const funnels = useMemo(() => data?.funnel ?? [], [data]);
  const activeFunnel = useMemo(() => {
    const preferred = funnels.find((f) => f.channel === channel);
    if (preferred) return preferred;
    return funnels.find((f) => f.channel === 'widget' && f.widget_loads > 0) ?? funnels.find((f) => f.form_views > 0) ?? funnels[0];
  }, [funnels, channel]);

  if (isForbidden) return null;
  if (isLoading) return <div className="py-8 text-center text-muted-foreground">Chargement...</div>;
  if (failed || !data) {
    return <div className="py-8 text-center text-muted-foreground">Les statistiques de réservation n'ont pas pu être chargées.</div>;
  }

  const { totals } = data;
  const showByMerchant = comparisonMode === 'compare' && data.by_merchant.length > 1;
  const onlineBookings = data.sources.reduce((sum, row) => sum + row.bookings, 0);
  const widgetBookings = data.hosts.reduce((sum, row) => sum + row.bookings, 0);
  const steps = activeFunnel ? funnelSteps(activeFunnel) : [];
  const funnelTop = steps[0]?.value ?? 0;

  return (
    <div className="space-y-6">
      <ScopeSummary merchantIds={data.scope.merchant_ids} merchantsById={merchantsById} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile title="Réservations" value={totals.bookings} subtitle={plural(totals.covers, 'couvert', 'couverts')} isHighlighted />
        <Tile
          title="Taux d'absence"
          value={totals.past_bookings > 0 ? pct(totals.no_shows, totals.past_bookings) : '—'}
          subtitle={`${plural(totals.no_shows, 'absence', 'absences')} sur ${plural(totals.past_bookings, 'réservation passée', 'réservations passées')}`}
        />
        <Tile
          title="Annulations"
          value={totals.cancellations}
          subtitle={totals.late_cancellations > 0 ? `dont ${plural(totals.late_cancellations, 'tardive', 'tardives')}` : undefined}
        />
        <Tile
          title="Frais prélevés"
          value={eur(totals.guarantee_charged_cents)}
          info="Frais d'absence ou d'annulation tardive prélevés sur les cartes enregistrées, remboursements déduits."
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Réservations comptées à la date du repas (hors réservations qui attendent encore la carte du client). Parcours et
        origine des réservations en ligne comptés à la date de la demande : mesure anonyme (aucune donnée personnelle,
        aucun cookie)
        {data.audience_since ? `, disponible depuis le ${frDate(data.audience_since)}` : ', pas encore de donnée pour ce périmètre'}.
      </p>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Entonnoir */}
        <Card className="bg-card border border-border">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-sm font-semibold">Parcours des visiteurs</CardTitle>
            {funnels.length > 1 && activeFunnel && (
              <ToggleGroup
                type="single"
                size="sm"
                variant="outline"
                value={activeFunnel.channel}
                onValueChange={(v) => v && setChannel(v)}
              >
                {funnels.map((f) => (
                  <ToggleGroupItem key={f.channel} value={f.channel}>
                    {f.channel === 'widget' ? 'Widget' : 'Page de réservation'}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </CardHeader>
          <CardContent>
            {!activeFunnel || funnelTop === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {data.audience_since ? 'Aucune visite mesurée sur cette période.' : 'La mesure démarre avec les premières visites.'}
              </p>
            ) : (
              <>
                <AudienceFunnel steps={steps} color={BOOKING_COLOR} topLabel={activeFunnel.channel === 'widget' ? 'pages' : 'visites'} />
                <p className="mt-4 text-sm">
                  Taux de réservation :{' '}
                  <span className="font-semibold">
                    {pct(activeFunnel.bookings, activeFunnel.channel === 'widget' ? activeFunnel.widget_opens : activeFunnel.form_views)}
                  </span>{' '}
                  {activeFunnel.channel === 'widget'
                    ? 'des ouvertures du widget aboutissent à une réservation.'
                    : 'des visites de la page de réservation aboutissent à une réservation.'}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        {/* Canaux */}
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Comment les clients réservent</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <CountTable
              rows={data.channels}
              label={bookingChannelLabel}
              header="Canal"
              total={totals.bookings}
              empty="Aucune réservation sur cette période."
            />
            {data.channels.every((c) => c.key !== 'widget') && (
              <p className="px-6 py-3 text-xs text-muted-foreground">
                Proposez la réservation directement sur votre site avec le{' '}
                <Link to="/reservations/widget" className="text-primary underline underline-offset-2">
                  widget de réservation
                </Link>
                .
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">D'où viennent les réservations en ligne</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <CountTable
              rows={data.sources}
              label={(key) => sourceLabel(key, SOURCE_OVERRIDES)}
              header="Source"
              total={onlineBookings}
              empty="Aucune réservation en ligne mesurée sur cette période."
            />
          </CardContent>
        </Card>

        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Sites qui portent le widget</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <CountTable
              rows={data.hosts}
              label={(key) => (key === 'unknown' ? 'Site non précisé' : key)}
              header="Site"
              total={widgetBookings}
              empty="Aucune réservation venue du widget sur cette période."
            />
          </CardContent>
        </Card>
      </div>

      {/* Évolution */}
      <Card className="bg-card border border-border">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Réservations et couverts par jour</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data.daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="date" tickFormatter={dayLabel} stroke="#6b7280" />
              <YAxis allowDecimals={false} stroke="#6b7280" />
              <Tooltip {...chartTooltipProps} labelFormatter={(v: string) => frDate(v)} />
              <Legend />
              <Bar dataKey="bookings" name="Réservations" fill={BOOKING_COLOR} />
              <Bar dataKey="covers" name="Couverts" fill={COVERS_COLOR} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {data.statuses.length > 0 && (
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Statuts</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <CountTable
              rows={data.statuses}
              label={bookingStatusLabel}
              header="Statut"
              total={data.statuses.reduce((sum, row) => sum + row.bookings, 0)}
              empty=""
            />
          </CardContent>
        </Card>
      )}

      {/* Détail par établissement (mode comparé) */}
      {showByMerchant && (
        <Card className="bg-card border border-border">
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Par établissement</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Établissement</TableHead>
                    <TableHead className="text-right">Réservations</TableHead>
                    <TableHead className="text-right">Couverts</TableHead>
                    <TableHead className="text-right">Absences</TableHead>
                    <TableHead className="text-right">Via le widget</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.by_merchant.map((row) => (
                    <TableRow key={row.merchant_id}>
                      <TableCell className="font-medium">{merchantsById[row.merchant_id] ?? row.merchant_id}</TableCell>
                      <TableCell className="text-right">{row.bookings}</TableCell>
                      <TableCell className="text-right">{row.covers}</TableCell>
                      <TableCell className="text-right">{row.no_shows}</TableCell>
                      <TableCell className="text-right">{row.widget_bookings}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default BookingAnalyticsTab;

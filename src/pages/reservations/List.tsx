import { useEffect, useMemo, useState } from "react";
import { initialUrlDateRange, toIsoDay, useUrlDateRange } from "@/lib/pageFilters";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { ExpandableDataTable, PageContainer, type ColumnConfig } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { qk } from "@/lib/queryKeys";
import { wallClock } from "@/lib/bookings/day";
import { BookingFormDialog } from "@/components/reservations/day/BookingFormDialog";
import { BookingSheet } from "@/components/reservations/day/BookingSheet";
import { useBookingActions } from "@/components/reservations/day/useBookingActions";
import { usePlanRoom } from "@/components/reservations/day/usePlanRoom";
import { bookingStatusClassName, bookingStatusLabel } from "@/components/reservations/bookingStatus";
import type { DayBooking } from "@/services/bookingDayService";
import { GuaranteesToProcessCard } from "@/components/reservations/GuaranteesToProcessCard";
import { GuaranteeListBadge } from "@/components/reservations/GuaranteeListBadge";
import { bookingSourceClassName, bookingSourceLabel } from "@/components/reservations/bookingSourceLabels";
import {
  listBookings,
  type BookingListItemApi,
  type ReservationListFilters,
} from "@/services/reservationsService";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "pending", label: "En attente" },
  { value: "confirmed", label: "Confirmée" },
  { value: "seated", label: "Installée" },
  { value: "denied", label: "Refusée" },
  { value: "cancelled", label: "Annulée" },
  { value: "no_show", label: "Absent" },
  { value: "awaiting_guarantee", label: "Carte en attente" },
];

const SOURCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "all", label: "Toutes" },
  { value: "staff", label: "Staff" },
  { value: "web", label: "Web" },
  { value: "widget", label: "Widget" },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50];

const sourceLabel = bookingSourceLabel;
const sourceClassName = bookingSourceClassName;

// Dates de l'API : secondes Unix, dans la liste comme dans la fiche (0 = absente).
const formatReservationDate = (seconds: number | null | undefined): string =>
  seconds ? format(new Date(seconds * 1000), "dd MMM yyyy - HH:mm", { locale: fr }) : "-";

const getVisiblePages = (current: number, total: number): number[] => {
  const pages = new Set<number>([1, total, current, current - 1, current + 1]);
  return [...pages].filter((value) => value >= 1 && value <= total).sort((a, b) => a - b);
};

const ReservationsListPage = () => {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // `?status=pending,confirmed` et `?party=4` (liens de l'assistant).
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(() => {
    const raw = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("status");
    return raw ? raw.split(",").filter((s) => STATUS_OPTIONS.some((o) => o.value === s)) : [];
  });
  const [source, setSource] = useState<string>("all");
  // Période de l'URL (?from=…&to=…), sinon aucune.
  const [dateFrom, setDateFrom] = useState(() => { const r = initialUrlDateRange(); return r ? toIsoDay(r.from) : ""; });
  const [dateTo, setDateTo] = useState(() => { const r = initialUrlDateRange(); return r ? toIsoDay(r.to) : ""; });
  useUrlDateRange((r) => { setDateFrom(toIsoDay(r.from)); setDateTo(toIsoDay(r.to)); setPage(1); });
  const [partySize, setPartySize] = useState(() => {
    const raw = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("party");
    return raw && /^\d{1,3}$/.test(raw) ? raw : "";
  });
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [form, setForm] = useState<{ booking: DayBooking; date: string; timezone: string } | null>(null);
  const room = usePlanRoom();
  const actions = useBookingActions();

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  const filters = useMemo<ReservationListFilters>(() => ({
    page,
    pageSize: limit,
    status: selectedStatuses.length > 0 ? selectedStatuses : undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    partySize: partySize ? Number(partySize) : undefined,
    search: debouncedSearch || undefined,
    source: source === "all" ? undefined : source,
    sortBy: "booking_date_from",
    sortDir: "desc",
  }), [dateFrom, dateTo, debouncedSearch, limit, page, partySize, selectedStatuses, source]);

  const listQuery = useQuery({
    queryKey: qk.reservations.list(filters),
    queryFn: () => listBookings(filters),
  });

  const rows = listQuery.data?.data ?? [];
  const metadata = listQuery.data?.metadata ?? {
    totalItems: 0,
    totalPages: 1,
    currentPage: 1,
    limit,
  };

  const columns: ColumnConfig<BookingListItemApi>[] = [
    {
      key: "booking_number",
      label: "N°",
      sortable: true,
      width: "w-[120px]",
    },
    {
      key: "customer_name",
      label: "Client",
      sortable: true,
      render: (value: string, row) => (
        <div>
          <p className="font-medium">{value || "-"}</p>
          <p className="text-xs text-muted-foreground">{row.customer_tel || "-"}</p>
        </div>
      ),
    },
    {
      key: "booking_date_from",
      label: "Date / heure",
      sortable: true,
      render: (value: number) => formatReservationDate(value),
      width: "w-[200px]",
    },
    {
      key: "party_size",
      label: "Couverts",
      sortable: true,
      align: "right",
      width: "w-[120px]",
    },
    {
      key: "status",
      label: "Statut",
      sortable: true,
      width: "w-[180px]",
      // Pastille d'empreinte sous le statut, seulement quand il y en a une :
      // sans empreinte activée, la colonne reste telle quelle.
      render: (value: string, row: BookingListItemApi) => (
        <div className="flex flex-wrap items-center gap-1">
          <Badge className={bookingStatusClassName(value)}>{bookingStatusLabel(value)}</Badge>
          <GuaranteeListBadge status={row.guarantee_status} />
          {row.needs_placement && (
            <Badge className="whitespace-nowrap border-transparent bg-orange-100 text-orange-800" title="Aucune table libre : attribuez-lui une table">
              À placer
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "source",
      label: "Source",
      sortable: true,
      width: "w-[120px]",
      render: (value: string) => (
        <Badge className={sourceClassName(value)}>{sourceLabel(value)}</Badge>
      ),
    },
    {
      key: "assigned_tables",
      label: "Tables",
      render: (value: string[]) => (value.length > 0 ? value.join(", ") : "-"),
    },
  ];

  const totalPages = Math.max(1, metadata.totalPages);
  const currentPage = metadata.currentPage;
  const visiblePages = getVisiblePages(currentPage, totalPages);
  const displayStart = rows.length === 0 ? 0 : (currentPage - 1) * metadata.limit + 1;
  const displayEnd = rows.length === 0 ? 0 : displayStart + rows.length - 1;

  const toggleStatus = (statusValue: string, checked: boolean) => {
    setPage(1);
    setSelectedStatuses((previous) => {
      if (checked) {
        return previous.includes(statusValue) ? previous : [...previous, statusValue];
      }
      return previous.filter((value) => value !== statusValue);
    });
  };

  const resetFilters = () => {
    setSelectedStatuses([]);
    setSource("all");
    setDateFrom("");
    setDateTo("");
    setPartySize("");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const openDetails = (row: BookingListItemApi) => {
    setSelectedBookingId(row.booking_id);
  };

  const openDetailsById = (bookingId: string) => {
    setSelectedBookingId(bookingId);
  };

  return (
    <DashboardLayout>
      <PageContainer
        header={
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-3xl font-bold text-foreground">Liste complète des réservations</h1>
            <p className="text-sm text-muted-foreground">
              {metadata.totalItems} réservation{metadata.totalItems > 1 ? "s" : ""}
            </p>
          </div>
        }
      >
        <div className="space-y-6">
          <GuaranteesToProcessCard onOpen={openDetailsById} />
          <div className="grid gap-3 rounded-lg border border-border bg-card p-4 md:grid-cols-2 xl:grid-cols-6">
            <div className="relative xl:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Recherche (nom ou téléphone)"
                className="pl-9"
              />
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="justify-between">
                  <span className="truncate">
                    {selectedStatuses.length > 0 ? `${selectedStatuses.length} statut(s)` : "Statuts"}
                  </span>
                  <SlidersHorizontal className="ml-2 h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64">
                <div className="space-y-2">
                  {STATUS_OPTIONS.map((status) => (
                    <label key={status.value} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedStatuses.includes(status.value)}
                        onCheckedChange={(checked) => toggleStatus(status.value, checked === true)}
                      />
                      <span>{status.label}</span>
                    </label>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <Select value={source} onValueChange={(value) => { setSource(value); setPage(1); }}>
              <SelectTrigger>
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              type="date"
              value={dateFrom}
              onChange={(event) => { setDateFrom(event.target.value); setPage(1); }}
              aria-label="Date de début"
            />

            <Input
              type="date"
              value={dateTo}
              onChange={(event) => { setDateTo(event.target.value); setPage(1); }}
              aria-label="Date de fin"
            />

            <div className="flex items-center gap-2 xl:col-span-6">
              <div className="w-40">
                <Input
                  type="number"
                  min={1}
                  value={partySize}
                  placeholder="Taille groupe"
                  onChange={(event) => { setPartySize(event.target.value); setPage(1); }}
                />
              </div>
              <Button variant="ghost" onClick={resetFilters}>Réinitialiser</Button>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-border bg-card">
            {listQuery.isLoading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4, 5].map((index) => (
                  <Skeleton key={index} className="h-12" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <CalendarClock className="mb-4 h-12 w-12" />
                <p>Aucune réservation trouvée</p>
              </div>
            ) : (
              <div className="p-0">
                <ExpandableDataTable<BookingListItemApi>
                  columns={columns}
                  data={rows}
                  initialSortBy="booking_date_from"
                  initialSortDir="desc"
                  onRowClick={openDetails}
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Affichage {displayStart} à {displayEnd} sur {metadata.totalItems}
            </p>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Par page</Label>
                <Select
                  value={String(limit)}
                  onValueChange={(value) => {
                    setLimit(Number(value));
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <Button
                variant="outline"
                size="icon"
                disabled={currentPage <= 1 || listQuery.isFetching}
                onClick={() => setPage((previous) => Math.max(1, previous - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <div className="flex items-center gap-1">
                {visiblePages.map((value) => (
                  <Button
                    key={value}
                    variant={value === currentPage ? "default" : "outline"}
                    size="sm"
                    onClick={() => setPage(value)}
                  >
                    {value}
                  </Button>
                ))}
              </div>

              <Button
                variant="outline"
                size="icon"
                disabled={currentPage >= totalPages || listQuery.isFetching}
                onClick={() => setPage((previous) => Math.min(totalPages, previous + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </PageContainer>

      <BookingSheet
        bookingId={selectedBookingId}
        room={room}
        actions={actions}
        onClose={() => setSelectedBookingId(null)}
        onEdit={(booking, timezone) =>
          setForm({ booking, timezone, date: wallClock(booking.booking_date_from, timezone).date })
        }
      />
      {form && (
        <BookingFormDialog
          seed={form}
          timezone={form.timezone}
          room={room}
          onClose={() => setForm(null)}
          onSaved={() => undefined}
        />
      )}
      {actions.dialogs}
    </DashboardLayout>
  );
};

export default ReservationsListPage;
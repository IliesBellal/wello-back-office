/**
 * Centralized React Query key factory.
 *
 * Keys are structured as arrays for granular invalidation.
 * Usage:  queryClient.invalidateQueries({ queryKey: qk.users.list() })
 *         queryClient.invalidateQueries({ queryKey: qk.planning.employees.all })
 */

import type { MerchantUserListFilters } from "@/types/adminUsers";
import type { EmployeeListFilters, PlanningLeaveRequestFilters, PlanningShiftSwapRequestFilters } from "@/types/planning";

export const qk = {
  // ─── Menu – Taux de TVA ───────────────────────────────────
  // Référentiel global (`GET /pos/tva_rates`), stable et partagé : c'est la
  // seule lecture du menu passée sur react-query, le reste vit encore dans
  // useMenuData.
  menuTvaRates: {
    all: ["menu", "tva-rates"] as const,
  },

  // ─── Franchises ───────────────────────────────────────────
  // Rattachées à l'utilisateur, pas à l'établissement sélectionné.
  franchises: {
    all: ["franchises"] as const,
    lists: ["franchises", "list"] as const,
    list: (userId: string) => ["franchises", "list", userId] as const,
    detail: (franchiseId: string) => ["franchises", "detail", franchiseId] as const,
    candidates: (franchiseId: string) => ["franchises", "candidates", franchiseId] as const,
    members: (franchiseId: string) => ["franchises", "members", franchiseId] as const,
    stats: (franchiseId: string, from: string, to: string) => ["franchises", "stats", franchiseId, from, to] as const,
  },

  // ─── Users ────────────────────────────────────────────────
  users: {
    all: ["users"] as const,
    list: (filters?: MerchantUserListFilters) => ["users", "list", filters ?? {}] as const,
    detail: (id: string) => ["users", "detail", id] as const,
    rights: (id: string) => ["users", "rights", id] as const,
    member: (id: string) => ["users", "member", id] as const,
    linkableSearch: (search: string) => ["users", "linkable-search", search] as const,
  },

  // Rattachement Google du compte connecté (GET /v1/auth/google/link).
  googleLink: {
    all: ["auth", "google-link"] as const,
  },

  // ─── Planning – Settings ──────────────────────────────────
  planningSettings: {
    all: ["planning", "settings"] as const,
  },

  // ─── Planning – Positions ─────────────────────────────────
  planningPositions: {
    all: ["planning", "positions"] as const,
    detail: (id: string) => ["planning", "positions", id] as const,
  },

  // ─── Planning – Shift Templates ───────────────────────────
  planningShiftTemplates: {
    all: ["planning", "shift-templates"] as const,
    detail: (id: string) => ["planning", "shift-templates", id] as const,
  },

  // ─── Planning – Week Templates ────────────────────────────
  // Modèles de SEMAINE (à ne pas confondre avec `planningShiftTemplates`
  // — modèles de SHIFT unitaire). Voir `src/services/weekTemplateService.ts`.
  planningWeekTemplates: {
    all: ["planning", "week-templates"] as const,
    detail: (id: string) => ["planning", "week-templates", id] as const,
  },

  // ─── Planning – Weeks ─────────────────────────────────────
  planningWeeks: {
    all: ["planning", "weeks"] as const,
    detail: (id: string) => ["planning", "weeks", id] as const,
    shifts: (weekId: string) => ["planning", "weeks", weekId, "shifts"] as const,
  },

  // ─── Planning – Shifts ────────────────────────────────────
  planningShifts: {
    detail: (id: string) => ["planning", "shifts", id] as const,
    range: (from: string, to: string) => ["planning", "shifts", "range", from, to] as const,
  },

    // ─── POS Holidays ─────────────────────────────────────────
  planningHolidays: {
    all: ["planning", "holidays"] as const,
    range: (from: string, to: string) => ["planning", "holidays", from, to] as const,
  },

  // ─── Planning – Day Comments ──────────────────────────────
  planningDayComments: {
    all: ["planning", "day-comments"] as const,
    range: (from: string, to: string) => ["planning", "day-comments", from, to] as const,
  },

  planningMyTeamWeek: (weekStart: string) => ["planning", "me", "team-week", weekStart] as const,

  // ─── Planning – Employees ─────────────────────────────────
  planningEmployees: {
    all: ["planning", "employees"] as const,
    list: (filters?: EmployeeListFilters) => ["planning", "employees", "list", filters ?? {}] as const,
    detail: (id: string) => ["planning", "employees", id] as const,
    documents: (employeeId: string) => ["planning", "employees", employeeId, "documents"] as const,
    timeEntries: (employeeId: string) => ["planning", "employees", employeeId, "time-entries"] as const,
    currentTimeEntry: (employeeId: string) => ["planning", "employees", employeeId, "time-entries", "current"] as const,
  },

  // ─── Planning – Leave Requests ────────────────────────────
  planningLeave: {
    all: ["planning", "leave-requests"] as const,
    list: (filters?: PlanningLeaveRequestFilters) => ["planning", "leave-requests", "list", filters ?? {}] as const,
    detail: (id: string) => ["planning", "leave-requests", id] as const,
  },

  // ─── Planning – Shift Swap Requests ──────────────────────
  planningSwaps: {
    all: ["planning", "shift-swap-requests"] as const,
    list: (filters?: PlanningShiftSwapRequestFilters) => ["planning", "shift-swap-requests", "list", filters ?? {}] as const,
    detail: (id: string) => ["planning", "shift-swap-requests", id] as const,
  },

  // ─── Planning – References ────────────────────────────────
  planningRefs: {
    contractTypes: ["planning", "refs", "contract-types"] as const,
    attendanceSources: ["planning", "refs", "attendance-sources"] as const,
    eventTypes: ["planning", "refs", "event-types"] as const,
  },

  // ─── Printers ─────────────────────────────────────────────
  printers: {
    all: ["printers"] as const,
    detail: (id: string) => ["printers", "detail", id] as const,
  },

  // ─── Production Profiles ──────────────────────────────────
  productionProfiles: {
    all: ["production-profiles"] as const,
    detail: (id: string) => ["production-profiles", "detail", id] as const,
  },

  // ─── Menu – Products (read-only) ──────────────────────────
  // Second menu read migrated to react-query, alongside menuTvaRates: the
  // production-profiles matrix dialog needs the full product catalog but not
  // units/components/attributes/tags, so it wraps menuService.getProducts()
  // directly instead of pulling in the whole useMenuData hook.
  menuProducts: {
    all: ["menu", "products"] as const,
  },
  // Catégories de caisse (menuService.getMenuData) : la relecture de l'import
  // par photo les propose comme catégories cibles.
  menuCategories: {
    all: ["menu", "categories"] as const,
  },

  // ─── Kiosks ───────────────────────────────────────────────
  kiosks: {
    all: ["kiosks"] as const,
    detail: (id: string) => ["kiosks", "detail", id] as const,
    enrollmentCodes: ["kiosks", "enrollment-codes"] as const,
    settings: ["kiosks", "settings"] as const,
    marketingMedia: ["kiosks", "marketing-media"] as const,
  },

  // ─── CDS (écrans d'affichage client) ──────────────────────
  // Les paramètres et les médias sont scopés PAR ÉCRAN (décision D2) : leurs
  // clés portent donc le displayId, contrairement à qk.kiosks.settings qui
  // est global au merchant.
  cds: {
    all: ["cds"] as const,
    displays: ["cds", "displays"] as const,
    detail: (displayId: string) => ["cds", "displays", displayId] as const,
    enrollmentCodes: ["cds", "enrollment-codes"] as const,
    settings: (displayId: string) => ["cds", "displays", displayId, "settings"] as const,
    media: (displayId: string) => ["cds", "displays", displayId, "media"] as const,
  },

  // ─── RBAC – Roles ───────────────────────────────────────
  roles: {
    all: ["roles"] as const,
    list: () => ["roles", "list"] as const,
    detail: (id: string) => ["roles", "detail", id] as const,
    members: (id: string) => ["roles", "detail", id, "members"] as const,
  },
  permissionsCatalog: ["permissions", "catalog"] as const,
  // Keyed per user+merchant (not a bare constant) so switching accounts or
  // merchants naturally gets a fresh cache entry — no manual invalidation
  // needed on login/logout/merchant-switch.
  myPermissions: (userId: string, merchantId: string) => ["me", "permissions", userId, merchantId] as const,

  // ─── LOT B – Billing & Subscription ──────────────────────
  billing: {
    activationStatus: ["billing", "activation-status"] as const,
  },
  subscriptions: {
    current: ["subscriptions", "current"] as const,
    preview: (add: string[], remove: string[]) =>
      ["subscriptions", "preview", [...add].sort(), [...remove].sort()] as const,
  },

  // ─── Reservations / Bookings ────────────────────────────
  reservations: {
    all: ["reservations"] as const,
    list: (filters?: Record<string, unknown>) => ["reservations", "list", filters ?? {}] as const,
    day: (date: string) => ["reservations", "day", date] as const,
    calendar: (from: string, to: string) => ["reservations", "calendar", from, to] as const,
    pending: ["reservations", "pending"] as const,
    waitlist: ["reservations", "waitlist"] as const,
    detail: (bookingId: string) => ["reservations", "detail", bookingId] as const,
    // Sous la fiche : rafraîchi avec elle après chaque action.
    history: (bookingId: string) => ["reservations", "detail", bookingId, "history"] as const,
    settings: ["reservations", "settings"] as const,
    durationRules: ["reservations", "duration-rules"] as const,
    hours: ["reservations", "hours"] as const,
    deletionReasons: ["reservations", "deletion-reasons"] as const,
    availability: (date: string) => ["reservations", "availability", date] as const,
    widget: ["reservations", "widget"] as const,
    tablePriority: ["reservations", "table-priority"] as const,
    closures: ["reservations", "closures"] as const,
  },

  // ─── Customers ──────────────────────────────────────────
  customers: {
    blockReasons: ["customers", "block-reasons"] as const,
  },
} as const;

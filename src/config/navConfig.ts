import { SVGProps } from 'react';
import type { AuthData, ModuleCapability } from '@/types/auth';
import { hasModuleAccess } from '@/lib/moduleAccess';
import { checkPermission } from '@/lib/permissions';
import {
  LayoutDashboard,
  ShoppingCart,
  LayoutGrid,
  Users,
  Wallet,
  TrendingUp,
  UtensilsCrossed,
  Package,
  Settings,
  Store,
  Cog,
  BarChart3,
  Clock,
  DollarSign,
  Boxes,
  Folder,
  Tag,
  Link2,
  Gift,
  Receipt,
  Percent,
  LineChart,
  History,
  ArrowLeftRight,
  ShieldCheck,
  ClipboardList,
  AppWindow,
  Home,
  ShoppingBag,
  UsersRound,
  CalendarCheck,

  CalendarDays,
  Printer,
  ChefHat,
  MonitorSmartphone,
  Tv,
  Tablet,
  Settings2,
  KeyRound,
  Fingerprint,
  CreditCard,
  Archive,
  FileSignature,
  Calculator,
  Network,
  Globe,
} from 'lucide-react';

export type IconComponent = React.ComponentType<SVGProps<SVGSVGElement>>;

/**
 * Visibilité qui dépend d'une donnée chargée par le menu, pas de authData :
 * l'entrée Franchise suit GET /franchises (franchises gérées ou droit d'en
 * créer), indépendante de l'établissement sélectionné.
 */
export interface NavVisibilityContext {
  showFranchise?: boolean;
}

export interface NavChild {
  id: string;
  title: string;
  icon: IconComponent;
  href: string;
  /** Actif seulement sur cette route exacte, pas sur ses sous-routes. */
  end?: boolean;
  badge?: number;
  requiredModule?: ModuleCapability;
  visibilityCheck?: (authData: AuthData | null | undefined, context?: NavVisibilityContext) => boolean;
}

export interface NavItem {
  id: string;
  title: string;
  icon: IconComponent;
  href?: string | null;
  children?: NavChild[];
  badge?: number;
  requiredModule?: ModuleCapability;
  visibilityCheck?: (authData: AuthData | null | undefined, context?: NavVisibilityContext) => boolean;
  // For BottomNav: mark primary items that should appear in mobile bottom navigation
  primaryNav?: boolean;
}

/**
 * Centralized Navigation Configuration
 * 
 * Single source of truth for all navigation:
 * - Desktop Sidebar (expanded & collapsed modes)
 * - Mobile Sidebar
 * - Bottom Navigation (mobile)
 * 
 * Items marked with primaryNav=true appear in the BottomNav
 * 
 * Structure:
 * - title: Display label
 * - icon: Lucide icon component
 * - href: Route path (optional if has children)
 * - children: Submenu items (optional)
 * - primaryNav: Show in mobile bottom nav (optional)
 */
export const NAV_ITEMS: NavItem[] = [
  // ═══ MAIN ═══
  {
    id: 'home',
    title: 'Accueil',
    icon: Home,
    href: '/',
    primaryNav: true,
  },

  // ═══ DASHBOARD ═══
  {
    id: 'dashboard',
    title: 'Tableau de bord',
    icon: LayoutDashboard,
    children: [
      {
        id: 'dashboard-analysis',
        title: 'Analyse',
        icon: LineChart,
        href: '/dashboard/analysis',
        // RBAC lot 10 : matches DashboardAnalysis.tsx's self-gate.
        visibilityCheck: (authData) => checkPermission(authData, 'pos.analytics'),
      },
      {
        id: 'dashboard-order-history',
        title: 'Historique des commandes',
        icon: History,
        href: '/dashboard/order-history',
      },
    ],
  },

  // ═══ MENU MANAGEMENT ═══
  {
    id: 'menu',
    title: 'Menu',
    icon: UtensilsCrossed,
    visibilityCheck: (authData) => checkPermission(authData, 'catalog.manage'),
    children: [
      {
        id: 'products',
        title: 'Produits',
        icon: Package,
        href: '/menu/products',
      },
      {
        id: 'categories',
        title: 'Catégories caisse',
        icon: Folder,
        href: '/menu/categories',
      },
      {
        id: 'tags',
        title: 'Tags',
        icon: Tag,
        href: '/menu/tags',
      },
      {
        id: 'ingredients',
        title: 'Ingrédients',
        icon: Boxes,
        href: '/menu/components',
      },
      {
        id: 'ingredient-categories',
        title: "Catégories d'ingrédients",
        icon: Folder,
        href: '/menu/components/categories',
      },
      {
        id: 'price-grid',
        title: 'Grille de prix',
        icon: DollarSign,
        href: '/menu/price-grid',
      },
      {
        id: 'modifiers',
        title: 'Options & Suppléments',
        icon: Cog,
        href: '/menu/attributes',
      },
      {
        id: 'promotions',
        title: 'Promotions & Disponibilités',
        icon: TrendingUp,
        href: '/menu/promotions',
      },
    ],
    primaryNav: true,
  },

  // ═══ LOCATIONS & RESERVATIONS ═══
  {
    id: 'floor-plan',
    title: 'Plan de salle',
    icon: LayoutGrid,
    href: '/locations',
    // RBAC lot 10 : matches Locations.tsx's self-gate.
    visibilityCheck: (authData) => checkPermission(authData, 'seating_plan.manage'),
  },

  {
    id: 'reservations',
    title: 'Réservations',
    icon: LayoutGrid,
    requiredModule: 'bookings',
    children: [
      {
        id: 'reservations-day',
        title: 'Journée',
        icon: CalendarCheck,
        href: '/reservations/day',
        requiredModule: 'bookings',
      },
      {
        id: 'reservations-calendar',
        title: 'Calendrier',
        icon: CalendarDays,
        href: '/reservations/calendar',
        requiredModule: 'bookings',
      },
      {
        id: 'reservations-list',
        title: 'Liste complète',
        icon: ClipboardList,
        href: '/reservations/list',
        requiredModule: 'bookings',
      },
      {
        id: 'reservations-settings',
        title: 'Paramètres',
        icon: Settings,
        href: '/reservations/settings',
        requiredModule: 'bookings',
        // RBAC lot 10 : matches reservations/Settings.tsx's self-gate. Only
        // the settings sub-item — the reservations list stays open to
        // anyone with the bookings module, unaffected by this permission.
        visibilityCheck: (authData) => checkPermission(authData, 'bookings.manage'),
      },
      {
        // Réservation lot F : widget pour le site du restaurant
        id: 'reservations-widget',
        title: 'Widget',
        icon: AppWindow,
        href: '/reservations/widget',
        requiredModule: 'bookings',
        visibilityCheck: (authData) => checkPermission(authData, 'bookings.manage'),
      },
    ],
  },

  // ═══ CUSTOMERS ═══
  {
    id: 'customers',
    title: 'Clients',
    icon: Users,
    visibilityCheck: (authData) => checkPermission(authData, 'customers.manage'),
    children: [
      {
        id: 'customers-list',
        title: 'Liste clients',
        icon: Users,
        href: '/customers/list',
      },
      {
        id: 'loyalty-programs',
        title: 'Fidélité',
        icon: Gift,
        href: '/customers/loyalty-programs',
      },
      {
        id: 'customer-accounts',
        title: 'Comptes clients',
        icon: Wallet,
        href: '/customers/accounts',
      },
    ],
  },

  // ═══ TEAM ═══
  {
    id: 'equipe',
    title: 'Équipe',
    icon: UsersRound,
    primaryNav: true,
    children: [
      {
        id: 'equipiers',
        title: 'Équipiers',
        icon: Users,
        href: '/equipe/equipiers',
        // Matches EquipePage.tsx's own self-gate (canManageUsers = staff.manage).
        visibilityCheck: (authData) => checkPermission(authData, 'staff.manage'),
      },
      {
        id: 'planning',
        title: 'Planning',
        icon: CalendarDays,
        href: '/equipe/planning',
        // Matches PlanningPage.tsx's self-gate (canManagePlannings = staff.schedule.manage).
        // requiredModule (RBAC lot 10) : capabilities.modules.planning was
        // computed by the backend (HasPlanningAccess() && PlanningEnabled)
        // but never consumed by any nav item — wiring it here so the
        // planning editor actually respects the establishment's subscription.
        requiredModule: 'planning',
        visibilityCheck: (authData) => checkPermission(authData, 'staff.schedule.manage'),
      },
      {
        id: 'my-planning',
        title: 'Mon planning',
        icon: CalendarDays,
        href: '/equipe/mon-planning',
        // RBAC lot 10 : read-only view of the published team week, for
        // anyone without staff.schedule.manage (and for managers who want a
        // quick personal view too — visible to everyone, no RBAC gate).
        requiredModule: 'planning',
      },
      {
        id: 'pointages',
        title: 'Pointages',
        icon: Clock,
        href: '/equipe/pointages',
        // Matches Pointages.tsx's self-gate.
        visibilityCheck: (authData) => checkPermission(authData, 'staff.schedule.manage'),
      },
      {
        id: 'conges-echanges',
        title: 'Congés & échanges',
        icon: ArrowLeftRight,
        href: '/equipe/conges-echanges',
        // Matches CongesEchanges.tsx's self-gate.
        visibilityCheck: (authData) => checkPermission(authData, 'staff.schedule.manage'),
      },
      {
        id: 'equipe-parametres',
        title: 'Paramètres',
        icon: Settings,
        href: '/equipe/parametres',
        // Matches EquipeSettings.tsx's self-gate: "manage_settings (à défaut manage_plannings)".
        visibilityCheck: (authData) =>
          checkPermission(authData, 'settings.manage') || checkPermission(authData, 'staff.schedule.manage'),
      },
      {
        id: 'roles',
        title: 'Rôles',
        icon: KeyRound,
        href: '/equipe/roles',
        // Matches RolesPage.tsx's self-gate (canManageUsers = staff.manage).
        visibilityCheck: (authData) => checkPermission(authData, 'staff.manage'),
      },
    ],
  },

  // ═══ STOCKS ═══
  {
    id: 'stocks',
    title: 'Stocks',
    icon: Boxes,
    href: '/stocks',
    requiredModule: 'stock',
    visibilityCheck: (authData) => checkPermission(authData, 'inventory.manage'),
  },
  // ═══ ACCOUNTING ═══
  {
    id: 'accounting',
    title: 'Comptabilité',
    icon: Receipt,
    primaryNav: true,
    visibilityCheck: (authData) =>
      checkPermission(authData, 'reports.financial.read') || checkPermission(authData, 'reports.sales.read'),
    children: [
      {
        id: 'cash-registers-history',
        title: 'Registres de caisse',
        icon: Wallet,
        href: '/accounting/registers',
      },
      {
        id: 'vat-declaration',
        title: 'Déclaration de TVA',
        icon: Percent,
        href: '/accounting/vat',
      },
      {
        id: 'financial-report',
        title: 'Rapports financiers',
        icon: BarChart3,
        href: '/accounting/report',
      },
      {
        id: 'fiscal-archives',
        title: 'Archives fiscales',
        icon: Archive,
        href: '/accounting/fiscal-archives',
        // Matches the route guard and the API (/accounting/* : reports.financial.read).
        visibilityCheck: (authData) => checkPermission(authData, 'reports.financial.read'),
      },
      {
        id: 'attestation',
        title: 'Attestation de conformité',
        icon: FileSignature,
        href: '/accounting/attestation',
        // Consultation : reports.financial.read ; la génération exige aussi
        // settings.manage côté API.
        visibilityCheck: (authData) => checkPermission(authData, 'reports.financial.read'),
      },
    ],
  },

  // ═══ INTEGRATIONS ═══
  {
    id: 'channels',
    title: 'Canaux et Plateformes',
    icon: Link2,
    // RBAC lot 10 : matches IntegrationsOverview.tsx's self-gate. The
    // parent check alone isn't enough — getVisibleNavItems filters each
    // child independently, so every child below repeats it.
    visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
    children: [
      {
        id: 'integrations-overview',
        title: 'Vue d\'ensemble',
        icon: LayoutGrid,
        href: '/integrations/overview',
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
      {
        id: 'market-categories',
        title: 'Catégories vitrine',
        icon: Folder,
        href: '/menu/market-categories',
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
      {
        id: 'scannorder',
        title: 'ScanNOrder',
        icon: Store,
        href: '/integrations/scannorder',
        requiredModule: 'scannorder',
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
      {
        id: 'uber-eats',
        title: 'Uber Eats',
        icon: Store,
        href: '/integrations/uber-eats',
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
      {
        id: 'deliveroo',
        title: 'Deliveroo',
        icon: Store,
        href: '/integrations/deliveroo',
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
      {
        id: 'accounting-sync',
        title: 'Comptabilité',
        icon: Calculator,
        href: '/integrations/accounting',
        // Même droit que l'API (/accounting-integrations : platforms.manage).
        visibilityCheck: (authData) => checkPermission(authData, 'platforms.manage'),
      },
    ],
  },

  // ═══ FRANCHISE ═══
  {
    id: 'franchise',
    title: 'Franchise',
    icon: Network,
    visibilityCheck: (_authData, context) => context?.showFranchise === true,
    // Statistiques à part de la page Analyse : périmètre et droits de la
    // franchise, pas ceux des établissements (ib-welloresto-api docs/franchises.md, D24).
    children: [
      { id: 'franchise-manage', title: 'Gestion', icon: Settings2, href: '/franchise', end: true },
      { id: 'franchise-hub', title: 'Hub', icon: Globe, href: '/franchise/hub' },
      { id: 'franchise-stats', title: 'Statistiques', icon: BarChart3, href: '/franchise/statistiques' },
    ],
  },

  // ═══ HYGIENE & SAFETY (HACCP) ═══
  {
    id: 'haccp',
    title: 'HACCP',
    icon: ShieldCheck,
    requiredModule: 'haccp',
    primaryNav: true,
    children: [
      {
        id: 'haccp-activity',
        title: 'Activité',
        icon: ClipboardList,
        href: '/haccp/activity',
        requiredModule: 'haccp',
        // RBAC lot 9 (§6 debt): gated client-side on haccp.manage like its
        // sibling below, so the whole "HACCP" parent disappears for a role
        // with none of the section's permissions (getVisibleNavItems hides
        // a parent once it has zero visible children) rather than leaving
        // one sub-item always reachable. Server-side, POST/GET
        // /haccp/traceability stay deliberately free for every kitchen
        // staff member (docs/decisions.md, 2026-08-27) — this is a
        // back-office menu-visibility decision only, not a route guard;
        // the Flutter/POS traceability entry point is untouched.
        visibilityCheck: (authData) => checkPermission(authData, 'haccp.manage'),
      },
      {
        id: 'haccp-settings',
        title: 'Paramètres',
        icon: Settings,
        href: '/haccp/settings',
        requiredModule: 'haccp',
        visibilityCheck: (authData) => checkPermission(authData, 'haccp.manage'),
      },
    ],
  },

  // ═══ KIOSK ═══
  {
    id: 'kiosk',
    title: 'Bornes de commande',
    icon: MonitorSmartphone,
    // RBAC lot 10 : matches KiosksPage.tsx/KioskSettingsPage.tsx's self-gate.
    // requiredModule: 'kiosks' wires the establishment's subscription flag
    // (capabilities.modules.kiosks, sent by the login response but never
    // consumed by any nav item until now) alongside the RBAC permission —
    // same AND pattern as Stocks (requiredModule: 'stock' + inventory.manage).
    requiredModule: 'kiosks',
    visibilityCheck: (authData) => checkPermission(authData, 'kiosk.manage'),
    children: [
      {
        id: 'kiosk-devices',
        title: 'Mes bornes',
        icon: Tablet,
        href: '/kiosk/devices',
        requiredModule: 'kiosks',
        visibilityCheck: (authData) => checkPermission(authData, 'kiosk.manage'),
      },
      {
        id: 'kiosk-settings',
        title: 'Paramètres',
        icon: Settings2,
        href: '/kiosk/settings',
        requiredModule: 'kiosks',
        visibilityCheck: (authData) => checkPermission(authData, 'kiosk.manage'),
      },
    ],
  },

  // ═══ AFFICHAGE CLIENT (CDS) ═══
  // Une seule entree, sans enfant : les parametres sont PAR ECRAN (decision
  // D2), on y entre depuis la ligne de l'ecran concerne. Une page
  // "Parametres" globale, comme celle du Kiosk, n'aurait rien a afficher sans
  // d'abord demander de quel ecran on parle.
  //
  // Pas de requiredModule non plus : l'ecran est gratuit (decision D4), il
  // n'est adosse a aucun flag d'abonnement. Seule la permission garde
  // l'entree.
  {
    id: 'cds',
    title: 'Affichage client',
    icon: Tv,
    href: '/cds/displays',
    visibilityCheck: (authData) => checkPermission(authData, 'cds.manage'),
  },

  // ═══ SETTINGS & ADMINISTRATION ═══
  {
    id: 'settings',
    title: 'Paramètres',
    icon: Settings,
    children: [
      {
        id: 'establishment',
        title: 'Établissement',
        icon: Store,
        href: '/settings/establishment',
        visibilityCheck: (authData) => checkPermission(authData, 'settings.manage'),
      },
      {
        id: 'printers',
        title: 'Imprimantes',
        icon: Printer,
        href: '/settings/printers',
        visibilityCheck: (authData) => checkPermission(authData, 'settings.manage'),
      },
      {
        id: 'production-profiles',
        title: 'Profils de production',
        icon: ChefHat,
        href: '/settings/production-profiles',
        visibilityCheck: (authData) => checkPermission(authData, 'settings.manage'),
      },
      {
        id: 'profile',
        title: 'Mon Profil',
        icon: Users,
        href: '/settings/profile',
      },
      {
        id: 'my-permissions',
        title: 'Mes droits',
        icon: Fingerprint,
        href: '/settings/my-permissions',
      },
      {
        id: 'subscription',
        title: 'Abonnement & facturation',
        icon: CreditCard,
        href: '/settings/subscription',
        // LOT B chantier 3c — matches SubscriptionManagement.tsx's self-gate.
        visibilityCheck: (authData) => checkPermission(authData, 'settings.manage'),
      },
    ],
  },
];

/**
 * Filter navigation items based on module access.
 */
export const getVisibleNavItems = (
  authData: AuthData | null | undefined,
  context?: NavVisibilityContext,
): NavItem[] => {
  return NAV_ITEMS.reduce<NavItem[]>((items, item) => {
    if (!hasModuleAccess(authData, item.requiredModule)) {
      return items;
    }

    if (item.visibilityCheck && !item.visibilityCheck(authData, context)) {
      return items;
    }

    if (!item.children) {
      items.push(item);
      return items;
    }

    const visibleChildren = item.children.filter((child) => {
      if (!hasModuleAccess(authData, child.requiredModule)) {
        return false;
      }

      if (child.visibilityCheck && !child.visibilityCheck(authData, context)) {
        return false;
      }

      return true;
    });

    if (visibleChildren.length === 0 && !item.href) {
      return items;
    }

    items.push({
      ...item,
      children: visibleChildren,
    });

    return items;
  }, []);
};

/**
 * Get primary navigation items for BottomNav
 * Returns only items marked with primaryNav: true
 */
export const getPrimaryNavItems = (authData: AuthData | null | undefined): NavItem[] => {
  return getVisibleNavItems(authData).filter(item => item.primaryNav);
};

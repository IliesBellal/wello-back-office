import { FieldConfig } from "@/types/settings";
import { RESTAURATION_ARCHETYPES } from "@/types/signupTunnel";

export const userProfileFields: FieldConfig[] = [
  { key: 'firstname', label: 'Prénom', type: 'text', group: 'profile', placeholder: 'Votre prénom' },
  { key: 'lastname', label: 'Nom', type: 'text', group: 'profile', placeholder: 'Votre nom' },
  { key: 'email', label: 'Email', type: 'email', group: 'profile', placeholder: 'votre@email.fr' },
  { key: 'phone', label: 'Téléphone', type: 'tel', group: 'profile', placeholder: '+33 6 12 34 56 78' },

];

export const establishmentInfoFields: FieldConfig[] = [
  { key: 'name', label: 'Nom de l\'établissement', type: 'text', group: 'info', placeholder: 'Nom du restaurant' },
  {
    key: 'establishment_type',
    label: 'Type d\'établissement',
    type: 'select',
    group: 'info',
    placeholder: 'Choisir un type',
    options: RESTAURATION_ARCHETYPES.map((a) => ({ value: a.code, label: a.label })),
    description: 'Choisi à l\'inscription. Le modifier ne change aucun réglage de votre caisse.',
  },
  { key: 'phone', label: 'Téléphone', type: 'tel', group: 'info', placeholder: '01 02 03 04 05' },
  {
    key: 'email',
    label: 'E-mail de l\'établissement',
    type: 'email',
    group: 'info',
    placeholder: 'contact@restaurant.fr',
    description: 'Reçoit les avis de virement de vos ventes en ligne et sur borne. Les relevés de versement, les factures et les rappels liés à votre abonnement sont envoyés à l\'administrateur le plus ancien de l\'établissement, ou à cette adresse s\'il n\'y en a pas. Chaque e-mail indique le nom, l\'adresse et l\'identifiant de l\'établissement concerné.',
  },
  { key: 'website', label: 'Site web', type: 'url', group: 'info', placeholder: 'https://www.restaurant.fr' },
  { key: 'siret', label: 'SIRET', type: 'text', group: 'info', placeholder: '123 456 789 00012', readOnly: true },

  { key: 'currency', label: 'Devise', type: 'select', group: 'info', options: [
    { value: 'EUR', label: '€ Euro' },
    //{ value: 'USD', label: '$ Dollar' },
    //{ value: 'GBP', label: '£ Livre' },
  ]},
];

export const establishmentTimingsFields: FieldConfig[] = [
  { key: 'wait_time_min', label: 'Temps d\'attente minimum (min)', type: 'number', group: 'timings', min: 0, max: 120 },
  { key: 'wait_time_max', label: 'Temps d\'attente maximum (min)', type: 'number', group: 'timings', min: 0, max: 120 },
];

export const establishmentOrderingFields: FieldConfig[] = [
  { key: 'concurrent_capacity', label: 'Chaines de production', type: 'number', group: 'ordering', min: 1, max: 200 },
  { key: 'disable_low_stock', label: 'Désactiver articles en rupture', type: 'switch', group: 'ordering' },
];

export const establishmentProductionDisplayFields: FieldConfig[] = [
  { key: 'production_display_mode', label: "Type d'affichage en production", type: 'select', group: 'ordering', options: [
    { value: 'CLASSIC', label: 'Classique' },
    { value: 'PRODUCT_FOCUS', label: 'Focus produit' },
  ]},
];

export const establishmentScanOrderFields: FieldConfig[] = [
  { key: 'active_delivery', label: 'Livraison activée', type: 'switch', group: 'scan_order' },
  { key: 'active_takeaway', label: 'À emporter activé', type: 'switch', group: 'scan_order' },
  { key: 'active_on_site', label: 'Sur place activé', type: 'switch', group: 'scan_order' },
  { key: 'auto_accept_delivery', label: 'Auto-accepter livraisons', type: 'switch', group: 'scan_order' },
  { key: 'auto_accept_takeaway', label: 'Auto-accepter à emporter', type: 'switch', group: 'scan_order' },
  { key: 'allow_scheduled', label: 'Autoriser commandes programmées', type: 'switch', group: 'scan_order' },
  { key: 'max_schedule_days', label: 'Jours de programmation max', type: 'number', group: 'scan_order', min: 1, max: 30 },
  { key: 'enable_rating', label: 'Activer les avis', type: 'switch', group: 'scan_order' },
  { key: 'course_delay_minutes', label: 'Suites sur place : envoi automatique après (minutes, 0 = réclamées depuis la caisse)', type: 'number', group: 'scan_order', min: 0, max: 240 },
  { key: 'auto_accept_table_printed', label: 'Commande à table : accepter d\'office les commandes des QR imprimés (sinon à accepter en caisse)', type: 'switch', group: 'scan_order' },
  { key: 'waiter_call_enabled', label: 'Commande à table : bouton « Appeler un serveur »', type: 'switch', group: 'scan_order' },
  { key: 'bill_request_enabled', label: 'Commande à table : bouton « Demander l\'addition »', type: 'switch', group: 'scan_order' },
];

export const establishmentSecurityFields: FieldConfig[] = [
  { key: 'pos_auto_lock_enabled', label: 'Verrouillage automatique de la caisse', type: 'switch', group: 'security' },
  { key: 'pos_auto_lock_delay_minutes', label: "Délai d'inactivité avant verrouillage (minutes)", type: 'number', group: 'security', min: 5, max: 240 },
];

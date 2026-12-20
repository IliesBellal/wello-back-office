import type { SalesChannel } from '@/types/promotions';

// Canaux de vente où une promotion peut s'appliquer (docs/promotions-canaux.md
// côté API). Absent ou vide = tous les canaux : toutes les promotions
// existantes gardent leur comportement.
export const SALES_CHANNELS: { value: SalesChannel; label: string }[] = [
  { value: 'POS', label: 'Caisse' },
  { value: 'KIOSK', label: 'Borne' },
  { value: 'SNO', label: 'ScanNOrder' },
];

const ALL_VALUES: SalesChannel[] = SALES_CHANNELS.map(c => c.value);

/** Canaux effectivement actifs : tous quand la liste est absente ou vide. */
export function effectiveChannels(channels?: SalesChannel[] | null): SalesChannel[] {
  return channels && channels.length > 0 ? channels : ALL_VALUES;
}

/** Une promotion est limitée dès qu'au moins un canal est exclu. */
export function isChannelRestricted(channels?: SalesChannel[] | null): boolean {
  return effectiveChannels(channels).length < ALL_VALUES.length;
}

/**
 * Liste après activation ou désactivation d'un canal, dans l'ordre canonique.
 * Au moins un canal reste actif : couper le dernier est ignoré (une promotion
 * sans canal ne s'appliquerait nulle part — pour cela, la désactiver).
 */
export function toggleChannel(
  channels: SalesChannel[] | null | undefined,
  channel: SalesChannel,
  enabled: boolean,
): SalesChannel[] {
  const current = effectiveChannels(channels);
  const next = enabled ? [...current, channel] : current.filter(c => c !== channel);
  const unique = ALL_VALUES.filter(c => next.includes(c));
  return unique.length === 0 ? current : unique;
}

/** Libellé des canaux d'une promotion limitée, ex. « Caisse · Borne » ; vide si elle s'applique partout. */
export function channelsLabel(channels?: SalesChannel[] | null): string {
  if (!isChannelRestricted(channels)) return '';
  const active = effectiveChannels(channels);
  return SALES_CHANNELS.filter(c => active.includes(c.value)).map(c => c.label).join(' · ');
}

import type { HaccpComponent, HaccpConservation } from '@/services/haccpService';
import { parseTemperatureInput, temperatureToInput } from '@/utils/temperatureInputUtils';

export const CONSERVATION_TYPE_OPTIONS = [
  { value: 'froid', label: 'Réfrigéré' },
  { value: 'congele', label: 'Congelé' },
  { value: 'sec', label: 'Sec' },
  { value: 'ambiant', label: 'Ambiant' },
];

export const MAX_CONSERVATION_DAYS = 3650;

/** Saisie en cours d'une ligne : du texte, pour autoriser les champs vides. */
export interface ConservationDraft {
  days: string;
  type: string;
  tempMin: string;
  tempMax: string;
}

export const toConservationDraft = (value: HaccpConservation): ConservationDraft => ({
  days: value.conservation_days === null ? '' : String(value.conservation_days),
  type: value.conservation_type,
  tempMin: temperatureToInput(value.storage_temp_min),
  tempMax: temperatureToInput(value.storage_temp_max),
});

/** Convertit la saisie, ou renvoie le message à afficher si elle est incohérente. */
export const parseConservationDraft = (
  draft: ConservationDraft
): { value: HaccpConservation; error?: undefined } | { value?: undefined; error: string } => {
  const days = draft.days === '' ? null : Number(draft.days);
  const min = parseTemperatureInput(draft.tempMin);
  const max = parseTemperatureInput(draft.tempMax);

  if (days !== null && (!Number.isInteger(days) || days < 0 || days > MAX_CONSERVATION_DAYS)) {
    return { error: 'Durée invalide' };
  }
  if ([min, max].some((temp) => temp !== null && Math.abs(temp) > 100)) {
    return { error: 'Température invalide' };
  }
  if (min !== null && max !== null && min > max) {
    return { error: 'Le minimum dépasse le maximum' };
  }
  return {
    value: {
      conservation_days: days,
      conservation_type: draft.type,
      storage_temp_min: min,
      storage_temp_max: max,
    },
  };
};

export const sameConservation = (a: HaccpConservation, b: HaccpConservation): boolean =>
  a.conservation_days === b.conservation_days &&
  a.conservation_type === b.conservation_type &&
  a.storage_temp_min === b.storage_temp_min &&
  a.storage_temp_max === b.storage_temp_max;

/** Sans durée, l'application ne peut pas calculer de DLC. */
export const isConservationIncomplete = (value: HaccpConservation): boolean =>
  value.conservation_days === null;

const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const filterHaccpComponents = (
  components: HaccpComponent[],
  { search, category, ids }: { search: string; category: string | null; ids: Set<string> | null }
): HaccpComponent[] => {
  const needle = normalize(search);
  return components.filter(
    (component) =>
      (!needle || normalize(component.name).includes(needle)) &&
      (!category || component.category === category) &&
      (!ids || ids.has(component.component_id))
  );
};

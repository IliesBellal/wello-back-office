import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import { DlcLabelRow } from './DlcLabelsTable';
import type { HaccpComponent } from '@/services/haccpService';
import {
  filterHaccpComponents,
  isConservationIncomplete,
  parseConservationDraft,
  sameConservation,
  toConservationDraft,
} from '@/utils/conservation';

const salmon: HaccpComponent = {
  component_id: '1',
  name: 'Saumon fumé',
  category: 'Poissons',
  conservation_days: 3,
  conservation_type: 'froid',
  storage_temp_min: -1.5,
  storage_temp_max: 4,
};
const fries: HaccpComponent = {
  ...salmon,
  component_id: '2',
  name: 'Frites',
  category: 'Surgelés',
  conservation_days: null,
  conservation_type: 'congele',
};

describe('saisie de la conservation', () => {
  it('relit exactement ce qui est enregistré', () => {
    const parsed = parseConservationDraft(toConservationDraft(salmon));
    expect(parsed.value && sameConservation(parsed.value, salmon)).toBe(true);
  });

  it('vider un champ efface la valeur, zéro reste zéro', () => {
    const empty = parseConservationDraft({ days: '', type: 'sec', tempMin: '', tempMax: '-' });
    expect(empty.value).toEqual({
      conservation_days: null,
      conservation_type: 'sec',
      storage_temp_min: null,
      storage_temp_max: null,
    });
    const zero = parseConservationDraft({ days: '0', type: 'sec', tempMin: '0', tempMax: '' });
    expect(zero.value?.conservation_days).toBe(0);
    expect(zero.value?.storage_temp_min).toBe(0);
  });

  it.each([
    [{ days: '9999', type: 'froid', tempMin: '', tempMax: '' }, 'Durée invalide'],
    [{ days: '3', type: 'froid', tempMin: '', tempMax: '400' }, 'Température invalide'],
    [{ days: '3', type: 'froid', tempMin: '5', tempMax: '2' }, 'Le minimum dépasse le maximum'],
  ])('refuse une saisie incohérente', (draft, message) => {
    expect(parseConservationDraft(draft).error).toBe(message);
  });
});

describe('filtres', () => {
  const all = [salmon, fries];
  const none = { search: '', category: null, ids: null };

  it('cherche sans tenir compte des accents ni des majuscules', () => {
    expect(filterHaccpComponents(all, { ...none, search: ' FUME' })).toEqual([salmon]);
  });

  it('filtre par catégorie et par liste à compléter', () => {
    expect(filterHaccpComponents(all, { ...none, category: 'Surgelés' })).toEqual([fries]);
    const ids = new Set(all.filter(isConservationIncomplete).map((c) => c.component_id));
    expect(filterHaccpComponents(all, { ...none, ids })).toEqual([fries]);
  });
});

describe('DlcLabelRow', () => {
  const render = (component: HaccpComponent) =>
    renderToStaticMarkup(
      <table>
        <tbody>
          <DlcLabelRow component={component} onSave={async () => undefined} />
        </tbody>
      </table>
    );

  it('affiche les valeurs enregistrées', () => {
    const html = render(salmon);
    expect(html).toContain('Saumon fumé');
    expect(html).toContain('value="3"');
    expect(html).toContain('value="-1,5"');
    expect(html).toMatch(/<option value="froid" selected="">Réfrigéré/);
  });

  it('signale une durée manquante', () => {
    expect(render(fries)).toContain('border-amber-500');
    expect(render(salmon)).not.toContain('border-amber-500');
  });
});

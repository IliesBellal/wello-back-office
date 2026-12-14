import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import type { TableCombination } from '@/services/tableCombinationsService';
import { CombinationPanel } from './CombinationPanel';
import { CombinationsSection } from './CombinationsSection';
import { MultiSelectionPanel } from './MultiSelectionPanel';

const plain = (s: string) => s.replace(/&#x27;/g, "'");

const combo = (overrides: Partial<TableCombination> = {}): TableCombination => ({
  id: 1,
  floor_id: '1',
  location_ids: ['3', '4'],
  seats: 6,
  seats_overridden: false,
  source: 'auto',
  enabled: true,
  ...overrides,
});

const names = new Map([
  ['3', 'T3'],
  ['4', 'T4'],
  ['5', 'T5'],
]);

const noop = () => undefined;

const panel = (combinations: TableCombination[]) =>
  plain(
    renderToStaticMarkup(
      <CombinationPanel combinations={combinations} names={names} busy={false} onUpdate={noop} onDelete={noop} onClose={noop} />,
    ),
  );

describe('CombinationPanel', () => {
  it('une combinaison : titre « Combinaison T3 + T4 — 6 places », pas de suppression si proposée d’après le plan', () => {
    const html = panel([combo()]);
    expect(html).toContain('Combinaison T3 + T4 — 6 places');
    expect(html).toContain('Proposée d’après le plan');
    expect(html).toContain('value="6"');
    expect(html).not.toContain('Supprimer la combinaison');
  });

  it('combinaison ajoutée à la main : supprimable', () => {
    const html = panel([combo({ source: 'manual' })]);
    expect(html).toContain('Ajoutée à la main');
    expect(html).toContain('Supprimer la combinaison');
  });

  it('plusieurs combinaisons sur le même lien : chacune nommée', () => {
    const html = panel([combo(), combo({ id: 2, location_ids: ['3', '4', '5'], seats: 10, enabled: false })]);
    expect(html).toContain('Combinaisons de ces tables');
    expect(html).toContain('T3 + T4 + T5');
  });
});

describe('CombinationsSection', () => {
  const section = (overrides: Partial<Parameters<typeof CombinationsSection>[0]> = {}) =>
    plain(
      renderToStaticMarkup(
        <CombinationsSection
          total={3}
          disabled={1}
          showLinks
          onShowLinksChange={noop}
          hasUnpublishedChanges={false}
          tooManyTables={false}
          loadFailed={false}
          busy={false}
          onRecompute={noop}
          onReload={noop}
          {...overrides}
        />,
      ),
    );

  it('compte les combinaisons de l’étage', () => {
    const html = section();
    expect(html).toContain('3 combinaisons sur cet étage (1 désactivée)');
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>(?:(?!<\/button>).)*Recalculer/s);
  });

  it('brouillon non publié : recalcul grisé et explication', () => {
    const html = section({ hasUnpublishedChanges: true });
    expect(html).toContain('mises à jour à la publication du plan');
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>(?:(?!<\/button>).)*Recalculer/s);
  });

  it('chargement en échec : réessayer', () => {
    expect(section({ loadFailed: true })).toContain('Impossible de charger les combinaisons.');
  });
});

describe('MultiSelectionPanel « Combiner »', () => {
  const multi = (combine?: Parameters<typeof MultiSelectionPanel>[0]['combine']) =>
    plain(
      renderToStaticMarkup(
        <MultiSelectionPanel
          count={2}
          tables={2}
          obstacles={0}
          areas={0}
          floors={[]}
          activeFloorId="1"
          onAlign={noop}
          onDistribute={noop}
          onMoveToFloor={noop}
          onDuplicate={noop}
          onDelete={noop}
          onClose={noop}
          combine={combine}
        />,
      ),
    );

  it('absent sans proposition', () => {
    expect(multi()).not.toContain('Combiner ces tables');
  });

  it('tables pas encore publiées : bouton grisé et raison', () => {
    const html = multi({ onCombine: noop, busy: false, disabledReason: 'Publiez le plan avant de combiner ces tables.' });
    expect(html).toContain('Combiner ces tables');
    expect(html).toContain('Publiez le plan avant de combiner ces tables.');
  });
});

import { describe, expect, it } from 'vitest';
import { buildTableQrSheetHtml, groupQrCodesByFloor } from '../tableQrSheet';
import { mapRawTableQrCode, type TableQrCode } from '@/services/tableQrCodesService';

const qr = (id: string, name: string, floorId: string | null): TableQrCode => ({
  locationId: id,
  locationName: name,
  floorId,
  code: `code-${id}`,
  url: `https://scannorder.example/restaurant/code-${id}`,
});

describe('groupQrCodesByFloor', () => {
  const floors = [
    { id: 'f1', name: 'Salle' },
    { id: 'f2', name: 'Terrasse' },
  ];

  it('regroupe par étage dans l\'ordre du plan, tables triées naturellement', () => {
    const groups = groupQrCodesByFloor([qr('3', 'T10', 'f1'), qr('1', 'T2', 'f1'), qr('2', 'Bar', 'f2')], floors);
    expect(groups.map((g) => g.floorName)).toEqual(['Salle', 'Terrasse']);
    expect(groups[0].codes.map((c) => c.locationName)).toEqual(['T2', 'T10']);
  });

  it('range les tables d\'un étage disparu sous « Sans étage », en dernier', () => {
    const groups = groupQrCodesByFloor([qr('1', 'T1', 'ancien'), qr('2', 'T2', null), qr('3', 'T3', 'f2')], floors);
    expect(groups.map((g) => g.floorName)).toEqual(['Terrasse', 'Sans étage']);
    expect(groups[1].codes).toHaveLength(2);
  });

  it('n\'invente pas d\'étage vide', () => {
    expect(groupQrCodesByFloor([], floors)).toEqual([]);
  });
});

describe('buildTableQrSheetHtml', () => {
  it('une étiquette par table avec son image, noms échappés', () => {
    const html = buildTableQrSheetHtml(
      [qr('1', 'T<1>', 'f1'), qr('2', 'T2', 'f1')],
      { 'code-1': 'data:image/png;base64,AAA', 'code-2': 'data:image/png;base64,BBB' },
      'Chez "Luigi"'
    );
    expect(html.match(/<section class="card">/g)).toHaveLength(2);
    expect(html).toContain('T&lt;1&gt;');
    expect(html).not.toContain('T<1>');
    expect(html).toContain('Chez &quot;Luigi&quot;');
    expect(html).toContain('data:image/png;base64,BBB');
  });

  it('ignore une table dont l\'image n\'a pas pu être lue', () => {
    const html = buildTableQrSheetHtml([qr('1', 'T1', null)], {}, 'Luigi');
    expect(html).not.toContain('<section');
  });
});

describe('mapRawTableQrCode', () => {
  it('convertit les identifiants numériques et l\'étage absent', () => {
    expect(mapRawTableQrCode({ location_id: 12, location_name: '4', floor_id: null, code: 'abc', url: 'https://x/abc' })).toEqual({
      locationId: '12',
      locationName: '4',
      floorId: null,
      code: 'abc',
      url: 'https://x/abc',
    });
  });
});

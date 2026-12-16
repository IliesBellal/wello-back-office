import { describe, expect, it } from 'vitest';
import { buildTableQrSheetHtml, DEFAULT_QR_ACCENT, groupQrCodesByFloor, normalizeAccent, readableOn } from '../tableQrSheet';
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
  const svg = (id: string) => `<svg data-id="${id}"></svg>`;
  const brand = { restaurantName: 'Chez "Luigi"', theme: 'light' as const, accent: '#c2410c' };

  it('une étiquette par table avec son QR vectoriel, noms échappés, sans préfixe « Table »', () => {
    const html = buildTableQrSheetHtml([qr('1', 'T<1>', 'f1'), qr('2', '12', 'f1')], { 'code-1': svg('1'), 'code-2': svg('2') }, brand);
    expect(html.match(/<section class="card">/g)).toHaveLength(2);
    expect(html).toContain('T&lt;1&gt;');
    expect(html).not.toContain('T<1>');
    expect(html).toContain('Chez &quot;Luigi&quot;');
    expect(html).toContain('data-id="2"');
    expect(html).not.toMatch(/Table 12/);
  });

  it('4 étiquettes par page A4', () => {
    const codes = ['1', '2', '3', '4', '5'].map((id) => qr(id, `T${id}`, null));
    const svgs = Object.fromEntries(codes.map((c) => [c.code, svg(c.locationId)]));
    const html = buildTableQrSheetHtml(codes, svgs, brand);
    expect(html.match(/<main class="sheet">/g)).toHaveLength(2);
  });

  it('ignore une table dont le QR manque', () => {
    expect(buildTableQrSheetHtml([qr('1', 'T1', null)], {}, brand)).not.toContain('<section');
  });

  it('logo à la place du nom, couleur de l\'établissement, impression seulement sur demande', () => {
    const withLogo = buildTableQrSheetHtml([qr('1', 'T1', null)], { 'code-1': svg('1') }, { ...brand, logoUrl: 'https://cdn/logo.png' });
    expect(withLogo).toContain('class="logo" src="https://cdn/logo.png"');
    expect(withLogo).not.toContain('class="resto"');
    expect(withLogo).toContain('#c2410c');
    expect(withLogo).not.toContain('window.print');
    expect(buildTableQrSheetHtml([], {}, brand, { autoPrint: true })).toContain('window.print');
  });
});

describe('couleurs de la planche', () => {
  it('normalise la couleur, bleu WelloResto par défaut', () => {
    expect(normalizeAccent('#ABC')).toBe('#aabbcc');
    expect(normalizeAccent('#C2410C')).toBe('#c2410c');
    expect(normalizeAccent('rouge')).toBe(DEFAULT_QR_ACCENT);
    expect(normalizeAccent(null)).toBe(DEFAULT_QR_ACCENT);
  });

  it('texte lisible sur la couleur de fond', () => {
    expect(readableOn('#050817')).toBe('#ffffff');
    expect(readableOn('#ffd60a')).toBe('#050817');
    expect(readableOn('#0036d9')).toBe('#ffffff');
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

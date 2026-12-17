import { describe, expect, it } from 'vitest';
import { buildQrStyleGalleryHtml, buildTableQrSheetHtml, groupQrCodesByFloor, qrSizeMm } from '../tableQrSheet';
import { DEFAULT_QR_ACCENT, DEFAULT_QR_DESIGN, normalizeAccent, QR_STYLE_PRESETS, readableOn, resolveQrStyle, type QrDesign } from '../qrDesign';
import type { QrMatrix } from '../qrSymbol';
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
  // Grille factice 21 × 21, un module sur deux.
  const matrix: QrMatrix = { size: 21, dark: Array.from({ length: 21 }, (_, y) => Array.from({ length: 21 }, (_, x) => (x + y) % 2 === 0)) };
  const brand = { restaurantName: 'Chez "Luigi"' };
  const design: QrDesign = { ...DEFAULT_QR_DESIGN, presetId: 'clean' };
  const style = resolveQrStyle(design, '#c2410c');
  const mats = (codes: TableQrCode[]) => Object.fromEntries(codes.map((c) => [c.code, matrix]));

  it('une étiquette par table, noms échappés, « Table » devant un numéro seul', () => {
    const codes = [qr('1', 'T<1>', 'f1'), qr('2', '12', 'f1')];
    const html = buildTableQrSheetHtml(codes, mats(codes), style, design, brand);
    expect(html.match(/<section class="card /g)).toHaveLength(2);
    expect(html).toContain('T&lt;1&gt;');
    expect(html).not.toContain('T<1>');
    expect(html).toContain('Chez &quot;Luigi&quot;');
    expect(html).toContain('Table 12');
    expect(html).not.toContain('Table T&lt;1&gt;');
  });

  it('4 étiquettes A6 ou carrées par page, 6 stickers ronds', () => {
    const codes = ['1', '2', '3', '4', '5', '6', '7'].map((id) => qr(id, `T${id}`, null));
    const pages = (format: QrDesign['format']) =>
      buildTableQrSheetHtml(codes, mats(codes), style, { ...design, format }, brand).match(/<main class="sheet/g)?.length;
    expect(pages('a6')).toBe(2);
    expect(pages('square')).toBe(2);
    expect(pages('round')).toBe(2);
    expect(buildTableQrSheetHtml(codes.slice(0, 6), mats(codes), style, { ...design, format: 'round' }, brand).match(/<main class="sheet/g)).toHaveLength(1);
  });

  it('ignore une table dont le QR manque', () => {
    expect(buildTableQrSheetHtml([qr('1', 'T1', null)], {}, style, design, brand)).not.toContain('<section');
  });

  it('logo en tête, options du chevalet, impression seulement sur demande', () => {
    const codes = [qr('1', 'T1', null)];
    const full: QrDesign = { ...design, wifi: true, wifiName: 'Guest', wifiPassword: 'pâtes', instagram: true, instagramHandle: '@chezluigi', payments: true };
    const html = buildTableQrSheetHtml(codes, mats(codes), style, full, { ...brand, logoUrl: 'https://cdn/logo.png' });
    expect(html).toContain('class="brand-logo" src="https://cdn/logo.png"');
    expect(html).toContain('Wi-Fi Guest · pâtes');
    expect(html).toContain('Instagram @chezluigi');
    expect(html).toContain('Apple Pay');
    expect(html).not.toContain('window.print');
    expect(buildTableQrSheetHtml([], {}, style, design, brand, { autoPrint: true })).toContain('window.print');
  });

  it('pas d\'options ni de pied de page sur un sticker rond', () => {
    const codes = [qr('1', 'T1', null)];
    const html = buildTableQrSheetHtml(codes, mats(codes), style, { ...design, format: 'round', payments: true }, brand);
    expect(html).not.toContain('Apple Pay');
    expect(html).not.toContain('<footer>');
  });

  it('charge les polices de tous les styles de la galerie', () => {
    const styles = QR_STYLE_PRESETS.map((p) => resolveQrStyle({ ...design, presetId: p.id }, null));
    const html = buildQrStyleGalleryHtml(qr('1', '12', null), matrix, styles, design, brand);
    expect(html.match(/<section class="card /g)).toHaveLength(QR_STYLE_PRESETS.length);
    expect(html).toContain('family=Caveat');
    expect(html).toContain('family=Archivo+Black');
  });
});

describe('qrSizeMm', () => {
  const brand = { restaurantName: 'Bistrot' };
  it('le QR rétrécit quand les options s\'ajoutent, sans passer sous le minimum', () => {
    const light: QrDesign = { ...DEFAULT_QR_DESIGN, presetId: 'clean', noApp: false };
    const heavy: QrDesign = { ...light, bilingual: true, noApp: true, steps: true, payments: true, review: true, wifi: true, instagram: true, shortUrl: true };
    const big = qrSizeMm(resolveQrStyle(light, null), light, brand, 'https://x/abc');
    const small = qrSizeMm(resolveQrStyle(heavy, null), heavy, brand, 'https://x/abc');
    expect(big).toBe(58);
    expect(small).toBeLessThan(big);
    expect(small).toBeGreaterThanOrEqual(26);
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

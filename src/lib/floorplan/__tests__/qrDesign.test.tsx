import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import {
  DEFAULT_QR_DESIGN,
  QR_STYLE_PRESETS,
  qrReadability,
  resolveQrStyle,
  sanitizeQrDesign,
  type QrDesign,
} from '../qrDesign';
import { buildQrSymbolSvg, centerHoleSize, parseQrSvgModules } from '../qrSymbol';

const URL = 'https://scannorder.welloresto.fr/t/AB12CD34';

describe('parseQrSvgModules', () => {
  it('relit la grille du SVG de qrcode.react (motifs de repérage aux trois coins)', () => {
    const matrix = parseQrSvgModules(renderToStaticMarkup(<QRCodeSVG value={URL} level="H" marginSize={0} />));
    expect(matrix).not.toBeNull();
    const { size, dark } = matrix!;
    expect(size).toBeGreaterThanOrEqual(21);
    expect((size - 17) % 4).toBe(0); // 21, 25, 29… modules
    // Anneau extérieur et carré central du coin haut gauche, séparateur clair.
    expect(dark[0].slice(0, 7).every(Boolean)).toBe(true);
    expect(dark[3][3]).toBe(true);
    expect(dark[1][1]).toBe(false);
    expect(dark[0][7]).toBe(false);
    expect(dark[size - 1][0]).toBe(true);
    expect(dark[0][size - 1]).toBe(true);
  });

  it('refuse un SVG qui n\'a pas la forme attendue', () => {
    expect(parseQrSvgModules('<svg viewBox="0 0 10 10"></svg>')).toBeNull();
    expect(parseQrSvgModules('<svg></svg>')).toBeNull();
  });
});

describe('buildQrSymbolSvg', () => {
  const matrix = { size: 25, dark: Array.from({ length: 25 }, () => Array<boolean>(25).fill(true)) };
  const base = { modules: 'square' as const, eyes: 'square' as const, ink: '#111111', eyeInk: '#b8432b', background: '#ffffff' };

  it('dessine trois coins à leur couleur et pas de module dans leurs zones', () => {
    const svg = buildQrSymbolSvg(matrix, base);
    expect(svg.match(/stroke="#b8432b"/g)).toHaveLength(3);
    // 625 modules, moins 3 × 49 pour les coins.
    expect(svg.match(/h1v1h-1z/g)).toHaveLength(625 - 147);
  });

  it('dégage le centre pour la pastille et échappe l\'adresse du logo', () => {
    const hole = centerHoleSize(25);
    expect(hole % 2).toBe(1);
    const svg = buildQrSymbolSvg(matrix, { ...base, center: { kind: 'image', url: 'https://cdn/a.png?x="1"' } });
    expect(svg.match(/h1v1h-1z/g)).toHaveLength(625 - 147 - hole * hole);
    expect(svg).toContain('href="https://cdn/a.png?x=&quot;1&quot;"');
  });

  it('points ronds : un arc par module', () => {
    const svg = buildQrSymbolSvg(matrix, { ...base, modules: 'dots' });
    expect(svg).not.toContain('h1v1h-1z');
    expect(svg).toContain('a0.44 0.44');
  });
});

describe('resolveQrStyle', () => {
  it('le style « Ma marque » prend la couleur de l\'établissement, texte lisible dessus', () => {
    const style = resolveQrStyle({ ...DEFAULT_QR_DESIGN, presetId: 'brand' }, '#FFD60A');
    expect(style.accent).toBe('#ffd60a');
    expect(style.accentInk).toBe('#050817');
    // Jaune trop pâle sur blanc : les coins restent à l'encre du QR.
    expect(style.eyeInk).toBe(style.qrInk);
  });

  it('les réglages de l\'utilisateur passent devant le style', () => {
    const design: QrDesign = { ...DEFAULT_QR_DESIGN, presetId: 'clean', modules: 'dots', eyes: 'circle', number: 'badge', accent: '#1d6fb8', eyeColor: 'accent' };
    const style = resolveQrStyle(design, null);
    expect([style.modules, style.eyes, style.number, style.accent, style.eyeInk]).toEqual(['dots', 'circle', 'badge', '#1d6fb8', '#1d6fb8']);
    expect(style.accentInk).toBe('#ffffff');
  });

  it('chaque style prêt à l\'emploi se scanne au moins correctement', () => {
    for (const preset of QR_STYLE_PRESETS) {
      const style = resolveQrStyle({ ...DEFAULT_QR_DESIGN, presetId: preset.id }, null);
      expect(qrReadability(style, false).level, preset.id).not.toBe('risky');
    }
  });

  it('signale un QR clair sur fond foncé ou trop peu contrasté', () => {
    const base = resolveQrStyle({ ...DEFAULT_QR_DESIGN, presetId: 'clean' }, null);
    expect(qrReadability({ ...base, qrInk: '#ffffff', qrBg: '#111111' }, false).level).toBe('risky');
    expect(qrReadability({ ...base, qrInk: '#c8a24a', eyeInk: '#c8a24a' }, false).level).toBe('risky');
  });
});

describe('sanitizeQrDesign', () => {
  it('garde les valeurs connues et remplace le reste par les valeurs par défaut', () => {
    const design = sanitizeQrDesign({ presetId: 'pop', format: 'poster', modules: 'stars', accent: '#ABCDEF', bilingual: 'oui', wifiName: 'x'.repeat(80) });
    expect(design.presetId).toBe('pop');
    expect(design.format).toBe(DEFAULT_QR_DESIGN.format);
    expect(design.modules).toBeNull();
    expect(design.accent).toBe('#abcdef');
    expect(design.bilingual).toBe(DEFAULT_QR_DESIGN.bilingual);
    expect(design.wifiName).toHaveLength(40);
    expect(sanitizeQrDesign(null)).toEqual(DEFAULT_QR_DESIGN);
  });
});

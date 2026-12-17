import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { parseQrSvgModules, type QrMatrix } from '@/lib/floorplan/qrSymbol';

const cache = new Map<string, QrMatrix | null>();

/**
 * Grille du QR d'une adresse. Correction d'erreur H quand un logo occupe le
 * centre (jusqu'à 30 % du symbole récupérable), Q sinon.
 */
export const qrMatrixFor = (url: string, withCenter: boolean): QrMatrix | null => {
  const level = withCenter ? 'H' : 'Q';
  const key = `${level}|${url}`;
  if (!cache.has(key)) {
    const svg = renderToStaticMarkup(createElement(QRCodeSVG, { value: url, level, marginSize: 0 }));
    cache.set(key, parseQrSvgModules(svg));
  }
  return cache.get(key) ?? null;
};

/** Grilles de plusieurs QR, par code (les QR illisibles sont ignorés). */
export const qrMatricesFor = (codes: { code: string; url: string }[], withCenter: boolean): Record<string, QrMatrix> => {
  const out: Record<string, QrMatrix> = {};
  for (const qr of codes) {
    const m = qrMatrixFor(qr.url, withCenter);
    if (m) out[qr.code] = m;
  }
  return out;
};

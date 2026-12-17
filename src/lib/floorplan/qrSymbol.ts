/**
 * Dessin du symbole QR d'une étiquette de table : forme des modules, des
 * trois coins (« yeux ») et pastille centrale (logo ou initiale).
 *
 * qrcode.react ne donne que son SVG ; on en relit la grille (un tracé de
 * segments horizontaux d'un module de haut), puis on la redessine.
 */

export type QrModuleShape = "square" | "dots" | "rounded";
export type QrEyeShape = "square" | "rounded" | "circle";

/** Grille du QR, sans marge : `dark[y][x]` vaut vrai pour un module foncé. */
export interface QrMatrix {
  size: number;
  dark: boolean[][];
}

const RUN = /M(\d+)[ ,](\d+)\s*h(\d+)v1H\d+z/g;

/**
 * Relit la grille depuis le SVG de `QRCodeSVG` rendu avec `marginSize={0}`
 * (viewBox « 0 0 n n »). Renvoie null si le tracé n'a pas la forme attendue.
 */
export const parseQrSvgModules = (svg: string): QrMatrix | null => {
  const viewBox = /viewBox="0 0 (\d+) \d+"/.exec(svg);
  if (!viewBox) return null;
  const size = Number(viewBox[1]);
  if (!Number.isFinite(size) || size < 21) return null;
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  let found = false;
  for (const m of svg.matchAll(RUN)) {
    const x = Number(m[1]);
    const y = Number(m[2]);
    const n = Number(m[3]);
    if (y >= size) continue;
    for (let i = 0; i < n && x + i < size; i++) dark[y][x + i] = true;
    found = true;
  }
  return found ? { size, dark } : null;
};

export type QrCenter =
  | { kind: "image"; url: string }
  | { kind: "initial"; text: string; color: string; textColor: string; fontFamily: string };

export interface QrSymbolStyle {
  modules: QrModuleShape;
  eyes: QrEyeShape;
  ink: string;
  eyeInk: string;
  background: string;
  /** Pastille au centre : le QR doit alors être généré en correction H. */
  center?: QrCenter | null;
}

const escapeAttr = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Côté (impair) de la zone dégagée au centre : environ un quart du QR. */
export const centerHoleSize = (size: number): number => {
  const k = Math.round(size * 0.26);
  return k % 2 === 0 ? k + 1 : k;
};

const isEyeZone = (x: number, y: number, size: number) =>
  (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

const moduleOp = (shape: QrModuleShape, x: number, y: number): string => {
  if (shape === "dots") {
    return `M${r3(x + 0.06)} ${y + 0.5}a0.44 0.44 0 1 0 0.88 0a0.44 0.44 0 1 0 -0.88 0`;
  }
  if (shape === "rounded") {
    return `M${r3(x + 0.35)} ${y}h0.3a0.35 0.35 0 0 1 0.35 0.35v0.3a0.35 0.35 0 0 1 -0.35 0.35h-0.3a0.35 0.35 0 0 1 -0.35 -0.35v-0.3a0.35 0.35 0 0 1 0.35 -0.35z`;
  }
  return `M${x} ${y}h1v1h-1z`;
};

const EYE_RADII: Record<QrEyeShape, [number, number]> = { square: [0, 0], rounded: [1.8, 0.8], circle: [3, 1.5] };

const eye = (x: number, y: number, shape: QrEyeShape, ink: string): string => {
  const [outer, inner] = EYE_RADII[shape];
  return (
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="${outer}" fill="none" stroke="${ink}" stroke-width="1"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${inner}" fill="${ink}"/>`
  );
};

/** Symbole QR complet, en SVG autonome (une marge d'un module autour). */
export const buildQrSymbolSvg = (matrix: QrMatrix, style: QrSymbolStyle, label = "QR code"): string => {
  const { size, dark } = matrix;
  const hole = style.center ? centerHoleSize(size) : 0;
  const holeStart = (size - hole) / 2;
  const inHole = (x: number, y: number) =>
    hole > 0 && x >= holeStart && x < holeStart + hole && y >= holeStart && y < holeStart + hole;

  const ops: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark[y][x] || isEyeZone(x, y, size) || inHole(x, y)) continue;
      ops.push(moduleOp(style.modules, x, y));
    }
  }

  const eyes = eye(0, 0, style.eyes, style.eyeInk) + eye(size - 7, 0, style.eyes, style.eyeInk) + eye(0, size - 7, style.eyes, style.eyeInk);

  let center = "";
  if (style.center && hole > 0) {
    const c = size / 2;
    const side = hole - 0.6;
    if (style.center.kind === "image") {
      center =
        `<rect x="${r3(c - side / 2)}" y="${r3(c - side / 2)}" width="${r3(side)}" height="${r3(side)}" rx="${r3(side * 0.22)}" fill="${style.background}"/>` +
        `<image href="${escapeAttr(style.center.url)}" x="${r3(c - side * 0.4)}" y="${r3(c - side * 0.4)}" width="${r3(side * 0.8)}" height="${r3(side * 0.8)}" preserveAspectRatio="xMidYMid meet"/>`;
    } else {
      const radius = side / 2;
      center =
        `<circle cx="${r3(c)}" cy="${r3(c)}" r="${r3(radius)}" fill="${style.background}"/>` +
        `<circle cx="${r3(c)}" cy="${r3(c)}" r="${r3(radius * 0.84)}" fill="${style.center.color}"/>` +
        `<text x="${r3(c)}" y="${r3(c)}" text-anchor="middle" dominant-baseline="central" font-size="${r3(radius)}" font-weight="700" fill="${style.center.textColor}" font-family="${escapeAttr(style.center.fontFamily)}">${escapeAttr(style.center.text)}</text>`;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${size + 2} ${size + 2}" role="img" aria-label="${escapeAttr(label)}">` +
    `<rect x="-1" y="-1" width="${size + 2}" height="${size + 2}" fill="${style.background}"/>` +
    `<path d="${ops.join("")}" fill="${style.ink}"/>` +
    eyes +
    center +
    `</svg>`
  );
};

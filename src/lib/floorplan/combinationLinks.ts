/**
 * Liens des combinaisons de tables sur le plan (réservation lot E).
 *
 * Une combinaison de 2 tables = un lien entre leurs centres ; de 3 tables =
 * les 2 liens les plus courts (chemin le plus court qui les relie). Deux
 * combinaisons qui partagent deux tables (T1 + T2 et T1 + T2 + T3) partagent
 * le lien T1–T2 : il n'est dessiné qu'une fois et un clic dessus présente
 * toutes les combinaisons qui contiennent ces deux tables.
 *
 * Les positions sont celles du brouillon : un lien suit une table qu'on
 * déplace. Une combinaison dont une table n'est pas sur l'étage affiché
 * (supprimée du brouillon, autre étage) n'est pas dessinée.
 */
import type { TableCombination } from '@/services/tableCombinationsService';
import { tableCenter, type Point } from './geometry';
import type { Location } from './types';

export interface CombinationLink {
  /** `idA|idB`, ids triés. */
  key: string;
  a: string;
  b: string;
  from: Point;
  to: Point;
  /** Au moins une des combinaisons du lien est proposée. */
  active: boolean;
  combinationIds: number[];
}

export const linkKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

const distance = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);

/** Arbre couvrant le plus court (Prim) : liens à dessiner pour une combinaison. */
const spanningPairs = (ids: string[], centers: Map<string, Point>): [string, string][] => {
  if (ids.length < 2) return [];
  const inTree = new Set([ids[0]]);
  const pairs: [string, string][] = [];
  while (inTree.size < ids.length) {
    let best: [string, string] | null = null;
    let bestDist = Infinity;
    for (const from of inTree) {
      for (const to of ids) {
        if (inTree.has(to)) continue;
        const d = distance(centers.get(from)!, centers.get(to)!);
        // Égalité : ordre des ids, pour un dessin stable.
        if (d < bestDist || (d === bestDist && best && linkKey(from, to) < linkKey(best[0], best[1]))) {
          best = [from, to];
          bestDist = d;
        }
      }
    }
    if (!best) break;
    inTree.add(best[1]);
    pairs.push(best);
  }
  return pairs;
};

export function combinationLinks(combinations: TableCombination[], locations: Location[]): CombinationLink[] {
  const centers = new Map<string, Point>();
  locations.forEach(location => {
    const center = tableCenter(location);
    if (Number.isFinite(center.x) && Number.isFinite(center.y)) centers.set(location.location_id, center);
  });

  const links = new Map<string, CombinationLink>();
  for (const combination of combinations) {
    const ids = [...new Set(combination.location_ids)];
    if (ids.length < 2 || !ids.every(id => centers.has(id))) continue;
    for (const [p, q] of spanningPairs(ids, centers)) {
      const [a, b] = p < q ? [p, q] : [q, p];
      const key = linkKey(a, b);
      const link = links.get(key) ?? { key, a, b, from: centers.get(a)!, to: centers.get(b)!, active: false, combinationIds: [] };
      link.active = link.active || combination.enabled;
      if (!link.combinationIds.includes(combination.id)) link.combinationIds.push(combination.id);
      links.set(key, link);
    }
  }
  // Les liens actifs par-dessus les liens grisés.
  return [...links.values()].sort((x, y) => Number(x.active) - Number(y.active) || (x.key < y.key ? -1 : 1));
}

/** Combinaisons qui contiennent les deux tables d'un lien, les plus petites d'abord. */
export function combinationsOfLink(combinations: TableCombination[], a: string, b: string): TableCombination[] {
  return combinations
    .filter(c => c.location_ids.includes(a) && c.location_ids.includes(b))
    .sort((x, y) => x.location_ids.length - y.location_ids.length || x.seats - y.seats || x.id - y.id);
}

/** « T3 + T4 » d'après les noms des tables (l'id si la table n'est pas connue). */
export function combinationName(combination: TableCombination, names: ReadonlyMap<string, string>): string {
  return combination.location_ids
    .map(id => names.get(id) || id)
    .sort((x, y) => x.localeCompare(y, 'fr', { numeric: true }))
    .join(' + ');
}

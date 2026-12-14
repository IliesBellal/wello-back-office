import { describe, expect, it } from "vitest";
import type { TableCombination } from "@/services/tableCombinationsService";
import { combinationLinks, combinationName, combinationsOfLink, linkKey } from "../combinationLinks";
import type { Location } from "../types";

const table = (id: string, x: number, y: number, name = `T${id}`): Location => ({
  location_id: id,
  location_name: name,
  seats: 4,
  floor_id: "1",
  shape: "square",
  angle: 0,
  x,
  y,
  width: 80,
  height: 80,
  enabled: true,
  attributes: null,
});

const combo = (id: number, ids: string[], overrides: Partial<TableCombination> = {}): TableCombination => ({
  id,
  floor_id: "1",
  location_ids: ids,
  seats: 4 * ids.length,
  seats_overridden: false,
  source: "auto",
  enabled: true,
  ...overrides,
});

// Trois tables en ligne : 1 —(100)— 2 —(100)— 3
const tables = [table("1", 0, 0), table("2", 100, 0), table("3", 200, 0)];

describe("combinationLinks", () => {
  it("relie les centres des deux tables d'une paire", () => {
    const links = combinationLinks([combo(1, ["2", "1"])], tables);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ key: "1|2", a: "1", b: "2", from: { x: 40, y: 40 }, to: { x: 140, y: 40 }, active: true });
  });

  it("relie trois tables par les deux liens les plus courts", () => {
    const links = combinationLinks([combo(1, ["1", "3", "2"])], tables);
    expect(links.map(l => l.key).sort()).toEqual(["1|2", "2|3"]);
  });

  it("dessine une seule fois un lien partagé et garde toutes ses combinaisons", () => {
    const links = combinationLinks([combo(1, ["1", "2"], { enabled: false }), combo(2, ["1", "2", "3"])], tables);
    const shared = links.find(l => l.key === "1|2")!;
    expect(shared.combinationIds).toEqual([1, 2]);
    expect(shared.active).toBe(true);
  });

  it("grise un lien dont toutes les combinaisons sont désactivées et le place dessous", () => {
    const links = combinationLinks([combo(1, ["2", "3"]), combo(2, ["1", "2"], { enabled: false })], tables);
    expect(links.map(l => [l.key, l.active])).toEqual([
      ["1|2", false],
      ["2|3", true],
    ]);
  });

  it("ignore une combinaison dont une table n'est pas sur l'étage affiché", () => {
    expect(combinationLinks([combo(1, ["1", "9"])], tables)).toEqual([]);
  });

  it("ignore une table aux coordonnées invalides", () => {
    expect(combinationLinks([combo(1, ["1", "2"])], [table("1", 0, 0), table("2", Number.NaN, 0)])).toEqual([]);
  });

  it("ne relie rien pour une combinaison d'une seule table", () => {
    expect(combinationLinks([combo(1, ["1", "1"])], tables)).toEqual([]);
  });
});

describe("combinationsOfLink", () => {
  it("liste les combinaisons contenant les deux tables, les plus petites d'abord", () => {
    const all = [combo(3, ["1", "2", "3"]), combo(1, ["1", "2"]), combo(2, ["2", "3"])];
    expect(combinationsOfLink(all, "2", "1").map(c => c.id)).toEqual([1, 3]);
  });
});

describe("combinationName", () => {
  it("nomme les tables dans l'ordre naturel", () => {
    const names = new Map([["1", "T10"], ["2", "T9"]]);
    expect(combinationName(combo(1, ["1", "2"]), names)).toBe("T9 + T10");
  });

  it("garde l'id d'une table inconnue", () => {
    expect(combinationName(combo(1, ["1", "7"]), new Map([["1", "T1"]]))).toBe("7 + T1");
  });
});

describe("linkKey", () => {
  it("ne dépend pas de l'ordre", () => {
    expect(linkKey("b", "a")).toBe(linkKey("a", "b"));
  });
});

import { describe, expect, it } from "vitest";
import { autoPlaceText, closureEffectsText, closurePeriodText, fillModeOf } from "./placementTexts";

const effects = (replaced: number, needs: number, kept: number) => ({
  closure: { id: "1", name: "T1", starts_on: "2026-12-24", yearly: false, source: "pos", created_at: "" },
  effects: {
    replaced: Array.from({ length: replaced }, (_, i) => `r${i}`),
    needs_placement: Array.from({ length: needs }, (_, i) => `n${i}`),
    staff_kept: Array.from({ length: kept }, (_, i) => `k${i}`),
  },
});

describe("textes du placement par table", () => {
  it("remplir au mieux par défaut", () => {
    expect(fillModeOf(undefined)).toBe("best_fit");
    expect(fillModeOf("priority")).toBe("priority");
    expect(fillModeOf("n'importe quoi")).toBe("best_fit");
  });

  it("décrit la période d'une fermeture", () => {
    expect(closurePeriodText({ starts_on: "2026-12-24", ends_on: "2026-12-24", yearly: false })).toBe("le 24 décembre 2026");
    expect(closurePeriodText({ starts_on: "2027-01-05", yearly: false })).toBe("à partir du 5 janvier 2027");
    expect(closurePeriodText({ starts_on: "2026-11-01", ends_on: "2027-03-31", yearly: true })).toBe(
      "du 1er novembre au 31 mars, chaque année",
    );
    expect(closurePeriodText({ starts_on: "2027-02-01", ends_on: "2027-02-10", yearly: false })).toBe(
      "du 1er février 2027 au 10 février 2027",
    );
  });

  it("dit ce qu'a fait une fermeture", () => {
    expect(closureEffectsText(effects(0, 0, 0))).toBe("Aucune réservation à venir n'est concernée.");
    expect(closureEffectsText(effects(2, 1, 1))).toBe(
      "2 réservations déplacées sur une autre table. 1 réservation à replacer : plus de table libre. 1 réservation placée par l'équipe reste sur la table fermée.",
    );
    expect(closureEffectsText(effects(1, 0, 0), true)).toBe("1 réservation à placer a retrouvé une table.");
  });

  it("résume le placement automatique", () => {
    expect(autoPlaceText(false, 0)).toContain("reste à placer");
    expect(autoPlaceText(true, 0)).toBe("Réservation placée.");
    expect(autoPlaceText(true, 2)).toBe("Réservation placée ; 2 autres réservations ont été déplacées pour faire de la place.");
  });
});

import { closureDraftError, closureRequest } from "./closureForm";

describe("formulaire de fermeture", () => {
  const draft = { target: "table:12", startsOn: "2027-01-05", endsOn: "2027-01-10", openEnded: false, yearly: false, label: " " };
  it("contrôle la saisie", () => {
    expect(closureDraftError({ ...draft, target: "" })).toContain("salle ou une table");
    expect(closureDraftError({ ...draft, endsOn: "2027-01-04" })).toContain("date de fin");
    expect(closureDraftError({ ...draft, endsOn: "", openEnded: true })).toBeNull();
    expect(closureDraftError(draft)).toBeNull();
  });
  it("prépare la demande", () => {
    expect(closureRequest(draft)).toEqual({ location_id: "12", starts_on: "2027-01-05", ends_on: "2027-01-10", yearly: false, label: undefined });
    expect(closureRequest({ ...draft, target: "floor:3", openEnded: true, yearly: true, label: "Hiver" })).toEqual({
      floor_id: "3",
      starts_on: "2027-01-05",
      ends_on: null,
      yearly: false,
      label: "Hiver",
    });
  });
});

import { describe, expect, it } from "vitest";
import { PRODUCTION_API_URL, STAGING_API_URL, resolveApiBaseUrl } from "./apiBaseUrl";

describe("resolveApiBaseUrl", () => {
  it("garde l'adresse configurée, sans barre finale", () => {
    expect(resolveApiBaseUrl({ VITE_API_BASE_URL: "http://localhost:8081/", PROD: false })).toBe(
      "http://localhost:8081",
    );
    expect(resolveApiBaseUrl({ VITE_API_BASE_URL: " https://x.test ", PROD: true })).toBe("https://x.test");
  });

  it("parle au staging en développement quand rien n'est configuré", () => {
    expect(resolveApiBaseUrl({ PROD: false })).toBe(STAGING_API_URL);
    expect(resolveApiBaseUrl({ VITE_API_BASE_URL: "  ", PROD: false })).toBe(STAGING_API_URL);
    expect(resolveApiBaseUrl({})).toBe(STAGING_API_URL);
  });

  it("ne garde la prod qu'en dernier recours d'un build de production", () => {
    expect(resolveApiBaseUrl({ PROD: true })).toBe(PRODUCTION_API_URL);
  });
});

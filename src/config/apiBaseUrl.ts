/**
 * Adresse de l'API, unique pour tout le back-office.
 *
 * VITE_API_BASE_URL fait foi : chaque déploiement Render la fixe
 * (staging → API staging, prod → API prod). Sans elle, un poste de
 * développement (vite dev, tests) parle à l'API staging, jamais à la prod ;
 * seul un build de production garde la prod en dernier recours.
 */
export const STAGING_API_URL = "https://welloresto-api-staging.onrender.com";
export const PRODUCTION_API_URL = "https://welloresto-api-prod.onrender.com";

export interface ApiBaseUrlEnv {
  VITE_API_BASE_URL?: string;
  PROD?: boolean;
}

export function resolveApiBaseUrl(env: ApiBaseUrlEnv): string {
  const configured = env.VITE_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.PROD ? PRODUCTION_API_URL : STAGING_API_URL;
}

import { toast } from "@/hooks/use-toast";
import { getStoredAuthToken } from "@/types/auth";
import { resolveApiBaseUrl } from "@/config/apiBaseUrl";

// ============= Configuration =============
export const USE_MOCK_DATA = import.meta.env.VITE_USE_MOCK === 'true';
/** Seule adresse de l'API du back-office : ne jamais la recopier ailleurs. */
export const API_BASE_URL = resolveApiBaseUrl(import.meta.env);
export const ENABLE_LOGS = import.meta.env.VITE_ENABLE_LOGS === 'true';


// ============= Types =============
export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  /**
   * Skip the generic toast on a non-2xx response, without changing anything
   * else (the ApiHttpError is still thrown). For a caller that renders its
   * own masked/empty state on a specific status (e.g. a dashboard tile
   * hidden on 403 for a merchant that lacks reports.sales.read) rather than
   * surfacing an error — a generic toast on every load would defeat the
   * "masked, not broken" intent.
   */
  suppressErrorToast?: boolean;
  /**
   * Rafraîchissement automatique : ni barre de chargement, ni message d'erreur
   * (l'écran garde les dernières données et réessaie tout seul).
   */
  background?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  status: number;
}

/** Generic wrapper matching the backend envelope: { id: string; data: T } */
export interface WelloApiResponse<T> {
  id: string;
  data: T;
}

// ============= MFA Interceptor =============
type MFAHandler = (recipient?: string) => Promise<void>;
let mfaHandler: MFAHandler | null = null;

export const registerMFAHandler = (handler: MFAHandler) => {
  mfaHandler = handler;
};

// Handlers normally send { status, message, error, recipient } at the top level
// of the response body, but some error paths nest it under a `data` envelope
// instead - check both so this doesn't depend on which shape a given endpoint uses.
export const unwrapErrorData = (errorData?: Record<string, unknown>): Record<string, unknown> | undefined => {
  if (!errorData) return undefined;
  if (errorData.data && typeof errorData.data === "object") {
    return errorData.data as Record<string, unknown>;
  }
  return errorData;
};

// ============= Loading State Management =============
type LoadingSubscriber = (isLoading: boolean) => void;
const loadingSubscribers: Set<LoadingSubscriber> = new Set();
let activeRequests = 0;

export const subscribeToLoading = (callback: LoadingSubscriber): (() => void) => {
  loadingSubscribers.add(callback);
  return () => loadingSubscribers.delete(callback);
};

const notifyLoadingState = (isLoading: boolean) => {
  loadingSubscribers.forEach((callback) => callback(isLoading));
};

const incrementLoading = () => {
  activeRequests++;
  if (activeRequests === 1) {
    notifyLoadingState(true);
  }
};

const decrementLoading = () => {
  activeRequests--;
  if (activeRequests === 0) {
    notifyLoadingState(false);
  }
};

// ============= Logging Utilities =============
const SENSITIVE_FIELDS = ['password', 'token', 'secret', 'apiKey', 'api_key', 'authorization'];

const maskSensitiveData = (data: unknown): unknown => {
  if (data === null || data === undefined) return data;
  if (typeof data !== 'object') return data;
  
  if (Array.isArray(data)) {
    return data.map(maskSensitiveData);
  }
  
  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (SENSITIVE_FIELDS.some(field => key.toLowerCase().includes(field.toLowerCase()))) {
      masked[key] = '***MASKED***';
    } else if (typeof value === 'object' && value !== null) {
      masked[key] = maskSensitiveData(value);
    } else {
      masked[key] = value;
    }
  }
  return masked;
};

interface LogContext {
  method: string;
  endpoint: string;
  url: string;
  startTime: number;
}

const startRequestLog = (method: string, endpoint: string, url: string, payload?: unknown): LogContext => {
  const context: LogContext = { method, endpoint, url, startTime: performance.now() };
  
  if (ENABLE_LOGS) {
    console.log(`%c🌐 API Request: [${method}] ${endpoint}`, 'color: #3b82f6; font-weight: bold;');
    console.log('%cURL:', 'color: #6b7280;', url);
    if (payload) {
      console.log('%cPayload:', 'color: #6b7280;', maskSensitiveData(payload));
    }
  }
  
  return context;
};

const endRequestLog = (context: LogContext, status: number, data?: unknown, isError = false) => {
  if (!ENABLE_LOGS) return;
  
  const duration = (performance.now() - context.startTime).toFixed(2);
  
  if (isError) {
    console.log('%cStatus:', 'color: #ef4444;', `${status} ERROR`);
  } else {
    console.log('%cStatus:', 'color: #22c55e;', `${status} OK`);
  }
  console.log('%cDuration:', 'color: #6b7280;', `${duration}ms`);
  
  if (data !== undefined) {
    console.log('%cResponse:', 'color: #6b7280;', data);
  }
  
  console.groupEnd();
};

const endRequestLogWithError = (context: LogContext, error: unknown) => {
  if (!ENABLE_LOGS) return;
  
  const duration = (performance.now() - context.startTime).toFixed(2);
  
  console.log('%cError:', 'color: #ef4444;', error);
  console.log('%cDuration:', 'color: #6b7280;', `${duration}ms`);
  console.groupEnd();
};

// ============= Auth Helpers =============
const getAuthToken = (): string | null => {
  return getStoredAuthToken();
};

const clearAuthAndRedirect = () => {
  localStorage.removeItem("authData");
  window.location.href = "/login";
};

// ============= Error Handlers =============
// Backend "status" codes (see internal/models/responses_models.go) that map to a
// duplicate-name conflict, with their French translation for the toast shown here.
const DUPLICATE_NAME_MESSAGES: Record<string, { title: string; description: string }> = {
  product_name_already_exists: {
    title: "Nom déjà utilisé",
    description: "Un produit porte déjà ce nom. Merci d'en choisir un autre.",
  },
  component_name_already_exists: {
    title: "Nom déjà utilisé",
    description: "Un ingrédient porte déjà ce nom. Merci d'en choisir un autre.",
  },
  attribute_name_already_exists: {
    title: "Nom déjà utilisé",
    description: "Un attribut de configuration porte déjà ce nom. Merci d'en choisir un autre.",
  },
};

// Variantes "avec confirmation par nouvel essai" (Redis actif côté API).
// Volontairement sans toast : elles sont présentées par une boîte de dialogue
// qui propose de rejouer la requête telle quelle (cf. useDuplicateNameConfirm).
// Un toast en plus ferait doublon avec elle et brouillerait le choix offert.
const DUPLICATE_NAME_RETRY_CODES = new Set([
  "product_name_already_exists_with_retry",
  "component_name_already_exists_with_retry",
  "attribute_name_already_exists_with_retry",
]);

// RBAC lot 9 — two 409 codes (version_conflict, role_has_members) come back
// enriched (current_version / holder_count) and are presented by a bespoke
// dialog (useRoleVersionConflict / useArchiveRoleFlow), not a toast. Same
// suppression mechanism as DUPLICATE_NAME_RETRY_CODES above but a separate
// set — semantically distinct (bespoke recovery flow, not a blind retry).
const ROLE_DIALOG_CODES = new Set(["version_conflict", "role_has_members"]);

// RBAC lot 9 — French copy for the role-administration error codes that
// don't need a bespoke dialog (see docs/RBAC_ROLES_API.md's "Erreurs
// communes"), same pattern as DUPLICATE_NAME_MESSAGES above.
const ROLE_ERROR_MESSAGES: Record<string, { title: string; description: string }> = {
  role_not_found: {
    title: "Rôle introuvable",
    description: "Ce rôle n'existe pas ou a été supprimé.",
  },
  role_name_required: {
    title: "Nom requis",
    description: "Le nom du rôle est obligatoire.",
  },
  role_version_required: {
    title: "Erreur de synchronisation",
    description: "Impossible d'enregistrer : rechargez la page et réessayez.",
  },
  role_permission_key_unknown: {
    title: "Droit inconnu",
    description: "Un des droits sélectionnés n'existe plus au catalogue. Rechargez la page.",
  },
  role_immutable: {
    title: "Rôle non modifiable",
    description: "Le rôle Administrateur ne peut pas être modifié.",
  },
  role_self_modification: {
    title: "Action impossible",
    description: "Vous ne pouvez pas modifier votre propre rôle, ni les droits d'un rôle que vous portez vous-même.",
  },
  role_staff_manage_required: {
    title: "Action impossible",
    description: "Cette action laisserait l'établissement sans aucun gestionnaire d'équipe.",
  },
  role_is_merchant_default: {
    title: "Rôle par défaut",
    description: "Ce rôle est le rôle par défaut de l'établissement et ne peut pas être archivé.",
  },
  merchant_user_not_found: {
    title: "Utilisateur introuvable",
    description: "Cet utilisateur n'est plus lié à cet établissement.",
  },
};

// Création / modification d'un utilisateur (POST /users, POST /users/create).
// L'API répond { id, data: { status, message, error } } : le message est
// imbriqué sous `data` et en anglais ou tronqué, d'où cette table française.
const USER_ERROR_MESSAGES: Record<string, { title: string; description: string }> = {
  password_too_short: {
    title: "Mot de passe trop court",
    description: "Le mot de passe doit contenir au moins 8 caractères.",
  },
  email_already_used: {
    title: "E-mail déjà utilisé",
    description: "Un compte existe déjà avec cette adresse e-mail.",
  },
};

/**
 * Message français lisible pour une erreur de création/modification
 * d'utilisateur, ou `undefined` si le code n'est pas connu. Les appelants qui
 * affichent l'erreur dans leur formulaire l'utilisent à la place de
 * `error.message`, qui contient le corps de réponse brut.
 */
export const getUserErrorMessage = (error: unknown): string | undefined => {
  if (!isApiHttpError(error)) {
    return undefined;
  }
  const body = error.responseBody as { status?: unknown } | undefined;
  const code = typeof body?.status === "string" ? body.status : undefined;
  return code ? USER_ERROR_MESSAGES[code]?.description : undefined;
};

const handleApiError = (status: number, message?: string, errorCode?: string) => {
  switch (status) {
    case 400: {
      const roleError = errorCode ? ROLE_ERROR_MESSAGES[errorCode] ?? USER_ERROR_MESSAGES[errorCode] : undefined;
      toast({
        title: roleError?.title || "Données incorrectes",
        description: roleError?.description || message || "Veuillez vérifier les informations saisies.",
        variant: "destructive",
      });
      break;
    }
    case 401:
      toast({
        title: "Session expirée",
        description: "Veuillez vous reconnecter.",
        variant: "destructive",
      });
      clearAuthAndRedirect();
      break;
    case 403:
      toast({
        title: "Accès refusé",
        description: message || "Vous n'avez pas les permissions nécessaires.",
        variant: "destructive",
      });
      break;
    case 404: {
      const roleError = errorCode ? ROLE_ERROR_MESSAGES[errorCode] : undefined;
      toast({
        title: roleError?.title || "Ressource introuvable",
        description: roleError?.description || message || "La ressource demandée n'existe pas.",
        variant: "destructive",
      });
      break;
    }
    case 409: {
      if (errorCode && (DUPLICATE_NAME_RETRY_CODES.has(errorCode) || ROLE_DIALOG_CODES.has(errorCode))) {
        break;
      }
      const duplicate = errorCode ? DUPLICATE_NAME_MESSAGES[errorCode] : undefined;
      const roleError = errorCode ? ROLE_ERROR_MESSAGES[errorCode] ?? USER_ERROR_MESSAGES[errorCode] : undefined;
      toast({
        title: duplicate?.title || roleError?.title || "Conflit",
        description: duplicate?.description || roleError?.description || message || "Cette action entre en conflit avec une ressource existante.",
        variant: "destructive",
      });
      break;
    }
    case 500:
    case 502:
    case 503:
    case 504:
      toast({
        title: `Erreur serveur (${status})`,
        description: "Une erreur serveur est survenue. Veuillez réessayer.",
        variant: "destructive",
      });
      break;
    default:
      if (status >= 400) {
        toast({
          title: "Erreur",
          description: message || "Une erreur est survenue.",
          variant: "destructive",
        });
      }
  }
};

const handleNetworkError = () => {
  toast({
    title: "Erreur de connexion",
    description: "Vérifiez votre connexion internet.",
    variant: "destructive",
  });
};

/**
 * Erreur HTTP enrichie du statut et du corps de réponse déjà parsé.
 *
 * Exportée avec son garde `isApiHttpError` : les appelants qui veulent réagir
 * à un code d'erreur métier précis (et non au seul message) ont besoin des
 * deux. Sans l'export, chacun redéclarerait son propre garde, qui dériverait
 * le jour où ce type évoluera.
 */
export type ApiHttpError = Error & {
  status: number;
  responseBody?: unknown;
  responseText?: string;
};

const ERROR_BODY_MAX_LENGTH = 2000;

const truncateText = (value: string, maxLength: number): string => {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength)}... [truncated]`;
};

const parseErrorResponse = async (
  response: Response,
): Promise<{ errorMessage?: string; errorBody?: unknown; errorBodyText?: string }> => {
  let errorBodyText: string | undefined;

  try {
    errorBodyText = await response.text();
  } catch {
    return {};
  }

  if (!errorBodyText) {
    return {};
  }

  const truncatedBodyText = truncateText(errorBodyText, ERROR_BODY_MAX_LENGTH);

  try {
    const parsedBody = JSON.parse(errorBodyText) as Record<string, unknown>;
    const errorMessage =
      typeof parsedBody.message === "string"
        ? parsedBody.message
        : typeof parsedBody.error === "string"
          ? parsedBody.error
          : undefined;

    return {
      errorMessage,
      errorBody: parsedBody,
      errorBodyText: truncatedBodyText,
    };
  } catch {
    return {
      errorBodyText: truncatedBodyText,
    };
  }
};

const createApiHttpError = (
  status: number,
  message?: string,
  errorBody?: unknown,
  errorBodyText?: string,
): ApiHttpError => {
  const baseMessage = message || `HTTP error ${status}`;
  const bodyPreview = errorBody !== undefined
    ? truncateText(JSON.stringify(errorBody), ERROR_BODY_MAX_LENGTH)
    : errorBodyText;
  const fullMessage = bodyPreview ? `${baseMessage} | response body: ${bodyPreview}` : baseMessage;

  const error = new Error(fullMessage) as ApiHttpError;
  error.name = "ApiHttpError";
  error.status = status;

  if (errorBody !== undefined) {
    error.responseBody = errorBody;
  }
  if (errorBodyText !== undefined) {
    error.responseText = errorBodyText;
  }

  return error;
};

export const isApiHttpError = (error: unknown): error is ApiHttpError => {
  return error instanceof Error && typeof (error as Partial<ApiHttpError>).status === "number";
};

const logApiError = (method: string, endpoint: string, error: unknown) => {
  if (isApiHttpError(error)) {
    console.error(`❌ [API ERROR] ${method} ${endpoint}`, error, {
      status: error.status,
      responseBody: error.responseBody ?? error.responseText,
    });
    return;
  }

  console.error(`❌ [API ERROR] ${method} ${endpoint}`, error);
};

// ============= Main API Client =============
async function request<T>(endpoint: string, options: ApiRequestOptions = {}): Promise<T> {

  const { method = "GET", body, headers = {}, skipAuth = false, background = false } = options;
  const suppressErrorToast = background || options.suppressErrorToast === true;
  const url = `${API_BASE_URL}${endpoint}`;

  const logContext = startRequestLog(method, endpoint, url, body);

  if (!background) incrementLoading();

  try {
    const authToken = getAuthToken();
    // Only set Content-Type if not FormData
    const isFormData = typeof window !== 'undefined' && body instanceof FormData;
    const requestHeaders: Record<string, string> = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      "X-App-Source": "backoffice",
      ...headers,
    };

    if (!skipAuth && authToken) {
      requestHeaders["Authorization"] = `Bearer ${authToken}`;
    }

    const fetchOptions: RequestInit = {
      method,
      headers: requestHeaders,
      body: undefined,
    };
    if (body) {
      fetchOptions.body = isFormData ? body : JSON.stringify(body);
    }

    const response = await fetch(url, fetchOptions);

    if (!response.ok) {
      const { errorMessage, errorBody, errorBodyText } = await parseErrorResponse(response);
      const errorData =
        typeof errorBody === "object" && errorBody !== null
          ? (errorBody as Record<string, unknown>)
          : undefined;

      // Handle MFA requirement (401 with status: "mfa_required")
      const mfaBody = unwrapErrorData(errorData);
      if (response.status === 401 && mfaBody?.status === 'mfa_required' && mfaHandler) {
        endRequestLog(logContext, response.status, 'MFA Required - Opening verification modal', true);
        try {
          // Wait for MFA completion
          await mfaHandler(typeof mfaBody.recipient === 'string' ? mfaBody.recipient : undefined);
          // Retry the original request
          if (!background) decrementLoading(); // Decrease before retry
          return await request<T>(endpoint, options);
        } catch (mfaError) {
          // MFA cancelled or failed
          endRequestLog(logContext, response.status, 'MFA verification failed or cancelled', true);
          throw new Error('MFA verification required but not completed');
        }
      }

      endRequestLog(logContext, response.status, errorBody ?? errorBodyText ?? errorMessage, true);
      if (!suppressErrorToast) {
        handleApiError(response.status, errorMessage, typeof mfaBody?.status === "string" ? mfaBody.status : undefined);
      }
      // responseBody carries the UNWRAPPED body (mfaBody) so every consumer
      // (isApiHttpError callers reading err.responseBody.status/current_version/
      // holder_count) sees a flat shape regardless of whether this endpoint
      // wraps errors in {id, data} or sends them flat — see unwrapErrorData.
      throw createApiHttpError(response.status, errorMessage, mfaBody ?? errorBody, errorBodyText);
    }

    // Handle empty responses
    const text = await response.text();
    const data = text ? JSON.parse(text) as T : {} as T;

    endRequestLog(logContext, response.status, data);
    console.log(`📥 [API RESPONSE] ${method} ${endpoint}`, data);
    return data;
  } catch (error) {
    if (error instanceof TypeError && error.message === "Failed to fetch") {
      endRequestLogWithError(logContext, "Network Error: Failed to fetch");
      if (!background) handleNetworkError();
    } else if (!isApiHttpError(error) && !(error instanceof Error && error.message.startsWith("HTTP error"))) {
      endRequestLogWithError(logContext, error);
    }
    logApiError(method, endpoint, error);
    throw error;
  } finally {
    if (!background) decrementLoading();
  }
}

// ============= Request with Custom Token =============
async function requestWithCustomToken<T>(endpoint: string, customToken: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = "POST", body, headers = {} } = options;
  const url = `${API_BASE_URL}${endpoint}`;

  const logContext = startRequestLog(method, endpoint, url, body);

  incrementLoading();

  try {
    const requestHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      "X-App-Source": "backoffice",
      "Authorization": customToken,
      ...headers,
    };

    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const { errorMessage, errorBody, errorBodyText } = await parseErrorResponse(response);
      const errorData =
        typeof errorBody === "object" && errorBody !== null
          ? (errorBody as Record<string, unknown>)
          : undefined;

      // Handle MFA requirement (401 with status: "mfa_required")
      const mfaBody = unwrapErrorData(errorData);
      if (response.status === 401 && mfaBody?.status === 'mfa_required' && mfaHandler) {
        endRequestLog(logContext, response.status, 'MFA Required - Opening verification modal', true);
        try {
          // Wait for MFA completion
          await mfaHandler(typeof mfaBody.recipient === 'string' ? mfaBody.recipient : undefined);
          // Retry the original request
          decrementLoading(); // Decrease before retry
          return await requestWithCustomToken<T>(endpoint, customToken, options);
        } catch (mfaError) {
          // MFA cancelled or failed
          endRequestLog(logContext, response.status, 'MFA verification failed or cancelled', true);
          throw new Error('MFA verification required but not completed');
        }
      }

      endRequestLog(logContext, response.status, errorBody ?? errorBodyText ?? errorMessage, true);
      handleApiError(response.status, errorMessage, typeof mfaBody?.status === "string" ? mfaBody.status : undefined);
      throw createApiHttpError(response.status, errorMessage, mfaBody ?? errorBody, errorBodyText);
    }

    // Handle empty responses
    const text = await response.text();
    const data = text ? JSON.parse(text) as T : {} as T;
    
    endRequestLog(logContext, response.status, data);
    console.log(`📥 [API RESPONSE] ${method} ${endpoint}`, data);
    return data;
  } catch (error) {
    if (error instanceof TypeError && error.message === "Failed to fetch") {
      endRequestLogWithError(logContext, "Network Error: Failed to fetch");
      handleNetworkError();
    } else if (!isApiHttpError(error) && !(error instanceof Error && error.message.startsWith("HTTP error"))) {
      endRequestLogWithError(logContext, error);
    }
    logApiError(method, endpoint, error);
    throw error;
  } finally {
    decrementLoading();
  }
}

export const apiClient = {
  request,
  requestWithCustomToken,
  
  get<T>(endpoint: string, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return request<T>(endpoint, { ...options, method: "GET" });
  },

  post<T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return request<T>(endpoint, { ...options, method: "POST", body });
  },

  patch<T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return request<T>(endpoint, { ...options, method: "PATCH", body });
  },

  put<T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return request<T>(endpoint, { ...options, method: "PUT", body });
  },

  delete<T>(endpoint: string, options?: Omit<ApiRequestOptions, "method" | "body">): Promise<T> {
    return request<T>(endpoint, { ...options, method: "DELETE" });
  },
};

// ============= Mock Helper =============
export const mockDelay = (ms: number = 500): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};

export const withMock = async <T>(
  mockFn: () => T | Promise<T>, 
  realFn: () => Promise<T>,
  logInfo?: { method: string; endpoint: string; payload?: unknown; forceMock?: boolean }
): Promise<T> => {
  const url = logInfo ? `${API_BASE_URL}${logInfo.endpoint}` : '';
  const logContext = logInfo ? startRequestLog(logInfo.method, logInfo.endpoint, url, logInfo.payload) : null;
  
  incrementLoading();
  const startTime = performance.now();
  
  try {
    if (USE_MOCK_DATA /*|| logInfo?.forceMock*/) {
      await mockDelay();
      const result = await mockFn();
      if (logContext) {
        endRequestLog(logContext, 200, result);
      }
      return result;
    }
    return await realFn();
  } catch (error) {
    if (logContext) {
      endRequestLogWithError(logContext, error);
    }
    throw error;
  } finally {
    decrementLoading();
  }
};

// ============= Legacy Logging (for backward compatibility) =============
export const logAPI = (method: string, endpoint: string, payload?: unknown) => {
  if (ENABLE_LOGS) {
    console.log(`%c[API] ${method} ${endpoint}`, 'color: #6b7280;', payload ? maskSensitiveData(payload) : 'no payload');
  }
};

export { requestWithCustomToken };
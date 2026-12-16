import { apiClient, logAPI } from "@/services/apiClient";

/**
 * QR codes imprimés des tables (commande à table, ib-welloresto-api
 * docs/commande-a-table.md). Un QR imprimé est permanent : il n'est jamais
 * supprimé à la clôture d'une note, seulement révoqué par « Régénérer ».
 */
export interface TableQrCode {
  locationId: string;
  locationName: string;
  floorId: string | null;
  code: string;
  /** Adresse encodée dans le QR (page de l'établissement, table verrouillée). */
  url: string;
}

interface RawTableQrCode {
  location_id: string | number;
  location_name: string;
  floor_id?: string | number | null;
  code: string;
  url?: string | null;
}

interface RawList {
  data?: RawTableQrCode[] | null;
}

export const mapRawTableQrCode = (raw: RawTableQrCode): TableQrCode => ({
  locationId: String(raw.location_id),
  locationName: raw.location_name,
  floorId: raw.floor_id === null || raw.floor_id === undefined || raw.floor_id === "" ? null : String(raw.floor_id),
  code: raw.code,
  url: raw.url ?? "",
});

const mapList = (response: RawList | null | undefined): TableQrCode[] =>
  (response?.data ?? []).map(mapRawTableQrCode).filter((qr) => qr.url !== "");

/** QR imprimés existants (une ligne par table). */
export const listTableQrCodes = async (): Promise<TableQrCode[]> => {
  logAPI("GET", "/locations/qrcodes");
  return mapList(await apiClient.get<RawList>("/locations/qrcodes"));
};

/**
 * Crée les QR imprimés manquants (toutes les tables si `locationIds` est vide)
 * et renvoie la liste complète à jour.
 */
export const createTableQrCodes = async (locationIds: string[] = []): Promise<TableQrCode[]> => {
  logAPI("POST", "/locations/qrcodes", { location_ids: locationIds });
  return mapList(await apiClient.post<RawList>("/locations/qrcodes", { location_ids: locationIds }));
};

/**
 * Révoque le QR imprimé d'une table et en crée un nouveau : l'ancien (peut-être
 * photographié ou perdu) cesse de fonctionner, il faut réimprimer. Renvoie le
 * nouveau code et sa page (le nom de la table ne change pas).
 */
export const regenerateTableQrCode = async (locationId: string): Promise<Pick<TableQrCode, "code" | "url"> | null> => {
  const path = `/locations/${encodeURIComponent(locationId)}/qrcodes/regenerate`;
  logAPI("POST", path);
  const response = await apiClient.post<{ data?: Partial<RawTableQrCode> | null }>(path);
  const data = response?.data;
  return data?.code && data.url ? { code: data.code, url: data.url } : null;
};

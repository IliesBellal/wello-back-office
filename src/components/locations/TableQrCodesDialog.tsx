import { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Copy, Loader2, Palette, Printer, QrCode, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import {
  loadQrDesign,
  presetById,
  QR_FORMATS,
  resolveQrStyle,
  saveQrDesign,
  type QrDesign,
} from '@/lib/floorplan/qrDesign';
import { buildQrLabelHtml, buildTableQrSheetHtml, cardSizeMm, groupQrCodesByFloor } from '@/lib/floorplan/tableQrSheet';
import { getOnlineOrdersConfig } from '@/services/onlineOrdersService';
import {
  createTableQrCodes,
  listTableQrCodes,
  regenerateTableQrCode,
  type TableQrCode,
} from '@/services/tableQrCodesService';
import { qrMatricesFor, qrMatrixFor } from './qrMatrix';
import { TableQrDesigner } from './TableQrDesigner';

interface TableQrCodesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Étages du plan publié, pour regrouper les tables. */
  floors: { id: string; name: string }[];
  /** Tables du plan qui n'existent pas encore côté serveur (plan non publié). */
  hasUnpublishedChanges: boolean;
  /** Tables du plan publié (id → nom), pour repérer celles qui n'ont pas de QR. */
  tables: { id: string; name: string }[];
}

const QR_SIZE = 112;
/** Pixels CSS par millimètre. */
const MM = 96 / 25.4;
/** Hauteur de la miniature de l'étiquette, en pixels. */
const THUMB_HEIGHT = 190;

/** Étiquette d'exemple pour l'aperçu, tant qu'aucun QR n'existe. */
const SAMPLE_QR: TableQrCode = {
  locationId: 'sample',
  locationName: '12',
  floorId: null,
  code: 'sample',
  url: 'https://scannorder.welloresto.fr',
};

/**
 * QR codes imprimés des tables : à coller sur chaque table, ils ouvrent la
 * carte de l'établissement avec la table verrouillée. Permanents : ils ne sont
 * jamais supprimés à la clôture d'une note, seulement révoqués par
 * « Régénérer ».
 */
export function TableQrCodesDialog({ open, onOpenChange, floors, hasUnpublishedChanges, tables }: TableQrCodesDialogProps) {
  const { authData } = useAuth();
  const restaurantName = authData?.merchant.business_name || authData?.merchant.name || '';
  const merchantId = authData?.merchant.id ?? '';
  const [codes, setCodes] = useState<TableQrCode[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [toRegenerate, setToRegenerate] = useState<TableQrCode | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [brandAccent, setBrandAccent] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [design, setDesign] = useState<QrDesign>(() => loadQrDesign(merchantId));
  const [designerOpen, setDesignerOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setCodes(await listTableQrCodes());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  // Style d'impression mémorisé pour cet établissement.
  useEffect(() => {
    if (open) setDesign(loadQrDesign(merchantId));
  }, [open, merchantId]);

  const updateDesign = (next: QrDesign) => {
    setDesign(next);
    saveQrDesign(merchantId, next);
  };

  // Identité de la planche : logo et couleur de la carte ScanNOrder.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getOnlineOrdersConfig()
      .then((config) => {
        if (cancelled) return;
        setLogoUrl(config.logo_url || null);
        setBrandAccent(config.primary_color || null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  const missing = useMemo(() => {
    const have = new Set(codes.map((qr) => qr.locationId));
    return tables.filter((t) => !have.has(t.id));
  }, [codes, tables]);

  const groups = useMemo(() => groupQrCodesByFloor(codes, floors), [codes, floors]);

  const generate = async () => {
    setGenerating(true);
    try {
      setCodes(await createTableQrCodes());
      toast.success('QR codes générés');
    } catch {
      toast.error('Impossible de générer les QR codes');
    } finally {
      setGenerating(false);
    }
  };

  const regenerate = async () => {
    if (!toRegenerate) return;
    setRegenerating(true);
    try {
      const fresh = await regenerateTableQrCode(toRegenerate.locationId);
      if (!fresh) throw new Error('empty');
      setCodes((current) => current.map((qr) => (qr.locationId === toRegenerate.locationId ? { ...qr, ...fresh } : qr)));
      toast.success(`Nouveau QR code pour ${toRegenerate.locationName}. L'ancien ne fonctionne plus : pensez à réimprimer.`);
      setToRegenerate(null);
    } catch {
      toast.error('Impossible de régénérer ce QR code');
    } finally {
      setRegenerating(false);
    }
  };

  const copyLink = async (qr: TableQrCode) => {
    try {
      await navigator.clipboard.writeText(qr.url);
      toast.success('Adresse copiée');
    } catch {
      toast.error("Impossible de copier l'adresse");
    }
  };

  const brand = useMemo(() => ({ restaurantName, logoUrl }), [restaurantName, logoUrl]);
  const ordered = useMemo(() => groups.flatMap((g) => g.codes), [groups]);
  const style = useMemo(() => resolveQrStyle(design, brandAccent), [design, brandAccent]);
  const format = QR_FORMATS.find((f) => f.id === design.format) ?? QR_FORMATS[0];

  /** Miniature : l'étiquette de la première table, ou une étiquette d'exemple. */
  const thumbQr = ordered[0] ?? SAMPLE_QR;
  const thumbHtml = useMemo(() => {
    const matrix = qrMatrixFor(thumbQr.url, design.logoCenter);
    return matrix ? buildQrLabelHtml(thumbQr, matrix, style, design, brand) : '';
  }, [thumbQr, style, design, brand]);
  const thumbCard = cardSizeMm(design.format);
  const thumbScale = THUMB_HEIGHT / (thumbCard.h * MM);

  /** Planches A4 dans le style choisi, impression lancée une fois la page prête. */
  const print = () => {
    const win = window.open('', '_blank');
    if (!win) {
      toast.error("Autorisez les fenêtres pop-up pour imprimer la planche");
      return;
    }
    const matrices = qrMatricesFor(ordered, design.logoCenter);
    win.document.write(buildTableQrSheetHtml(ordered, matrices, style, design, brand, { autoPrint: true }));
    win.document.close();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5" />
              QR codes des tables
            </DialogTitle>
            <DialogDescription>
              À imprimer et coller sur chaque table : le client le scanne pour commander depuis son téléphone, sur la note de sa table.
              Un QR imprimé ne disparaît jamais à la clôture d'une note.
            </DialogDescription>
          </DialogHeader>

          {hasUnpublishedChanges && (
            <div className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Votre plan a des modifications non publiées : publiez-le pour créer les QR codes des nouvelles tables.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={() => void generate()} disabled={generating || loading || missing.length === 0} className="gap-2">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              {missing.length > 0 ? `Générer les ${missing.length} QR manquant${missing.length > 1 ? 's' : ''}` : 'Toutes les tables ont leur QR'}
            </Button>
            <Button type="button" variant="outline" onClick={print} disabled={codes.length === 0} className="gap-2">
              <Printer className="h-4 w-4" />
              Imprimer la planche
            </Button>
          </div>

          <section className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center">
            <div
              className="mx-auto shrink-0 overflow-hidden rounded-md bg-muted shadow-sm"
              style={{
                width: thumbCard.w * MM * thumbScale,
                height: THUMB_HEIGHT,
                borderRadius: design.format === 'round' ? '50%' : undefined,
              }}
            >
              {thumbHtml && (
                <iframe
                  title="Aperçu de l'étiquette"
                  srcDoc={thumbHtml}
                  className="pointer-events-none origin-top-left border-0"
                  style={{ width: thumbCard.w * MM, height: thumbCard.h * MM, transform: `scale(${thumbScale})` }}
                />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Apparence des étiquettes</h3>
                <p className="text-xs text-muted-foreground">
                  Style « {presetById(design.presetId).name} » · {format.label} {format.dims}, {format.perPage} par feuille A4.
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                12 styles prêts à l'emploi (bistrot, brasserie, street food, gastronomique…), forme et couleurs du QR, logo,
                message, Wi-Fi, avis Google : tout se règle avec un aperçu fidèle à l'impression.
              </p>
              <Button type="button" variant="secondary" onClick={() => setDesignerOpen(true)} className="gap-2">
                <Palette className="h-4 w-4" />
                Personnaliser
              </Button>
            </div>
          </section>

          {loading && (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement…
            </div>
          )}

          {loadError && (
            <div className="flex items-center gap-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Impossible de charger les QR codes.
              <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
                Réessayer
              </Button>
            </div>
          )}

          {!loading && !loadError && codes.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucun QR code imprimé pour le moment. Générez-les pour toutes vos tables.
            </p>
          )}

          <div className="space-y-5">
            {groups.map((group) => (
              <section key={group.floorId ?? 'none'}>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{group.floorName}</h3>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.codes.map((qr) => (
                    <li key={qr.locationId} className="flex items-center gap-3 rounded-lg border border-border p-3">
                      <div className="shrink-0 rounded bg-white p-1">
                        <QRCodeSVG value={qr.url} size={QR_SIZE} level="Q" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className="truncate font-semibold text-foreground">{qr.locationName}</p>
                        <div className="flex flex-wrap gap-1.5">
                          <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => void copyLink(qr)}>
                            <Copy className="h-3.5 w-3.5" />
                            Copier
                          </Button>
                          <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5" onClick={() => setToRegenerate(qr)}>
                            <RefreshCw className="h-3.5 w-3.5" />
                            Régénérer
                          </Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <TableQrDesigner
        open={designerOpen}
        onOpenChange={setDesignerOpen}
        codes={ordered}
        brand={brand}
        brandAccent={brandAccent}
        design={design}
        onDesignChange={updateDesign}
        onPrint={print}
      />

      <AlertDialog open={toRegenerate !== null} onOpenChange={(next) => !next && !regenerating && setToRegenerate(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Régénérer le QR code de {toRegenerate?.locationName} ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'ancien QR code cessera de fonctionner (« QR code invalide » pour ceux qui le scannent). À faire si le QR a été
              photographié ou perdu ; il faudra ensuite réimprimer et recoller celui de cette table.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={regenerating}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={regenerating}
              onClick={(event) => {
                event.preventDefault();
                void regenerate();
              }}
            >
              {regenerating ? 'Régénération…' : 'Régénérer'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

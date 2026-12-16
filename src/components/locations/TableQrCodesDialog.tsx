import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { AlertTriangle, Copy, Loader2, Printer, QrCode, RefreshCw } from 'lucide-react';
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
import { buildTableQrSheetHtml, groupQrCodesByFloor } from '@/lib/floorplan/tableQrSheet';
import {
  createTableQrCodes,
  listTableQrCodes,
  regenerateTableQrCode,
  type TableQrCode,
} from '@/services/tableQrCodesService';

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

const QR_SIZE = 128;

/**
 * QR codes imprimés des tables : à coller sur chaque table, ils ouvrent la
 * carte de l'établissement avec la table verrouillée. Permanents : ils ne sont
 * jamais supprimés à la clôture d'une note, seulement révoqués par
 * « Régénérer ».
 */
export function TableQrCodesDialog({ open, onOpenChange, floors, hasUnpublishedChanges, tables }: TableQrCodesDialogProps) {
  const { authData } = useAuth();
  const restaurantName = authData?.merchant.business_name || authData?.merchant.name || '';
  const [codes, setCodes] = useState<TableQrCode[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [toRegenerate, setToRegenerate] = useState<TableQrCode | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const canvasesRef = useRef<HTMLDivElement>(null);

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

  /** Planche A4 : on relit les canvases déjà dessinés plutôt que de regénérer les QR. */
  const print = () => {
    const images: Record<string, string> = {};
    canvasesRef.current?.querySelectorAll<HTMLCanvasElement>('canvas[data-code]').forEach((canvas) => {
      if (canvas.dataset.code) images[canvas.dataset.code] = canvas.toDataURL('image/png');
    });
    const ordered = groups.flatMap((g) => g.codes);
    const win = window.open('', '_blank');
    if (!win) {
      toast.error("Autorisez les fenêtres pop-up pour imprimer la planche");
      return;
    }
    win.document.write(buildTableQrSheetHtml(ordered, images, restaurantName));
    win.document.close();
    win.focus();
    win.onload = () => win.print();
    // Certains navigateurs ne déclenchent pas onload sur un document écrit à la main.
    setTimeout(() => win.print(), 400);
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

          <div ref={canvasesRef} className="space-y-5">
            {groups.map((group) => (
              <section key={group.floorId ?? 'none'}>
                <h3 className="mb-2 text-sm font-semibold text-foreground">{group.floorName}</h3>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.codes.map((qr) => (
                    <li key={qr.locationId} className="flex items-center gap-3 rounded-lg border border-border p-3">
                      <div className="shrink-0 rounded bg-white p-1">
                        <QRCodeCanvas value={qr.url} size={QR_SIZE} level="M" data-code={qr.code} />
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

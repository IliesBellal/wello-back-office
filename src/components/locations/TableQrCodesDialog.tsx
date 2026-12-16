import { useCallback, useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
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
import {
  buildTableQrSheetHtml,
  groupQrCodesByFloor,
  normalizeAccent,
  QR_SHEET_THEMES,
  type QrSheetTheme,
} from '@/lib/floorplan/tableQrSheet';
import { getOnlineOrdersConfig } from '@/services/onlineOrdersService';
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

const QR_SIZE = 112;

/** QR vectoriel (balise <svg>) : net à toutes les tailles d'impression. */
const qrSvgMarkup = (url: string) =>
  renderToStaticMarkup(<QRCodeSVG value={url} size={256} level="Q" marginSize={0} fgColor="#050817" bgColor="#ffffff" />);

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
  const [codes, setCodes] = useState<TableQrCode[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [toRegenerate, setToRegenerate] = useState<TableQrCode | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [theme, setTheme] = useState<QrSheetTheme>('light');
  const [accent, setAccent] = useState<string>(normalizeAccent(null));
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [useLogo, setUseLogo] = useState(true);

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

  // Identité de la planche : logo et couleur de la carte ScanNOrder.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getOnlineOrdersConfig()
      .then((config) => {
        if (cancelled) return;
        setLogoUrl(config.logo_url || null);
        setAccent(normalizeAccent(config.primary_color));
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

  const brand = useMemo(
    () => ({ restaurantName, logoUrl: useLogo ? logoUrl : null, accent, theme }),
    [restaurantName, logoUrl, useLogo, accent, theme]
  );

  /** Aperçu : la première page (4 étiquettes), ou une étiquette d'exemple. */
  const previewHtml = useMemo(() => {
    const sample = codes.length > 0 ? groups.flatMap((g) => g.codes).slice(0, 4) : [SAMPLE_QR];
    const svgs = Object.fromEntries(sample.map((qr) => [qr.code, qrSvgMarkup(qr.url)]));
    return buildTableQrSheetHtml(sample, svgs, brand, { preview: true });
  }, [codes.length, groups, brand]);

  /** Planche A4 : 4 étiquettes A6 par page, impression lancée une fois la page prête. */
  const print = () => {
    const ordered = groups.flatMap((g) => g.codes);
    const svgs = Object.fromEntries(ordered.map((qr) => [qr.code, qrSvgMarkup(qr.url)]));
    const win = window.open('', '_blank');
    if (!win) {
      toast.error("Autorisez les fenêtres pop-up pour imprimer la planche");
      return;
    }
    win.document.write(buildTableQrSheetHtml(ordered, svgs, brand, { autoPrint: true }));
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

          <section className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-[1fr_auto]">
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Apparence de la planche</h3>
                <p className="text-xs text-muted-foreground">
                  4 étiquettes A6 par page A4, à découper : sur chevalet ou collées sur la table.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Style</p>
                <div className="flex gap-2" role="radiogroup" aria-label="Style de la planche">
                  {QR_SHEET_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={theme === t.id}
                      onClick={() => setTheme(t.id)}
                      className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                        theme === t.id ? 'border-foreground bg-foreground text-background' : 'border-border hover:bg-muted'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-border"
                        style={{ background: t.id === 'light' ? '#ffffff' : t.id === 'night' ? '#050817' : accent }}
                        aria-hidden="true"
                      />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="color"
                    value={accent}
                    onChange={(e) => setAccent(normalizeAccent(e.target.value))}
                    className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent"
                  />
                  Couleur
                </label>
                {logoUrl && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={useLogo} onChange={(e) => setUseLogo(e.target.checked)} />
                    Afficher le logo
                  </label>
                )}
              </div>
            </div>
            <div
              className="mx-auto overflow-hidden rounded-md border border-border bg-muted"
              style={{ width: 210 * 1.3, height: 297 * 1.3 }}
            >
              <iframe
                title="Aperçu de la planche"
                srcDoc={previewHtml}
                className="pointer-events-none origin-top-left border-0"
                style={{ width: '210mm', height: '297mm', transform: `scale(${(210 * 1.3) / 793.7})` }}
              />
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

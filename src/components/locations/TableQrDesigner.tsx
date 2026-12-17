import { useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Printer, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  QR_FORMATS,
  QR_MESSAGES,
  QR_STYLE_PRESETS,
  qrReadability,
  resolveQrStyle,
  STYLE_OVERRIDES_RESET,
  type QrDesign,
} from '@/lib/floorplan/qrDesign';
import {
  buildQrLabelHtml,
  buildQrStyleGalleryHtml,
  buildTableQrSheetHtml,
  cardSizeMm,
  perPage,
  QR_GALLERY_LAYOUT,
  qrSizeMm,
  type QrSheetBrand,
} from '@/lib/floorplan/tableQrSheet';
import type { TableQrCode } from '@/services/tableQrCodesService';
import { qrMatricesFor, qrMatrixFor } from './qrMatrix';

/** Pixels CSS par millimètre. */
const MM = 96 / 25.4;
const GALLERY_WIDTH = 300;
const PREVIEW_HEIGHT = 500;

const ACCENT_SWATCHES = ['#111111', '#b8432b', '#c8a24a', '#1d6fb8', '#4f7a5f', '#ff3ea5', '#6d3fd1', '#0036d9'];
const INK_SWATCHES = ['#111111', '#0f3b68', '#1e2b25', '#5a1f1b', '#2a1d12', '#3b1f6b'];

/** Étiquette d'exemple, tant qu'aucun QR n'existe. */
const SAMPLE_QR: TableQrCode = {
  locationId: 'sample',
  locationName: '12',
  floorId: null,
  code: 'sample',
  url: 'https://scannorder.welloresto.fr',
};

interface TableQrDesignerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** QR des tables, dans l'ordre d'impression. */
  codes: TableQrCode[];
  brand: QrSheetBrand;
  /** Couleur de l'établissement (carte ScanNOrder). */
  brandAccent: string | null;
  design: QrDesign;
  onDesignChange: (design: QrDesign) => void;
  onPrint: () => void;
}

/**
 * Configurateur des étiquettes QR de table : 12 styles prêts à l'emploi,
 * aperçu fidèle à l'impression (même HTML que la planche) et réglages fins.
 */
export function TableQrDesigner({ open, onOpenChange, codes, brand, brandAccent, design, onDesignChange, onPrint }: TableQrDesignerProps) {
  const [view, setView] = useState<'label' | 'sheet'>('label');
  const [index, setIndex] = useState(0);

  const set = (patch: Partial<QrDesign>) => onDesignChange({ ...design, ...patch });
  const style = useMemo(() => resolveQrStyle(design, brandAccent), [design, brandAccent]);
  const readability = qrReadability(style, design.logoCenter);
  const hasOverrides = Object.keys(STYLE_OVERRIDES_RESET).some((k) => design[k as keyof typeof STYLE_OVERRIDES_RESET] !== null);

  const list = useMemo(() => (codes.length > 0 ? codes : [SAMPLE_QR]), [codes]);
  const current = list[Math.min(index, list.length - 1)];
  const format = QR_FORMATS.find((f) => f.id === design.format) ?? QR_FORMATS[0];
  const pages = Math.ceil(codes.length / perPage(design.format));

  const labelHtml = useMemo(() => {
    const matrix = qrMatrixFor(current.url, design.logoCenter);
    return matrix ? buildQrLabelHtml(current, matrix, style, design, brand) : '';
  }, [current, style, design, brand]);

  const sheetHtml = useMemo(() => {
    if (view !== 'sheet') return '';
    const first = list.slice(0, perPage(design.format));
    return buildTableQrSheetHtml(first, qrMatricesFor(first, design.logoCenter), style, design, brand, { preview: true });
  }, [view, list, style, design, brand]);

  // Les miniatures ne dépendent que des textes et options, pas du style choisi :
  // on évite de les recharger à chaque clic sur un style.
  const galleryKey = JSON.stringify({ ...design, ...STYLE_OVERRIDES_RESET, presetId: '', format: 'a6' });
  const galleryDesign = useMemo(() => JSON.parse(galleryKey) as QrDesign, [galleryKey]);
  const galleryHtml = useMemo(() => {
    const matrix = qrMatrixFor(current.url, galleryDesign.logoCenter);
    if (!matrix) return '';
    const styles = QR_STYLE_PRESETS.map((p) => resolveQrStyle({ ...galleryDesign, presetId: p.id }, brandAccent));
    return buildQrStyleGalleryHtml(current, matrix, styles, galleryDesign, brand);
  }, [current, galleryDesign, brandAccent, brand]);

  const g = QR_GALLERY_LAYOUT;
  const galleryPx = (g.columns * g.cardW + (g.columns - 1) * g.colGap) * MM;
  const gScale = GALLERY_WIDTH / galleryPx;
  const rows = Math.ceil(QR_STYLE_PRESETS.length / g.columns);
  const cell = { w: g.cardW * MM * gScale, h: (g.cardH + g.rowGap) * MM * gScale, col: (g.cardW + g.colGap) * MM * gScale };

  const card = cardSizeMm(design.format);
  const labelScale = Math.min(1.25, PREVIEW_HEIGHT / (card.h * MM));
  const sheetScale = PREVIEW_HEIGHT / (297 * MM);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] w-[96vw] max-w-[1320px] flex-col gap-0 overflow-hidden p-0">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3 pr-14">
          <div className="min-w-0">
            <DialogTitle>Personnaliser l'impression</DialogTitle>
            <DialogDescription className="mt-0.5">
              Choisissez un style puis ajustez-le : l'aperçu est l'étiquette telle qu'elle sortira de l'imprimante.
            </DialogDescription>
          </div>
          <Button type="button" onClick={onPrint} disabled={codes.length === 0} className="gap-2">
            <Printer className="h-4 w-4" />
            {codes.length === 0
              ? 'Aucun QR à imprimer'
              : `Imprimer ${codes.length} étiquette${codes.length > 1 ? 's' : ''} · ${pages} page${pages > 1 ? 's' : ''}`}
          </Button>
        </header>

        <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[340px_minmax(0,1fr)_340px] lg:overflow-hidden">
          {/* Styles */}
          <section aria-labelledby="qr-styles-title" className="border-b border-border p-4 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <h3 id="qr-styles-title" className="text-sm font-semibold text-foreground">
              Styles prêts à l'emploi
            </h3>
            <p className="mb-3 mt-0.5 text-xs text-muted-foreground">Vos textes et options, dans 12 ambiances.</p>
            <div className="relative mx-auto" style={{ width: GALLERY_WIDTH, height: rows * cell.h }}>
              {galleryHtml && (
                <iframe
                  title="Miniatures des styles"
                  aria-hidden="true"
                  tabIndex={-1}
                  srcDoc={galleryHtml}
                  className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
                  style={{ width: galleryPx, height: (rows * (g.cardH + g.rowGap)) * MM, transform: `scale(${gScale})` }}
                />
              )}
              {QR_STYLE_PRESETS.map((p, i) => {
                const selected = p.id === design.presetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Style ${p.name} (${p.tag})`}
                    onClick={() => set({ presetId: p.id, ...STYLE_OVERRIDES_RESET })}
                    className={cn(
                      'absolute flex flex-col justify-end rounded-lg px-1 pb-1 text-left outline-none ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-2 focus-visible:ring-ring',
                      selected ? 'ring-2 ring-foreground' : 'hover:ring-1 hover:ring-border'
                    )}
                    style={{
                      left: (i % g.columns) * cell.col - 3,
                      top: Math.floor(i / g.columns) * cell.h - 3,
                      width: cell.w + 6,
                      height: cell.h - 2,
                    }}
                  >
                    <span className="block truncate text-xs font-semibold text-foreground">{p.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{p.tag}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Aperçu */}
          <section aria-label="Aperçu" className="flex min-w-0 flex-col gap-3 bg-muted/40 p-4 lg:overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                label="Format"
                value={design.format}
                options={QR_FORMATS.map((f) => ({ value: f.id, label: f.label }))}
                onChange={(v) => set({ format: v })}
              />
              <SegmentedControl<'label' | 'sheet'>
                label="Aperçu"
                value={view}
                options={[
                  { value: 'label', label: 'Étiquette' },
                  { value: 'sheet', label: 'Planche A4' },
                ]}
                onChange={setView}
              />
            </div>

            <div className="flex min-h-[540px] flex-1 items-center justify-center rounded-xl bg-[#e6e1d9] p-5">
              {view === 'label' ? (
                <div
                  className="overflow-hidden shadow-[0_18px_40px_rgba(40,30,20,0.22)]"
                  style={{
                    width: card.w * MM * labelScale,
                    height: card.h * MM * labelScale,
                    borderRadius: design.format === 'round' ? '50%' : style.radius * MM * labelScale,
                  }}
                >
                  <iframe
                    title={`Aperçu de l'étiquette ${current.locationName}`}
                    srcDoc={labelHtml}
                    className="pointer-events-none origin-top-left border-0"
                    style={{ width: card.w * MM, height: card.h * MM, transform: `scale(${labelScale})` }}
                  />
                </div>
              ) : (
                <div className="overflow-hidden bg-white shadow-[0_18px_40px_rgba(40,30,20,0.2)]" style={{ width: 210 * MM * sheetScale, height: PREVIEW_HEIGHT }}>
                  <iframe
                    title="Aperçu de la première planche"
                    srcDoc={sheetHtml}
                    className="pointer-events-none origin-top-left border-0"
                    style={{ width: 210 * MM, height: 297 * MM, transform: `scale(${sheetScale})` }}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Table précédente"
                  disabled={list.length < 2}
                  onClick={() => setIndex((i) => (i - 1 + list.length) % list.length)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[120px] text-center text-sm font-semibold">
                  {codes.length === 0 ? 'Exemple' : current.locationName}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Table suivante"
                  disabled={list.length < 2}
                  onClick={() => setIndex((i) => (i + 1) % list.length)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {format.label} {format.dims} · QR {Math.round(qrSizeMm(style, design, brand, current.url))} mm · {format.perPage} par feuille A4
              </p>
            </div>
          </section>

          {/* Réglages */}
          <aside aria-label="Réglages" className="space-y-6 border-t border-border p-4 lg:overflow-y-auto lg:border-l lg:border-t-0">
            <SettingsGroup title="QR code">
              <SegmentedControl
                label="Forme des points"
                value={style.modules}
                options={[
                  { value: 'square', label: 'Carrés' },
                  { value: 'dots', label: 'Points' },
                  { value: 'rounded', label: 'Arrondis' },
                ]}
                onChange={(v) => set({ modules: v })}
                stretch
              />
              <SegmentedControl
                label="Coins"
                value={style.eyes}
                options={[
                  { value: 'square', label: 'Carrés' },
                  { value: 'rounded', label: 'Arrondis' },
                  { value: 'circle', label: 'Ronds' },
                ]}
                onChange={(v) => set({ eyes: v })}
                stretch
              />
              <SegmentedControl
                label="Couleur des coins"
                value={style.eyeInk === style.qrInk ? 'ink' : 'accent'}
                options={[
                  { value: 'ink', label: 'Comme le QR' },
                  { value: 'accent', label: "Couleur d'accent" },
                ]}
                onChange={(v) => set({ eyeColor: v })}
                stretch
              />
              <Swatches
                label="Encre du QR"
                value={design.qrInk}
                styleDefault={style.qrInk}
                colors={INK_SWATCHES}
                onChange={(qrInk) => set({ qrInk })}
              />
              <SwitchRow
                id="qr-logo-center"
                label={brand.logoUrl ? 'Logo au centre du QR' : 'Initiale au centre du QR'}
                checked={design.logoCenter}
                onChange={(logoCenter) => set({ logoCenter })}
              />
              <div
                role="status"
                className={cn(
                  'flex items-start gap-2.5 rounded-md px-3 py-2 text-xs leading-relaxed',
                  readability.level === 'excellent' && 'bg-emerald-50 text-emerald-900',
                  readability.level === 'good' && 'bg-amber-50 text-amber-900',
                  readability.level === 'risky' && 'bg-red-50 text-red-900'
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'mt-1 h-2 w-2 shrink-0 rounded-full',
                    readability.level === 'excellent' && 'bg-emerald-600',
                    readability.level === 'good' && 'bg-amber-600',
                    readability.level === 'risky' && 'bg-red-600'
                  )}
                />
                <span>
                  <strong>Lisibilité : {readability.label}.</strong> {readability.message}
                </span>
              </div>
            </SettingsGroup>

            <SettingsGroup title="Textes">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Message</p>
                <div role="radiogroup" aria-label="Message" className="grid gap-1.5">
                  {QR_MESSAGES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={design.message === m.id}
                      onClick={() => set({ message: m.id })}
                      className={cn(
                        'rounded-md border px-3 py-2 text-left text-sm transition-colors',
                        design.message === m.id ? 'border-foreground bg-muted font-medium' : 'border-border hover:bg-muted/60'
                      )}
                    >
                      {m.fr}
                    </button>
                  ))}
                </div>
              </div>
              <SegmentedControl
                label="Numéro de table"
                value={style.number}
                options={[
                  { value: 'large', label: 'Grand' },
                  { value: 'badge', label: 'Pastille' },
                  { value: 'discreet', label: 'Discret' },
                ]}
                onChange={(v) => set({ number: v })}
                stretch
              />
              <SwitchRow id="qr-bilingual" label="Ajouter l'anglais" checked={design.bilingual} onChange={(bilingual) => set({ bilingual })} />
              {brand.logoUrl && (
                <SwitchRow
                  id="qr-logo-header"
                  label="Logo en tête (sinon le nom)"
                  checked={design.logoHeader}
                  onChange={(logoHeader) => set({ logoHeader })}
                />
              )}
            </SettingsGroup>

            <SettingsGroup title="Couleur d'accent">
              <Swatches
                label="Accent"
                hideLabel
                value={design.accent}
                styleDefault={style.accent}
                colors={ACCENT_SWATCHES}
                onChange={(accent) => set({ accent })}
              />
              {hasOverrides && (
                <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2" onClick={() => set(STYLE_OVERRIDES_RESET)}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Revenir au style d'origine
                </Button>
              )}
            </SettingsGroup>

            <SettingsGroup title="Infos en plus" hint={design.format === 'a6' ? undefined : 'Sur le chevalet A6 seulement.'}>
              <SwitchRow id="qr-noapp" label="Sans appli, sans inscription" checked={design.noApp} onChange={(noApp) => set({ noApp })} />
              <SwitchRow id="qr-steps" label="Étapes illustrées" hint="Scannez · Commandez · Savourez" checked={design.steps} onChange={(steps) => set({ steps })} />
              <SwitchRow id="qr-payments" label="Moyens de paiement" hint="CB, Apple Pay, Google Pay, titres-resto" checked={design.payments} onChange={(payments) => set({ payments })} />
              <SwitchRow id="qr-review" label="Avis Google" hint="Rappel discret en fin de repas" checked={design.review} onChange={(review) => set({ review })} />
              <SwitchRow id="qr-wifi" label="Wi-Fi" checked={design.wifi} onChange={(wifi) => set({ wifi })} />
              {design.wifi && (
                <div className="grid grid-cols-2 gap-2">
                  <Input aria-label="Nom du réseau Wi-Fi" placeholder="Réseau" value={design.wifiName} maxLength={40} onChange={(e) => set({ wifiName: e.target.value })} />
                  <Input aria-label="Mot de passe Wi-Fi" placeholder="Mot de passe" value={design.wifiPassword} maxLength={40} onChange={(e) => set({ wifiPassword: e.target.value })} />
                </div>
              )}
              <SwitchRow id="qr-instagram" label="Instagram" checked={design.instagram} onChange={(instagram) => set({ instagram })} />
              {design.instagram && (
                <Input aria-label="Compte Instagram" placeholder="@votrecompte" value={design.instagramHandle} maxLength={40} onChange={(e) => set({ instagramHandle: e.target.value })} />
              )}
              <SwitchRow id="qr-shorturl" label="Lien de secours" hint="L'adresse du QR, si le scan échoue" checked={design.shortUrl} onChange={(shortUrl) => set({ shortUrl })} />
            </SettingsGroup>

            <p className="text-xs text-muted-foreground">Réglages mémorisés pour cet établissement, sur ce navigateur.</p>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SettingsGroup({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  stretch = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  stretch?: boolean;
}) {
  return (
    <div className={cn('space-y-1.5', stretch && 'w-full')}>
      {stretch && <p className="text-xs font-medium text-muted-foreground">{label}</p>}
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-8 rounded-md px-3 text-sm font-medium transition-colors',
              stretch && 'flex-1 px-2',
              value === o.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatches({
  label,
  hideLabel = false,
  value,
  styleDefault,
  colors,
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  /** Couleur choisie ; null = celle du style. */
  value: string | null;
  styleDefault: string;
  colors: string[];
  onChange: (color: string | null) => void;
}) {
  const swatch = (color: string, selected: boolean, onClick: () => void, name: string) => (
    <button
      key={name}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={name}
      title={name}
      onClick={onClick}
      className={cn('h-8 w-8 rounded-full p-0.5 ring-offset-background transition-shadow', selected ? 'ring-2 ring-foreground' : 'hover:ring-1 hover:ring-border')}
    >
      <span className="block h-full w-full rounded-full border border-black/10" style={{ background: color }} />
    </button>
  );
  return (
    <div className="space-y-1.5">
      {!hideLabel && <p className="text-xs font-medium text-muted-foreground">{label}</p>}
      <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
        {swatch(styleDefault, value === null, () => onChange(null), 'Couleur du style')}
        {colors.map((c) => swatch(c, value === c, () => onChange(c), c))}
        <label
          className={cn(
            'relative h-8 w-8 cursor-pointer rounded-full border border-dashed border-border ring-offset-background focus-within:ring-2 focus-within:ring-ring',
            value !== null && !colors.includes(value) && 'ring-2 ring-foreground'
          )}
          style={value !== null && !colors.includes(value) ? { background: value } : undefined}
          title="Autre couleur"
        >
          <span className="sr-only">Autre couleur</span>
          <span className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground" aria-hidden="true">
            +
          </span>
          <input
            type="color"
            value={value ?? styleDefault}
            onChange={(e) => onChange(e.target.value.toLowerCase())}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="cursor-pointer space-y-0.5">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      </Label>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

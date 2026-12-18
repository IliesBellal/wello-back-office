import { useState, useRef, useMemo } from 'react';
import { ImageSourceMenu } from '@/components/shared/ImageSourceMenu';
import type { ImageInput } from '@/lib/imageInput';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { PageContainer, ConfirmDialog } from '@/components/shared';
import { DuplicateNameDialog } from '@/components/shared/DuplicateNameDialog';
import { useDuplicateNameConfirm } from '@/hooks/useDuplicateNameConfirm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PriceInput } from '@/components/shared/PriceInput';
import { parsePriceInput } from '@/utils/priceInputUtils';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Plus, Trash2, Edit, ChevronLeft, Settings2, GripVertical, ImagePlus, Loader2, Search, MoreVertical, Copy } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAttributesData } from '@/hooks/useAttributesData';
import { Attribute, AttributeOption } from '@/types/menu';
import { Skeleton } from '@/components/ui/skeleton';
import { getCompatibleUnits as getCompatibleUnitsForBaseUnit } from '@/utils/unitConversions';
import { useToast } from '@/hooks/use-toast';
import { menuService } from '@/services/menuService';
import {
  DndContext,
  closestCenter,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

// ─── helpers ─────────────────────────────────────────────────────────────────

const formatPrice = (cents: number) => (cents / 100).toFixed(2);
// parsePriceInput gere la virgule comme separateur decimal et le champ vide (=> 0)
const parsePrice = (value: string) => parsePriceInput(value);

const getOptionPrice = (opt: AttributeOption) =>
  opt.extra_price !== undefined ? opt.extra_price : (opt.price ?? 0);

const getAttrType = (attr: Attribute) => {
  if (attr.type === 'QUANTITY') return 'Quantité';
  return attr.min === attr.max && attr.max === 1 ? 'Radio' : 'Checkbox';
};

const getOptionCost = (option: AttributeOption, components: any[]): number => {
  if (!option.component_id || !option.quantity) return 0;
  const component = components.find(c => c.component_id === option.component_id);
  if (!component || !component.purchase_cost) return 0;
  return Math.round(component.purchase_cost * option.quantity);
};

// ─── empty form ───────────────────────────────────────────────────────────────

const emptyForm = (): Partial<Attribute> => ({
  name: '',
  title: '',
  type: 'CHECK',
  min: 0,
  max: 1,
  options: [],
});

// Brouillon d'un nouveau groupe à partir d'un groupe existant : rien n'est créé
// tant que l'utilisateur n'enregistre pas. Les options perdent leur id (ce sont
// de nouvelles lignes) mais gardent image, supplément, ingrédient et quantité.
const buildCopyDraft = (source: Attribute): Partial<Attribute> => {
  const baseName = source.name?.trim() || source.title;
  return {
    name: `${baseName} (copie)`,
    title: source.title,
    type: source.type,
    min: source.min,
    max: source.max,
    options: (source.options as AttributeOption[]).map((o, i) => ({
      id: '',
      title: o.title,
      price: o.price,
      extra_price: o.extra_price,
      max_quantity: o.max_quantity,
      component_id: o.component_id,
      quantity: o.quantity,
      unit_of_measure_id: o.unit_of_measure_id,
      image_url: o.image_url,
      order: i,
    })),
  };
};

// ─── attribute list view ─────────────────────────────────────────────────────

interface ListViewProps {
  attributes: Attribute[];
  components: any[];
  onNew: () => void;
  onEdit: (attr: Attribute) => void;
  onDuplicate: (attr: Attribute) => void;
  onDelete: (attr: Attribute) => void;
}

function ListView({ attributes, components, onNew, onEdit, onDuplicate, onDelete }: ListViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {attributes.length} groupe{attributes.length !== 1 ? 's' : ''} d'options
        </p>
        <Button className="bg-gradient-primary" onClick={onNew}>
          <Plus className="w-4 h-4 mr-2" />
          Nouveau groupe
        </Button>
      </div>

      {attributes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center gap-3">
            <Settings2 className="w-10 h-10 text-muted-foreground opacity-40" />
            <p className="text-muted-foreground">Aucun groupe d'options pour l'instant.</p>
            <Button className="bg-gradient-primary mt-2" onClick={onNew}>
              <Plus className="w-4 h-4 mr-2" />
              Créer mon premier groupe
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {attributes.map((attr) => (
            <Card key={attr.id} className="flex flex-col">
              <CardHeader className="flex flex-row items-start justify-between pb-2">
                <div className="space-y-1">
                  <CardTitle className="text-base">{attr.name?.trim() || attr.title}</CardTitle>
                  {attr.name?.trim() && attr.title && attr.title !== attr.name && (
                    <p className="text-sm text-muted-foreground">{attr.title}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs">
                      {getAttrType(attr)}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Min: {attr.min} · Max: {attr.max}
                    </span>
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Actions du groupe ${attr.name?.trim() || attr.title}`}
                    >
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="bg-popover">
                    <DropdownMenuItem onClick={() => onEdit(attr)}>
                      <Edit className="w-4 h-4 mr-2" />
                      Modifier
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDuplicate(attr)}>
                      <Copy className="w-4 h-4 mr-2" />
                      Copier
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => onDelete(attr)}
                      className="text-destructive focus:text-destructive"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Supprimer
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="rounded-lg border border-border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="text-xs h-8">Option</TableHead>
                        <TableHead className="text-xs h-8 text-right">Supplément</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(attr.options || []).map((opt) => {
                        const price = getOptionPrice(opt);
                        const cost = getOptionCost(opt, components);
                        return (
                          <TableRow key={opt.id}>
                            <TableCell className="text-sm py-2">{opt.title}</TableCell>
                            <TableCell className="text-sm py-2 text-right font-mono">
                              <div className="flex flex-col items-end gap-0.5">
                                {price > 0 ? (
                                  <span className="text-primary font-medium">+{formatPrice(price)} €</span>
                                ) : (
                                  <span className="text-muted-foreground">Gratuit</span>
                                )}
                                {cost > 0 && (
                                  <span className="text-xs text-muted-foreground">Coût: {formatPrice(cost)} €</span>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── sortable option row ──────────────────────────────────────────────────────

interface SortableOptionRowProps {
  sortableId: string;
  option: AttributeOption;
  components: any[];
  compatibleUnits: any[];
  showMaxQuantity?: boolean;
  onUpdate: (field: keyof AttributeOption, value: unknown) => void;
  onRemove: () => void;
  onImageUploaded?: () => void;
}

const MAX_OPTION_IMAGE_SIZE = 2 * 1024 * 1024; // 2 Mo
const VALID_OPTION_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function SortableOptionRow({
  sortableId,
  option,
  components,
  compatibleUnits,
  showMaxQuantity,
  onUpdate,
  onRemove,
  onImageUploaded,
}: SortableOptionRowProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({
    id: sortableId,
  });
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    opacity: isDragging ? 0.5 : 1,
    transition: isDragging ? 'none' : 'all 0.2s ease',
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !option.id) return;

    if (!VALID_OPTION_IMAGE_TYPES.includes(file.type)) {
      toast({
        title: 'Format invalide',
        description: 'Veuillez sélectionner un fichier JPG, PNG ou WebP.',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > MAX_OPTION_IMAGE_SIZE) {
      toast({
        title: 'Fichier trop volumineux',
        description: `La taille maximale autorisée est de 2 Mo. Votre fichier fait ${(file.size / 1024 / 1024).toFixed(2)} Mo.`,
        variant: 'destructive',
      });
      return;
    }

    await uploadOptionImage(file);
  };

  // Fichier validé ci-dessus, ou image de la banque / « Mes images ».
  const uploadOptionImage = async (image: ImageInput) => {
    if (!option.id) return;
    setIsUploadingImage(true);
    try {
      const result = await menuService.uploadAttributeOptionImage(option.id, image);
      onUpdate('image_url', result.image_url);
      onImageUploaded?.();
    } catch (error) {
      toast({
        title: 'Erreur',
        description: error instanceof Error ? error.message : "Impossible d'envoyer l'image de l'option.",
        variant: 'destructive',
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  return (
    <TableRow ref={setNodeRef} style={style} className={isDragging ? 'bg-muted/50' : ''}>
      <TableCell className="cursor-grab active:cursor-grabbing pl-2 w-8" {...attributes} {...listeners}>
        <GripVertical className="w-4 h-4 text-muted-foreground" />
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          {option.image_url ? (
            <img
              src={option.image_url}
              alt={option.title}
              className="w-10 h-10 rounded-md object-cover border border-border flex-shrink-0"
            />
          ) : null}
          {isUploadingImage ? (
            <div className="w-8 h-8 flex items-center justify-center flex-shrink-0">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ImageSourceMenu
              onDevice={() => fileInputRef.current?.click()}
              onPick={uploadOptionImage}
              disabled={!option.id}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="w-8 h-8 flex-shrink-0"
                disabled={!option.id}
                title={option.id ? "Changer l'image de l'option" : "Enregistrez l'option avant d'ajouter une image"}
              >
                <ImagePlus className="w-4 h-4 text-muted-foreground" />
              </Button>
            </ImageSourceMenu>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp"
            onChange={handleImageSelect}
            disabled={isUploadingImage}
            className="hidden"
          />
        </div>
      </TableCell>
      <TableCell>
        <Input
          value={option.title}
          onChange={e => onUpdate('title', e.target.value)}
          placeholder="Ex: Grande, Olive…"
        />
      </TableCell>
      <TableCell>
        <PriceInput
          value={getOptionPrice(option)}
          valueInCents
          onChange={e => {
            const cents = parsePrice(e.target.value);
            onUpdate('price', cents);
            onUpdate('extra_price', cents);
          }}
        />
      </TableCell>
      {showMaxQuantity && (
        <TableCell>
          <Input
            type="number"
            min={1}
            value={option.max_quantity ?? 1}
            onChange={e => onUpdate('max_quantity', parseInt(e.target.value) || 1)}
            placeholder="1"
          />
        </TableCell>
      )}
      <TableCell>
        <Select
          value={option.component_id || 'none'}
          onValueChange={value => {
            if (value === 'none') {
              onUpdate('component_id', undefined);
              onUpdate('quantity', undefined);
              onUpdate('unit_of_measure_id', undefined);
            } else {
              onUpdate('component_id', value);
            }
          }}
        >
          <SelectTrigger className="h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Aucun</SelectItem>
            {components.map(comp => (
              <SelectItem key={comp.component_id} value={comp.component_id}>
                {comp.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        <Input
          type="number"
          step="0.01"
          min={0}
          value={option.quantity ?? ''}
          onChange={e => onUpdate('quantity', parseFloat(e.target.value) || undefined)}
          placeholder="0"
          disabled={!option.component_id}
        />
      </TableCell>
      <TableCell>
        <Select
          value={option.unit_of_measure_id?.toString() || 'none'}
          onValueChange={value => {
            if (value === 'none') {
              onUpdate('unit_of_measure_id', undefined);
            } else {
              onUpdate('unit_of_measure_id', value);
            }
          }}
          disabled={!option.component_id}
        >
          <SelectTrigger className="h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Aucune</SelectItem>
            {compatibleUnits.map(unit => (
              <SelectItem key={unit.id} value={unit.id.toString()}>
                {unit.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="text-sm font-medium text-muted-foreground">
        {option.component_id && option.quantity ? formatPrice(getOptionCost(option, components)) : '—'}
      </TableCell>
      <TableCell>
        <Button variant="ghost" size="sm" onClick={onRemove}>
          <Trash2 className="w-4 h-4 text-destructive" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

// ─── attribute form view ──────────────────────────────────────────────────────

interface FormViewProps {
  initial?: Attribute;
  /** Brouillon pré-rempli (copie d'un groupe) : le formulaire crée un nouveau groupe. */
  draft?: Partial<Attribute>;
  onSave: (data: Partial<Attribute>) => void;
  onCancel: () => void;
  onOptionImageUploaded?: () => void;
}

function FormView({ initial, draft, onSave, onCancel, onOptionImageUploaded }: FormViewProps) {
  const { components, units, componentCategories } = useAttributesData();

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    componentCategories.forEach(cat => {
      map.set(cat.category_id, cat.category_name || cat.category || '');
    });
    return map;
  }, [componentCategories]);

  const getComponentCategoryName = (comp: { category_id?: string; category?: string }) =>
    (comp.category_id && categoryNameById.get(comp.category_id)) || comp.category || '';

  const sortedComponentCategories = useMemo(
    () => [...componentCategories].sort((a, b) =>
      (a.category_name || a.category || '').localeCompare(b.category_name || b.category || '')
    ),
    [componentCategories]
  );

  const [formData, setFormData] = useState<Partial<Attribute>>(
    initial
      ? { ...initial, options: (initial.options || []).map(o => ({ ...o })) }
      : draft ?? emptyForm()
  );

  const getOptionRowId = (option: AttributeOption, index: number) =>
    option.id && option.id.trim().length > 0 ? `opt-${option.id}` : `tmp-${index}`;

  const handleAddOption = () => {
    setFormData(prev => ({
      ...prev,
      options: [
        ...(prev.options || []),
        { id: '', title: '', price: 0, extra_price: 0 },
      ],
    }));
  };

  const handleRemoveOption = (optionIndex: number) => {
    setFormData(prev => ({
      ...prev,
      options: (prev.options || []).filter((_, idx) => idx !== optionIndex),
    }));
  };

  const handleUpdateOption = (optionIndex: number, field: keyof AttributeOption, value: unknown) => {
    setFormData(prev => ({
      ...prev,
      options: (prev.options || []).map((o, idx) => {
        if (idx === optionIndex) {
          const updated = { ...o, [field]: value };
          
          // Auto-fill option title from selected component if empty
          if (field === 'component_id' && value && value !== 'none') {
            const selectedComponent = components.find(c => c.component_id === value);
            if (selectedComponent && !updated.title?.trim()) {
              updated.title = selectedComponent.name;
            }
          }
          
          return updated;
        }
        return o;
      }),
    }));
  };

  // Get compatible units for a component
  const getCompatibleUnitsForComponent = (componentId: string) => {
    const component = components.find(c => c.component_id === componentId);
    if (!component) return units || [];
    const componentUnitId = component.unit_of_measure_id || component.unit_id;
    const componentUnit = (units || []).find(u => u.id === componentUnitId || u.id.toString() === componentUnitId?.toString());
    if (!componentUnit) return [];

    const compatibleUnits = getCompatibleUnitsForBaseUnit(componentUnitId, units || []);
    return compatibleUnits.length > 0 ? compatibleUnits : [componentUnit];
  };

  const handleOptionDragEnd = (event: any) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const options = formData.options || [];
    const activeIndex = options.findIndex((o, idx) => getOptionRowId(o, idx) === active.id);
    const overIndex = options.findIndex((o, idx) => getOptionRowId(o, idx) === over.id);

    if (activeIndex === -1 || overIndex === -1) return;

    const newOptions = [...options];
    const [movedOption] = newOptions.splice(activeIndex, 1);
    newOptions.splice(overIndex, 0, movedOption);

    setFormData(prev => ({
      ...prev,
      options: newOptions.map((o, i) => ({ ...o, order: i })),
    }));
  };

  const [showBatchSelector, setShowBatchSelector] = useState(false);
  const [selectedComponents, setSelectedComponents] = useState<Set<string>>(new Set());
  const [batchSearchQuery, setBatchSearchQuery] = useState('');
  const [batchCategoryFilter, setBatchCategoryFilter] = useState('all');

  const closeBatchSelector = () => {
    setShowBatchSelector(false);
    setSelectedComponents(new Set());
    setBatchSearchQuery('');
    setBatchCategoryFilter('all');
  };

  const filteredBatchComponents = useMemo(() => {
    const query = batchSearchQuery.trim().toLowerCase();
    return components.filter(comp => {
      const matchesSearch = !query || comp.name.toLowerCase().includes(query);
      const matchesCategory = batchCategoryFilter === 'all' || comp.category_id === batchCategoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [components, batchSearchQuery, batchCategoryFilter]);

  const handleBatchSelectComponents = () => {
    if (selectedComponents.size === 0) return;

    const newOptions = Array.from(selectedComponents).map(componentId => {
      const component = components.find(c => c.component_id === componentId);
      return {
        id: '',
        title: component?.name || '',
        price: 0,
        extra_price: 0,
        component_id: componentId,
        order: (formData.options?.length || 0) + Array.from(selectedComponents).indexOf(componentId),
      };
    });

    setFormData(prev => ({
      ...prev,
      options: [...(prev.options || []), ...newOptions],
    }));

    closeBatchSelector();
  };

  const isEditing = !!initial;
  const canSave = 
    (formData.name?.trim() ?? '').length > 0 &&
    (formData.title?.trim() ?? '').length > 0 &&
    (formData.options?.length ?? 0) > 0;

  return (
    <div className="space-y-6 max-w-full">
      <button
        onClick={onCancel}
        className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        Retour à la liste
      </button>

      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? 'Modifier le groupe' : 'Nouveau groupe d\'options'}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Name (Staff-only) */}
          <div className="space-y-2">
            <Label htmlFor="attr-name">Nom (interne)</Label>
            <Input
              id="attr-name"
              value={formData.name ?? ''}
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Pizza Size (visible uniquement par le restaurateur)"
              className="text-sm"
            />
          </div>

          {/* Title (Client-visible) */}
          <div className="space-y-2">
            <Label htmlFor="attr-title">Titre visible aux clients</Label>
            <Input
              id="attr-title"
              value={formData.title ?? ''}
              onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
              placeholder="Ex: Taille Pizza, Suppléments…"
            />
          </div>

          {/* Min / Max / Mode de choix */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="attr-min">Sélection minimum</Label>
              <Input
                id="attr-min"
                type="number"
                min={0}
                value={formData.min ?? 0}
                onChange={e => setFormData(prev => ({ ...prev, min: parseInt(e.target.value) || 0 }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="attr-max">Sélection maximum</Label>
              <Input
                id="attr-max"
                type="number"
                min={1}
                value={formData.max ?? 1}
                onChange={e => setFormData(prev => ({ ...prev, max: parseInt(e.target.value) || 1 }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="attr-choice-mode">Mode de choix</Label>
              <Select
                value={formData.type === 'QUANTITY' ? 'QUANTITY' : 'CHECK'}
                onValueChange={value => setFormData(prev => ({ ...prev, type: value as 'CHECK' | 'QUANTITY' }))}
              >
                <SelectTrigger id="attr-choice-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CHECK">Cocher les options</SelectItem>
                  <SelectItem value="QUANTITY">Choisir une quantité par option</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            {formData.type === 'QUANTITY'
              ? 'Le client choisit une quantité pour chaque option (ex : 2 boules vanille, 1 boule chocolat).'
              : formData.min === formData.max && formData.max === 1
              ? 'Type : Radio — sélection unique obligatoire'
              : formData.min === 0
              ? 'Type : Checkbox — sélection multiple optionnelle'
              : 'Type : Checkbox — sélection multiple obligatoire'}
          </p>

          {/* Options */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <Label>Options</Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowBatchSelector(true)}
                  className="w-full sm:w-auto"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Sélectionner des ingrédients
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddOption}
                  className="w-full sm:w-auto"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Ajouter une option
                </Button>
              </div>
            </div>

            {(formData.options ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border rounded-lg">
                Aucune option — cliquez sur "Ajouter" pour commencer
              </p>
            ) : (
              <DndContext onDragEnd={handleOptionDragEnd}>
                <div className="rounded-lg border border-border overflow-hidden -mx-6 px-6">
                  <div className="overflow-x-auto -mx-6">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30">
                          <TableHead className="w-8" />
                          <TableHead className="w-20">Image</TableHead>
                          <TableHead className="min-w-[120px]">Nom de l'option</TableHead>
                          <TableHead className="min-w-[100px]">Supplément (€)</TableHead>
                          {formData.type === 'QUANTITY' && (
                            <TableHead className="min-w-[110px]">Qté max. client</TableHead>
                          )}
                          <TableHead className="min-w-[150px]">Ingrédient (optionnel)</TableHead>
                          <TableHead className="min-w-[100px]">Quantité</TableHead>
                          <TableHead className="min-w-[130px]">Unité de mesure</TableHead>
                          <TableHead className="min-w-[90px]">Coût (€)</TableHead>
                          <TableHead className="w-12" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <SortableContext items={(formData.options ?? []).map((o, idx) => getOptionRowId(o, idx))} strategy={verticalListSortingStrategy}>
                          {(formData.options ?? []).map((option, index) => {
                            const sortableId = getOptionRowId(option, index);
                            const compatibleUnits = option.component_id ? getCompatibleUnitsForComponent(option.component_id) : [];
                            return (
                              <SortableOptionRow
                                key={sortableId}
                                sortableId={sortableId}
                                option={option}
                                components={components}
                                compatibleUnits={compatibleUnits}
                                showMaxQuantity={formData.type === 'QUANTITY'}
                                onUpdate={(field, value) => handleUpdateOption(index, field, value)}
                                onRemove={() => handleRemoveOption(index)}
                                onImageUploaded={onOptionImageUploaded}
                              />
                            );
                          })}
                        </SortableContext>
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </DndContext>
            )}
          </div>

          {/* Batch Ingredient Selector Dialog */}
          <Dialog open={showBatchSelector} onOpenChange={open => { if (!open) closeBatchSelector(); else setShowBatchSelector(true); }}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Sélectionner des ingrédients</DialogTitle>
                <DialogDescription>
                  Sélectionnez les ingrédients à ajouter comme options. Le nom de l'ingrédient sera utilisé comme nom de l'option.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      value={batchSearchQuery}
                      onChange={e => setBatchSearchQuery(e.target.value)}
                      placeholder="Rechercher un ingrédient…"
                      className="pl-8 h-9"
                    />
                  </div>
                  <Select value={batchCategoryFilter} onValueChange={setBatchCategoryFilter}>
                    <SelectTrigger className="w-[160px] h-9">
                      <SelectValue placeholder="Catégorie" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Toutes catégories</SelectItem>
                      {sortedComponentCategories.map(cat => (
                        <SelectItem key={cat.category_id} value={cat.category_id}>
                          {cat.category_name || cat.category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 max-h-[350px] overflow-y-auto">
                  {filteredBatchComponents.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">Aucun ingrédient trouvé</p>
                  ) : (
                    filteredBatchComponents.map(comp => (
                      <label key={comp.component_id} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted/50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedComponents.has(comp.component_id)}
                          onChange={e => {
                            const newSelected = new Set(selectedComponents);
                            if (e.target.checked) {
                              newSelected.add(comp.component_id);
                            } else {
                              newSelected.delete(comp.component_id);
                            }
                            setSelectedComponents(newSelected);
                          }}
                          className="w-4 h-4 rounded"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{comp.name}</p>
                          {getComponentCategoryName(comp) && (
                            <p className="text-xs text-muted-foreground truncate">{getComponentCategoryName(comp)}</p>
                          )}
                        </div>
                      </label>
                    ))
                  )}
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={closeBatchSelector}>
                  Annuler
                </Button>
                <Button
                  onClick={handleBatchSelectComponents}
                  className="bg-gradient-primary"
                  disabled={selectedComponents.size === 0}
                >
                  Ajouter {selectedComponents.size > 0 ? `(${selectedComponents.size})` : ''}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={onCancel} className="flex-1">
              Annuler
            </Button>
            <Button
              onClick={() => onSave(formData)}
              className="flex-1 bg-gradient-primary"
              disabled={!canSave}
            >
              {isEditing ? 'Enregistrer les modifications' : 'Créer le groupe'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── skeleton ─────────────────────────────────────────────────────────────────

function PageSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-24 mt-1" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-24 w-full rounded-lg" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

type ViewMode = 'list' | 'new' | { editing: Attribute } | { copying: Partial<Attribute> };

export default function AttributesPage() {
  const { attributes, components, loading, createAttribute, updateAttributeData, deleteAttribute, refreshAttributes } = useAttributesData();
  const [view, setView] = useState<ViewMode>('list');
  const [deletingAttribute, setDeletingAttribute] = useState<Attribute | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const { runWithDuplicateConfirm, duplicateDialogProps } = useDuplicateNameConfirm();

  const handleDeleteAttribute = async () => {
    if (!deletingAttribute) return;
    try {
      await deleteAttribute(deletingAttribute.id);
      setShowDeleteDialog(false);
      setDeletingAttribute(null);
    } catch (error) {
      console.error('Error deleting attribute:', error);
    }
  };

  const handleDelete = (attr: Attribute) => {
    setDeletingAttribute(attr);
    setShowDeleteDialog(true);
  };

  const handleSave = async (data: Partial<Attribute>) => {
    // Requête figée : en cas de doublon de nom, la boîte de confirmation la
    // rejoue à l'identique — c'est ce qu'attend la confirmation côté API.
    const submitSave = async () => {
      if (view === 'new' || (typeof view === 'object' && 'copying' in view)) {
        await createAttribute(data);
      } else if (typeof view === 'object') {
        await updateAttributeData(view.editing.id, data);
      }
      setView('list');
    };

    try {
      await runWithDuplicateConfirm(submitSave);
    } catch (error) {
      // Autres erreurs : déjà signalées par le toast automatique d'apiClient —
      // on garde le formulaire ouvert pour corriger et réessayer.
      console.error('Error saving attribute:', error);
    }
  };

  return (
    <DashboardLayout>
      <DuplicateNameDialog {...duplicateDialogProps} />
      <PageContainer
        header={
          <div>
            <h1 className="text-2xl font-bold text-foreground">Options &amp; Suppléments</h1>
            <p className="text-muted-foreground mt-1">
              Gérez les groupes d'options réutilisables à associer à vos produits.
            </p>
          </div>
        }
      >
        {loading ? (
          <PageSkeleton />
        ) : view === 'list' ? (
          <>
            <ListView
              attributes={attributes}
              components={components}
              onNew={() => setView('new')}
              onEdit={(attr) => setView({ editing: attr })}
              onDuplicate={(attr) => setView({ copying: buildCopyDraft(attr) })}
              onDelete={handleDelete}
            />
            <ConfirmDialog
              open={showDeleteDialog}
              onOpenChange={setShowDeleteDialog}
              title="Supprimer le groupe d'options"
              description={deletingAttribute ? `Êtes-vous absolument certain de vouloir supprimer le groupe "${deletingAttribute.title}" ? Cette action est définitive et irrévocable.` : ''}
              onConfirm={handleDeleteAttribute}
              confirmText="Supprimer"
              cancelText="Annuler"
              isDangerous={true}
            />
          </>
        ) : (
          <FormView
            initial={typeof view === 'object' && 'editing' in view ? view.editing : undefined}
            draft={typeof view === 'object' && 'copying' in view ? view.copying : undefined}
            onSave={handleSave}
            onCancel={() => setView('list')}
            onOptionImageUploaded={refreshAttributes}
          />
        )}
      </PageContainer>
    </DashboardLayout>
  );
}

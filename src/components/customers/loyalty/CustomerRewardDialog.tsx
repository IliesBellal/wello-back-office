import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  createCustomerReward,
  describeRewardError,
  getProducts,
  type LoyaltyRewardType,
  type LoyaltySelectionProduct,
} from '@/services/customersService';
import { ProductChecklist } from './ProductChecklist';

interface CustomerRewardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  customerName?: string;
  onCreated: () => void;
}

const MOTIVES = ['Geste commercial', 'Attente au service', 'Anniversaire', 'Erreur sur la commande'];

/**
 * « Offrir une récompense » depuis la fiche client : produit offert, réduction
 * en euros ou en %, avec validité et motif. Le client la retrouve à sa
 * prochaine commande, en caisse comme sur ScanNOrder.
 */
export function CustomerRewardDialog({ open, onOpenChange, customerId, customerName, onCreated }: CustomerRewardDialogProps) {
  const { toast } = useToast();
  const [rewardType, setRewardType] = useState<LoyaltyRewardType>('free_product');
  const [value, setValue] = useState(0);
  const [productIds, setProductIds] = useState<string[]>([]);
  const [validityDays, setValidityDays] = useState(90);
  const [minOrder, setMinOrder] = useState(0);
  const [note, setNote] = useState('');
  const [products, setProducts] = useState<LoyaltySelectionProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRewardType('free_product');
    setValue(0);
    setProductIds([]);
    setValidityDays(90);
    setMinOrder(0);
    setNote('');
    if (products.length === 0) {
      setProductsLoading(true);
      getProducts()
        .then(setProducts)
        .catch(() => setProducts([]))
        .finally(() => setProductsLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validationError = (): string | null => {
    if (rewardType === 'free_product' && productIds.length === 0) return 'Choisissez au moins un produit offert.';
    if (rewardType === 'fixed_discount' && !(value > 0)) return 'La réduction doit être supérieure à 0 €.';
    if (rewardType === 'percent_discount' && !(value > 0 && value <= 100)) return 'Le pourcentage doit être entre 1 et 100.';
    if (!(validityDays >= 0)) return 'La validité doit être positive (0 = sans date de fin).';
    return null;
  };

  const handleSave = async () => {
    const error = validationError();
    if (error) {
      toast({ title: 'Récompense incomplète', description: error, variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      await createCustomerReward(customerId, {
        reward_type: rewardType,
        reward_value:
          rewardType === 'fixed_discount' ? Math.round(value * 100) : rewardType === 'percent_discount' ? Math.round(value) : 0,
        product_ids: rewardType === 'free_product' ? productIds : [],
        validity_days: Math.round(validityDays),
        min_order_value: Math.round((minOrder || 0) * 100),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast({ title: 'Récompense offerte', description: 'Le client la retrouvera à sa prochaine commande.' });
      onOpenChange(false);
      onCreated();
    } catch (err) {
      toast({ title: 'Erreur', description: describeRewardError(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Offrir une récompense</DialogTitle>
          <DialogDescription>
            {customerName ? `${customerName} la retrouvera` : 'Le client la retrouvera'} à sa prochaine commande, en caisse
            comme sur ScanNOrder.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Type de récompense</Label>
            <Select value={rewardType} onValueChange={(v: LoyaltyRewardType) => setRewardType(v)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="free_product">Produit offert</SelectItem>
                <SelectItem value="fixed_discount">Réduction en euros</SelectItem>
                <SelectItem value="percent_discount">Réduction en pourcentage</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {rewardType === 'free_product' ? (
            <div>
              <Label>Produits au choix (l'unité la moins chère est offerte)</Label>
              <div className="mt-1">
                <ProductChecklist products={products} loading={productsLoading} selected={productIds} onChange={setProductIds} />
              </div>
            </div>
          ) : (
            <div>
              <Label>{rewardType === 'fixed_discount' ? 'Réduction (€)' : 'Réduction (%)'}</Label>
              <Input
                className="mt-1"
                type="number"
                min={0}
                value={value}
                onChange={(e) => setValue(Number.parseFloat(e.target.value) || 0)}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Valable (jours, 0 = sans fin)</Label>
              <Input
                className="mt-1"
                type="number"
                min={0}
                value={validityDays}
                onChange={(e) => setValidityDays(Number.parseInt(e.target.value, 10) || 0)}
              />
            </div>
            <div>
              <Label>Minimum de commande (€)</Label>
              <Input
                className="mt-1"
                type="number"
                min={0}
                value={minOrder}
                onChange={(e) => setMinOrder(Number.parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>

          <div>
            <Label>Motif (facultatif)</Label>
            <div className="mt-1 flex flex-wrap gap-2">
              {MOTIVES.map((m) => (
                <Button key={m} type="button" size="sm" variant={note === m ? 'default' : 'outline'} onClick={() => setNote(m)}>
                  {m}
                </Button>
              ))}
            </div>
            <Textarea className="mt-2" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Précisez si besoin" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Annuler
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Offrir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

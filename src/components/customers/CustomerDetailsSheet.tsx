import { useState, useEffect, type UIEvent } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomerAccountPanel } from "@/components/customers/CustomerAccountPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Phone, Mail, MapPin, ShoppingBag, DollarSign, TrendingUp,
  ExternalLink, Edit2, Crown, Gift, Check, Ban, Loader2, Plus, Trash2
} from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { toast } from "sonner";
import {
  Customer, CustomerOrder, CustomerLoyalty, LoyaltyProgram, Reward,
  getCustomerOrders, getCustomerLoyalty, updateLoyaltyProgress, updateRewardStatus,
  deleteCustomerReward, describeRewardError,
  unblockCustomer, describeBlockCustomerError,
  acquisitionSourceLabels, deliveryTypeLabels
} from "@/services/customersService";
import { CustomerBlockDialog } from "@/components/customers/CustomerBlockDialog";
import { CustomerRewardDialog } from "@/components/customers/loyalty/CustomerRewardDialog";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { useCustomerBlockReasons } from "@/hooks/useCustomerBlockReasons";
import { formatCents } from '@/lib/money';

const ORDERS_PAGE_SIZE = 10;

interface CustomerDetailsSheetProps {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOrderClick?: (orderId: string) => void;
  /** Droit customers.manage : affiche les actions bloquer / débloquer. */
  canManage?: boolean;
  /** Rappelé après un blocage / déblocage, pour recharger la liste. */
  onBlockChange?: () => void;
}

const CustomerDetailsSheet = ({ customer, open, onOpenChange, onOrderClick, canManage = false, onBlockChange }: CustomerDetailsSheetProps) => {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [hasMoreOrders, setHasMoreOrders] = useState(true);
  const [loyalty, setLoyalty] = useState<CustomerLoyalty | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [loadingLoyalty, setLoadingLoyalty] = useState(false);
  const [activeTab, setActiveTab] = useState("general");
  const [editingProgram, setEditingProgram] = useState<string | null>(null);
  const [rewardDialogOpen, setRewardDialogOpen] = useState(false);
  const [rewardToDelete, setRewardToDelete] = useState<Reward | null>(null);
  const [deletingReward, setDeletingReward] = useState(false);
  const [newProgramValue, setNewProgramValue] = useState("");
  const [blockOpen, setBlockOpen] = useState(false);
  const [unblocking, setUnblocking] = useState(false);
  const { labelFor: blockReasonLabel } = useCustomerBlockReasons(open && Boolean(customer?.blocked));

  useEffect(() => {
    if (open && customer) {
      setActiveTab("general");
      setOrders([]);
      setOrdersPage(1);
      setHasMoreOrders(true);
      setLoadingMoreOrders(false);
      setLoyalty(null);
    }
  }, [open, customer]);

  useEffect(() => {
    if (activeTab === "orders" && customer && orders.length === 0) {
      loadOrders(1, false);
    }
    if (activeTab === "loyalty" && customer && !loyalty) {
      loadLoyalty();
    }
  }, [activeTab, customer]);

  const loadOrders = async (page: number, append: boolean) => {
    if (!customer) return;

    if (append) {
      setLoadingMoreOrders(true);
    } else {
      setLoadingOrders(true);
    }

    try {
      const result = await getCustomerOrders(customer.id, { page, limit: ORDERS_PAGE_SIZE });
      setOrders((prev) => (append ? [...prev, ...result.data] : result.data));
      setOrdersPage(result.metadata.currentPage);
      setHasMoreOrders(result.hasMore);
    } catch (error) {
      toast.error("Erreur lors du chargement des commandes");
    } finally {
      if (append) {
        setLoadingMoreOrders(false);
      } else {
        setLoadingOrders(false);
      }
    }
  };

  const handleOrdersScroll = (event: UIEvent<HTMLDivElement>) => {
    if (loadingOrders || loadingMoreOrders || !hasMoreOrders) {
      return;
    }

    const target = event.currentTarget;
    const nearBottom = target.scrollTop + target.clientHeight >= target.scrollHeight - 80;

    if (nearBottom) {
      loadOrders(ordersPage + 1, true);
    }
  };

  const loadLoyalty = async () => {
    if (!customer) return;
    setLoadingLoyalty(true);
    try {
      const data = await getCustomerLoyalty(customer.id);
      setLoyalty(data);
    } catch (error) {
      toast.error("Erreur lors du chargement de la fidélité");
    } finally {
      setLoadingLoyalty(false);
    }
  };

  const handleUnblock = async () => {
    if (!customer) return;

    setUnblocking(true);
    try {
      await unblockCustomer(customer.id);
      toast.success("Client débloqué : il peut de nouveau commander en ligne");
      onBlockChange?.();
    } catch (error) {
      toast.error(describeBlockCustomerError(error));
    } finally {
      setUnblocking(false);
    }
  };

  const getLoyaltyStep = (targetValue: number): number => Math.max(1, targetValue);

  const getMinimumAllowedProgress = (currentValue: number, targetValue: number): number => {
    const step = getLoyaltyStep(targetValue);
    return Math.floor(currentValue / step) * step;
  };

  const parseProgramValue = (value: string): number | null => {
    if (!value.trim()) {
      return null;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isNaN(parsed) ? null : parsed;
  };

  const getRewardsToAdd = (currentValue: number, targetValue: number, nextValue: number): number => {
    const step = getLoyaltyStep(targetValue);
    const currentRewards = Math.floor(currentValue / step);
    const nextRewards = Math.floor(nextValue / step);
    return Math.max(0, nextRewards - currentRewards);
  };

  const getCurrentTierProgress = (currentValue: number, targetValue: number): number => {
    const step = getLoyaltyStep(targetValue);
    return currentValue % step;
  };

  const getCurrentTierPercentage = (currentValue: number, targetValue: number): number => {
    const step = getLoyaltyStep(targetValue);
    const tierProgress = getCurrentTierProgress(currentValue, targetValue);
    return Math.round((tierProgress / step) * 100);
  };

  const handleUpdateProgram = async (program: LoyaltyProgram) => {
    if (!customer || !newProgramValue) return;

    const value = parseProgramValue(newProgramValue);
    if (value === null || value < 0) {
      toast.error("Valeur invalide");
      return;
    }

    const minimumAllowedProgress = getMinimumAllowedProgress(program.current_value, program.target_value);
    if (value < minimumAllowedProgress) {
      toast.error(`Impossible de descendre en dessous de ${minimumAllowedProgress}`);
      return;
    }

    try {
      await updateLoyaltyProgress(customer.id, program.id, value);
      if (value >= program.target_value) {
        toast.success("Récompense débloquée !");
      } else {
        toast.success("Progression mise à jour");
      }
      setEditingProgram(null);
      setNewProgramValue("");
      loadLoyalty();
    } catch (error) {
      toast.error("Erreur lors de la mise à jour");
    }
  };

  const handleDeleteReward = async () => {
    if (!customer || !rewardToDelete) return;
    setDeletingReward(true);
    try {
      await deleteCustomerReward(customer.id, rewardToDelete.id);
      toast.success("Récompense supprimée");
      setRewardToDelete(null);
      loadLoyalty();
    } catch (error) {
      toast.error(describeRewardError(error));
    } finally {
      setDeletingReward(false);
    }
  };

  const rewardStatusLabel: Record<Reward["status"], string> = {
    available: "Disponible",
    used: "Utilisée",
    expired: "Expirée",
    revoked: "Supprimée",
  };

  const handleToggleReward = async (reward: Reward, isAvailable: boolean) => {
    if (!customer) return;

    const nextIsUsed = !isAvailable;

    try {
      await updateRewardStatus(customer.id, reward.id, nextIsUsed);
      toast.success(nextIsUsed ? "Récompense marquée comme utilisée" : "Récompense marquée comme disponible");
      loadLoyalty();
    } catch (error) {
      toast.error("Erreur lors de la mise à jour");
    }
  };

  if (!customer) return null;

  const displayName = customer.first_name 
    ? `${customer.first_name} ${customer.last_name}` 
    : customer.customer_name || "Client";

  const initials = displayName.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
  const memberSince = format(new Date(customer.created_at), "MMMM yyyy", { locale: fr });
  const isVIP = customer.customer_total_spent > 50000;

  const totalSpent = formatCents(customer.customer_total_spent);
  const avgBasket = customer.customer_total_orders > 0 
    ? formatCents(customer.customer_total_spent / customer.customer_total_orders)
    : formatCents(0);

  const fullAddress = customer.address 
    ? `${customer.address.street_number || ""} ${customer.address.street || ""}, ${customer.address.zip_code || ""} ${customer.address.city || ""}`.trim()
    : null;

  const googleMapsUrl = fullAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}` : null;

  return (
    // Keep the customer sheet non-modal so a higher modal (order details) can receive pointer events.
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      {open && (
        // Manual overlay restores "click outside to close" behavior while staying compatible with the stacked order modal.
        <div
          className="fixed inset-0 z-40 bg-black/80"
          onClick={() => onOpenChange(false)}
          aria-hidden="true"
        />
      )}
      <SheetContent className="w-full sm:max-w-xl !p-0 overflow-hidden flex flex-col">
        <div className="shrink-0 border-b border-border bg-background px-6 pt-6 pb-4">
          <SheetHeader className="pb-0 pr-8">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2">
                  <SheetTitle className="text-xl">{displayName}</SheetTitle>
                  {isVIP && (
                    <Badge variant="default" className="bg-amber-500">
                      <Crown className="h-3 w-3 mr-1" />
                      VIP
                    </Badge>
                  )}
                  {customer.blocked && (
                    <Badge variant="destructive">
                      <Ban className="h-3 w-3 mr-1" />
                      Bloqué
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">Membre depuis {memberSince}</p>
              </div>
            </div>
          </SheetHeader>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col px-6 pb-6">
          <TabsList className="mt-4 grid w-full grid-cols-4 shrink-0">
            <TabsTrigger value="general">Général</TabsTrigger>
            <TabsTrigger value="orders">Commandes</TabsTrigger>
            <TabsTrigger value="loyalty">Fidélité</TabsTrigger>
            <TabsTrigger value="account">Compte</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="mt-4 flex-1 min-h-0 overflow-y-auto space-y-4">
            {/* Blocage pour la commande en ligne */}
            {customer.blocked && (
              <Card className="border-destructive/40 bg-destructive/5">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-destructive">
                    <Ban className="h-4 w-4" />
                    Ce client ne peut pas commander en ligne
                  </div>
                  <p className="text-sm">
                    Motif : {blockReasonLabel(customer.blocked_reason_id) ?? "non précisé"}
                  </p>
                  {customer.blocked_comment && (
                    <p className="text-sm text-muted-foreground">{customer.blocked_comment}</p>
                  )}
                  {customer.blocked_at && !Number.isNaN(new Date(customer.blocked_at).getTime()) && (
                    <p className="text-xs text-muted-foreground">
                      Bloqué le {format(new Date(customer.blocked_at), "dd/MM/yyyy")}
                    </p>
                  )}
                  {canManage && (
                    <Button variant="outline" size="sm" onClick={handleUnblock} disabled={unblocking}>
                      {unblocking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Débloquer
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Contact Info */}
            <Card>
              <CardContent className="p-4 space-y-3 flex flex-col sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-3 flex-1">
                  {customer.phone && (
                    <a href={`tel:${customer.phone}`} className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span className="break-all">{customer.phone}</span>
                    </a>
                  )}
                  {customer.email && (
                    <a href={`mailto:${customer.email}`} className="flex items-center gap-3 text-sm hover:text-primary transition-colors">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <span className="break-all">{customer.email}</span>
                    </a>
                  )}
                </div>
                {fullAddress && googleMapsUrl && (
                  <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 text-sm hover:text-primary transition-colors">
                    <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                    <span className="flex-1">{fullAddress}</span>
                    <ExternalLink className="h-3.5 w-3.5 flex-shrink-0" />
                  </a>
                )}
              </CardContent>
            </Card>

            {/* Map Preview */}
            {customer.address?.lat && customer.address?.lng && (
              <Card>
                <CardContent className="p-0">
                  <div className="h-28 sm:h-40 bg-muted rounded-lg flex items-center justify-center relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-primary/5" />
                    <div className="text-center z-10 px-4">
                      <MapPin className="h-6 sm:h-8 w-6 sm:w-8 text-primary mx-auto mb-1 sm:mb-2" />
                      <p className="text-xs sm:text-sm text-muted-foreground">Distance: ~2.5km</p>
                      <Badge variant="outline" className="mt-1 text-xs">Zone de Livraison A</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Card>
                <CardContent className="p-4 text-center">
                  <ShoppingBag className="h-5 w-5 text-primary mx-auto mb-1" />
                  <p className="text-2xl font-bold">{customer.customer_total_orders}</p>
                  <p className="text-xs text-muted-foreground">Commandes</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <DollarSign className="h-5 w-5 text-primary mx-auto mb-1" />
                  <p className="text-lg font-bold">{totalSpent}</p>
                  <p className="text-xs text-muted-foreground">Total dépensé</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4 text-center">
                  <TrendingUp className="h-5 w-5 text-primary mx-auto mb-1" />
                  <p className="text-lg font-bold">{avgBasket}</p>
                  <p className="text-xs text-muted-foreground">Panier moyen</p>
                </CardContent>
              </Card>
            </div>

            <div className="pt-2">
              <Badge variant="secondary">
                Source: {acquisitionSourceLabels[customer.acquisition_source] || customer.acquisition_source}
              </Badge>
            </div>

            {canManage && !customer.blocked && (
              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setBlockOpen(true)}
                >
                  <Ban className="mr-2 h-4 w-4" />
                  Bloquer ce client
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent
            value="orders"
            className="mt-4 flex-1 min-h-0 overflow-y-auto space-y-3"
            onScroll={handleOrdersScroll}
          >
            {loadingOrders ? (
              <>
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))}
              </>
            ) : orders.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">Aucune commande</p>
            ) : (
              orders.map(order => (
                <Card 
                  key={order.id} 
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={() => onOrderClick?.(order.id)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{order.order_number}</p>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(order.date), "dd/MM/yyyy HH:mm")}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">
                            {deliveryTypeLabels[order.delivery_type] || order.delivery_type}
                          </Badge>
                          <span className="text-xs text-muted-foreground">{order.items_count} articles</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">
                          {formatCents(order.total)}
                        </p>
                        <Badge variant={order.status === "COMPLETED" ? "default" : "secondary"} className="text-xs">
                          {order.status === "COMPLETED" ? "Terminée" : order.status}
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}

            {loadingMoreOrders && (
              <>
                {[1, 2].map((i) => (
                  <Skeleton key={`orders-loading-more-${i}`} className="h-20 w-full" />
                ))}
              </>
            )}

            {!loadingOrders && !loadingMoreOrders && !hasMoreOrders && orders.length > 0 && (
              <p className="py-2 text-center text-xs text-muted-foreground">Toutes les commandes sont chargées</p>
            )}
          </TabsContent>

          <TabsContent value="loyalty" className="mt-4 flex-1 min-h-0 overflow-y-auto space-y-6">
            {loadingLoyalty ? (
              <>
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-24 w-full" />
              </>
            ) : !loyalty ? (
              <p className="text-center text-muted-foreground py-8">Aucun programme de fidélité</p>
            ) : (
              <>
                {/* Active Programs */}
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    Programmes en cours
                  </h3>
                  {loyalty.programs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucun programme actif</p>
                  ) : (
                    <div className="space-y-3">
                      {loyalty.programs.map((program) => {
                        const minimumAllowedProgress = getMinimumAllowedProgress(program.current_value, program.target_value);
                        const isEditingProgram = editingProgram === program.id;
                        const parsedNewValue = parseProgramValue(newProgramValue);
                        const rewardsToAdd = isEditingProgram && parsedNewValue !== null
                          ? getRewardsToAdd(program.current_value, program.target_value, parsedNewValue)
                          : 0;
                        const currentTierProgress = getCurrentTierProgress(program.current_value, program.target_value);
                        const currentTierPercentage = getCurrentTierPercentage(program.current_value, program.target_value);

                        return (
                        <Card key={program.id}>
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <p className="font-medium">{program.name}</p>
                                <p className="text-sm text-muted-foreground">{program.description}</p>
                              </div>
                              <Popover open={editingProgram === program.id} onOpenChange={(open) => {
                                if (open) {
                                  setEditingProgram(program.id);
                                  setNewProgramValue(String(program.current_value));
                                } else {
                                  setEditingProgram(null);
                                  setNewProgramValue("");
                                }
                              }}>
                                <PopoverTrigger asChild>
                                  <Button variant="ghost" size="sm">
                                    <Edit2 className="h-4 w-4" />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-64">
                                  <div className="space-y-3">
                                    <p className="text-sm font-medium">Modifier la progression</p>
                                    <Input
                                      type="number"
                                      min={minimumAllowedProgress}
                                      value={newProgramValue}
                                      onChange={(e) => setNewProgramValue(e.target.value)}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                      Total actuel: {program.current_value}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      Minimum possible: {minimumAllowedProgress}.
                                    </p>
                                    {rewardsToAdd > 0 && (
                                      <p className="text-xs font-medium text-emerald-600">
                                        {rewardsToAdd} {rewardsToAdd > 1 ? "récompenses seront ajoutées" : "récompense sera ajoutée"}
                                      </p>
                                    )}
                                    <Button 
                                      size="sm" 
                                      className="w-full"
                                      onClick={() => handleUpdateProgram(program)}
                                    >
                                      Valider
                                    </Button>
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </div>
                            {program.type === "journey" ? (
                              <div className="space-y-1 text-sm">
                                {program.next_step ? (
                                  <p>
                                    Prochaine étape {program.next_step}/{program.steps_count} : <span className="font-medium">{program.next_step_label || "récompense"}</span>
                                    {program.orders_remaining !== undefined && (
                                      <> — encore {program.orders_remaining} commande{program.orders_remaining > 1 ? "s" : ""}</>
                                    )}
                                  </p>
                                ) : (
                                  <p className="text-muted-foreground">Parcours terminé</p>
                                )}
                                <p className="text-xs text-muted-foreground">Commandes comptées : {program.current_value}</p>
                              </div>
                            ) : (
                            <div className="space-y-1">
                              <div className="flex justify-between text-sm">
                                <span>{currentTierProgress} / {program.target_value} avant prochaine récompense</span>
                                <span>{currentTierPercentage}%</span>
                              </div>
                              <Progress value={currentTierPercentage} className="h-2" />
                              <p className="text-xs text-muted-foreground">Total enregistré: {program.current_value}</p>
                            </div>
                            )}
                          </CardContent>
                        </Card>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Rewards */}
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Gift className="h-4 w-4" />
                      Récompenses
                    </h3>
                    <Button size="sm" variant="outline" onClick={() => setRewardDialogOpen(true)}>
                      <Plus className="mr-1 h-4 w-4" />
                      Offrir une récompense
                    </Button>
                  </div>
                  {loyalty.rewards.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucune récompense</p>
                  ) : (
                    <div className="space-y-3">
                      {loyalty.rewards.map(reward => (
                        <Card key={reward.id} className={reward.status !== "available" ? "opacity-60" : ""}>
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <p className="font-medium flex items-center gap-2">
                                  {reward.reward_type === "percent_discount" && `${reward.reward_value}% de réduction`}
                                  {reward.reward_type === "fixed_discount" && `${formatCents(reward.reward_value)} de réduction`}
                                  {reward.reward_type === "free_product" && `Produit offert`}
                                  {reward.is_used && <Check className="h-4 w-4 text-muted-foreground" />}
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  {reward.source === "manual"
                                    ? `Offerte par l'équipe${reward.note ? ` — ${reward.note}` : ""}`
                                    : `${reward.program_name}${reward.journey_step ? ` — étape ${reward.journey_step}` : ""}`}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {format(new Date(reward.created_at), "dd/MM/yyyy")}
                                  {reward.expires_at && ` · jusqu'au ${format(new Date(reward.expires_at), "dd/MM/yyyy")}`}
                                  {reward.min_order_value ? ` · dès ${formatCents(reward.min_order_value)}` : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant={reward.status === "available" ? "default" : "secondary"}>
                                  {rewardStatusLabel[reward.status]}
                                </Badge>
                                {(reward.status === "available" || reward.status === "used") && (
                                  <Switch
                                    checked={reward.status === "available"}
                                    onCheckedChange={(isAvailable) => handleToggleReward(reward, isAvailable)}
                                    aria-label="Disponible"
                                  />
                                )}
                                {reward.status === "available" && (
                                  <Button variant="ghost" size="icon" onClick={() => setRewardToDelete(reward)} aria-label="Supprimer la récompense">
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </TabsContent>

          {/* Compte client (avance et ardoise) : chargé à l'ouverture de l'onglet. */}
          <TabsContent value="account" className="mt-4 flex-1 min-h-0 overflow-y-auto">
            {activeTab === "account" && <CustomerAccountPanel customerId={customer.id} />}
          </TabsContent>
        </Tabs>

        {/* Rendu DANS le SheetContent : la fiche est non modale, un clic dans une
            boîte rendue ailleurs serait vu comme un clic "à l'extérieur". */}
        <CustomerRewardDialog
          open={rewardDialogOpen}
          onOpenChange={setRewardDialogOpen}
          customerId={customer.id}
          customerName={displayName}
          onCreated={loadLoyalty}
        />
        <ConfirmDialog
          open={rewardToDelete !== null}
          onOpenChange={(open) => !open && setRewardToDelete(null)}
          title="Supprimer la récompense ?"
          description="Le client ne pourra plus l'utiliser. Elle reste visible dans l'historique."
          confirmText="Supprimer"
          isDangerous
          isLoading={deletingReward}
          onConfirm={handleDeleteReward}
        />
        {canManage && (
          <CustomerBlockDialog
            open={blockOpen}
            onOpenChange={setBlockOpen}
            customer={customer}
            onBlocked={() => onBlockChange?.()}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};

export default CustomerDetailsSheet;

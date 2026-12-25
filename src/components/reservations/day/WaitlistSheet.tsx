import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { qk } from "@/lib/queryKeys";
import { addToWaitlist, bookingErrorMessage, cancelWaitlistEntry, listWaitlist, seatWaitlistEntry } from "@/services/bookingDayService";

export const useWaitlist = (enabled: boolean) =>
  useQuery({ queryKey: qk.reservations.waitlist, queryFn: () => listWaitlist(), enabled, refetchInterval: 30_000 });

const waitedSince = (createdAt: string, now: number): string => {
  const minutes = Math.max(0, Math.round((now - Date.parse(createdAt)) / 60_000));
  if (Number.isNaN(minutes)) return "";
  if (minutes < 1) return "à l'instant";
  return minutes < 60 ? `depuis ${minutes} min` : `depuis ${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
};

/** Clients qui attendent une table en ce moment. */
export function WaitlistSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const query = useWaitlist(open);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [party, setParty] = useState("2");
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      return true;
    } catch (error) {
      toast.error(bookingErrorMessage(error));
      return false;
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
    }
  };

  const add = async () => {
    const ok = await run(
      () => addToWaitlist({ customer_name: name.trim(), customer_phone: phone.trim(), party_size: Number(party) }),
      `${name.trim()} est dans la liste d'attente.`,
    );
    if (ok) {
      setName("");
      setPhone("");
      setParty("2");
    }
  };

  const entries = query.data ?? [];
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Liste d'attente</SheetTitle>
          <SheetDescription>Les clients qui attendent une table en ce moment.</SheetDescription>
        </SheetHeader>
        <form
          className="mt-5 grid grid-cols-[1fr_84px] gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="wait-name">Nom</Label>
            <Input id="wait-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wait-party">Couverts</Label>
            <Input id="wait-party" type="number" min={1} value={party} onChange={(e) => setParty(e.target.value)} />
          </div>
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="wait-phone">Téléphone</Label>
            <Input id="wait-phone" type="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <Button type="submit" className="col-span-2" disabled={busy || !name.trim() || !phone.trim() || Number(party) < 1}>
            Ajouter à la liste
          </Button>
        </form>
        <ul className="mt-6 space-y-2">
          {entries.length === 0 && !query.isLoading && <li className="text-sm text-muted-foreground">Personne n'attend pour le moment.</li>}
          {entries.map((e, i) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
              <span className="w-5 text-center text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {e.customer_name}, {e.party_size} pers.
                </p>
                <p className="text-xs text-muted-foreground">
                  {[waitedSince(e.created_at, Date.now()), e.status === "notified" ? "prévenu" : "", e.customer_phone].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Button size="sm" disabled={busy} onClick={() => void run(() => seatWaitlistEntry(e.id), `${e.customer_name} : client installé.`)}>
                Installer
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => cancelWaitlistEntry(e.id), `${e.customer_name} retiré de la liste.`)}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

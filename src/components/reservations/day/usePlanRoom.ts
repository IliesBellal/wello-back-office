import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDay } from "@/services/bookingDayService";
import { getFloorPlan } from "@/services/locationsService";
import { tableCombinationsService } from "@/services/tableCombinationsService";
import type { PlanSnapshot } from "@/lib/floorplan/types";
import type { PlanContext, PlanTable } from "@/lib/bookings/tablePlan";

const NO_TABLES: PlanTable[] = [];

export interface PlanRoom {
  plan: PlanSnapshot | undefined;
  tables: PlanTable[];
  combinations: Array<{ tableIds: string[]; seats: number }>;
  loading: boolean;
  failed: boolean;
}

/** Salle publiée et tables qu'on peut réunir. Change rarement : gardée 5 min. */
export function usePlanRoom(): PlanRoom {
  const plan = useQuery({ queryKey: ["locations", "booking-plan"], queryFn: getFloorPlan, staleTime: 300_000 });
  const combinations = useQuery({
    queryKey: ["locations", "combinations"],
    queryFn: () => tableCombinationsService.list(),
    staleTime: 300_000,
    retry: false,
  });
  return useMemo(
    () => ({
      plan: plan.data,
      tables: plan.data
        ? plan.data.locations.filter((l) => l.enabled).map((l) => ({ id: l.location_id, name: l.location_name, seats: l.seats }))
        : NO_TABLES,
      combinations: (combinations.data?.combinations ?? [])
        .filter((c) => c.enabled)
        .map((c) => ({ tableIds: c.location_ids, seats: c.seats })),
      loading: plan.isLoading,
      failed: plan.isError,
    }),
    [plan.data, plan.isLoading, plan.isError, combinations.data],
  );
}

export const usePlanContext = (room: PlanRoom, day: BookingDay | undefined): PlanContext =>
  useMemo(
    () => ({
      tables: room.tables,
      combinations: room.combinations,
      bookings: day?.bookings ?? [],
      closedTableIds: day?.closed_location_ids ?? [],
    }),
    [room.tables, room.combinations, day],
  );

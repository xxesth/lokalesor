"use client";
import type { CityId, Id, ItineraryInput } from "@lokale/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useCursorList } from "@/data/use-cursor-list";

export type ItineraryScope = { city: CityId } | { localId: Id };

export function useItineraries(scope: ItineraryScope) {
  return useCursorList(qk.itineraryList(scope), (cursor) => getRepository().listItineraries({ ...scope, cursor, limit: 5 }));
}

type ItineraryAction =
  | { type: "create"; input: ItineraryInput }
  | { type: "edit"; id: Id; input: ItineraryInput }
  | { type: "delete"; id: Id };

export function useItineraryAction(onDone: (action: ItineraryAction) => void) {
  const client = useQueryClient();
  return useMutation({
    async mutationFn(action: ItineraryAction) {
      const repo = getRepository();
      if (action.type === "create") await repo.createItinerary(action.input);
      else if (action.type === "edit") await repo.updateItinerary(action.id, action.input);
      else await repo.deleteItinerary(action.id);
    },
    onSuccess: async (_, action) => {
      await client.invalidateQueries({ queryKey: qk.itineraries() });
      onDone(action);
    },
  });
}

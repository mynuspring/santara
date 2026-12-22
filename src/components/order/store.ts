"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BagLine } from "@/lib/pricing";

export const STEPS = ["When", "Items", "Details", "Review"] as const;
export type StepIndex = 0 | 1 | 2 | 3;

export interface Details {
  name: string;
  phone: string;
  email: string;
  remarks: string;
}

interface DraftState {
  step: StepIndex;
  bakeDayId: string | null;
  /** Start of the chosen pick-up time, "10:00" */
  pickupFrom: string | null;
  bag: BagLine[];
  details: Details;
  savedAt: number;
  setStep: (s: StepIndex) => void;
  setBakeDay: (id: string | null) => void;
  setPickupFrom: (from: string) => void;
  addLine: (line: BagLine) => void;
  setQty: (index: number, qty: number) => void;
  removeLine: (index: number) => void;
  setDetails: (d: Partial<Details>) => void;
  reset: () => void;
}

const emptyDetails: Details = {
  name: "",
  phone: "",
  email: "",
  remarks: "",
};

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

const sameLine = (a: BagLine, b: BagLine) =>
  a.variantId === b.variantId && (a.cut ?? null) === (b.cut ?? null) && (a.optionCode ?? null) === (b.optionCode ?? null);

export const useDraft = create<DraftState>()(
  persist(
    (set) => ({
      step: 0,
      bakeDayId: null,
      pickupFrom: null,
      bag: [],
      details: emptyDetails,
      savedAt: Date.now(),
      setStep: (step) => set({ step, savedAt: Date.now() }),
      setBakeDay: (bakeDayId) => set({ bakeDayId, savedAt: Date.now() }),
      setPickupFrom: (pickupFrom) => set({ pickupFrom, savedAt: Date.now() }),
      addLine: (line) =>
        set((s) => {
          const i = s.bag.findIndex((b) => sameLine(b, line));
          const bag =
            i >= 0 ? s.bag.map((b, j) => (j === i ? { ...b, qty: Math.min(b.qty + line.qty, 50) } : b)) : [...s.bag, line];
          return { bag, savedAt: Date.now() };
        }),
      setQty: (index, qty) =>
        set((s) => ({ bag: s.bag.map((b, i) => (i === index ? { ...b, qty } : b)), savedAt: Date.now() })),
      removeLine: (index) => set((s) => ({ bag: s.bag.filter((_, i) => i !== index), savedAt: Date.now() })),
      setDetails: (d) => set((s) => ({ details: { ...s.details, ...d }, savedAt: Date.now() })),
      reset: () => set({ step: 0, bakeDayId: null, pickupFrom: null, bag: [], details: emptyDetails, savedAt: Date.now() }),
    }),
    {
      name: "santara-order-draft",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ step: s.step, bakeDayId: s.bakeDayId, pickupFrom: s.pickupFrom, bag: s.bag, details: s.details, savedAt: s.savedAt }),
      // Drafts older than 24 hours start fresh.
      merge: (persisted, current) => {
        const p = persisted as Partial<DraftState> | undefined;
        if (!p || !p.savedAt || Date.now() - p.savedAt > DRAFT_TTL_MS) return current;
        return { ...current, ...p };
      },
    },
  ),
);

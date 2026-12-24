import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { Calculator, formatScalar } from "@/engine/calculator";
import { PROGRAMS } from "@shared/programs";
import type { ProgramSlot } from "@/engine/types";

export { formatScalar };

const CalculatorContext = createContext<Calculator | null>(null);

const STARTER_SLOTS: { slot: ProgramSlot; programId: string }[] = [
  { slot: "P1", programId: "eq-quad-cmplx" },
  { slot: "P2", programId: "dse-four-centres" },
  { slot: "P3", programId: "eq-simul-2" },
  { slot: "P4", programId: "geo-3pt-circle" },
];

export function CalculatorProvider({ children }: { children: ReactNode }) {
  const calculator = useMemo(() => {
    const c = new Calculator("fx-50FHII");
    const hasAny = (["P1", "P2", "P3", "P4"] as ProgramSlot[]).some(
      (s) => c.state.programSlots[s].code.trim().length > 0
    );
    if (!hasAny) {
      for (const item of STARTER_SLOTS) {
        const p = PROGRAMS.find((x) => x.id === item.programId);
        if (p) c.saveProgram(item.slot, p.code, p.runMode, p.nameZh, true);
      }
    }
    return c;
  }, []);
  return <CalculatorContext.Provider value={calculator}>{children}</CalculatorContext.Provider>;
}

export function useCalculator(): Calculator {
  const calculator = useContext(CalculatorContext);
  if (!calculator) throw new Error("useCalculator must be used inside CalculatorProvider");
  useSyncExternalStore(calculator.subscribe, () => calculator.version, () => calculator.version);
  return calculator;
}

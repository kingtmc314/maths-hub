import { createContext, useContext } from "react";

/** The step currently visible in a scene. Primitives with `at > step` are hidden. */
export const StepContext = createContext(0);

export const useStep = (): number => useContext(StepContext);

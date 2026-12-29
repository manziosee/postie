import { createContext, useContext } from "react";

/** True on the pages someone sees after logging in. They share one plain layout, without the painted scenes. */
export const Shell = createContext(false);
export const useShell = () => useContext(Shell);

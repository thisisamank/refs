import { createContext } from "react-router";
import type { Backend, Refs } from "@refs/backend/contract";

export interface RequestContext {
  backend: Backend;
  nonce: string;
}

export const requestContext = createContext<RequestContext>();
export const refsContext = createContext<Refs | null>(null);

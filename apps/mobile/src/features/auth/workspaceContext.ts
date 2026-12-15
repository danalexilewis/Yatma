import { createContext, useContext } from "react";

export type PersonalCloud = {
  readonly owner: string;
  readonly origin: string | null;
  readonly loading: boolean;
  readonly loadFailed: boolean;
  readonly connect: (address: string, setupCode: string) => Promise<void>;
};

export const WorkspaceContext = createContext<PersonalCloud | null>(null);

export function usePersonalCloud() {
  return useContext(WorkspaceContext);
}

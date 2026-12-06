"use client";

import React, { createContext, useCallback, useContext, useMemo } from "react";
import type { Property } from "@/types";
import { useAuth } from "@/lib/auth-context";

interface FinanceWorkspaceState {
  properties: Property[];
  activeProperty: Property | undefined;
  activePropertyId: string;
  canSwitchProperties: boolean;
  selectProperty: (propertyId: string) => void;
}

const FinanceWorkspaceContext = createContext<FinanceWorkspaceState | null>(null);

export function FinanceWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const properties = auth.properties || [];
  const activeProperty = auth.activeProperty || properties[0];
  const activePropertyId = activeProperty?.id || "";
  const canSwitchProperties = properties.length > 1;

  const selectProperty = useCallback(
    (propertyId: string) => {
      if (!properties.some((p) => p.id === propertyId)) return;
      void auth.switchProperty?.(propertyId);
    },
    [properties, auth]
  );

  const value = useMemo(
    () => ({
      properties,
      activeProperty,
      activePropertyId,
      canSwitchProperties,
      selectProperty,
    }),
    [properties, activeProperty, activePropertyId, canSwitchProperties, selectProperty]
  );

  return (
    <FinanceWorkspaceContext.Provider value={value}>
      {children}
    </FinanceWorkspaceContext.Provider>
  );
}

export function useFinanceWorkspace() {
  const workspace = useContext(FinanceWorkspaceContext);
  if (!workspace) throw new Error("FinanceWorkspaceProvider is missing.");
  return workspace;
}

export function FinancePropertyPicker({ className = "" }: { className?: string }) {
  const { properties, activeProperty, activePropertyId, canSwitchProperties, selectProperty } =
    useFinanceWorkspace();
  if (!activeProperty || !canSwitchProperties) return null;
  return (
    <label
      className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-neutral-400 ${className}`}
    >
      <span className="shrink-0">Kost Room</span>
      <select
        aria-label="Workspace Kost Room finance"
        value={activePropertyId}
        onChange={(event) => selectProperty(event.target.value)}
        className="min-w-0 flex-1 bg-transparent py-2 font-semibold text-white outline-none"
      >
        {properties.map((property) => (
          <option key={property.id} value={property.id} className="bg-neutral-900 text-white">
            {property.name}
          </option>
        ))}
      </select>
    </label>
  );
}

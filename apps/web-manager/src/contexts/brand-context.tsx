"use client";

import { createContext, useContext } from "react";
import type { BrandPresentation } from "../lib/brand/brand-presentation";

const BrandContext = createContext<BrandPresentation | null>(null);

export function BrandProvider({
  brand,
  children
}: {
  brand: BrandPresentation;
  children: React.ReactNode;
}): React.ReactElement {
  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}

export function useBrand(): BrandPresentation {
  const value = useContext(BrandContext);
  if (!value) {
    throw new Error("useBrand must be used within BrandProvider");
  }
  return value;
}

export function useOptionalBrand(): BrandPresentation | null {
  return useContext(BrandContext);
}

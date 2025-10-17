export interface TargetKg {
  N: number;
  P2O5: number;
  K2O: number;
}

export interface Product {
  id: string;
  name: string;
  nPct: number;
  pPct: number;
  kPct: number;
  costPerKg?: number;
}

export interface BlendResultItem {
  productId: string;
  name: string;
  qtyKg: number;
  contribN: number;
  contribP2O5: number;
  contribK2O: number;
  cost?: number;
}

export interface BlendResultSummary {
  totalKg: number;
  achieved: TargetKg;
  deviationKg: TargetKg;
  deviationPct: TargetKg; // per nutrient (0 if target=0)
  withinTolerance: boolean; // ≤3% per nutrient or target==0
}

export interface BlendSolveResult {
  items: BlendResultItem[];
  summary: BlendResultSummary;
  mode: 'single' | 'exact' | 'nnls';
}

// Preset products for quick selection
export const PRESET_PRODUCTS: Omit<Product, 'id'>[] = [
  { name: 'Urea', nPct: 46, pPct: 0, kPct: 0 },
  { name: 'MAP', nPct: 11, pPct: 52, kPct: 0 },
  { name: 'DAP', nPct: 18, pPct: 46, kPct: 0 },
  { name: 'MOP', nPct: 0, pPct: 0, kPct: 60 },
  { name: 'NPK 20-05-20', nPct: 20, pPct: 5, kPct: 20 },
];

import {
  TargetKg,
  Product,
  BlendSolveResult,
  BlendResultItem,
  BlendResultSummary,
} from '@/types/blend';

/**
 * Valida se os targets são válidos
 */
function validateTargets(targets: TargetKg): string[] {
  const errors: string[] = [];

  if (targets.N < 0) errors.push('N deve ser ≥ 0');
  if (targets.P2O5 < 0) errors.push('P₂O₅ deve ser ≥ 0');
  if (targets.K2O < 0) errors.push('K₂O deve ser ≥ 0');

  if (targets.N === 0 && targets.P2O5 === 0 && targets.K2O === 0) {
    errors.push('Pelo menos um nutriente deve ser > 0');
  }

  return errors;
}

/**
 * Valida se os produtos são válidos
 */
function validateProducts(products: Product[]): string[] {
  const errors: string[] = [];

  if (products.length === 0) {
    errors.push('Pelo menos um produto é necessário');
    return errors;
  }

  if (products.length > 6) {
    errors.push('Máximo de 6 produtos permitidos');
  }

  products.forEach((product, index) => {
    const prefix = `Produto ${index + 1} (${product.name}):`;

    if (product.nPct < 0 || product.nPct > 100) {
      errors.push(`${prefix} N% deve estar entre 0 e 100`);
    }
    if (product.pPct < 0 || product.pPct > 100) {
      errors.push(`${prefix} P₂O₅% deve estar entre 0 e 100`);
    }
    if (product.kPct < 0 || product.kPct > 100) {
      errors.push(`${prefix} K₂O% deve estar entre 0 e 100`);
    }
  });

  return errors;
}

/**
 * Calcula o rank de uma matriz
 */
function matrixRank(matrix: number[][]): number {
  const rows = matrix.length;
  const cols = matrix[0].length;

  // Implementação simples de eliminação gaussiana
  let rank = 0;
  const temp = matrix.map(row => [...row]);

  for (let col = 0; col < cols && rank < rows; col++) {
    // Encontrar pivot
    let pivotRow = -1;
    for (let row = rank; row < rows; row++) {
      if (Math.abs(temp[row][col]) > 1e-10) {
        pivotRow = row;
        break;
      }
    }

    if (pivotRow === -1) continue;

    // Trocar linhas
    if (pivotRow !== rank) {
      [temp[rank], temp[pivotRow]] = [temp[pivotRow], temp[rank]];
    }

    // Eliminar coluna
    for (let row = rank + 1; row < rows; row++) {
      const factor = temp[row][col] / temp[rank][col];
      for (let c = col; c < cols; c++) {
        temp[row][c] -= factor * temp[rank][c];
      }
    }

    rank++;
  }

  return rank;
}

/**
 * Resolve sistema linear Ax = b usando eliminação gaussiana
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const augmented = A.map((row, i) => [...row, b[i]]);

  // Eliminação gaussiana
  for (let i = 0; i < n; i++) {
    // Encontrar pivot
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(augmented[k][i]) > Math.abs(augmented[maxRow][i])) {
        maxRow = k;
      }
    }

    // Trocar linhas
    [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

    // Verificar se o sistema é singular
    if (Math.abs(augmented[i][i]) < 1e-10) {
      throw new Error('Sistema singular');
    }

    // Eliminar coluna
    for (let k = i + 1; k < n; k++) {
      const factor = augmented[k][i] / augmented[i][i];
      for (let j = i; j <= n; j++) {
        augmented[k][j] -= factor * augmented[i][j];
      }
    }
  }

  // Substituição reversa
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = augmented[i][n];
    for (let j = i + 1; j < n; j++) {
      x[i] -= augmented[i][j] * x[j];
    }
    x[i] /= augmented[i][i];
  }

  return x;
}

/**
 * Implementação simples de NNLS (Non-Negative Least Squares)
 * usando projeção de gradiente
 */
function nnls(A: number[][], b: number[]): number[] {
  const m = A.length; // número de equações (3)
  const n = A[0].length; // número de variáveis (produtos)
  const maxIter = 1000;
  const tolerance = 1e-9;

  // Inicializar x com zeros
  const x = new Array(n).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    // Calcular resíduo r = Ax - b
    const r = new Array(m);
    for (let i = 0; i < m; i++) {
      r[i] = -b[i];
      for (let j = 0; j < n; j++) {
        r[i] += A[i][j] * x[j];
      }
    }

    // Calcular gradiente g = A^T * r
    const g = new Array(n);
    for (let j = 0; j < n; j++) {
      g[j] = 0;
      for (let i = 0; i < m; i++) {
        g[j] += A[i][j] * r[i];
      }
    }

    // Calcular passo ótimo
    let numerator = 0;
    let denominator = 0;

    for (let j = 0; j < n; j++) {
      numerator += g[j] * g[j];
      for (let i = 0; i < m; i++) {
        denominator += A[i][j] * A[i][j] * g[j] * g[j];
      }
    }

    if (denominator < 1e-15) break;

    const step = numerator / denominator;

    // Atualizar x com projeção
    let converged = true;
    for (let j = 0; j < n; j++) {
      const newX = x[j] - step * g[j];
      const oldX = x[j];
      x[j] = Math.max(0, newX);

      if (Math.abs(x[j] - oldX) > tolerance) {
        converged = false;
      }
    }

    if (converged) break;
  }

  return x;
}

/**
 * Calcula contribuições e desvios
 */
function calculateContributions(
  products: Product[],
  quantities: number[],
  targets: TargetKg
): { items: BlendResultItem[]; summary: BlendResultSummary } {
  const items: BlendResultItem[] = [];
  let totalN = 0;
  let totalP2O5 = 0;
  let totalK2O = 0;
  let totalKg = 0;

  products.forEach((product, index) => {
    const qty = quantities[index];
    if (qty <= 0) return;

    const contribN = (qty * product.nPct) / 100;
    const contribP2O5 = (qty * product.pPct) / 100;
    const contribK2O = (qty * product.kPct) / 100;
    const cost = product.costPerKg ? qty * product.costPerKg : undefined;

    items.push({
      productId: product.id,
      name: product.name,
      qtyKg: qty,
      contribN,
      contribP2O5,
      contribK2O,
      cost,
    });

    totalN += contribN;
    totalP2O5 += contribP2O5;
    totalK2O += contribK2O;
    totalKg += qty;
  });

  const achieved: TargetKg = { N: totalN, P2O5: totalP2O5, K2O: totalK2O };
  const deviationKg: TargetKg = {
    N: totalN - targets.N,
    P2O5: totalP2O5 - targets.P2O5,
    K2O: totalK2O - targets.K2O,
  };

  const deviationPct: TargetKg = {
    N: targets.N === 0 ? 0 : (deviationKg.N / targets.N) * 100,
    P2O5: targets.P2O5 === 0 ? 0 : (deviationKg.P2O5 / targets.P2O5) * 100,
    K2O: targets.K2O === 0 ? 0 : (deviationKg.K2O / targets.K2O) * 100,
  };

  const withinTolerance =
    Math.abs(deviationPct.N) <= 3 &&
    Math.abs(deviationPct.P2O5) <= 3 &&
    Math.abs(deviationPct.K2O) <= 3;

  const summary: BlendResultSummary = {
    totalKg,
    achieved,
    deviationKg,
    deviationPct,
    withinTolerance,
  };

  return { items, summary };
}

/**
 * Solver principal para misturas NPK
 */
export function solveBlend(
  targets: TargetKg,
  products: Product[]
): BlendSolveResult {
  // Validações
  const targetErrors = validateTargets(targets);
  const productErrors = validateProducts(products);

  if (targetErrors.length > 0 || productErrors.length > 0) {
    throw new Error([...targetErrors, ...productErrors].join('; '));
  }

  const n = products.length;

  // Caso especial: produto único
  if (n === 1) {
    const product = products[0];
    const a = [product.nPct / 100, product.pPct / 100, product.kPct / 100];
    const b = [targets.N, targets.P2O5, targets.K2O];

    // Calcular x = max(0, (a·b)/(a·a))
    const dotAB = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const dotAA = a[0] * a[0] + a[1] * a[1] + a[2] * a[2];

    const x = Math.max(0, dotAB / dotAA);
    const quantities = [x];

    const { items, summary } = calculateContributions(
      products,
      quantities,
      targets
    );

    return {
      items,
      summary,
      mode: 'single',
    };
  }

  // Construir matriz A (3×n) e vetor b
  const A: number[][] = [
    products.map(p => p.nPct / 100),
    products.map(p => p.pPct / 100),
    products.map(p => p.kPct / 100),
  ];
  const b = [targets.N, targets.P2O5, targets.K2O];

  // Verificar se temos 3 produtos e rank completo
  if (n === 3) {
    const rank = matrixRank(A);
    if (rank === 3) {
      try {
        const quantities = solveLinearSystem(A, b);

        // Verificar se todas as quantidades são não-negativas
        const allNonNegative = quantities.every(q => q >= -1e-6);

        if (allNonNegative) {
          // Ajustar pequenos valores negativos para zero
          const adjustedQuantities = quantities.map(q => Math.max(0, q));
          const { items, summary } = calculateContributions(
            products,
            adjustedQuantities,
            targets
          );

          return {
            items,
            summary,
            mode: 'exact',
          };
        }
      } catch {
        // Sistema singular, continuar para NNLS
      }
    }
  }

  // Usar NNLS para todos os outros casos
  const quantities = nnls(A, b);
  const { items, summary } = calculateContributions(
    products,
    quantities,
    targets
  );

  return {
    items,
    summary,
    mode: 'nnls',
  };
}

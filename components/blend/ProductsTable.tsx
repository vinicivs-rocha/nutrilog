'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Product } from '@/types/blend';
import { Plus, Trash2, X } from 'lucide-react';

interface ProductsTableProps {
  products: Product[];
  selectedProducts: string[];
  onAddProduct: (productId: string) => void;
  onRemoveProduct: (productId: string) => void;
  onProductChange: (
    productId: string,
    field: keyof Product,
    value: number
  ) => void;
  onClearAll: () => void;
}

// Produtos pré-definidos disponíveis
const AVAILABLE_PRODUCTS: Product[] = [
  { id: 'urea', name: 'Urea 46-0-0', nPct: 46, pPct: 0, kPct: 0, costPerKg: 0 },
  { id: 'map', name: 'MAP 11-52-0', nPct: 11, pPct: 52, kPct: 0, costPerKg: 0 },
  { id: 'dap', name: 'DAP 18-46-0', nPct: 18, pPct: 46, kPct: 0, costPerKg: 0 },
  { id: 'mop', name: 'MOP 0-0-60', nPct: 0, pPct: 0, kPct: 60, costPerKg: 0 },
  {
    id: 'npk1',
    name: 'NPK 20-05-20',
    nPct: 20,
    pPct: 5,
    kPct: 20,
    costPerKg: 0,
  },
  {
    id: 'npk2',
    name: 'NPK 15-15-15',
    nPct: 15,
    pPct: 15,
    kPct: 15,
    costPerKg: 0,
  },
];

export function ProductsTable({
  products,
  selectedProducts,
  onAddProduct,
  onRemoveProduct,
  onProductChange,
  onClearAll,
}: ProductsTableProps) {
  const availableProducts = AVAILABLE_PRODUCTS.filter(
    product => !selectedProducts.includes(product.id)
  );

  const handleAddProduct = (productId: string) => {
    onAddProduct(productId);
  };

  const handleRemoveProduct = (productId: string) => {
    onRemoveProduct(productId);
  };

  const handleProductFieldChange = (
    productId: string,
    field: keyof Product,
    value: string
  ) => {
    const numValue = parseFloat(value) || 0;
    onProductChange(productId, field, numValue);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>
            Products ({selectedProducts.length}/{AVAILABLE_PRODUCTS.length})
          </CardTitle>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={onClearAll}
              disabled={selectedProducts.length === 0}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Produtos disponíveis para adicionar */}
        {availableProducts.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {availableProducts.map(product => (
                <Button
                  key={product.id}
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddProduct(product.id)}
                  className="h-auto py-2 px-3"
                >
                  <Plus className="h-3 w-3 mr-1" />
                  {product.name}
                </Button>
              ))}
            </div>
          </div>
        )}

        {/* Produtos selecionados */}
        {selectedProducts.length > 0 && (
          <div className="space-y-3">
            {selectedProducts.map(productId => {
              const product = products.find(p => p.id === productId);
              if (!product) return null;

              return (
                <div
                  key={productId}
                  className="flex items-center gap-3 p-3 border rounded-lg"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="font-medium">{product.name}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveProduct(productId)}
                        className="h-6 w-6 p-0"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <label className="text-xs text-muted-foreground">
                          N (%)
                        </label>
                        <Input
                          type="number"
                          value={product.nPct}
                          onChange={e =>
                            handleProductFieldChange(
                              productId,
                              'nPct',
                              e.target.value
                            )
                          }
                          className="h-8"
                          min="0"
                          max="100"
                          step="0.1"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">
                          P₂O₅ (%)
                        </label>
                        <Input
                          type="number"
                          value={product.pPct}
                          onChange={e =>
                            handleProductFieldChange(
                              productId,
                              'pPct',
                              e.target.value
                            )
                          }
                          className="h-8"
                          min="0"
                          max="100"
                          step="0.1"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">
                          K₂O (%)
                        </label>
                        <Input
                          type="number"
                          value={product.kPct}
                          onChange={e =>
                            handleProductFieldChange(
                              productId,
                              'kPct',
                              e.target.value
                            )
                          }
                          className="h-8"
                          min="0"
                          max="100"
                          step="0.1"
                        />
                      </div>
                      <div>
                        <label className="text-xs text-muted-foreground">
                          Cost/kg
                        </label>
                        <Input
                          type="number"
                          value={product.costPerKg || ''}
                          onChange={e =>
                            handleProductFieldChange(
                              productId,
                              'costPerKg',
                              e.target.value
                            )
                          }
                          className="h-8"
                          min="0"
                          step="0.01"
                          placeholder="0.00"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedProducts.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <p>Nenhum produto selecionado</p>
            <p className="text-sm">
              Clique em um produto acima para adicioná-lo à mistura
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

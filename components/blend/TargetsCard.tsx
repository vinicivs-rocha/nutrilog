'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TargetKg } from '@/types/blend';

interface TargetsCardProps {
  targets: TargetKg;
  onTargetsChange: (targets: TargetKg) => void;
}

export function TargetsCard({ targets, onTargetsChange }: TargetsCardProps) {
  const handleInputChange = (field: keyof TargetKg, value: string) => {
    const numValue = parseFloat(value) || 0;
    onTargetsChange({
      ...targets,
      [field]: numValue,
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Target Batch</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="n-target">N (g)</Label>
            <Input
              id="n-target"
              type="number"
              value={targets.N}
              onChange={e => handleInputChange('N', e.target.value)}
              placeholder="0"
              min="0"
              step="0.1"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-target">P₂O₅ (g)</Label>
            <Input
              id="p-target"
              type="number"
              value={targets.P2O5}
              onChange={e => handleInputChange('P2O5', e.target.value)}
              placeholder="0"
              min="0"
              step="0.1"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="k-target">K₂O (g)</Label>
            <Input
              id="k-target"
              type="number"
              value={targets.K2O}
              onChange={e => handleInputChange('K2O', e.target.value)}
              placeholder="0"
              min="0"
              step="0.1"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

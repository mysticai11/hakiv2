import React, { useState } from 'react';
import { Sheet, Surface, SegmentedControl } from '../ui/index.js';

export default function PlateCalculatorSheet({ isOpen, onClose, weightKg = 60, unit = 'kg' }) {
  const isLb = unit === 'lb';
  const barOptions = isLb ? [45, 35, 15, 0] : [20, 15, 10, 0];
  const [barWeight, setBarWeight] = useState(isLb ? 45 : 20);

  const totalDisp = isLb
    ? Math.round(Number(weightKg || 0) * 2.20462 * 10) / 10
    : Math.round(Number(weightKg || 0) * 10) / 10;
  const perSide = Math.max(0, Math.round(((totalDisp - barWeight) / 2) * 100) / 100);

  const denoms = isLb ? [45, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
  let rem = perSide;
  const stack = [];
  for (const p of denoms) {
    while (rem >= p - 0.01) {
      stack.push(p);
      rem = Math.round((rem - p) * 100) / 100;
    }
  }

  const counts = stack.reduce((acc, p) => {
    acc[p] = (acc[p] || 0) + 1;
    return acc;
  }, {});

  const plateHeight = (p) => (p >= 20 ? 84 : p >= 15 ? 72 : p >= 10 ? 58 : p >= 5 ? 46 : 36);

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Barbell plate calculator">
      <div className="space-y-4">
        <Surface level={2} padding="md" className="text-center space-y-1">
          <div className="text-caption font-medium text-text-3">
            Total load ({barWeight === 0 ? 'No bar' : `${barWeight} ${unit} bar`})
          </div>
          <div className="haki-hero-numeral text-text-1 whitespace-nowrap">
            {totalDisp} {unit}
          </div>
        </Surface>

        <div>
          <span className="block text-caption font-medium text-text-2 mb-1.5">Bar weight</span>
          <SegmentedControl
            options={barOptions.map((b) => ({
              id: String(b),
              label: b === 0 ? 'None' : `${b}${unit}`,
            }))}
            value={String(barWeight)}
            onChange={(next) => setBarWeight(Number(next))}
          />
        </div>

        <Surface level="well" padding="md" className="flex items-center justify-center min-h-28 overflow-x-auto">
          <div className="w-8 h-2.5 bg-text-3 rounded-l shrink-0" />
          <div className="w-2 h-8 bg-text-2 rounded-sm shrink-0" />
          <div className="flex items-center gap-1 px-2">
            {stack.length > 0 ? (
              stack.map((p, idx) => (
                <div
                  key={`${p}-${idx}`}
                  style={{
                    height: `${plateHeight(p)}px`,
                    backgroundColor: p >= 20 ? 'var(--primary)' : p >= 10 ? 'var(--text-secondary)' : 'var(--text-tertiary)',
                    color: 'var(--primary-ink)',
                  }}
                  className="w-7 rounded-sm flex items-center justify-center font-clock text-caption font-semibold shrink-0"
                >
                  {p}
                </div>
              ))
            ) : (
              <span className="text-meta font-tabular text-text-2 py-3">
                {barWeight === 0 ? '0 load' : `Empty ${barWeight} ${unit} bar`}
              </span>
            )}
          </div>
          <div className="w-6 h-2.5 bg-text-3 rounded-r shrink-0" />
        </Surface>

        <Surface level={1} padding="md" className="flex items-center justify-between">
          <span className="text-meta font-medium text-text-2">Per side</span>
          <span className="font-clock text-body font-semibold text-text-1">
            {perSide} {unit}
          </span>
        </Surface>

        {rem > 0.05 && (
          <Surface level={1} padding="sm" className="text-caption text-amber font-medium">
            Unloaded remainder: {rem.toFixed(2)} {unit} per side.
          </Surface>
        )}

        {Object.keys(counts).length > 0 && (
          <div className="flex flex-wrap gap-2">
            {Object.entries(counts).map(([wt, count]) => (
              <span
                key={wt}
                className="px-3 py-1.5 rounded-md bg-surface-2 border border-line font-clock text-meta font-semibold text-text-1"
              >
                {count} × {wt}{unit}
              </span>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}

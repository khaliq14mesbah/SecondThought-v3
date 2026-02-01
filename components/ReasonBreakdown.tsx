
import React from 'react';
import { TensionFactors } from '../types';

interface ReasonBreakdownProps {
  factors: TensionFactors;
}

const ReasonBreakdown: React.FC<ReasonBreakdownProps> = ({ factors }) => {
  const categories = [
    { label: 'Emotional Intensity', value: factors.emotionalIntensity },
    { label: 'Time Pressure', value: factors.timePressure },
    { label: 'Reversibility', value: factors.reversibility },
    { label: 'Long-Term Impact', value: factors.longTermImpact },
  ];

  return (
    <div className="space-y-4 w-full">
      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Tension Breakdown</h3>
      {categories.map((cat) => (
        <div key={cat.label} className="space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-slate-400 font-medium">{cat.label}</span>
          </div>
          <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-indigo-500 transition-all duration-1000 ease-out"
              style={{ width: `${cat.value}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export default ReasonBreakdown;

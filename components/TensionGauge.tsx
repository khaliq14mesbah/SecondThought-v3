
import React from 'react';

interface TensionGaugeProps {
  score: number;
}

const TensionGauge: React.FC<TensionGaugeProps> = ({ score }) => {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  const getColor = (val: number) => {
    if (val <= 30) return '#10b981'; // emerald-500
    if (val <= 60) return '#f59e0b'; // amber-500
    return '#ef4444'; // red-500
  };

  return (
    <div className="relative flex items-center justify-center">
      <svg className="w-48 h-48 transform -rotate-90">
        <circle
          cx="96"
          cy="96"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          className="text-slate-800"
        />
        <circle
          cx="96"
          cy="96"
          r={radius}
          stroke={getColor(score)}
          strokeWidth="8"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: offset, transition: 'stroke-dashoffset 1s ease-in-out, stroke 1s' }}
          strokeLinecap="round"
          fill="transparent"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-5xl font-bold transition-all duration-1000 tracking-tighter" style={{ color: getColor(score) }}>
          {Math.round(score)}
        </span>
        <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold mt-1">Tension</span>
      </div>
    </div>
  );
};

export default TensionGauge;

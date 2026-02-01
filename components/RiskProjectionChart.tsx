
import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ProjectionPoint } from '../types';

interface RiskProjectionChartProps {
  data: ProjectionPoint[];
  color: string;
  title: string;
}

const RiskProjectionChart: React.FC<RiskProjectionChartProps> = ({ data, color, title }) => {
  return (
    <div className="h-32 w-full">
      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">{title}</h3>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id={`gradient-${color}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.1}/>
              <stop offset="95%" stopColor={color} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} opacity={0.2} />
          <XAxis dataKey="day" hide />
          <YAxis domain={[0, 100]} hide />
          <Tooltip 
            contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '8px', fontSize: '10px' }}
            itemStyle={{ color: color }}
            labelStyle={{ display: 'none' }}
          />
          <Area 
            type="monotone" 
            dataKey="score" 
            stroke={color} 
            strokeDasharray="5 5"
            fillOpacity={1} 
            fill={`url(#gradient-${color})`} 
            strokeWidth={1.5}
            animationDuration={1500}
            opacity={0.6}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export default RiskProjectionChart;

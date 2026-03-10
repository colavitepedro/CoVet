"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis
} from "recharts";

interface OperationalChartPoint {
  day: string;
  atendimentos: number;
  faturamento: number;
}

interface OperationalChartProps {
  data: OperationalChartPoint[];
}

export function OperationalChart({ data }: OperationalChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="gradientAtendimento" x1="0" y1="0" x2="0" y2="1">
            <stop offset="10%" stopColor="#1f6fd8" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#1f6fd8" stopOpacity={0.04} />
          </linearGradient>
          <linearGradient id="gradientFaturamento" x1="0" y1="0" x2="0" y2="1">
            <stop offset="10%" stopColor="#0f9e60" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#0f9e60" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#e5eefc" strokeDasharray="4 4" />
        <XAxis dataKey="day" tick={{ fill: "#6781a3", fontSize: 12 }} />
        <YAxis tick={{ fill: "#6781a3", fontSize: 12 }} />
        <RechartsTooltip />
        <Legend />
        <Area
          type="monotone"
          dataKey="atendimentos"
          name="Atendimentos"
          stroke="#1f6fd8"
          fill="url(#gradientAtendimento)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="faturamento"
          name="Faturamento (R$)"
          stroke="#0f9e60"
          fill="url(#gradientFaturamento)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

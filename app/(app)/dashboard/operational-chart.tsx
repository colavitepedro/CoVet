"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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

interface MetricBarPoint {
  label: string;
  value: number;
}

interface MetricBarChartProps {
  data: MetricBarPoint[];
  color: string;
  name: string;
  valueFormatter?: (value: number) => string;
  tickFormatter?: (value: number) => string;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(value);
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: value >= 1000 ? 1 : 0
  }).format(value);
}

function formatCompactCurrency(value: number) {
  if (Math.abs(value) < 1000) {
    return formatCurrency(value);
  }

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: 1
  }).format(value);
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div
      style={{
        height: "100%",
        display: "grid",
        placeItems: "center",
        color: "#60758d",
        fontSize: 13,
        textAlign: "center"
      }}
    >
      {message}
    </div>
  );
}

export function OperationalChart({ data }: OperationalChartProps) {
  const hasData = data.some((point) => point.atendimentos > 0 || point.faturamento > 0);

  if (!hasData) {
    return <ChartEmptyState message="Sem dados suficientes para o período selecionado." />;
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 10, left: 2, bottom: 0 }}>
        <defs>
          <linearGradient id="gradientAtendimento" x1="0" y1="0" x2="0" y2="1">
            <stop offset="10%" stopColor="#1f6fd8" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#1f6fd8" stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#e5eefc" strokeDasharray="4 4" />
        <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: "#6781a3", fontSize: 12 }} />
        <YAxis
          yAxisId="appointments"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6781a3", fontSize: 12 }}
          tickFormatter={(value: number) => formatCompactNumber(Number(value))}
        />
        <YAxis
          yAxisId="revenue"
          orientation="right"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6781a3", fontSize: 12 }}
          tickFormatter={(value: number) => formatCompactCurrency(Number(value))}
        />
        <RechartsTooltip
          formatter={(value: number, name: string) => {
            if (name === "Faturamento aceito") {
              return [formatCurrency(Number(value)), name];
            }

            return [String(value), name];
          }}
          labelFormatter={(label: string) => `Dia ${label}`}
        />
        <Legend />
        <Bar
          yAxisId="appointments"
          dataKey="atendimentos"
          name="Atendimentos"
          fill="url(#gradientAtendimento)"
          radius={[10, 10, 0, 0]}
          maxBarSize={28}
        />
        <Line
          type="monotone"
          yAxisId="revenue"
          dataKey="faturamento"
          name="Faturamento aceito"
          stroke="#0f9e60"
          strokeWidth={3}
          dot={{ r: 3, fill: "#0f9e60", strokeWidth: 0 }}
          activeDot={{ r: 5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function MetricBarChart({
  data,
  color,
  name,
  valueFormatter = formatCurrency,
  tickFormatter = formatCompactNumber
}: MetricBarChartProps) {
  const hasData = data.some((point) => point.value > 0);

  if (!hasData) {
    return <ChartEmptyState message="Sem dados suficientes para o período selecionado." />;
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid stroke="#e5eefc" strokeDasharray="4 4" horizontal />
        <XAxis
          type="number"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6781a3", fontSize: 12 }}
          tickFormatter={(value: number) => tickFormatter(Number(value))}
        />
        <YAxis
          type="category"
          dataKey="label"
          width={104}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6781a3", fontSize: 12 }}
        />
        <RechartsTooltip
          formatter={(value: number) => [valueFormatter(Number(value)), name]}
          cursor={{ fill: "rgba(18, 95, 200, 0.05)" }}
        />
        <Bar dataKey="value" name={name} fill={color} radius={[0, 10, 10, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

"use client";

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const COLORS: Record<string, string> = {
  green: "#10b981",
  amber: "#f59e0b",
  red: "#f43f5e",
  slate: "#cbd5e1",
  brand: "#4f46e5",
};

export function CoverageDonut({
  data,
  centerLabel,
  centerValue,
}: {
  data: { name: string; value: number; tone: keyof typeof COLORS }[];
  centerLabel: string;
  centerValue: string;
}) {
  const filtered = data.filter((d) => d.value > 0);
  return (
    <div className="relative h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={filtered} dataKey="value" innerRadius={60} outerRadius={85} paddingAngle={2} stroke="none">
            {filtered.map((d, i) => (
              <Cell key={i} fill={COLORS[d.tone]} />
            ))}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold text-slate-900">{centerValue}</span>
        <span className="text-xs text-slate-400">{centerLabel}</span>
      </div>
    </div>
  );
}

export function CategoryBars({ data }: { data: { name: string; coverage: number }[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 24, right: 16 }}>
          <CartesianGrid horizontal={false} stroke="#f1f5f9" />
          <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} fontSize={11} stroke="#94a3b8" />
          <YAxis type="category" dataKey="name" width={150} fontSize={11} stroke="#64748b" />
          <Tooltip formatter={(v) => `${v}%`} />
          <Bar dataKey="coverage" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

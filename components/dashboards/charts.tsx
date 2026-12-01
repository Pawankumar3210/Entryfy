"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 11 };
const tip = { contentStyle: { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 6, color: "var(--fg)" } };

export function BarCard({ title, data, x, series }: { title: string; data: Record<string, string | number>[]; x: string; series: { key: string; name: string; color?: string }[] }) {
  return (<figure className="rounded-lg border border-line bg-card p-4"><figcaption className="mb-3 text-sm font-medium">{title}</figcaption>
    {data.length === 0 ? <p className="py-10 text-center text-sm text-muted">No data yet.</p> :
      <div className="h-64" role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: "var(--bg-soft)" }} />
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? (i ? "#6366f1" : "var(--accent)")} radius={[3, 3, 0, 0]} />)}</BarChart></ResponsiveContainer></div>}</figure>);
}
export function LineCard({ title, data, x, y, name }: { title: string; data: Record<string, string | number>[]; x: string; y: string; name: string }) {
  return (<figure className="rounded-lg border border-line bg-card p-4"><figcaption className="mb-3 text-sm font-medium">{title}</figcaption>
    <div className="h-64" role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} />
      <Line type="monotone" dataKey={y} name={name} stroke="var(--accent)" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div></figure>);
}

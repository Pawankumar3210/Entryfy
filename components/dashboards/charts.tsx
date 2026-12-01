"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted)", fontSize: 11 };
const tip = { contentStyle: { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, color: "var(--fg)", boxShadow: "0 20px 50px -24px rgba(0,0,0,0.6)" } };

export function BarCard({ title, data, x, series }: { title: string; data: Record<string, string | number>[]; x: string; series: { key: string; name: string; color?: string }[] }) {
  return (<figure className="rounded-2xl border border-line bg-card/90 p-5 shadow-[0_20px_55px_-45px_rgba(0,0,0,0.9)]"><figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />{title}</figcaption>
    {data.length === 0 ? <p className="py-10 text-center text-sm text-muted">No data yet.</p> :
      <div className="h-64" role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} cursor={{ fill: "var(--bg-soft)" }} />
        {series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color ?? (i ? "#818cf8" : "var(--accent)")} radius={[4, 4, 0, 0]} />)}</BarChart></ResponsiveContainer></div>}</figure>);
}
export function LineCard({ title, data, x, y, name }: { title: string; data: Record<string, string | number>[]; x: string; y: string; name: string }) {
  return (<figure className="rounded-2xl border border-line bg-card/90 p-5 shadow-[0_20px_55px_-45px_rgba(0,0,0,0.9)]"><figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold"><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent-2" />{title}</figcaption>
    <div className="h-64" role="img" aria-label={title}><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} />
      <Line type="monotone" dataKey={y} name={name} stroke="var(--accent)" strokeWidth={2.5} dot={false} /></LineChart></ResponsiveContainer></div></figure>);
}

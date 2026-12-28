import { Flag, Leaf, Package, ShoppingBag, UserPlus, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

import { ErrorState, Spinner } from "@/components/common/States";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminStats } from "@/features/admin/api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const MARK = "var(--chart-1)";
const GRID = "var(--chart-grid)";
const AXIS_TEXT = { fill: "var(--muted-foreground)", fontSize: 12 };

function StatTile({
  icon: Icon,
  label,
  value,
  to,
  emphasis,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  to?: string;
  emphasis?: boolean;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" /> {label}
      </span>
      <span className={cn("mt-2 block text-3xl font-semibold", emphasis && "text-destructive")}>
        {value}
      </span>
    </>
  );
  const cls = "block rounded-xl border bg-card p-4 shadow-(--shadow-card)";
  return to ? (
    <Link to={to} className={cn(cls, "transition-colors hover:border-primary/40")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function ChartCard({
  title,
  description,
  children,
  table,
}: {
  title: string;
  description: string;
  children: ReactNode;
  table: { headers: [string, string]; rows: [string, number][] };
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="shrink-0 cursor-pointer text-sm font-medium text-primary hover:underline"
          aria-pressed={asTable}
        >
          {asTable ? "Ver gráfico" : "Ver tabla"}
        </button>
      </div>
      {asTable ? (
        <div className="max-h-72 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{table.headers[0]}</TableHead>
                <TableHead className="text-right">{table.headers[1]}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map(([k, v]) => (
                <TableRow key={k}>
                  <TableCell>{k}</TableCell>
                  <TableCell className="text-right tabular">{formatNumber(v)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function ChartTooltip({ active, payload, label }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const value = Number(payload[0]?.value ?? 0);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-(--shadow-float)">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold">
        {formatNumber(value)} {value === 1 ? "publicación" : "publicaciones"}
      </p>
    </div>
  );
}

const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

export default function AdminDashboardPage() {
  const { data, isPending, isError, refetch } = useAdminStats();
  if (isPending) {
    return (
      <div className="flex justify-center py-20 text-primary">
        <Spinner className="[&_svg]:size-7" />
      </div>
    );
  }
  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const perDay = data.listings_per_day.map((d) => ({ label: shortDay(d.day), count: d.count }));
  const byCategory = data.active_by_category;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Resumen</h1>
        <p className="mt-1 text-muted-foreground">Cómo va la comunidad en los últimos días.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile
          icon={Users}
          label="Usuarios"
          value={formatNumber(data.users_total)}
          to="/admin/usuarios"
        />
        <StatTile icon={UserPlus} label="Nuevos (7 días)" value={formatNumber(data.users_new_7d)} />
        <StatTile
          icon={Package}
          label="Publicaciones activas"
          value={formatNumber(data.listings_active)}
          to="/admin/publicaciones"
        />
        <StatTile
          icon={ShoppingBag}
          label="Ventas (30 días)"
          value={formatNumber(data.sales_30d)}
        />
        <StatTile
          icon={Flag}
          label="Reportes abiertos"
          value={formatNumber(data.reports_open)}
          to="/admin/reportes"
          emphasis={data.reports_open > 0}
        />
        <StatTile icon={Leaf} label="Kg reutilizados" value={formatNumber(data.kg_reused)} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2 xl:items-start">
        <ChartCard
          title="Publicaciones nuevas por día"
          description="Últimos 30 días"
          table={{ headers: ["Día", "Publicaciones"], rows: perDay.map((d) => [d.label, d.count]) }}
        >
          <div
            className="h-64"
            role="img"
            aria-label={`Publicaciones nuevas por día; total ${formatNumber(perDay.reduce((a, d) => a + d.count, 0))} en 30 días`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={perDay}
                margin={{ top: 8, right: 4, bottom: 0, left: -18 }}
                barCategoryGap={2}
              >
                <CartesianGrid vertical={false} stroke={GRID} strokeWidth={1} />
                <XAxis
                  dataKey="label"
                  tick={AXIS_TEXT}
                  tickLine={false}
                  axisLine={{ stroke: GRID }}
                  interval={6}
                />
                <YAxis
                  allowDecimals={false}
                  tick={AXIS_TEXT}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <Tooltip
                  content={(p) => <ChartTooltip {...(p as TooltipContentProps<number, string>)} />}
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                />
                <Bar
                  dataKey="count"
                  fill={MARK}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Publicaciones activas por categoría"
          description="Agrupadas por grupo de categoría"
          table={{
            headers: ["Categoría", "Activas"],
            rows: byCategory.map((c) => [c.category, c.count]),
          }}
        >
          {byCategory.length ? (
            <div
              style={{ height: Math.max(160, byCategory.length * 34) }}
              role="img"
              aria-label="Publicaciones activas por categoría"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={byCategory}
                  layout="vertical"
                  margin={{ top: 0, right: 36, bottom: 0, left: 8 }}
                  barCategoryGap={6}
                >
                  <CartesianGrid horizontal={false} stroke={GRID} strokeWidth={1} />
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="category"
                    tick={AXIS_TEXT}
                    tickLine={false}
                    axisLine={false}
                    width={150}
                  />
                  <Tooltip
                    content={(p) => (
                      <ChartTooltip {...(p as TooltipContentProps<number, string>)} />
                    )}
                    cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  />
                  <Bar
                    dataKey="count"
                    fill={MARK}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="count"
                      position="right"
                      style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No hay publicaciones activas.
            </p>
          )}
        </ChartCard>
      </div>
    </div>
  );
}

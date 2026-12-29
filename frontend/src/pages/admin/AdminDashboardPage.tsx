import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  MessageCircle,
  Package,
  PackageX,
  ReceiptText,
  Truck,
  UserPlus,
} from "lucide-react";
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
import { formatNumber, formatPrice } from "@/lib/format";
import { adminProductPath } from "@/lib/paths";
import { cn } from "@/lib/utils";

const MARK = "var(--chart-1)";
const GRID = "var(--chart-grid)";
const AXIS_TEXT = { fill: "var(--muted-foreground)", fontSize: 12 };

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  to,
  emphasis,
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  hint?: string;
  to?: string;
  emphasis?: boolean;
}) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" /> {label}
      </span>
      <span
        className={cn("mt-2 block text-2xl font-semibold tabular", emphasis && "text-destructive")}
      >
        {value}
      </span>
      {hint ? <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span> : null}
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
  table: { headers: [string, string]; rows: [string, string][] };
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
                  <TableCell className="text-right tabular">{v}</TableCell>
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

function MoneyTooltip({ active, payload, label }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as { revenue: number; orders: number } | undefined;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-(--shadow-float)">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold tabular">{formatPrice(row?.revenue ?? 0)}</p>
      <p className="text-xs text-muted-foreground">
        {formatNumber(row?.orders ?? 0)} {row?.orders === 1 ? "pedido" : "pedidos"}
      </p>
    </div>
  );
}

function UnitsTooltip({ active, payload, label }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const value = Number(payload[0]?.value ?? 0);
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-(--shadow-float)">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold">
        {formatNumber(value)} {value === 1 ? "unidad" : "unidades"}
      </p>
    </div>
  );
}

const shortDay = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

const compactMoney = (value: number) =>
  value >= 1_000_000
    ? `$${formatNumber(Math.round(value / 100_000) / 10)} M`
    : `$${formatNumber(Math.round(value / 1000))} mil`;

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

  const perDay = data.revenue_per_day.map((d) => ({
    label: shortDay(d.day),
    revenue: d.revenue,
    orders: d.orders,
  }));
  const byCategory = data.units_by_category;

  return (
    <div className="space-y-6">
      <title>Resumen · Panel</title>
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Resumen</h1>
        <p className="mt-1 text-muted-foreground">Cómo van las ventas y qué hay por atender.</p>
      </div>

      {data.needs_review ? (
        <Link
          to="/admin/pedidos?revisar=1"
          className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"
        >
          <AlertTriangle className="size-4" aria-hidden="true" />
          {data.needs_review === 1
            ? "1 pedido necesita revisión (pago o reembolso)."
            : `${data.needs_review} pedidos necesitan revisión (pagos o reembolsos).`}
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Banknote} label="Ventas hoy" value={formatPrice(data.revenue_today)} />
        <StatTile icon={CalendarDays} label="Últimos 7 días" value={formatPrice(data.revenue_7d)} />
        <StatTile
          icon={ReceiptText}
          label="Últimos 30 días"
          value={formatPrice(data.revenue_30d)}
          hint={`${formatNumber(data.orders_30d)} pedidos · ticket ${formatPrice(data.average_ticket_30d)}`}
        />
        <StatTile
          icon={UserPlus}
          label="Clientes nuevos (7 días)"
          value={formatNumber(data.customers_new_7d)}
          hint={`${formatNumber(data.customers_total)} en total`}
          to="/admin/clientes"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          icon={Package}
          label="Por alistar"
          value={formatNumber(data.to_prepare)}
          to="/admin/pedidos?estado=paid"
          emphasis={data.to_prepare > 0}
        />
        <StatTile
          icon={Truck}
          label="Por enviar"
          value={formatNumber(data.to_ship)}
          to="/admin/pedidos?estado=preparing"
        />
        <StatTile
          icon={MessageCircle}
          label="Mensajes sin responder"
          value={formatNumber(data.unread_messages)}
          to="/admin/mensajes"
          emphasis={data.unread_messages > 0}
        />
        <StatTile
          icon={PackageX}
          label="Agotados"
          value={formatNumber(data.out_of_stock)}
          hint={`${formatNumber(data.products_active)} productos a la venta`}
          to="/admin/productos?bajo=1"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start">
        <ChartCard
          title="Ventas por día"
          description="Pedidos pagados, últimos 30 días"
          table={{
            headers: ["Día", "Ventas"],
            rows: perDay.map((d) => [d.label, `${formatPrice(d.revenue)} (${d.orders})`]),
          }}
        >
          <div
            className="h-64"
            role="img"
            aria-label={`Ventas por día; total ${formatPrice(data.revenue_30d)} en 30 días`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={perDay}
                margin={{ top: 8, right: 4, bottom: 0, left: 4 }}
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
                  tick={AXIS_TEXT}
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tickFormatter={(v: number) => (v ? compactMoney(v) : "0")}
                />
                <Tooltip
                  content={(p) => <MoneyTooltip {...(p as TooltipContentProps<number, string>)} />}
                  cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                />
                <Bar
                  dataKey="revenue"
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
          title="Unidades vendidas por categoría"
          description="Últimos 30 días"
          table={{
            headers: ["Categoría", "Unidades"],
            rows: byCategory.map((c) => [c.category, formatNumber(c.units)]),
          }}
        >
          {byCategory.length ? (
            <div
              style={{ height: Math.max(160, byCategory.length * 34) }}
              role="img"
              aria-label="Unidades vendidas por categoría"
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
                    width={140}
                  />
                  <Tooltip
                    content={(p) => (
                      <UnitsTooltip {...(p as TooltipContentProps<number, string>)} />
                    )}
                    cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                  />
                  <Bar
                    dataKey="units"
                    fill={MARK}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="units"
                      position="right"
                      style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 600 }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Aún no hay ventas este mes.
            </p>
          )}
        </ChartCard>
      </div>

      {data.low_stock.length ? (
        <section className="rounded-xl border bg-card p-5 shadow-(--shadow-card)">
          <h2 className="font-sans text-base font-semibold tracking-normal">Poco inventario</h2>
          <ul className="mt-3 divide-y">
            {data.low_stock.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link to={adminProductPath(p.id)} className="truncate hover:underline">
                  {p.title ?? "Producto sin nombre"}
                </Link>
                <span
                  className={cn(
                    "shrink-0 font-semibold tabular",
                    p.stock === 0 && "text-destructive",
                  )}
                >
                  {p.stock === 0 ? "Agotado" : `${p.stock} en inventario`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

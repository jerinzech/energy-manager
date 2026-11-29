import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildAnalyticsReportCsv,
  buildPortfolioAnalytics,
  type BuildingAnalyticsRow,
  type EnergyExchangeEntry,
  type PortfolioSeriesPoint,
  type TimeframeRange,
  type TradeStatus,
} from '../engine';
import { AppShell } from '../components/AppShell';
import { DemoGuideDrawer } from '../components/DemoGuideDrawer';
import { useHqSync, useRoomName } from '../sync/useNeighborhoodSync';

type MetricView = 'energy' | 'money' | 'incidents';
type AnalyticsView = 'overview' | 'details';
type LedgerFilter = 'all' | 'sold' | 'bought' | 'approved' | 'rejected' | 'pending';

/** Grid-Sense platform commission: 2.5% of customer saved costs. */
const COMMISSION_RATE = 0.025;

const TIMEFRAMES: TimeframeRange[] = ['1D', '1W', '1M', '1Y', 'MAX'];

const AXIS_TICK = { fill: '#6b7280', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' };

function fmt(n: number | undefined): string {
  return n == null ? '—' : Math.round(n).toLocaleString('en-US');
}

function fmt1(n: number | undefined): string {
  return n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** EUR formatter with cents for small amounts and clean integers from €100 up. */
function fmtEurDec(n: number): string {
  return `€${n.toLocaleString('en-US', {
    minimumFractionDigits: n < 100 ? 2 : 0,
    maximumFractionDigits: n < 100 ? 2 : 0,
  })}`;
}

const LEDGER_STATUS_BADGE: Record<TradeStatus, string> = {
  AUTO_APPROVED: 'bg-emerald-50 text-emerald-700',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  AUTO_REJECTED: 'bg-red-50 text-red-600',
  REJECTED: 'bg-red-100 text-red-700',
  PENDING: 'bg-amber-50 text-amber-700',
};

function KpiCard({
  label,
  badge,
  badgeClass,
  value,
  valueClass = 'text-[#111827]',
  sub,
  subClass = 'text-[#6b7280]',
  onClick,
}: {
  label: string;
  badge: string;
  badgeClass: string;
  value: ReactNode;
  valueClass?: string;
  sub: string;
  subClass?: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="card w-full appearance-none text-left transition hover:border-slate-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0d9488]"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="label">{label}</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium ${badgeClass}`}
          >
            {badge}
          </span>
        </span>
        <span className={`metric mt-2.5 block text-3xl ${valueClass}`}>{value}</span>
        <span className={`tnum mt-2 block text-xs ${subClass}`}>{sub}</span>
        <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0d9488]">
          View details →
        </span>
      </button>
    );
  }
  return (
    <div className="card">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium ${badgeClass}`}>
          {badge}
        </span>
      </div>
      <div className={`metric mt-2.5 text-3xl ${valueClass}`}>{value}</div>
      <p className={`tnum mt-2 text-xs ${subClass}`}>{sub}</p>
    </div>
  );
}

function HistoryTooltip({
  active,
  payload,
  metric,
}: {
  active?: boolean;
  payload?: Array<{ payload?: PortfolioSeriesPoint }>;
  metric: MetricView;
}) {
  const pt = active ? payload?.[0]?.payload : undefined;
  if (!pt) return null;
  const formatEnergy = (val: number) =>
    pt.energyUnit === 'MWh' ? `${fmt1(val)} MWh` : `${fmt(val)} kWh`;

  return (
    <div className="min-w-[190px] rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-[#111827] shadow-lg">
      <div className="mb-1.5 border-b border-slate-100 pb-1 font-mono text-[11px] font-semibold">
        {pt.label}
      </div>
      {metric === 'energy' && (
        <div className="space-y-1 font-mono text-[11px] tabular-nums">
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#6b7280]">
              <span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Generated
            </span>
            <span className="font-semibold">{formatEnergy(pt.generated)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#6b7280]">
              <span className="h-2 w-2 rounded-full bg-[#10b981]" /> Saved
            </span>
            <span className="font-semibold text-[#059669]">{formatEnergy(pt.saved)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#6b7280]">
              <span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Sold
            </span>
            <span className="font-semibold text-[#0d9488]">{formatEnergy(pt.sold)}</span>
          </div>
        </div>
      )}
      {metric === 'money' && (
        <div className="space-y-1 font-mono text-[11px] tabular-nums">
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#6b7280]">
              <span className="h-2 w-2 rounded-full bg-[#10b981]" /> Saved
            </span>
            <span className="font-semibold text-[#059669]">€{fmt(pt.moneySavedEur)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="flex items-center gap-1.5 text-[#6b7280]">
              <span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Sold
            </span>
            <span className="font-semibold text-[#0d9488]">€{fmt(pt.moneyGeneratedEur)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#6b7280]">2.5% Commission</span>
            <span className="font-semibold text-[#b45309]">
              €{(pt.moneySavedEur * COMMISSION_RATE).toFixed(2)}
            </span>
          </div>
          <div className="mt-1 flex justify-between gap-4 border-t border-slate-100 pt-1">
            <span className="text-[#6b7280]">Total Value</span>
            <span className="font-bold">€{fmt(pt.totalValueEur)}</span>
          </div>
        </div>
      )}
      {metric === 'incidents' && (
        <div className="flex justify-between gap-4 font-mono text-[11px] tabular-nums">
          <span className="text-[#6b7280]">Grid Incidents</span>
          <span className={`font-semibold ${pt.incidents > 2 ? 'text-[#ef4444]' : 'text-[#d97706]'}`}>
            {pt.incidents}
          </span>
        </div>
      )}
    </div>
  );
}

export default function HqPage() {
  const room = useRoomName();
  const navigate = useNavigate();
  const { data, mode, dispatch } = useHqSync(room);
  const [searchParams, setSearchParams] = useSearchParams();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const [metric, setMetric] = useState<MetricView>('energy');
  const [range, setRange] = useState<TimeframeRange>('MAX');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [exported, setExported] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const activeView: AnalyticsView =
    searchParams.get('view') === 'details' ? 'details' : 'overview';

  const setView = (nextView: AnalyticsView, scrollToId?: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('room', room);
    if (nextView === 'details') next.set('view', 'details');
    else next.delete('view');
    setSearchParams(next);
    if (scrollToId) {
      window.setTimeout(() => {
        document
          .getElementById(scrollToId)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const analytics = useMemo(() => buildPortfolioAnalytics(data), [data]);
  const { totals, exchangeLedger } = analytics;
  const summary = analytics.summaryByRange[range];
  const chartData = analytics.history[range];
  const byBuilding = analytics.byBuildingByRange[range];
  const energyUnit = summary.energyUnit;
  const fmtEnergyVal = (val: number, unit: 'kWh' | 'MWh' = energyUnit) =>
    unit === 'MWh' ? fmt1(val) : fmt(val);

  // Building-level marketplace pulse.
  const trades = data.trades ?? [];
  const autoApprovedCount = trades.filter(
    (t) => t.status === 'AUTO_APPROVED' || t.status === 'APPROVED',
  ).length;
  const autoRejectedCount = trades.filter(
    (t) => t.status === 'AUTO_REJECTED' || t.status === 'REJECTED',
  ).length;
  const pendingTradesCount = trades.filter((t) => t.status === 'PENDING').length;
  const agenticCount = data.sites.filter((s) => s.aiEnabled && s.optimized).length;

  // 2.5% platform commission on customer saved costs.
  const rangeCommissionEur = summary.moneySavedEur * COMMISSION_RATE;
  const todayCommissionEur = totals.moneySavedTodayEur * COMMISSION_RATE;

  const ledgerFilters: Array<[LedgerFilter, string]> = [
    ['all', 'All'],
    ['sold', 'Sold'],
    ['bought', 'Bought'],
    ['approved', 'Auto-Approved'],
    ['rejected', 'Auto-Rejected'],
    ['pending', 'Pending'],
  ];
  const filteredLedger = exchangeLedger.filter((tx: EnergyExchangeEntry) => {
    if (ledgerFilter === 'sold') return tx.direction === 'Sold to';
    if (ledgerFilter === 'bought') return tx.direction === 'Bought from';
    if (ledgerFilter === 'approved')
      return tx.status === 'AUTO_APPROVED' || tx.status === 'APPROVED';
    if (ledgerFilter === 'rejected')
      return tx.status === 'AUTO_REJECTED' || tx.status === 'REJECTED';
    if (ledgerFilter === 'pending') return tx.status === 'PENDING';
    return true;
  });

  // Portfolio totals for the Detailed Stats footer.
  const totalSavedKwh = byBuilding.reduce((sum, b) => sum + b.savedKwh, 0);
  const totalSoldKwh = byBuilding.reduce((sum, b) => sum + b.soldKwh, 0);
  const totalNetEur = byBuilding.reduce((sum, b) => sum + b.netValueEur, 0);
  const totalFeeEur = byBuilding.reduce(
    (sum, b) => sum + b.moneySavedEur * COMMISSION_RATE,
    0,
  );
  const autonomousRatePct = Math.round(
    ((autoApprovedCount + autoRejectedCount) / Math.max(1, trades.length)) * 100,
  );
  const peakReductionPct = Math.round(
    ((data.substation.baselinePeakKw - data.substation.optimizedPeakKw) /
      Math.max(1, data.substation.baselinePeakKw)) *
      100,
  );

  const handleExportReport = () => {
    const blob = new Blob([buildAnalyticsReportCsv(data)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grid-sense-report-${room}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  const runDemoStep = (step: number) => {
    setDemoStep(step);
    const q = `?room=${encodeURIComponent(room)}`;
    if (step === 1) {
      void dispatch({ type: 'RESET_ALL' });
      void dispatch({ type: 'SET_CLOCK', slot: 13, playing: false });
    } else if (step === 2) {
      void dispatch({ type: 'SET_SCENARIO', scenario: 'unexpected' });
      void dispatch({ type: 'OPTIMIZE_ALL' });
    } else if (step === 3) {
      navigate(`/sites/alptech-hq${q}`);
    } else if (step === 4) {
      navigate(`/switchboard${q}`);
    } else if (step === 5) {
      setMetric('money');
      setRange('MAX');
    }
  };

  const feederPct = Math.min(
    100,
    Math.round((data.substation.currentKw / Math.max(1, data.substation.capKw)) * 100),
  );

  return (
    <AppShell
      room={room}
      hqData={data}
      syncMode={mode}
      onDispatch={dispatch}
      activeNav="hq"
      title="Master Analytics"
      subtitle="Portfolio energy, financial returns, and grid exchange across 5 Grenoble buildings"
      onOpenDemoGuide={() => setDemoOpen(true)}
      headerActions={
        <>
          <button type="button" className="btn btn-accent" onClick={handleExportReport}>
            {exported ? <Check className="h-4 w-4 text-emerald-400" /> : <Download className="h-4 w-4" />}
            {exported ? 'Report Exported' : 'Generate Report'}
          </button>
          <Link
            to={`/switchboard?room=${encodeURIComponent(room)}`}
            className="btn btn-secondary no-underline hover:no-underline"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#6b7280]" />
            Switchboard
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        {/* Top strip — segmented view switcher (+ detailed-stats timeframe bar) */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Analytics view">
            {([['overview', 'Master Analytics'], ['details', 'Detailed Stats']] as Array<
              [AnalyticsView, string]
            >).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeView === id}
                className={`rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition ${
                  activeView === id
                    ? 'bg-white font-semibold text-[#111827] shadow-sm'
                    : 'text-[#6b7280] hover:text-[#111827]'
                }`}
                onClick={() => setView(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {activeView === 'details' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Detailed timeframe range">
                {TIMEFRAMES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={range === id}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      range === id
                        ? 'bg-white font-semibold text-[#111827] shadow-sm'
                        : 'text-[#6b7280] hover:text-[#111827]'
                    }`}
                    onClick={() => setRange(id)}
                  >
                    {id}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setView('overview')}
              >
                <ArrowLeft className="h-4 w-4 text-[#6b7280]" />
                Back to Master Analytics
              </button>
            </div>
          )}
        </section>

        {activeView === 'overview' ? (
          <>
            {/* Section 1 — 4 clickable top KPI cards (synced to active timeframe) */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                label={`Total Energy (${range})`}
                badge={range === '1D' ? `${fmt(totals.generatedKwhToday)} kWh live` : `${fmt(totals.generatedKwhToday)} kWh today`}
                badgeClass="bg-amber-50 text-amber-700"
                value={
                  <>
                    {fmtEnergyVal(summary.generated)}
                    <span className="ml-1.5 text-sm font-normal text-[#6b7280]">{energyUnit}</span>
                  </>
                }
                sub={`${fmtEnergyVal(summary.saved)} ${energyUnit} saved · ${fmtEnergyVal(summary.sold)} ${energyUnit} sold`}
                onClick={() => setView('details', 'details-buildings')}
              />
              <KpiCard
                label={`Customer Value (${range})`}
                badge={`+€${fmt(totals.netBenefitTodayEur)} today`}
                badgeClass="bg-emerald-50 text-emerald-700"
                value={`€${fmt(summary.totalValueEur)}`}
                sub={`€${fmt(summary.moneySavedEur)} saved · €${fmt(summary.moneyGeneratedEur)} sold`}
                onClick={() => setView('details', 'details-buildings')}
              />
              <KpiCard
                label={`Platform Commission (${range})`}
                badge="2.5% of saved"
                badgeClass="bg-amber-50 text-amber-700"
                valueClass="text-[#b45309]"
                value={fmtEurDec(rangeCommissionEur)}
                sub={`+${fmtEurDec(todayCommissionEur)} today · 2.5% of €${fmt(summary.moneySavedEur)} saved`}
                onClick={() => setView('details', 'details-governance')}
              />
              <KpiCard
                label="Grid Feeder & Incidents"
                badge={totals.activeIncidents === 0 ? 'All clear' : `${totals.activeIncidents} active`}
                badgeClass={
                  totals.activeIncidents === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                }
                valueClass={data.substation.breaching ? 'text-[#ef4444]' : 'text-[#111827]'}
                value={
                  <>
                    {fmt(data.substation.currentKw)}
                    <span className="ml-1.5 text-sm font-normal text-[#6b7280]">
                      / {fmt(data.substation.capKw)} kW
                    </span>
                  </>
                }
                sub={`Selling +${fmt(data.totals.totalExportKw)} kW · ${pendingTradesCount} pending approvals`}
                subClass="text-[#0d9488]"
                onClick={() => setView('details', 'details-ledger')}
              />
            </section>

            {/* Section 2 — Performance graph card (1D | 1W | 1M | 1Y | MAX) */}
            <section className="card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="section-title">
                    Portfolio Performance{' '}
                    <span className="ml-1 text-xs font-medium text-[#6b7280]">
                      · {summary.periodLabel}
                    </span>
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#6b7280]">
                    {metric === 'energy' && (
                      <>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Generated</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#10b981]" /> Saved</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Sold</span>
                      </>
                    )}
                    {metric === 'money' && (
                      <>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#10b981]" /> Cost Saved</span>
                        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Export Revenue</span>
                      </>
                    )}
                    {metric === 'incidents' && <span>Feeder breaches and guardian escalations across {summary.periodLabel}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Chart metric">
                    {([['energy', `Energy (${energyUnit})`], ['money', 'Money (€)'], ['incidents', 'Incidents']] as Array<[MetricView, string]>).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={metric === id}
                        className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                          metric === id ? 'bg-white font-semibold text-[#111827] shadow-sm' : 'text-[#6b7280] hover:text-[#111827]'
                        }`}
                        onClick={() => setMetric(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Timeframe range">
                    {TIMEFRAMES.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={range === id}
                        className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                          range === id ? 'bg-white font-semibold text-[#111827] shadow-sm' : 'text-[#6b7280] hover:text-[#111827]'
                        }`}
                        onClick={() => setRange(id)}
                      >
                        {id}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 w-full" style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height={280}>
                  {metric === 'energy' ? (
                    <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <defs>
                        {([['gen', '#f59e0b'], ['sav', '#10b981'], ['sold', '#0d9488']] as const).map(([k, color]) => (
                          <linearGradient key={k} id={`${uid}-${k}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={color} stopOpacity={0.2} />
                            <stop offset="100%" stopColor={color} stopOpacity={0.01} />
                          </linearGradient>
                        ))}
                      </defs>
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} minTickGap={20} />
                      <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                      <Tooltip content={<HistoryTooltip metric="energy" />} />
                      <Area type="monotone" dataKey="generated" stroke="#f59e0b" strokeWidth={2} fill={`url(#${uid}-gen)`} isAnimationActive={false} />
                      <Area type="monotone" dataKey="saved" stroke="#10b981" strokeWidth={2} fill={`url(#${uid}-sav)`} isAnimationActive={false} />
                      <Area type="monotone" dataKey="sold" stroke="#0d9488" strokeWidth={2} fill={`url(#${uid}-sold)`} isAnimationActive={false} />
                    </AreaChart>
                  ) : metric === 'money' ? (
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }} barGap={3}>
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} minTickGap={20} />
                      <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v: number) => `€${v}`} />
                      <Tooltip cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} content={<HistoryTooltip metric="money" />} />
                      <Bar dataKey="moneySavedEur" fill="#10b981" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="moneyGeneratedEur" fill="#0d9488" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  ) : (
                    <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: '#e5e7eb' }} tickLine={false} minTickGap={20} />
                      <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }} content={<HistoryTooltip metric="incidents" />} />
                      <Bar dataKey="incidents" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                        {chartData.map((pt) => (
                          <Cell key={pt.label} fill={pt.incidents > 2 ? '#ef4444' : '#f59e0b'} />
                        ))}
                      </Bar>
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </section>

            {/* Section 3 — Virtual Energy Marketplace Pulse */}
            <section className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Virtual Energy Marketplace Pulse</h2>
                <span className="font-mono text-[11px] text-[#6b7280]">
                  Live building-level block orders
                </span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-[#6b7280]">
                    Buildings Agentic
                  </div>
                  <div className="mt-1 text-xl font-bold text-[#111827]">
                    {agenticCount} / {data.sites.length}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                    Auto-Approved
                  </div>
                  <div className="mt-1 text-xl font-bold text-emerald-700">{autoApprovedCount}</div>
                </div>
                <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-red-600">
                    Auto-Rejected
                  </div>
                  <div className="mt-1 text-xl font-bold text-red-600">{autoRejectedCount}</div>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wide text-amber-700">
                    Pending Manager Approval
                  </div>
                  <div className="mt-1 text-xl font-bold text-amber-700">{pendingTradesCount}</div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-100 bg-amber-50/70 p-4">
                <div>
                  <div className="text-[12px] font-semibold text-[#92400e]">
                    2.5% Commission ({range})
                  </div>
                  <div className="metric mt-1 text-2xl text-[#b45309]">
                    {fmtEurDec(rangeCommissionEur)}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#b45309]">
                    +{fmtEurDec(todayCommissionEur)} today · 2.5% of €{fmt(summary.moneySavedEur)} saved
                  </div>
                </div>
                <button type="button" className="btn btn-accent" onClick={() => setView('details')}>
                  Open Detailed Stats →
                </button>
              </div>
            </section>

            {/* Section 4 — Connected Company Dashboards */}
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Connected Company Dashboards</h2>
                <span className="font-mono text-[11px] text-[#6b7280]">
                  {data.sites.length} buildings · live facility managers
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {data.sites.map((site) => {
                  const row = byBuilding.find((b) => b.id === site.id);
                  const effectiveOn = site.online && data.serverOnline;
                  const dotColor = !effectiveOn
                    ? '#9ca3af'
                    : site.breaching
                      ? '#ef4444'
                      : site.optimized && !site.failSafe
                        ? '#10b981'
                        : '#2563eb';
                  const gridPct = Math.min(100, (site.currentKw / Math.max(1, site.capKw)) * 100);
                  return (
                    <article key={site.id} className={`card !p-4 ${effectiveOn ? '' : 'opacity-70'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span className="truncate text-[13px] font-bold tracking-[-0.01em] text-[#111827]">
                            {site.name}
                          </span>
                        </div>
                        {site.pendingTradeCount > 0 && (
                          <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-amber-700">
                            Pending
                          </span>
                        )}
                      </div>
                      <div className="mt-2 font-mono text-[11.5px] tabular-nums text-[#4b5563]">
                        {fmt(site.currentKw)} / {site.capKw} kW
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${gridPct}%`, backgroundColor: dotColor }}
                        />
                      </div>
                      <div className="mt-3 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6b7280]">Rooftop export</span>
                          <span className="tnum font-semibold text-[#0d9488]">
                            +{fmt(site.currentExportKw)} kW
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6b7280]">Limit</span>
                          <span className="tnum font-semibold text-[#111827]">
                            €{site.autoTradeLimitEur}/trade
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#6b7280]">2.5% Fee</span>
                          <span className="tnum font-semibold text-[#b45309]">
                            {fmtEurDec((row?.moneySavedEur ?? 0) * COMMISSION_RATE)}
                          </span>
                        </div>
                      </div>
                      <Link
                        to={`/sites/${site.id}?room=${encodeURIComponent(room)}&from=hq`}
                        className="btn btn-secondary mt-3 w-full !min-h-0 justify-center !py-1.5 text-[11.5px] no-underline hover:no-underline"
                      >
                        Open Dashboard →
                      </Link>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* ── Detailed Stats ── */}
            <section id="details-buildings" className="card min-w-0 scroll-mt-24">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">By-Building Breakdown ({range})</h2>
                <span className="font-mono text-[11px] text-[#6b7280]">{summary.periodLabel}</span>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Building</th>
                      <th className="text-right">Limit</th>
                      <th className="text-right">Generated</th>
                      <th className="text-right">Saved</th>
                      <th className="text-right">Sold</th>
                      <th className="text-right">Net Value</th>
                      <th className="text-right">2.5% Fee</th>
                      <th className="text-right">Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byBuilding.map((b: BuildingAnalyticsRow) => {
                      const site = data.sites.find((s) => s.id === b.id);
                      const dotColor = !b.online
                        ? '#9ca3af'
                        : b.breaching
                          ? '#ef4444'
                          : '#10b981';
                      const bUnit = b.energyUnit;
                      return (
                        <tr key={b.id}>
                          <td className="whitespace-nowrap">
                            <Link
                              to={`/sites/${b.id}?room=${encodeURIComponent(room)}&from=hq`}
                              className="flex items-center gap-2.5 font-semibold text-[#111827] no-underline hover:text-[#0d9488] hover:underline"
                            >
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: dotColor }}
                              />
                              {b.name}
                            </Link>
                          </td>
                          <td className="tnum whitespace-nowrap text-right text-[#4b5563]">
                            €{site?.autoTradeLimitEur ?? '—'}
                          </td>
                          <td className="tnum whitespace-nowrap text-right text-[#111827]">
                            {fmtEnergyVal(b.generatedKwh, bUnit)} {bUnit}
                          </td>
                          <td className="tnum whitespace-nowrap text-right text-[#059669]">
                            {fmtEnergyVal(b.savedKwh, bUnit)} {bUnit}
                          </td>
                          <td className="tnum whitespace-nowrap text-right text-[#0d9488]">
                            {fmtEnergyVal(b.soldKwh, bUnit)} {bUnit}
                          </td>
                          <td className="tnum whitespace-nowrap text-right font-semibold text-[#111827]">
                            +€{fmt(b.netValueEur)}
                          </td>
                          <td className="tnum whitespace-nowrap text-right font-semibold text-[#b45309]">
                            {fmtEurDec(b.moneySavedEur * COMMISSION_RATE)}
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <Link
                              to={`/sites/${b.id}?room=${encodeURIComponent(room)}&from=hq`}
                              className="text-[11.5px] font-semibold text-[#0d9488] no-underline hover:underline"
                            >
                              Open →
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 font-bold">
                      <td className="whitespace-nowrap text-[#111827]">Portfolio Total</td>
                      <td />
                      <td />
                      <td className="tnum whitespace-nowrap text-right text-[#059669]">
                        {fmtEnergyVal(totalSavedKwh)} {energyUnit}
                      </td>
                      <td className="tnum whitespace-nowrap text-right text-[#0d9488]">
                        {fmtEnergyVal(totalSoldKwh)} {energyUnit}
                      </td>
                      <td className="tnum whitespace-nowrap text-right text-[#111827]">
                        +€{fmt(totalNetEur)}
                      </td>
                      <td className="tnum whitespace-nowrap text-right text-[#b45309]">
                        {fmtEurDec(totalFeeEur)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            <section id="details-ledger" className="card min-w-0 scroll-mt-24">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="section-title">Virtual Energy Marketplace Ledger</h2>
                  <p className="mt-0.5 text-[11.5px] text-[#6b7280]">
                    Live block orders and agent decisions across the campus
                  </p>
                </div>
                <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Ledger filter">
                  {ledgerFilters.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={ledgerFilter === id}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition ${
                        ledgerFilter === id
                          ? 'bg-white font-semibold text-[#111827] shadow-sm'
                          : 'text-[#6b7280] hover:text-[#111827]'
                      }`}
                      onClick={() => setLedgerFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Building</th>
                      <th>Direction</th>
                      <th>Counterparty</th>
                      <th className="text-right">kWh</th>
                      <th className="text-right">€/kWh</th>
                      <th className="text-right">€ Amount</th>
                      <th>Decision</th>
                      <th>Decided By</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLedger.map((tx: EnergyExchangeEntry) => {
                      const isSold = tx.direction === 'Sold to';
                      return (
                        <tr key={tx.id}>
                          <td className="tnum whitespace-nowrap text-[#6b7280]">{tx.time}</td>
                          <td className="whitespace-nowrap text-[12px] font-semibold text-[#111827]">
                            {tx.shortSiteName}
                          </td>
                          <td className="whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                                isSold ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {isSold ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownLeft className="h-3 w-3" />}
                              {tx.direction}
                            </span>
                          </td>
                          <td className="whitespace-nowrap text-[#4b5563]">{tx.counterparty}</td>
                          <td className="tnum whitespace-nowrap text-right text-[#111827]">{tx.kwh}</td>
                          <td className="tnum whitespace-nowrap text-right text-[#4b5563]">
                            €{tx.rateEurPerKwh.toFixed(2)}
                          </td>
                          <td
                            className={`tnum whitespace-nowrap text-right font-semibold ${
                              isSold ? 'text-[#059669]' : 'text-[#111827]'
                            }`}
                          >
                            {isSold ? '+' : '−'}€{tx.amountEur.toFixed(1)}
                          </td>
                          <td className="whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-wide ${LEDGER_STATUS_BADGE[tx.status]}`}
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="whitespace-nowrap text-[11.5px] text-[#4b5563]">
                            {tx.decidedBy}
                          </td>
                          <td className="max-w-[280px] text-[11px] leading-snug text-[#6b7280]">
                            {tx.reason}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredLedger.length === 0 && (
                      <tr>
                        <td colSpan={10} className="py-6 text-center text-xs text-[#6b7280]">
                          No marketplace orders match this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="details-governance" className="card min-w-0 scroll-mt-24">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">
                  AI Governance, 2.5% Commission Revenue &amp; Substation Headroom
                </h2>
                <span className="font-mono text-[11px] text-[#6b7280]">{summary.periodLabel}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-amber-700">
                    2.5% Commission ({range})
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#b45309]">
                    {fmtEurDec(rangeCommissionEur)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-[#6b7280]">
                    Daily Run-Rate
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#111827]">
                    {fmtEurDec(todayCommissionEur)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-[#6b7280]">
                    Saved-Cost Base
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#111827]">
                    €{fmt(summary.moneySavedEur)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-emerald-700">
                    AI Autonomous Rate
                  </div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">{autonomousRatePct}%</div>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-amber-700">
                    Pending Approvals
                  </div>
                  <div className="mt-1 text-lg font-bold text-amber-700">{pendingTradesCount}</div>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-[#6b7280]">
                    Feeder Peak Reduction
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#111827]">{peakReductionPct}%</div>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[#111827]">
                    Live Substation Capacity
                  </span>
                  <span className="tnum font-mono text-[11.5px] font-semibold text-[#4b5563]">
                    {fmt(data.substation.currentKw)} / {fmt(data.substation.capKw)} kW ·{' '}
                    {fmt(data.substation.headroomKw)} kW headroom
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${feederPct}%`,
                      background: data.substation.breaching ? '#ef4444' : '#10b981',
                    }}
                  />
                </div>
                <div className="mt-1.5 flex flex-wrap justify-between gap-2 font-mono text-[10px] text-[#6b7280]">
                  <span>baseline peak {fmt(data.substation.baselinePeakKw)} kW</span>
                  <span>optimized peak {fmt(data.substation.optimizedPeakKw)} kW</span>
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      <DemoGuideDrawer
        open={demoOpen}
        activeStep={demoStep}
        onRunStep={runDemoStep}
        onClose={() => setDemoOpen(false)}
      />
    </AppShell>
  );
}

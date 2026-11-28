import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Check, Download, SlidersHorizontal } from 'lucide-react';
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
} from '../engine';
import { AppShell } from '../components/AppShell';
import { DemoGuideDrawer } from '../components/DemoGuideDrawer';
import { useHqSync, useRoomName } from '../sync/useNeighborhoodSync';

type MetricView = 'energy' | 'money' | 'incidents';

const TIMEFRAMES: TimeframeRange[] = ['1D', '1W', '1M', '1Y', 'MAX'];

const AXIS_TICK = { fill: '#6b7280', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' };

function fmt(n: number | undefined): string {
  return n == null ? '—' : Math.round(n).toLocaleString('en-US');
}

function fmt1(n: number | undefined): string {
  return n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

function KpiCard({
  label,
  badge,
  badgeClass,
  value,
  valueClass = 'text-[#111827]',
  sub,
  subClass = 'text-[#6b7280]',
}: {
  label: string;
  badge: string;
  badgeClass: string;
  value: ReactNode;
  valueClass?: string;
  sub: string;
  subClass?: string;
}) {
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
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const [metric, setMetric] = useState<MetricView>('energy');
  const [range, setRange] = useState<TimeframeRange>('MAX');
  const [exported, setExported] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const analytics = useMemo(() => buildPortfolioAnalytics(data), [data]);
  const { totals, exchangeLedger } = analytics;
  const summary = analytics.summaryByRange[range];
  const chartData = analytics.history[range];
  const byBuilding = analytics.byBuildingByRange[range];
  const energyUnit = summary.energyUnit;
  const fmtEnergyVal = (val: number, unit: 'kWh' | 'MWh' = energyUnit) =>
    unit === 'MWh' ? fmt1(val) : fmt(val);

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
        {/* Section 1 — 4 Minimal Top KPI Cards (synced to active timeframe) */}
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
          />
          <KpiCard
            label={`Total Financial Value (${range})`}
            badge={`+€${fmt(totals.netBenefitTodayEur)} today`}
            badgeClass="bg-emerald-50 text-emerald-700"
            value={`€${fmt(summary.totalValueEur)}`}
            sub={`€${fmt(summary.moneySavedEur)} saved · €${fmt(summary.moneyGeneratedEur)} sold`}
          />
          <KpiCard
            label={`Total Incidents (${range})`}
            badge={totals.activeIncidents === 0 ? 'All clear' : 'Attention'}
            badgeClass={totals.activeIncidents === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}
            valueClass={totals.activeIncidents === 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}
            value={
              <>
                {totals.activeIncidents}
                <span className="ml-1.5 text-sm font-normal text-[#6b7280]">active</span>
              </>
            }
            sub={`${summary.incidents} in ${range} · ${summary.resolvedIncidents} resolved`}
          />
          <KpiCard
            label="Grid Feeder Load"
            badge={`${feederPct}% cap`}
            badgeClass="bg-slate-100 text-[#4b5563]"
            valueClass={data.substation.breaching ? 'text-[#ef4444]' : 'text-[#111827]'}
            value={
              <>
                {fmt(data.substation.currentKw)}
                <span className="ml-1.5 text-sm font-normal text-[#6b7280]">
                  / {fmt(data.substation.capKw)} kW
                </span>
              </>
            }
            sub={`Selling +${fmt(data.totals.totalExportKw)} kW to grid`}
            subClass="text-[#0d9488]"
          />
        </section>

        {/* Section 2 — Performance Graph Card (1D | 1W | 1M | 1Y | MAX) */}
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

        {/* Section 3 — 2-Column HQ Breakdown */}
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="card min-w-0 lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h2 className="section-title">By Building — Energy &amp; Value ({range})</h2>
              <span className="font-mono text-[11px] text-[#6b7280]">{summary.periodLabel}</span>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Building</th>
                    <th className="text-right">Generated</th>
                    <th className="text-right">Saved</th>
                    <th className="text-right">Sold</th>
                    <th className="text-right">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {byBuilding.map((b: BuildingAnalyticsRow) => {
                    const dotColor = !b.online ? '#9ca3af' : b.breaching ? '#ef4444' : '#10b981';
                    const bUnit = b.energyUnit;
                    return (
                      <tr key={b.id}>
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dotColor }} />
                            <div>
                              <Link
                                to={`/sites/${b.id}?room=${encodeURIComponent(room)}`}
                                className="font-semibold text-[#111827] no-underline hover:text-[#0d9488] hover:underline"
                              >
                                {b.name}
                              </Link>
                              <div className="text-[11px] text-[#6b7280]">{b.role}</div>
                            </div>
                          </div>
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
                        <td
                          className="whitespace-nowrap text-right"
                          title={`€${fmt(b.moneySavedEur)} saved · €${fmt(b.moneyGeneratedEur)} sold`}
                        >
                          <div className="tnum font-semibold text-[#111827]">+€{fmt(b.netValueEur)}</div>
                          <div className="tnum text-[10.5px] text-[#6b7280]">
                            €{fmt(b.moneySavedEur)} / €{fmt(b.moneyGeneratedEur)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card min-w-0 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="section-title">Energy Exchange Ledger</h2>
              <span className="font-mono text-[11px] text-[#6b7280]">Sold / Bought</span>
            </div>
            <div className="mt-4 divide-y divide-slate-100">
              {exchangeLedger.map((tx: EnergyExchangeEntry) => {
                const isSold = tx.direction === 'Sold to';
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tnum text-[11px] text-[#6b7280]">{tx.time}</span>
                        <span className="text-xs font-semibold text-[#111827]">{tx.shortSiteName}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                            isSold ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isSold ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownLeft className="h-3 w-3" />}
                          {tx.direction}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] text-[#6b7280]">{tx.counterparty}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className={`text-xs font-semibold ${isSold ? 'text-[#059669]' : 'text-[#111827]'}`}>
                        {isSold ? '+' : '−'}€{tx.amountEur.toFixed(1)}
                      </div>
                      <div className="text-[10.5px] text-[#6b7280]">{tx.kwh} kWh</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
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

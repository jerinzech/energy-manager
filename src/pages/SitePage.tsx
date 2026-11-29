import { useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BatteryCharging,
  Box,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Power,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  SITE_BY_ID,
  buildFacilityEsgCsv,
  buildFacilityTelemetry,
  type CarChargeState,
  type FacilityAlert,
  type FloorPowerStat,
  type ParkingTerminal,
  type SavingsPoint,
  type SiteId,
  type TimeframeRange,
  type TradeStatus,
} from '../engine';
import { AppShell } from '../components/AppShell';
import { DemoGuideDrawer } from '../components/DemoGuideDrawer';
import { ForecastChart } from '../components/ForecastChart';
import { FacilityBuilding3D } from '../scene3d/FacilityBuilding3D';
import { useHqSync, useRoomName, useSiteSync } from '../sync/useNeighborhoodSync';

type WorkspaceTab = 'energy' | '3d' | 'floors' | 'schedule';
type FloorFilter = 'ALL' | 'P1' | 'P2';

const TIMEFRAMES: TimeframeRange[] = ['1D', '1W', '1M', '1Y', 'MAX'];

interface TimelineItem {
  key: string;
  at: string;
  actor: string;
  message: string;
  dotColor: string;
  badgeCls: string;
  canApprove: boolean;
  /** Present when this timeline entry is a decidable marketplace trade. */
  tradeId?: string;
  canDecideTrade?: boolean;
}

function fmtTime(at: string): string {
  return at.includes('T') ? at.slice(11, 16) : at;
}

function SavingsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: SavingsPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="min-w-[176px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-[#111827] shadow-lg">
      <div className="mb-1 border-b border-slate-100 pb-1 font-mono text-[11px] font-semibold">
        {pt.label}
      </div>
      <div className="space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#6b7280]">
            <span className="h-2 w-2 rounded-full bg-[#10b981]" /> Saved
          </span>
          <span className="font-semibold text-[#059669]">
            {pt.savedKwh} {pt.unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#6b7280]">
            <span className="h-2 w-2 rounded-full bg-[#f59e0b]" /> Solar Gen
          </span>
          <span className="font-semibold text-[#d97706]">
            {pt.generatedKwh} {pt.unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-[#6b7280]">
            <span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Sold
          </span>
          <span className="font-semibold text-[#0d9488]">
            {pt.soldKwh} {pt.unit}
          </span>
        </div>
      </div>
    </div>
  );
}

function floorBadgeClass(status: FloorPowerStat['status']): string {
  if (status === 'breach') return 'tag tag-danger';
  if (status === 'high') return 'tag tag-solar';
  if (status === 'generating') return 'tag tag-accent';
  return 'tag';
}

function floorBarColor(status: FloorPowerStat['status']): string {
  if (status === 'breach') return '#ef4444';
  if (status === 'high') return '#f59e0b';
  if (status === 'generating') return '#f59e0b';
  return '#10b981';
}

function terminalTileClass(
  chargeState: CarChargeState,
  isUrgent: boolean,
  selected: boolean,
): string {
  const ring = selected ? 'ring-2 ring-[#111827] ring-offset-1' : '';
  if (isUrgent) {
    return `border-red-300 bg-red-50/70 text-red-950 hover:border-red-400 ${ring}`;
  }
  if (chargeState === 'charging') {
    return `border-emerald-300 bg-emerald-50/80 text-emerald-950 hover:border-emerald-400 ${ring}`;
  }
  if (chargeState === 'completed') {
    return `border-sky-300 bg-sky-50/80 text-sky-950 hover:border-sky-400 ${ring}`;
  }
  if (chargeState === 'stopped') {
    return `border-amber-300 bg-amber-50/70 text-amber-950 hover:border-amber-400 ${ring}`;
  }
  return `border-slate-200 bg-slate-50/80 text-slate-500 hover:border-slate-300 ${ring}`;
}

function chargeStateLabel(chargeState: CarChargeState): string {
  if (chargeState === 'charging') return 'Charging';
  if (chargeState === 'completed') return 'Completed';
  if (chargeState === 'stopped') return 'Stopped';
  return 'Idle';
}

function pvStatusBadge(status: 'Active' | 'Low Irradiance' | 'Standby' | 'Offline'): string {
  if (status === 'Active') return 'tag tag-accent';
  if (status === 'Low Irradiance') return 'tag tag-solar';
  if (status === 'Offline') return 'tag tag-danger';
  return 'tag';
}

/** Tailwind tint for a marketplace trade status pill. */
function tradeStatusPillCls(status: TradeStatus): string {
  switch (status) {
    case 'AUTO_APPROVED':
    case 'APPROVED':
      return 'bg-emerald-100 text-emerald-800';
    case 'AUTO_REJECTED':
    case 'REJECTED':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-amber-100 text-amber-800';
  }
}

export default function SitePage() {
  const params = useParams<{ siteId?: string }>();
  const [searchParams] = useSearchParams();
  const rawSiteId = params.siteId ?? '';
  const siteId: SiteId = Object.prototype.hasOwnProperty.call(SITE_BY_ID, rawSiteId)
    ? (rawSiteId as SiteId)
    : 'alptech-hq';
  const room = useRoomName();
  const navigate = useNavigate();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  const hqSync = useHqSync(room);
  const { data, mode, dispatch } = useSiteSync(siteId, room);
  const { site, sim, state, clock } = data;

  const telemetry = useMemo(() => buildFacilityTelemetry(data), [data]);

  const initialTab = searchParams.get('tab');
  const fromHq = searchParams.get('from') === 'hq';
  const [tab, setTab] = useState<WorkspaceTab>(
    initialTab === '3d' || initialTab === 'floors' || initialTab === 'schedule'
      ? initialTab
      : 'energy',
  );
  const [range, setRange] = useState<TimeframeRange>('1D');
  const [floorFilter, setFloorFilter] = useState<FloorFilter>('ALL');
  const [selectedTerminalId, setSelectedTerminalId] = useState<string>('T-01');
  const [maxSiteKw, setMaxSiteKw] = useState<number>(state.maxSiteKw);
  const [esgExported, setEsgExported] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const activeTotal = telemetry.periodTotals[range];

  const handleExportEsg = () => {
    const csv = buildFacilityEsgCsv(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `grid-sense-esg-${site.id}-${room}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setEsgExported(true);
    window.setTimeout(() => setEsgExported(false), 2000);
  };

  const targetPeak = Math.min(site.capKw, state.maxSiteKw || site.capKw);
  const sliderMin = Math.round(site.capKw * 0.6);
  const sliderMax = Math.round(site.capKw * 1.15);

  useEffect(() => {
    setMaxSiteKw(state.maxSiteKw);
  }, [state.maxSiteKw, site.id]);

  useEffect(() => {
    setSelectedTerminalId(telemetry.terminals[0]?.terminalId ?? 'T-01');
    setFloorFilter('ALL');
  }, [site.id]);

  const filteredTerminals = useMemo(
    () =>
      floorFilter === 'ALL'
        ? telemetry.terminals
        : telemetry.terminals.filter((t) => t.floor === floorFilter),
    [telemetry.terminals, floorFilter],
  );

  const selectedTerminal = useMemo(
    () =>
      filteredTerminals.find((t) => t.terminalId === selectedTerminalId) ??
      filteredTerminals[0] ??
      telemetry.terminals[0] ??
      null,
    [filteredTerminals, telemetry.terminals, selectedTerminalId],
  );

  const chargingCount = telemetry.terminals.filter(
    (t) => t.status === 'charging' || t.status === 'urgent',
  ).length;
  const idleCount = telemetry.terminals.filter((t) => t.status === 'idle').length;

  const unreadNotifications = data.notifications.filter((n) => !n.acknowledged);
  const latestUnread = unreadNotifications[unreadNotifications.length - 1] ?? null;

  // Building-level marketplace ledger (tenant-filtered to this siteId).
  const trades = data.trades ?? [];
  const pendingTrades = trades.filter((tr) => tr.status === 'PENDING');
  const decidedTrades = trades.filter(
    (tr) => tr.status !== 'PENDING',
  );
  const autoApprovedCount = trades.filter((tr) => tr.status === 'AUTO_APPROVED').length;
  const autoRejectedCount = trades.filter((tr) => tr.status === 'AUTO_REJECTED').length;
  const pendingTradesCount = pendingTrades.length + unreadNotifications.length;

  const timelineItems = useMemo<TimelineItem[]>(() => {
    const notifItems: TimelineItem[] = data.notifications.map((n) => ({
      key: `notif-${n.id}`,
      at: n.at,
      actor: n.agentName,
      message: `${n.title} — ${n.message}`,
      dotColor:
        n.severity === 'guardian'
          ? '#ef4444'
          : n.severity === 'approval'
            ? '#f59e0b'
            : '#4f46e5',
      badgeCls:
        n.severity === 'guardian'
          ? 'tag tag-danger'
          : n.severity === 'approval'
            ? 'tag tag-solar'
            : 'tag tag-agent',
      canApprove: !n.acknowledged && n.requiresApproval,
    }));

    // Live building-level marketplace orders become decidable timeline rows.
    const tradeItems: TimelineItem[] = (data.trades ?? []).map((tr): TimelineItem => {
      const tradeSummary = `${tr.direction} ${tr.kwh} kWh (€${tr.amountEur}) — ${tr.reason}`;
      if (tr.status === 'PENDING') {
        return {
          key: `trade-${tr.id}`,
          at: tr.at,
          actor: 'PENDING',
          message: `${tr.decidedBy} · ${tradeSummary}`,
          dotColor: '#f59e0b',
          badgeCls: 'tag tag-solar',
          canApprove: false,
          tradeId: tr.id,
          canDecideTrade: true,
        };
      }
      if (tr.status === 'AUTO_APPROVED' || tr.status === 'APPROVED') {
        return {
          key: `trade-${tr.id}`,
          at: tr.at,
          actor: tr.status,
          message: `${tr.decidedBy} · ${tradeSummary}`,
          dotColor: '#10b981',
          badgeCls: 'tag tag-accent',
          canApprove: false,
        };
      }
      return {
        key: `trade-${tr.id}`,
        at: tr.at,
        actor: tr.status,
        message: `${tr.decidedBy} · ${tradeSummary}`,
        dotColor: tr.status === 'REJECTED' ? '#ef4444' : '#64748b',
        badgeCls: tr.status === 'REJECTED' ? 'tag tag-danger' : 'tag',
        canApprove: false,
      };
    });

    const auditItems: TimelineItem[] = data.auditLog.map((a) => ({
      key: `audit-${a.id}`,
      at: a.at,
      actor: a.action,
      message: a.message,
      dotColor: '#94a3b8',
      badgeCls: 'tag',
      canApprove: false,
    }));

    return [...notifItems, ...tradeItems, ...auditItems]
      .sort((a, b) => fmtTime(b.at).localeCompare(fmtTime(a.at)))
      .slice(0, 18);
  }, [data.notifications, data.trades, data.auditLog]);

  const runDemoStep = (step: number) => {
    setDemoStep(step);
    const roomQuery = `?room=${encodeURIComponent(room)}`;
    if (step === 1) {
      navigate(`/${roomQuery}`);
      return;
    }
    if (step === 2) {
      void dispatch({ type: 'SET_SCENARIO', scenario: 'unexpected' });
      if (state.aiEnabled) void dispatch({ type: 'SITE_OPTIMIZE', siteId });
      setTab('schedule');
      return;
    }
    if (step === 3) {
      setTab('floors');
      return;
    }
    if (step === 4) {
      setTab('schedule');
      return;
    }
    if (step === 5) {
      setTab('energy');
    }
  };

  return (
    <AppShell
      room={room}
      hqData={hqSync.data}
      syncMode={mode}
      onDispatch={dispatch}
      activeNav="site"
      activeSiteId={siteId}
      persona="facility"
      backToHqUrl={fromHq ? `/?room=${encodeURIComponent(room)}` : undefined}
      pendingApprovalsCount={pendingTradesCount}
      title={site.name}
      subtitle={`${site.role} · Facility Manager`}
      onOpenDemoGuide={() => setDemoOpen(true)}
      headerActions={
        <>
          <button
            type="button"
            className="btn btn-accent"
            disabled={!state.aiEnabled || state.failSafe}
            onClick={() => void dispatch({ type: 'SITE_OPTIMIZE', siteId })}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Optimize
          </button>
          <button
            type="button"
            disabled={!state.online || state.failSafe}
            className={`btn ${
              state.sellToGrid
                ? '!border-teal-500/40 !bg-teal-50 font-semibold !text-teal-700 hover:!bg-teal-100'
                : 'btn-secondary'
            }`}
            onClick={() =>
              void dispatch({
                type: 'SITE_SET_SELL_TO_GRID',
                siteId,
                enabled: !state.sellToGrid,
              })
            }
          >
            <Zap className="h-3.5 w-3.5 text-[#0d9488]" />
            {state.sellToGrid ? `Selling +${Math.round(sim.current.exportKw)} kW` : 'Sell to Grid'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportEsg}
            title="Export ESG CSV containing only this building's data"
          >
            {esgExported ? (
              <Check className="h-3.5 w-3.5 text-[#10b981]" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#6b7280]" />
            )}
            {esgExported ? 'ESG Exported' : 'Export ESG'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void dispatch({ type: 'SITE_RESET', siteId })}
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#6b7280]" />
            Reset
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Top Alert Banners (only rendered when needed) */}
        {telemetry.alerts.map((alert: FacilityAlert) => {
          const isCrit = alert.severity === 'critical';
          return (
            <section
              key={alert.id}
              className={`rounded-2xl border p-4 shadow-sm ${
                isCrit
                  ? 'border-red-200 bg-red-50/90 text-[#111827]'
                  : 'border-amber-200 bg-amber-50/90 text-[#111827]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <AlertTriangle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      isCrit ? 'text-[#ef4444]' : 'text-[#d97706]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold ${
                        isCrit ? 'text-[#dc2626]' : 'text-[#b45309]'
                      }`}
                    >
                      {alert.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#4b5563]">
                      {alert.description}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={isCrit ? 'btn btn-danger' : 'btn btn-solar'}
                  onClick={() => void dispatch(alert.actionPayload)}
                >
                  {alert.actionLabel}
                </button>
              </div>
            </section>
          );
        })}

        {latestUnread ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-amber-800">
                    {latestUnread.requiresApproval ? 'L3 Manager Approval' : 'Agent Update'}
                  </span>
                  <span className="tag tag-agent">{latestUnread.agentName}</span>
                  <span className="font-mono text-[11px] text-[#6b7280]">{latestUnread.at}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-[#111827]">
                  {latestUnread.title}
                </div>
                <p className="mt-0.5 text-xs text-[#4b5563]">{latestUnread.message}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() =>
                    void dispatch(
                      latestUnread.requiresApproval
                        ? { type: 'SITE_APPROVE', siteId }
                        : { type: 'ACK_NOTIFICATION', siteId, notificationId: latestUnread.id },
                    )
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Approve Shift
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    void dispatch({
                      type: 'ACK_NOTIFICATION',
                      siteId,
                      notificationId: latestUnread.id,
                    })
                  }
                >
                  <X className="h-3.5 w-3.5" />
                  Dismiss
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {!state.online ? (
          <section className="rounded-2xl border border-red-200 bg-red-50/90 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#dc2626]">
                <Power className="h-4 w-4 shrink-0" />
                Building supply is isolated (0 kW live draw)
              </div>
              <button
                type="button"
                className="btn btn-accent"
                onClick={() =>
                  void dispatch({ type: 'SITE_SET_ONLINE', siteId, enabled: true })
                }
              >
                <Power className="h-3.5 w-3.5" />
                Re-Energize
              </button>
            </div>
          </section>
        ) : null}

        {/* 4 Minimal KPI Cards (synced to active 1D–MAX timeframe) */}
        <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <div className="card">
            <div className="text-xs font-medium text-[#6b7280]">Live Building Load</div>
            <div
              className={`metric mt-2 text-2xl ${
                sim.breaching ? 'text-[#ef4444]' : 'text-[#111827]'
              }`}
            >
              {Math.round(sim.current.gridKw)} / {targetPeak} kW
            </div>
            <div className="tnum mt-1.5 text-xs text-[#6b7280]">Peak {sim.peakKw} kW</div>
          </div>

          <div className="card">
            <div className="text-xs font-medium text-[#6b7280]">
              Energy Saved ({range})
            </div>
            <div className="metric mt-2 text-2xl text-[#10b981]">
              {activeTotal.saved.toLocaleString('en-US')} {activeTotal.unit}
            </div>
            <div className="tnum mt-1.5 text-xs text-[#6b7280]">
              {activeTotal.periodLabel} · −{sim.peakReductionPct}% peak
            </div>
          </div>

          <div className="card">
            <div className="text-xs font-medium text-[#6b7280]">
              Energy Monetisation ({range})
            </div>
            <div className="metric mt-2 text-2xl text-[#111827]">
              {activeTotal.netPositionEur >= 0 ? '+' : '−'}€
              {Math.abs(activeTotal.netPositionEur).toLocaleString('en-US', {
                maximumFractionDigits: 0,
              })}
            </div>
            <div className="tnum mt-1.5 text-xs text-[#6b7280]">
              +€{activeTotal.soldRevenueEur.toLocaleString('en-US', { maximumFractionDigits: 0 })} sold · €
              {activeTotal.boughtCostEur.toLocaleString('en-US', { maximumFractionDigits: 0 })} bought
            </div>
          </div>

          <div className="card">
            <div className="text-xs font-medium text-[#6b7280]">
              Solar Generation ({range})
            </div>
            <div className="metric mt-2 text-2xl text-[#d97706]">
              {range === '1D'
                ? `${Math.round(telemetry.generation.currentKw)} kW`
                : `${activeTotal.generated.toLocaleString('en-US')} ${activeTotal.unit}`}
            </div>
            <div className="tnum mt-1.5 text-xs text-[#6b7280]">
              {range === '1D'
                ? `${telemetry.generation.dailyYieldKwh} kWh today · ${telemetry.generation.status}`
                : `${activeTotal.sold.toLocaleString('en-US')} ${activeTotal.unit} exported · ${telemetry.generation.status}`}
            </div>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <section className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
          {/* Left Column */}
          <div className="min-w-0 space-y-5">
            <nav
              className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1"
              aria-label="Facility tabs"
            >
              {(
                [
                  { id: 'energy', label: 'Energy & Monetisation' },
                  { id: '3d', label: '3D Building' },
                  { id: 'floors', label: 'Floors & Terminals' },
                  { id: 'schedule', label: 'Day-Ahead Schedule' },
                ] as Array<{ id: WorkspaceTab; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] transition ${
                    tab === item.id
                      ? 'bg-white font-semibold text-[#111827] shadow-sm'
                      : 'font-medium text-[#6b7280] hover:text-[#111827]'
                  }`}
                  onClick={() => setTab(item.id)}
                >
                  {item.id === '3d' ? <Box className="h-3.5 w-3.5" /> : null}
                  {item.label}
                </button>
              ))}
            </nav>

            {tab === 'energy' ? (
              <div className="space-y-5">
                {/* Energy Saved & Generated Graph (1D | 1W | 1M | 1Y | MAX) */}
                <div className="card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="section-title">
                        Energy Saved &amp; Generated{' '}
                        <span className="ml-1 text-xs font-medium text-[#6b7280]">
                          · {activeTotal.periodLabel}
                        </span>
                      </h2>
                      <p className="mt-0.5 text-xs text-[#6b7280] tabular-nums">
                        Total {activeTotal.saved.toLocaleString('en-US')} {activeTotal.unit} saved ·{' '}
                        {activeTotal.generated.toLocaleString('en-US')} {activeTotal.unit} solar ·{' '}
                        {activeTotal.sold.toLocaleString('en-US')} {activeTotal.unit} sold
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Timeframe">
                      {TIMEFRAMES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          role="tab"
                          aria-selected={range === r}
                          className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                            range === r
                              ? 'bg-white font-semibold text-[#111827] shadow-sm'
                              : 'text-[#6b7280] hover:text-[#111827]'
                          }`}
                          onClick={() => setRange(r)}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 w-full" style={{ height: 240 }}>
                    <ResponsiveContainer width="100%" height={240}>
                      <AreaChart
                        data={telemetry.savingsHistory[range]}
                        margin={{ top: 8, right: 10, left: -14, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id={`${uid}-sav`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#10b981" stopOpacity={0.01} />
                          </linearGradient>
                          <linearGradient id={`${uid}-gen`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.22} />
                            <stop offset="100%" stopColor="#f59e0b" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="#f1f5f9" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: '#6b7280', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                          axisLine={{ stroke: '#e5e7eb' }}
                          tickLine={false}
                          minTickGap={16}
                        />
                        <YAxis
                          tick={{ fill: '#6b7280', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip content={<SavingsTooltip />} />
                        <Area
                          type="monotone"
                          dataKey="savedKwh"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill={`url(#${uid}-sav)`}
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="generatedKwh"
                          stroke="#f59e0b"
                          strokeWidth={2}
                          fill={`url(#${uid}-gen)`}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2-Card Row: Monetisation + Generation */}
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="card space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="section-title">Monetisation (Bought vs Sold)</h2>
                      <span className="font-mono text-xs font-semibold text-[#111827]">
                        {telemetry.monetisation.netPositionEur >= 0 ? '+' : '−'}€
                        {Math.abs(telemetry.monetisation.netPositionEur).toFixed(0)}
                      </span>
                    </div>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6b7280]">Bought from Grid</span>
                        <span className="tnum font-medium text-[#111827]">
                          {telemetry.monetisation.boughtKwh} kWh · €
                          {telemetry.monetisation.boughtCostEur.toFixed(0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6b7280]">Sold to Grid</span>
                        <span className="tnum font-semibold text-[#0d9488]">
                          {telemetry.monetisation.soldKwh} kWh · +€
                          {telemetry.monetisation.soldRevenueEur.toFixed(0)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6b7280]">Peak &amp; Arbitrage Savings</span>
                        <span className="tnum font-semibold text-[#10b981]">
                          +€
                          {(
                            telemetry.monetisation.peakDemandSavedEur +
                            telemetry.monetisation.arbitrageSavedEur
                          ).toFixed(0)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <div>
                        <div className="text-xs font-semibold text-[#111827]">
                          Sell Surplus to Grid
                        </div>
                        <div className="text-[11px] text-[#6b7280]">
                          €{telemetry.monetisation.exportRateEur.toFixed(2)}/kWh export tariff
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={state.sellToGrid}
                        aria-label="Sell surplus power to grid"
                        disabled={!state.online || state.failSafe}
                        onClick={() =>
                          void dispatch({
                            type: 'SITE_SET_SELL_TO_GRID',
                            siteId,
                            enabled: !state.sellToGrid,
                          })
                        }
                        style={{
                          backgroundColor: state.sellToGrid ? '#0d9488' : '#e2e8f0',
                        }}
                        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                          !state.online || state.failSafe ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                            state.sellToGrid ? 'left-[22px]' : 'left-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="card space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="section-title">
                        <Sun className="h-4 w-4 text-[#f59e0b]" />
                        Energy Generation System
                      </h2>
                      <span className={pvStatusBadge(telemetry.generation.status)}>
                        {telemetry.generation.status}
                      </span>
                    </div>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6b7280]">Array Peak</span>
                        <span className="tnum font-medium text-[#111827]">
                          {telemetry.generation.capacityKwPeak} kWp ·{' '}
                          {telemetry.generation.panelCount} modules
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6b7280]">Inverter Efficiency</span>
                        <span className="tnum font-medium text-[#111827]">
                          {telemetry.generation.efficiencyPct}%
                        </span>
                      </div>
                    </div>
                    <div className="border-t border-slate-100 pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#6b7280]">Self-Consumption</span>
                        <span className="tnum font-semibold text-[#111827]">
                          {telemetry.generation.selfConsumptionPct}% onsite ·{' '}
                          {telemetry.generation.exportedKwh} kWh exported
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#f59e0b]"
                          style={{
                            width: `${Math.min(100, telemetry.generation.selfConsumptionPct)}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI Energy Marketplace & Approval Queue */}
                <div className="card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="section-title">
                        <TrendingUp className="h-4 w-4 text-[#4f46e5]" />
                        AI Energy Marketplace &amp; Approvals
                      </h2>
                      <p className="mt-0.5 text-xs text-[#6b7280]">
                        Autonomous agents trade this building&apos;s energy blocks
                        within your limit — over-limit orders wait for you.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        Auto-Approved ({autoApprovedCount})
                      </span>
                      <span className="rounded-full bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-700">
                        Auto-Rejected ({autoRejectedCount})
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          pendingTrades.length > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Pending ({pendingTrades.length})
                      </span>
                    </div>
                  </div>

                  {/* Autonomous AI Trade Limit */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#111827]">
                          Autonomous AI Trade Limit
                        </div>
                        <div className="tnum mt-0.5 text-sm font-semibold text-[#111827]">
                          €{state.autoTradeLimitEur} / trade (~
                          {Math.round(state.autoTradeLimitEur / 0.22)} kWh equiv.)
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-[#6b7280]">€25 – €500</span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={500}
                      step={5}
                      value={state.autoTradeLimitEur}
                      aria-label="Autonomous AI trade limit in EUR"
                      onChange={(e) =>
                        void dispatch({
                          type: 'SITE_SET_TRADE_LIMIT',
                          siteId,
                          limitEur: Number(e.target.value),
                        })
                      }
                      style={{ accentColor: '#10b981' }}
                      className="mt-3 w-full"
                    />
                    <p className="mt-2 text-[11px] leading-relaxed text-[#6b7280]">
                      Trades at or below limit are automatically approved or rejected by
                      AI; higher-value trades wait for your approval.
                    </p>
                  </div>

                  {/* Pending Manager Approval queue */}
                  {pendingTrades.length > 0 ? (
                    <div className="space-y-2.5 rounded-xl border border-amber-300/80 bg-amber-50/80 p-4">
                      <div className="text-xs font-semibold text-amber-800">
                        Pending Manager Approval ({pendingTrades.length})
                      </div>
                      {pendingTrades.map((tr) => (
                        <div
                          key={tr.id}
                          className="rounded-lg border border-amber-200 bg-white p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                  tr.direction === 'SELL'
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'bg-indigo-100 text-indigo-700'
                                }`}
                              >
                                {tr.direction === 'SELL' ? 'SELL to Grid' : 'BUY from Grid'}
                              </span>
                              <span className="text-xs font-medium text-[#111827]">
                                {tr.counterparty}
                              </span>
                            </div>
                            <span className="tnum font-mono text-xs font-semibold text-amber-900">
                              {tr.kwh} kWh · €{tr.rateEurPerKwh.toFixed(2)}/kWh · €
                              {tr.amountEur}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-[#4b5563]">
                            {tr.reason}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="btn btn-accent !min-h-0 !px-2.5 !py-1 text-[11px]"
                              onClick={() =>
                                void dispatch({
                                  type: 'TRADE_APPROVE',
                                  siteId,
                                  tradeId: tr.id,
                                })
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary !min-h-0 !px-2.5 !py-1 text-[11px]"
                              onClick={() =>
                                void dispatch({
                                  type: 'TRADE_REJECT',
                                  siteId,
                                  tradeId: tr.id,
                                })
                              }
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#4b5563]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10b981]" />
                      <span>
                        All over-limit trades reviewed — the agents continue trading
                        autonomously within your €{state.autoTradeLimitEur} limit.
                      </span>
                    </div>
                  )}

                  {/* Recent Marketplace Decisions */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#111827]">
                      Recent Marketplace Decisions
                    </div>
                    {decidedTrades.length === 0 ? (
                      <p className="text-xs text-[#6b7280]">
                        No completed marketplace decisions for this building yet.
                      </p>
                    ) : (
                      decidedTrades.map((tr) => (
                        <div
                          key={tr.id}
                          className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${tradeStatusPillCls(tr.status)}`}
                              >
                                {tr.status}
                              </span>
                              <span className="text-[11px] font-medium text-[#111827]">
                                {tr.decidedBy}
                              </span>
                            </div>
                            <span className="tnum font-mono text-[11px] text-[#111827]">
                              {tr.direction} · {tr.counterparty} · €{tr.amountEur}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#4b5563]">
                            {tr.reason}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Previous Day Actual Report vs. Next-Day AI Prediction */}
                <div className="card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="section-title">
                        <CalendarClock className="h-4 w-4 text-[#4f46e5]" />
                        Daily Report &amp; Next-Day Prediction
                      </h2>
                      <p className="mt-0.5 text-xs text-[#6b7280]">
                        Previous day actuals vs. tomorrow&apos;s AI forecast for {site.name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-[#4b5563]">
                        <Lock className="h-3 w-3 text-[#6b7280]" />
                        Own building ESG scope
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary !min-h-0 !rounded-lg !px-2.5 !py-1 text-xs"
                        onClick={handleExportEsg}
                      >
                        {esgExported ? (
                          <Check className="h-3.5 w-3.5 text-[#10b981]" />
                        ) : (
                          <Download className="h-3.5 w-3.5 text-[#6b7280]" />
                        )}
                        {esgExported ? 'Exported' : 'Export ESG CSV'}
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    {/* Previous Day (Actual) */}
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {telemetry.dailyBriefing.previousDay.label}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#6b7280] shadow-sm">
                          {telemetry.dailyBriefing.previousDay.weatherTag}
                        </span>
                      </div>
                      <dl className="mt-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Peak Demand</dt>
                          <dd
                            className={`tnum font-semibold ${
                              telemetry.dailyBriefing.previousDay.capCompliant
                                ? 'text-[#111827]'
                                : 'text-[#ef4444]'
                            }`}
                          >
                            {telemetry.dailyBriefing.previousDay.peakKw} /{' '}
                            {telemetry.dailyBriefing.previousDay.capKw} kW
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Energy Saved · Solar Gen</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            <span className="text-[#059669]">
                              {telemetry.dailyBriefing.previousDay.energySavedKwh} kWh
                            </span>{' '}
                            · {telemetry.dailyBriefing.previousDay.solarGeneratedKwh} kWh
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">CO₂ Avoided · Scope 2</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            <span className="text-[#059669]">
                              {telemetry.dailyBriefing.previousDay.co2AvoidedKg} kg
                            </span>{' '}
                            · {telemetry.dailyBriefing.previousDay.scope2EmissionsKg} kg CO₂e
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Net Value · Incidents</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            +€{telemetry.dailyBriefing.previousDay.netSavingsEur} ·{' '}
                            {telemetry.dailyBriefing.previousDay.incidents} incident
                            {telemetry.dailyBriefing.previousDay.incidents === 1 ? '' : 's'}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    {/* Next Day (AI Prediction) */}
                    <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#111827]">
                          {telemetry.dailyBriefing.nextDay.label}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#4f46e5] shadow-sm">
                          {telemetry.dailyBriefing.predictionConfidencePct}% conf. ·{' '}
                          {telemetry.dailyBriefing.nextDay.weatherTag}
                        </span>
                      </div>
                      <dl className="mt-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Predicted Peak</dt>
                          <dd className="tnum flex items-center gap-1.5 font-semibold">
                            <span
                              className={
                                telemetry.dailyBriefing.nextDay.capCompliant
                                  ? 'text-[#111827]'
                                  : 'text-[#ef4444]'
                              }
                            >
                              {telemetry.dailyBriefing.nextDay.peakKw} /{' '}
                              {telemetry.dailyBriefing.nextDay.capKw} kW
                            </span>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                telemetry.dailyBriefing.deltaPeakKw <= 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {telemetry.dailyBriefing.deltaPeakKw <= 0 ? '' : '+'}
                              {telemetry.dailyBriefing.deltaPeakKw} kW
                            </span>
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Expected Saved · Solar</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            <span className="text-[#059669]">
                              {telemetry.dailyBriefing.nextDay.energySavedKwh} kWh
                            </span>{' '}
                            · {telemetry.dailyBriefing.nextDay.solarGeneratedKwh} kWh
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Expected CO₂ Avoided</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            <span className="text-[#059669]">
                              {telemetry.dailyBriefing.nextDay.co2AvoidedKg} kg
                            </span>{' '}
                            ({telemetry.dailyBriefing.deltaCo2Kg >= 0 ? '+' : ''}
                            {telemetry.dailyBriefing.deltaCo2Kg} kg)
                          </dd>
                        </div>
                        <div className="flex items-center justify-between">
                          <dt className="text-[#6b7280]">Projected Value · Readiness</dt>
                          <dd className="tnum font-medium text-[#111827]">
                            +€{telemetry.dailyBriefing.nextDay.netSavingsEur} ·{' '}
                            {telemetry.dailyBriefing.nextDay.evReadinessPct}% EVs ready
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl bg-[#f8fafc] px-3.5 py-2.5 text-xs text-[#4b5563]">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4f46e5]" />
                    <span>{telemetry.dailyBriefing.advisoryNote}</span>
                  </div>
                </div>
              </div>
            ) : null}

            {tab === '3d' ? (
              <div className="space-y-4">
                <FacilityBuilding3D
                  site={site}
                  terminals={telemetry.terminals}
                  solarKw={sim.current.solarKw}
                  online={state.online && data.serverOnline}
                  selectedTerminalId={selectedTerminal?.terminalId ?? null}
                  onSelectTerminal={(id) => setSelectedTerminalId(id)}
                />
                {selectedTerminal ? (
                  <div className="card !p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#111827]">
                          <span>
                            {selectedTerminal.terminalId} ({selectedTerminal.chargerId} ·{' '}
                            {selectedTerminal.floor})
                          </span>
                          <span className="tag">{selectedTerminal.vehicleId ?? 'Empty Bay'}</span>
                          <span className="tag">{chargeStateLabel(selectedTerminal.chargeState)}</span>
                          <span className="tnum text-xs font-semibold text-[#111827]">
                            {selectedTerminal.currentKw} / {selectedTerminal.maxKw} kW
                          </span>
                        </div>
                        {selectedTerminal.vehicleId ? (
                          <div className="tnum text-xs text-[#4b5563]">
                            SoC {selectedTerminal.socPct ?? 0}% → {selectedTerminal.targetSocPct ?? 80}% ·
                            Delivered {selectedTerminal.deliveredKwh} / {selectedTerminal.needKwh} kWh ·
                            Departure {selectedTerminal.departure ?? '—'}
                          </div>
                        ) : null}
                        <p className="text-xs text-[#6b7280]">
                          {selectedTerminal.explanation ?? 'Open charging terminal.'}
                        </p>
                      </div>
                      {selectedTerminal.vehicleId ? (
                        <button
                          type="button"
                          className={`btn ${
                            selectedTerminal.isUrgent ? 'btn-solar' : 'btn-secondary'
                          }`}
                          onClick={() =>
                            void dispatch({
                              type: 'SITE_URGENT',
                              siteId,
                              vehicleId: selectedTerminal.vehicleId!,
                              urgent: !selectedTerminal.isUrgent,
                            })
                          }
                        >
                          {selectedTerminal.isUrgent ? 'Clear Urgent' : 'Prioritize (Urgent)'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === 'floors' ? (
              <div className="space-y-5">
                {/* Individual Floor Power Requirements */}
                <div className="card">
                  <h2 className="section-title">Individual Floor Power Requirements</h2>
                  <div className="mt-4 space-y-3.5">
                    {telemetry.floors.map((floor: FloorPowerStat) => {
                      const isGen = floor.status === 'generating';
                      return (
                        <div key={floor.id} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-medium text-[#111827]">{floor.label}</div>
                              <div className="text-xs text-[#6b7280]">{floor.detail}</div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`tnum text-sm font-semibold ${
                                  isGen ? 'text-[#d97706]' : 'text-[#111827]'
                                }`}
                              >
                                {isGen ? `−${Math.abs(floor.kw)} kW` : `${floor.kw} / ${floor.limitKw} kW`}
                              </span>
                              <span className={floorBadgeClass(floor.status)}>{floor.status}</span>
                            </div>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.max(4, Math.min(100, floor.sharePct))}%`,
                                backgroundColor: floorBarColor(floor.status),
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Parking Charging Terminals */}
                <div className="card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="section-title">
                        <BatteryCharging className="h-4 w-4 text-[#10b981]" />
                        Parking Charging Terminals
                      </h2>
                      <p className="mt-0.5 text-xs text-[#6b7280]">
                        {chargingCount} charging · {idleCount} idle · {telemetry.terminals.length} bays
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl bg-slate-100 p-1">
                      {(
                        [
                          { id: 'ALL', label: 'All' },
                          { id: 'P1', label: 'Floor P1' },
                          { id: 'P2', label: 'Floor P2' },
                        ] as Array<{ id: FloorFilter; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                            floorFilter === opt.id
                              ? 'bg-white font-semibold text-[#111827] shadow-sm'
                              : 'text-[#6b7280] hover:text-[#111827]'
                          }`}
                          onClick={() => setFloorFilter(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                    {filteredTerminals.map((term: ParkingTerminal) => {
                      const isSel = selectedTerminal?.terminalId === term.terminalId;
                      return (
                        <button
                          key={term.terminalId}
                          type="button"
                          onClick={() => setSelectedTerminalId(term.terminalId)}
                          className={`rounded-xl border px-2 py-2 text-left transition ${terminalTileClass(
                            term.chargeState,
                            term.isUrgent,
                            isSel,
                          )}`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-semibold">
                            <span>{term.terminalId}</span>
                            <span className="font-mono text-[10px] opacity-70">{term.floor}</span>
                          </div>
                          <div className="tnum mt-1 text-[11px] font-medium">
                            {term.chargeState === 'idle'
                              ? 'Idle'
                              : term.chargeState === 'completed'
                                ? 'Done'
                                : term.chargeState === 'stopped'
                                  ? 'Stopped'
                                  : `${term.currentKw} kW`}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {selectedTerminal ? (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#111827]">
                            <span>
                              {selectedTerminal.terminalId} ({selectedTerminal.chargerId} ·{' '}
                              {selectedTerminal.floor})
                            </span>
                            <span className="tag">{selectedTerminal.vehicleId ?? 'Empty Bay'}</span>
                            <span className="tnum text-xs font-medium text-[#4b5563]">
                              {selectedTerminal.currentKw} / {selectedTerminal.maxKw} kW
                            </span>
                          </div>
                          {selectedTerminal.vehicleId ? (
                            <div className="tnum text-xs text-[#4b5563]">
                              SoC {selectedTerminal.socPct ?? 0}% → {selectedTerminal.targetSocPct ?? 80}% ·
                              Departure {selectedTerminal.departure ?? '—'}
                            </div>
                          ) : null}
                          <p className="text-xs leading-relaxed text-[#6b7280]">
                            {selectedTerminal.explanation ?? 'Open charging terminal.'}
                          </p>
                        </div>
                        {selectedTerminal.vehicleId ? (
                          <button
                            type="button"
                            className={`btn ${
                              selectedTerminal.status === 'urgent' ? 'btn-solar' : 'btn-secondary'
                            }`}
                            onClick={() =>
                              void dispatch({
                                type: 'SITE_URGENT',
                                siteId,
                                vehicleId: selectedTerminal.vehicleId!,
                                urgent: selectedTerminal.status !== 'urgent',
                              })
                            }
                          >
                            Prioritize (Urgent)
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {tab === 'schedule' ? (
              <div className="space-y-5">
                <div className="card">
                  <h2 className="section-title">Day-Ahead Load &amp; Solar Forecast</h2>
                  <div className="mt-4">
                    <ForecastChart
                      slots={sim.slots}
                      building={sim.building}
                      ev={sim.ev}
                      solar={sim.solar}
                      grid={sim.grid}
                      targetPeak={targetPeak}
                      clockSlot={clock.slot}
                      ghostGrid={state.optimized ? sim.baselineGrid : null}
                      height={260}
                      interactive
                      onSelectSlot={(slot) => void dispatch({ type: 'SET_CLOCK', slot })}
                    />
                  </div>
                </div>

                <div className="card space-y-4">
                  <h2 className="section-title">Site Controls</h2>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-[200px] flex-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#6b7280]">Site Demand Ceiling</span>
                        <span className="tnum font-semibold text-[#111827]">{maxSiteKw} kW</span>
                      </div>
                      <input
                        type="range"
                        min={sliderMin}
                        max={sliderMax}
                        step={5}
                        value={maxSiteKw}
                        aria-label="Site demand ceiling in kW"
                        className="mt-2 h-1.5 w-full cursor-pointer accent-[#111827]"
                        onChange={(e) => setMaxSiteKw(Number(e.target.value))}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn-accent"
                      onClick={() =>
                        void dispatch({ type: 'SITE_CONSTRAINTS', siteId, maxSiteKw })
                      }
                    >
                      Apply
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void dispatch({ type: 'SITE_APPROVE', siteId })}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#10b981]" />
                      Approve Plan
                    </button>
                    <button
                      type="button"
                      className={`btn ${state.failSafe ? 'btn-danger' : 'btn-secondary'}`}
                      onClick={() =>
                        void dispatch({
                          type: 'SITE_FAILSAFE',
                          siteId,
                          enabled: !state.failSafe,
                        })
                      }
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      3.7 kW Safe Mode
                    </button>
                    {site.isControl ? (
                      <button
                        type="button"
                        className={`btn ${state.aiEnabled ? 'btn-accent' : 'btn-solar'}`}
                        onClick={() =>
                          void dispatch({
                            type: 'SITE_TOGGLE_AI',
                            siteId,
                            enabled: !state.aiEnabled,
                          })
                        }
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Toggle AI
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Right Column: Agentic Action Timeline */}
          <aside className="card min-w-0 lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="section-title">Agentic Action Timeline</h2>
              <span className="font-mono text-[11px] text-[#6b7280]">
                {timelineItems.length}
              </span>
            </div>

            <div className="mt-4 max-h-[560px] overflow-y-auto pl-2">
              <div className="space-y-3.5 border-l border-slate-200 pl-4">
                {timelineItems.map((item) => {
                  const decidableTradeId =
                    item.canDecideTrade && item.tradeId != null ? item.tradeId : null;
                  return (
                    <div key={item.key} className="relative">
                      <span
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white"
                        style={{ backgroundColor: item.dotColor }}
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="tnum font-mono text-[11px] text-[#6b7280]">
                          {fmtTime(item.at)}
                        </span>
                        <span className={item.badgeCls}>{item.actor}</span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#374151]">
                        {item.message}
                      </p>
                      {item.canApprove ? (
                        <button
                          type="button"
                          className="btn btn-accent mt-2 !min-h-0 !px-2.5 !py-1 text-[11px]"
                          onClick={() => void dispatch({ type: 'SITE_APPROVE', siteId })}
                        >
                          Approve
                        </button>
                      ) : null}
                      {decidableTradeId ? (
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            className="btn btn-accent !min-h-0 !px-2.5 !py-1 text-[11px]"
                            onClick={() =>
                              void dispatch({
                                type: 'TRADE_APPROVE',
                                siteId,
                                tradeId: decidableTradeId,
                              })
                            }
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary !min-h-0 !px-2.5 !py-1 text-[11px]"
                            onClick={() =>
                              void dispatch({
                                type: 'TRADE_REJECT',
                                siteId,
                                tradeId: decidableTradeId,
                              })
                            }
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {timelineItems.length === 0 ? (
                  <p className="text-xs text-[#6b7280]">No building activity recorded yet.</p>
                ) : null}
              </div>
            </div>
          </aside>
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

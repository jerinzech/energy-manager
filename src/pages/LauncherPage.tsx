import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Bot, Check, RotateCcw, Share2, Sparkles, Zap } from 'lucide-react';
import {
  getSwitchboardSuggestions,
  type ToggleSuggestion,
} from '../engine';
import type { SiteId } from '../engine';
import { AppShell } from '../components/AppShell';
import { DemoGuideDrawer } from '../components/DemoGuideDrawer';
import { useHqSync, useRoomName } from '../sync/useNeighborhoodSync';
import { siteStatus } from '../scene3d/BuildingMesh';

function fmt(n: number | undefined): string {
  return n == null ? '—' : Math.round(n).toLocaleString('en-US');
}

function timeOf(at: string): string {
  return at.includes('T') ? at.slice(11, 16) : at;
}

/* ------------------------------------------------------------------ */
/* Minimal pill toggle                                                 */
/* ------------------------------------------------------------------ */

function PillToggle({
  on,
  disabled,
  onClick,
  label,
}: {
  on: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? 'bg-emerald-500' : 'bg-slate-200'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:opacity-90'}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          on ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Agentic suggestion blocks                                           */
/* ------------------------------------------------------------------ */

const TONE_ICON = {
  urgent: AlertTriangle,
  opportunity: Sparkles,
  nominal: Bot,
} as const;

function toneClasses(tone: ToggleSuggestion['tone']): string {
  if (tone === 'urgent') return 'bg-amber-50/80 text-amber-900 border-amber-200';
  if (tone === 'opportunity') return 'bg-emerald-50/80 text-emerald-900 border-emerald-200';
  return 'bg-slate-50 text-[#6b7280] border-slate-100';
}

function SuggestionBadge({
  sug,
  onApply,
  compact = false,
}: {
  sug: ToggleSuggestion;
  onApply: (sug: ToggleSuggestion) => void;
  compact?: boolean;
}) {
  const Icon = TONE_ICON[sug.tone];
  if (!sug.actionNeeded) {
    return (
      <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px] leading-snug text-[#6b7280]">
        <Bot className="mt-[1px] h-3 w-3 shrink-0 text-slate-300" />
        <span>
          <span className="font-semibold text-[#6b7280]">{sug.agent}:</span> {sug.text}
        </span>
      </p>
    );
  }
  return (
    <div
      className={`mt-1.5 flex items-start gap-2 rounded-lg border px-2 py-1.5 ${toneClasses(sug.tone)} ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      <Icon className="mt-[1px] h-3.5 w-3.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <span className="font-semibold">{sug.agent}:</span> {sug.text}
        {sug.applyAction && sug.applyLabel && (
          <button
            type="button"
            className={`ml-2 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${
              sug.tone === 'urgent' ? 'bg-amber-900 text-amber-50' : 'bg-emerald-700 text-emerald-50'
            }`}
            onClick={() => onApply(sug)}
          >
            {sug.applyLabel}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LauncherPage() {
  const room = useRoomName();
  const navigate = useNavigate();
  const { data, mode, dispatch } = useHqSync(room);

  const [copied, setCopied] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const suggestions = useMemo(() => getSwitchboardSuggestions(data), [data]);

  // Pending over-limit marketplace orders feed the HQ nav approvals pill.
  const pendingApprovalsCount =
    data.trades?.filter((t) => t.status === 'PENDING').length ?? 0;

  const applySuggestion = (sug: ToggleSuggestion) => {
    if (sug.applyAction) void dispatch(sug.applyAction);
  };

  const shareRoom = async () => {
    const url = `${window.location.origin}/switchboard?room=${encodeURIComponent(room)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — room name still visible in the app shell.
    }
  };

  const runDemoStep = (step: number) => {
    setDemoStep(step);
    if (step === 1) {
      void dispatch({ type: 'RESET_ALL' });
      void dispatch({ type: 'SET_CLOCK', slot: 13, playing: false });
      return;
    }
    if (step === 2) {
      void dispatch({ type: 'SET_SCENARIO', scenario: 'unexpected' });
      void dispatch({ type: 'OPTIMIZE_ALL' });
      return;
    }
    if (step === 3) {
      navigate(`/sites/alptech-hq?room=${encodeURIComponent(room)}`);
      return;
    }
    if (step === 4) {
      navigate(`/sites/vercors-control?room=${encodeURIComponent(room)}`);
      return;
    }
    if (step === 5) {
      navigate(`/hq?room=${encodeURIComponent(room)}`);
    }
  };

  // Grid Activity timeline: agent dispatches + audit log, newest first.
  const timeline = useMemo(() => {
    const agents = data.agentFeed.map((a) => ({
      key: `agent-${a.id}`,
      at: a.at,
      kind: 'agent' as const,
      siteId: a.siteId as SiteId | null,
      actor: a.agentName,
      text: `${a.title} — ${a.message}`,
      severity: a.severity,
    }));
    const audits = data.auditLog.map((a) => ({
      key: `audit-${a.id}`,
      at: a.at,
      kind: 'audit' as const,
      siteId: a.siteId,
      actor: a.action,
      text: a.message,
      severity: undefined as string | undefined,
    }));
    return [...agents, ...audits]
      .sort((x, y) => String(y.at ?? '').localeCompare(String(x.at ?? '')))
      .slice(0, 25);
  }, [data.agentFeed, data.auditLog]);

  const siteName = (id: SiteId | null) =>
    id == null ? 'HQ' : (data.sites.find((s) => s.id === id)?.name ?? id);

  const feederPct = Math.min(
    100,
    (data.substation.currentKw / Math.max(1, data.substation.capKw)) * 100,
  );

  return (
    <AppShell
      room={room}
      hqData={data}
      syncMode={mode}
      onDispatch={dispatch}
      activeNav="launcher"
      title="Grid Switchboard"
      subtitle="Live power, AI optimization, and grid-export controls with real-time agentic suggestions"
      pendingApprovalsCount={pendingApprovalsCount}
      onOpenDemoGuide={() => setDemoOpen(true)}
      headerActions={
        <>
          <button
            type="button"
            className="btn btn-accent"
            onClick={() => void dispatch({ type: 'RUN_AGENT_CYCLE' })}
          >
            <Zap className="h-4 w-4" />
            Run Agent Cycle
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void dispatch({ type: 'RESET_ALL' })}
          >
            <RotateCcw className="h-4 w-4 text-[#6b7280]" />
            Baseline Reset
          </button>
          <button type="button" className="btn btn-secondary" onClick={shareRoom}>
            {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
            {copied ? 'Link Copied' : 'Share Room'}
          </button>
        </>
      }
    >
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_350px]">
        {/* ══ Left column ══ */}
        <div className="space-y-5">
          {/* Master feeder & system switches */}
          <section className="card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[#111827]">
                  Neighborhood Feeder
                </h2>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6b7280]">
                  {fmt(data.substation.currentKw)} / {fmt(data.substation.capKw)} kW
                  {data.substation.breaching ? ' · OVER CAP' : ''}
                </p>
              </div>
              {data.totals.totalExportKw > 0 && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                  +{fmt(data.totals.totalExportKw)} kW sold
                </span>
              )}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${feederPct}%`,
                  background: data.substation.breaching ? '#ef4444' : '#10b981',
                }}
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {/* Data server */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-[#111827]">Data Server</div>
                  <PillToggle
                    on={data.serverOnline}
                    label="Backend data server ON/OFF"
                    onClick={() => void dispatch({ type: 'SET_SERVER_ONLINE', enabled: !data.serverOnline })}
                  />
                </div>
                <div className={`mt-1 font-mono text-[10px] font-bold uppercase ${data.serverOnline ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {data.serverOnline ? 'Online · streaming' : 'Standby · paused'}
                </div>
                <SuggestionBadge sug={suggestions.server} onApply={applySuggestion} />
              </div>

              {/* Auto routing agents */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13px] font-semibold text-[#111827]">Auto Routing Agents</div>
                  <PillToggle
                    on={data.agenticRouting}
                    label="Agentic routing ON/OFF"
                    onClick={() => void dispatch({ type: 'SET_AGENTIC_ROUTING', enabled: !data.agenticRouting })}
                  />
                </div>
                <div className={`mt-1 font-mono text-[10px] font-bold uppercase ${data.agenticRouting ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {data.agenticRouting ? 'Agents armed' : 'Agents idle'}
                </div>
                <SuggestionBadge sug={suggestions.autoRouting} onApply={applySuggestion} />
              </div>
            </div>
          </section>

          {/* 5 building switchboard cards */}
          <section className="grid gap-4 md:grid-cols-2">
            {data.sites.map((site) => {
              const siteSug = suggestions.sites[site.id];
              const effectiveOn = data.serverOnline && site.online;
              const status = siteStatus(site);
              const gridPct = Math.min(100, (site.currentKw / Math.max(1, site.capKw)) * 100);
              const dotColor = !effectiveOn
                ? '#9ca3af'
                : status.label === 'BREACH'
                  ? '#ef4444'
                  : status.label === 'OPTIMIZED'
                    ? '#10b981'
                    : status.label === 'ALERT'
                      ? '#f59e0b'
                      : '#2563eb';
              return (
                <article key={site.id} className={`card !p-4 ${effectiveOn ? '' : 'opacity-70'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/sites/${site.id}?room=${encodeURIComponent(room)}&from=hq`}
                      className="flex min-w-0 items-center gap-2 text-[#111827] no-underline hover:no-underline"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: dotColor }}
                      />
                      <span className="truncate text-[14px] font-bold tracking-[-0.01em]">
                        {site.name}
                      </span>
                    </Link>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="font-mono text-[11px] tabular-nums text-[#6b7280]">
                        {fmt(site.currentKw)} / {site.capKw} kW
                      </span>
                      <Link
                        to={`/sites/${site.id}?room=${encodeURIComponent(room)}&from=hq`}
                        className="text-[10.5px] font-semibold text-[#0d9488] no-underline hover:underline"
                      >
                        Open Dashboard →
                      </Link>
                    </div>
                  </div>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${gridPct}%`, background: dotColor }}
                    />
                  </div>

                  <div className="mt-4 divide-y divide-slate-100">
                    {/* Building power */}
                    <div className="flex items-center justify-between gap-3 pb-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-[#111827]">Building Power</div>
                        <SuggestionBadge sug={siteSug.power} onApply={applySuggestion} compact />
                      </div>
                      <PillToggle
                        on={site.online}
                        disabled={!data.serverOnline}
                        label={`Building power for ${site.name}`}
                        onClick={() =>
                          void dispatch({ type: 'SITE_SET_ONLINE', siteId: site.id, enabled: !site.online })
                        }
                      />
                    </div>

                    {/* AI load shifting */}
                    <div className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-[#111827]">AI Load Shifting</div>
                        <SuggestionBadge sug={siteSug.ai} onApply={applySuggestion} compact />
                      </div>
                      <PillToggle
                        on={site.aiEnabled && site.optimized}
                        disabled={!effectiveOn}
                        label={`AI load shifting for ${site.name}`}
                        onClick={() =>
                          void dispatch(
                            site.isControl
                              ? { type: 'SITE_TOGGLE_AI', siteId: site.id, enabled: !site.aiEnabled }
                              : site.optimized
                                ? { type: 'SITE_RESET', siteId: site.id }
                                : { type: 'SITE_OPTIMIZE', siteId: site.id },
                          )
                        }
                      />
                    </div>

                    {/* Sell surplus to grid */}
                    <div className="flex items-center justify-between gap-3 pt-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-[#111827]">Sell Surplus to Grid</div>
                        <SuggestionBadge sug={siteSug.sell} onApply={applySuggestion} compact />
                      </div>
                      <PillToggle
                        on={site.sellToGrid}
                        disabled={!effectiveOn || site.failSafe}
                        label={`Sell surplus to grid for ${site.name}`}
                        onClick={() =>
                          void dispatch({
                            type: 'SITE_SET_SELL_TO_GRID',
                            siteId: site.id,
                            enabled: !site.sellToGrid,
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* Autonomous trade limit control bar */}
                  <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-[#111827]">
                          Autonomous Trade Limit
                        </span>
                        <span className="tnum shrink-0 rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#111827] shadow-sm">
                          €{site.autoTradeLimitEur}/trade
                        </span>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                          Auto {site.autoApprovedTrades}
                        </span>
                        {site.pendingTradeCount > 0 && (
                          <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-amber-700">
                            Pending {site.pendingTradeCount}
                          </span>
                        )}
                      </div>
                      <div className="inline-flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Decrease autonomous trade limit for ${site.name}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#111827] transition hover:bg-slate-50"
                          onClick={() =>
                            void dispatch({
                              type: 'SITE_SET_TRADE_LIMIT',
                              siteId: site.id,
                              limitEur: Math.max(25, Math.min(500, site.autoTradeLimitEur - 20)),
                            })
                          }
                        >
                          −€20
                        </button>
                        <button
                          type="button"
                          aria-label={`Increase autonomous trade limit for ${site.name}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#111827] transition hover:bg-slate-50"
                          onClick={() =>
                            void dispatch({
                              type: 'SITE_SET_TRADE_LIMIT',
                              siteId: site.id,
                              limitEur: Math.max(25, Math.min(500, site.autoTradeLimitEur + 20)),
                            })
                          }
                        >
                          +€20
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </div>

        {/* ══ Right column — constantly appearing Grid Activity timeline ══ */}
        <aside className="card flex max-h-[calc(100vh-128px)] flex-col lg:sticky lg:top-24">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[#111827]">Grid Activity</h2>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-[#6b7280]">
              {timeline.length} EVENTS
            </span>
          </div>

          <ol className="mt-4 flex-1 space-y-4 overflow-y-auto border-l border-slate-200 pl-4 pr-1">
            {timeline.map((item) => {
              const marker =
                item.kind === 'agent'
                  ? item.severity === 'guardian' || item.severity === 'approval'
                    ? '#6366f1'
                    : '#10b981'
                  : '#94a3b8';
              return (
                <li key={item.key} className="relative">
                  <span
                    className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white"
                    style={{ background: marker }}
                  />
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-mono text-[10px] tabular-nums text-[#6b7280]">
                      {timeOf(item.at)}
                    </span>
                    {item.siteId ? (
                      <Link
                        to={`/sites/${item.siteId}?room=${encodeURIComponent(room)}`}
                        className="rounded-sm bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-[#111827] no-underline hover:bg-slate-200 hover:no-underline"
                      >
                        {siteName(item.siteId)}
                      </Link>
                    ) : (
                      <span className="rounded-sm bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-[#111827]">
                        HQ
                      </span>
                    )}
                    <span className="text-[11px] font-semibold text-[#111827]">{item.actor}</span>
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-snug text-[#6b7280]">{item.text}</p>
                </li>
              );
            })}
            {timeline.length === 0 && (
              <li className="relative">
                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-slate-300 ring-4 ring-white" />
                <p className="text-[11.5px] text-[#6b7280]">No grid activity yet.</p>
              </li>
            )}
          </ol>
        </aside>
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

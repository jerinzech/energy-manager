import type {
  ActionPayload,
  AgentName,
  AgentNotification,
  AgentSeverity,
  AuditEntry,
  MarketplaceTrade,
  RoomState,
  SiteControlState,
  SiteId,
  SiteSimulation,
} from './types';
import { SCENARIOS, SITES, SITE_BY_ID } from './sites';
import { clamp, slotToTime, timeToSlot } from './time';
import { buildSiteSimulation } from './simulator';

export { buildHqSnapshot, buildSiteSnapshot } from './simulator';

function cloneControl(control: SiteControlState): SiteControlState {
  return {
    ...control,
    urgentIds: [...control.urgentIds],
    overrides: Object.fromEntries(
      Object.entries(control.overrides).map(([id, override]) => [id, { ...override }]),
    ),
  };
}

function cloneState(state: RoomState): RoomState {
  return {
    ...state,
    clock: { ...state.clock },
    sites: Object.fromEntries(
      SITES.map((site) => [site.id, cloneControl(state.sites[site.id])]),
    ) as Record<SiteId, SiteControlState>,
    auditLog: [...state.auditLog],
    notifications: [...state.notifications],
    trades: state.trades.map((t) => ({ ...t })),
  };
}

function touch(
  next: RoomState,
  action: ActionPayload,
  siteId: SiteId | null,
  message: string,
): void {
  const seq = next.auditSeq + 1;
  const entry: AuditEntry = {
    id: `A-${String(seq).padStart(4, '0')}`,
    seq,
    at: next.clock.time,
    slot: next.clock.slot,
    room: next.room,
    action: action.type,
    siteId,
    message,
  };
  next.auditSeq = seq;
  next.auditLog = [...next.auditLog, entry].slice(-200);

  if (siteId) {
    const control = next.sites[siteId];
    control.lastAction = action.type;
    control.lastActionAt = next.clock.time;
  }
}

function touchAll(next: RoomState, action: ActionPayload, message: string): void {
  for (const site of SITES) {
    const control = next.sites[site.id];
    control.lastAction = action.type;
    control.lastActionAt = next.clock.time;
  }
  touch(next, action, null, message);
}

/** Mark a building's agent notifications as acknowledged. */
function ackSiteNotifications(
  next: RoomState,
  siteId: SiteId,
  notificationId?: string,
): number {
  let acked = 0;
  next.notifications = next.notifications.map((entry) => {
    if (entry.siteId !== siteId || entry.acknowledged) return entry;
    if (notificationId != null && entry.id !== notificationId) return entry;
    acked += 1;
    return { ...entry, acknowledged: true };
  });
  return acked;
}

/**
 * Acknowledge a building's still-open marketplace approval notifications
 * (`AN-TR-*`). Triggered once the manager has resolved every PENDING trade,
 * so the trade alerts close without touching reroute approvals.
 */
function ackSiteTradeNotifications(next: RoomState, siteId: SiteId): number {
  let acked = 0;
  next.notifications = next.notifications.map((entry) => {
    if (entry.siteId !== siteId || entry.acknowledged) return entry;
    if (!entry.id.startsWith('AN-TR-')) return entry;
    acked += 1;
    return { ...entry, acknowledged: true };
  });
  return acked;
}

interface AgentCycleResult {
  routed: number;
  approvals: number;
  guardianHolds: number;
  stable: number;
  skipped: number;
}

const AGENT_STRESS: ReadonlySet<string> = new Set(['cloudy', 'cold', 'unexpected']);

/**
 * One agentic-control cycle. The Grid Routing Agent and the Solar Arbitrage
 * Agent reroute EV load inside the guardrails; the Guardian Agent verifies
 * feasibility and emits one notification targeted at exactly one building.
 * Offline, AI-disabled and fail-safe buildings are never touched.
 */
function runAgentCycle(next: RoomState, target: SiteId | undefined): AgentCycleResult {
  const result: AgentCycleResult = {
    routed: 0,
    approvals: 0,
    guardianHolds: 0,
    stable: 0,
    skipped: 0,
  };
  const targets = target ? [SITE_BY_ID[target]] : SITES;
  const scenarioLabel =
    SCENARIOS.find((scenario) => scenario.key === next.scenario)?.label ?? next.scenario;

  for (const site of targets) {
    const control = next.sites[site.id];
    if (!control.online || !control.aiEnabled || control.failSafe) {
      result.skipped += 1;
      continue;
    }

    const before = buildSiteSimulation(site, control, next.scenario, next.clock.slot);
    const breachPct = before.breaching
      ? Math.round(((before.peakKw - site.capKw) / site.capKw) * 1000) / 10
      : 0;
    const stress = AGENT_STRESS.has(next.scenario);
    const solarUnderHarvested = before.solarSelfPct < 45 && site.solarKwh >= 100;
    const highStakes = breachPct > 10 || stress;

    let agentName: AgentName;
    let severity: AgentSeverity;
    let requiresApproval: boolean;
    let title: string;
    let message: string;

    if (highStakes) {
      agentName = 'Grid Routing Agent';
      requiresApproval = breachPct > 10 || next.scenario === 'unexpected' || next.scenario === 'cold';
      severity = requiresApproval ? 'approval' : 'action';
      title = requiresApproval
        ? 'Peak reroute needs your approval'
        : 'Autonomous peak reroute applied';
      message = control.optimized
        ? `${scenarioLabel} forecast changed the building load. The Grid Routing Agent re-validated the active plan.`
        : `Uncoordinated peak ${before.peakKw} kW breaches the ${site.capKw} kW cap by ${breachPct}%. The Grid Routing Agent shifted EV load into the ${next.scenario === 'cloudy' ? 'off-peak grid window' : 'midday solar window'}.`;
    } else if (before.breaching || (solarUnderHarvested && !control.optimized)) {
      agentName = 'Solar Arbitrage Agent';
      requiresApproval = false;
      severity = 'info';
      title = 'Solar arbitrage reroute applied';
      message = `Only ${before.solarSelfPct}% of the ${site.solarKwh} kWh rooftop/carport harvest feeds charging today${before.breaching ? ` and the ${before.peakKw} kW peak is ${breachPct}% over the ${site.capKw} kW cap` : ''}. The Solar Arbitrage Agent moved flexible sessions into the solar window.`;
    } else {
      result.stable += 1;
      continue;
    }

    // Route the building onto the optimized plan. High-stakes reroutes stay
    // PENDING for L3 human approval; low-stakes ones auto-apply as MODIFIED.
    control.optimized = true;
    control.planStatus = requiresApproval ? 'PENDING' : 'MODIFIED';

    const after = buildSiteSimulation(site, control, next.scenario, next.clock.slot);
    const guardianOk = after.peakKw <= site.capKw + 0.01 && after.readyPct === 100;
    const guardianReasons: string[] = [];
    if (after.peakKw > site.capKw + 0.01) {
      guardianReasons.push(`the rerouted plan still peaks at ${after.peakKw} kW against the ${site.capKw} kW cap`);
    }
    if (after.readyPct < 100) {
      guardianReasons.push(`only ${after.readyPct}% of sessions reach their departure target`);
    }
    const guardianVerdict = guardianOk
      ? `feasible — peak ${after.peakKw}/${site.capKw} kW, ${after.readyPct}% ready by departure, GDPR scope clear`
      : `held — ${guardianReasons.join(' and ')}`;

    if (!guardianOk) {
      agentName = 'Guardian Agent';
      severity = 'guardian';
      requiresApproval = true;
      control.planStatus = 'PENDING';
      title = 'Guardian hold — reroute needs manager review';
      message = `A reroute was proposed for this building, but the Guardian Agent blocked autonomous activation: ${guardianReasons.join(' and ')}. The plan peaks at ${after.peakKw} kW with ${after.readyPct}% readiness and stays PENDING for your review.`;
    } else if (agentName === 'Grid Routing Agent') {
      message += ` The plan now peaks at ${after.peakKw} kW with ${after.readyPct}% of sessions ready by departure. Guardian Agent: ${guardianVerdict}.${requiresApproval ? ' Review and approve under L3 human-in-the-loop.' : ' Low stakes — applied autonomously.'}`;
    } else {
      message += ` The plan now peaks at ${after.peakKw} kW with ${after.solarSelfPct}% solar self-consumption and ${after.readyPct}% readiness. Guardian Agent: ${guardianVerdict}. Auto-applied (no approval needed).`;
    }

    // One unread notification per topic per building: repeated cycles stay
    // quiet until the dashboard acknowledges the previous one.
    const duplicate = next.notifications.some(
      (entry) =>
        entry.siteId === site.id &&
        !entry.acknowledged &&
        entry.agentName === agentName &&
        entry.title === title,
    );
    if (duplicate) {
      result.stable += 1;
      continue;
    }

    const notification: AgentNotification = {
      id: `AN-${String(next.auditSeq + 1).padStart(4, '0')}`,
      siteId: site.id,
      at: next.clock.time,
      agentName,
      severity,
      title,
      message,
      requiresApproval,
      acknowledged: false,
    };
    next.notifications = [...next.notifications, notification].slice(-200);
    result.routed += 1;
    if (requiresApproval) result.approvals += 1;
    if (!guardianOk) result.guardianHolds += 1;

    touch(
      next,
      { type: 'RUN_AGENT_CYCLE', siteId: site.id },
      site.id,
      `${agentName} ${requiresApproval ? 'PROPOSED' : 'APPLIED'} a reroute at ${site.name}: ${before.peakKw} → ${after.peakKw} kW peak. Plan ${control.planStatus}. Guardian: ${guardianOk ? 'feasible' : 'held for review'}.`,
    );
  }

  return result;
}

/** Default autonomous per-building energy trading limit, EUR per block order. */
export const DEFAULT_AUTO_TRADE_LIMIT_EUR = 120;

/**
 * Deterministically evaluates this room's building-level energy marketplace:
 * three orders per building (15 across the 5-site campus, zero vehicle
 * identifiers). Each building proposes a routine rooftop-solar surplus
 * export, a peak-tariff purchase / unsafe export and one high-value block
 * order. Everything within the building's autonomous trading limit is
 * auto-decided by the agents; anything over the limit lands PENDING for the
 * Facility Manager.
 */
export function evaluateMarketplaceTrades(state: RoomState): MarketplaceTrade[] {
  const at = state.clock.time;
  const trades: MarketplaceTrade[] = [];

  for (const site of SITES) {
    const control = state.sites[site.id];
    const limit = control.autoTradeLimitEur ?? DEFAULT_AUTO_TRADE_LIMIT_EUR;
    const tradeReady = control.online && control.aiEnabled && !control.failSafe;

    // 1. Routine rooftop solar surplus export block (~€42–€95).
    const surplusAmount = 42 + ((site.seed * 13) % 54);
    const surplusApproved = tradeReady && surplusAmount <= limit;
    trades.push({
      id: `TR-${site.id}-01`,
      siteId: site.id,
      at,
      direction: 'SELL',
      counterparty: "Enedis Presqu'île MV Grid",
      kwh: Math.round(surplusAmount / 0.18),
      rateEurPerKwh: 0.18,
      amountEur: surplusAmount,
      limitEur: limit,
      status: surplusApproved ? 'AUTO_APPROVED' : 'PENDING',
      decidedBy: surplusApproved ? 'Solar Arbitrage Agent' : 'Grid Routing Agent',
      reason: surplusApproved
        ? `Surplus rooftop PV exported cleanly — €${surplusAmount} block within the €${limit} autonomous trading limit.`
        : surplusAmount > limit
          ? `Exceeds €${limit} autonomous limit — Facility Manager approval required.`
          : 'Building is offline, AI-disabled or in fail-safe — export held for Facility Manager review.',
    });

    // 2. Peak-tariff grid purchase / unsafe export block (~€58–€92). The
    // Guardian Agent always rejects these autonomously: buying at peak
    // tariffs (or exporting unsafely) is never in the building's interest.
    const peakAmount = 58 + ((site.seed * 11) % 35);
    const peakBuy = site.seed % 2 === 1;
    const peakRate = peakBuy ? 0.31 : 0.29;
    const peakOperational = control.online && control.aiEnabled && !control.failSafe;
    trades.push({
      id: `TR-${site.id}-02`,
      siteId: site.id,
      at,
      direction: peakBuy ? 'BUY' : 'SELL',
      counterparty: peakBuy ? 'EDF Spot Peak Pool' : 'Grenoble District Feeder',
      kwh: Math.round(peakAmount / peakRate),
      rateEurPerKwh: peakRate,
      amountEur: peakAmount,
      limitEur: limit,
      status: 'AUTO_REJECTED',
      decidedBy: 'Guardian Agent',
      reason: peakOperational
        ? peakBuy
          ? 'Peak €0.31/kWh grid purchase rejected — EV load shifted to off-peak/solar window.'
          : 'Unsafe midday export rejected — local EV demand is served first to protect the feeder.'
        : 'Rejected — site isolation / fail-safe active, no autonomous trading permitted.',
    });

    // 3. High-value block order (~€145–€215): an industrial peak reserve
    // purchase or a bulk midday solar export block. Above the default €120
    // limit it stays PENDING for the Facility Manager.
    const blockAmount = 145 + ((site.seed * 17) % 71);
    const blockSell = site.solarKwh >= 150;
    const blockRate = blockSell ? 0.16 : 0.21;
    const blockApproved = limit >= blockAmount;
    trades.push({
      id: `TR-${site.id}-03`,
      siteId: site.id,
      at,
      direction: blockSell ? 'SELL' : 'BUY',
      counterparty: blockSell ? 'Dauphiné Peer Microgrid' : 'EDF Day-Ahead Block Market',
      kwh: Math.round(blockAmount / blockRate),
      rateEurPerKwh: blockRate,
      amountEur: blockAmount,
      limitEur: limit,
      status: blockApproved ? 'AUTO_APPROVED' : 'PENDING',
      decidedBy: blockApproved
        ? blockSell
          ? 'Solar Arbitrage Agent'
          : 'Grid Routing Agent'
        : 'Grid Routing Agent',
      reason: blockApproved
        ? blockSell
          ? `Bulk midday solar export block within the €${limit} autonomous limit — auto-approved.`
          : `Industrial block purchase within the €${limit} autonomous limit — auto-approved.`
        : `Exceeds €${limit} autonomous limit — Facility Manager approval required.`,
    });
  }

  return trades;
}

export function createInitialRoomState(room: string): RoomState {
  const sites = {} as Record<SiteId, SiteControlState>;
  for (const site of SITES) {
    sites[site.id] = {
      aiEnabled: true,
      optimized: true,
      planStatus: 'APPROVED',
      priorityMode: 'balanced',
      minCharge: 80,
      maxSiteKw: site.capKw,
      urgentIds: [],
      overrides: {},
      failSafe: false,
      online: true,
      sellToGrid: true,
      autoTradeLimitEur: DEFAULT_AUTO_TRADE_LIMIT_EUR,
      lastAction: null,
      lastActionAt: null,
    };
  }

  const base: RoomState = {
    room,
    serverOnline: true,
    agenticRouting: true,
    notifications: [],
    trades: [],
    scenario: 'sunny',
    clock: { slot: 13, time: '09:15', playing: false, speedMs: 1200 },
    sites,
    auditLog: [
      {
        id: 'A-0001',
        seq: 1,
        at: '09:15',
        slot: 13,
        room,
        action: 'INIT',
        siteId: null,
        message:
          'Room initialized at 09:15 on a Sunny day. All 5 buildings are actively agentically routing energy and trading within their €120 autonomous limit.',
      },
    ],
    auditSeq: 1,
  };

  // Building-level marketplace: every building trades within its autonomous
  // limit, and each PENDING over-limit block seeds one unread approval
  // notification so manager alerts light up right on boot.
  const trades = evaluateMarketplaceTrades(base);
  const tradeNotifications: AgentNotification[] = trades
    .filter((trade) => trade.status === 'PENDING' && trade.amountEur > trade.limitEur)
    .map((trade) => ({
      id: `AN-TR-${trade.siteId}-${trade.id.slice(-2)}`,
      siteId: trade.siteId,
      at: '09:15',
      agentName: 'Grid Routing Agent',
      severity: 'approval',
      title: 'Over-limit energy trade needs your approval',
      message: `The Grid Routing Agent proposed a €${trade.amountEur} ${trade.direction} block (${trade.kwh} kWh · ${trade.counterparty}) that exceeds the €${trade.limitEur} autonomous trading limit. Approve or reject it from this building's marketplace controls.`,
      requiresApproval: true,
      acknowledged: false,
    }));

  return { ...base, trades, notifications: tradeNotifications };
}

/**
 * Pure state transition. The input state is never mutated; the returned state
 * has a fresh immutable audit log entry for every accepted action.
 */
export function applyAction(state: RoomState, action: ActionPayload): RoomState {
  const next = cloneState(state);

  switch (action.type) {
    case 'SET_SCENARIO': {
      if (!SCENARIOS.some((scenario) => scenario.key === action.scenario)) return state;
      next.scenario = action.scenario;
      for (const site of SITES) {
        const control = next.sites[site.id];
        if (control.failSafe) {
          control.planStatus = 'FAILSAFE';
        } else if (control.optimized && control.aiEnabled) {
          control.planStatus = 'PENDING';
        } else {
          control.planStatus = 'BASELINE';
        }
      }
      const label = SCENARIOS.find((scenario) => scenario.key === action.scenario)?.label ?? action.scenario;
      touchAll(next, action, `Scenario set to ${label}. All site plans were re-evaluated against the new building and solar forecast.`);
      // Agentic autonomy: a live scenario switch re-routes power and notifies
      // the impacted building dashboards without waiting for a human click.
      if (next.agenticRouting && next.serverOnline) {
        const cycle = runAgentCycle(next, undefined);
        if (cycle.routed > 0) {
          touch(
            next,
            { type: 'RUN_AGENT_CYCLE' },
            null,
            `Agentic auto-cycle after the scenario change: ${cycle.routed} reroute(s) [${cycle.approvals} PENDING approval], ${cycle.guardianHolds} guardian hold(s), ${cycle.stable} stable, ${cycle.skipped} skipped.`,
          );
        }
      }
      return next;
    }

    case 'SET_CLOCK': {
      if (typeof action.slot === 'number' && Number.isFinite(action.slot)) {
        next.clock.slot = clamp(Math.round(action.slot), 0, 55);
        next.clock.time = slotToTime(next.clock.slot);
      } else if (typeof action.time === 'string') {
        next.clock.slot = timeToSlot(action.time);
        next.clock.time = slotToTime(next.clock.slot);
      }
      if (typeof action.playing === 'boolean') next.clock.playing = action.playing;
      if (typeof action.speedMs === 'number' && Number.isFinite(action.speedMs)) {
        next.clock.speedMs = clamp(Math.round(action.speedMs), 300, 10_000);
      }
      touch(
        next,
        action,
        null,
        `Clock set to ${next.clock.time} · ${next.clock.playing ? `playing at ${next.clock.speedMs} ms/slot` : 'paused'}.`,
      );
      return next;
    }

    case 'SET_SERVER_ONLINE': {
      next.serverOnline = action.enabled;
      if (!action.enabled) {
        next.clock = { ...next.clock, playing: false };
      }
      touch(
        next,
        action,
        null,
        action.enabled
          ? 'Backend data server switched ON. Live telemetry, clock playback and HQ sync resumed.'
          : 'Backend data server placed in STANDBY. The simulation clock was paused and the data stream stopped.',
      );
      return next;
    }

    case 'SITE_SET_ONLINE': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      control.online = action.enabled;
      touch(
        next,
        action,
        action.siteId,
        action.enabled
          ? `${site.name} supply & routing energized. The building rejoined the MV feeder live projection.`
          : `${site.name} supply & routing isolated from launcher. Live telemetry reads zero until it is re-energized.`,
      );
      return next;
    }

    case 'SET_AGENTIC_ROUTING': {
      next.agenticRouting = action.enabled;
      touch(
        next,
        action,
        null,
        action.enabled
          ? 'Agentic electricity routing ENABLED. Grid Routing, Solar Arbitrage and Guardian agents may reroute within guardrails.'
          : 'Agentic electricity routing DISABLED. Autonomous reroutes and scenario auto-cycles are paused.',
      );
      return next;
    }

    case 'RUN_AGENT_CYCLE': {
      if (!next.agenticRouting) {
        touch(
          next,
          action,
          null,
          'Agentic routing cycle skipped: autonomous electricity routing is disabled from the launcher.',
        );
        return next;
      }
      const cycle = runAgentCycle(next, action.siteId);
      const scope = action.siteId ? SITE_BY_ID[action.siteId].name : 'the campus';
      touch(
        next,
        action,
        null,
        `Agentic routing cycle ran for ${scope}: ${cycle.routed} reroute(s) [${cycle.approvals} PENDING approval], ${cycle.guardianHolds} guardian hold(s), ${cycle.stable} stable, ${cycle.skipped} skipped.`,
      );
      return next;
    }

    case 'ACK_NOTIFICATION': {
      const site = SITE_BY_ID[action.siteId];
      const acked = ackSiteNotifications(next, action.siteId, action.notificationId);
      touch(
        next,
        action,
        action.siteId,
        acked > 0
          ? `Manager acknowledged agent notification ${action.notificationId} at ${site.name}.`
          : `No unacknowledged notification ${action.notificationId} at ${site.name}; nothing to acknowledge.`,
      );
      return next;
    }

    case 'OPTIMIZE_ALL': {
      let optimizedCount = 0;
      for (const site of SITES) {
        const control = next.sites[site.id];
        if (control.aiEnabled) {
          control.optimized = true;
          control.planStatus = 'PENDING';
          control.failSafe = false;
          optimizedCount += 1;
        }
      }
      touchAll(
        next,
        action,
        `AI optimization queued for ${optimizedCount} AI-enabled site${optimizedCount === 1 ? '' : 's'}. Plans are PENDING until a human approves them.`,
      );
      return next;
    }

    case 'RESET_ALL': {
      for (const site of SITES) {
        const control = next.sites[site.id];
        control.optimized = false;
        control.planStatus = 'BASELINE';
        control.failSafe = false;
        control.sellToGrid = false;
        control.minCharge = 80;
        control.maxSiteKw = site.capKw;
        control.priorityMode = 'balanced';
        control.urgentIds = [];
        control.overrides = {};
      }
      touchAll(next, action, 'All sites reset to the uncoordinated baseline. Constraints, urgent flags, overrides and grid export were cleared.');
      return next;
    }

    case 'SITE_OPTIMIZE': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      if (!control.aiEnabled) {
        touch(next, action, action.siteId, `AI is disabled at ${site.name}. Enable AI before requesting an optimized plan.`);
        return next;
      }
      control.optimized = true;
      control.planStatus = 'PENDING';
      control.failSafe = false;
      touch(next, action, action.siteId, `AI optimization requested for ${site.name}. The ${site.evsConnected}-session plan is PENDING human approval.`);
      return next;
    }

    case 'SITE_RESET': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      control.optimized = false;
      control.planStatus = 'BASELINE';
      control.failSafe = false;
      control.sellToGrid = false;
      control.minCharge = 80;
      control.maxSiteKw = site.capKw;
      control.priorityMode = 'balanced';
      control.urgentIds = [];
      control.overrides = {};
      touch(next, action, action.siteId, `${site.name} reset to baseline. Site constraints, vehicle overrides and grid export were cleared.`);
      return next;
    }

    case 'SITE_APPROVE': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      control.planStatus = control.optimized && control.aiEnabled ? 'APPROVED' : 'BASELINE';
      // Approving a plan also closes every open agent notification for that
      // building: the human decision the agent was waiting for has landed.
      const acked = ackSiteNotifications(next, action.siteId);
      touch(next, action, action.siteId, control.planStatus === 'APPROVED'
        ? `Optimized plan APPROVED for ${site.name}. The schedule is now the active operating plan.${acked > 0 ? ` ${acked} agent notification(s) acknowledged.` : ''}`
        : `${site.name} has no optimized plan to approve; it remains on baseline.`);
      return next;
    }

    case 'SITE_REJECT': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      control.planStatus = 'REJECTED';
      control.optimized = false;
      control.failSafe = false;
      touch(next, action, action.siteId, `Optimized plan REJECTED for ${site.name}. The site reverted to its uncoordinated baseline.`);
      return next;
    }

    case 'SITE_CONSTRAINTS': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      if (typeof action.minCharge === 'number' && Number.isFinite(action.minCharge)) {
        control.minCharge = clamp(Math.round(action.minCharge), 50, 100);
      }
      if (typeof action.maxSiteKw === 'number' && Number.isFinite(action.maxSiteKw)) {
        control.maxSiteKw = clamp(Math.round(action.maxSiteKw), 50, site.capKw);
      }
      if (action.priorityMode) control.priorityMode = action.priorityMode;
      control.planStatus = control.optimized && control.aiEnabled ? 'MODIFIED' : 'BASELINE';
      touch(
        next,
        action,
        action.siteId,
        `${site.name} constraints updated: min charge ${control.minCharge}%, site ceiling ${control.maxSiteKw} kW, ${control.priorityMode} priority. Plan marked ${control.planStatus}.`,
      );
      return next;
    }

    case 'SITE_OVERRIDES': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      const vehicle = site.fleet.find((item) => item.id === action.vehicleId);
      if (!vehicle) {
        touch(next, action, action.siteId, `Override ignored: vehicle ${action.vehicleId} is not part of ${site.name}.`);
        return next;
      }

      const override = { ...(control.overrides[action.vehicleId] ?? {}) };
      if (action.window !== undefined) {
        if (action.window.trim()) override.window = action.window.trim();
        else delete override.window;
      }
      if (typeof action.energyKwh === 'number' && Number.isFinite(action.energyKwh)) {
        const capacity = ((100 - vehicle.soc) / 100) * vehicle.bat;
        override.energyKwh = clamp(action.energyKwh, 0, capacity);
      }
      if (action.priority) override.priority = action.priority;
      if (action.note !== undefined) {
        if (action.note.trim()) override.note = action.note.trim();
        else delete override.note;
      }

      if (Object.keys(override).length > 0) control.overrides[action.vehicleId] = override;
      else delete control.overrides[action.vehicleId];

      control.planStatus = control.optimized && control.aiEnabled ? 'MODIFIED' : 'BASELINE';
      touch(
        next,
        action,
        action.siteId,
        `Manager override saved for ${vehicle.id} at ${site.name}: ${override.window ?? 'arrival–departure window'}, ${override.energyKwh != null ? `${override.energyKwh.toFixed(1)} kWh` : 'default energy'}, ${override.priority ?? vehicle.basePrio} priority.`,
      );
      return next;
    }

    case 'SITE_URGENT': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      const vehicle = site.fleet.find((item) => item.id === action.vehicleId);
      if (!vehicle) {
        touch(next, action, action.siteId, `Urgent flag ignored: vehicle ${action.vehicleId} is not part of ${site.name}.`);
        return next;
      }
      const urgent = action.urgent ?? true;
      if (urgent) {
        if (!control.urgentIds.includes(action.vehicleId)) control.urgentIds.push(action.vehicleId);
      } else {
        control.urgentIds = control.urgentIds.filter((id) => id !== action.vehicleId);
      }
      control.planStatus = control.optimized && control.aiEnabled ? 'MODIFIED' : 'BASELINE';
      touch(
        next,
        action,
        action.siteId,
        `${vehicle.id} ${urgent ? 'flagged URGENT — immediate next-bay priority' : 'urgent flag cleared'} at ${site.name}. Plan marked ${control.planStatus}.`,
      );
      return next;
    }

    case 'SITE_FAILSAFE': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      const enabled = action.enabled ?? true;
      control.failSafe = enabled;
      if (enabled) {
        control.planStatus = 'FAILSAFE';
      } else {
        control.planStatus = control.optimized && control.aiEnabled ? 'PENDING' : 'BASELINE';
      }
      touch(
        next,
        action,
        action.siteId,
        enabled
          ? `EDGE FAIL-SAFE engaged at ${site.name}. Every active bay is capped at 3.7 kW until HQ connectivity returns.`
          : `Edge fail-safe cleared at ${site.name}. Plan returned to ${control.planStatus}.`,
      );
      return next;
    }

    case 'SITE_TOGGLE_AI': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      const enabled = action.enabled ?? !control.aiEnabled;
      control.aiEnabled = enabled;
      if (!enabled) {
        control.optimized = false;
        control.failSafe = false;
        control.planStatus = 'BASELINE';
      } else {
        control.planStatus = 'BASELINE';
      }
      touch(
        next,
        action,
        action.siteId,
        `Site AI ${enabled ? 'ENABLED' : 'DISABLED'} at ${site.name}. ${enabled ? 'Optimization is available but not yet requested.' : 'The site is locked to its baseline schedule.'}`,
      );
      return next;
    }

    case 'SITE_SET_SELL_TO_GRID': {
      const site = SITE_BY_ID[action.siteId];
      if (!site) return state;
      const control = next.sites[action.siteId];
      control.sellToGrid = Boolean(action.enabled);
      touch(
        next,
        action,
        action.siteId,
        `Grid export (V2G & solar feed-in) ${control.sellToGrid ? 'ENABLED' : 'DISABLED'} at ${site.name}.`,
      );
      return next;
    }

    case 'SITE_SET_TRADE_LIMIT': {
      const site = SITE_BY_ID[action.siteId];
      const control = next.sites[action.siteId];
      const limit = clamp(Math.round(action.limitEur), 25, 500);
      control.autoTradeLimitEur = limit;

      // Refresh the limit on every PENDING order of this building, and
      // auto-promote any that now fit inside the raised autonomous limit.
      let promoted = 0;
      next.trades = next.trades.map((trade) => {
        if (trade.siteId !== action.siteId || trade.status !== 'PENDING') return trade;
        const updated = { ...trade, limitEur: limit };
        const canAutoApprove =
          trade.amountEur <= limit && control.online && control.aiEnabled && !control.failSafe;
        if (canAutoApprove) {
          promoted += 1;
          return {
            ...updated,
            status: 'AUTO_APPROVED' as const,
            decidedBy:
              trade.direction === 'SELL' ? 'Solar Arbitrage Agent' : 'Grid Routing Agent',
            reason: `Auto-approved within the raised €${limit} autonomous trading limit.`,
          };
        }
        return updated;
      });

      const pendingLeft = next.trades.filter(
        (trade) => trade.siteId === action.siteId && trade.status === 'PENDING',
      ).length;
      let ackedTradeNotices = 0;
      if (pendingLeft === 0) {
        ackedTradeNotices = ackSiteTradeNotifications(next, action.siteId);
      }

      touch(
        next,
        action,
        action.siteId,
        `Autonomous trading limit at ${site.name} set to €${limit}.` +
          (promoted > 0
            ? ` ${promoted} PENDING order(s) within the new limit were auto-approved by the agents.`
            : '') +
          (pendingLeft > 0
            ? ` ${pendingLeft} order(s) still exceed the limit and wait for your approval.`
            : '') +
          (ackedTradeNotices > 0
            ? ` ${ackedTradeNotices} marketplace notification(s) acknowledged.`
            : ''),
      );
      return next;
    }

    case 'TRADE_APPROVE': {
      const site = SITE_BY_ID[action.siteId];
      const trade = next.trades.find(
        (t) => t.id === action.tradeId && t.siteId === action.siteId,
      );
      if (!trade) {
        touch(
          next,
          action,
          action.siteId,
          `Trade ${action.tradeId} not found at ${site.name}; nothing to approve.`,
        );
        return next;
      }

      next.trades = next.trades.map((t) =>
        t.id === trade.id && t.siteId === trade.siteId
          ? {
              ...t,
              status: 'APPROVED' as const,
              decidedBy: 'Facility Manager',
              reason: `Facility Manager approved this ${t.direction} block order (${t.kwh} kWh · €${t.amountEur}) — executed with ${t.counterparty}.`,
            }
          : t,
      );
      if (trade.direction === 'SELL') {
        next.sites[action.siteId].sellToGrid = true;
      }

      const pendingLeft = next.trades.filter(
        (t) => t.siteId === action.siteId && t.status === 'PENDING',
      ).length;
      if (pendingLeft === 0) {
        ackSiteTradeNotifications(next, action.siteId);
      }

      touch(
        next,
        action,
        action.siteId,
        `Facility Manager APPROVED ${trade.direction} trade ${trade.id} (${trade.kwh} kWh · €${trade.amountEur}) at ${site.name}.`,
      );
      return next;
    }

    case 'TRADE_REJECT': {
      const site = SITE_BY_ID[action.siteId];
      const trade = next.trades.find(
        (t) => t.id === action.tradeId && t.siteId === action.siteId,
      );
      if (!trade) {
        touch(
          next,
          action,
          action.siteId,
          `Trade ${action.tradeId} not found at ${site.name}; nothing to reject.`,
        );
        return next;
      }

      next.trades = next.trades.map((t) =>
        t.id === trade.id && t.siteId === trade.siteId
          ? {
              ...t,
              status: 'REJECTED' as const,
              decidedBy: 'Facility Manager',
              reason: `Facility Manager rejected this ${t.direction} block order (${t.kwh} kWh · €${t.amountEur}) — no energy will be exchanged with ${t.counterparty}.`,
            }
          : t,
      );

      const pendingLeft = next.trades.filter(
        (t) => t.siteId === action.siteId && t.status === 'PENDING',
      ).length;
      if (pendingLeft === 0) {
        ackSiteTradeNotifications(next, action.siteId);
      }

      touch(
        next,
        action,
        action.siteId,
        `Facility Manager REJECTED ${trade.direction} trade ${trade.id} (${trade.kwh} kWh · €${trade.amountEur}) at ${site.name}.`,
      );
      return next;
    }

    default:
      return state;
  }
}

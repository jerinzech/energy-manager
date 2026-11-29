import type {
  ActionPayload,
  HqSiteSummary,
  HqSnapshot,
  SiteId,
  SiteSnapshot,
  TradeStatus,
} from './types';
import { DT, round1, round2 } from './time';

export type TimeframeRange = '1D' | '1W' | '1M' | '1Y' | 'MAX';
export type CarChargeState = 'charging' | 'stopped' | 'completed' | 'idle';

export interface MonthlyPortfolioPoint {
  month: string;
  yearIndex: 1 | 2;
  generatedMwh: number;
  savedMwh: number;
  soldMwh: number;
  moneySavedEur: number;
  moneyGeneratedEur: number;
  totalValueEur: number;
  incidents: number;
}

export interface PortfolioSeriesPoint {
  label: string;
  generated: number;
  saved: number;
  sold: number;
  energyUnit: 'kWh' | 'MWh';
  moneySavedEur: number;
  moneyGeneratedEur: number;
  totalValueEur: number;
  incidents: number;
}

export interface PortfolioPeriodSummary {
  range: TimeframeRange;
  periodLabel: string;
  energyUnit: 'kWh' | 'MWh';
  generated: number;
  saved: number;
  sold: number;
  moneySavedEur: number;
  moneyGeneratedEur: number;
  totalValueEur: number;
  incidents: number;
  resolvedIncidents: number;
}

export interface BuildingAnalyticsRow {
  id: SiteId;
  name: string;
  shortName: string;
  role: string;
  online: boolean;
  breaching: boolean;
  sellToGrid: boolean;
  energyUnit: 'kWh' | 'MWh';
  generatedKwh: number;
  savedKwh: number;
  soldKwh: number;
  boughtKwh: number;
  moneySavedEur: number;
  moneyGeneratedEur: number;
  netValueEur: number;
}

export interface EnergyExchangeEntry {
  id: string;
  time: string;
  siteId: SiteId;
  siteName: string;
  shortSiteName: string;
  direction: 'Sold to' | 'Bought from';
  counterparty: string;
  kwh: number;
  amountEur: number;
  /** Live marketplace lifecycle of this entry. */
  status: TradeStatus;
  decidedBy: string;
  rateEurPerKwh: number;
  limitEur: number;
  reason: string;
}

export interface PortfolioAnalytics {
  totals: {
    generatedKwhToday: number;
    savedKwhToday: number;
    soldKwhToday: number;
    boughtKwhToday: number;
    moneySavedTodayEur: number;
    moneyGeneratedTodayEur: number;
    netBenefitTodayEur: number;
    twoYearGeneratedMwh: number;
    twoYearSavedMwh: number;
    twoYearSoldMwh: number;
    twoYearMoneySavedEur: number;
    twoYearMoneyGeneratedEur: number;
    twoYearTotalValueEur: number;
    activeIncidents: number;
    twoYearIncidents: number;
    resolvedIncidents: number;
  };
  monthly24: MonthlyPortfolioPoint[];
  history: Record<TimeframeRange, PortfolioSeriesPoint[]>;
  summaryByRange: Record<TimeframeRange, PortfolioPeriodSummary>;
  byBuilding: BuildingAnalyticsRow[];
  byBuildingByRange: Record<TimeframeRange, BuildingAnalyticsRow[]>;
  exchangeLedger: EnergyExchangeEntry[];
}

export interface ToggleSuggestion {
  actionNeeded: boolean;
  tone: 'urgent' | 'opportunity' | 'nominal';
  agent: string;
  text: string;
  applyLabel?: string;
  applyAction?: ActionPayload;
}

export interface SwitchboardSuggestions {
  server: ToggleSuggestion;
  autoRouting: ToggleSuggestion;
  sites: Record<
    SiteId,
    {
      power: ToggleSuggestion;
      ai: ToggleSuggestion;
      sell: ToggleSuggestion;
    }
  >;
}

export interface FacilityAlert {
  id: string;
  severity: 'critical' | 'warning';
  title: string;
  description: string;
  excessKw: number;
  actionLabel: string;
  actionPayload: ActionPayload;
}

export interface SavingsPoint {
  label: string;
  savedKwh: number;
  generatedKwh: number;
  soldKwh: number;
  unit: 'kWh' | 'MWh';
}

export interface FacilityPeriodTotal {
  range: TimeframeRange;
  periodLabel: string;
  unit: 'kWh' | 'MWh';
  saved: number;
  generated: number;
  sold: number;
  boughtKwh: number;
  boughtCostEur: number;
  soldRevenueEur: number;
  peakAndArbitrageEur: number;
  netPositionEur: number;
}

export interface FloorPowerStat {
  id: string;
  label: string;
  detail: string;
  kw: number;
  sharePct: number;
  limitKw: number;
  status: 'nominal' | 'high' | 'breach' | 'generating';
}

export interface ParkingTerminal {
  terminalId: string;
  chargerId: string;
  floor: 'P1' | 'P2';
  bayIndex: number;
  status: 'charging' | 'scheduled' | 'urgent' | 'idle' | 'offline';
  chargeState: CarChargeState;
  isUrgent: boolean;
  currentKw: number;
  maxKw: number;
  vehicleId: string | null;
  socPct: number | null;
  targetSocPct: number | null;
  deliveredKwh: number;
  needKwh: number;
  departure: string | null;
  windowLabel: string | null;
  explanation: string | null;
  /** Rounded share of this session's energy served by rooftop solar (0 when idle). */
  solarSharePct: number;
  /** Estimated minutes to target at the current draw (0 when completed/idle). */
  estMinutesLeft: number;
  /** Net estimated session cost in EUR after the solar share offset. */
  estSessionCostEur: number;
}

export interface FacilityDaySnapshot {
  label: string;
  weatherTag: string;
  peakKw: number;
  capKw: number;
  capCompliant: boolean;
  energySavedKwh: number;
  solarGeneratedKwh: number;
  gridBoughtKwh: number;
  gridSoldKwh: number;
  co2AvoidedKg: number;
  scope2EmissionsKg: number;
  renewableSharePct: number;
  netSavingsEur: number;
  incidents: number;
  evReadinessPct: number;
}

export interface DailyEsgBriefing {
  previousDay: FacilityDaySnapshot;
  nextDay: FacilityDaySnapshot;
  predictionConfidencePct: number;
  deltaPeakKw: number;
  deltaSavedKwh: number;
  deltaCo2Kg: number;
  advisoryNote: string;
}

export interface FacilityTelemetry {
  savedKwhToday: number;
  alerts: FacilityAlert[];
  dailyBriefing: DailyEsgBriefing;
  savingsHistory: Record<TimeframeRange, SavingsPoint[]>;
  periodTotals: Record<TimeframeRange, FacilityPeriodTotal>;
  monetisation: {
    boughtKwh: number;
    boughtCostEur: number;
    avgImportRateEur: number;
    soldKwh: number;
    soldRevenueEur: number;
    exportRateEur: number;
    peakDemandSavedEur: number;
    arbitrageSavedEur: number;
    netPositionEur: number;
  };
  generation: {
    capacityKwPeak: number;
    currentKw: number;
    dailyYieldKwh: number;
    selfConsumedKwh: number;
    exportedKwh: number;
    selfConsumptionPct: number;
    efficiencyPct: number;
    panelCount: number;
    status: 'Active' | 'Low Irradiance' | 'Standby' | 'Offline';
  };
  floors: FloorPowerStat[];
  terminals: ParkingTerminal[];
}

const SHORT_SITE_NAMES: Record<SiteId, string> = {
  'alptech-hq': 'AlpTech HQ',
  'isere-rd': 'Isère R&D',
  'dauphine-cloud': 'Dauphiné Cloud',
  'vercors-control': 'Vercors Ctrl',
  'chartreuse-annex': 'Chartreuse',
};

const MONTHS_24: Array<{ label: string; yearIndex: 1 | 2; sunFactor: number; loadFactor: number }> = [
  { label: 'Dec 24', yearIndex: 1, sunFactor: 0.48, loadFactor: 1.16 },
  { label: 'Jan 25', yearIndex: 1, sunFactor: 0.52, loadFactor: 1.18 },
  { label: 'Feb 25', yearIndex: 1, sunFactor: 0.66, loadFactor: 1.12 },
  { label: 'Mar 25', yearIndex: 1, sunFactor: 0.84, loadFactor: 1.02 },
  { label: 'Apr 25', yearIndex: 1, sunFactor: 0.98, loadFactor: 0.94 },
  { label: 'May 25', yearIndex: 1, sunFactor: 1.14, loadFactor: 0.9 },
  { label: 'Jun 25', yearIndex: 1, sunFactor: 1.26, loadFactor: 0.95 },
  { label: 'Jul 25', yearIndex: 1, sunFactor: 1.32, loadFactor: 0.98 },
  { label: 'Aug 25', yearIndex: 1, sunFactor: 1.22, loadFactor: 0.88 },
  { label: 'Sep 25', yearIndex: 1, sunFactor: 0.98, loadFactor: 0.96 },
  { label: 'Oct 25', yearIndex: 1, sunFactor: 0.74, loadFactor: 1.04 },
  { label: 'Nov 25', yearIndex: 1, sunFactor: 0.55, loadFactor: 1.12 },
  { label: 'Dec 25', yearIndex: 2, sunFactor: 0.5, loadFactor: 1.15 },
  { label: 'Jan 26', yearIndex: 2, sunFactor: 0.55, loadFactor: 1.17 },
  { label: 'Feb 26', yearIndex: 2, sunFactor: 0.69, loadFactor: 1.1 },
  { label: 'Mar 26', yearIndex: 2, sunFactor: 0.88, loadFactor: 1.0 },
  { label: 'Apr 26', yearIndex: 2, sunFactor: 1.04, loadFactor: 0.93 },
  { label: 'May 26', yearIndex: 2, sunFactor: 1.18, loadFactor: 0.89 },
  { label: 'Jun 26', yearIndex: 2, sunFactor: 1.3, loadFactor: 0.94 },
  { label: 'Jul 26', yearIndex: 2, sunFactor: 1.36, loadFactor: 0.97 },
  { label: 'Aug 26', yearIndex: 2, sunFactor: 1.25, loadFactor: 0.87 },
  { label: 'Sep 26', yearIndex: 2, sunFactor: 1.02, loadFactor: 0.95 },
  { label: 'Oct 26', yearIndex: 2, sunFactor: 0.78, loadFactor: 1.03 },
  { label: 'Nov 26', yearIndex: 2, sunFactor: 0.58, loadFactor: 1.1 },
];

function estimateSiteDailyRow(site: HqSiteSummary, serverOnline: boolean): BuildingAnalyticsRow {
  const effectiveOn = site.online && serverOnline;
  const generatedKwh = effectiveOn ? Math.round(site.solarKwh) : 0;
  const peakCutKw = Math.max(0, site.baselinePeakKw - site.peakKw);
  const savedKwh = effectiveOn
    ? Math.round(
        peakCutKw * 2.4 +
          (site.optimized ? site.solarKwh * (site.solarSelfPct / 100) * 0.55 : 14),
      )
    : 0;
  const soldKwh =
    effectiveOn && site.sellToGrid
      ? Math.max(12, Math.round(site.dailyExportRevenueEur / 0.18))
      : Math.round(generatedKwh * Math.max(0, 1 - site.solarSelfPct / 100) * 0.45);
  const boughtKwh = effectiveOn
    ? Math.max(80, Math.round(site.currentKw * 9.5 - generatedKwh * (site.solarSelfPct / 100)))
    : 0;
  const moneyGeneratedEur = effectiveOn
    ? round1(site.sellToGrid ? site.dailyExportRevenueEur : soldKwh * 0.14)
    : 0;
  const moneySavedEur = effectiveOn ? round1(Math.max(0, site.dailySavingEur)) : 0;

  return {
    id: site.id,
    name: site.name,
    shortName: SHORT_SITE_NAMES[site.id] ?? site.name.split(' ')[0],
    role: site.role,
    online: effectiveOn,
    breaching: effectiveOn && (site.breaching || site.currentKw > site.capKw),
    sellToGrid: effectiveOn && site.sellToGrid,
    energyUnit: 'kWh',
    generatedKwh,
    savedKwh,
    soldKwh,
    boughtKwh,
    moneySavedEur,
    moneyGeneratedEur,
    netValueEur: round1(moneySavedEur + moneyGeneratedEur),
  };
}

/**
 * Reconciles the per-building rows of a longer timeframe against the
 * portfolio period summary so the Detailed Stats columns sum exactly to the
 * Master Analytics totals. Each summary total is split across the buildings
 * proportionally to their share of the daily activity (equal weights when
 * the daily total is zero); the minor rounding remainder lands on the
 * highest-share online building. `boughtKwh` keeps its own clean range
 * multiplier because bought energy is not part of the summary reconciliation.
 */
function reconcileBuildingsToSummary(
  rows: BuildingAnalyticsRow[],
  summary: PortfolioPeriodSummary,
  rangeMultiplierForBought: number,
): BuildingAnalyticsRow[] {
  if (rows.length === 0) return rows;

  const energyUnit = summary.energyUnit;
  // Energy totals carry one decimal in MWh mode; money totals stay integer.
  const energyScale = energyUnit === 'MWh' ? 10 : 1;

  const shares = rows.map(
    (row) =>
      Math.max(
        0,
        row.generatedKwh +
          row.savedKwh +
          row.soldKwh +
          row.moneySavedEur +
          row.moneyGeneratedEur,
      ),
  );

  // Remainders land on the highest-share online building (or the highest
  // share overall when every building is offline).
  let remainderIdx = 0;
  let bestShare = -1;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].online && shares[i] > bestShare) {
      bestShare = shares[i];
      remainderIdx = i;
    }
  }
  if (bestShare < 0) {
    for (let i = 0; i < rows.length; i += 1) {
      if (shares[i] > bestShare) {
        bestShare = shares[i];
        remainderIdx = i;
      }
    }
  }

  /** Proportional split of a scaled total with the remainder dumped on the
   *  highest-share online building so the column sums back exactly. */
  const distribute = (total: number, scale: number): number[] => {
    const scaledTotal = Math.round(total * scale);
    if (scaledTotal <= 0) return rows.map(() => 0);
    const shareSum = shares.reduce((a, b) => a + b, 0);
    const out =
      shareSum > 0
        ? shares.map((share) => Math.floor((scaledTotal * share) / shareSum))
        : rows.map(() => Math.floor(scaledTotal / rows.length));
    const remainder = scaledTotal - out.reduce((a, b) => a + b, 0);
    if (remainder > 0) out[remainderIdx] += remainder;
    return out.map((value) => value / scale);
  };

  const generatedShares = distribute(summary.generated, energyScale);
  const savedShares = distribute(summary.saved, energyScale);
  const soldShares = distribute(summary.sold, energyScale);
  const moneySavedShares = distribute(summary.moneySavedEur, 1);
  const moneyGeneratedShares = distribute(summary.moneyGeneratedEur, 1);

  return rows.map((row, idx) => ({
    ...row,
    energyUnit,
    generatedKwh: generatedShares[idx],
    savedKwh: savedShares[idx],
    soldKwh: soldShares[idx],
    moneySavedEur: moneySavedShares[idx],
    moneyGeneratedEur: moneyGeneratedShares[idx],
    netValueEur: Math.round(moneySavedShares[idx] + moneyGeneratedShares[idx]),
    boughtKwh:
      energyUnit === 'MWh'
        ? round1((row.boughtKwh * rangeMultiplierForBought) / 1000)
        : Math.round(row.boughtKwh * rangeMultiplierForBought),
  }));
}

/**
 * GDPR-safe portfolio analytics for the Master Analytics / HQ homepage (`/`).
 * Contains zero vehicle IDs or session-level allocations.
 */
export function buildPortfolioAnalytics(hq: HqSnapshot): PortfolioAnalytics {
  const byBuilding = hq.sites.map((site) => estimateSiteDailyRow(site, hq.serverOnline));

  const generatedKwhToday = byBuilding.reduce((s, b) => s + b.generatedKwh, 0);
  const savedKwhToday = byBuilding.reduce((s, b) => s + b.savedKwh, 0);
  const soldKwhToday = byBuilding.reduce((s, b) => s + b.soldKwh, 0);
  const boughtKwhToday = byBuilding.reduce((s, b) => s + b.boughtKwh, 0);
  const moneySavedTodayEur = round1(byBuilding.reduce((s, b) => s + b.moneySavedEur, 0));
  const moneyGeneratedTodayEur = round1(byBuilding.reduce((s, b) => s + b.moneyGeneratedEur, 0));
  const netBenefitTodayEur = round1(moneySavedTodayEur + moneyGeneratedTodayEur);

  const optimizedRatio =
    hq.sites.filter((s) => s.online && s.optimized && s.aiEnabled).length /
    Math.max(1, hq.sites.length);
  const exportCount = hq.sites.filter((s) => s.online && s.sellToGrid).length;

  const baseDailyGen = Math.max(420, generatedKwhToday || 760);
  const baseDailySave = Math.max(180, savedKwhToday || 340);
  const baseDailySold = Math.max(95, soldKwhToday || 160 + exportCount * 65);

  const monthly24: MonthlyPortfolioPoint[] = MONTHS_24.map((m, idx) => {
    const maturity = m.yearIndex === 2 ? 1.18 : 0.88 + idx * 0.015;
    const aiBoost = 0.82 + optimizedRatio * 0.36;
    const generatedMwh = round1(
      (baseDailyGen * 30 * m.sunFactor * (m.yearIndex === 2 ? 1.12 : 1)) / 1000,
    );
    const savedMwh = round1(
      (baseDailySave * 30 * m.loadFactor * maturity * aiBoost) / 1000,
    );
    const soldMwh = round1(
      (baseDailySold * 30 * m.sunFactor * (m.yearIndex === 2 ? 1.24 : 0.92)) / 1000,
    );
    const moneySavedEur = Math.round(savedMwh * 235);
    const moneyGeneratedEur = Math.round(soldMwh * 180);
    const baseIncidents =
      m.yearIndex === 1 ? Math.round(5.5 * m.loadFactor) : Math.round(2.1 * m.loadFactor);
    const incidents = Math.max(
      0,
      baseIncidents -
        (hq.agenticRouting ? 1 : 0) +
        (hq.scenario === 'unexpected' && idx === 23 ? 2 : 0),
    );

    return {
      month: m.label,
      yearIndex: m.yearIndex,
      generatedMwh,
      savedMwh,
      soldMwh,
      moneySavedEur,
      moneyGeneratedEur,
      totalValueEur: moneySavedEur + moneyGeneratedEur,
      incidents,
    };
  });

  const twoYearGeneratedMwh = round1(monthly24.reduce((s, m) => s + m.generatedMwh, 0));
  const twoYearSavedMwh = round1(monthly24.reduce((s, m) => s + m.savedMwh, 0));
  const twoYearSoldMwh = round1(monthly24.reduce((s, m) => s + m.soldMwh, 0));
  const twoYearMoneySavedEur = monthly24.reduce((s, m) => s + m.moneySavedEur, 0);
  const twoYearMoneyGeneratedEur = monthly24.reduce((s, m) => s + m.moneyGeneratedEur, 0);
  const twoYearIncidents = monthly24.reduce((s, m) => s + m.incidents, 0);

  const activeBreaches = byBuilding.filter((b) => b.breaching).length;
  const guardianAlerts = hq.agentFeed.filter(
    (n) => !n.acknowledged && n.severity === 'guardian',
  ).length;
  const activeIncidents = activeBreaches + guardianAlerts;
  const resolvedIncidents = Math.max(0, twoYearIncidents - activeIncidents);

  // Build 1D (14 hourly buckets 06:00–19:00), 1W (7 days), 1M (30 days), 1Y (12 months), MAX (24 months)
  const sunBellWeights = Array.from({ length: 14 }, (_, h) => {
    const hour = 6 + h;
    return hour >= 7 && hour <= 19 ? Math.max(0.04, Math.sin(((hour - 7) / 12) * Math.PI)) : 0.02;
  });
  const sunBellSum = sunBellWeights.reduce((a, b) => a + b, 0);
  const peakShiftWeights = [
    0.03, 0.05, 0.09, 0.13, 0.12, 0.11, 0.1, 0.09, 0.07, 0.06, 0.05, 0.04, 0.04, 0.02,
  ];
  const shiftSum = peakShiftWeights.reduce((a, b) => a + b, 0);

  const series1D: PortfolioSeriesPoint[] = Array.from({ length: 14 }, (_, h) => {
    const genW = sunBellWeights[h] / sunBellSum;
    const savW = peakShiftWeights[h] / shiftSum;
    const generated = round1(generatedKwhToday * genW);
    const saved = round1(savedKwhToday * savW);
    const sold = round1(soldKwhToday * (genW * 0.7 + savW * 0.3));
    const moneySavedEur = round1(moneySavedTodayEur * savW);
    const moneyGeneratedEur = round1(moneyGeneratedTodayEur * (genW * 0.7 + savW * 0.3));
    const hourIncidents =
      activeIncidents > 0 && (h === 3 || (hq.scenario === 'unexpected' && h === 6))
        ? 1
        : 0;
    return {
      label: `${String(6 + h).padStart(2, '0')}:00`,
      generated,
      saved,
      sold,
      energyUnit: 'kWh',
      moneySavedEur,
      moneyGeneratedEur,
      totalValueEur: round1(moneySavedEur + moneyGeneratedEur),
      incidents: hourIncidents,
    };
  });

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const series1W: PortfolioSeriesPoint[] = weekDays.map((label, idx) => {
    const loadF = idx >= 5 ? 0.56 : 0.92 + ((idx * 11) % 21) / 100;
    const sunF = idx === 2 ? 0.68 : 0.88 + ((idx * 17) % 24) / 100;
    const generated = Math.round(generatedKwhToday * sunF);
    const saved = Math.round(savedKwhToday * loadF);
    const sold = Math.round(soldKwhToday * sunF);
    const moneySavedEur = Math.round(moneySavedTodayEur * loadF);
    const moneyGeneratedEur = Math.round(moneyGeneratedTodayEur * sunF);
    const incidents = idx === 3 || (idx === 0 && activeIncidents > 0) ? 1 : 0;
    return {
      label,
      generated,
      saved,
      sold,
      energyUnit: 'kWh',
      moneySavedEur,
      moneyGeneratedEur,
      totalValueEur: moneySavedEur + moneyGeneratedEur,
      incidents,
    };
  });

  const series1M: PortfolioSeriesPoint[] = hq.pilot30Day.map((d, idx) => {
    const sunF = d.type === 'Cloudy' ? 0.48 : d.type === 'Cold' ? 0.78 : 1.02 + (idx % 4) * 0.04;
    const loadF = d.type === 'Unexpected' ? 1.18 : 0.88 + ((idx * 13) % 26) / 100;
    const generated = Math.round(generatedKwhToday * sunF);
    const saved = Math.round(savedKwhToday * loadF);
    const sold = Math.round(soldKwhToday * sunF);
    const moneySavedEur = Math.round(moneySavedTodayEur * loadF);
    const moneyGeneratedEur = Math.round(moneyGeneratedTodayEur * sunF);
    const incidents = d.type === 'Unexpected' && idx % 10 === 4 ? 1 : 0;
    return {
      label: d.label,
      generated,
      saved,
      sold,
      energyUnit: 'kWh',
      moneySavedEur,
      moneyGeneratedEur,
      totalValueEur: moneySavedEur + moneyGeneratedEur,
      incidents,
    };
  });

  const toMonthlyPoint = (m: MonthlyPortfolioPoint): PortfolioSeriesPoint => ({
    label: m.month,
    generated: m.generatedMwh,
    saved: m.savedMwh,
    sold: m.soldMwh,
    energyUnit: 'MWh',
    moneySavedEur: m.moneySavedEur,
    moneyGeneratedEur: m.moneyGeneratedEur,
    totalValueEur: m.totalValueEur,
    incidents: m.incidents,
  });

  const series1Y = monthly24.slice(-12).map(toMonthlyPoint);
  const seriesMax = monthly24.map(toMonthlyPoint);

  const history: Record<TimeframeRange, PortfolioSeriesPoint[]> = {
    '1D': series1D,
    '1W': series1W,
    '1M': series1M,
    '1Y': series1Y,
    MAX: seriesMax,
  };

  const sumSeries = (
    range: TimeframeRange,
    periodLabel: string,
    pts: PortfolioSeriesPoint[],
  ): PortfolioPeriodSummary => {
    const energyUnit = pts[0]?.energyUnit ?? 'MWh';
    const generated = round1(pts.reduce((s, p) => s + p.generated, 0));
    const saved = round1(pts.reduce((s, p) => s + p.saved, 0));
    const sold = round1(pts.reduce((s, p) => s + p.sold, 0));
    const moneySavedEur = Math.round(pts.reduce((s, p) => s + p.moneySavedEur, 0));
    const moneyGeneratedEur = Math.round(pts.reduce((s, p) => s + p.moneyGeneratedEur, 0));
    const incidents = Math.max(
      activeIncidents,
      pts.reduce((s, p) => s + p.incidents, 0),
    );
    return {
      range,
      periodLabel,
      energyUnit,
      generated: energyUnit === 'kWh' ? Math.round(generated) : generated,
      saved: energyUnit === 'kWh' ? Math.round(saved) : saved,
      sold: energyUnit === 'kWh' ? Math.round(sold) : sold,
      moneySavedEur,
      moneyGeneratedEur,
      totalValueEur: moneySavedEur + moneyGeneratedEur,
      incidents,
      resolvedIncidents: Math.max(0, incidents - activeIncidents),
    };
  };

  const summaryByRange: Record<TimeframeRange, PortfolioPeriodSummary> = {
    '1D': {
      range: '1D',
      periodLabel: 'Today (1D)',
      energyUnit: 'kWh',
      generated: generatedKwhToday,
      saved: savedKwhToday,
      sold: soldKwhToday,
      moneySavedEur: Math.round(moneySavedTodayEur),
      moneyGeneratedEur: Math.round(moneyGeneratedTodayEur),
      totalValueEur: Math.round(netBenefitTodayEur),
      incidents: activeIncidents,
      resolvedIncidents: Math.max(0, hq.agentFeed.length - activeIncidents),
    },
    '1W': sumSeries('1W', 'Last 7 Days (1W)', series1W),
    '1M': sumSeries('1M', 'Last 30 Days (1M)', series1M),
    '1Y': sumSeries('1Y', 'Trailing 12 Months (1Y)', series1Y),
    MAX: {
      range: 'MAX',
      periodLabel: 'All-Time · 2 Years (MAX)',
      energyUnit: 'MWh',
      generated: twoYearGeneratedMwh,
      saved: twoYearSavedMwh,
      sold: twoYearSoldMwh,
      moneySavedEur: twoYearMoneySavedEur,
      moneyGeneratedEur: twoYearMoneyGeneratedEur,
      totalValueEur: twoYearMoneySavedEur + twoYearMoneyGeneratedEur,
      incidents: twoYearIncidents,
      resolvedIncidents,
    },
  };

  const byBuildingByRange: Record<TimeframeRange, BuildingAnalyticsRow[]> = {
    '1D': byBuilding,
    '1W': reconcileBuildingsToSummary(byBuilding, summaryByRange['1W'], 6.4),
    '1M': reconcileBuildingsToSummary(byBuilding, summaryByRange['1M'], 28.5),
    '1Y': reconcileBuildingsToSummary(byBuilding, summaryByRange['1Y'], 342),
    MAX: reconcileBuildingsToSummary(byBuilding, summaryByRange.MAX, 685),
  };

  const exchangeTemplates: Array<{
    offsetMin: number;
    siteId: SiteId;
    direction: 'Sold to' | 'Bought from';
    counterparty: string;
    kwhBase: number;
    rate: number;
  }> = [
    { offsetMin: -8, siteId: 'alptech-hq', direction: 'Sold to', counterparty: "Enedis Presqu'île MV Grid", kwhBase: 44, rate: 0.18 },
    { offsetMin: -19, siteId: 'dauphine-cloud', direction: 'Sold to', counterparty: 'Grenoble District Feeder', kwhBase: 52, rate: 0.18 },
    { offsetMin: -34, siteId: 'vercors-control', direction: 'Bought from', counterparty: 'EDF Spot Peak Pool', kwhBase: 68, rate: 0.24 },
    { offsetMin: -52, siteId: 'isere-rd', direction: 'Sold to', counterparty: 'Dauphiné Peer Microgrid', kwhBase: 31, rate: 0.19 },
    { offsetMin: -75, siteId: 'chartreuse-annex', direction: 'Sold to', counterparty: "Enedis Presqu'île MV Grid", kwhBase: 27, rate: 0.18 },
    { offsetMin: -96, siteId: 'dauphine-cloud', direction: 'Bought from', counterparty: 'Chartreuse Solar Trunk', kwhBase: 85, rate: 0.15 },
    { offsetMin: -125, siteId: 'alptech-hq', direction: 'Bought from', counterparty: 'EDF Off-Peak Contract', kwhBase: 62, rate: 0.16 },
    { offsetMin: -155, siteId: 'isere-rd', direction: 'Sold to', counterparty: "Enedis Presqu'île MV Grid", kwhBase: 36, rate: 0.18 },
    { offsetMin: -190, siteId: 'vercors-control', direction: 'Bought from', counterparty: 'EDF Day-Ahead Tariff', kwhBase: 74, rate: 0.22 },
    { offsetMin: -230, siteId: 'chartreuse-annex', direction: 'Bought from', counterparty: 'EDF Off-Peak Contract', kwhBase: 39, rate: 0.16 },
  ];

  const baseClockMin = 6 * 60 + hq.clock.slot * 15;

  // Live building-level marketplace orders first: the ledger surfaces the
  // agents' AUTO_APPROVED / AUTO_REJECTED / PENDING decisions and any manager
  // APPROVED / REJECTED overrides ahead of the ambient template history.
  const liveTradeEntries: EnergyExchangeEntry[] = (hq.trades ?? []).map((trade) => {
    const siteRow = byBuilding.find((b) => b.id === trade.siteId);
    return {
      id: trade.id,
      time: trade.at,
      siteId: trade.siteId,
      siteName: siteRow?.name ?? trade.siteId,
      shortSiteName: SHORT_SITE_NAMES[trade.siteId] ?? trade.siteId,
      direction: trade.direction === 'SELL' ? 'Sold to' : 'Bought from',
      counterparty: trade.counterparty,
      kwh: trade.kwh,
      amountEur: trade.amountEur,
      status: trade.status,
      decidedBy: trade.decidedBy,
      rateEurPerKwh: trade.rateEurPerKwh,
      limitEur: trade.limitEur,
      reason: trade.reason,
    };
  });

  const templateEntries: EnergyExchangeEntry[] = exchangeTemplates.map((tpl, idx) => {
    const siteRow = byBuilding.find((b) => b.id === tpl.siteId);
    const boost = tpl.direction === 'Sold to' && siteRow?.sellToGrid ? 1.35 : 1.0;
    const kwh = Math.max(8, Math.round(tpl.kwhBase * boost));
    const amountEur = round1(kwh * tpl.rate);
    const mins = ((baseClockMin + tpl.offsetMin) % 1440 + 1440) % 1440;
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');

    return {
      id: `tx-${idx + 1}`,
      time: `${hh}:${mm}`,
      siteId: tpl.siteId,
      siteName: siteRow?.name ?? tpl.siteId,
      shortSiteName: SHORT_SITE_NAMES[tpl.siteId] ?? tpl.siteId,
      direction: tpl.direction,
      counterparty: tpl.counterparty,
      kwh,
      amountEur,
      status: 'AUTO_APPROVED',
      decidedBy: tpl.direction === 'Sold to' ? 'Solar Arbitrage Agent' : 'Grid Routing Agent',
      rateEurPerKwh: tpl.rate,
      limitEur: 120,
      reason:
        tpl.direction === 'Sold to'
          ? 'Rooftop PV surplus exported within the €120 autonomous trading limit.'
          : 'Off-peak / arbitrage block purchase within the €120 autonomous trading limit.',
    };
  });

  const exchangeLedger: EnergyExchangeEntry[] = [...liveTradeEntries, ...templateEntries];

  return {
    totals: {
      generatedKwhToday,
      savedKwhToday,
      soldKwhToday,
      boughtKwhToday,
      moneySavedTodayEur,
      moneyGeneratedTodayEur,
      netBenefitTodayEur,
      twoYearGeneratedMwh,
      twoYearSavedMwh,
      twoYearSoldMwh,
      twoYearMoneySavedEur,
      twoYearMoneyGeneratedEur,
      twoYearTotalValueEur: twoYearMoneySavedEur + twoYearMoneyGeneratedEur,
      activeIncidents,
      twoYearIncidents,
      resolvedIncidents,
    },
    monthly24,
    history,
    summaryByRange,
    byBuilding,
    byBuildingByRange,
    exchangeLedger,
  };
}

/** Platform commission: 2.5% of the customer's saved energy costs. */
export const PLATFORM_COMMISSION_RATE = 0.025;

/** Builds a GDPR-clean CSV export covering 2-year, per-building, and ledger stats. */
export function buildAnalyticsReportCsv(hq: HqSnapshot): string {
  const analytics = buildPortfolioAnalytics(hq);
  const lines: string[] = [];

  lines.push('Grid-Sense Master Energy & Financial Report (GDPR Anonymised)');
  lines.push(`Room,${hq.room},Scenario,${hq.scenario},Clock,${hq.clock.time}`);
  lines.push('');

  lines.push('PORTFOLIO SUMMARY');
  lines.push('Metric,Today (1D),2-Year (MAX)');
  lines.push(`Energy Generated,${analytics.totals.generatedKwhToday} kWh,${analytics.totals.twoYearGeneratedMwh} MWh`);
  lines.push(`Energy Saved,${analytics.totals.savedKwhToday} kWh,${analytics.totals.twoYearSavedMwh} MWh`);
  lines.push(`Energy Sold,${analytics.totals.soldKwhToday} kWh,${analytics.totals.twoYearSoldMwh} MWh`);
  lines.push(`Money Saved,EUR ${analytics.totals.moneySavedTodayEur},EUR ${analytics.totals.twoYearMoneySavedEur}`);
  lines.push(`Money Generated (Sold),EUR ${analytics.totals.moneyGeneratedTodayEur},EUR ${analytics.totals.twoYearMoneyGeneratedEur}`);
  lines.push(`Platform Commission (2.5% of Saved),EUR ${(analytics.totals.moneySavedTodayEur * PLATFORM_COMMISSION_RATE).toFixed(2)},EUR ${(analytics.totals.twoYearMoneySavedEur * PLATFORM_COMMISSION_RATE).toFixed(2)}`);
  lines.push(`Incidents,${analytics.totals.activeIncidents} active,${analytics.totals.twoYearIncidents} total (${analytics.totals.resolvedIncidents} resolved)`);
  lines.push('');

  lines.push('BY BUILDING (DAILY)');
  lines.push('Building,Status,Generated (kWh),Saved (kWh),Sold (kWh),Bought (kWh),Money Saved (EUR),Money Sold (EUR),Net Value (EUR),Platform Fee 2.5% (EUR)');
  for (const b of analytics.byBuilding) {
    lines.push(
      `"${b.name}",${!b.online ? 'Offline' : b.breaching ? 'Over Limit' : 'Nominal'},${b.generatedKwh},${b.savedKwh},${b.soldKwh},${b.boughtKwh},${b.moneySavedEur},${b.moneyGeneratedEur},${b.netValueEur},${(b.moneySavedEur * PLATFORM_COMMISSION_RATE).toFixed(2)}`,
    );
  }
  lines.push('');

  lines.push('24-MONTH HISTORICAL SERIES');
  lines.push('Month,Generated (MWh),Saved (MWh),Sold (MWh),Money Saved (EUR),Money Generated (EUR),Incidents');
  for (const m of analytics.monthly24) {
    lines.push(
      `${m.month},${m.generatedMwh},${m.savedMwh},${m.soldMwh},${m.moneySavedEur},${m.moneyGeneratedEur},${m.incidents}`,
    );
  }
  lines.push('');

  lines.push('ENERGY EXCHANGE LEDGER');
  lines.push('Time,Building,Direction,Counterparty,Energy (kWh),Amount (EUR)');
  for (const tx of analytics.exchangeLedger) {
    lines.push(
      `${tx.time},"${tx.siteName}",${tx.direction},"${tx.counterparty}",${tx.kwh},${tx.amountEur}`,
    );
  }

  return lines.join('\n');
}

/** Data-driven Agentic Suggestions for every toggle on `/switchboard`. */
export function getSwitchboardSuggestions(hq: HqSnapshot): SwitchboardSuggestions {
  const breachingSites = hq.sites.filter((s) => s.online && (s.breaching || s.currentKw > s.capKw));

  const server: ToggleSuggestion = !hq.serverOnline
    ? {
        actionNeeded: true,
        tone: 'urgent',
        agent: 'Guardian Agent',
        text: 'Telemetry paused in standby — bring Data Server online to resume cap protection.',
        applyLabel: 'Turn On',
        applyAction: { type: 'SET_SERVER_ONLINE', enabled: true },
      }
    : {
        actionNeeded: false,
        tone: 'nominal',
        agent: 'Guardian Agent',
        text: `Streaming live across ${hq.sites.filter((s) => s.online).length}/${hq.sites.length} buildings — keep online.`,
      };

  const autoRouting: ToggleSuggestion = !hq.agenticRouting
    ? {
        actionNeeded: true,
        tone: breachingSites.length > 0 ? 'urgent' : 'opportunity',
        agent: 'Grid Routing Agent',
        text:
          breachingSites.length > 0
            ? `${breachingSites.length} building(s) over cap — enable Auto Routing to rebalance load.`
            : 'Enable Auto Routing so midday solar & spike shifts happen automatically.',
        applyLabel: 'Enable Agents',
        applyAction: { type: 'SET_AGENTIC_ROUTING', enabled: true },
      }
    : breachingSites.length > 0
      ? {
          actionNeeded: true,
          tone: 'urgent',
          agent: 'Grid Routing Agent',
          text: `${breachingSites[0].name} is over cap — run an immediate routing cycle.`,
          applyLabel: 'Run Cycle',
          applyAction: { type: 'RUN_AGENT_CYCLE' },
        }
      : {
          actionNeeded: false,
          tone: 'nominal',
          agent: 'Grid Routing Agent',
          text: `Autonomous routing active · ${Math.round(hq.substation.headroomKw)} kW feeder headroom.`,
        };

  const sites = {} as SwitchboardSuggestions['sites'];

  for (const site of hq.sites) {
    const effectiveOn = site.online && hq.serverOnline;
    const peakCut = Math.max(0, Math.round(site.baselinePeakKw - site.optimizedPeakKw));
    const estExportEur = Math.max(18, Math.round(site.solarKwh * 0.14 + site.evsConnected * 1.1));

    const power: ToggleSuggestion = !site.online
      ? {
          actionNeeded: true,
          tone: 'opportunity',
          agent: 'Guardian Agent',
          text: `Building isolated (0 kW) — re-energize to restore ${site.totalBays} EV bays.`,
          applyLabel: 'Energize',
          applyAction: { type: 'SITE_SET_ONLINE', siteId: site.id, enabled: true },
        }
      : site.breaching || site.currentKw > site.capKw
        ? {
            actionNeeded: false,
            tone: 'urgent',
            agent: 'Guardian Agent',
            text: `Over ${site.capKw} kW cap — keep power ON and use AI optimization instead of isolating.`,
          }
        : {
            actionNeeded: false,
            tone: 'nominal',
            agent: 'Guardian Agent',
            text: `Nominal draw (${Math.round((site.currentKw / Math.max(1, site.capKw)) * 100)}% of ${site.capKw} kW limit).`,
          };

    const ai: ToggleSuggestion = !effectiveOn
      ? {
          actionNeeded: false,
          tone: 'nominal',
          agent: 'Grid Routing Agent',
          text: 'Energize building supply first to run AI load shifting.',
        }
      : !site.aiEnabled
        ? {
            actionNeeded: true,
            tone: site.breaching ? 'urgent' : 'opportunity',
            agent: 'Grid Routing Agent',
            text: `AI disabled — turn ON to shave ~${Math.max(24, peakCut)} kW peak load.`,
            applyLabel: 'Enable AI',
            applyAction: { type: 'SITE_TOGGLE_AI', siteId: site.id, enabled: true },
          }
        : !site.optimized
          ? {
              actionNeeded: true,
              tone: site.breaching ? 'urgent' : 'opportunity',
              agent: 'Grid Routing Agent',
              text: `Uncoordinated baseline active — optimize now to cut ${Math.max(18, peakCut)} kW peak.`,
              applyLabel: 'Optimize',
              applyAction: { type: 'SITE_OPTIMIZE', siteId: site.id },
            }
          : site.unreadNotifications > 0
            ? {
                actionNeeded: true,
                tone: 'opportunity',
                agent: 'Guardian Agent',
                text: `${site.unreadNotifications} agent plan shift waiting for manager approval.`,
                applyLabel: 'Approve',
                applyAction: { type: 'SITE_APPROVE', siteId: site.id },
              }
            : {
                actionNeeded: false,
                tone: 'nominal',
                agent: 'Grid Routing Agent',
                text: `Optimized (−${Math.round(site.peakReductionPct)}% peak · ${Math.round(site.readyPct)}% EVs ready).`,
              };

    const sell: ToggleSuggestion = !effectiveOn
      ? {
          actionNeeded: false,
          tone: 'nominal',
          agent: 'Solar Arbitrage Agent',
          text: 'Grid export unavailable while building supply is isolated.',
        }
      : site.failSafe
        ? {
            actionNeeded: false,
            tone: 'nominal',
            agent: 'Guardian Agent',
            text: 'Export locked while 3.7 kW safe mode is active.',
          }
        : site.breaching && site.sellToGrid
          ? {
              actionNeeded: true,
              tone: 'urgent',
              agent: 'Guardian Agent',
              text: 'Building over cap — pause grid export to prioritize local demand.',
              applyLabel: 'Pause Export',
              applyAction: { type: 'SITE_SET_SELL_TO_GRID', siteId: site.id, enabled: false },
            }
          : !site.sellToGrid && !site.breaching && site.solarKwh >= 100
            ? {
                actionNeeded: true,
                tone: 'opportunity',
                agent: 'Solar Arbitrage Agent',
                text: `Surplus PV + V2G available — enable Sell to Grid for ~+€${estExportEur}/day.`,
                applyLabel: 'Sell Surplus',
                applyAction: { type: 'SITE_SET_SELL_TO_GRID', siteId: site.id, enabled: true },
              }
            : site.sellToGrid
              ? {
                  actionNeeded: false,
                  tone: 'nominal',
                  agent: 'Solar Arbitrage Agent',
                  text: `Exporting +${Math.round(site.currentExportKw)} kW (+€${Math.round(site.dailyExportRevenueEur)}/day).`,
                }
              : {
                  actionNeeded: false,
                  tone: 'nominal',
                  agent: 'Solar Arbitrage Agent',
                  text: 'Local load absorbing rooftop PV — export optional.',
                };

    sites[site.id] = { power, ai, sell };
  }

  return { server, autoRouting, sites };
}

/** Per-building telemetry for the Facility Manager console (`/sites/:siteId`). */
export function buildFacilityTelemetry(snap: SiteSnapshot): FacilityTelemetry {
  const { site, sim, state, clock, scenario, serverOnline } = snap;
  const energized = state.online && serverOnline;
  const targetPeak = Math.min(site.capKw, state.maxSiteKw || site.capKw);

  // 1. Overconsumption & Abnormal Power Alerts
  const alerts: FacilityAlert[] = [];
  if (energized && (sim.current.gridKw > targetPeak || sim.peakKw > targetPeak)) {
    const excessKw = Math.max(
      1,
      Math.round(Math.max(sim.current.gridKw, sim.peakKw) - targetPeak),
    );
    alerts.push({
      id: 'overconsumption-cap',
      severity: 'critical',
      title: `Overconsumption Alert · +${excessKw} kW above ${targetPeak} kW ceiling`,
      description: !state.aiEnabled
        ? 'AI load shifting is disabled on this building while EV + HVAC demand exceeds the limit.'
        : !state.optimized
          ? 'Uncoordinated EV sessions are stacking onto midday building load.'
          : 'Demand ceiling exceeded under severe load; engage 3.7 kW Safe Mode or approve reroute.',
      excessKw,
      actionLabel: !state.aiEnabled
        ? 'Enable AI'
        : !state.optimized
          ? 'Optimize Load'
          : 'Engage Safe Mode',
      actionPayload: !state.aiEnabled
        ? { type: 'SITE_TOGGLE_AI', siteId: site.id, enabled: true }
        : !state.optimized
          ? { type: 'SITE_OPTIMIZE', siteId: site.id }
          : { type: 'SITE_FAILSAFE', siteId: site.id, enabled: true },
    });
  } else if (energized && scenario === 'unexpected') {
    alerts.push({
      id: 'abnormal-surge',
      severity: 'warning',
      title: 'Abnormal Power Usage Detected · +95 kW Midday Building Spike',
      description:
        'Unscheduled compute/HVAC surge detected between 11:00 and 13:00. Throttling flexible EV bays protects the feeder.',
      excessKw: 95,
      actionLabel: state.optimized ? 'Re-Run Agent' : 'Optimize Now',
      actionPayload: state.optimized
        ? { type: 'RUN_AGENT_CYCLE', siteId: site.id }
        : { type: 'SITE_OPTIMIZE', siteId: site.id },
    });
  }

  // 2. Energy Saved 1D / 1W / 1M / 1Y / MAX Series
  const dayBuckets: SavingsPoint[] = [];
  for (let h = 0; h < 14; h += 1) {
    const startSlot = h * 4;
    let savedSum = 0;
    let genSum = 0;
    let soldSum = 0;
    for (let k = startSlot; k < Math.min(sim.slots.length, startSlot + 4); k += 1) {
      const diff = Math.max(0, sim.baselineGrid[k] - sim.grid[k]);
      savedSum += diff * DT;
      genSum += sim.solar[k] * DT;
      soldSum += sim.exportKw[k] * DT;
    }
    dayBuckets.push({
      label: `${String(6 + h).padStart(2, '0')}:00`,
      savedKwh: round1(savedSum + (state.optimized ? 2.4 : 0.4)),
      generatedKwh: round1(genSum),
      soldKwh: round1(soldSum),
      unit: 'kWh',
    });
  }

  const savedKwhToday = Math.max(
    12,
    Math.round(dayBuckets.reduce((s, b) => s + b.savedKwh, 0)),
  );
  const dailySoldBase = state.sellToGrid ? sim.dailyExportKwh : sim.solarKwh * 0.22;

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekSeries: SavingsPoint[] = weekDays.map((label, idx) => {
    const wFactor = idx >= 5 ? 0.52 : 0.88 + ((idx * 13 + site.seed) % 28) / 100;
    return {
      label,
      savedKwh: Math.round(savedKwhToday * wFactor),
      generatedKwh: Math.round(sim.solarKwh * (0.82 + ((idx * 17) % 35) / 100)),
      soldKwh: Math.round(dailySoldBase * wFactor),
      unit: 'kWh',
    };
  });

  const monthSeries: SavingsPoint[] = snap.pilot30Day.map((d, idx) => {
    const mFactor = 0.78 + ((idx * 19 + site.seed) % 42) / 100;
    return {
      label: d.label,
      savedKwh: Math.max(8, Math.round(savedKwhToday * mFactor)),
      generatedKwh: Math.round(
        sim.solarKwh * (d.type === 'Cloudy' ? 0.48 : 1.04) * (0.9 + (idx % 5) * 0.04),
      ),
      soldKwh: Math.round(dailySoldBase * mFactor),
      unit: 'kWh',
    };
  });

  const yearSeries: SavingsPoint[] = MONTHS_24.slice(-12).map((m) => ({
    label: m.label,
    savedKwh: Math.round(savedKwhToday * 29 * m.loadFactor * (state.optimized ? 1.08 : 0.72)),
    generatedKwh: Math.round(sim.solarKwh * 30 * m.sunFactor),
    soldKwh: Math.round(dailySoldBase * 30 * m.sunFactor),
    unit: 'kWh',
  }));

  const maxSeries: SavingsPoint[] = MONTHS_24.map((m, idx) => {
    const maturity = m.yearIndex === 2 ? 1.14 : 0.86 + idx * 0.015;
    return {
      label: m.label,
      savedKwh: round1((savedKwhToday * 29 * m.loadFactor * maturity) / 1000),
      generatedKwh: round1((sim.solarKwh * 30 * m.sunFactor * (m.yearIndex === 2 ? 1.08 : 1)) / 1000),
      soldKwh: round1((dailySoldBase * 30 * m.sunFactor * (m.yearIndex === 2 ? 1.18 : 0.92)) / 1000),
      unit: 'MWh',
    };
  });

  // 3. Monetisation of Bought vs Sold Energy
  const boughtKwh = energized ? Math.round(sim.grid.reduce((s, v) => s + v * DT, 0)) : 0;
  const avgImportRateEur = state.optimized ? 0.19 : 0.23;
  const boughtCostEur = round1(boughtKwh * avgImportRateEur);
  const soldKwh = energized ? Math.round(sim.dailyExportKwh) : 0;
  const exportRateEur = 0.18;
  const soldRevenueEur = energized ? round1(sim.dailyExportRevenueEur) : 0;
  const peakDemandSavedEur = energized ? round1(sim.economics.peakSavingEur) : 0;
  const arbitrageSavedEur = energized ? round1(sim.economics.energySavingEur) : 0;
  const peakAndArbitrageToday = round1(peakDemandSavedEur + arbitrageSavedEur);
  const netPositionEur = round1(
    soldRevenueEur + peakDemandSavedEur + arbitrageSavedEur - boughtCostEur * 0.15,
  );

  const buildPeriodTotal = (
    range: TimeframeRange,
    periodLabel: string,
    pts: SavingsPoint[],
    dayMultiplier: number,
  ): FacilityPeriodTotal => {
    const unit = pts[0]?.unit ?? 'kWh';
    const saved = round1(pts.reduce((s, p) => s + p.savedKwh, 0));
    const generated = round1(pts.reduce((s, p) => s + p.generatedKwh, 0));
    const sold = round1(pts.reduce((s, p) => s + p.soldKwh, 0));
    const periodBoughtKwh = Math.round(boughtKwh * dayMultiplier);
    const periodBoughtCost = Math.round(boughtCostEur * dayMultiplier);
    const periodSoldRev = Math.round(soldRevenueEur * dayMultiplier);
    const periodPeakArb = Math.round(peakAndArbitrageToday * dayMultiplier);
    const periodNet = Math.round(periodSoldRev + periodPeakArb - periodBoughtCost * 0.15);
    return {
      range,
      periodLabel,
      unit,
      saved: unit === 'kWh' ? Math.round(saved) : saved,
      generated: unit === 'kWh' ? Math.round(generated) : generated,
      sold: unit === 'kWh' ? Math.round(sold) : sold,
      boughtKwh: periodBoughtKwh,
      boughtCostEur: periodBoughtCost,
      soldRevenueEur: periodSoldRev,
      peakAndArbitrageEur: periodPeakArb,
      netPositionEur: periodNet,
    };
  };

  const periodTotals: Record<TimeframeRange, FacilityPeriodTotal> = {
    '1D': {
      range: '1D',
      periodLabel: 'Today (1D)',
      unit: 'kWh',
      saved: savedKwhToday,
      generated: sim.solarKwh,
      sold: soldKwh,
      boughtKwh,
      boughtCostEur,
      soldRevenueEur,
      peakAndArbitrageEur: peakAndArbitrageToday,
      netPositionEur,
    },
    '1W': buildPeriodTotal('1W', 'Last 7 Days (1W)', weekSeries, 6.4),
    '1M': buildPeriodTotal('1M', 'Last 30 Days (1M)', monthSeries, 28.5),
    '1Y': buildPeriodTotal('1Y', 'Trailing 12 Months (1Y)', yearSeries, 342),
    MAX: buildPeriodTotal('MAX', 'All-Time · 2 Years (MAX)', maxSeries, 685),
  };

  // 4. Rooftop Energy Generation System
  const capacityKwPeak = Math.round(site.solarKwh * 0.24);
  const exportedKwh = Math.min(sim.solarKwh, soldKwh);
  const selfConsumedKwh = Math.max(0, Math.round(sim.solarKwh * (sim.solarSelfPct / 100)));
  const panelCount = Math.max(48, Math.round(capacityKwPeak * 2.5));
  const generationStatus: FacilityTelemetry['generation']['status'] = !energized
    ? 'Offline'
    : sim.current.solarKw <= 1
      ? 'Standby'
      : scenario === 'cloudy'
        ? 'Low Irradiance'
        : 'Active';

  // 5. Individual Floor Power Requirements & Stats
  const bldgKw = sim.current.buildingKw;
  const evKw = sim.current.evKw;
  const solarKw = sim.current.solarKw;
  const isDataHeavy = site.id === 'dauphine-cloud' || site.id === 'isere-rd';
  const l3Kw = round1(bldgKw * (isDataHeavy ? 0.54 : 0.42));
  const l2Kw = round1(bldgKw * (isDataHeavy ? 0.3 : 0.4));
  const l1Kw = round1(Math.max(0, bldgKw - l3Kw - l2Kw));
  const grossDemand = Math.max(1, bldgKw + evKw);

  const l3Limit = Math.round(site.capKw * 0.48);
  const l2Limit = Math.round(site.capKw * 0.36);
  const l1Limit = Math.round(site.capKw * 0.22);
  const evLimit = Math.round(site.capKw * 0.55);

  const floors: FloorPowerStat[] = [
    {
      id: 'roof-pv',
      label: 'Rooftop Solar Deck',
      detail: `${panelCount} monocrystalline modules · Inverter 98.4%`,
      kw: -solarKw,
      sharePct: Math.min(100, Math.round((solarKw / grossDemand) * 100)),
      limitKw: capacityKwPeak,
      status: 'generating',
    },
    {
      id: 'level-3',
      label: isDataHeavy ? 'Floor 3 · Cloud Racks & Chillers' : 'Floor 3 · Server Room & HVAC',
      detail: scenario === 'unexpected' ? 'Elevated thermal & compute surge' : 'Primary cooling & IT core',
      kw: l3Kw,
      sharePct: Math.round((l3Kw / grossDemand) * 100),
      limitKw: l3Limit,
      status: l3Kw > l3Limit ? 'breach' : scenario === 'unexpected' ? 'high' : 'nominal',
    },
    {
      id: 'level-2',
      label: 'Floor 2 · R&D Labs & Workspaces',
      detail: 'Bench equipment, lighting & ventilation',
      kw: l2Kw,
      sharePct: Math.round((l2Kw / grossDemand) * 100),
      limitKw: l2Limit,
      status: l2Kw > l2Limit ? 'high' : 'nominal',
    },
    {
      id: 'level-1',
      label: 'Floor 1 · Ground Lobby & Security',
      detail: 'Access control, elevators & atrium',
      kw: l1Kw,
      sharePct: Math.round((l1Kw / grossDemand) * 100),
      limitKw: l1Limit,
      status: 'nominal',
    },
    {
      id: 'parking-p1-p2',
      label: 'Parking P1 & P2 · EV Charging Bays',
      detail: `${sim.current.activeBays} of ${site.totalBays} terminals drawing power`,
      kw: evKw,
      sharePct: Math.round((evKw / grossDemand) * 100),
      limitKw: evLimit,
      status: evKw > evLimit ? 'breach' : evKw > evLimit * 0.82 ? 'high' : 'nominal',
    },
  ];

  // 6. Individual Parking Charging Terminals (split evenly across P1 & P2)
  const p1Count = Math.ceil(site.totalBays / 2);
  const slot = clock.slot;
  const terminals: ParkingTerminal[] = Array.from({ length: site.totalBays }, (_, idx) => {
    const bayNum = idx + 1;
    const pad = String(bayNum).padStart(2, '0');
    const floor: 'P1' | 'P2' = idx < p1Count ? 'P1' : 'P2';
    const vehicle = sim.vehicles[idx] ?? null;

    if (!vehicle) {
      return {
        terminalId: `T-${pad}`,
        chargerId: `C-${pad}`,
        floor,
        bayIndex: bayNum,
        status: energized ? 'idle' : 'offline',
        chargeState: 'idle',
        isUrgent: false,
        currentKw: 0,
        maxKw: 22,
        vehicleId: null,
        socPct: null,
        targetSocPct: null,
        deliveredKwh: 0,
        needKwh: 0,
        departure: null,
        windowLabel: null,
        explanation: energized ? 'Open bay — ready for next arrival.' : 'Building supply isolated.',
        solarSharePct: 0,
        estMinutesLeft: 0,
        estSessionCostEur: 0,
      };
    }

    const deliveredSoFar = round1(
      vehicle.allocKw.slice(0, slot + 1).reduce((s, kw) => s + kw * DT, 0),
    );
    const socNow = Math.min(
      100,
      Math.round(vehicle.soc + (deliveredSoFar / Math.max(1, vehicle.bat)) * 100),
    );
    const targetSoc = Math.round(vehicle.targetSoc);
    const lastBlock =
      vehicle.blocks.length > 0 ? vehicle.blocks[vehicle.blocks.length - 1] : -1;

    if (!energized) {
      return {
        terminalId: `T-${pad}`,
        chargerId: vehicle.charger,
        floor,
        bayIndex: bayNum,
        status: 'offline',
        chargeState: 'stopped',
        isUrgent: false,
        currentKw: 0,
        maxKw: 22,
        vehicleId: vehicle.id,
        socPct: socNow,
        targetSocPct: targetSoc,
        deliveredKwh: deliveredSoFar,
        needKwh: round1(vehicle.needKwh),
        departure: vehicle.dep,
        windowLabel: vehicle.windowLabel,
        explanation: 'Stopped charging — building supply isolated.',
        solarSharePct: Math.round(vehicle.solarSharePct),
        estMinutesLeft: 0,
        estSessionCostEur: round2(
          vehicle.needKwh *
            (state.optimized ? 0.18 : 0.22) *
            (1 - vehicle.solarSharePct / 100),
        ),
      };
    }

    const liveKw = round1(vehicle.allocKw[slot] ?? 0);
    const isUrgent = state.urgentIds.includes(vehicle.id) || vehicle.isUrgent;
    const isCompleted =
      liveKw <= 0.05 &&
      ((lastBlock >= 0 && slot > lastBlock && vehicle.ready) ||
        socNow >= targetSoc - 1 ||
        deliveredSoFar >= vehicle.needKwh * 0.96);

    const chargeState: CarChargeState =
      liveKw > 0.05 ? 'charging' : isCompleted ? 'completed' : 'stopped';

    const status: ParkingTerminal['status'] = isUrgent
      ? 'urgent'
      : chargeState === 'charging'
        ? 'charging'
        : 'scheduled';

    const solarSharePct = Math.round(vehicle.solarSharePct);
    const remainingKwh = Math.max(0, round1(vehicle.needKwh - deliveredSoFar));
    const estMinutesLeft =
      chargeState === 'charging' && liveKw > 0.05
        ? Math.max(1, Math.round((remainingKwh / liveKw) * 60))
        : 0;
    const estSessionCostEur = round2(
      vehicle.needKwh * (state.optimized ? 0.18 : 0.22) * (1 - vehicle.solarSharePct / 100),
    );

    return {
      terminalId: `T-${pad}`,
      chargerId: vehicle.charger,
      floor,
      bayIndex: bayNum,
      status,
      chargeState,
      isUrgent,
      currentKw: liveKw,
      maxKw: 22,
      vehicleId: vehicle.id,
      socPct: isCompleted ? Math.max(socNow, targetSoc) : socNow,
      targetSocPct: targetSoc,
      deliveredKwh: isCompleted ? round1(vehicle.needKwh) : deliveredSoFar,
      needKwh: round1(vehicle.needKwh),
      departure: vehicle.dep,
      windowLabel: vehicle.windowLabel,
      explanation:
        chargeState === 'completed'
          ? `Completed charging (${targetSoc}% target reached ahead of ${vehicle.dep} departure).`
          : chargeState === 'stopped'
            ? `Stopped charging (0 kW) — scheduled window ${vehicle.windowLabel}.`
            : vehicle.explanation,
      solarSharePct,
      estMinutesLeft,
      estSessionCostEur,
    };
  });

  // 7. Previous-Day Actual Report & Next-Day AI Prediction (Single-Building ESG Briefing)
  const SCOPE2_FACTOR_KG_PER_KWH = 0.056; // France RTE low-carbon electricity mix
  const MARGINAL_OFFSET_KG_PER_KWH = 0.21; // Marginal peak-shaving & PV offset

  const prevPilotDay = snap.pilot30Day[Math.max(0, snap.pilot30Day.length - 2)];
  const prevSunFactor =
    prevPilotDay?.type === 'Cloudy'
      ? 0.56
      : prevPilotDay?.type === 'Cold'
        ? 0.82
        : 0.94 + ((site.seed % 7) - 3) * 0.02;
  const prevLoadFactor =
    prevPilotDay?.type === 'Unexpected'
      ? 1.07
      : 0.96 + ((site.seed % 5) - 2) * 0.025;

  const prevPeakKw = Math.round(
    (state.aiEnabled && state.optimized ? sim.optimizedPeakKw : sim.baselinePeakKw) *
      prevLoadFactor,
  );
  const prevSolarKwh = Math.round(site.solarKwh * prevSunFactor);
  const prevSavedKwh = Math.max(
    10,
    Math.round(savedKwhToday * (state.aiEnabled ? 0.92 + (site.seed % 4) * 0.03 : 0.45)),
  );
  const prevBoughtKwh = Math.max(120, Math.round(boughtKwh * prevLoadFactor));
  const prevSoldKwh = Math.round(
    (state.sellToGrid ? Math.max(24, soldKwh) : prevSolarKwh * 0.18) * prevSunFactor,
  );
  const prevScope2Kg = round1(prevBoughtKwh * SCOPE2_FACTOR_KG_PER_KWH);
  const prevCo2AvoidedKg = round1((prevSolarKwh + prevSavedKwh) * MARGINAL_OFFSET_KG_PER_KWH);
  const prevRenewablePct = Math.min(
    100,
    Math.round((prevSolarKwh / Math.max(1, prevBoughtKwh + prevSolarKwh)) * 100),
  );
  const prevNetEur = Math.round(
    (peakDemandSavedEur + arbitrageSavedEur + soldRevenueEur) * 0.93,
  );

  const previousDay: FacilityDaySnapshot = {
    label: 'Previous Day (Actual)',
    weatherTag: prevPilotDay?.type ?? 'Partly Sunny',
    peakKw: prevPeakKw,
    capKw: site.capKw,
    capCompliant: prevPeakKw <= site.capKw,
    energySavedKwh: prevSavedKwh,
    solarGeneratedKwh: prevSolarKwh,
    gridBoughtKwh: prevBoughtKwh,
    gridSoldKwh: prevSoldKwh,
    co2AvoidedKg: prevCo2AvoidedKg,
    scope2EmissionsKg: prevScope2Kg,
    renewableSharePct: prevRenewablePct,
    netSavingsEur: prevNetEur,
    incidents: prevPeakKw > site.capKw ? 1 : 0,
    evReadinessPct: state.aiEnabled ? 100 : Math.min(96, sim.readyPct),
  };

  const scenarioLabel =
    snap.scenarios.find((s) => s.key === scenario)?.short ?? 'Sunny';
  const nextSolarFactor =
    scenario === 'cloudy' ? 0.45 : scenario === 'cold' ? 0.84 : 1.04;
  const nextPeakKw = Math.round(
    state.aiEnabled
      ? Math.min(site.capKw, sim.optimizedPeakKw * (scenario === 'unexpected' ? 1.02 : 0.98))
      : sim.baselinePeakKw * (scenario === 'unexpected' ? 1.05 : 1.01),
  );
  const nextSolarKwh = Math.round(site.solarKwh * nextSolarFactor);
  const nextSavedKwh = Math.max(
    12,
    Math.round(savedKwhToday * (state.aiEnabled ? 1.05 : 0.48)),
  );
  const nextBoughtKwh = Math.max(
    100,
    Math.round(boughtKwh * (state.aiEnabled ? 0.96 : 1.03)),
  );
  const nextSoldKwh = Math.round(
    (state.sellToGrid ? Math.max(30, soldKwh * 1.06) : nextSolarKwh * 0.22),
  );
  const nextScope2Kg = round1(nextBoughtKwh * SCOPE2_FACTOR_KG_PER_KWH);
  const nextCo2AvoidedKg = round1((nextSolarKwh + nextSavedKwh) * MARGINAL_OFFSET_KG_PER_KWH);
  const nextRenewablePct = Math.min(
    100,
    Math.round((nextSolarKwh / Math.max(1, nextBoughtKwh + nextSolarKwh)) * 100),
  );
  const nextNetEur = Math.round(
    (peakDemandSavedEur + arbitrageSavedEur + (state.sellToGrid ? soldRevenueEur : nextSoldKwh * 0.16)) *
      1.04,
  );

  const nextDay: FacilityDaySnapshot = {
    label: 'Next Day (Predicted)',
    weatherTag: `${scenarioLabel} Forecast`,
    peakKw: nextPeakKw,
    capKw: site.capKw,
    capCompliant: nextPeakKw <= site.capKw,
    energySavedKwh: nextSavedKwh,
    solarGeneratedKwh: nextSolarKwh,
    gridBoughtKwh: nextBoughtKwh,
    gridSoldKwh: nextSoldKwh,
    co2AvoidedKg: nextCo2AvoidedKg,
    scope2EmissionsKg: nextScope2Kg,
    renewableSharePct: nextRenewablePct,
    netSavingsEur: nextNetEur,
    incidents: nextPeakKw > site.capKw ? 1 : 0,
    evReadinessPct: state.aiEnabled ? sim.optimizedReadyPct : sim.baselineReadyPct,
  };

  const predictionConfidencePct =
    scenario === 'unexpected' ? 86 : scenario === 'cloudy' ? 91 : 95;
  const deltaPeakKw = nextDay.peakKw - previousDay.peakKw;
  const deltaSavedKwh = nextDay.energySavedKwh - previousDay.energySavedKwh;
  const deltaCo2Kg = round1(nextDay.co2AvoidedKg - previousDay.co2AvoidedKg);

  const advisoryNote = !nextDay.capCompliant
    ? `Predicted peak (${nextDay.peakKw} kW) exceeds the ${site.capKw} kW cap by +${nextDay.peakKw - site.capKw} kW — enable AI load shifting before 08:00.`
    : !state.sellToGrid && nextDay.solarGeneratedKwh >= 120
      ? `Tomorrow's peak stays ${site.capKw - nextDay.peakKw} kW below cap (${predictionConfidencePct}% confidence) — enable Sell to Grid to monetize midday PV surplus.`
      : `Tomorrow's peak stays ${site.capKw - nextDay.peakKw} kW under cap (${predictionConfidencePct}% confidence) with ${nextDay.co2AvoidedKg} kg CO2 avoided.`;

  const dailyBriefing: DailyEsgBriefing = {
    previousDay,
    nextDay,
    predictionConfidencePct,
    deltaPeakKw,
    deltaSavedKwh,
    deltaCo2Kg,
    advisoryNote,
  };

  return {
    savedKwhToday,
    alerts,
    dailyBriefing,
    savingsHistory: {
      '1D': dayBuckets,
      '1W': weekSeries,
      '1M': monthSeries,
      '1Y': yearSeries,
      MAX: maxSeries,
    },
    periodTotals,
    monetisation: {
      boughtKwh,
      boughtCostEur,
      avgImportRateEur,
      soldKwh,
      soldRevenueEur,
      exportRateEur,
      peakDemandSavedEur,
      arbitrageSavedEur,
      netPositionEur,
    },
    generation: {
      capacityKwPeak,
      currentKw: sim.current.solarKw,
      dailyYieldKwh: sim.solarKwh,
      selfConsumedKwh,
      exportedKwh,
      selfConsumptionPct: sim.solarSelfPct,
      efficiencyPct: 98.4,
      panelCount,
      status: generationStatus,
    },
    floors,
    terminals,
  };
}

/**
 * Generates a CSRD / GHG Protocol Scope 2–ready ESG CSV export strictly scoped
 * to a single building (`SiteSnapshot`). Zero data from any other building is
 * ever accessed or included.
 */
export function buildFacilityEsgCsv(snap: SiteSnapshot): string {
  const telemetry = buildFacilityTelemetry(snap);
  const { site, sim, state, scenario, clock, room } = snap;
  const { previousDay, nextDay, predictionConfidencePct } = telemetry.dailyBriefing;
  const maxTot = telemetry.periodTotals.MAX;

  const SCOPE2_FACTOR = 0.056;
  const MARGINAL_OFFSET = 0.21;
  const scope2TodayKg = round1(telemetry.monetisation.boughtKwh * SCOPE2_FACTOR);
  const scope2MaxKg = round1(maxTot.boughtKwh * SCOPE2_FACTOR);
  const co2AvoidedTodayKg = round1(
    (sim.solarKwh + telemetry.savedKwhToday) * MARGINAL_OFFSET,
  );
  const co2AvoidedMaxKg = round1(
    (maxTot.generated + maxTot.saved) * 1000 * MARGINAL_OFFSET,
  );
  const evDeliveredTodayKwh = round1(
    sim.vehicles.reduce((sum, v) => sum + v.deliveredKwh, 0),
  );
  const renewableShareTodayPct = Math.min(
    100,
    Math.round(
      (sim.solarKwh / Math.max(1, telemetry.monetisation.boughtKwh + sim.solarKwh)) * 100,
    ),
  );

  const lines: string[] = [];
  lines.push('Grid-Sense Single-Facility ESG & Carbon Disclosure Report (CSRD / GHG Scope 2)');
  lines.push(`Facility Name,"${site.name}"`);
  lines.push(`Facility ID,${site.id}`);
  lines.push(`Role,"${site.role}"`);
  lines.push('Tenant Scope,Single-Facility Own Data Only (No Other Campus Data Included)');
  lines.push(`Room,${room},Scenario,${scenario},Clock,${clock.time}`);
  lines.push(`Grid Emission Factor (Scope 2 Location-Based),${SCOPE2_FACTOR} kg CO2e/kWh (France RTE)`);
  lines.push(`Marginal Peak & Solar Offset Factor,${MARGINAL_OFFSET} kg CO2e/kWh`);
  lines.push('');

  lines.push('ESG KPI SUMMARY (OWN BUILDING ONLY)');
  lines.push('Metric,Today (1D),All-Time 2-Year (MAX)');
  lines.push(`Grid Electricity Purchased (Scope 2 Activity),${telemetry.monetisation.boughtKwh} kWh,${maxTot.boughtKwh} kWh`);
  lines.push(`Scope 2 Location-Based Emissions,${scope2TodayKg} kg CO2e,${scope2MaxKg} kg CO2e`);
  lines.push(`Rooftop Renewable Solar Generated,${sim.solarKwh} kWh,${maxTot.generated} MWh`);
  lines.push(`Solar Self-Consumed Onsite,${telemetry.generation.selfConsumedKwh} kWh (${telemetry.generation.selfConsumptionPct}%),${round1(maxTot.generated * (telemetry.generation.selfConsumptionPct / 100))} MWh`);
  lines.push(`Renewable Electricity Exported to Grid,${telemetry.monetisation.soldKwh} kWh,${maxTot.sold} MWh`);
  lines.push(`Renewable Share of Building Consumption,${renewableShareTodayPct}%,${renewableShareTodayPct}%`);
  lines.push(`Avoided Peak & Solar Emissions (CO2 Saved),${co2AvoidedTodayKg} kg CO2e,${co2AvoidedMaxKg} kg CO2e`);
  lines.push(`EV Fleet Charging Energy Delivered,${evDeliveredTodayKwh} kWh (${site.evsConnected} sessions · ${sim.readyPct}% ready),${Math.round(evDeliveredTodayKwh * 685)} kWh`);
  lines.push(`Grid Electricity Cost,EUR ${telemetry.monetisation.boughtCostEur},EUR ${maxTot.boughtCostEur}`);
  lines.push(`Grid Export Revenue,EUR ${telemetry.monetisation.soldRevenueEur},EUR ${maxTot.soldRevenueEur}`);
  lines.push(`Peak & Arbitrage Savings,EUR ${round1(telemetry.monetisation.peakDemandSavedEur + telemetry.monetisation.arbitrageSavedEur)},EUR ${maxTot.peakAndArbitrageEur}`);
  lines.push('');

  lines.push('PREVIOUS DAY ACTUAL VS NEXT-DAY PREDICTION');
  lines.push('Period,Weather,Peak (kW),Cap (kW),Saved (kWh),Solar Gen (kWh),Grid Bought (kWh),Grid Sold (kWh),Scope 2 (kg CO2e),CO2 Avoided (kg),Renewable Share (%),Net Value (EUR),Incidents');
  lines.push(
    `"${previousDay.label}","${previousDay.weatherTag}",${previousDay.peakKw},${previousDay.capKw},${previousDay.energySavedKwh},${previousDay.solarGeneratedKwh},${previousDay.gridBoughtKwh},${previousDay.gridSoldKwh},${previousDay.scope2EmissionsKg},${previousDay.co2AvoidedKg},${previousDay.renewableSharePct},${previousDay.netSavingsEur},${previousDay.incidents}`,
  );
  lines.push(
    `"${nextDay.label} (${predictionConfidencePct}% conf.)","${nextDay.weatherTag}",${nextDay.peakKw},${nextDay.capKw},${nextDay.energySavedKwh},${nextDay.solarGeneratedKwh},${nextDay.gridBoughtKwh},${nextDay.gridSoldKwh},${nextDay.scope2EmissionsKg},${nextDay.co2AvoidedKg},${nextDay.renewableSharePct},${nextDay.netSavingsEur},${nextDay.incidents}`,
  );
  lines.push('');

  lines.push('INDIVIDUAL FLOOR POWER ATTRIBUTION (LIVE SNAPSHOT)');
  lines.push('Floor,Detail,Power (kW),Share (%),Limit (kW),Status');
  for (const f of telemetry.floors) {
    lines.push(`"${f.label}","${f.detail}",${f.kw},${f.sharePct},${f.limitKw},${f.status}`);
  }
  lines.push('');

  lines.push('HOURLY ENERGY & SCOPE 2 EMISSIONS LOG (ANONYMISED AGGREGATE)');
  lines.push('Hour,Saved (kWh),Solar Generated (kWh),Exported (kWh),Est. Scope 2 (kg CO2e),AI Mode');
  for (const pt of telemetry.savingsHistory['1D']) {
    const estHrScope2 = round1(Math.max(0, (telemetry.monetisation.boughtKwh / 14) - pt.generatedKwh * 0.25) * SCOPE2_FACTOR);
    lines.push(
      `${pt.label},${pt.savedKwh},${pt.generatedKwh},${pt.soldKwh},${estHrScope2},${state.aiEnabled && state.optimized ? 'Optimized' : 'Baseline'}`,
    );
  }
  lines.push('');

  // Strictly single-building marketplace summary: only snap.site and
  // snap.trades (already tenant-filtered to this siteId) are touched — no
  // other building's ID or name ever appears below.
  const ownTrades = snap.trades ?? [];
  const executedTrades = ownTrades.filter(
    (t) => t.status === 'APPROVED' || t.status === 'AUTO_APPROVED',
  );
  const marketplaceBoughtKwh = executedTrades
    .filter((t) => t.direction === 'BUY')
    .reduce((sum, t) => sum + t.kwh, 0);
  const marketplaceSolarSoldKwh = executedTrades
    .filter((t) => t.direction === 'SELL')
    .reduce((sum, t) => sum + t.kwh, 0);
  const autoApprovedTrades = ownTrades.filter((t) => t.status === 'AUTO_APPROVED').length;
  const autoRejectedTrades = ownTrades.filter((t) => t.status === 'AUTO_REJECTED').length;
  const managerApprovedTrades = ownTrades.filter((t) => t.status === 'APPROVED').length;
  const pendingTrades = ownTrades.filter((t) => t.status === 'PENDING').length;
  const exportedSolarAvoidedKg = round1(marketplaceSolarSoldKwh * MARGINAL_OFFSET);

  lines.push('MARKETPLACE_TRADES_SUMMARY (OWN BUILDING ONLY)');
  lines.push(`Facility,"${site.name}",${site.id}`);
  lines.push(`Bought (executed trades),${marketplaceBoughtKwh} kWh`);
  lines.push(`Rooftop Solar Sold (executed trades),${marketplaceSolarSoldKwh} kWh`);
  lines.push(`Auto-Approved Trades,${autoApprovedTrades}`);
  lines.push(`Auto-Rejected Trades,${autoRejectedTrades}`);
  lines.push(`Manager-Approved Trades,${managerApprovedTrades}`);
  lines.push(`Pending Trades,${pendingTrades}`);
  lines.push(`Exported Solar Avoided,${exportedSolarAvoidedKg} kg CO2e`);

  return lines.join('\n');
}

# Grid-Sense — Energy Manager

### Executive Summary & Illustrated Product Demo Guide

---

## Executive Summary

**Grid-Sense** is a virtual energy manager and marketplace connecting commercial buildings, EV parking hubs, and rooftop solar assets into a single automated buying-and-selling grid network. Any connected building can **buy lower-cost grid power** when needed and **sell surplus rooftop solar or EV battery energy back to the grid** automatically—within financial safety limits set by each facility.

### Why It Matters

- **Stops Costly Grid Overloads Automatically**: Left uncoordinated, midday office demand plus EV workplace charging pushes the 5-building Grenoble demo district to **1,856 kW** against a **1,650 kW** feeder limit. With Grid-Sense's default-on agentic routing, load drops to **1,416 / 1,650 kW** with **100% of EVs ready by departure**.
- **Turns Every Roof & Garage into Revenue**: Surplus solar and flexible battery capacity generate live grid exports (**+77 kW** live export across the 5 pilot buildings, scaling to **2,778.4 MWh / €500,112** sold over the 2-year benchmark horizon).
- **Platform Revenue Model (2.5% Commission)**: Grid-Sense charges customers a **2.5% commission on saved energy costs** (**+€19.53/day** on **€781** daily savings, or **€6,516** on **€260,621** saved across the 2-year 5-building portfolio).
- **Human Control Above Safe Limits**: Every building sets an **Autonomous AI Trade Limit** (default **€120 per trade**). Routine profitable buy/sell orders inside the limit are **auto-approved** or **auto-rejected** by AI; higher-value trades above the limit pause as **Pending** for the **Facility Manager** to approve or reject in one click.
- **Privacy & Tenant Isolation by Design (GDPR)**: The HQ view never sees individual EV IDs or driver schedules, and every Facility Manager dashboard is strictly isolated to its own building and own-building ESG reports.

---

## Two Experiences in One Demo

| View                      | Route                                          | Audience                    | What It Controls                                                                                                                                                                                                      |
| :------------------------ | :--------------------------------------------- | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HQ View**               | `/` (`/?view=details`, `/switchboard`, `/map`) | Marketplace / City Operator | City-wide energy, saved costs, **2.5% commission**, feeder health, AI trade ledger, master switchboard, 3D city map, and 1-click drill-down into any company dashboard.                                               |
| **Facility Manager View** | `/sites/:siteId`                               | Individual Building Manager | Isolated single-building telemetry, **€25–€500** autonomous trade limit slider, over-limit trade approvals, interactive 3D building + EV hover stats, sticky action timeline, and single-building **Export ESG** CSV. |

---

## Screen-by-Screen Feature Walkthrough

### 1. HQ Master Analytics (`/`)

The landing screen gives operators an immediate city-wide snapshot across all **5 Grenoble buildings** (`AlpTech Innovation HQ`, `Isère R&D Software Lab`, `Dauphiné Cloud & Data Ops`, `Vercors Engineering Hub`, and `Chartreuse Campus Annex`).

- **4 Clickable City KPI Cards**: Show **Total Energy**, **Customer Value**, **Platform Commission (2.5% of Saved)**, and **Grid Feeder & Incidents**—synced to the selected timeframe (`1D | 1W | 1M | 1Y | MAX`). Clicking any card jumps straight into the matching section inside **Detailed Stats**.
- **Portfolio Performance Chart**: Tracks **Generated**, **Saved**, **Sold**, **Money (€)** (including live 2.5% commission tooltips), and **Incidents** across `1D` through `2 Years (MAX)`.
- **Virtual Energy Marketplace Pulse**: Displays active autonomous buildings (**5 / 5**), counts of **Auto-Approved**, **Auto-Rejected**, and **Pending Manager Approval** orders, plus total **2.5% Commission**.
- **Connected Company Dashboards**: Five executive cards showing live kW draw, rooftop export, trade limit, 2.5% fee earned, pending badges, and an **Open Dashboard →** button to inspect any building's Facility Manager view.
- **Generate Report**: Exports a GDPR-anonymised portfolio CSV including the 24-month series, per-building breakdown, **2.5% platform commission**, and exchange ledger.

![HQ Master Analytics](./demo-guide-assets/hq-master-analytics.png)

---

### 2. HQ Detailed Stats (`/?view=details`)

Opened from the top tab switcher or by clicking any KPI card on **Master Analytics**.

- **By-Building Breakdown Table**: Reconciles **Limit (€)**, **Generated**, **Saved**, **Sold**, **Net Value**, and **2.5% Fee** for each building so the **Portfolio Total** row matches the Master Analytics KPIs identically across every timeframe (`1D`–`MAX`).
- **Virtual Energy Marketplace Ledger**: Live order book showing timestamp, building, **Sold to / Bought from** direction, counterparty, **kWh**, **€/kWh**, total **€ Amount**, AI decision (`AUTO_APPROVED`, `AUTO_REJECTED`, `PENDING`, `APPROVED`, `REJECTED`), deciding actor, and plain-English reason—with instant filter pills (`All | Sold | Bought | Auto-Approved | Auto-Rejected | Pending`).
- **AI Governance & Substation Headroom**: Summarizes autonomous approval rate, customer savings base, commission revenue run-rate, avoided CO₂, and live substation capacity.

![HQ Detailed Stats & Marketplace Ledger](./demo-guide-assets/hq-detailed-stats.png)

---

### 3. Grid Switchboard (`/switchboard`)

Master control room for live power, AI routing, and trading limits across the neighborhood:

- **Neighborhood Feeder & Global Switches**: Monitor live **1,416 / 1,650 kW** feeder load and **+77 kW Sold** export indicator, toggle **Data Server** standby/live streaming, or toggle global **Auto Routing Agents**.
- **Per-Building Circuit Cards**: Each building includes independent switches for **Building Power**, **AI Load Shifting**, and **Sell Surplus to Grid**, paired with inline data-driven **Agentic Suggestions** and 1-click **Approve** actions.
- **Autonomous Trade Limit Steppers**: Adjust any building's limit directly (`−€20` / `+€20`) and monitor live **AUTO** vs. **PENDING** badges or jump straight to that company's dashboard.
- **Baseline Reset & Run Agent Cycle**: Trigger a live multi-agent optimization pass or reset the room to uncoordinated baseline to demonstrate "before vs. after" in seconds.
- **Sticky Grid Activity Rail**: Real-time audit & agent dispatch timeline always visible on the right.

![Grid Switchboard Master Control](./demo-guide-assets/switchboard-marketplace.png)

---

### 4. Interactive 3D City Map & Solar Park (`/map`)

Full-viewport 3D digital twin of the Grenoble valley showing live energy movement in real time:

- **Bidirectional Power Flow Animation**: Glowing **green** pulses trace incoming grid/solar supply along city streets into each campus; glowing **cyan-emerald** pulses flow outward from buildings and rooftop arrays when **Selling to Grid** is active.
- **Free Navigation**: Apple Maps-style **Pan / Orbit** toggle, scroll zoom to cursor, `WASD` / Arrow flight keys, `+ / − / Compass` controls, camera presets (`Valley | Alps & Solar Farm | Focus | Relays | Top`), and **Realistic / Blueprint** view modes.
- **Building Inspector Drawer**: Click any building to inspect live kW load, EV bays, rooftop solar, toggle power/export directly, or open that building's Facility Manager view inside the same tab.
- **Ground-Mounted Grenoble Solar Park**: A 100-table utility PV compound (`y = 0`) connected via ground collector buses into the MV relay substation, framed by the surrounding Chartreuse, Belledonne, Vercors, and Oisans Alps.

![3D City Overview with Live Supply & Export Flows](./demo-guide-assets/map-city-overview.png)

![Grenoble Ground Solar Park & Edge Alps](./demo-guide-assets/map-solar-park.png)

---

### 5. Facility Manager Dashboard (`/sites/:siteId`)

Strict single-building workspace designed for an individual company or facility manager:

- **Tenant & Navigation Isolation**: Hides other buildings and HQ-wide menus—showing only the active building badge in the top bar plus a discreet **← HQ View** / **← Back to HQ** link for presenters.
- **Single-Building KPIs & Alerts**: Displays **Live Building Load**, **Energy Saved**, **Energy Monetisation (Bought vs. Sold)**, and **Solar Generation** synced to `1D`–`MAX`, plus instant overconsumption or L3 approval banners when action is needed.
- **AI Energy Marketplace & Approvals Card**:
  - **Autonomous AI Trade Limit Slider (`€25–€500`)**: Raising the limit automatically promotes qualifying pending trades below the new threshold; lowering it holds larger trades for manual review.
  - **Pending Manager Approval Queue**: One-click **Approve** or **Reject** on over-limit `BUY` / `SELL` blocks with full pricing (`€/kWh`), volume (`kWh`), counterparty, and reasoning.
  - **Recent Marketplace Decisions**: History of this building's **Auto-Approved**, **Auto-Rejected**, and manager-decided orders.
- **Energy Saved & Generated Chart + Daily Report & Next-Day Prediction**: Compares yesterday's actuals with tomorrow's AI forecast (peak kW, solar yield, savings, CO₂ avoided).
- **Sticky Right-Side Agentic Action Timeline**: Streams all AI notifications, auto-approvals, auto-rejections, pending over-limit approvals (with inline **Approve / Reject** buttons), and manager actions chronologically.
- **Export ESG**: Downloads a single-building CSRD / Scope 2 CSV containing only this building's emissions, renewable share, previous/next-day report, and `MARKETPLACE_TRADES_SUMMARY` (zero cross-building data).

![Facility Manager Dashboard & Action Timeline](./demo-guide-assets/facility-manager-marketplace.png)

---

### 6. Standalone 3D Building & Interactive EV Parking (`/sites/:siteId?tab=3d`)

Dedicated single-building 3D twin inside the **3D Building** tab of every Facility Manager dashboard (paired with **Floors & Terminals** and **Day-Ahead Schedule**):

- **4 Instant Cutaway Views**: Switch between **Full Building**, **Parking Cutaway**, **Floor P1**, and **Floor P2** with full-perimeter guardrails, safety bollards, and rooftop solar racks.
- **Hover on Any Parked EV**: Move the cursor over any car in the garage to see an instant live card showing:
  - Vehicle & Terminal ID (e.g., `EV-01 · T-01 (P1)`)
  - Color-coded charge status: **Charging** (green), **Stopped Charging** (amber), or **Completed Charging** (blue)
  - Live power bar (`kW / max kW`), battery progress (`SOC % → Target %`), departure time, and delivered kWh
  - **Solar Share %**, **Time Left (ETA)**, and **Est. Session Cost (€)**

![Standalone 3D Building & Parking Cutaway](./demo-guide-assets/facility-3d-building.png)

---

## 3-Minute Live Demo Flow

1. **Start at HQ Master Analytics (`/`)**: Point out **5 / 5 buildings active**, **1,416 / 1,650 kW** healthy feeder load, **Customer Value (€760,733)**, and **Platform Commission (€6,516 at 2.5% of saved costs)** across the 2-year horizon.
2. **Click Any KPI Card → Detailed Stats (`/?view=details`)**: Show how every building reconciles down to exact kWh, net EUR value, and **2.5% fee**, then filter the **Virtual Energy Marketplace Ledger** by `Auto-Approved`, `Auto-Rejected`, and `Pending`.
3. **Open 3D Map (`/map`)**: Orbit freely around Grenoble, show **cyan-emerald** export streams leaving active solar/V2G buildings and green feeder power arriving from the **Ground Solar Park** (`Alps & Solar Farm` preset).
4. **Open Switchboard (`/switchboard`)**: Demonstrate **Baseline Reset** vs. **Run Agent Cycle**, or tweak a building's **Autonomous Trade Limit** (`−€20` / `+€20`).
5. **Drill Into a Company Dashboard (`/sites/alptech-hq?from=hq`)**:
   - Switch to **3D Building → Parking Cutaway** and hover over parked EVs to show live charging/stopped/completed stats (`kW`, `Solar %`, `ETA`, `Cost €`).
   - Return to **Energy & Monetisation**, adjust the **€25–€500 Autonomous Limit** slider or click **Approve** on an over-limit trade in the **Action Timeline**, and click **Export ESG** to download the building-isolated CSRD CSV.

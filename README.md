# Grid-Sense — Grenoble IT Energy Manager

Minimalist multi-view workplace EV charging, campus energy analytics, and electricity routing platform set in a 5-campus Grenoble IT-sector neighborhood (`1,650 kW` MV substation feeder, `124` EVs, `157` bays), paired with an **Apple Maps Detailed City Experience (DCE)** 3D map and real-time synchronization over Cloudflare Durable Objects.

> **Classroom Simulation Notice:** All building profiles, rooftop PV generation, EV charging sessions, 2-year historical series, ESG carbon metrics, and financial figures in Grid-Sense are deterministic synthetic data built for academic and demonstration use—no real building, charger, or employee data is used.

---

## Application Views & Routes

Every view navigates cleanly **in the same tab** and shares state by room query parameter (e.g., `?room=gem-demo`) over WebSockets (`BroadcastChannel` + `localStorage` fallback when running offline).

- **`/` (and `/hq`) — Master Analytics & HQ View (`src/pages/HqPage.tsx`)**
  - Unified **`1D` | `1W` | `1M` | `1Y` | `MAX`** timeframe selector syncing the top KPI cards (**Total Energy**, **Total Financial Value**, **Total Incidents**), the interactive Performance Graph (**Energy**, **Money**, **Incidents**), and the **By-Building Energy & Value** breakdown (`MAX` = full 2-year all-time totals, with automatic `kWh` ↔ `MWh` unit scaling and no 3D map clutter).
  - Live **Energy Exchange Ledger** showing exact **Sold to / Bought from** counterparties and timestamps (`HH:MM`).
  - One-click **Generate Report** button exporting a GDPR-anonymised portfolio `.csv` report.
- **`/switchboard` — Grid Switchboard (`src/pages/LauncherPage.tsx`)**
  - Dedicated operational switchboard for the **Data Server**, **Auto Routing Agents**, and per-building **Building Power**, **AI Load Shifting**, and **Sell Surplus to Grid** toggles.
  - Every toggle displays an inline data-driven **Agentic Suggestion** (`Grid Routing Agent`, `Solar Arbitrage Agent`, `Guardian Agent`) with 1-click **Apply** actions when intervention or export revenue opportunity is detected.
  - Constantly visible right-hand **Grid Activity Timeline** streaming real-time agent proposals and operator actions.
- **`/sites/:siteId` — Facility Manager Console (`src/pages/SitePage.tsx`)**
  - Campus IDs: `alptech-hq`, `isere-rd`, `dauphine-cloud`, `vercors-control` (matched No-AI control campus), and `chartreuse-annex`.
  - Actionable **Overconsumption & Abnormal Power Usage Alerts** plus targeted L3 Human-in-the-Loop approval banners.
  - **Energy Saved & Generated Graph** with **`1D` | `1W` | `1M` | `1Y` | `MAX`** pills syncing KPI totals, **Monetisation** card (`€` bought vs `€` sold), and **Rooftop Energy Generation System** telemetry.
  - **Daily Report & Next-Day Prediction**: Side-by-side **Previous Day (Actual)** vs. **Next Day (AI Prediction)** briefing comparing peak load, energy saved, solar yield, Scope 2 emissions & CO₂ avoided, net value, and forecast advisory.
  - **Single-Building ESG Data Export (`Export ESG`)**: Downloads a CSRD / GHG Protocol Scope 2 `.csv` report strictly scoped to that facility's own data only (zero other-campus data).
  - **`3D Building` Tab (`FacilityBuilding3D.tsx`)**: Standalone 3D model of just that building (`Full Building` | `Parking Cutaway` | `Floor P1` | `Floor P2`) with hover tooltips on every parked EV showing live **`kW` usage**, SOC, and **Charging / Stopped Charging / Completed Charging** status.
  - **Individual Floor Power Stats** (Rooftop Solar Deck, Floors 1–3, Parking P1 & P2), interactive **Parking Charging Terminal Grid (`P1` / `P2`)**, and a persistent right-side **Agentic Action Timeline**.
- **`/map` — 3D Grenoble Spatial Map (`src/pages/Map3DPage.tsx`)**
  - **Same-Tab In-App Map**: Loads inside the same website with direct **Analytics** (`/`) and **Switchboard** (`/switchboard`) HUD links and same-tab **Open Building Dashboard** navigation.
  - **Apple Maps DCE Cartography**: Sculpted Chartreuse, Belledonne, and Vercors alpine massifs (`AlpineMountains.tsx`), 18 European district context buildings (`ContextBuildings.tsx`), Isère River canal & bridges, roundabout, crosswalks, animated Grenoble Tram B, and instanced botanical trees (`GrenobleUrbanDetails.tsx`).
  - **2-Floor Parked EV Podiums & Solar**: Bottom two open parking levels with 3D EVs, rooftop PV panels (`BuildingMesh.tsx`), and the **10-terrace Chartreuse Mountain Solar Farm** (`~106` instanced PV tables + hillside green collector conduits in `MountainSolarFarm.tsx`).
  - **Road-Following Bidirectional Conduits & Free 3D Navigation**: Orthogonal road-aligned power paths with **glowing green neon supply blobs**, **cyan-emerald reverse grid-export blobs**, `Pan / Orbit` toggle, `WASD` / Arrow flight, and `+` / `−` / Compass controls.

---

## Agentic Routing, Sell-to-Grid & Privacy Architecture

- **Three Coordinating Agents** (`src/engine/`):
  - **Grid Routing Agent**: Shifts flexible EV charging across campuses to keep individual sites and the `1,650 kW` MV feeder under cap.
  - **Solar Arbitrage Agent**: Moves flexible charging load into midday solar windows and recommends surplus grid export.
  - **Guardian Agent (L3 HITL)**: Flags overconsumption, unexpected building spikes, or infeasible reroutes for manager approval.
- **GDPR & Single-Tenant ESG Isolation**: Per-vehicle charging allocations (`allocKw`), session logs, and `EV-XX` identifiers stay strictly inside `/sites/:siteId`, and each facility's ESG CSV export contains strictly its own building data. HQ views (`/`, `/hq`, `/switchboard`, `/map`), HQ CSV reports, and `/api/hq/*` endpoints expose anonymized building aggregates only.

---

## Tech Stack & Project Layout

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, Recharts (`^2.15.4`), Lucide React
- **3D Visualization**: Three.js, `@react-three/fiber`, `@react-three/drei`
- **Backend / Realtime**: Cloudflare Workers + SQLite Durable Objects (`NeighborhoodRoom` in `worker/`)

```text
├── index.html                  # App entry + typography (Plus Jakarta Sans, IBM Plex Mono)
├── wrangler.jsonc              # Cloudflare Worker + ASSETS + SQLite Durable Object config
├── standalone.html             # Zero-server single-file offline presentation backup
├── scripts/verify-engine.ts    # 21 deterministic engine, analytics, ESG & GDPR checks
├── worker/                     # Cloudflare Worker router & NeighborhoodRoom Durable Object
└── src/
    ├── engine/                 # Simulation, profiles, optimizer, state machine & analytics.ts
    ├── sync/                   # WebSocket + BroadcastChannel room synchronization hooks
    ├── scene3d/                # GrenobleNeighborhood, BuildingMesh, FacilityBuilding3D, MountainSolarFarm,
    │                           # AlpineMountains, SubstationConduits, GrenobleUrbanDetails, ContextBuildings, textures
    ├── components/             # AppShell, ForecastChart, Pilot30DayChart, DemoGuideDrawer
    └── pages/                  # HqPage (/ & /hq), LauncherPage (/switchboard), SitePage (/sites/:id), Map3DPage (/map)
```

---

## Local Development

```bash
npm install
npm run dev
```

Verification commands:

```bash
# Run all 21 deterministic engine, analytics, ESG isolation & GDPR checks
npm run test:engine

# Type-check and build both Cloudflare Worker SSR + client bundles
npm run build
```

---

## Deploying to Cloudflare Workers

Configured in `wrangler.jsonc` (`name: "grid-sense-grenoble"`) using SQLite-backed Durable Objects (`new_sqlite_classes: ["NeighborhoodRoom"]`), compatible with the **Cloudflare Workers Free plan**.

1. Authenticate with Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Build and deploy:
   ```bash
   npm run deploy
   ```
3. Open your live deployment with a shared room name (e.g., `?room=gem-live`):
   - `https://grid-sense-grenoble.<your-subdomain>.workers.dev/?room=gem-live`
   - `https://grid-sense-grenoble.<your-subdomain>.workers.dev/switchboard?room=gem-live`
   - `https://grid-sense-grenoble.<your-subdomain>.workers.dev/sites/alptech-hq?room=gem-live`
   - `https://grid-sense-grenoble.<your-subdomain>.workers.dev/map?room=gem-live&mode=realistic`

import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import type { CarChargeState, ParkingTerminal, SiteConfig } from '../engine';
import {
  getConcretePlazaTexture,
  getCurtainWallTexture,
  getParkingDeckTexture,
  getRoofMembraneTexture,
  getSolarPanelTexture,
} from './textures';
import type { CurtainWallStyle } from './textures';

export type FacilityViewMode = 'full' | 'cutaway' | 'p1' | 'p2';

export interface FacilityBuilding3DProps {
  site: SiteConfig;
  terminals: ParkingTerminal[];
  solarKw: number;
  online: boolean;
  selectedTerminalId?: string | null;
  onSelectTerminal?: (terminalId: string) => void;
}

class Local3DBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

const CAR_PAINTS = ['#f8fafc', '#cbd5e1', '#475569', '#1e3a5f', '#0f766e', '#64748b'];

const PODIUM_H = 4.6;
const DECK_1_Y = 0.12;
const DECK_2_Y = 2.35;

function curtainStyle(id: SiteConfig['id']): CurtainWallStyle {
  if (id === 'isere-rd' || id === 'vercors-control') return 'limestone';
  if (id === 'dauphine-cloud') return 'dark';
  return 'glass';
}

/**
 * UV-scaled box facade geometry (matching BuildingMesh.tsx): side faces tile
 * the curtain wall by real-world dimensions while top/bottom faces stay 1:1
 * for the roof membrane material.
 */
function buildFacadeBoxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const scaleFace = (faceIndex: number, sx: number, sy: number) => {
    const start = faceIndex * 4;
    for (let v = start; v < start + 4; v++) {
      uv.setXY(v, uv.getX(v) * sx, uv.getY(v) * sy);
    }
  };
  scaleFace(0, Math.max(0.5, d / 8), Math.max(0.5, h / 10));
  scaleFace(1, Math.max(0.5, d / 8), Math.max(0.5, h / 10));
  scaleFace(4, Math.max(0.5, w / 8), Math.max(0.5, h / 10));
  scaleFace(5, Math.max(0.5, w / 8), Math.max(0.5, h / 10));
  uv.needsUpdate = true;
  return geo;
}

function chargeVisual(state: CarChargeState): {
  hex: string;
  glow: string;
  label: string;
  pillBg: string;
  pillText: string;
} {
  if (state === 'charging') {
    return {
      hex: '#10b981',
      glow: '#00ff88',
      label: 'Charging',
      pillBg: '#ecfdf5',
      pillText: '#047857',
    };
  }
  if (state === 'completed') {
    return {
      hex: '#0ea5e9',
      glow: '#38bdf8',
      label: 'Completed Charging',
      pillBg: '#f0f9ff',
      pillText: '#0369a1',
    };
  }
  if (state === 'stopped') {
    return {
      hex: '#f59e0b',
      glow: '#fbbf24',
      label: 'Stopped Charging',
      pillBg: '#fffbeb',
      pillText: '#b45309',
    };
  }
  return {
    hex: '#94a3b8',
    glow: '#cbd5e1',
    label: 'Idle Bay',
    pillBg: '#f1f5f9',
    pillText: '#475569',
  };
}

interface PlacedBay {
  terminal: ParkingTerminal;
  x: number;
  y: number;
  z: number;
  rotY: number;
  paint: string;
  bayIndexSeed: number;
}

/** Interactive 3D parked EV driven by one clean invisible hit-volume. */
function InteractiveParkedEv({
  bay,
  hovered,
  selected,
  onHoverEnter,
  onHoverLeave,
  onSelect,
}: {
  bay: PlacedBay;
  hovered: boolean;
  selected: boolean;
  onHoverEnter: (id: string) => void;
  onHoverLeave: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const { terminal, x, y, z, rotY, paint } = bay;
  const vis = chargeVisual(terminal.chargeState);
  const pulseRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const m = pulseRef.current;
    if (!m) return;
    if (terminal.chargeState === 'charging') {
      const s = 1 + 0.08 * Math.sin(state.clock.elapsedTime * 4.5 + bay.bayIndexSeed);
      m.scale.set(s, 1, s);
    } else {
      m.scale.set(1, 1, 1);
    }
  });

  const isOccupied = terminal.vehicleId !== null && terminal.chargeState !== 'idle';

  return (
    <group position={[x, y, z]} rotation={[0, rotY, 0]}>
      {/* Single clean invisible hit-volume covering the whole bay */}
      <mesh
        position={[0, 0.48, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverEnter(terminal.terminalId);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverLeave(terminal.terminalId);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(terminal.terminalId);
        }}
      >
        <boxGeometry args={[1.45, 1.05, 2.45]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Painted parking stall outline & status glow pad */}
      <mesh ref={pulseRef} position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.45, 2.5]} />
        <meshBasicMaterial
          color={hovered || selected ? '#111827' : isOccupied ? vis.hex : '#cbd5e1'}
          transparent
          opacity={hovered || selected ? 0.28 : isOccupied ? 0.2 : 0.14}
          depthWrite={false}
        />
      </mesh>

      {/* Wallbox charging pedestal at back of bay */}
      <group position={[0, 0, -1.12]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[0.24, 0.84, 0.16]} />
          <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.4} />
        </mesh>
        {/* Charge status beacon sphere */}
        <mesh position={[0, 0.885, 0]}>
          <sphereGeometry args={[0.075, 18, 14]} />
          <meshBasicMaterial color={isOccupied ? vis.glow : '#94a3b8'} toneMapped={false} />
        </mesh>
      </group>

      {/* Sculpted 3D EV when bay is occupied */}
      {isOccupied ? (
        <group>
          {/* Contact shadow */}
          <mesh position={[0, 0.02, 0.05]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[1.16, 2.1]} />
            <meshBasicMaterial color="#0f172a" transparent opacity={0.22} depthWrite={false} />
          </mesh>
          {/* Lower chassis */}
          <mesh position={[0, 0.32, 0.05]} castShadow receiveShadow>
            <boxGeometry args={[1.02, 0.34, 1.96]} />
            <meshStandardMaterial
              color={paint}
              roughness={0.24}
              metalness={0.45}
              emissive={hovered || selected ? vis.hex : '#000000'}
              emissiveIntensity={hovered ? 0.24 : selected ? 0.14 : 0}
            />
          </mesh>
          {/* Tinted glass cabin */}
          <mesh position={[0, 0.58, 0.02]} castShadow>
            <boxGeometry args={[0.86, 0.26, 1.08]} />
            <meshStandardMaterial color="#1e293b" roughness={0.14} metalness={0.78} />
          </mesh>
          {/* Status roof beacon bar (green=charging, amber=stopped, blue=completed) */}
          <mesh position={[0, 0.73, 0.02]}>
            <boxGeometry args={[0.52, 0.06, 0.22]} />
            <meshBasicMaterial color={vis.glow} toneMapped={false} />
          </mesh>
          {/* Front charge status nose bar */}
          <mesh position={[0, 0.34, 1.04]}>
            <boxGeometry args={[0.62, 0.07, 0.04]} />
            <meshBasicMaterial color={vis.glow} toneMapped={false} />
          </mesh>
          {/* 4 wheels */}
          {[
            [-0.5, 0.16, -0.58],
            [0.5, 0.16, -0.58],
            [-0.5, 0.16, 0.64],
            [0.5, 0.16, 0.64],
          ].map(([wx, wy, wz], wi) => (
            <mesh key={wi} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.16, 0.16, 0.11, 18]} />
              <meshStandardMaterial color="#111827" roughness={0.85} />
            </mesh>
          ))}
        </group>
      ) : null}
    </group>
  );
}

/** Rich telemetry content rendered inside the clamped DOM hover overlay. */
function HoverTooltipContent({ terminal }: { terminal: ParkingTerminal }) {
  const vis = chargeVisual(terminal.chargeState);
  const isOccupied = terminal.vehicleId !== null && terminal.chargeState !== 'idle';
  const powerPct = Math.min(100, Math.round((terminal.currentKw / Math.max(1, terminal.maxKw)) * 100));

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-xs font-bold text-[#111827]">
          {terminal.vehicleId ?? terminal.terminalId}{' '}
          <span className="font-normal text-[#6b7280]">
            · {terminal.terminalId} ({terminal.floor})
          </span>
        </div>
        {terminal.isUrgent ? (
          <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-red-600">
            Urgent
          </span>
        ) : null}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
          style={{ backgroundColor: vis.pillBg, color: vis.pillText }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: vis.hex }}
          />
          {vis.label}
        </span>
        <span className="font-mono text-sm font-bold tabular-nums text-[#111827]">
          {terminal.currentKw.toFixed(1)}
          <span className="ml-0.5 text-[10.5px] font-normal text-[#6b7280]">
            / {terminal.maxKw} kW
          </span>
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(isOccupied ? 4 : 0, powerPct)}%`, backgroundColor: vis.hex }}
        />
      </div>

      {isOccupied ? (
        <div className="mt-2 space-y-1 text-[11px] text-[#4b5563]">
          <div className="flex items-center justify-between font-mono tabular-nums">
            <span>
              SOC {terminal.socPct ?? '—'}% → {terminal.targetSocPct ?? '—'}%
            </span>
            <span>Dep {terminal.departure ?? '—'}</span>
          </div>
          <div className="flex items-center justify-between font-mono text-[10.5px] text-[#6b7280] tabular-nums">
            <span>
              Delivered {terminal.deliveredKwh.toFixed(1)} / {terminal.needKwh.toFixed(1)} kWh
            </span>
          </div>
          {/* Live session mini-grid: solar share, ETA & net cost */}
          <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[10px]">
            <div>
              <div className="text-[#6b7280]">Solar</div>
              <div className="font-mono font-semibold text-[#111827]">
                {terminal.solarSharePct}%
              </div>
            </div>
            <div>
              <div className="text-[#6b7280]">ETA</div>
              <div className="font-mono font-semibold text-[#111827]">
                {terminal.chargeState === 'completed'
                  ? 'Done'
                  : terminal.estMinutesLeft > 0
                    ? `${terminal.estMinutesLeft}m`
                    : 'Queued'}
              </div>
            </div>
            <div>
              <div className="text-[#6b7280]">Cost</div>
              <div className="font-mono font-semibold text-[#111827]">
                €{terminal.estSessionCostEur.toFixed(2)}
              </div>
            </div>
          </div>
          {terminal.explanation ? (
            <p className="border-t border-slate-100 pt-1.5 text-[10.5px] leading-snug text-[#6b7280]">
              {terminal.explanation}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-[#6b7280]">
          Open terminal · 0.0 kW · Ready for plug-in
        </p>
      )}
    </>
  );
}

interface PlacedBayWithSeed extends PlacedBay {
  bayIndexSeed: number;
}

function CameraPresetMover({ viewMode }: { viewMode: FacilityViewMode }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as {
    target: THREE.Vector3;
    update?: () => void;
  } | null;
  const goalRef = useRef<{ pos: THREE.Vector3; tgt: THREE.Vector3 } | null>(null);

  useEffect(() => {
    if (viewMode === 'full') {
      goalRef.current = { pos: new THREE.Vector3(17, 13, 19), tgt: new THREE.Vector3(0, 4.5, 0) };
    } else if (viewMode === 'cutaway') {
      goalRef.current = { pos: new THREE.Vector3(14, 12.5, 16), tgt: new THREE.Vector3(0, 1.8, 0) };
    } else if (viewMode === 'p1') {
      goalRef.current = { pos: new THREE.Vector3(0.5, 16, 13), tgt: new THREE.Vector3(0, 0.4, 0) };
    } else {
      goalRef.current = { pos: new THREE.Vector3(0.5, 17, 13), tgt: new THREE.Vector3(0, 2.5, 0) };
    }
  }, [viewMode]);

  useEffect(() => {
    const cancel = () => {
      goalRef.current = null;
    };
    window.addEventListener('pointerdown', cancel, { passive: true });
    window.addEventListener('wheel', cancel, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', cancel);
      window.removeEventListener('wheel', cancel);
    };
  }, []);

  useFrame((_, delta) => {
    if (!goalRef.current || !controls) return;
    const k = 1 - Math.exp(-delta * 4.5);
    camera.position.lerp(goalRef.current.pos, k);
    controls.target.lerp(goalRef.current.tgt, k);
    controls.update?.();
    if (
      camera.position.distanceTo(goalRef.current.pos) < 0.15 &&
      controls.target.distanceTo(goalRef.current.tgt) < 0.1
    ) {
      goalRef.current = null;
    }
  });

  return null;
}

/**
 * Projects the hovered bay's 3D anchor onto the clamped DOM overlay card
 * every frame. The card itself lives outside the Canvas (a sibling of the
 * 460px viewport), so it can never be clipped by the WebGL container and
 * never steals pointer events from the parked-EV hit-volumes.
 */
function CarTooltipProjector({
  target,
  overlayRef,
}: {
  target: [number, number, number] | null;
  overlayRef: { current: HTMLDivElement | null };
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const vecRef = useRef(new THREE.Vector3());

  useFrame(() => {
    const el = overlayRef.current;
    if (!el) return;
    if (!target) {
      el.style.opacity = '0';
      return;
    }
    const [tx, ty, tz] = target;
    const vec = vecRef.current.set(tx, ty, tz).project(camera);
    // Behind the camera: hide the overlay until the anchor re-enters view.
    if (vec.z > 1) {
      el.style.opacity = '0';
      return;
    }
    const px = (vec.x * 0.5 + 0.5) * size.width;
    const py = (-vec.y * 0.5 + 0.5) * size.height;
    const tipW = el.offsetWidth || 248;
    const tipH = el.offsetHeight || 170;
    // Clamp horizontally inside the viewport with a 12px safety margin.
    const cx = Math.max(12, Math.min(size.width - tipW - 12, px - tipW / 2));
    // Prefer above the car, flip below when clipped, then clamp vertically.
    let cy = py - tipH - 14;
    if (cy < 12) cy = py + 18;
    cy = Math.max(12, Math.min(size.height - tipH - 12, cy));
    el.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
    el.style.opacity = '1';
  });

  return null;
}

/** One guarded edge of a parking deck perimeter. */
interface DeckEdge {
  axis: 'x' | 'z';
  line: number;
  from: number;
  to: number;
  inward: 1 | -1;
}

/**
 * Guarded perimeter edges of the studio podium. North/South edges run the
 * full deck width; East/West edges fit strictly between them. Floor P1 splits
 * its front/south edge into two wings around a clean 3.2m vehicle entry gap.
 */
function deckGuardEdges(w: number, d: number, floor: 1 | 2): DeckEdge[] {
  const nx = -w / 2 + 0.12;
  const px = w / 2 - 0.12;
  const nz = -d / 2 + 0.12;
  const pz = d / 2 - 0.12;
  const sideFrom = -d / 2 + 0.22;
  const sideTo = d / 2 - 0.22;
  const edges: DeckEdge[] = [
    { axis: 'x', line: nz, from: nx, to: px, inward: 1 },
    { axis: 'z', line: nx, from: sideFrom, to: sideTo, inward: 1 },
    { axis: 'z', line: px, from: sideFrom, to: sideTo, inward: -1 },
  ];
  if (floor === 2) {
    edges.push({ axis: 'x', line: pz, from: nx, to: px, inward: -1 });
  } else {
    edges.push(
      { axis: 'x', line: pz, from: nx, to: -1.6, inward: -1 },
      { axis: 'x', line: pz, from: 1.6, to: px, inward: -1 },
    );
  }
  return edges;
}

/**
 * Complete 4-sided architectural parking guardrail: low concrete curb,
 * baluster stanchion posts every ~1.5m anchored up to the rails, brushed
 * aluminum top handrail + mid-rail, optional tinted safety-glass balustrade
 * panels, and twin safety bollards flanking the P1 vehicle entry gap.
 */
function DeckGuardrail({
  w,
  d,
  floor,
  slabTop,
  glass,
}: {
  w: number;
  d: number;
  floor: 1 | 2;
  slabTop: number;
  glass: boolean;
}) {
  const edges = deckGuardEdges(w, d, floor);

  return (
    <group>
      {edges.map((edge, ei) => {
        const len = edge.to - edge.from;
        const mid = (edge.from + edge.to) / 2;
        const isX = edge.axis === 'x';

        const curbSize: [number, number, number] = isX ? [len, 0.14, 0.12] : [0.12, 0.14, len];
        const curbPos: [number, number, number] = isX
          ? [mid, slabTop + 0.07, edge.line]
          : [edge.line, slabTop + 0.07, mid];
        const topSize: [number, number, number] = isX
          ? [len, 0.055, 0.055]
          : [0.055, 0.055, len];
        const topPos: [number, number, number] = isX
          ? [mid, slabTop + 0.54, edge.line]
          : [edge.line, slabTop + 0.54, mid];
        const midRailSize: [number, number, number] = isX
          ? [len, 0.035, 0.035]
          : [0.035, 0.035, len];
        const midRailPos: [number, number, number] = isX
          ? [mid, slabTop + 0.31, edge.line]
          : [edge.line, slabTop + 0.31, mid];
        const glassSize: [number, number, number] = isX ? [len, 0.4, 0.02] : [0.02, 0.4, len];
        const glassPos: [number, number, number] = isX
          ? [mid, slabTop + 0.34, edge.line + 0.02 * edge.inward]
          : [edge.line + 0.02 * edge.inward, slabTop + 0.34, mid];

        const postCount = Math.max(2, Math.ceil(len / 1.5) + 1);
        const posts = Array.from({ length: postCount }, (_, pi) => {
          const t = edge.from + (len / (postCount - 1)) * pi;
          return isX
            ? ([t, slabTop + 0.27, edge.line] as [number, number, number])
            : ([edge.line, slabTop + 0.27, t] as [number, number, number]);
        });

        return (
          <group key={ei}>
            {/* Low perimeter concrete wheel curb / kickplate */}
            <mesh position={curbPos} castShadow receiveShadow>
              <boxGeometry args={curbSize} />
              <meshStandardMaterial color="#e4e6e3" roughness={0.8} metalness={0.05} />
            </mesh>

            {/* Baluster stanchion posts anchored from the curb to the top rail */}
            {posts.map((pos, pi) => (
              <mesh key={pi} position={pos} castShadow>
                <boxGeometry args={[0.045, 0.54, 0.045]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
              </mesh>
            ))}

            {/* Brushed-aluminum top handrail + mid-rail */}
            <mesh position={topPos} castShadow>
              <boxGeometry args={topSize} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={midRailPos} castShadow>
              <boxGeometry args={midRailSize} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
            </mesh>

            {/* Translucent safety-glass balustrade panels (P2) — never
                intercept raycasts over the parked-EV hit-volumes */}
            {glass ? (
              <mesh position={glassPos} raycast={() => null}>
                <boxGeometry args={glassSize} />
                <meshStandardMaterial
                  color="#cbd5e1"
                  transparent
                  opacity={0.22}
                  roughness={0.15}
                  metalness={0.1}
                  depthWrite={false}
                />
              </mesh>
            ) : null}
          </group>
        );
      })}

      {/* Twin safety bollards flanking the P1 front vehicle entry gap */}
      {floor === 1 &&
        [-1.9, 1.9].map((bx, bi) => (
          <group key={bi} position={[bx, 0, d / 2 - 0.12]}>
            <mesh position={[0, slabTop + 0.33, 0]} castShadow>
              <cylinderGeometry args={[0.07, 0.07, 0.66, 12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.3} />
            </mesh>
            <mesh position={[0, slabTop + 0.56, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.08, 12]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.5} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

function SingleBuildingScene({
  site,
  terminals,
  solarKw,
  online,
  viewMode,
  selectedTerminalId,
  onSelectTerminal,
  hoveredId,
  onHoverEnter,
  onHoverLeave,
  onClearHover,
  tooltipRef,
}: FacilityBuilding3DProps & {
  viewMode: FacilityViewMode;
  hoveredId: string | null;
  onHoverEnter: (id: string) => void;
  onHoverLeave: (id: string) => void;
  onClearHover: () => void;
  tooltipRef: { current: HTMLDivElement | null };
}) {
  const wallTex = useMemo(
    () => getCurtainWallTexture(curtainStyle(site.id), online),
    [site.id, online],
  );
  const roofTex = useMemo(() => getRoofMembraneTexture(), []);
  const plazaTex = useMemo(() => getConcretePlazaTexture(), []);
  const solarTex = useMemo(() => getSolarPanelTexture(), []);
  const deckTex = useMemo(() => getParkingDeckTexture(), []);

  // Size the parking podium cleanly to hold all bays on P1 & P2 with generous aisle spacing.
  const p1Terms = useMemo(() => terminals.filter((t) => t.floor === 'P1'), [terminals]);
  const p2Terms = useMemo(() => terminals.filter((t) => t.floor === 'P2'), [terminals]);
  const maxPerFloor = Math.max(p1Terms.length, p2Terms.length, 8);
  const colsPerRow = Math.max(5, Math.ceil(maxPerFloor / 2));
  const podiumW = Math.max(12, colsPerRow * 1.9 + 2.4);
  const podiumD = 10.6;
  const upperH = Math.max(6.2, site.layout.h * 0.72);
  const upperW = podiumW - 0.4;
  const upperD = podiumD - 0.5;
  const roofTop = 0.24 + upperH + 0.12;

  const facadeGeo = useMemo(
    () => buildFacadeBoxGeometry(upperW, upperH, upperD),
    [upperW, upperH, upperD],
  );
  const wallMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.32, metalness: 0.18 }),
    [],
  );
  const roofMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.85, metalness: 0.04 }),
    [],
  );
  useEffect(() => {
    wallMat.map = wallTex;
    wallMat.needsUpdate = true;
  }, [wallMat, wallTex]);
  useEffect(() => {
    roofMat.map = roofTex;
    roofMat.needsUpdate = true;
  }, [roofMat, roofTex]);
  useEffect(
    () => () => {
      facadeGeo.dispose();
      wallMat.dispose();
      roofMat.dispose();
    },
    [facadeGeo, wallMat, roofMat],
  );
  const facadeMaterials = useMemo(
    () => [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat],
    [wallMat, roofMat],
  );

  const placedBays = useMemo<PlacedBayWithSeed[]>(() => {
    const out: PlacedBayWithSeed[] = [];
    const layoutFloor = (list: ParkingTerminal[], floorY: number) => {
      const topCount = Math.ceil(list.length / 2);
      const botCount = list.length - topCount;
      const xSpan = podiumW - 3.0;
      list.forEach((term, idx) => {
        const isTop = idx < topCount;
        const rowIdx = isTop ? idx : idx - topCount;
        const rowCount = isTop ? topCount : botCount;
        const t = rowCount > 1 ? rowIdx / (rowCount - 1) : 0.5;
        const bx = -xSpan / 2 + t * xSpan;
        const bz = isTop ? -podiumD * 0.31 : podiumD * 0.31;
        out.push({
          terminal: term,
          x: bx,
          y: floorY,
          z: bz,
          rotY: isTop ? 0 : Math.PI,
          paint: CAR_PAINTS[(term.bayIndex + site.seed) % CAR_PAINTS.length],
          bayIndexSeed: term.bayIndex * 0.7,
        });
      });
    };
    layoutFloor(p1Terms, DECK_1_Y + 0.08);
    layoutFloor(p2Terms, DECK_2_Y + 0.08);
    return out;
  }, [p1Terms, p2Terms, podiumW, podiumD, site.seed]);

  const showP1 = viewMode !== 'p2';
  const showP2 = viewMode !== 'p1';
  const showUpperSolid = viewMode === 'full';
  const showUpperGhost = viewMode === 'cutaway';

  // The hovered bay (only when its floor is actually visible) anchors the
  // clamped DOM overlay card via the projector below.
  const hoveredBay =
    placedBays.find(
      (b) =>
        b.terminal.terminalId === hoveredId &&
        (b.terminal.floor === 'P1' ? showP1 : showP2),
    ) ?? null;

  const solarGlow = online ? Math.min(0.28, Math.max(0.05, solarKw / 180)) : 0;

  return (
    <>
      <color attach="background" args={['#eef1f5']} />
      <Environment resolution={512} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#f0f7ff"
          scale={[60, 60, 1]}
          position={[0, 35, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={2.0}
          color="#fffbeb"
          scale={[20, 20, 1]}
          position={[22, 24, 24]}
          target={[0, 0, 0]}
        />
      </Environment>

      <hemisphereLight args={['#eef6ff', '#d6dad4', 1.1]} />
      <directionalLight
        position={[18, 28, 16]}
        intensity={1.55}
        color="#fffdf8"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-normalBias={0.025}
        shadow-bias={-0.0002}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />

      {/* Minimalist studio plinth */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#e8ece9" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[podiumW + 3.2, 0.08, podiumD + 3.2]} />
        <meshStandardMaterial map={plazaTex} roughness={0.86} />
      </mesh>

      {/* Floor P1 Deck */}
      {showP1 ? (
        <group>
          <mesh position={[0, DECK_1_Y, 0]} receiveShadow>
            <boxGeometry args={[podiumW, 0.16, podiumD]} />
            <meshStandardMaterial map={deckTex} roughness={0.82} metalness={0.04} />
          </mesh>
          {/* Center driving lane line on P1 */}
          <mesh position={[0, DECK_1_Y + 0.09, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[podiumW - 1.6, 0.08]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
          </mesh>
          {/* Compact concrete wheel-stop bumpers per P1 bay */}
          {placedBays
            .filter((b) => b.terminal.floor === 'P1')
            .map((bay) => (
              <mesh
                key={`p1-stop-${bay.terminal.terminalId}`}
                position={[bay.x, bay.y + 0.045, bay.z + (bay.rotY === 0 ? 1.3 : -1.3)]}
                castShadow
              >
                <boxGeometry args={[0.9, 0.09, 0.14]} />
                <meshStandardMaterial color="#e8eaed" roughness={0.85} metalness={0.03} />
              </mesh>
            ))}
          {/* Complete 4-sided guardrail with 3.2m front entry gap + bollards */}
          <DeckGuardrail
            w={podiumW}
            d={podiumD}
            floor={1}
            slabTop={DECK_1_Y + 0.08}
            glass={false}
          />
        </group>
      ) : null}

      {/* Floor P2 Deck */}
      {showP2 ? (
        <group>
          <mesh position={[0, DECK_2_Y, 0]} castShadow receiveShadow>
            <boxGeometry args={[podiumW, 0.16, podiumD]} />
            <meshStandardMaterial map={deckTex} roughness={0.82} metalness={0.04} />
          </mesh>
          <mesh position={[0, DECK_2_Y + 0.09, 0]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[podiumW - 1.6, 0.08]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
          </mesh>
          {/* Compact concrete wheel-stop bumpers per P2 bay */}
          {placedBays
            .filter((b) => b.terminal.floor === 'P2')
            .map((bay) => (
              <mesh
                key={`p2-stop-${bay.terminal.terminalId}`}
                position={[bay.x, bay.y + 0.045, bay.z + (bay.rotY === 0 ? 1.3 : -1.3)]}
                castShadow
              >
                <boxGeometry args={[0.9, 0.09, 0.14]} />
                <meshStandardMaterial color="#e8eaed" roughness={0.85} metalness={0.03} />
              </mesh>
            ))}
          {/* Complete 4-sided guardrail with translucent glass balustrade */}
          <DeckGuardrail w={podiumW} d={podiumD} floor={2} slabTop={DECK_2_Y + 0.08} glass />
        </group>
      ) : null}

      {/* Structural perimeter columns */}
      {[-podiumW / 2 + 0.25, 0, podiumW / 2 - 0.25].map((cx, ci) =>
        [-podiumD / 2 + 0.25, podiumD / 2 - 0.25].map((cz, zi) => (
          <mesh
            key={`${ci}-${zi}`}
            position={[cx, (viewMode === 'p1' ? DECK_2_Y : PODIUM_H) / 2, cz]}
            castShadow
          >
            <boxGeometry args={[0.36, viewMode === 'p1' ? DECK_2_Y : PODIUM_H, 0.36]} />
            <meshStandardMaterial color="#f1f0ec" roughness={0.55} />
          </mesh>
        )),
      )}

      {/* Interactive Parked EVs across P1 & P2 */}
      {placedBays
        .filter((b) => (b.terminal.floor === 'P1' ? showP1 : showP2))
        .map((bay) => (
          <InteractiveParkedEv
            key={bay.terminal.terminalId}
            bay={bay}
            hovered={hoveredId === bay.terminal.terminalId}
            selected={selectedTerminalId === bay.terminal.terminalId}
            onHoverEnter={onHoverEnter}
            onHoverLeave={onHoverLeave}
            onSelect={(id) => onSelectTerminal?.(id)}
          />
        ))}

      {/* Projects the hovered bay onto the clamped DOM overlay card */}
      <CarTooltipProjector
        target={hoveredBay ? [hoveredBay.x, hoveredBay.y + 1.05, hoveredBay.z] : null}
        overlayRef={tooltipRef}
      />

      {/* Upper Building Mass + Rooftop Solar Deck */}
      {showUpperSolid ? (
        <group position={[0, PODIUM_H, 0]}>
          {/* Transfer slab */}
          <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
            <boxGeometry args={[podiumW + 0.2, 0.24, podiumD + 0.2]} />
            <meshStandardMaterial color="#efede8" roughness={0.65} />
          </mesh>
          {/* Main architectural facade volume (UV-scaled so the curtain wall
              never stretches; roof membrane material on top/bottom faces) */}
          <mesh
            geometry={facadeGeo}
            position={[0, 0.24 + upperH / 2, 0]}
            material={facadeMaterials}
            castShadow
            receiveShadow
          />
          {/* Roof membrane cap */}
          <mesh position={[0, 0.24 + upperH + 0.06, 0]} receiveShadow>
            <boxGeometry args={[upperW, 0.12, upperD]} />
            <meshStandardMaterial map={roofTex} roughness={0.85} />
          </mesh>

          {/* Non-overlapping 4-sided parapet walls (N/S full width, E/W between) */}
          {(
            [
              { pos: [0, roofTop + 0.17, upperD / 2 - 0.11], size: [upperW, 0.34, 0.22] },
              { pos: [0, roofTop + 0.17, -upperD / 2 + 0.11], size: [upperW, 0.34, 0.22] },
              {
                pos: [-upperW / 2 + 0.11, roofTop + 0.17, 0],
                size: [0.22, 0.34, Math.max(0.2, upperD - 0.44)],
              },
              {
                pos: [upperW / 2 - 0.11, roofTop + 0.17, 0],
                size: [0.22, 0.34, Math.max(0.2, upperD - 0.44)],
              },
            ] as Array<{ pos: [number, number, number]; size: [number, number, number] }>
          ).map((wall, wi) => (
            <mesh key={wi} position={wall.pos} castShadow receiveShadow>
              <boxGeometry args={wall.size} />
              <meshStandardMaterial color="#f1efe9" roughness={0.62} metalness={0.1} />
            </mesh>
          ))}

          {/* Metallic coping caps along the parapet tops */}
          {(
            [
              { pos: [0, roofTop + 0.35, upperD / 2 - 0.11], size: [upperW, 0.06, 0.26] },
              { pos: [0, roofTop + 0.35, -upperD / 2 + 0.11], size: [upperW, 0.06, 0.26] },
              {
                pos: [-upperW / 2 + 0.11, roofTop + 0.35, 0],
                size: [0.26, 0.06, Math.max(0.2, upperD - 0.48)],
              },
              {
                pos: [upperW / 2 - 0.11, roofTop + 0.35, 0],
                size: [0.26, 0.06, Math.max(0.2, upperD - 0.48)],
              },
            ] as Array<{ pos: [number, number, number]; size: [number, number, number] }>
          ).map((cap, ci) => (
            <mesh key={ci} position={cap.pos} castShadow>
              <boxGeometry args={cap.size} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.32} />
            </mesh>
          ))}

          {/* Tilted monocrystalline rooftop solar arrays on aluminum racks */}
          {[-2.4, 0, 2.4].map((rz, ri) => (
            <group key={ri} position={[0, roofTop, rz]}>
              {[-(podiumW - 2.4) * 0.36, 0, (podiumW - 2.4) * 0.36].map((rx, xi) => (
                <group key={xi} position={[rx, 0, 0]}>
                  {/* Aluminum base ballast rail */}
                  <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
                    <boxGeometry args={[0.07, 0.08, 1.18]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.32} />
                  </mesh>
                  {/* Rear mounting stanchion leg */}
                  <mesh position={[0, 0.29, -0.52]} castShadow>
                    <boxGeometry args={[0.06, 0.58, 0.06]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.32} />
                  </mesh>
                  {/* Front mounting stanchion leg */}
                  <mesh position={[0, 0.12, 0.52]} castShadow>
                    <boxGeometry args={[0.06, 0.24, 0.06]} />
                    <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.32} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, 0.4, 0]} rotation={[0.32, 0, 0]} castShadow>
                <boxGeometry args={[podiumW - 2.4, 0.08, 1.85]} />
                <meshStandardMaterial
                  map={solarTex}
                  metalness={0.58}
                  roughness={0.2}
                  emissive="#1d4ed8"
                  emissiveIntensity={solarGlow}
                />
              </mesh>
            </group>
          ))}

          {/* Rooftop mechanical penthouse / HVAC enclosure on the north edge */}
          <group position={[2.0, roofTop, -(upperD / 2) + 1.0]}>
            <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
              <boxGeometry args={[3.2, 1.0, 1.3]} />
              <meshStandardMaterial color="#e5e3dc" roughness={0.62} metalness={0.15} />
            </mesh>
            <mesh position={[0, 1.03, 0]} castShadow>
              <boxGeometry args={[3.34, 0.08, 1.42]} />
              <meshStandardMaterial color="#efede7" roughness={0.55} metalness={0.2} />
            </mesh>
            {[0.18, 0.38, 0.58, 0.78].map((ly, li) => (
              <mesh key={li} position={[0, ly, 0.66]}>
                <boxGeometry args={[2.6, 0.06, 0.02]} />
                <meshStandardMaterial color="#64748b" roughness={0.5} metalness={0.4} />
              </mesh>
            ))}
            <mesh position={[0.9, 1.12, 0]} castShadow>
              <cylinderGeometry args={[0.3, 0.32, 0.1, 24]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.55} roughness={0.45} />
            </mesh>
          </group>
        </group>
      ) : null}

      {/* Ghost architectural outline in Cutaway mode — never intercepts
          raycasts over the parked EVs below it */}
      {showUpperGhost ? (
        <mesh position={[0, PODIUM_H + 0.24 + upperH / 2, 0]} raycast={() => null}>
          <boxGeometry args={[podiumW - 0.4, upperH, podiumD - 0.5]} />
          <meshStandardMaterial
            color="#94a3b8"
            transparent
            opacity={0.1}
            depthWrite={false}
          />
        </mesh>
      ) : null}

      <CameraPresetMover viewMode={viewMode} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        screenSpacePanning={false}
        zoomToCursor
        minDistance={5}
        maxDistance={46}
        maxPolarAngle={Math.PI * 0.485}
        onStart={onClearHover}
      />
    </>
  );
}

export function FacilityBuilding3D(props: FacilityBuilding3DProps) {
  const [viewMode, setViewMode] = useState<FacilityViewMode>('cutaway');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const tooltipWrapRef = useRef<HTMLDivElement | null>(null);

  /** Instant hover enter: cancel any pending leave and show the tooltip. */
  const handleHoverEnter = useCallback((id: string) => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredId(id);
  }, []);

  /** Debounced hover leave: gliding across adjacent cars never flickers. */
  const handleHoverLeave = useCallback((id: string) => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      setHoveredId((prev) => (prev === id ? null : prev));
    }, 60);
  }, []);

  /** Immediate hover reset: view-mode change, orbit start or pointer exit. */
  const clearHover = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredId(null);
  }, []);

  // Switching the view mode re-frames the camera: drop the stale hover.
  useEffect(() => {
    clearHover();
  }, [viewMode, clearHover]);

  useEffect(
    () => () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    },
    [],
  );

  const hoveredTerminal = useMemo(
    () =>
      hoveredId
        ? props.terminals.find((t) => t.terminalId === hoveredId) ?? null
        : null,
    [hoveredId, props.terminals],
  );

  useEffect(() => {
    document.body.style.cursor = hoveredId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredId]);

  const counts = useMemo(() => {
    let charging = 0;
    let stopped = 0;
    let completed = 0;
    for (const t of props.terminals) {
      if (t.chargeState === 'charging') charging += 1;
      else if (t.chargeState === 'stopped') stopped += 1;
      else if (t.chargeState === 'completed') completed += 1;
    }
    return { charging, stopped, completed };
  }, [props.terminals]);

  return (
    <div className="card overflow-hidden !p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="section-title">{props.site.name} · 3D Building Model</h2>
          <p className="mt-0.5 text-xs text-[#6b7280]">
            Hover over any parked EV to inspect live kW draw and charging status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="3D view mode">
            {(
              [
                ['full', 'Full Building'],
                ['cutaway', 'Parking Cutaway'],
                ['p1', 'Floor P1'],
                ['p2', 'Floor P2'],
              ] as Array<[FacilityViewMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={viewMode === id}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === id
                    ? 'bg-white font-semibold text-[#111827] shadow-sm'
                    : 'text-[#6b7280] hover:text-[#111827]'
                }`}
                onClick={() => setViewMode(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color-coded Charging State Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-100 bg-[#f8fafc] px-5 py-2 text-[11.5px] font-medium text-[#4b5563]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#10b981]" />
          Charging ({counts.charging})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
          Stopped ({counts.stopped})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#0ea5e9]" />
          Completed ({counts.completed})
        </span>
        <span className="ml-auto text-[11px] text-[#6b7280]">
          Drag to orbit · Right-drag to pan · Scroll to zoom
        </span>
      </div>

      <Local3DBoundary
        fallback={
          <div className="flex h-[460px] items-center justify-center bg-[#f6f7f9] p-6 text-center text-xs text-[#6b7280]">
            3D building viewport unavailable — switch to Floors &amp; Terminals for bay inspection.
          </div>
        }
      >
        <div
          className="relative h-[460px] w-full overflow-hidden"
          onPointerLeave={clearHover}
        >
          <Canvas
            shadows
            camera={{ position: [14, 12.5, 16], fov: 42 }}
            dpr={[1.5, 2.5]}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          >
            <SingleBuildingScene
              {...props}
              viewMode={viewMode}
              hoveredId={hoveredId}
              onHoverEnter={handleHoverEnter}
              onHoverLeave={handleHoverLeave}
              onClearHover={clearHover}
              tooltipRef={tooltipWrapRef}
            />
          </Canvas>

          {/* Clamped DOM hover card: a canvas sibling, so it never gets
              clipped by the WebGL container and never steals pointer events. */}
          {hoveredTerminal ? (
            <div
              ref={tooltipWrapRef}
              className="pointer-events-none absolute left-0 top-0 z-20 w-60 select-none rounded-2xl border border-black/[0.08] bg-white/95 p-3 text-[#111827] shadow-xl backdrop-blur-md transition-opacity duration-75"
              style={{ opacity: 0, willChange: 'transform, opacity' }}
            >
              <HoverTooltipContent terminal={hoveredTerminal} />
            </div>
          ) : null}
        </div>
      </Local3DBoundary>
    </div>
  );
}

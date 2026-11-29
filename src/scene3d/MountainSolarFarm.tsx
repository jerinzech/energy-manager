import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { getGravelPadTexture, getSolarPanelTexture } from './textures';

export type SolarFarmVisualMode = 'realistic' | 'wireframe';

export interface MountainSolarFarmProps {
  visualMode?: SolarFarmVisualMode;
  totalSolarKw: number;
  serverOnline?: boolean;
}

/** Collector relay kiosk on the south edge of the ground-mounted solar park. */
export const SOLAR_FARM_RELAY_POS: [number, number, number] = [38, 0, -49];

interface ArrayRow {
  rowIdx: number;
  z: number;
  baseY: number;
  benches: Array<{ x: number; baseY: number; z: number }>;
}

/**
 * 10 flat ground-level array rows (rowIdx 0..9, z ∈ [-89.2, -55]), each with
 * 10 south-facing PV tables split around the central access aisle at x = 38 —
 * five west-wing columns and five east-wing columns — for 100 ground-mounted
 * PV tables in total, all sitting at baseY = 0.12.
 */
const ARRAY_ROWS: ArrayRow[] = Array.from({ length: 10 }, (_, rowIdx) => {
  const z = -55 - rowIdx * 3.8;
  const baseY = 0.12;
  const west = Array.from({ length: 5 }, (_, ci) => ({
    x: 38 - 4.8 - ci * 7.6,
    baseY,
    z,
  }));
  const east = Array.from({ length: 5 }, (_, ci) => ({
    x: 38 + 4.8 + ci * 7.6,
    baseY,
    z,
  }));
  return { rowIdx, z, baseY, benches: [...west, ...east] };
});

const ALL_BENCHES = ARRAY_ROWS.flatMap((row) => row.benches);

/** Ground-level collector bus running down the central aisle to the relay. */
const GROUND_SPINE_WAYPOINTS: THREE.Vector3[] = [
  new THREE.Vector3(38, 0.3, -89.2),
  new THREE.Vector3(38, 0.3, -49),
];

/**
 * Low concrete/steel perimeter curb segments around the compound pad
 * (x center, z center, x size, z size). The two south segments leave a 6m
 * access opening centered at x = 38, leading straight to the relay kiosk.
 */
const CURB_SEGMENTS: Array<[number, number, number, number]> = [
  [38, -92.1, 84, 0.35], // north border
  [-4, -72.1, 0.35, 40], // west border
  [80, -72.1, 0.35, 40], // east border
  [15.5, -52.1, 39, 0.35], // south-west segment (opening x ∈ [35, 41])
  [60.5, -52.1, 39, 0.35], // south-east segment
];

function sampleSegmentPath(
  pts: THREE.Vector3[],
  t: number,
  out: THREE.Vector3,
): void {
  const segCount = pts.length - 1;
  const scaled = Math.max(0, Math.min(0.9999, t)) * segCount;
  const idx = Math.floor(scaled);
  const localT = scaled - idx;
  out.lerpVectors(pts[idx], pts[idx + 1], localT);
}

/**
 * Animated neon pulse orbs carrying harvested PV power along the ground-level
 * collector bus into the Collector Relay Station at [38, 0, -49].
 */
function CollectorPulseOrb({
  offset,
  serverOnline,
}: {
  offset: number;
  serverOnline: boolean;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const tRef = useRef(offset);
  const pos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    if (serverOnline) {
      tRef.current = (tRef.current + delta * 0.28) % 1;
    }
    sampleSegmentPath(GROUND_SPINE_WAYPOINTS, tRef.current, pos);
    mesh.position.copy(pos);
    mesh.scale.setScalar(serverOnline ? 1 + 0.18 * Math.sin(tRef.current * Math.PI * 6) : 0.55);
  });

  return (
    <mesh ref={ref} position={[38, 0.3, -89.2]}>
      <sphereGeometry args={[0.38, 12, 10]} />
      <meshBasicMaterial
        color={serverOnline ? '#00ff88' : '#64748b'}
        toneMapped={false}
        transparent
        opacity={serverOnline ? 0.92 : 0.3}
      />
    </mesh>
  );
}

/**
 * Ground-mounted utility-scale Grenoble Solar Park — 100 south-facing PV
 * tables in 10 flat rows on a curbed gravel compound pad in the valley
 * (x ∈ [-4, 80], z ∈ [-92.1, -52.1]), feeding green collector buses into
 * the relay kiosk at [38, 0, -49].
 */
export function MountainSolarFarm({
  visualMode = 'realistic',
  totalSolarKw,
  serverOnline = true,
}: MountainSolarFarmProps) {
  const wireframe = visualMode === 'wireframe';
  const solarTex = useMemo(() => getSolarPanelTexture(), []);
  const gravelTex = useMemo(() => getGravelPadTexture(), []);

  const postsRef = useRef<THREE.InstancedMesh>(null);
  const framesRef = useRef<THREE.InstancedMesh>(null);
  const panelsRef = useRef<THREE.InstancedMesh>(null);

  const postGeo = useMemo(() => new THREE.CylinderGeometry(0.08, 0.1, 0.95, 6), []);
  const frameGeo = useMemo(() => new THREE.BoxGeometry(6.8, 0.08, 2.9), []);
  const panelGeo = useMemo(() => new THREE.BoxGeometry(6.55, 0.1, 2.7), []);

  useEffect(
    () => () => {
      postGeo.dispose();
      frameGeo.dispose();
      panelGeo.dispose();
    },
    [frameGeo, panelGeo, postGeo],
  );

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const tiltEuler = new THREE.Euler(0.46, 0, 0);

    ALL_BENCHES.forEach((bench, bi) => {
      if (postsRef.current) {
        [-2.35, 2.35].forEach((px, pi) => {
          dummy.position.set(bench.x + px, bench.baseY + 0.45, bench.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          postsRef.current!.setMatrixAt(bi * 2 + pi, dummy.matrix);
        });
      }

      if (framesRef.current) {
        dummy.position.set(bench.x, bench.baseY + 0.95, bench.z);
        dummy.rotation.copy(tiltEuler);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        framesRef.current.setMatrixAt(bi, dummy.matrix);
      }

      if (panelsRef.current) {
        dummy.position.set(bench.x, bench.baseY + 0.98, bench.z + 0.01);
        dummy.rotation.copy(tiltEuler);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        panelsRef.current.setMatrixAt(bi, dummy.matrix);
      }
    });

    if (postsRef.current) postsRef.current.instanceMatrix.needsUpdate = true;
    if (framesRef.current) framesRef.current.instanceMatrix.needsUpdate = true;
    if (panelsRef.current) panelsRef.current.instanceMatrix.needsUpdate = true;
  }, [wireframe]);

  const solarActivity = serverOnline
    ? Math.max(0.08, Math.min(0.28, totalSolarKw / 820))
    : 0;
  const farmOutputKw = Math.round(Math.max(120, totalSolarKw * 1.4));

  return (
    <group>
      {/* Flat gravel compound pad for the ground-mounted utility solar park */}
      <mesh position={[38, 0.06, -72.1]} receiveShadow={!wireframe}>
        <boxGeometry args={[84, 0.12, 40]} />
        {wireframe ? (
          <meshBasicMaterial color="#0b1120" />
        ) : (
          <meshStandardMaterial map={gravelTex} roughness={0.9} metalness={0.04} />
        )}
      </mesh>

      {/* Low concrete/steel perimeter curb with a 6m access opening at x = 38 */}
      {CURB_SEGMENTS.map(([cx, cz, sx, sz], i) => (
        <mesh
          key={i}
          position={[cx, 0.26, cz]}
          castShadow={!wireframe}
          receiveShadow={!wireframe}
        >
          <boxGeometry args={[sx, 0.28, sz]} />
          {wireframe ? (
            <meshBasicMaterial color="#0b1120" />
          ) : (
            <meshStandardMaterial color="#94a3b8" metalness={0.45} roughness={0.5} />
          )}
        </mesh>
      ))}

      {/* Subtle central north-south paved access lane down the park's middle */}
      <mesh position={[38, 0.125, -72.1]} receiveShadow={!wireframe}>
        <boxGeometry args={[2.6, 0.02, 40]} />
        {wireframe ? (
          <meshBasicMaterial color="#0b1120" />
        ) : (
          <meshStandardMaterial color="#475569" roughness={0.85} metalness={0.05} />
        )}
      </mesh>

      {/* Instanced stanchion posts (200 posts) */}
      <instancedMesh
        ref={postsRef}
        args={[postGeo, undefined, ALL_BENCHES.length * 2]}
        castShadow={!wireframe}
      >
        <meshStandardMaterial
          color={wireframe ? '#334155' : '#cbd5e1'}
          metalness={0.6}
          roughness={0.35}
        />
      </instancedMesh>

      {/* Instanced brushed-aluminum PV frames (100 tables) */}
      <instancedMesh
        ref={framesRef}
        args={[frameGeo, undefined, ALL_BENCHES.length]}
        castShadow={!wireframe}
        receiveShadow={!wireframe}
      >
        <meshStandardMaterial
          color={wireframe ? '#1e293b' : '#e2e8f0'}
          metalness={0.55}
          roughness={0.3}
          wireframe={wireframe}
        />
      </instancedMesh>

      {/* Instanced cobalt-blue monocrystalline photovoltaic panel surfaces (100 tables) */}
      <instancedMesh
        key={wireframe ? 'farm-pv-w' : 'farm-pv-r'}
        ref={panelsRef}
        args={[panelGeo, undefined, ALL_BENCHES.length]}
        castShadow={!wireframe}
        receiveShadow={!wireframe}
      >
        {wireframe ? (
          <meshBasicMaterial color="#38bdf8" wireframe />
        ) : (
          <meshStandardMaterial
            map={solarTex}
            metalness={0.58}
            roughness={0.2}
            emissive="#1d4ed8"
            emissiveIntensity={solarActivity}
          />
        )}
      </instancedMesh>

      {/* Ground-level glowing green collector bus conduits into the relay substation */}
      <Line
        points={[
          [38, 0.24, -89.2],
          [38, 0.24, -49],
        ]}
        color={serverOnline ? '#00ff88' : '#64748b'}
        lineWidth={2.5}
        transparent
        opacity={serverOnline ? 0.9 : 0.35}
      />
      {[-55, -72.1, -89.2].map((z) => (
        <Line
          key={z}
          points={[
            [2.8, 0.22, z],
            [73.2, 0.22, z],
          ]}
          color={serverOnline ? '#00ff88' : '#64748b'}
          lineWidth={2.0}
          transparent
          opacity={serverOnline ? 0.85 : 0.3}
        />
      ))}
      {[0, 0.25, 0.5, 0.75].map((offset) => (
        <CollectorPulseOrb key={offset} offset={offset} serverOnline={serverOnline} />
      ))}

      {/* Ground-Mounted Solar Park Collector Relay Station at [38, 0, -49] */}
      <group position={SOLAR_FARM_RELAY_POS}>
        <mesh position={[0, 0.09, 0]} receiveShadow={!wireframe}>
          <boxGeometry args={[9.6, 0.18, 5.0]} />
          {wireframe ? (
            <meshBasicMaterial color="#0b1120" />
          ) : (
            <meshStandardMaterial map={gravelTex} roughness={0.9} />
          )}
        </mesh>

        {[-2.7, -0.9, 0.9, 2.7].map((ix, i) => (
          <group key={i} position={[ix, 0.18, 0]}>
            <mesh position={[0, 0.78, 0]} castShadow={!wireframe} receiveShadow={!wireframe}>
              <boxGeometry args={[1.38, 1.56, 1.35]} />
              <meshStandardMaterial
                color={wireframe ? '#0b1120' : i === 1 || i === 2 ? '#64748b' : '#f1f5f9'}
                metalness={i === 1 || i === 2 ? 0.5 : 0.25}
                roughness={0.42}
              />
            </mesh>
            <mesh position={[0, 1.42, 0.69]}>
              <boxGeometry args={[0.82, 0.1, 0.04]} />
              <meshBasicMaterial color={serverOnline ? '#00ff88' : '#64748b'} toneMapped={false} />
            </mesh>
          </group>
        ))}

        {[-3.8, 3.8].map((mx, i) => (
          <group key={i} position={[mx, 0, 1.7]}>
            <mesh position={[0, 1.4, 0]} castShadow={!wireframe}>
              <cylinderGeometry args={[0.065, 0.085, 2.8, 8]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.65} roughness={0.35} />
            </mesh>
            <mesh position={[0, 2.86, 0]}>
              <sphereGeometry args={[0.17, 12, 10]} />
              <meshBasicMaterial color={serverOnline ? '#00ff88' : '#64748b'} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Clean Apple Maps-style landmark badge above the solar park */}
      <Html position={[38, 4.6, -72]} center zIndexRange={[1, 0]}>
        <div className="pointer-events-none inline-flex select-none items-center gap-2 whitespace-nowrap rounded-full border border-black/[0.08] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#111827] shadow-md backdrop-blur-md">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: serverOnline ? '#10b981' : '#9ca3af' }}
          />
          <span>
            {serverOnline
              ? `Grenoble Solar Park · +${farmOutputKw} kW`
              : 'Grenoble Solar Park · Standby'}
          </span>
        </div>
      </Html>
    </group>
  );
}

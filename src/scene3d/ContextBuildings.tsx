import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  getConcretePlazaTexture,
  getCurtainWallTexture,
  getRoofMembraneTexture,
  getSolarPanelTexture,
} from './textures';
import type { CurtainWallStyle } from './textures';

export interface ContextBuildingsProps {
  visualMode?: 'realistic' | 'wireframe';
  online?: boolean;
}

interface ContextBuildingSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  style: CurtainWallStyle;
  hasSolar: boolean;
  roofType?: 'flat' | 'setback' | 'hipped';
}

// 18 European architectural district buildings creating authentic Grenoble urban density
// strictly clear of the 5 interactive campuses, boulevards, Isere river, relays, and solar farm.
const CONTEXT_BUILDINGS: ContextBuildingSpec[] = [
  // West riverfront boulevard corridor (x = -57)
  { id: 'ctx-w1', x: -57, z: -21, w: 15, h: 11, d: 10, style: 'glass', hasSolar: true, roofType: 'setback' },
  { id: 'ctx-w2', x: -57, z: -2, w: 14, h: 8.5, d: 9.5, style: 'limestone', hasSolar: true, roofType: 'flat' },
  { id: 'ctx-w3', x: -57, z: 17, w: 15, h: 9.5, d: 9.5, style: 'terracotta', hasSolar: false, roofType: 'hipped' },
  { id: 'ctx-w4', x: -57, z: 34, w: 14, h: 7.5, d: 8.5, style: 'limestone', hasSolar: true, roofType: 'flat' },
  // North foothills labs (west of Mountain Solar Farm)
  { id: 'ctx-n1', x: -25, z: -39, w: 15, h: 9, d: 8, style: 'glass', hasSolar: true, roofType: 'setback' },
  { id: 'ctx-n2', x: 1, z: -39, w: 14, h: 8, d: 7.5, style: 'limestone', hasSolar: true, roofType: 'flat' },
  { id: 'ctx-n3', x: -57, z: -39, w: 14, h: 8.5, d: 8, style: 'terracotta', hasSolar: false, roofType: 'hipped' },
  // East Presqu'ile business & research corridor (x = 56)
  { id: 'ctx-e1', x: 56, z: -21, w: 15, h: 12, d: 10, style: 'glass', hasSolar: true, roofType: 'setback' },
  { id: 'ctx-e2', x: 56, z: -2, w: 14, h: 9, d: 9.5, style: 'dark', hasSolar: true, roofType: 'flat' },
  { id: 'ctx-e3', x: 56, z: 17, w: 15, h: 10.5, d: 9.5, style: 'limestone', hasSolar: true, roofType: 'setback' },
  { id: 'ctx-e4', x: 56, z: 34, w: 14, h: 8, d: 8.5, style: 'terracotta', hasSolar: false, roofType: 'hipped' },
  { id: 'ctx-e5', x: 56, z: -39, w: 14, h: 8, d: 8, style: 'glass', hasSolar: true, roofType: 'flat' },
  // South campus annex avenue (z = 34)
  { id: 'ctx-s1', x: -26, z: 34, w: 13, h: 7.5, d: 8, style: 'limestone', hasSolar: true, roofType: 'flat' },
  { id: 'ctx-s2', x: -3, z: 34, w: 14, h: 9, d: 8, style: 'glass', hasSolar: true, roofType: 'setback' },
  { id: 'ctx-s3', x: 21, z: 34, w: 13, h: 8, d: 8, style: 'dark', hasSolar: true, roofType: 'flat' },
  // Mid-west & mid-east European district infill blocks
  { id: 'ctx-mw', x: -30, z: 18, w: 11, h: 7.5, d: 8, style: 'limestone', hasSolar: true, roofType: 'flat' },
  { id: 'ctx-me', x: 31, z: 18, w: 9, h: 6.8, d: 7.5, style: 'terracotta', hasSolar: false, roofType: 'hipped' },
  { id: 'ctx-sw', x: -34, z: -2, w: 9.5, h: 7, d: 8, style: 'glass', hasSolar: true, roofType: 'flat' },
];

function scaleBoxUVs(w: number, h: number, d: number): THREE.BoxGeometry {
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

const HIP_RIDGE_H = 2.1;
const HIP_OVERHANG = 0.28;

/**
 * Sharp 4-sided hipped roof with an exact ridge line and overhanging eaves.
 * Built as individual flat triangles in a non-indexed buffer so each pitch
 * facet keeps a razor-sharp normal and never smooths into its neighbors.
 */
function buildHippedRoofGeometry(
  w: number,
  d: number,
  ridgeH: number,
  overhang: number,
): THREE.BufferGeometry {
  const hw = w / 2 + overhang;
  const hd = d / 2 + overhang;

  type V3 = [number, number, number];
  const bl: V3 = [-hw, 0, hd];
  const br: V3 = [hw, 0, hd];
  const tr: V3 = [hw, 0, -hd];
  const tl: V3 = [-hw, 0, -hd];

  const tris: Array<[V3, V3, V3]> = [];

  if (w >= d) {
    // East-west ridge
    const ridgeHalf = Math.max(0.4, (w - d) * 0.45);
    const rl: V3 = [-ridgeHalf, ridgeH, 0];
    const rr: V3 = [ridgeHalf, ridgeH, 0];
    tris.push(
      [bl, br, rr],
      [bl, rr, rl],
      [tr, tl, rl],
      [tr, rl, rr],
      [tl, bl, rl],
      [br, tr, rr],
    );
  } else {
    // North-south ridge
    const ridgeHalf = Math.max(0.4, (d - w) * 0.45);
    const rf: V3 = [0, ridgeH, ridgeHalf];
    const rb: V3 = [0, ridgeH, -ridgeHalf];
    tris.push(
      [tl, bl, rf],
      [tl, rf, rb],
      [br, tr, rb],
      [br, rb, rf],
      [bl, br, rf],
      [tr, tl, rb],
    );
  }

  // Bottom eaves cap
  tris.push([bl, tl, tr], [bl, tr, br]);

  const verts: number[] = [];
  tris.forEach(([a, b, c]) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  // Non-indexed: per-triangle face normals keep the hip pitches crisp.
  geo.computeVertexNormals();
  return geo;
}

function ContextBuilding({
  spec,
  wireframe,
  wallMat,
  roofMat,
  plazaTex,
  solarTex,
}: {
  spec: ContextBuildingSpec;
  wireframe: boolean;
  wallMat: THREE.MeshStandardMaterial;
  roofMat: THREE.MeshStandardMaterial;
  plazaTex: THREE.Texture;
  solarTex: THREE.Texture;
}) {
  const { mainGeo, crownGeo, hipGeo, hipEdges, mainEdges } = useMemo(() => {
    const mGeo = scaleBoxUVs(spec.w, spec.h, spec.d);
    const cGeo =
      spec.roofType === 'setback'
        ? scaleBoxUVs(spec.w * 0.62, spec.h * 0.28, spec.d * 0.64)
        : null;
    const hGeo =
      spec.roofType === 'hipped'
        ? buildHippedRoofGeometry(spec.w, spec.d, HIP_RIDGE_H, HIP_OVERHANG)
        : null;
    const edges = new THREE.EdgesGeometry(mGeo);
    const hEdges = hGeo ? new THREE.EdgesGeometry(hGeo) : null;
    return {
      mainGeo: mGeo,
      crownGeo: cGeo,
      hipGeo: hGeo,
      hipEdges: hEdges,
      mainEdges: edges,
    };
  }, [spec.w, spec.h, spec.d, spec.roofType]);

  useEffect(
    () => () => {
      mainGeo.dispose();
      crownGeo?.dispose();
      hipGeo?.dispose();
      hipEdges?.dispose();
      mainEdges.dispose();
    },
    [mainGeo, crownGeo, hipGeo, hipEdges, mainEdges],
  );

  const boxMats = useMemo(
    () => [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat],
    [wallMat, roofMat],
  );

  const solarH = spec.roofType === 'setback' ? spec.h + spec.h * 0.28 : spec.h;
  const solarW = spec.roofType === 'setback' ? spec.w * 0.52 : spec.w * 0.78;
  const solarZRows = spec.roofType === 'setback' ? [-0.95, 0.95] : [-spec.d * 0.22, 0, spec.d * 0.22];
  // Active roof deck every solar rack & crown parapet anchors to (never floating).
  const crownDeckY = solarH + 0.16;
  // Hipped-roof ridge axis & chimney placement (ridge runs along the longer span).
  const hipRidgeAlongX = spec.w >= spec.d;
  const hipRidgeHalf = Math.max(0.4, Math.abs(spec.w - spec.d) * 0.45);
  const chimneyPos: [number, number, number] = hipRidgeAlongX
    ? [hipRidgeHalf * 0.42, spec.h + 1.91, -0.34]
    : [-0.34, spec.h + 1.91, hipRidgeHalf * 0.42];
  // Setback penthouse footprint for its matching second parapet + coping.
  const crownW = spec.w * 0.62;
  const crownD = spec.d * 0.64;

  return (
    <group position={[spec.x, 0, spec.z]}>
      {/* Ground AO contact shadow */}
      {!wireframe && (
        <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[spec.w + 3.0, spec.d + 3.0]} />
          <meshBasicMaterial color="#0f172a" transparent opacity={0.1} depthWrite={false} />
        </mesh>
      )}

      {/* Alabaster courtyard plinth */}
      <mesh position={[0, 0.08, 0]} receiveShadow={!wireframe}>
        <boxGeometry args={[spec.w + 2.2, 0.16, spec.d + 2.2]} />
        {wireframe ? (
          <meshBasicMaterial color="#0b1120" />
        ) : (
          <meshStandardMaterial map={plazaTex} roughness={0.88} metalness={0.03} />
        )}
      </mesh>

      {/* Main European office / residential volume */}
      {wireframe ? (
        <>
          <mesh geometry={mainGeo} position={[0, spec.h / 2 + 0.16, 0]}>
            <meshBasicMaterial color="#0b1120" />
          </mesh>
          <lineSegments geometry={mainEdges} position={[0, spec.h / 2 + 0.16, 0]}>
            <lineBasicMaterial color="#334155" />
          </lineSegments>
        </>
      ) : (
        <mesh
          geometry={mainGeo}
          position={[0, spec.h / 2 + 0.16, 0]}
          material={boxMats}
          castShadow
          receiveShadow
        />
      )}

      {/* Architectural upper setback crown */}
      {!wireframe && crownGeo && (
        <mesh
          geometry={crownGeo}
          position={[0, spec.h + (spec.h * 0.28) / 2 + 0.16, 0]}
          material={boxMats}
          castShadow
          receiveShadow
        />
      )}

      {/* Traditional French zinc/terracotta hipped roof with razor-sharp faceted pitches */}
      {hipGeo && (
        <>
          <mesh
            geometry={hipGeo}
            position={[0, spec.h + 0.16, 0]}
            castShadow={!wireframe}
            receiveShadow={!wireframe}
          >
            {wireframe ? (
              <meshBasicMaterial color="#0b1120" />
            ) : (
              <meshStandardMaterial color="#b48a78" roughness={0.78} metalness={0.08} />
            )}
          </mesh>
          {wireframe && hipEdges && (
            <lineSegments geometry={hipEdges} position={[0, spec.h + 0.16, 0]}>
              <lineBasicMaterial color="#334155" />
            </lineSegments>
          )}
        </>
      )}

      {/* Hipped-roof eaves fascia band, ridge beam cap & chimney stack */}
      {!wireframe && hipGeo && (
        <>
          {/* Continuous eaves fascia band */}
          <mesh position={[0, spec.h + 0.12, 0]} castShadow receiveShadow>
            <boxGeometry
              args={[spec.w + HIP_OVERHANG * 1.9, 0.16, spec.d + HIP_OVERHANG * 1.9]}
            />
            <meshStandardMaterial color="#edeae2" roughness={0.6} metalness={0.14} />
          </mesh>
          {/* Crisp metallic/terracotta ridge beam cap along the crest */}
          <mesh position={[0, spec.h + 0.16 + HIP_RIDGE_H + 0.035, 0]} castShadow>
            {hipRidgeAlongX ? (
              <boxGeometry args={[hipRidgeHalf * 2 + 0.26, 0.09, 0.3]} />
            ) : (
              <boxGeometry args={[0.3, 0.09, hipRidgeHalf * 2 + 0.26]} />
            )}
            <meshStandardMaterial color="#8f5a48" roughness={0.38} metalness={0.42} />
          </mesh>
          {/* Compact terracotta/stone chimney stack for authentic European character */}
          <mesh position={chimneyPos} castShadow>
            <boxGeometry args={[0.42, 1.5, 0.42]} />
            <meshStandardMaterial color="#a8674f" roughness={0.82} metalness={0.04} />
          </mesh>
          <mesh position={[chimneyPos[0], chimneyPos[1] + 0.8, chimneyPos[2]]} castShadow>
            <boxGeometry args={[0.54, 0.1, 0.54]} />
            <meshStandardMaterial color="#e5e1d8" roughness={0.7} metalness={0.06} />
          </mesh>
          <mesh position={[chimneyPos[0], chimneyPos[1] + 0.98, chimneyPos[2]]}>
            <cylinderGeometry args={[0.09, 0.09, 0.28, 10]} />
            <meshStandardMaterial color="#5b6472" metalness={0.55} roughness={0.35} />
          </mesh>
        </>
      )}

      {/* Hollow 4-sided parapet walls + aluminum coping (replaces the old solid cornice) */}
      {!wireframe && spec.roofType !== 'hipped' && (
        <>
          {/* North/South walls span the full width */}
          {[-1, 1].map((sz) => (
            <mesh
              key={`pns${sz}`}
              position={[0, spec.h + 0.32, sz * (spec.d / 2 - 0.11)]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[spec.w, 0.32, 0.22]} />
              <meshStandardMaterial color="#edeae2" roughness={0.65} metalness={0.12} />
            </mesh>
          ))}
          {/* East/West walls fit strictly between the North/South walls */}
          {[-1, 1].map((sx) => (
            <mesh
              key={`pew${sx}`}
              position={[sx * (spec.w / 2 - 0.11), spec.h + 0.32, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.22, 0.32, spec.d - 0.44]} />
              <meshStandardMaterial color="#edeae2" roughness={0.65} metalness={0.12} />
            </mesh>
          ))}
          {/* Brushed anodized aluminum coping strips */}
          {[-1, 1].map((sz) => (
            <mesh key={`cns${sz}`} position={[0, spec.h + 0.5, sz * (spec.d / 2 - 0.11)]}>
              <boxGeometry args={[spec.w + 0.1, 0.05, 0.3]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.32} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh key={`cew${sx}`} position={[sx * (spec.w / 2 - 0.11), spec.h + 0.5, 0]}>
              <boxGeometry args={[0.3, 0.05, spec.d - 0.44]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.32} />
            </mesh>
          ))}
        </>
      )}

      {/* Matching second parapet + coping on the setback penthouse crown */}
      {!wireframe && crownGeo && (
        <>
          {[-1, 1].map((sz) => (
            <mesh
              key={`qns${sz}`}
              position={[0, crownDeckY + 0.16, sz * (crownD / 2 - 0.11)]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[crownW, 0.32, 0.22]} />
              <meshStandardMaterial color="#edeae2" roughness={0.65} metalness={0.12} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh
              key={`qew${sx}`}
              position={[sx * (crownW / 2 - 0.11), crownDeckY + 0.16, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.22, 0.32, crownD - 0.44]} />
              <meshStandardMaterial color="#edeae2" roughness={0.65} metalness={0.12} />
            </mesh>
          ))}
          {[-1, 1].map((sz) => (
            <mesh
              key={`qcn${sz}`}
              position={[0, crownDeckY + 0.34, sz * (crownD / 2 - 0.11)]}
            >
              <boxGeometry args={[crownW + 0.1, 0.05, 0.3]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.32} />
            </mesh>
          ))}
          {[-1, 1].map((sx) => (
            <mesh
              key={`qce${sx}`}
              position={[sx * (crownW / 2 - 0.11), crownDeckY + 0.34, 0]}
            >
              <boxGeometry args={[0.3, 0.05, crownD - 0.44]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.32} />
            </mesh>
          ))}
          {/* Low rooftop HVAC / skylight penthouse unit between the solar rows */}
          <mesh position={[0, crownDeckY + 0.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[spec.w * 0.24, 0.6, 0.62]} />
            <meshStandardMaterial color="#d7dce3" roughness={0.42} metalness={0.38} />
          </mesh>
          <mesh position={[0, crownDeckY + 0.62, 0]} castShadow>
            <boxGeometry args={[spec.w * 0.25, 0.05, 0.68]} />
            <meshStandardMaterial color="#1e293b" roughness={0.12} metalness={0.6} />
          </mesh>
        </>
      )}

      {/* Rooftop monocrystalline solar arrays on twin angled aluminum support racks,
          sized to sit strictly inside the parapet walls without clipping */}
      {!wireframe &&
        spec.hasSolar &&
        spec.roofType !== 'hipped' &&
        solarZRows.map((rz, idx) => (
          <group key={idx}>
            {[-1, 1].map((sx) => (
              <mesh
                key={sx}
                position={[sx * solarW * 0.38, solarH + 0.39, rz]}
                rotation={[0.38, 0, 0]}
                castShadow
              >
                <boxGeometry args={[0.06, 0.05, 1.22]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.32} />
              </mesh>
            ))}
            <mesh
              position={[0, solarH + 0.44, rz]}
              rotation={[0.38, 0, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[solarW, 0.06, 1.15]} />
              <meshStandardMaterial
                map={solarTex}
                metalness={0.58}
                roughness={0.22}
                emissive="#1d4ed8"
                emissiveIntensity={0.05}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
}

/**
 * Surrounding Grenoble neighborhood European architectural district giving authentic
 * Apple Maps Detailed City Experience urban density around the 5 campuses.
 */
export function ContextBuildings({
  visualMode = 'realistic',
  online = true,
}: ContextBuildingsProps) {
  const wireframe = visualMode === 'wireframe';

  const glassTex = useMemo(() => getCurtainWallTexture('glass', online), [online]);
  const stoneTex = useMemo(() => getCurtainWallTexture('limestone', online), [online]);
  const darkTex = useMemo(() => getCurtainWallTexture('dark', online), [online]);
  const terraTex = useMemo(() => getCurtainWallTexture('terracotta', online), [online]);
  const roofTex = useMemo(() => getRoofMembraneTexture(), []);
  const plazaTex = useMemo(() => getConcretePlazaTexture(), []);
  const solarTex = useMemo(() => getSolarPanelTexture(), []);

  const wallMats = useMemo(() => {
    const mk = (map: THREE.Texture) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.45,
        metalness: 0.16,
      });
    return {
      glass: mk(glassTex),
      limestone: mk(stoneTex),
      dark: mk(darkTex),
      terracotta: mk(terraTex),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const roofMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: roofTex,
        roughness: 0.85,
        metalness: 0.04,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    wallMats.glass.map = glassTex;
    wallMats.limestone.map = stoneTex;
    wallMats.dark.map = darkTex;
    wallMats.terracotta.map = terraTex;
    Object.values(wallMats).forEach((m) => {
      m.needsUpdate = true;
    });
  }, [wallMats, glassTex, stoneTex, darkTex, terraTex]);

  useEffect(() => {
    roofMat.map = roofTex;
    roofMat.needsUpdate = true;
  }, [roofMat, roofTex]);

  useEffect(
    () => () => {
      Object.values(wallMats).forEach((m) => m.dispose());
      roofMat.dispose();
    },
    [wallMats, roofMat],
  );

  return (
    <group>
      {CONTEXT_BUILDINGS.map((spec) => (
        <ContextBuilding
          key={spec.id}
          spec={spec}
          wireframe={wireframe}
          wallMat={wallMats[spec.style]}
          roofMat={roofMat}
          plazaTex={plazaTex}
          solarTex={solarTex}
        />
      ))}
    </group>
  );
}

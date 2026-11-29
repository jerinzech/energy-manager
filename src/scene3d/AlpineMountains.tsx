import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ScenarioKey } from '../engine';

export type AlpineMode = 'realistic' | 'wireframe';

export interface AlpineMountainsProps {
  mode: AlpineMode;
  scenario: ScenarioKey;
}

interface RangeSpec {
  id: string;
  axis: 'x' | 'z';
  length: number;
  depth: number;
  center: [number, number];
  maxHeight: number;
  seed: number;
  rockLow: string;
  rockHigh: string;
}

// Crisp high-resolution perimeter alpine rim framing the open Grenoble valley basin
const RANGES: RangeSpec[] = [
  // North edge: Chartreuse limestone massif towering over the valley's north rim
  {
    id: 'chartreuse',
    axis: 'x',
    length: 640,
    depth: 130,
    center: [0, -215],
    maxHeight: 82,
    seed: 1.7,
    rockLow: '#a3acb8',
    rockHigh: '#c4cbd4',
  },
  // East edge: Belledonne snow-capped alpine chain along the eastern rim
  {
    id: 'belledonne',
    axis: 'z',
    length: 600,
    depth: 130,
    center: [215, -10],
    maxHeight: 86,
    seed: 4.3,
    rockLow: '#9ea7b4',
    rockHigh: '#bfc7d1',
  },
  // West edge: Vercors limestone escarpment along the western rim
  {
    id: 'vercors',
    axis: 'z',
    length: 600,
    depth: 130,
    center: [-225, -10],
    maxHeight: 74,
    seed: 7.9,
    rockLow: '#aab2bd',
    rockHigh: '#c9cfd8',
  },
  // South edge: Oisans frontal massif closing the valley basin's south rim
  {
    id: 'oisans',
    axis: 'x',
    length: 640,
    depth: 110,
    center: [0, 225],
    maxHeight: 54,
    seed: 11.3,
    rockLow: '#a5aeb9',
    rockHigh: '#c7ced7',
  },
];

/** Multi-octave ridged alpine noise with faceted limestone crests. */
function ridgedMultiOctave(u: number, v: number, seed: number): number {
  const warpX = Math.sin(u * 0.024 + seed) * 1.4 + Math.cos(v * 0.026 - seed) * 1.1;
  const warpZ = Math.cos(u * 0.022 - seed) * 1.4 + Math.sin(v * 0.020 + seed) * 1.1;
  const px = u * 0.022 + warpX * 0.36;
  const pz = v * 0.028 + warpZ * 0.36;

  let sum = 0;
  let amp = 0.56;
  let freq = 1.0;
  let norm = 0;

  for (let o = 0; o < 5; o++) {
    const waveA = Math.sin(px * freq + pz * freq * 0.72 + seed * (o + 1.3));
    const waveB = Math.sin(px * freq * 0.63 - pz * freq * 1.15 + seed * (o + 2.7));
    const rA = 1 - Math.abs(waveA);
    const rB = 1 - Math.abs(waveB);
    const ridge = Math.pow(0.55 * rA + 0.45 * rB, 1.7);
    sum += ridge * amp;
    norm += amp;
    amp *= 0.52;
    freq *= 2.08;
  }

  return sum / norm;
}

function buildRangeGeometry(spec: RangeSpec, isCold: boolean): THREE.BufferGeometry {
  const segLen = 260;
  const segDepth = 64;
  const geo = new THREE.PlaneGeometry(spec.length, spec.depth, segLen, segDepth);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  // Apple Maps DCE topographic elevation palette
  const pineLow = new THREE.Color('#86ab7c');
  const pineHigh = new THREE.Color('#6f966a');
  const rockLow = new THREE.Color(spec.rockLow);
  const rockHigh = new THREE.Color(spec.rockHigh);
  const snowShadow = new THREE.Color('#eef4fb');
  const snowPeak = new THREE.Color('#ffffff');
  const tmpColor = new THREE.Color();

  const snowline = isCold ? 22 : 31;

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);

    let wx: number;
    let wz: number;
    if (spec.axis === 'x') {
      wx = spec.center[0] + lx;
      wz = spec.center[1] + lz;
    } else {
      wx = spec.center[0] + lz;
      wz = spec.center[1] - lx;
    }

    const uNorm = lx / (spec.length * 0.5);
    const vNorm = lz / (spec.depth * 0.5);
    const skirtNoise =
      Math.sin(lx * 0.032 + spec.seed) * 0.14 +
      Math.cos(lx * 0.075 - spec.seed * 1.9) * 0.08;
    const vShifted = Math.min(1, Math.abs(vNorm) + Math.max(0, skirtNoise));
    const depthBell = Math.max(0, Math.cos(vShifted * Math.PI * 0.5));
    const endTaper = Math.max(0, Math.min(1, (1 - Math.abs(uNorm)) * 2.6));

    const ridge = ridgedMultiOctave(lx, lz, spec.seed);
    const crestBoost = 0.4 + 0.9 * Math.pow(ridge, 1.08);
    const rawH = spec.maxHeight * Math.pow(depthBell, 1.32) * endTaper * crestBoost;
    const y = depthBell < 0.03 || endTaper < 0.03 ? -0.35 : rawH - 0.35;

    pos.setXYZ(i, wx, y, wz);

    const noiseShift = (ridge - 0.5) * 2.0;
    const hColor = y + noiseShift;

    if (y < 15) {
      const t = Math.max(0, Math.min(1, y / 15));
      tmpColor.lerpColors(pineLow, pineHigh, t);
      if (y > 10.5) {
        tmpColor.lerp(rockLow, ((y - 10.5) / 4.5) * 0.5);
      }
    } else if (hColor < snowline) {
      const t = Math.max(0, Math.min(1, (hColor - 15) / Math.max(1, snowline - 15)));
      tmpColor.lerpColors(rockLow, rockHigh, t);
    } else {
      const t = Math.max(0, Math.min(1, (hColor - snowline) / 7.0));
      tmpColor.lerpColors(snowShadow, snowPeak, t);
      if (y < snowline + 1.6) {
        tmpColor.lerp(rockHigh, Math.max(0, 1 - (y - snowline) / 1.6) * 0.22);
      }
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-resolution 3D sculpted Grenoble Alps valley panorama in Apple Maps
 * topographic styling — perimeter rim ranges (Chartreuse, Belledonne,
 * Vercors, Oisans) framing the open valley basin.
 */
export function AlpineMountains({ mode, scenario }: AlpineMountainsProps) {
  const isCold = scenario === 'cold';

  const geometries = useMemo(
    () => RANGES.map((spec) => ({ id: spec.id, geo: buildRangeGeometry(spec, isCold) })),
    [isCold],
  );

  useEffect(
    () => () => {
      geometries.forEach((entry) => entry.geo.dispose());
    },
    [geometries],
  );

  if (mode === 'wireframe') {
    return (
      <group key="alpine-wireframe">
        {geometries.map(({ id, geo }) => (
          <group key={id}>
            <mesh geometry={geo}>
              <meshBasicMaterial
                color="#0b1120"
                polygonOffset
                polygonOffsetFactor={1}
                polygonOffsetUnits={1}
              />
            </mesh>
            <mesh geometry={geo}>
              <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.35} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  return (
    <group key="alpine-realistic">
      {geometries.map(({ id, geo }) => (
        <mesh key={id} geometry={geo} receiveShadow castShadow>
          <meshStandardMaterial vertexColors roughness={0.86} metalness={0.02} />
        </mesh>
      ))}
    </group>
  );
}

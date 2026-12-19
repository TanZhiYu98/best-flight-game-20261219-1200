// terrain.js — the channel the mail flies down: where its centre runs, how the crosswind blows along it,
// and how high the shore stands. flight/sortie use these for collision and scene.js uses the very same
// functions for drawing, so what you see is what you hit.

export const FLAT_HALF = 105;
export const SLOPE_HALF = 165;
export const CLIFF_HEIGHT = 95;
export const LOSE_HALF = 220;
export const CLIFF_FADE_START = 3500;
export const CLIFF_FADE_END = 3800;
export const SPAWN_Z = -400;

// channel centre at z: gate centres joined linearly, held at 0 at the spawn and again on the straight final
export function channelX(C, z) {
  const gates = C.gates;
  if (z <= SPAWN_Z) return 0;
  if (z <= gates[0].z) {
    const t = (z - SPAWN_Z) / (gates[0].z - SPAWN_Z);
    return gates[0].x * t;
  }
  for (let i = 1; i < gates.length; i++) {
    if (z <= gates[i].z) {
      const a = gates[i - 1];
      const b = gates[i];
      return a.x + (b.x - a.x) * ((z - a.z) / (b.z - a.z));
    }
  }
  return gates[gates.length - 1].x;
}

// signed crosswind m/s at z: full strength to gate 12, then tapering linearly to zero at the threshold
export function windAt(C, z) {
  const last = C.gates[C.gates.length - 1].z;
  if (z <= last || C.wind === 0) return C.wind;
  if (z >= C.strip.start) return 0;
  const taper = (z - last) / (C.strip.start - last);
  return C.wind * (1 - taper);
}

// how much of the cliff wall still stands at z (it melts away at the island)
export function cliffScale(z) {
  if (z <= CLIFF_FADE_START) return 1;
  if (z >= CLIFF_FADE_END) return 0;
  return (CLIFF_FADE_END - z) / (CLIFF_FADE_END - CLIFF_FADE_START);
}

// height of the shore above the water at lateral offset d from the channel centre
export function wallHeight(d, z) {
  const a = Math.abs(d);
  let h = 0;
  if (a > SLOPE_HALF) h = CLIFF_HEIGHT;
  else if (a > FLAT_HALF) h = (CLIFF_HEIGHT * (a - FLAT_HALF)) / (SLOPE_HALF - FLAT_HALF);
  return h * cliffScale(z);
}

// collision surface: the shared height of the ground (0 on water and on the strip)
export function shoreHeight(C, x, z) {
  return wallHeight(x - channelX(C, z), z);
}

// what a contact at (x, z) would be: 'strip', 'water', 'slope' (the wall between the shoals and the rim) or 'plateau'
export function surfaceAt(C, x, z) {
  if (onStrip(C, x, z)) return 'strip';
  const h = shoreHeight(C, x, z);
  if (h <= 0) return 'water';
  return Math.abs(x - channelX(C, z)) >= SLOPE_HALF ? 'plateau' : 'slope';
}

export function onStrip(C, x, z) {
  const s = C.strip;
  return z >= s.start && z <= s.end && Math.abs(x) <= s.halfWidth;
}

export function groundClearance(C, S) {
  return S.h - shoreHeight(C, S.x, S.z);
}

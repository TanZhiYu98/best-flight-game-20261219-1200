// missions.js — every table of Tidewing Express: routes, planes, weather, contracts, modes, and the
// course builder that turns a pick (route, plane, contract, mode) into one read-only course C.
// Pure data and arithmetic: no DOM, no clocks, no randomness beyond the seed it is handed.

export const GATE_COUNT = 12;
export const GATE_SPACING = 260;
export const GATE_RADIUS = 32;
export const GATE_HEIGHTS = [90, 90, 78, 60, 55, 55, 60, 65, 76, 70, 60, 60];
export const MARK_Z = [780, 1820, 3310];
export const MARK_BANK = 135;
export const STRIP = { start: 3920, aim: 4120, end: 4600, halfWidth: 40 };
export const DEFAULT_SEED = 417;
export const SPRINT_TICKS = 80 * 60;
export const SPRINT_HITS = 8;

export const MARK_KINDS = {
  L: { name: 'Striped lighthouse', short: 'lighthouse' },
  B: { name: 'Arch bridge', short: 'bridge' },
  W: { name: 'Wind farm', short: 'wind farm' },
  H: { name: 'Hangars', short: 'hangars' },
  D: { name: 'Dock cranes', short: 'cranes' },
  F: { name: 'Sea stacks', short: 'sea stacks' },
};

// chart: where the route's numbered dot sits on the board chart (0..1 of the chart panel): a loose 4 x 3 scatter
export const ROUTES = [
  { id: 'pearl-reach', name: 'Pearl Reach', bearing: 360, weather: 0, knots: '333443233', marks: 'LBD', chart: [0.13, 0.16] },
  { id: 'gull-ferry', name: 'Gull Ferry', bearing: 90, weather: 1, knots: '344321223', marks: 'BDL', chart: [0.38, 0.2] },
  { id: 'pine-narrows', name: 'Pine Narrows', bearing: 40, weather: 2, knots: '322344543', marks: 'FLH', chart: [0.64, 0.14] },
  { id: 'saffron-bar', name: 'Saffron Bar', bearing: 120, weather: 3, knots: '345432123', marks: 'WDL', chart: [0.88, 0.2] },
  { id: 'kelp-steps', name: 'Kelp Steps', bearing: 210, weather: 4, knots: '321234543', marks: 'DFB', chart: [0.87, 0.52] },
  { id: 'blue-quarry', name: 'Blue Quarry', bearing: 270, weather: 5, knots: '343212343', marks: 'HWF', chart: [0.88, 0.84] },
  { id: 'salt-ladder', name: 'Salt Ladder', bearing: 150, weather: 0, knots: '345654323', marks: 'BLW', chart: [0.63, 0.8] },
  { id: 'copper-inlet', name: 'Copper Inlet', bearing: 60, weather: 1, knots: '321012343', marks: 'LHF', chart: [0.38, 0.84] },
  { id: 'orca-cut', name: 'Orca Cut', bearing: 320, weather: 2, knots: '345432101', marks: 'FBL', chart: [0.13, 0.82] },
  { id: 'beacon-bend', name: 'Beacon Bend', bearing: 180, weather: 3, knots: '321234565', marks: 'DBW', chart: [0.13, 0.5] },
  { id: 'spray-sound', name: 'Spray Sound', bearing: 240, weather: 4, knots: '343210123', marks: 'WHD', chart: [0.38, 0.52] },
  { id: 'glacier-key', name: 'Glacier Key', bearing: 300, weather: 5, knots: '323456543', marks: 'HFL', chart: [0.62, 0.49] },
];

// top and stall in m/s; agility scales response rates; burn scales fuel use; shape names the drawn silhouette.
export const PLANES = [
  { id: 'tern', name: 'Tern', top: 80, stall: 32, agility: 1, burn: 1, silhouette: 'straight twin, high tail', shape: 'tern' },
  { id: 'skiff', name: 'Skiff', top: 72, stall: 28, agility: 1.15, burn: 0.87, silhouette: 'short single, floats', shape: 'skiff' },
  { id: 'petrel', name: 'Petrel', top: 86, stall: 35, agility: 1.2, burn: 1.08, silhouette: 'swept twin, tip tanks', shape: 'petrel' },
  { id: 'parcel', name: 'Parcel', top: 75, stall: 30, agility: 0.85, burn: 0.92, silhouette: 'wide box belly, twin fins', shape: 'parcel' },
  { id: 'swift', name: 'Swift', top: 90, stall: 36, agility: 1.1, burn: 1.12, silhouette: 'tapered single, V tail', shape: 'swift' },
  { id: 'heron', name: 'Heron', top: 78, stall: 29, agility: 0.95, burn: 0.9, silhouette: 'long wing, twin booms', shape: 'heron' },
];

// wind: signed crosswind m/s (+ pushes right). Colours feed the painter; art names the weather's own motif.
export const WEATHERS = [
  { id: 'sun', name: 'Sun', wind: 0, art: 'jade shoals', skyTop: '#64C8DE', skyLow: '#E4F6EC', haze: '#CFEDE6', sea: '#137F89', seaDeep: '#0C5F6E', shallow: '#43BFB4',
    litFace: '#E3B56B', shadeFace: '#8B5B4A', plateau: '#7DAA5B', pine: '#1D5A44', ridge: ['#9CCBC6', '#79B3B3', '#4F8E9A'], cloud: '#FFFFFF', cloudBelly: '#B9DCE6', sun: '#FFF1B8' },
  { id: 'trade', name: 'Trade', wind: 6, art: 'turquoise and cloud streamers', skyTop: '#64C8DE', skyLow: '#E1F5F0', haze: '#C8EBE8', sea: '#117F8C', seaDeep: '#0A5E70', shallow: '#3FC9C0',
    litFace: '#E8B866', shadeFace: '#8A5848', plateau: '#79A957', pine: '#1B5742', ridge: ['#A0D0CE', '#7BB8BC', '#4D8F9E'], cloud: '#FFFFFF', cloudBelly: '#B2D9E6', sun: '#FFF3C4' },
  { id: 'mist', name: 'Mist', wind: -2, art: 'pale haze', skyTop: '#8FC9D6', skyLow: '#EAF3EF', haze: '#DDEBE8', sea: '#2C8791', seaDeep: '#1E6A78', shallow: '#6CC3BE',
    litFace: '#D9BE8C', shadeFace: '#7E6558', plateau: '#8DAE74', pine: '#2D6350', ridge: ['#BFD8D6', '#A5C6C8', '#86AEB6'], cloud: '#F4F8F5', cloudBelly: '#C9DAD9', sun: '#F7F3DD' },
  { id: 'dusk', name: 'Dusk', wind: 3, art: 'apricot disc', skyTop: '#5D9DC8', skyLow: '#F8D3A4', haze: '#F2C9A2', sea: '#16727F', seaDeep: '#0B4F62', shallow: '#4FB6A8',
    litFace: '#F3A867', shadeFace: '#7A4A55', plateau: '#8DA45A', pine: '#274E3F', ridge: ['#E5B79F', '#C28E9C', '#7B6B94'], cloud: '#FFE3C2', cloudBelly: '#D9A0A0', sun: '#FFB46B' },
  { id: 'rain', name: 'Rain', wind: -5, art: 'slate squall', skyTop: '#5F7C93', skyLow: '#BFD0D2', haze: '#A9BFC3', sea: '#1B6471', seaDeep: '#124857', shallow: '#4B9FA1',
    litFace: '#B7A27C', shadeFace: '#5E5256', plateau: '#6E9468', pine: '#1F4A3F', ridge: ['#8EA7AF', '#6F8C98', '#52717F'], cloud: '#9FB0BA', cloudBelly: '#5E7384', sun: '#DDE6E6' },
  { id: 'snow', name: 'Snow', wind: 4, art: 'white ridges and flakes', skyTop: '#7DBBDA', skyLow: '#EDF7F9', haze: '#DDEEF2', sea: '#1A7C91', seaDeep: '#115B73', shallow: '#62C1CD',
    litFace: '#F2F8FA', shadeFace: '#8EA4B8', plateau: '#E6F1F4', pine: '#2A5A57', ridge: ['#D9ECF3', '#BDD9E6', '#97BDD2'], cloud: '#FFFFFF', cloudBelly: '#C3DAE8', sun: '#FFFFFF' },
];

// Contracts: sites are gate numbers (1-based). win is read by sortie.js; window is the action envelope.
export const CONTRACTS = [
  { id: 'ring', name: 'Ring mail', kind: 'ring', need: 9, sites: [], goal: 'Clear 9 of 12 rings, then land', decision: 'Centre rings for bonus, or skip one' },
  { id: 'cargo', name: 'Cargo drop', kind: 'cargo', need: 2, sites: [5, 9], goal: 'Drop mail at depots 5 and 9, then land',
    decision: 'Low and slow over the depot pad', window: { len: 140, lat: 40, hMin: 40, hMax: 85, vMax: 62 }, verb: 'Release' },
  { id: 'strip', name: 'Short strip', kind: 'strip', need: 0, sites: [], goal: 'Touch within 70 m of the aim bars, lateral ≤10 m, sink ≤3.2 m/s',
    decision: 'Judge the descent with the aim bars', aimTol: 70, latTol: 10, sinkTol: 3.2, preciseTol: 30 },
  { id: 'canyon', name: 'Canyon run', kind: 'canyon', need: 3, sites: [], goal: 'Hit 3 of rings 4-7 at ≤65 m and ≥180 km/h, then land',
    decision: 'Stay low between the rock walls', ceiling: 65, minSpeed: 50, span: [4, 7] },
  { id: 'rescue', name: 'Sea rescue', kind: 'rescue', need: 2, sites: [4, 8], goal: 'Send a lifeline to rafts 4 and 8, then land',
    decision: 'Slow and low over the raft', window: { len: 140, lat: 32, hMin: 25, hMax: 55, vMax: 48 }, verb: 'Throw line' },
];

export const MODES = [
  { id: 'dispatch', name: 'Dispatch', blurb: 'Land safe, keep fuel for points' },
  { id: 'sprint', name: 'Sprint', blurb: '8 rings and a safe landing in 80 s' },
  { id: 'practice', name: 'Practice', blurb: 'Unlimited fuel, no quota' },
];

export function defaultPick() {
  return { route: 0, plane: 0, contract: 0, mode: 0 };
}

export function missionCount() {
  return ROUTES.length * CONTRACTS.length;
}

export function ringCount() {
  return ROUTES.length * GATE_COUNT;
}

export function landmarkCount() {
  return ROUTES.reduce((n, r) => n + r.marks.length, 0);
}

export function missionKey(pick) {
  return pick.route + '.' + pick.contract + '.' + pick.plane + '.' + pick.mode;
}

// "Route / Contract / Plane / Mode", the one-line name of a mission for status text and the text hook
export function missionTitle(pick) {
  return [ROUTES[pick.route].name, CONTRACTS[pick.contract].name, PLANES[pick.plane].name, MODES[pick.mode].name].join(' / ');
}

export function runwayLabel(route) {
  const n = Math.round(route.bearing / 10) % 36;
  return 'Runway ' + String(n === 0 ? 36 : n).padStart(2, '0');
}

export function gateOffset(route, i) {
  // gates 2..10 follow the route digits; gate 1, 11 and 12 stay centred
  if (i < 2 || i > 10) return 0;
  return (Number(route.knots[i - 2]) - 3) * 24;
}

export function wrapIndex(i, n) {
  return ((i % n) + n) % n;
}

export function cyclePick(pick, field, step) {
  const sizes = { route: ROUTES.length, plane: PLANES.length, contract: CONTRACTS.length, mode: MODES.length };
  const next = { route: pick.route, plane: pick.plane, contract: pick.contract, mode: pick.mode };
  next[field] = wrapIndex(pick[field] + step, sizes[field]);
  return next;
}

// "Next" after a win cycles contracts first, then routes.
export function nextPick(pick) {
  const contract = pick.contract + 1;
  if (contract < CONTRACTS.length) return { route: pick.route, plane: pick.plane, contract, mode: pick.mode };
  return { route: wrapIndex(pick.route + 1, ROUTES.length), plane: pick.plane, contract: 0, mode: pick.mode };
}

// compact numeric limits of the two precision contracts, read from the contract numbers so HUD and board never drift.
// Only Dispatch enforces them (Sprint and Practice have no contract job). Empty for the other contracts.
export function contractRules(contract) {
  if (contract.kind === 'canyon') return ['Rings ' + contract.span[0] + '-' + contract.span[1] + ': height ≤' + contract.ceiling + ' m', 'Speed ≥' + Math.round(contract.minSpeed * 3.6) + ' km/h'];
  if (contract.kind === 'strip') return ['Touch within ' + contract.aimTol + ' m of aim', 'Lateral ≤' + contract.latTol + ' m · sink ≤' + contract.sinkTol.toFixed(1) + ' m/s'];
  return [];
}

function goalFor(pick) {
  const contract = CONTRACTS[pick.contract];
  if (pick.mode === 1) return 'Sprint: ' + SPRINT_HITS + ' rings and a safe landing in 80 s';
  if (pick.mode === 2) return 'Practice: no quota, land safely on the strip';
  return contract.goal;
}

export function makeCourse(pick, seed) {
  const route = ROUTES[pick.route];
  const plane = PLANES[pick.plane];
  const contract = CONTRACTS[pick.contract];
  const mode = MODES[pick.mode];
  const weather = WEATHERS[route.weather];
  const gates = [];
  for (let i = 1; i <= GATE_COUNT; i++) {
    gates.push({ id: i, x: gateOffset(route, i), z: GATE_SPACING * i, h: GATE_HEIGHTS[i - 1], r: GATE_RADIUS });
  }
  const marks = route.marks.split('').map((kind, k) => ({ kind, x: k % 2 === 0 ? MARK_BANK : -MARK_BANK, z: MARK_Z[k] }));
  const sites = pick.mode === 0 ? contract.sites.map((id) => ({ id, kind: contract.kind, x: gates[id - 1].x, z: gates[id - 1].z })) : [];
  return {
    pick: { route: pick.route, plane: pick.plane, contract: pick.contract, mode: pick.mode },
    route, plane, weather, contract, mode, seed,
    goal: goalFor(pick),
    bearing: route.bearing,
    wind: weather.wind,
    gates, marks, sites,
    strip: { start: STRIP.start, aim: STRIP.aim, end: STRIP.end, halfWidth: STRIP.halfWidth },
    runway: runwayLabel(route),
  };
}

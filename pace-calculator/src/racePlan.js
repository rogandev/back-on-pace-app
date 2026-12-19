import { KM_PER_MILE, parseTimeInput } from "./paceMath.js";

export const STORAGE_KEY = "back-on-pace.race-day.v1";
export const RACE_DISTANCES = { "5K": 5, "10K": 10, Half: 21.0975, Marathon: 42.195 };
const TIME_TOLERANCE = 0.00001;
const DISPLAY_TOLERANCE = 0.5;

export function newRacePlan(goal = "9:00") {
  return { distance: "26.2188", preset: "Marathon", mode: "pace", pace: goal, finish: "", groups: [], splits: {}, balanced: false, locked: false };
}

export function distanceForPreset(preset) {
  return Object.hasOwn(RACE_DISTANCES, preset) ? RACE_DISTANCES[preset] / KM_PER_MILE : undefined;
}

export function raceDistance(plan) {
  return distanceForPreset(plan.preset) ?? (String(plan.distance).trim() ? Number(plan.distance) : NaN);
}

function validSeconds(value, max) {
  return Number.isFinite(value) && value > 0 && value <= max;
}

export function planRace(plan) {
  const distance = raceDistance(plan);
  if (!Number.isFinite(distance) || distance < 0.01 || distance > 500) return { error: "Enter a race distance from 0.01 to 500 miles." };
  const goal = parseTimeInput(plan.mode === "finish" ? plan.finish : plan.pace);
  if (!validSeconds(goal, plan.mode === "finish" ? 999 * 3600 : 3599)) {
    return { error: "Enter a valid goal pace or finish time." };
  }

  const goalSeconds = plan.mode === "finish" ? goal : distance * goal;
  const goalPace = goalSeconds / distance;
  if (!validSeconds(goalPace, 3599)) return { error: "Goal pace must be under one hour per mile." };

  const count = Math.ceil(distance);
  const assigned = new Map();
  for (const group of plan.groups) {
    if (!Number.isInteger(group.from) || !Number.isInteger(group.to) || group.from < 1 || group.to > count || group.from > group.to || !validSeconds(group.pace, 3599)) {
      return { error: "Every range must be inside the race distance and use a valid pace." };
    }
    for (let i = group.from; i <= group.to; i += 1) {
      if (assigned.has(i)) return { error: "Pace groups cannot overlap." };
      assigned.set(i, group.pace);
    }
  }
  for (const [key, pace] of Object.entries(plan.splits)) {
    const i = Number(key);
    if (!Number.isInteger(i) || i < 1 || i > count || !validSeconds(pace, 3599)) return { error: "Check the edited split." };
    assigned.set(i, pace);
  }

  let editedTime = 0;
  let unassignedDistance = 0;
  for (let i = 1; i <= count; i += 1) {
    const miles = Math.min(i, distance) - i + 1;
    if (assigned.has(i)) editedTime += miles * assigned.get(i);
    else unassignedDistance += miles;
  }

  const balancePace = unassignedDistance ? (goalSeconds - editedTime) / unassignedDistance : null;
  const canBalance = validSeconds(balancePace, 3599);
  const useBalance = plan.balanced && canBalance;
  const basePace = useBalance ? balancePace : goalPace;
  let elapsed = 0;
  const rows = Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const start = index;
    const marker = Math.min(number, distance);
    const miles = marker - start;
    const pace = assigned.get(number) ?? basePace;
    elapsed += pace * miles;
    return { number, start, marker, miles, pace, elapsed, custom: Object.hasOwn(plan.splits, number) };
  });
  const delta = elapsed - goalSeconds;
  return {
    distance, goalSeconds, goalPace, rows, projected: elapsed, delta, unassignedDistance, balancePace,
    canBalance, useBalance,
    canLock: delta <= TIME_TOLERANCE && delta >= -DISPLAY_TOLERANCE,
  };
}

export function withPaceGroup(plan, inputs, replaceIndex = null) {
  const { from: first, to: last, pace: paceInput } = inputs;
  const from = Number(first);
  const to = Number(last);
  const pace = parseTimeInput(paceInput);
  const count = Math.ceil(raceDistance(plan));
  if (!Number.isFinite(count) || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || from > to || to > count) {
    return { error: "Choose a valid start and end split within the race." };
  }
  if (!validSeconds(pace, 3599)) return { error: "Enter a valid pace for this range." };
  const groups = plan.groups.filter((_, i) => i !== replaceIndex);
  if (groups.some((other) => from <= other.to && to >= other.from)) {
    return { error: "That range overlaps an existing pace group. Edit or remove that group first." };
  }
  return { plan: { ...plan, groups: [...groups, { from, to, pace }].sort((a, b) => a.from - b.from) } };
}

export function withSplitPace(plan, split, input) {
  const pace = parseTimeInput(input);
  if (!Number.isInteger(split) || split < 1 || split > Math.ceil(raceDistance(plan)) || !validSeconds(pace, 3599)) {
    return { error: "Enter a valid split pace." };
  }
  return { plan: { ...plan, splits: { ...plan.splits, [split]: pace } } };
}

export function readRacePlan(storage, fallback) {
  try {
    const stored = JSON.parse(storage.getItem(STORAGE_KEY));
    if (!stored || !Array.isArray(stored.groups) || !stored.splits
      || typeof stored.splits !== "object" || Array.isArray(stored.splits)
      || typeof stored.distance !== "string" || typeof stored.pace !== "string"
      || typeof stored.finish !== "string" || !["pace", "finish"].includes(stored.mode)) return fallback;
    if (!stored.groups.every((group) => group && typeof group === "object")) return fallback;
    return { ...stored, locked: Boolean(stored.locked && planRace(stored).canLock) };
  } catch {
    return fallback;
  }
}

import type { Profile, Targets, WeightEntry, Session, SetLog } from "./db";

export const pad = (n: number) => String(n).padStart(2, "0");

export function dateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayStr = () => dateStr(new Date());

export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

/** Week starts on Saturday (gym culture in the region). Returns YYYY-MM-DD of that Saturday. */
export function weekStart(s: string): string {
  const d = parseDate(s);
  const diff = (d.getDay() + 1) % 7; // Sat=6 -> 0, Sun=0 -> 1, ... Fri=5 -> 6
  d.setDate(d.getDate() - diff);
  return dateStr(d);
}

export function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export const KG_PER_LB = 0.45359237;
export const toDisplayWeight = (kg: number, unit: "kg" | "lb") =>
  unit === "kg" ? kg : kg / KG_PER_LB;
export const fromDisplayWeight = (v: number, unit: "kg" | "lb") =>
  unit === "kg" ? v : v * KG_PER_LB;

/** Simple editable defaults (Mifflin-St Jeor + fixed activity), not coaching. */
export function computeTargets(p: Profile): Targets {
  const bmr =
    10 * p.startWeight + 6.25 * p.height - 5 * p.age + (p.gender === "male" ? 5 : -161);
  const tdee = bmr * 1.45;
  const adj = { fat_loss: -450, muscle_gain: 300, maintain: 0, recomp: -150 }[p.goal];
  const kcal = Math.round((tdee + adj) / 10) * 10;
  const protein = Math.round(p.startWeight * 1.8);
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}

export interface WeekAvg {
  week: string; // start date (Saturday)
  avg: number;
  count: number;
}

export function weeklyAverages(entries: WeightEntry[]): WeekAvg[] {
  const map = new Map<string, { sum: number; count: number }>();
  for (const e of entries) {
    const w = weekStart(e.date);
    const cur = map.get(w) ?? { sum: 0, count: 0 };
    cur.sum += e.weight;
    cur.count += 1;
    map.set(w, cur);
  }
  return [...map.entries()]
    .map(([week, { sum, count }]) => ({ week, avg: round1(sum / count), count }))
    .sort((a, b) => a.week.localeCompare(b.week));
}

/** Consecutive-day streaks over a set of active dates. */
export function streaks(dates: Set<string>): { current: number; longest: number } {
  if (dates.size === 0) return { current: 0, longest: 0 };
  const sorted = [...dates].sort();
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addDays(sorted[i - 1], 1) === sorted[i]) run += 1;
    else run = 1;
    longest = Math.max(longest, run);
  }
  // current streak: count back from today (or yesterday, so today doesn't break it early)
  let current = 0;
  let cursor = todayStr();
  if (!dates.has(cursor)) cursor = addDays(cursor, -1);
  while (dates.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

/** Best (heaviest) set per date for one exercise → chart points. */
export function topSetSeries(logs: SetLog[]): { date: string; weight: number }[] {
  const map = new Map<string, number>();
  for (const l of logs) {
    if (l.weight > (map.get(l.date) ?? 0)) map.set(l.date, l.weight);
  }
  return [...map.entries()]
    .map(([date, weight]) => ({ date, weight }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function totalVolume(logs: SetLog[]): number {
  return logs.reduce((s, l) => s + l.weight * l.reps, 0);
}

/** Sessions per week label for consistency bars, last n weeks. */
export function sessionsPerWeek(sessions: Session[], nWeeks: number): { week: string; count: number }[] {
  const start = weekStart(todayStr());
  const out: { week: string; count: number }[] = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const w = addDays(start, -7 * i);
    const end = addDays(w, 6);
    const count = sessions.filter((s) => s.date >= w && s.date <= end).length;
    out.push({ week: w, count });
  }
  return out;
}

export function download(filename: string, text: string, type = "application/json") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

import Dexie, { type Table } from "dexie";

export type Goal = "fat_loss" | "muscle_gain" | "maintain" | "recomp";
export type Gender = "male" | "female";

export interface Profile {
  name: string;
  age: number;
  gender: Gender;
  height: number; // cm
  startWeight: number; // kg
  goal: Goal;
  targetWeight?: number; // kg
  daysPerWeek: number;
  workoutDays: number[]; // 0=Sun .. 6=Sat
  hasProgram: boolean;
  onboarded: boolean;
  createdAt: string;
}

export interface Targets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Settings {
  lang: "ar" | "en";
  theme: "light" | "dark" | "system";
  unit: "kg" | "lb";
}

export interface Program {
  id?: number;
  name: string;
  createdAt: string;
}

export interface Exercise {
  id?: number;
  programId: number;
  name: string;
  muscle: string;
  day: string; // program day label, e.g. "اليوم 1" or "Push"
  sets: number;
  reps: string; // "8-12"
  warmupSets: number;
  restSec: number;
  favorite: 0 | 1;
  notes?: string;
}

export interface Session {
  id?: number;
  date: string; // YYYY-MM-DD
  day: string; // program day label
  startedAt: number;
  endedAt?: number;
  rating?: number; // 1-5
  notes?: string;
}

export interface SetLog {
  id?: number;
  sessionId: number;
  exerciseId: number;
  date: string;
  setNo: number;
  weight: number; // kg
  reps: number;
  note?: string;
}

export interface Ingredient {
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealPlan {
  id?: number;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  createdAt: string;
}

export interface Meal {
  id?: number;
  planId: number;
  name: string;
  method: "manual" | "ingredients";
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  ingredients: Ingredient[];
  days: number[]; // weekdays meal applies to; [] = every day
  order: number;
}

export interface MealLog {
  id?: number;
  date: string;
  mealId: number;
}

export interface WeightEntry {
  id?: number;
  date: string; // unique
  weight: number; // kg
}

export interface InBodyReport {
  id?: number;
  date: string;
  weight?: number;
  fatPct?: number;
  muscleMass?: number;
  visceral?: number;
  water?: number;
  bmr?: number;
  notes?: string;
}

export interface KV {
  key: string;
  value: unknown;
}

class MedaalDB extends Dexie {
  kv!: Table<KV, string>;
  programs!: Table<Program, number>;
  exercises!: Table<Exercise, number>;
  sessions!: Table<Session, number>;
  setLogs!: Table<SetLog, number>;
  mealPlans!: Table<MealPlan, number>;
  meals!: Table<Meal, number>;
  mealLogs!: Table<MealLog, number>;
  weights!: Table<WeightEntry, number>;
  inbody!: Table<InBodyReport, number>;

  constructor() {
    super("medaal");
    this.version(1).stores({
      kv: "key",
      exercises: "++id, name, muscle, day, favorite",
      sessions: "++id, date, day",
      setLogs: "++id, sessionId, exerciseId, date",
      meals: "++id, name, order",
      mealLogs: "++id, date, mealId, [date+mealId]",
      weights: "++id, &date",
      inbody: "++id, date",
    });
    this.version(2)
      .stores({
        kv: "key",
        programs: "++id, name",
        exercises: "++id, name, muscle, day, favorite, programId",
        sessions: "++id, date, day",
        setLogs: "++id, sessionId, exerciseId, date",
        mealPlans: "++id, name",
        meals: "++id, name, order, planId",
        mealLogs: "++id, date, mealId, [date+mealId]",
        weights: "++id, &date",
        inbody: "++id, date",
      })
      .upgrade(async (tx) => {
        // fold existing v1 data into a default plan + default program
        const now = new Date().toISOString();
        const targetsRow = await tx.table("kv").get("targets");
        const t = (targetsRow?.value as Targets) ?? { kcal: 2200, protein: 140, carbs: 220, fat: 65 };
        const planId = (await tx.table("mealPlans").add({ name: "خطتي الأساسية", ...t, createdAt: now })) as number;
        await tx.table("meals").toCollection().modify((m: Meal) => {
          m.planId = planId;
        });
        const programId = (await tx.table("programs").add({ name: "برنامجي", createdAt: now })) as number;
        await tx.table("exercises").toCollection().modify((e: Exercise) => {
          e.programId = programId;
        });
        await tx.table("kv").put({ key: "activeMealPlanId", value: planId });
        await tx.table("kv").put({ key: "activeProgramId", value: programId });
      });
  }
}

export const db = new MedaalDB();

export async function getKV<T>(key: string): Promise<T | undefined> {
  const row = await db.kv.get(key);
  return row?.value as T | undefined;
}

export async function setKV(key: string, value: unknown) {
  await db.kv.put({ key, value });
}

export const DEFAULT_SETTINGS: Settings = { lang: "ar", theme: "system", unit: "kg" };

/** Full backup as a single JSON object. */
export async function exportAll() {
  const [kv, programs, exercises, sessions, setLogs, mealPlans, meals, mealLogs, weights, inbody] =
    await Promise.all([
      db.kv.toArray(),
      db.programs.toArray(),
      db.exercises.toArray(),
      db.sessions.toArray(),
      db.setLogs.toArray(),
      db.mealPlans.toArray(),
      db.meals.toArray(),
      db.mealLogs.toArray(),
      db.weights.toArray(),
      db.inbody.toArray(),
    ]);
  return {
    app: "medaal",
    version: 2,
    exportedAt: new Date().toISOString(),
    data: { kv, programs, exercises, sessions, setLogs, mealPlans, meals, mealLogs, weights, inbody },
  };
}

export async function importAll(payload: { app?: string; data?: Record<string, unknown[]> }) {
  if (payload?.app !== "medaal" || !payload.data) throw new Error("bad-backup");
  const d = payload.data as {
    kv: KV[]; programs?: Program[]; exercises: Exercise[]; sessions: Session[]; setLogs: SetLog[];
    mealPlans?: MealPlan[]; meals: Meal[]; mealLogs: MealLog[]; weights: WeightEntry[]; inbody: InBodyReport[];
  };
  await db.transaction("rw", db.tables, async () => {
    for (const t of db.tables) await t.clear();
    await db.kv.bulkPut(d.kv ?? []);
    await db.programs.bulkPut(d.programs ?? []);
    await db.exercises.bulkPut(d.exercises ?? []);
    await db.sessions.bulkPut(d.sessions ?? []);
    await db.setLogs.bulkPut(d.setLogs ?? []);
    await db.mealPlans.bulkPut(d.mealPlans ?? []);
    await db.meals.bulkPut(d.meals ?? []);
    await db.mealLogs.bulkPut(d.mealLogs ?? []);
    await db.weights.bulkPut(d.weights ?? []);
    await db.inbody.bulkPut(d.inbody ?? []);
  });
}

export async function resetAll() {
  await db.transaction("rw", db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}

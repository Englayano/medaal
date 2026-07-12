import type { Exercise, Ingredient, Meal } from "./db";

/* ---------- header aliases ---------- */

export const WORKOUT_ALIASES: Record<string, string[]> = {
  name: ["name", "exercise", "التمرين", "اسم التمرين", "تمرين", "الاسم"],
  muscle: ["muscle", "muscle group", "العضلة", "المجموعة العضلية", "عضلة", "العضلة المستهدفة"],
  sets: ["sets", "working sets", "جولات", "الجولات", "مجموعات", "المجموعات"],
  reps: ["reps", "rep range", "reps range", "تكرارات", "التكرارات", "عدات", "العدات"],
  warmup: ["warmup", "warm-up", "warmup sets", "warm up", "w.u sets", "w.u", "wu sets", "إحماء", "الإحماء", "جولات الإحماء"],
  rest: ["rest", "rest time", "rest (sec)", "راحة", "الراحة", "وقت الراحة"],
  day: ["day", "program day", "اليوم", "يوم", "اليوم التدريبي"],
  rir: ["rir"],
  notes: ["notes", "note", "ملاحظات", "ملاحظة", "تعليمات"],
};

export const MEAL_ALIASES: Record<string, string[]> = {
  name: ["name", "meal", "الوجبة", "اسم الوجبة", "وجبة", "الاسم"],
  kcal: ["kcal", "calories", "cal", "السعرات", "سعرات", "سعرة"],
  protein: ["protein", "البروتين", "بروتين"],
  carbs: ["carbs", "carbohydrates", "الكربوهيدرات", "كربوهيدرات", "كارب", "الكارب"],
  fat: ["fat", "fats", "الدهون", "دهون"],
  days: ["days", "الأيام", "أيام", "اليوم"],
};

const AR_DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const AR_DAYS_SHORT = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const EN_DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const EN_DAYS_SHORT = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** hamza/ya-insensitive Arabic normalization for fuzzy day matching */
const normAr = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").trim().toLowerCase();

function normKey(k: string, aliases: Record<string, string[]>): string | null {
  const low = String(k).trim().toLowerCase();
  for (const [std, list] of Object.entries(aliases)) {
    if (list.some((a) => a.toLowerCase() === low)) return std;
  }
  return null;
}

function normalizeRow(raw: Record<string, unknown>, aliases: Record<string, string[]>): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const nk = normKey(k, aliases);
    if (nk) r[nk] = v;
  }
  return r;
}

/** Find the real header row anywhere in the first 15 rows (coach files put titles above it). */
function findHeader(
  grid: unknown[][],
  aliases: Record<string, string[]>,
  required: string
): { idx: number; keys: (string | null)[] } | null {
  for (let i = 0; i < Math.min(grid.length, 15); i++) {
    const keys = (grid[i] ?? []).map((c) => (c == null ? null : normKey(String(c), aliases)));
    const matched = keys.filter(Boolean);
    if (matched.length >= 2 && keys.includes(required)) return { idx: i, keys };
  }
  return null;
}

function gridToObjects(grid: unknown[][], header: { idx: number; keys: (string | null)[] }): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (let i = header.idx + 1; i < grid.length; i++) {
    const row = grid[i] ?? [];
    const obj: Record<string, unknown> = {};
    header.keys.forEach((k, col) => {
      if (k && row[col] != null && String(row[col]).trim() !== "") obj[k] = row[col];
    });
    if (Object.keys(obj).length > 0) out.push(obj);
  }
  return out;
}

/* ---------- value parsing ---------- */

/** "2-3 min" → 150s · "1.5-2 min" → 105s · 90 → 90s · 2 → 120s */
function parseRestSec(v: unknown): number {
  if (v == null || v === "" || v === "-") return 90;
  if (typeof v === "number") return v <= 10 ? Math.round(v * 60) : Math.round(v);
  const s = String(v);
  const nums = (s.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (nums.length === 0) return 90;
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  const minutes = /min|دقيقة|دقائق/i.test(s) || avg <= 10;
  return Math.round(minutes ? avg * 60 : avg);
}

/** Infer muscle group from the exercise name when no muscle column exists. Order matters. */
const MUSCLE_PATTERNS: [RegExp, string][] = [
  [/leg raise|crunch|plank|dead ?bug|torso|rotation|ab wheel|sit ?up|بطن/i, "core"],
  [/calf|calves|سمانة/i, "calves"],
  [/glute|hip thrust|kick ?back|مؤخرة/i, "glutes"],
  [/squat|\bleg\b|legs|lunge|sldl|\brdl\b|adduct|abduct|quad|hamstring|رجل|ارجل|أرجل|سكوات/i, "legs"],
  [/\blat\b|pull ?down|pull ?up|\brow\b|deadlift|ظهر|سحب/i, "back"],
  [/chest|bench|incline|\bfly\b|pec deck|صدر/i, "chest"],
  [/triceps|push ?down|overhead ext|skull|dips|ترايسبس/i, "triceps"],
  [/biceps|curl|preacher|بايسبس/i, "biceps"],
  [/shoulder|lateral|\bdelt\b|face pull|shrug|كتف|اكتاف|أكتاف/i, "shoulders"],
  [/treadmill|bike|cardio|كارديو|مشي/i, "cardio"],
];

function inferMuscle(name: string): string {
  for (const [re, m] of MUSCLE_PATTERNS) if (re.test(name)) return m;
  return "other";
}

const hasDigit = (v: unknown) => /\d/.test(String(v ?? ""));

/* ---------- rows → exercises ---------- */

export function rowsToExercises(
  rows: Record<string, unknown>[],
  fallbackDay: string,
  programId: number
): Omit<Exercise, "id">[] {
  const out: Omit<Exercise, "id">[] = [];
  for (const raw of rows) {
    const r = raw.name !== undefined || raw.sets !== undefined ? raw : normalizeRow(raw, WORKOUT_ALIASES);
    const name = String(r.name ?? "").trim();
    if (!name) continue;
    // placeholder rows like "تمرين 8 (غير محدد)" with "-" everywhere
    if (/غير محدد/.test(name)) continue;
    if (r.sets !== undefined && r.reps !== undefined && !hasDigit(r.sets) && !hasDigit(r.reps)) continue;

    const noteParts: string[] = [];
    if (r.rir != null && String(r.rir).trim() !== "" && String(r.rir) !== "-") noteParts.push(`RIR ${r.rir}`);
    if (r.notes != null && String(r.notes).trim() !== "") noteParts.push(String(r.notes).trim());

    out.push({
      programId,
      name,
      muscle: r.muscle != null && String(r.muscle).trim() !== "" ? String(r.muscle).trim() : inferMuscle(name),
      day: String(r.day ?? fallbackDay).trim() || fallbackDay,
      sets: hasDigit(r.sets) ? Number(String(r.sets).match(/\d+/)?.[0]) || 3 : 3,
      reps: r.reps != null && String(r.reps).trim() !== "" && String(r.reps) !== "-" ? String(r.reps).trim() : "8-12",
      warmupSets: hasDigit(r.warmup) ? Number(String(r.warmup).match(/\d+/)?.[0]) || 0 : 0,
      restSec: parseRestSec(r.rest),
      favorite: 0,
      notes: noteParts.length ? noteParts.join(" · ") : undefined,
    });
  }
  return out;
}

/* ---------- rows → meals ---------- */

function parseDays(v: unknown): number[] {
  if (v == null) return [];
  if (Array.isArray(v)) return v.map(Number).filter((n) => n >= 0 && n <= 6);
  const s = String(v).trim();
  if (!s) return [];
  const out = new Set<number>();
  for (const part of s.split(/[\s,،;/]+/)) {
    const p = normAr(part);
    if (!p || p === "و") continue;
    const n = Number(p);
    if (!Number.isNaN(n) && n >= 0 && n <= 6) {
      out.add(n);
      continue;
    }
    for (const list of [AR_DAYS, AR_DAYS_SHORT, EN_DAYS, EN_DAYS_SHORT]) {
      const i = list.findIndex((d) => {
        const nd = normAr(d);
        return nd === p || p.includes(nd) || (`ال${nd}` === p);
      });
      if (i !== -1) {
        out.add(i);
        break;
      }
    }
  }
  return [...out].sort();
}

export function rowsToMeals(rows: Record<string, unknown>[], planId: number, startOrder: number): Omit<Meal, "id">[] {
  const out: Omit<Meal, "id">[] = [];
  for (const raw of rows) {
    const r = raw.name !== undefined || raw.kcal !== undefined ? raw : normalizeRow(raw, MEAL_ALIASES);
    const name = String(r.name ?? "").trim();
    if (!name) continue;
    out.push({
      planId,
      name,
      method: "manual",
      kcal: Math.round(Number(r.kcal ?? 0) || 0),
      protein: Number(r.protein ?? 0) || 0,
      carbs: Number(r.carbs ?? 0) || 0,
      fat: Number(r.fat ?? 0) || 0,
      ingredients: (r.ingredients as Ingredient[] | undefined) ?? [],
      days: Array.isArray(r.days) ? (r.days as number[]) : parseDays(r.days),
      order: startOrder + out.length,
    });
  }
  return out;
}

/**
 * Coach-style diet sheets: vertical blocks —
 *   "Meal 1" / "وجبة 1"
 *   "- ingredient [qty]" lines
 *   macro header row (السعرات، البروتين، …)
 *   numbers row
 * Days come from the sheet name ("الاحد الاثنين الخميس الجمعة").
 */
function blockMealsFromGrid(grid: unknown[][], sheetName: string): Record<string, unknown>[] {
  const days = parseDays(sheetName);
  const out: Record<string, unknown>[] = [];
  let current: { label: string; ingredients: string[] } | null = null;
  let awaitingNumbers = false;

  for (const row of grid) {
    const c0 = String(row?.[0] ?? "").trim();
    if (/^(meal|وجبة)\s*\d*\s*$/i.test(c0)) {
      current = { label: c0, ingredients: [] };
      awaitingNumbers = false;
      continue;
    }
    if (!current) continue;
    if (/^[-•]/.test(c0)) {
      current.ingredients.push(c0.replace(/^[-•]\s*/, ""));
      continue;
    }
    if (normKey(c0, MEAL_ALIASES) === "kcal") {
      awaitingNumbers = true;
      continue;
    }
    if (awaitingNumbers && hasDigit(row?.[0])) {
      out.push({
        name: current.label,
        kcal: Number(row[0]) || 0,
        protein: Number(row[1]) || 0,
        carbs: Number(row[2]) || 0,
        fat: Number(row[3]) || 0,
        days,
        ingredients: current.ingredients.map((n) => ({ name: n, kcal: 0, protein: 0, carbs: 0, fat: 0 })),
      });
      current = null;
      awaitingNumbers = false;
    }
  }
  return out;
}

/* ---------- PDF (structured template: one row per line, columns separated by |) ---------- */

async function pdfToRows(file: File, aliases: Record<string, string[]>): Promise<Record<string, unknown>[]> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;

  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // group text items into lines by y position
    const byY: { y: number; items: { x: number; str: string }[] }[] = [];
    for (const it of content.items as { str?: string; transform?: number[] }[]) {
      const str = it.str?.trim();
      if (!str || !it.transform) continue;
      const y = it.transform[5];
      const x = it.transform[4];
      let row = byY.find((r) => Math.abs(r.y - y) <= 3);
      if (!row) {
        row = { y, items: [] };
        byY.push(row);
      }
      row.items.push({ x, str });
    }
    byY.sort((a, b) => b.y - a.y);
    for (const row of byY) {
      lines.push(row.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(" ").trim());
    }
  }

  const tabular = lines.map((l) => l.split("|").map((c) => c.trim())).filter((cells) => cells.length >= 2);
  if (tabular.length === 0) return [];

  const stdKeys = Object.keys(aliases);
  const headerCells = tabular[0];
  const headerMap = headerCells.map((c) => normKey(c, aliases));
  const hasHeader = headerMap.filter(Boolean).length >= 2;

  const dataRows = hasHeader ? tabular.slice(1) : tabular;
  const keysInOrder = hasHeader ? headerMap : stdKeys.map((k) => k as string | null);

  return dataRows.map((cells) => {
    const obj: Record<string, unknown> = {};
    cells.forEach((cell, i) => {
      const key = keysInOrder[i];
      if (key) obj[key] = cell;
    });
    return obj;
  });
}

/* ---------- spreadsheet → grids ---------- */

async function fileToGrids(file: File): Promise<{ name: string; grid: unknown[][] }[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  return wb.SheetNames.map((name) => ({
    name,
    grid: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: null }),
  }));
}

/* ---------- public API ---------- */

export async function parseWorkoutFile(
  file: File,
  fallbackDay: string,
  programId: number
): Promise<Omit<Exercise, "id">[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "json") {
    const arr = JSON.parse(await file.text());
    if (!Array.isArray(arr)) throw new Error("bad");
    return rowsToExercises(arr.map((r) => normalizeRow(r, WORKOUT_ALIASES)), fallbackDay, programId);
  }
  if (ext === "pdf") {
    return rowsToExercises(await pdfToRows(file, WORKOUT_ALIASES), fallbackDay, programId);
  }
  const sheets = await fileToGrids(file);
  const out: Omit<Exercise, "id">[] = [];
  for (const { name, grid } of sheets) {
    const header = findHeader(grid, WORKOUT_ALIASES, "name");
    if (!header) continue; // glossary / schedule / cardio sheets have no exercise header
    const rows = gridToObjects(grid, header);
    // multi-sheet files: the sheet name IS the program day (unless rows carry their own day column)
    const day = sheets.length > 1 ? name : fallbackDay;
    out.push(...rowsToExercises(rows, day, programId));
  }
  return out;
}

export async function parseMealFile(file: File, planId: number, startOrder: number): Promise<Omit<Meal, "id">[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "json") {
    const arr = JSON.parse(await file.text());
    if (!Array.isArray(arr)) throw new Error("bad");
    return rowsToMeals(arr.map((r) => normalizeRow(r, MEAL_ALIASES)), planId, startOrder);
  }
  if (ext === "pdf") {
    return rowsToMeals(await pdfToRows(file, MEAL_ALIASES), planId, startOrder);
  }
  const sheets = await fileToGrids(file);
  const out: Omit<Meal, "id">[] = [];
  for (const { name, grid } of sheets) {
    // flat table with a name column first…
    const header = findHeader(grid, MEAL_ALIASES, "name");
    if (header) {
      out.push(...rowsToMeals(gridToObjects(grid, header), planId, startOrder + out.length));
      continue;
    }
    // …otherwise coach-style vertical meal blocks with days in the sheet name
    out.push(...rowsToMeals(blockMealsFromGrid(grid, name), planId, startOrder + out.length));
  }
  return out;
}

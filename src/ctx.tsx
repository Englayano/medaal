import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  db, setKV, DEFAULT_SETTINGS,
  type Profile, type Settings, type Targets, type MealPlan, type Program,
} from "./db";
import { I18nContext, dicts, type Lang } from "./i18n";

interface AppCtx {
  profile: Profile | undefined;
  settings: Settings;
  targets: Targets;
  plans: MealPlan[];
  programs: Program[];
  activePlan: MealPlan | undefined;
  activeProgram: Program | undefined;
  loaded: boolean;
  saveProfile: (p: Profile) => Promise<void>;
  saveSettings: (s: Partial<Settings>) => Promise<void>;
  saveTargets: (t: Targets) => Promise<void>;
  setActivePlan: (id: number) => Promise<void>;
  setActiveProgram: (id: number) => Promise<void>;
}

const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

const DEFAULT_TARGETS: Targets = { kcal: 2200, protein: 140, carbs: 220, fat: 65 };

// module-level lock so overlapping effect invocations can't both create defaults
let ensuringDefaults = false;

export function AppProvider({ children }: { children: ReactNode }) {
  const kvRows = useLiveQuery(async () => {
    const [profile, settings, targets, activePlanId, activeProgramId, plans, programs] = await Promise.all([
      db.kv.get("profile"),
      db.kv.get("settings"),
      db.kv.get("targets"),
      db.kv.get("activeMealPlanId"),
      db.kv.get("activeProgramId"),
      db.mealPlans.toArray(),
      db.programs.toArray(),
    ]);
    return {
      profile: profile?.value as Profile | undefined,
      settings: { ...DEFAULT_SETTINGS, ...((settings?.value as Settings) ?? {}) },
      kvTargets: (targets?.value as Targets) ?? DEFAULT_TARGETS,
      activePlanId: activePlanId?.value as number | undefined,
      activeProgramId: activeProgramId?.value as number | undefined,
      plans,
      programs,
      loaded: true,
    };
  }, []);

  const settings = kvRows?.settings ?? DEFAULT_SETTINGS;
  const lang: Lang = settings.lang;

  // safety net: a completed profile must always have one plan + one program (e.g. old backups).
  // Runs inside ONE rw transaction so concurrent invocations serialize and never duplicate.
  useEffect(() => {
    if (!kvRows?.loaded || !kvRows.profile?.onboarded) return;
    const planOk = kvRows.plans.length > 0 && kvRows.plans.some((p) => p.id === kvRows.activePlanId);
    const progOk = kvRows.programs.length > 0 && kvRows.programs.some((p) => p.id === kvRows.activeProgramId);
    if ((planOk && progOk) || ensuringDefaults) return;
    ensuringDefaults = true;
    db.transaction("rw", db.mealPlans, db.programs, db.kv, async () => {
      const now = new Date().toISOString();
      const [plans, programs, apRow, agRow, tRow] = await Promise.all([
        db.mealPlans.toArray(),
        db.programs.toArray(),
        db.kv.get("activeMealPlanId"),
        db.kv.get("activeProgramId"),
        db.kv.get("targets"),
      ]);
      const targets = (tRow?.value as Targets) ?? DEFAULT_TARGETS;
      if (plans.length === 0) {
        const id = (await db.mealPlans.add({ name: dicts[lang].defaultPlanName, ...targets, createdAt: now })) as number;
        await db.kv.put({ key: "activeMealPlanId", value: id });
      } else if (!plans.some((p) => p.id === (apRow?.value as number | undefined))) {
        await db.kv.put({ key: "activeMealPlanId", value: plans[0].id });
      }
      if (programs.length === 0) {
        const id = (await db.programs.add({ name: dicts[lang].defaultProgramName, createdAt: now })) as number;
        await db.kv.put({ key: "activeProgramId", value: id });
      } else if (!programs.some((p) => p.id === (agRow?.value as number | undefined))) {
        await db.kv.put({ key: "activeProgramId", value: programs[0].id });
      }
    }).finally(() => {
      ensuringDefaults = false;
    });
  }, [kvRows?.loaded, kvRows?.profile?.onboarded, kvRows?.plans, kvRows?.programs, kvRows?.activePlanId, kvRows?.activeProgramId]);

  // apply theme + direction to document
  useEffect(() => {
    const apply = () => {
      const dark =
        settings.theme === "dark" ||
        (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      const meta = document.querySelector('meta[name="theme-color"]');
      meta?.setAttribute("content", dark ? "#0d0d0f" : "#f2f2ef");
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    // chevron/back icon flip for RTL
    document.documentElement.style.setProperty("--chev", lang === "ar" ? "none" : "scaleX(-1)");
    document.documentElement.style.setProperty("--flip", "none");
  }, [lang]);

  const i18n = useMemo(
    () => ({
      lang,
      dir: (lang === "ar" ? "rtl" : "ltr") as "rtl" | "ltr",
      t: dicts[lang],
      setLang: (l: Lang) => void setKV("settings", { ...settings, lang: l }),
    }),
    [lang, settings]
  );

  const value: AppCtx = useMemo(() => {
    const plans = kvRows?.plans ?? [];
    const programs = kvRows?.programs ?? [];
    const activePlan = plans.find((p) => p.id === kvRows?.activePlanId) ?? plans[0];
    const activeProgram = programs.find((p) => p.id === kvRows?.activeProgramId) ?? programs[0];
    const targets: Targets = activePlan
      ? { kcal: activePlan.kcal, protein: activePlan.protein, carbs: activePlan.carbs, fat: activePlan.fat }
      : kvRows?.kvTargets ?? DEFAULT_TARGETS;
    return {
      profile: kvRows?.profile,
      settings,
      targets,
      plans,
      programs,
      activePlan,
      activeProgram,
      loaded: !!kvRows?.loaded,
      saveProfile: (p) => setKV("profile", p),
      saveSettings: (s) => setKV("settings", { ...settings, ...s }),
      saveTargets: async (t) => {
        if (activePlan?.id) await db.mealPlans.update(activePlan.id, t);
        else await setKV("targets", t);
      },
      setActivePlan: (id) => setKV("activeMealPlanId", id),
      setActiveProgram: (id) => setKV("activeProgramId", id),
    };
  }, [kvRows, settings]);

  return (
    <Ctx.Provider value={value}>
      <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>
    </Ctx.Provider>
  );
}

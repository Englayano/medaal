import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { useApp } from "../ctx";
import { useT } from "../i18n";
import { Ring } from "../components/charts";
import { ProgressBar } from "../components/ui";
import { IcDumbbell, IcMeal, IcScale, IcBody, IcChevron, IcFlame, IcTrophy } from "../components/icons";
import { todayStr, addDays, weekStart, weeklyAverages, round1, streaks, toDisplayWeight } from "../utils";
import type { Tab } from "../App";

/** Map today's weekday to a program-day label (nth workout day of the week → nth program day). */
export function programDayForDate(
  date: string,
  workoutDays: number[],
  dayLabels: string[]
): string | null {
  const wd = new Date(date + "T12:00:00").getDay();
  const idx = [...workoutDays].sort().indexOf(wd);
  if (idx === -1 || dayLabels.length === 0) return null;
  return dayLabels[idx % dayLabels.length];
}

export default function Home({ goTo }: { goTo: (t: Tab) => void }) {
  const { profile, targets, settings, activePlan, activeProgram } = useApp();
  const { t, lang } = useT();
  const today = todayStr();
  const unit = settings.unit;

  const data = useLiveQuery(async () => {
    const [exercises, todaySessions, meals, todayLogs, yLogs, weights, inbody, recentSessions, setLogs] =
      await Promise.all([
        db.exercises.toArray(),
        db.sessions.where("date").equals(today).toArray(),
        db.meals.toArray(),
        db.mealLogs.where("date").equals(today).toArray(),
        db.mealLogs.where("date").equals(addDays(today, -1)).toArray(),
        db.weights.toArray(),
        db.inbody.orderBy("date").last(),
        db.sessions.toArray(),
        db.setLogs.toArray(),
      ]);
    return { exercises, todaySessions, meals, todayLogs, yLogs, weights, inbody, recentSessions, setLogs };
  }, [today]);

  if (!data || !profile) return <div className="page" />;

  // always driven by the ACTIVE program & ACTIVE meal plan
  const wd = new Date().getDay();
  const yWd = (wd + 6) % 7;
  const planMeals = data.meals.filter((m) => m.planId === activePlan?.id);
  const todayMealsList = planMeals.filter((m) => m.days.length === 0 || m.days.includes(wd));
  const yMeals = planMeals.filter((m) => m.days.length === 0 || m.days.includes(yWd));
  const progExercises = data.exercises.filter((e) => e.programId === activeProgram?.id);

  const dayLabels = [...new Set(progExercises.map((e) => e.day))];
  const todayDay = programDayForDate(today, profile.workoutDays, dayLabels);
  const todayExercises = todayDay ? progExercises.filter((e) => e.day === todayDay) : [];
  const workoutDone = data.todaySessions.some((s) => s.endedAt);

  // nutrition
  const checkedIds = new Set(data.todayLogs.map((l) => l.mealId));
  const consumed = todayMealsList
    .filter((m) => checkedIds.has(m.id!))
    .reduce(
      (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );

  // weekly weight
  const avgs = weeklyAverages(data.weights);
  const thisWeek = avgs.find((a) => a.week === weekStart(today));
  const prevWeek = avgs.length >= 2 ? avgs[avgs.length - 2] : undefined;
  const lastAvg = avgs[avgs.length - 1];

  // insights
  const insights: { icon: React.ReactNode; text: string }[] = [];
  const trainDates = new Set(data.recentSessions.filter((s) => s.endedAt).map((s) => s.date));
  const st = streaks(trainDates);
  if (workoutDone) insights.push({ icon: <IcDumbbell size={18} />, text: t.ins_workoutDoneToday });
  if (st.current >= 2) insights.push({ icon: <IcFlame size={18} />, text: t.ins_trainStreak(st.current) });
  if (yMeals.length > 0 && data.yLogs.length >= yMeals.length)
    insights.push({ icon: <IcMeal size={18} />, text: t.ins_allMealsYesterday });
  // new PR in the last 2 days: a set heavier than anything logged before it
  {
    const recentCut = addDays(today, -1);
    const prByEx = new Map<number, { name: string }>();
    for (const l of data.setLogs) {
      if (l.date < recentCut || l.weight <= 0) continue;
      const prevMax = Math.max(
        0,
        ...data.setLogs.filter((o) => o.exerciseId === l.exerciseId && o.date < l.date).map((o) => o.weight)
      );
      if (prevMax > 0 && l.weight > prevMax && !prByEx.has(l.exerciseId)) {
        const ex = data.exercises.find((e) => e.id === l.exerciseId);
        if (ex) prByEx.set(l.exerciseId, { name: ex.name });
      }
    }
    for (const { name } of prByEx.values())
      insights.push({ icon: <IcTrophy size={18} />, text: t.ins_newPR(name) });
  }
  if (avgs.length >= 2) {
    const diff = round1(avgs[avgs.length - 1].avg - avgs[avgs.length - 2].avg);
    if (diff <= -0.1) insights.push({ icon: <IcScale size={18} />, text: t.ins_weightDown(Math.abs(diff).toFixed(1)) });
    else if (diff >= 0.1) insights.push({ icon: <IcScale size={18} />, text: t.ins_weightUp(diff.toFixed(1)) });
  }
  if (!data.weights.some((w) => w.date === today))
    insights.push({ icon: <IcScale size={18} />, text: t.ins_noWeightToday });
  if (insights.length === 0) insights.push({ icon: <IcFlame size={18} />, text: t.ins_welcome });

  const d = new Date();
  const dateLine = `${t.wd[d.getDay()]}، ${d.getDate()} ${t.months[d.getMonth()]}`;
  const uLabel = unit === "kg" ? t.kg : t.lb;

  return (
    <div className="page">
      <div className="spread" style={{ margin: "8px 4px 4px" }}>
        <div>
          <div className="muted">{dateLine}</div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 900 }}>
            {t.greeting}، {profile.name.split(" ")[0]} 👋
          </h1>
        </div>
        <img src="/icons/icon-192.png" alt="" style={{ width: 46, height: 46, borderRadius: 14, background: "#fff", border: "1px solid var(--line)" }} />
      </div>

      {/* insights */}
      <div style={{ display: "flex", gap: 10, overflowX: "auto", padding: "12px 2px", margin: "0 -16px", paddingInline: 16, scrollbarWidth: "none" }}>
        {insights.map((ins, i) => (
          <div
            key={i}
            className="card"
            style={{
              marginTop: 0,
              minWidth: insights.length > 1 ? 240 : "100%",
              padding: "13px 16px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              background: i === 0 ? "var(--accent-soft)" : "var(--surface)",
            }}
          >
            <span style={{ color: "var(--ink)", flexShrink: 0 }}>{ins.icon}</span>
            <span style={{ fontSize: "0.86rem", fontWeight: 500, lineHeight: 1.45 }}>{ins.text}</span>
          </div>
        ))}
      </div>

      {/* today's workout */}
      <div className="card card-press" onClick={() => goTo("workouts")} style={{ cursor: "pointer" }}>
        <div className="spread">
          <div className="row">
            <div className="icon-btn" style={{ background: "var(--ink)", color: "var(--bg)", border: "none" }}>
              <IcDumbbell size={20} />
            </div>
            <div>
              <div className="stat-label">{t.todayWorkout}</div>
              <div style={{ fontWeight: 900, fontSize: "1.1rem" }}>
                {todayDay ? todayDay : t.restDay}
              </div>
              {todayDay && (
                <div className="muted">
                  {todayExercises.length} {t.exercisesCount}
                  {workoutDone && " · ✓"}
                </div>
              )}
            </div>
          </div>
          {todayDay && !workoutDone && <span className="btn btn-accent btn-sm">{t.startWorkout}</span>}
          {!todayDay && <span style={{ fontSize: "1.4rem" }}>🧘</span>}
        </div>
      </div>

      {/* nutrition */}
      <div className="card card-press mt12" onClick={() => goTo("meals")} style={{ cursor: "pointer" }}>
        <div className="stat-label mb8">{t.nutritionProgress}</div>
        <div className="row" style={{ gap: 18 }}>
          <Ring value={consumed.kcal} max={targets.kcal} size={92}>
            <div style={{ fontWeight: 900, fontSize: "1.05rem", lineHeight: 1 }}>{Math.max(0, targets.kcal - consumed.kcal)}</div>
            <div className="stat-label" style={{ fontSize: "0.62rem" }}>{t.remaining}</div>
          </Ring>
          <div className="grow">
            {(
              [
                [t.protein, consumed.protein, targets.protein, "var(--protein)"],
                [t.carbs, consumed.carbs, targets.carbs, "var(--carbs)"],
                [t.fat, consumed.fat, targets.fat, "var(--fatc)"],
              ] as [string, number, number, string][]
            ).map(([label, v, m, c]) => (
              <div key={label} style={{ marginBottom: 8 }}>
                <div className="spread" style={{ marginBottom: 3 }}>
                  <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--ink-2)" }}>{label}</span>
                  <span style={{ fontSize: "0.75rem", color: "var(--ink-3)" }}>
                    {Math.round(v)} / {m}g
                  </span>
                </div>
                <ProgressBar value={v} max={m} color={c} />
              </div>
            ))}
          </div>
        </div>
        <div className="muted mt8">
          {t.mealsDone(todayMealsList.filter((m) => checkedIds.has(m.id!)).length, todayMealsList.length)}
        </div>
      </div>

      {/* weight + inbody */}
      <div className="grid-2 mt12">
        <div className="card card-press" onClick={() => goTo("weight")} style={{ cursor: "pointer", marginTop: 0 }}>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <IcScale size={17} />
            <span className="stat-label">{t.weeklyAvg}</span>
          </div>
          {lastAvg ? (
            <>
              <div className="stat-num">
                {round1(toDisplayWeight((thisWeek ?? lastAvg).avg, unit))}
                <span style={{ fontSize: "0.85rem", fontWeight: 500, color: "var(--ink-3)" }}> {uLabel}</span>
              </div>
              {prevWeek && (
                <div
                  style={{
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    color:
                      avgs[avgs.length - 1].avg < prevWeek.avg
                        ? "var(--good)"
                        : avgs[avgs.length - 1].avg > prevWeek.avg
                        ? "var(--warn)"
                        : "var(--ink-3)",
                  }}
                >
                  {round1(toDisplayWeight(avgs[avgs.length - 1].avg - prevWeek.avg, unit)) > 0 ? "+" : ""}
                  {round1(toDisplayWeight(avgs[avgs.length - 1].avg - prevWeek.avg, unit))} {uLabel} {t.vsLastWeek}
                </div>
              )}
            </>
          ) : (
            <div className="muted">{t.noData}</div>
          )}
        </div>
        <div className="card card-press" onClick={() => goTo("weight")} style={{ cursor: "pointer", marginTop: 0 }}>
          <div className="row" style={{ gap: 8, marginBottom: 6 }}>
            <IcBody size={17} />
            <span className="stat-label">{t.latestInbody}</span>
          </div>
          {data.inbody ? (
            <>
              <div className="stat-num">
                {data.inbody.fatPct != null ? `${data.inbody.fatPct}%` : data.inbody.weight != null ? round1(toDisplayWeight(data.inbody.weight, unit)) : "—"}
                {data.inbody.fatPct != null && (
                  <span style={{ fontSize: "0.85rem", fontWeight: 500, color: "var(--ink-3)" }}> {t.bodyFat}</span>
                )}
              </div>
              <div className="muted">{data.inbody.date}</div>
            </>
          ) : (
            <div className="muted">{t.noData}</div>
          )}
        </div>
      </div>

      {/* today's meals quick list */}
      <div className="section-title">
        {t.todayMeals}
        <button className="link" onClick={() => goTo("meals")}>{t.viewAll}</button>
      </div>
      <div className="card" style={{ padding: "6px 16px" }}>
        {todayMealsList.length === 0 && <div className="muted" style={{ padding: "12px 0" }}>{t.noMealsYet}</div>}
        {todayMealsList.slice(0, 4).map((m) => (
          <div className="list-item" key={m.id}>
            <span style={{ opacity: checkedIds.has(m.id!) ? 1 : 0.35 }}>{checkedIds.has(m.id!) ? "✅" : "⬜"}</span>
            <div className="grow">
              <div style={{ fontWeight: 600, textDecoration: checkedIds.has(m.id!) ? "line-through" : "none", opacity: checkedIds.has(m.id!) ? 0.6 : 1 }}>
                {m.name}
              </div>
            </div>
            <span className="muted">{m.kcal} {t.kcal}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

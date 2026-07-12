import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { useApp } from "../ctx";
import { useT } from "../i18n";
import { Sheet, Seg, Empty } from "../components/ui";
import { LineChart, BarChart } from "../components/charts";
import { IcChart, IcChevron, IcTrophy, IcFlame, IcDumbbell, IcMeal, IcScale, IcBody } from "../components/icons";
import { todayStr, weeklyAverages, sessionsPerWeek, round1, toDisplayWeight, streaks, dateStr, addDays, weekStart } from "../utils";

export default function Stats() {
  const { t } = useT();
  const [view, setView] = useState<"overview" | "calendar">("overview");

  return (
    <div className="page">
      <h1 className="page-title">{t.stats}</h1>
      <div className="mb16">
        <Seg
          options={[
            { value: "overview" as const, label: t.overview },
            { value: "calendar" as const, label: t.calendar },
          ]}
          value={view}
          onChange={setView}
        />
      </div>
      {view === "overview" ? <Overview /> : <CalendarView />}
    </div>
  );
}

/* ================= overview ================= */

function Overview() {
  const { settings, activePlan } = useApp();
  const { t } = useT();
  const unit = settings.unit;
  const uLabel = unit === "kg" ? t.kg : t.lb;
  const [exId, setExId] = useState<number | null>(null);

  const data = useLiveQuery(async () => {
    const [weights, sessions, setLogs, exercises, inbody, meals, mealLogs] = await Promise.all([
      db.weights.orderBy("date").toArray(),
      db.sessions.toArray(),
      db.setLogs.toArray(),
      db.exercises.toArray(),
      db.inbody.orderBy("date").toArray(),
      db.meals.toArray(),
      db.mealLogs.toArray(),
    ]);
    return { weights, sessions, setLogs, exercises, inbody, meals, mealLogs };
  }, []);

  const strengthSeries = useMemo(() => {
    if (!data || exId === null) return [];
    const logs = data.setLogs.filter((l) => l.exerciseId === exId);
    const m = new Map<string, number>();
    for (const l of logs) if (l.weight > (m.get(l.date) ?? 0)) m.set(l.date, l.weight);
    return [...m.entries()]
      .map(([date, w]) => ({ label: date.slice(5), value: toDisplayWeight(w, unit) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [data, exId, unit]);

  if (!data) return null;
  const { weights, sessions, setLogs, exercises, inbody, mealLogs } = data;
  const meals = data.meals.filter((m) => m.planId === activePlan?.id);

  const doneSessions = sessions.filter((s) => s.endedAt);
  const avgs = weeklyAverages(weights);

  // exercises that actually have logs (for strength selector)
  const loggedExIds = new Set(setLogs.map((l) => l.exerciseId));
  const loggedExercises = exercises.filter((e) => loggedExIds.has(e.id!));
  const currentEx = exId !== null ? exercises.find((e) => e.id === exId) : loggedExercises[0];
  if (exId === null && loggedExercises.length > 0) setExId(loggedExercises[0].id!);

  // most trained muscle / most performed exercise
  const exById = new Map(exercises.map((e) => [e.id!, e]));
  const muscleCount = new Map<string, number>();
  const exCount = new Map<number, Set<string>>();
  for (const l of setLogs) {
    const e = exById.get(l.exerciseId);
    if (e) muscleCount.set(e.muscle, (muscleCount.get(e.muscle) ?? 0) + 1);
    if (!exCount.has(l.exerciseId)) exCount.set(l.exerciseId, new Set());
    exCount.get(l.exerciseId)!.add(l.date);
  }
  const topMuscle = [...muscleCount.entries()].sort((a, b) => b[1] - a[1])[0];
  const topEx = [...exCount.entries()].sort((a, b) => b[1].size - a[1].size)[0];

  const monthPrefix = todayStr().slice(0, 7);
  const monthlyCount = doneSessions.filter((s) => s.date.startsWith(monthPrefix)).length;

  // PRs
  const prs = [...exCount.keys()]
    .map((id) => ({
      ex: exById.get(id),
      pr: Math.max(...setLogs.filter((l) => l.exerciseId === id).map((l) => l.weight)),
    }))
    .filter((x) => x.ex && x.pr > 0)
    .sort((a, b) => b.pr - a.pr)
    .slice(0, 6);

  // nutrition consistency: last 8 weeks adherence %
  const nutriWeeks = (() => {
    const start = weekStart(todayStr());
    const out: { label: string; value: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const w = addDays(start, -7 * i);
      let done = 0;
      let planned = 0;
      for (let day = 0; day < 7; day++) {
        const date = addDays(w, day);
        if (date > todayStr()) break;
        const wd = new Date(date + "T12:00:00").getDay();
        const dayMeals = meals.filter((m) => m.days.length === 0 || m.days.includes(wd));
        if (dayMeals.length === 0) continue;
        planned += dayMeals.length;
        const logged = mealLogs.filter((l) => l.date === date).length;
        done += Math.min(logged, dayMeals.length);
      }
      out.push({ label: w.slice(5), value: planned > 0 ? Math.round((done / planned) * 100) : 0 });
    }
    return out;
  })();

  const hasAnything = weights.length > 1 || doneSessions.length > 0 || inbody.length > 1 || setLogs.length > 0;

  return (
    <>
      {!hasAnything && (
        <div className="card">
          <Empty icon={<IcChart size={28} />} title={t.noData} />
        </div>
      )}

      {/* highlight tiles */}
      {(topMuscle || monthlyCount > 0) && (
        <div className="grid-2 mb12">
          <div className="card tc" style={{ marginTop: 0 }}>
            <div className="stat-num">{monthlyCount}</div>
            <div className="stat-label">{t.monthlyWorkouts}</div>
          </div>
          <div className="card tc" style={{ marginTop: 0 }}>
            <div className="stat-num" style={{ fontSize: "1.25rem" }}>
              {topMuscle ? (t.muscles[topMuscle[0]] ?? topMuscle[0]) : "—"}
            </div>
            <div className="stat-label">{t.mostTrainedMuscle}</div>
          </div>
        </div>
      )}
      {topEx && exById.get(topEx[0]) && (
        <div className="card mb12" style={{ padding: 14 }}>
          <div className="spread">
            <div>
              <div className="stat-label">{t.mostPerformedExercise}</div>
              <div style={{ fontWeight: 900 }}>{exById.get(topEx[0])!.name}</div>
            </div>
            <span className="badge accent">{topEx[1].size} {t.sessionsCount}</span>
          </div>
        </div>
      )}

      {/* weight progress */}
      {avgs.length > 1 && (
        <div className="card mb12">
          <div className="stat-label mb8">{t.weightProgress} · {t.weeklyAvgLabel}</div>
          <LineChart data={avgs.map((a) => ({ label: a.week.slice(5), value: toDisplayWeight(a.avg, unit) }))} unit={uLabel} />
        </div>
      )}

      {/* strength progress */}
      {loggedExercises.length > 0 && (
        <div className="card mb12">
          <div className="spread mb8">
            <span className="stat-label">{t.strengthProgress}</span>
            <select
              className="input"
              style={{ minHeight: 38, width: "auto", padding: "4px 12px", fontSize: "0.85rem", borderRadius: 999 }}
              value={exId ?? undefined}
              onChange={(e) => setExId(Number(e.target.value))}
            >
              {loggedExercises.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          {strengthSeries.length > 1 ? (
            <LineChart data={strengthSeries} unit={uLabel} />
          ) : (
            <div className="muted tc" style={{ padding: 16 }}>{t.noData}</div>
          )}
        </div>
      )}

      {/* body fat & muscle mass */}
      {inbody.filter((r) => r.fatPct != null).length > 1 && (
        <div className="card mb12">
          <div className="stat-label mb8">{t.bodyFat}</div>
          <LineChart
            data={inbody.filter((r) => r.fatPct != null).map((r) => ({ label: r.date.slice(5), value: r.fatPct! }))}
            unit="%"
            height={150}
          />
        </div>
      )}
      {inbody.filter((r) => r.muscleMass != null).length > 1 && (
        <div className="card mb12">
          <div className="stat-label mb8">{t.muscleMass}</div>
          <LineChart
            data={inbody.filter((r) => r.muscleMass != null).map((r) => ({ label: r.date.slice(5), value: toDisplayWeight(r.muscleMass!, unit) }))}
            unit={uLabel}
            height={150}
          />
        </div>
      )}

      {/* consistency */}
      {doneSessions.length > 0 && (
        <div className="card mb12">
          <div className="stat-label mb8">{t.trainingConsistency} · {t.perWeek}</div>
          <BarChart
            data={sessionsPerWeek(doneSessions, 8).map((w) => ({ label: w.week.slice(5), value: w.count }))}
            maxValue={7}
            height={140}
          />
        </div>
      )}
      {meals.length > 0 && nutriWeeks.some((w) => w.value > 0) && (
        <div className="card mb12">
          <div className="stat-label mb8">{t.nutritionConsistency} · %</div>
          <BarChart data={nutriWeeks} maxValue={100} unit="%" height={140} />
        </div>
      )}

      {/* PRs */}
      {prs.length > 0 && (
        <>
          <div className="section-title">{t.records}</div>
          <div className="card" style={{ padding: "4px 16px" }}>
            {prs.map((x) => (
              <div className="list-item" key={x.ex!.id}>
                <span style={{ color: "var(--accent)", display: "flex" }}><IcTrophy size={18} /></span>
                <div className="grow" style={{ fontWeight: 600 }}>{x.ex!.name}</div>
                <span style={{ fontWeight: 900 }}>
                  {round1(toDisplayWeight(x.pr, unit))} {uLabel}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/* ================= calendar ================= */

function CalendarView() {
  const { t, lang } = useT();
  const { settings, activePlan } = useApp();
  const today = todayStr();
  const [ym, setYm] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);

  const data = useLiveQuery(async () => {
    const [sessions, meals, mealLogs, weights, inbody, setLogs, exercises] = await Promise.all([
      db.sessions.toArray(),
      db.meals.toArray(),
      db.mealLogs.toArray(),
      db.weights.toArray(),
      db.inbody.toArray(),
      db.setLogs.toArray(),
      db.exercises.toArray(),
    ]);
    return { sessions, meals, mealLogs, weights, inbody, setLogs, exercises };
  }, []);

  if (!data) return null;
  const { sessions, mealLogs, weights, inbody } = data;
  const meals = data.meals.filter((m) => m.planId === activePlan?.id);

  const [year, month] = ym.split("-").map(Number);
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  // grid starts Saturday
  const lead = (first.getDay() + 1) % 7;

  const dayInfo = (date: string) => {
    const wd = new Date(date + "T12:00:00").getDay();
    const workout = sessions.some((s) => s.date === date && s.endedAt);
    const dayMeals = meals.filter((m) => m.days.length === 0 || m.days.includes(wd));
    const logged = mealLogs.filter((l) => l.date === date).length;
    const mealsDone = dayMeals.length > 0 && logged >= dayMeals.length;
    const weightLogged = weights.some((w) => w.date === date);
    const inbodyDone = inbody.some((r) => r.date === date);
    return { workout, mealsDone, weightLogged, inbodyDone, any: workout || mealsDone || weightLogged || inbodyDone };
  };

  // month adherence + streaks
  const monthDates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    if (ds <= today) monthDates.push(ds);
  }
  const activeDays = monthDates.filter((d) => dayInfo(d).any).length;
  const adherence = monthDates.length > 0 ? Math.round((activeDays / monthDates.length) * 100) : 0;

  const allActive = new Set<string>();
  for (const s of sessions) if (s.endedAt) allActive.add(s.date);
  for (const w of weights) allActive.add(w.date);
  for (const l of mealLogs) allActive.add(l.date);
  for (const r of inbody) allActive.add(r.date);
  const st = streaks(allActive);

  const prevMonth = () => {
    const d = new Date(year, month - 2, 1);
    setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const nextMonth = () => {
    const d = new Date(year, month, 1);
    setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const DOT_COLORS = { workout: "var(--accent)", meals: "var(--protein)", weight: "var(--carbs)", inbody: "var(--fatc)" };

  // reorder weekday header to start Saturday
  const wdOrder = [6, 0, 1, 2, 3, 4, 5];

  return (
    <>
      {/* streak tiles */}
      <div className="grid-3 mb12">
        <div className="card tc" style={{ padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "center", color: "var(--accent)" }}><IcFlame size={20} /></div>
          <div className="stat-num" style={{ fontSize: "1.3rem" }}>{st.current}</div>
          <div className="stat-label">{t.currentStreak}</div>
        </div>
        <div className="card tc" style={{ padding: 12, marginTop: 0 }}>
          <div style={{ display: "flex", justifyContent: "center" }}><IcTrophy size={20} /></div>
          <div className="stat-num" style={{ fontSize: "1.3rem" }}>{st.longest}</div>
          <div className="stat-label">{t.longestStreak}</div>
        </div>
        <div className="card tc" style={{ padding: 12, marginTop: 0 }}>
          <div style={{ display: "flex", justifyContent: "center" }}><IcChart size={20} /></div>
          <div className="stat-num" style={{ fontSize: "1.3rem" }}>{adherence}%</div>
          <div className="stat-label">{t.monthAdherence}</div>
        </div>
      </div>

      <div className="card">
        <div className="spread mb12">
          <button className="icon-btn" onClick={prevMonth} style={{ transform: lang === "ar" ? "none" : "scaleX(-1)" }}>
            <IcChevron size={17} />
          </button>
          <span style={{ fontWeight: 900, fontSize: "1.05rem" }}>
            {t.months[month - 1]} {year}
          </span>
          <button className="icon-btn" onClick={nextMonth} style={{ transform: lang === "ar" ? "scaleX(-1)" : "none" }}>
            <IcChevron size={17} />
          </button>
        </div>

        <div className="cal-grid mb8">
          {wdOrder.map((d) => (
            <div key={d} className="tc stat-label" style={{ fontSize: "0.68rem" }}>
              {t.wdShort[d]}
            </div>
          ))}
        </div>
        <div className="cal-grid">
          {Array.from({ length: lead }).map((_, i) => <div key={`x${i}`} />)}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const d = i + 1;
            const ds = `${ym}-${String(d).padStart(2, "0")}`;
            const info = dayInfo(ds);
            return (
              <button
                key={ds}
                className={`cal-cell in-month ${ds === today ? "today" : ""} ${selected === ds ? "sel" : ""}`}
                onClick={() => setSelected(ds)}
              >
                <span>{d}</span>
                <span className="dots">
                  {info.workout && <i style={{ background: DOT_COLORS.workout }} />}
                  {info.mealsDone && <i style={{ background: DOT_COLORS.meals }} />}
                  {info.weightLogged && <i style={{ background: DOT_COLORS.weight }} />}
                  {info.inbodyDone && <i style={{ background: DOT_COLORS.inbody }} />}
                </span>
              </button>
            );
          })}
        </div>

        {/* legend */}
        <div className="row mt12" style={{ flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          {(
            [
              [t.cal_workout, DOT_COLORS.workout],
              [t.cal_meals, DOT_COLORS.meals],
              [t.cal_weight, DOT_COLORS.weight],
              [t.cal_inbody, DOT_COLORS.inbody],
            ] as [string, string][]
          ).map(([label, c]) => (
            <span key={label} className="row" style={{ gap: 5, fontSize: "0.72rem", color: "var(--ink-3)" }}>
              <i style={{ width: 7, height: 7, borderRadius: "50%", background: c, display: "inline-block" }} />
              {label}
            </span>
          ))}
        </div>
      </div>

      {selected && <DayDetail date={selected} onClose={() => setSelected(null)} data={data} unit={settings.unit} />}
    </>
  );
}

function DayDetail({
  date,
  onClose,
  data,
  unit,
}: {
  date: string;
  onClose: () => void;
  data: {
    sessions: import("../db").Session[];
    meals: import("../db").Meal[];
    mealLogs: import("../db").MealLog[];
    weights: import("../db").WeightEntry[];
    inbody: import("../db").InBodyReport[];
    setLogs: import("../db").SetLog[];
    exercises: import("../db").Exercise[];
  };
  unit: "kg" | "lb";
}) {
  const { t } = useT();
  const uLabel = unit === "kg" ? t.kg : t.lb;
  const wd = new Date(date + "T12:00:00").getDay();

  const sessions = data.sessions.filter((s) => s.date === date && s.endedAt);
  const logs = data.setLogs.filter((l) => l.date === date);
  const exById = new Map(data.exercises.map((e) => [e.id!, e]));
  const checkedMealIds = new Set(data.mealLogs.filter((l) => l.date === date).map((l) => l.mealId));
  const dayMeals = data.meals.filter((m) => (m.days.length === 0 || m.days.includes(wd)) && checkedMealIds.has(m.id!));
  const weight = data.weights.find((w) => w.date === date);
  const reports = data.inbody.filter((r) => r.date === date);

  const empty = sessions.length === 0 && dayMeals.length === 0 && !weight && reports.length === 0;

  return (
    <Sheet open onClose={onClose} title={`${t.dayDetails} · ${date}`}>
      {empty && <p className="muted tc" style={{ padding: 20 }}>{t.nothingThisDay}</p>}

      {sessions.map((s) => {
        const sLogs = logs.filter((l) => l.sessionId === s.id);
        const exIds = [...new Set(sLogs.map((l) => l.exerciseId))];
        return (
          <div className="card mb8" key={s.id} style={{ padding: 14 }}>
            <div className="spread mb8">
              <span className="row" style={{ gap: 8, fontWeight: 900 }}>
                <IcDumbbell size={17} /> {s.day}
              </span>
              {s.rating && <span className="badge accent">{"★".repeat(s.rating)}</span>}
            </div>
            {exIds.map((id) => (
              <div key={id} className="muted" style={{ fontSize: "0.8rem", marginBottom: 2 }}>
                {exById.get(id)?.name ?? "—"}:{" "}
                {sLogs
                  .filter((l) => l.exerciseId === id)
                  .map((l) => `${round1(toDisplayWeight(l.weight, unit))}×${l.reps}`)
                  .join("، ")}
              </div>
            ))}
            {s.notes && <div className="muted mt8">"{s.notes}"</div>}
          </div>
        );
      })}

      {dayMeals.length > 0 && (
        <div className="card mb8" style={{ padding: 14 }}>
          <div className="row mb8" style={{ gap: 8, fontWeight: 900 }}>
            <IcMeal size={17} /> {t.meals}
          </div>
          {dayMeals.map((m) => (
            <div key={m.id} className="muted" style={{ fontSize: "0.82rem" }}>
              ✓ {m.name} · {m.kcal} {t.kcal}
            </div>
          ))}
        </div>
      )}

      {weight && (
        <div className="card mb8" style={{ padding: 14 }}>
          <div className="spread">
            <span className="row" style={{ gap: 8, fontWeight: 900 }}>
              <IcScale size={17} /> {t.weight}
            </span>
            <span style={{ fontWeight: 900 }}>{round1(toDisplayWeight(weight.weight, unit))} {uLabel}</span>
          </div>
        </div>
      )}

      {reports.map((r) => (
        <div className="card mb8" key={r.id} style={{ padding: 14 }}>
          <div className="row mb8" style={{ gap: 8, fontWeight: 900 }}>
            <IcBody size={17} /> InBody
          </div>
          <div className="muted" style={{ fontSize: "0.82rem" }}>
            {r.fatPct != null && `${t.bodyFat}: ${r.fatPct}% · `}
            {r.muscleMass != null && `${t.muscleMass}: ${round1(toDisplayWeight(r.muscleMass, unit))} ${uLabel}`}
          </div>
        </div>
      ))}
    </Sheet>
  );
}

import { useState } from "react";
import { useApp } from "../ctx";
import { useT, GOALS } from "../i18n";
import { Field, NumInput, Seg } from "../components/ui";
import { computeTargets } from "../utils";
import { db, setKV, type Gender, type Goal, type Profile } from "../db";

const GOAL_ICONS: Record<Goal, string> = {
  fat_loss: "🔥",
  muscle_gain: "💪",
  maintain: "⚖️",
  recomp: "🔄",
};

export default function Onboarding() {
  const { saveProfile, saveTargets } = useApp();
  const { t, lang, setLang } = useT();
  const [step, setStep] = useState(0);

  const [name, setName] = useState("");
  const [age, setAge] = useState<number | "">("");
  const [gender, setGender] = useState<Gender>("male");
  const [height, setHeight] = useState<number | "">("");
  const [weight, setWeight] = useState<number | "">("");
  const [goal, setGoal] = useState<Goal>("fat_loss");
  const [target, setTarget] = useState<number | "">("");
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [days, setDays] = useState<number[]>([]);
  const [hasProgram, setHasProgram] = useState<boolean | null>(null);

  const total = 5;

  const canNext =
    step === 0 ||
    (step === 1 && name.trim() && age && height && weight) ||
    (step === 2 && (goal === "maintain" || target !== "" || true)) ||
    (step === 3 && days.length > 0 && hasProgram !== null) ||
    step === 4;

  const buildProfile = (): Profile => ({
    name: name.trim(),
    age: Number(age),
    gender,
    height: Number(height),
    startWeight: Number(weight),
    goal,
    targetWeight: goal === "maintain" ? undefined : target === "" ? undefined : Number(target),
    daysPerWeek,
    workoutDays: [...days].sort(),
    hasProgram: !!hasProgram,
    onboarded: true,
    createdAt: new Date().toISOString(),
  });

  const finish = async () => {
    const p = buildProfile();
    const targets = computeTargets(p);
    const now = new Date().toISOString();
    // one atomic transaction: default plan + program + profile land together
    await db.transaction("rw", db.mealPlans, db.programs, db.kv, async () => {
      const planId = (await db.mealPlans.add({ name: t.defaultPlanName, ...targets, createdAt: now })) as number;
      const programId = (await db.programs.add({ name: t.defaultProgramName, createdAt: now })) as number;
      await setKV("activeMealPlanId", planId);
      await setKV("activeProgramId", programId);
      await setKV("targets", targets);
      await setKV("profile", p);
    });
  };

  const toggleDay = (d: number) =>
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const preview = step === 4 ? buildProfile() : null;
  const previewTargets = preview ? computeTargets(preview) : null;

  return (
    <div className="app">
      <div className="page" style={{ paddingBottom: 24, minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
        <div className="ob-progress">
          {Array.from({ length: total }).map((_, i) => (
            <i key={i} className={i <= step ? "on" : ""} />
          ))}
        </div>

        <div style={{ flex: 1 }}>
          {step === 0 && (
            <div className="ob-hero">
              <img src="/icons/icon-192.png" alt="معضال" />
              <h1>{t.obWelcome}</h1>
              <p>{t.tagline}</p>
              <div className="mt16" style={{ maxWidth: 220, margin: "24px auto 0" }}>
                <Seg
                  options={[
                    { value: "ar" as const, label: "العربية" },
                    { value: "en" as const, label: "English" },
                  ]}
                  value={lang}
                  onChange={setLang}
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <>
              <h2 className="page-title">{t.obPersonal}</h2>
              <p className="muted mb16" style={{ marginTop: -10, paddingInlineStart: 4 }}>{t.obPersonalSub}</p>
              <Field label={t.fullName}>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t.fullName} />
              </Field>
              <div className="input-row">
                <Field label={t.age}>
                  <NumInput value={age} onChange={setAge} min={10} max={100} />
                </Field>
                <Field label={t.gender}>
                  <Seg
                    options={[
                      { value: "male" as const, label: t.male },
                      { value: "female" as const, label: t.female },
                    ]}
                    value={gender}
                    onChange={setGender}
                  />
                </Field>
              </div>
              <div className="input-row">
                <Field label={t.height}>
                  <NumInput value={height} onChange={setHeight} suffix={t.cm} min={100} max={250} />
                </Field>
                <Field label={t.currentWeight}>
                  <NumInput value={weight} onChange={setWeight} suffix={t.kg} min={30} max={300} step={0.1} />
                </Field>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h2 className="page-title">{t.obGoal}</h2>
              <p className="muted mb16" style={{ marginTop: -10, paddingInlineStart: 4 }}>{t.obGoalSub}</p>
              {GOALS.map((g) => (
                <button key={g} className={`goal-card ${goal === g ? "on" : ""}`} onClick={() => setGoal(g)}>
                  <span className="g-ic">{GOAL_ICONS[g]}</span>
                  <span>{t[`goal_${g}`]}</span>
                </button>
              ))}
              {goal !== "maintain" && (
                <div className="mt16">
                  <Field label={t.targetWeight} hint={t.optional}>
                    <NumInput value={target} onChange={setTarget} suffix={t.kg} min={30} max={300} step={0.1} />
                  </Field>
                </div>
              )}
            </>
          )}

          {step === 3 && (
            <>
              <h2 className="page-title">{t.obSchedule}</h2>
              <p className="muted mb16" style={{ marginTop: -10, paddingInlineStart: 4 }}>{t.obScheduleSub}</p>
              <Field label={t.daysPerWeek}>
                <div className="chips">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button key={n} className={`chip ${daysPerWeek === n ? "on" : ""}`} onClick={() => setDaysPerWeek(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label={t.pickDays}>
                <div className="chips">
                  {t.wd.map((d, i) => (
                    <button key={i} className={`chip ${days.includes(i) ? "on" : ""}`} onClick={() => toggleDay(i)}>
                      {d}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label={t.hasProgram}>
                <button className={`goal-card ${hasProgram === true ? "on" : ""}`} onClick={() => setHasProgram(true)}>
                  <span className="g-ic">📄</span>
                  <span>{t.hasProgramYes}</span>
                </button>
                <button className={`goal-card ${hasProgram === false ? "on" : ""}`} onClick={() => setHasProgram(false)}>
                  <span className="g-ic">✏️</span>
                  <span>{t.hasProgramNo}</span>
                </button>
              </Field>
            </>
          )}

          {step === 4 && preview && previewTargets && (
            <>
              <h2 className="page-title">{t.obSummary}</h2>
              <p className="muted mb16" style={{ marginTop: -10, paddingInlineStart: 4 }}>{t.obSummarySub}</p>
              <div className="card">
                {[
                  [t.fullName, preview.name],
                  [t.age, `${preview.age}`],
                  [t.gender, preview.gender === "male" ? t.male : t.female],
                  [t.height, `${preview.height} ${t.cm}`],
                  [t.currentWeight, `${preview.startWeight} ${t.kg}`],
                  [t.fitnessGoal, t[`goal_${preview.goal}`]],
                  ...(preview.targetWeight ? [[t.targetWeight, `${preview.targetWeight} ${t.kg}`]] : []),
                  [t.daysPerWeek, `${preview.daysPerWeek}`],
                  [t.pickDays, preview.workoutDays.map((d) => t.wdShort[d]).join("، ")],
                ].map(([k, v], i) => (
                  <div className="spread" key={i} style={{ padding: "7px 0", borderBottom: i < 8 ? "1px solid var(--line)" : "none" }}>
                    <span className="muted">{k}</span>
                    <span style={{ fontWeight: 600 }}>{v}</span>
                  </div>
                ))}
              </div>
              <div className="section-title">{t.yourTargets}</div>
              <div className="grid-2">
                <div className="card tc">
                  <div className="stat-num">{previewTargets.kcal}</div>
                  <div className="stat-label">{t.kcal}</div>
                </div>
                <div className="card tc" style={{ marginTop: 0 }}>
                  <div className="stat-num" style={{ color: "var(--protein)" }}>{previewTargets.protein}g</div>
                  <div className="stat-label">{t.protein}</div>
                </div>
                <div className="card tc" style={{ marginTop: 0 }}>
                  <div className="stat-num" style={{ color: "var(--carbs)" }}>{previewTargets.carbs}g</div>
                  <div className="stat-label">{t.carbs}</div>
                </div>
                <div className="card tc" style={{ marginTop: 0 }}>
                  <div className="stat-num" style={{ color: "var(--fatc)" }}>{previewTargets.fat}g</div>
                  <div className="stat-label">{t.fat}</div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="row mt16" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
          {step > 0 && (
            <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
              {t.back}
            </button>
          )}
          {step < 4 ? (
            <button className="btn btn-primary grow" disabled={!canNext} onClick={() => setStep(step + 1)}>
              {step === 0 ? t.start : t.next}
            </button>
          ) : (
            <button className="btn btn-accent grow" onClick={finish}>
              {t.obStart}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

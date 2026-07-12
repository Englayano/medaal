import { useRef, useState } from "react";
import { db, exportAll, importAll, resetAll, type Goal } from "../db";
import { useApp } from "../ctx";
import { useT, GOALS } from "../i18n";
import { Sheet, Field, NumInput, Seg, useToast } from "../components/ui";
import { IcUser, IcEdit, IcChevron, IcExport, IcImport, IcTrash, IcSun, IcMoon, IcScale, IcDumbbell, IcMeal, IcCalendar } from "../components/icons";
import { computeTargets, download, todayStr } from "../utils";
import type { Gender } from "../db";

export default function Profile() {
  const { profile, settings, targets, saveProfile, saveSettings, saveTargets } = useApp();
  const { t, lang, setLang } = useT();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<"personal" | "goal" | "schedule" | "targets" | null>(null);

  if (!profile) return null;

  const doExport = async () => {
    const data = await exportAll();
    download(`medaal-backup-${todayStr()}.json`, JSON.stringify(data, null, 2));
    toast(t.done + " ✓");
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    if (!confirm(t.restoreConfirm)) return;
    try {
      await importAll(JSON.parse(await f.text()));
      toast(t.restoreDone);
    } catch {
      toast(t.importError);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const doReset = async () => {
    if (!confirm(t.resetConfirm)) return;
    if (!confirm(t.deleteConfirm)) return;
    await resetAll();
  };

  const Row = ({ icon, label, value, onClick }: { icon?: React.ReactNode; label: string; value?: string; onClick?: () => void }) => (
    <div className="list-item" onClick={onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
      {icon && <span style={{ color: "var(--ink-2)", display: "flex" }}>{icon}</span>}
      <div className="grow" style={{ fontWeight: 600 }}>{label}</div>
      {value && <span className="muted">{value}</span>}
      {onClick && (
        <span style={{ color: "var(--ink-3)", display: "flex", transform: "var(--chev, none)" }}>
          <IcChevron size={15} />
        </span>
      )}
    </div>
  );

  return (
    <div className="page">
      <h1 className="page-title">{t.profile}</h1>

      {/* header card */}
      <div className="card tc" style={{ paddingTop: 26 }}>
        <div
          style={{
            width: 76, height: 76, borderRadius: "50%", margin: "0 auto 10px",
            background: "var(--accent)", color: "var(--on-accent)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "1.8rem", fontWeight: 900,
          }}
        >
          {profile.name.trim()[0] ?? "؟"}
        </div>
        <div style={{ fontWeight: 900, fontSize: "1.25rem" }}>{profile.name}</div>
        <div className="muted">
          {t[`goal_${profile.goal}`]}
          {profile.targetWeight ? ` · ${t.targetWeight}: ${profile.targetWeight} ${t.kg}` : ""}
        </div>
        <div className="muted" style={{ fontSize: "0.72rem", marginTop: 4 }}>
          {t.memberSince} {profile.createdAt.slice(0, 10)}
        </div>
      </div>

      {/* account */}
      <div className="section-title">{t.personalInfo}</div>
      <div className="card" style={{ padding: "4px 16px" }}>
        <Row icon={<IcUser size={18} />} label={t.personalInfo} onClick={() => setSheet("personal")} />
        <Row icon={<IcDumbbell size={18} />} label={t.fitnessGoal} value={t[`goal_${profile.goal}`]} onClick={() => setSheet("goal")} />
        <Row
          icon={<IcCalendar size={18} />}
          label={t.workoutSchedule}
          value={profile.workoutDays.map((d) => t.wdShort[d]).join("، ")}
          onClick={() => setSheet("schedule")}
        />
        <Row icon={<IcMeal size={18} />} label={t.nutritionTargets} value={`${targets.kcal} ${t.kcal}`} onClick={() => setSheet("targets")} />
      </div>

      {/* preferences */}
      <div className="section-title">{t.appearance}</div>
      <div className="card">
        <Field label={t.appearance}>
          <Seg
            options={[
              { value: "light" as const, label: t.themeLight },
              { value: "dark" as const, label: t.themeDark },
              { value: "system" as const, label: t.themeSystem },
            ]}
            value={settings.theme}
            onChange={(v) => saveSettings({ theme: v })}
          />
        </Field>
        <Field label={t.units}>
          <Seg
            options={[
              { value: "kg" as const, label: t.kg },
              { value: "lb" as const, label: t.lb },
            ]}
            value={settings.unit}
            onChange={(v) => saveSettings({ unit: v })}
          />
        </Field>
        <Field label={t.language}>
          <Seg
            options={[
              { value: "ar" as const, label: "العربية" },
              { value: "en" as const, label: "English" },
            ]}
            value={lang}
            onChange={setLang}
          />
        </Field>
      </div>

      {/* backup */}
      <div className="section-title">{t.backupRestore}</div>
      <div className="card" style={{ padding: "4px 16px" }}>
        <Row icon={<IcExport size={18} />} label={t.exportData} onClick={doExport} />
        <Row icon={<IcImport size={18} />} label={t.importData} onClick={() => fileRef.current?.click()} />
      </div>
      <input ref={fileRef} type="file" accept=".json" className="hidden-input" onChange={(e) => doImport(e.target.files?.[0])} />

      <button className="btn btn-danger btn-block mt16" onClick={doReset}>
        <IcTrash size={17} /> {t.resetApp}
      </button>

      <p className="muted tc mt16" style={{ fontSize: "0.72rem" }}>
        {t.appName} · {t.version} 1.0.0
      </p>

      {/* ===== sheets ===== */}
      {sheet === "personal" && <PersonalSheet onClose={() => setSheet(null)} />}
      {sheet === "goal" && <GoalSheet onClose={() => setSheet(null)} />}
      {sheet === "schedule" && <ScheduleSheet onClose={() => setSheet(null)} />}
      {sheet === "targets" && <TargetsSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

function PersonalSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useApp();
  const { t } = useT();
  const [name, setName] = useState(profile!.name);
  const [age, setAge] = useState<number | "">(profile!.age);
  const [gender, setGender] = useState<Gender>(profile!.gender);
  const [height, setHeight] = useState<number | "">(profile!.height);
  const [weight, setWeight] = useState<number | "">(profile!.startWeight);

  return (
    <Sheet open onClose={onClose} title={t.personalInfo}>
      <Field label={t.fullName}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="input-row">
        <Field label={t.age}>
          <NumInput value={age} onChange={setAge} />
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
          <NumInput value={height} onChange={setHeight} suffix={t.cm} />
        </Field>
        <Field label={t.currentWeight}>
          <NumInput value={weight} onChange={setWeight} suffix={t.kg} step={0.1} />
        </Field>
      </div>
      <button
        className="btn btn-primary btn-block"
        disabled={!name.trim() || !age || !height || !weight}
        onClick={async () => {
          await saveProfile({
            ...profile!,
            name: name.trim(),
            age: Number(age),
            gender,
            height: Number(height),
            startWeight: Number(weight),
          });
          onClose();
        }}
      >
        {t.save}
      </button>
    </Sheet>
  );
}

function GoalSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useApp();
  const { t } = useT();
  const [goal, setGoal] = useState<Goal>(profile!.goal);
  const [target, setTarget] = useState<number | "">(profile!.targetWeight ?? "");

  const ICONS: Record<Goal, string> = { fat_loss: "🔥", muscle_gain: "💪", maintain: "⚖️", recomp: "🔄" };

  return (
    <Sheet open onClose={onClose} title={t.fitnessGoal}>
      {GOALS.map((g) => (
        <button key={g} className={`goal-card ${goal === g ? "on" : ""}`} onClick={() => setGoal(g)}>
          <span className="g-ic">{ICONS[g]}</span>
          <span>{t[`goal_${g}`]}</span>
        </button>
      ))}
      {goal !== "maintain" && (
        <div className="mt12">
          <Field label={t.targetWeight} hint={t.optional}>
            <NumInput value={target} onChange={setTarget} suffix={t.kg} step={0.1} />
          </Field>
        </div>
      )}
      <button
        className="btn btn-primary btn-block"
        onClick={async () => {
          await saveProfile({
            ...profile!,
            goal,
            targetWeight: goal === "maintain" ? undefined : target === "" ? undefined : Number(target),
          });
          onClose();
        }}
      >
        {t.save}
      </button>
    </Sheet>
  );
}

function ScheduleSheet({ onClose }: { onClose: () => void }) {
  const { profile, saveProfile } = useApp();
  const { t } = useT();
  const [daysPerWeek, setDaysPerWeek] = useState(profile!.daysPerWeek);
  const [days, setDays] = useState<number[]>(profile!.workoutDays);

  return (
    <Sheet open onClose={onClose} title={t.workoutSchedule}>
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
            <button
              key={i}
              className={`chip ${days.includes(i) ? "on" : ""}`}
              onClick={() => setDays((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))}
            >
              {d}
            </button>
          ))}
        </div>
      </Field>
      <button
        className="btn btn-primary btn-block"
        disabled={days.length === 0}
        onClick={async () => {
          await saveProfile({ ...profile!, daysPerWeek, workoutDays: [...days].sort() });
          onClose();
        }}
      >
        {t.save}
      </button>
    </Sheet>
  );
}

function TargetsSheet({ onClose }: { onClose: () => void }) {
  const { profile, targets, saveTargets } = useApp();
  const { t } = useT();
  const [kcal, setKcal] = useState<number | "">(targets.kcal);
  const [protein, setProtein] = useState<number | "">(targets.protein);
  const [carbs, setCarbs] = useState<number | "">(targets.carbs);
  const [fat, setFat] = useState<number | "">(targets.fat);

  const recalc = () => {
    const fresh = computeTargets(profile!);
    setKcal(fresh.kcal);
    setProtein(fresh.protein);
    setCarbs(fresh.carbs);
    setFat(fresh.fat);
  };

  return (
    <Sheet open onClose={onClose} title={t.nutritionTargets}>
      <Field label={t.calories}>
        <NumInput value={kcal} onChange={setKcal} suffix={t.kcal} />
      </Field>
      <div className="input-row">
        <Field label={t.protein}>
          <NumInput value={protein} onChange={setProtein} suffix="g" />
        </Field>
        <Field label={t.carbs}>
          <NumInput value={carbs} onChange={setCarbs} suffix="g" />
        </Field>
        <Field label={t.fat}>
          <NumInput value={fat} onChange={setFat} suffix="g" />
        </Field>
      </div>
      <button className="btn btn-ghost btn-block mb8" onClick={recalc}>
        {t.recalcTargets}
      </button>
      <button
        className="btn btn-primary btn-block"
        onClick={async () => {
          await saveTargets({
            kcal: Number(kcal) || targets.kcal,
            protein: Number(protein) || targets.protein,
            carbs: Number(carbs) || targets.carbs,
            fat: Number(fat) || targets.fat,
          });
          onClose();
        }}
      >
        {t.save}
      </button>
    </Sheet>
  );
}

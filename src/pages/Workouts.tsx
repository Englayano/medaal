import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getKV, setKV, type Exercise, type SetLog } from "../db";
import { parseWorkoutFile } from "../importers";
import { useApp } from "../ctx";
import { useT, MUSCLE_KEYS } from "../i18n";
import { Sheet, SubPage, Field, NumInput, Seg, Stars, useToast, Empty, Checkbox } from "../components/ui";
import { LineChart } from "../components/charts";
import {
  IcSearch, IcStar, IcPlus, IcImport, IcDumbbell, IcChevron, IcTrash, IcEdit, IcTimer, IcTrophy, IcCheck,
} from "../components/icons";
import { todayStr, topSetSeries, totalVolume, round1, toDisplayWeight, fromDisplayWeight } from "../utils";
import { programDayForDate } from "./Home";

/* ================= template download ================= */

async function downloadTemplate(lang: "ar" | "en") {
  const XLSX = await import("xlsx");
  const rows =
    lang === "ar"
      ? [
          { "اسم التمرين": "Bench Press", "العضلة": "صدر", "الجولات": 4, "التكرارات": "8-10", "الإحماء": 2, "الراحة": 120, "اليوم": "اليوم 1" },
          { "اسم التمرين": "Squat", "العضلة": "أرجل", "الجولات": 4, "التكرارات": "6-8", "الإحماء": 2, "الراحة": 180, "اليوم": "اليوم 2" },
        ]
      : [
          { name: "Bench Press", muscle: "Chest", sets: 4, reps: "8-10", warmup: 2, rest: 120, day: "Day 1" },
          { name: "Squat", muscle: "Legs", sets: 4, reps: "6-8", warmup: 2, rest: 180, day: "Day 2" },
        ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Program");
  XLSX.writeFile(wb, "medaal-template.xlsx");
}

/* ================= active session draft ================= */

interface DraftSet {
  weight: number | "";
  reps: number | "";
  done: boolean;
}
interface Draft {
  day: string;
  date: string;
  startedAt: number;
  sets: Record<number, DraftSet[]>; // exerciseId → sets
}

/* ================= main page ================= */

export default function Workouts() {
  const { profile, settings, programs, activeProgram, setActiveProgram } = useApp();
  const { t, lang } = useT();
  const toast = useToast();
  const unit = settings.unit;
  const uLabel = unit === "kg" ? t.kg : t.lb;

  const [q, setQ] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [editing, setEditing] = useState<Exercise | "new" | null>(null);
  const [importPreview, setImportPreview] = useState<Omit<Exercise, "id">[] | null>(null);
  const [sessionDay, setSessionDay] = useState<string | null>(null);
  const [pickDay, setPickDay] = useState(false);
  const [progSheet, setProgSheet] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const allExercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const exercises = useMemo(
    () => allExercises.filter((e) => e.programId === activeProgram?.id),
    [allExercises, activeProgram?.id]
  );
  const draft = useLiveQuery(() => getKV<Draft>("activeSession"), []);

  const dayLabels = useMemo(() => [...new Set(exercises.map((e) => e.day))], [exercises]);
  const todayDay = profile ? programDayForDate(todayStr(), profile.workoutDays, dayLabels) : null;

  const filtered = exercises.filter(
    (e) =>
      (!favOnly || e.favorite === 1) &&
      (q.trim() === "" || e.name.toLowerCase().includes(q.trim().toLowerCase()) || e.muscle.includes(q.trim()))
  );
  const groups = useMemo(() => {
    const m = new Map<string, Exercise[]>();
    for (const e of filtered) {
      m.set(e.day, [...(m.get(e.day) ?? []), e]);
    }
    return [...m.entries()];
  }, [filtered]);

  const onFile = async (f: File | undefined) => {
    if (!f || !activeProgram?.id) return;
    try {
      const list = await parseWorkoutFile(f, lang === "ar" ? "اليوم 1" : "Day 1", activeProgram.id);
      if (list.length === 0) throw new Error("empty");
      setImportPreview(list);
    } catch {
      toast(t.importError);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    await db.exercises.bulkAdd(importPreview);
    toast(t.importDone(importPreview.length));
    setImportPreview(null);
  };

  const muscleLabel = (m: string) => t.muscles[m] ?? m;

  return (
    <div className="page">
      <div className="spread" style={{ margin: "8px 4px 14px" }}>
        <h1 className="page-title" style={{ margin: 0 }}>{t.workouts}</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" onClick={() => fileRef.current?.click()} aria-label={t.importProgram}>
            <IcImport size={19} />
          </button>
          <button className="icon-btn" style={{ background: "var(--ink)", color: "var(--bg)", border: "none" }} onClick={() => setEditing("new")} aria-label={t.addExercise}>
            <IcPlus size={19} />
          </button>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv,.json,.pdf"
        className="hidden-input"
        onChange={(e) => onFile(e.target.files?.[0])}
      />

      {/* program switcher */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 10, scrollbarWidth: "none", alignItems: "center" }}>
        {programs.map((p) => (
          <button
            key={p.id}
            className={`chip ${p.id === activeProgram?.id ? "on" : ""}`}
            style={{ flexShrink: 0 }}
            onClick={() => setActiveProgram(p.id!)}
          >
            {p.name}
          </button>
        ))}
        <button className="chip" style={{ flexShrink: 0 }} onClick={() => setProgSheet(true)}>
          ⚙ {t.managePrograms}
        </button>
      </div>

      {/* active / start workout banner */}
      {draft ? (
        <div className="card" style={{ background: "var(--accent)", color: "var(--on-accent)", border: "none" }}>
          <div className="spread">
            <div>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, opacity: 0.75 }}>{t.activeWorkout}</div>
              <div style={{ fontWeight: 900, fontSize: "1.15rem" }}>{draft.day}</div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => setSessionDay(draft.day)}>
              {t.resumeWorkout}
            </button>
          </div>
        </div>
      ) : (
        exercises.length > 0 && (
          <div className="card">
            <div className="spread">
              <div>
                <div className="stat-label">{t.todayWorkout}</div>
                <div style={{ fontWeight: 900, fontSize: "1.15rem" }}>{todayDay ?? t.restDay}</div>
              </div>
              <button
                className="btn btn-accent btn-sm"
                onClick={() => (todayDay ? setSessionDay(todayDay) : setPickDay(true))}
              >
                {t.startWorkout}
              </button>
            </div>
          </div>
        )
      )}

      {/* search + filter */}
      {exercises.length > 0 && (
        <div className="row mt12" style={{ gap: 8 }}>
          <div className="grow" style={{ position: "relative" }}>
            <span style={{ position: "absolute", insetInlineStart: 14, top: "50%", transform: "translateY(-50%)", color: "var(--ink-3)", display: "flex" }}>
              <IcSearch size={17} />
            </span>
            <input
              className="input"
              style={{ paddingInlineStart: 42, minHeight: 46 }}
              placeholder={t.search}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <button
            className="icon-btn"
            style={favOnly ? { background: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" } : undefined}
            onClick={() => setFavOnly(!favOnly)}
            aria-label={t.favorites}
          >
            <IcStar size={18} filled={favOnly} />
          </button>
        </div>
      )}

      {/* list */}
      {exercises.length === 0 ? (
        <div className="card mt12">
          <Empty icon={<IcDumbbell size={30} />} title={t.noExercises} sub={t.noExercisesSub}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
              <button className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                <IcImport size={18} /> {t.importProgram}
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadTemplate(lang)}>
                {t.downloadTemplate}
              </button>
            </div>
          </Empty>
        </div>
      ) : (
        groups.map(([day, list]) => (
          <div key={day}>
            <div className="section-title">
              {day}
              <span className="badge">{list.length} {t.exercisesCount}</span>
            </div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {list.map((e) => (
                <div className="list-item" key={e.id} onClick={() => setDetail(e)} style={{ cursor: "pointer" }}>
                  <div className="icon-btn" style={{ width: 38, height: 38, minHeight: 38 }}>
                    <IcDumbbell size={17} />
                  </div>
                  <div className="grow">
                    <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                      {e.name}
                      {e.favorite === 1 && <span style={{ color: "var(--accent)", display: "flex" }}><IcStar size={13} filled /></span>}
                    </div>
                    <div className="muted">
                      {muscleLabel(e.muscle)} · {e.sets}×{e.reps}
                    </div>
                  </div>
                  <span style={{ color: "var(--ink-3)", display: "flex", transform: "var(--chev, none)" }}>
                    <IcChevron size={16} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {/* ============ sheets & subpages ============ */}
      {pickDay && (
        <Sheet open onClose={() => setPickDay(false)} title={t.chooseDay}>
          {dayLabels.map((d) => (
            <button key={d} className="goal-card" onClick={() => { setPickDay(false); setSessionDay(d); }}>
              <span className="g-ic"><IcDumbbell size={20} /></span>
              <span>{d}</span>
            </button>
          ))}
        </Sheet>
      )}

      {importPreview && (
        <Sheet open onClose={() => setImportPreview(null)} title={t.importPreview}>
          <p className="muted mb12">{t.importCount(importPreview.length)}</p>
          <div className="card" style={{ padding: "4px 16px", maxHeight: "40dvh", overflowY: "auto" }}>
            {importPreview.map((e, i) => (
              <div className="list-item" key={i}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{e.name}</div>
                  <div className="muted">{e.day} · {muscleLabel(e.muscle)} · {e.sets}×{e.reps}</div>
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-primary btn-block mt16" onClick={confirmImport}>
            {t.confirm}
          </button>
        </Sheet>
      )}

      {editing && activeProgram?.id && (
        <ExerciseForm
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          dayLabels={dayLabels}
          programId={activeProgram.id}
        />
      )}

      {progSheet && <ProgramsSheet onClose={() => setProgSheet(false)} />}

      {detail && (
        <ExerciseDetail
          exercise={detail}
          onBack={() => setDetail(null)}
          onEdit={() => { setEditing(detail); }}
          unit={unit}
          uLabel={uLabel}
        />
      )}

      {sessionDay && (
        <WorkoutSession
          day={sessionDay}
          exercises={exercises.filter((e) => e.day === sessionDay)}
          existingDraft={draft && draft.day === sessionDay ? draft : null}
          onClose={() => setSessionDay(null)}
          unit={unit}
          uLabel={uLabel}
        />
      )}
    </div>
  );
}

/* ================= programs management ================= */

function ProgramsSheet({ onClose }: { onClose: () => void }) {
  const { programs, activeProgram, setActiveProgram } = useApp();
  const { t } = useT();
  const toast = useToast();
  const [newName, setNewName] = useState("");

  const addProgram = async () => {
    const name = newName.trim();
    if (!name) return;
    const id = (await db.programs.add({ name, createdAt: new Date().toISOString() })) as number;
    await setActiveProgram(id);
    setNewName("");
    toast(t.done + " ✓");
  };

  const removeProgram = async (id: number) => {
    if (!confirm(t.deleteProgramWarn)) return;
    // exercises go, history (sessions/setLogs) stays — permanent by design
    await db.exercises.where("programId").equals(id).delete();
    await db.programs.delete(id);
    if (activeProgram?.id === id) {
      const rest = programs.filter((p) => p.id !== id);
      if (rest.length) await setActiveProgram(rest[0].id!);
    }
    toast(t.done + " ✓");
  };

  return (
    <Sheet open onClose={onClose} title={t.programsTitle}>
      <p className="muted mb12" style={{ fontSize: "0.78rem" }}>{t.historyKeptNote}</p>
      {programs.map((p) => (
        <div className="card mb8" key={p.id} style={{ padding: 12 }}>
          <div className="row">
            <div className="grow" style={{ fontWeight: 700 }}>
              {p.name}
              {p.id === activeProgram?.id && <span className="badge accent" style={{ marginInlineStart: 8 }}>{t.activeLabel}</span>}
            </div>
            {p.id !== activeProgram?.id && (
              <button className="btn btn-ghost btn-sm" onClick={() => setActiveProgram(p.id!)}>
                {t.activate}
              </button>
            )}
            {programs.length > 1 && (
              <button
                className="icon-btn"
                style={{ width: 36, height: 36, minHeight: 36, color: "var(--bad)" }}
                onClick={() => removeProgram(p.id!)}
              >
                <IcTrash size={15} />
              </button>
            )}
          </div>
        </div>
      ))}
      <div className="row mt12">
        <input
          className="input grow"
          placeholder={t.programName}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button className="btn btn-primary" style={{ flexShrink: 0 }} disabled={!newName.trim()} onClick={addProgram}>
          <IcPlus size={16} /> {t.add}
        </button>
      </div>
    </Sheet>
  );
}

/* ================= exercise form ================= */

function ExerciseForm({
  initial,
  onClose,
  dayLabels,
  programId,
}: {
  initial: Exercise | null;
  onClose: () => void;
  dayLabels: string[];
  programId: number;
}) {
  const { t, lang } = useT();
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [muscle, setMuscle] = useState(initial?.muscle ?? "chest");
  const [day, setDay] = useState(initial?.day ?? dayLabels[0] ?? (lang === "ar" ? "اليوم 1" : "Day 1"));
  const [sets, setSets] = useState<number | "">(initial?.sets ?? 3);
  const [reps, setReps] = useState(initial?.reps ?? "8-12");
  const [warmup, setWarmup] = useState<number | "">(initial?.warmupSets ?? 1);
  const [rest, setRest] = useState<number | "">(initial?.restSec ?? 90);

  const save = async () => {
    const e: Exercise = {
      ...(initial ?? { favorite: 0 as const, programId }),
      name: name.trim(),
      muscle,
      day: day.trim(),
      sets: Number(sets) || 3,
      reps: reps.trim() || "8-12",
      warmupSets: Number(warmup) || 0,
      restSec: Number(rest) || 90,
    };
    if (initial?.id) await db.exercises.put(e);
    else await db.exercises.add(e);
    toast(t.done + " ✓");
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={initial ? t.edit : t.addExercise}>
      <Field label={t.exerciseName}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t.muscleGroup}>
        <div className="chips">
          {MUSCLE_KEYS.map((m) => (
            <button key={m} className={`chip ${muscle === m ? "on" : ""}`} onClick={() => setMuscle(m)}>
              {t.muscles[m]}
            </button>
          ))}
        </div>
      </Field>
      <Field label={t.programDay}>
        <input className="input" value={day} onChange={(e) => setDay(e.target.value)} list="day-labels" />
        <datalist id="day-labels">
          {dayLabels.map((d) => <option key={d} value={d} />)}
        </datalist>
      </Field>
      <div className="input-row">
        <Field label={t.sets}>
          <NumInput value={sets} onChange={setSets} min={1} max={12} />
        </Field>
        <Field label={t.reps}>
          <input className="input" value={reps} onChange={(e) => setReps(e.target.value)} placeholder="8-12" />
        </Field>
      </div>
      <div className="input-row">
        <Field label={t.warmupSets}>
          <NumInput value={warmup} onChange={setWarmup} min={0} max={6} />
        </Field>
        <Field label={`${t.restTime} (${t.sec})`}>
          <NumInput value={rest} onChange={setRest} min={0} max={600} step={15} />
        </Field>
      </div>
      <button className="btn btn-primary btn-block mt8" disabled={!name.trim()} onClick={save}>
        {t.save}
      </button>
    </Sheet>
  );
}

/* ================= exercise detail ================= */

function ExerciseDetail({
  exercise,
  onBack,
  onEdit,
  unit,
  uLabel,
}: {
  exercise: Exercise;
  onBack: () => void;
  onEdit: () => void;
  unit: "kg" | "lb";
  uLabel: string;
}) {
  const { t } = useT();
  const toast = useToast();
  const live = useLiveQuery(() => db.exercises.get(exercise.id!), [exercise.id]) ?? exercise;
  const logs = useLiveQuery(() => db.setLogs.where("exerciseId").equals(exercise.id!).toArray(), [exercise.id]) ?? [];

  const series = topSetSeries(logs);
  const pr = logs.reduce((m, l) => Math.max(m, l.weight), 0);
  const last = series.length ? series[series.length - 1] : null;
  const volume = totalVolume(logs);

  const byDate = useMemo(() => {
    const m = new Map<string, SetLog[]>();
    for (const l of logs) m.set(l.date, [...(m.get(l.date) ?? []), l]);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [logs]);

  const toggleFav = async () => {
    await db.exercises.update(exercise.id!, { favorite: live.favorite === 1 ? 0 : 1 });
  };

  const remove = async () => {
    if (!confirm(t.deleteConfirm)) return;
    await db.setLogs.where("exerciseId").equals(exercise.id!).delete();
    await db.exercises.delete(exercise.id!);
    toast(t.done + " ✓");
    onBack();
  };

  const dv = (kg: number) => round1(toDisplayWeight(kg, unit));

  return (
    <SubPage
      title={live.name}
      onBack={onBack}
      action={
        <div className="row" style={{ gap: 8 }}>
          <button
            className="icon-btn"
            style={live.favorite === 1 ? { background: "var(--accent)", color: "var(--on-accent)", borderColor: "var(--accent)" } : undefined}
            onClick={toggleFav}
          >
            <IcStar size={18} filled={live.favorite === 1} />
          </button>
          <button className="icon-btn" onClick={onEdit}><IcEdit size={17} /></button>
          <button className="icon-btn" style={{ color: "var(--bad)" }} onClick={remove}><IcTrash size={17} /></button>
        </div>
      }
    >
      <div className="row mb12" style={{ gap: 6, flexWrap: "wrap" }}>
        <span className="badge accent">{t.muscles[live.muscle] ?? live.muscle}</span>
        <span className="badge">{live.day}</span>
        <span className="badge">{live.sets}×{live.reps}</span>
        {live.warmupSets > 0 && <span className="badge">{t.warmup}: {live.warmupSets}</span>}
        <span className="badge"><IcTimer size={12} /> {live.restSec}{t.sec[0]}</span>
      </div>
      {live.notes && (
        <div className="card mb12" style={{ padding: "10px 14px", background: "var(--accent-soft)", border: "none" }}>
          <span style={{ fontSize: "0.85rem", lineHeight: 1.6 }}>💡 {live.notes}</span>
        </div>
      )}

      <div className="grid-3">
        <div className="card tc" style={{ padding: 12 }}>
          <div style={{ color: "var(--accent)", display: "flex", justifyContent: "center", marginBottom: 4 }}><IcTrophy size={20} /></div>
          <div className="stat-num" style={{ fontSize: "1.25rem" }}>{pr ? dv(pr) : "—"}</div>
          <div className="stat-label">{t.personalRecord} ({uLabel})</div>
        </div>
        <div className="card tc" style={{ padding: 12, marginTop: 0 }}>
          <div className="stat-num" style={{ fontSize: "1.25rem", marginTop: 24 }}>{last ? dv(last.weight) : "—"}</div>
          <div className="stat-label">{t.lastWeight} ({uLabel})</div>
        </div>
        <div className="card tc" style={{ padding: 12, marginTop: 0 }}>
          <div className="stat-num" style={{ fontSize: "1.25rem", marginTop: 24 }}>
            {volume >= 1000 ? `${round1(volume / 1000)}k` : Math.round(volume)}
          </div>
          <div className="stat-label">{t.totalVolume}</div>
        </div>
      </div>

      {series.length > 1 && (
        <>
          <div className="section-title">{t.progressChart}</div>
          <div className="card">
            <LineChart
              data={series.map((s) => ({ label: s.date.slice(5), value: toDisplayWeight(s.weight, unit) }))}
              unit={uLabel}
            />
          </div>
        </>
      )}

      <div className="section-title">{t.history}</div>
      {byDate.length === 0 ? (
        <div className="card"><div className="muted tc" style={{ padding: 12 }}>{t.noHistory}</div></div>
      ) : (
        byDate.map(([date, sets]) => (
          <div className="card mb8" key={date} style={{ padding: 14 }}>
            <div className="spread mb8">
              <span style={{ fontWeight: 600 }}>{date}</span>
              <span className="badge">
                {t.bestSet}: {dv(Math.max(...sets.map((s) => s.weight)))} {uLabel}
              </span>
            </div>
            <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
              {sets
                .sort((a, b) => a.setNo - b.setNo)
                .map((s) => (
                  <span key={s.id} className="badge" style={{ fontSize: "0.78rem" }}>
                    {dv(s.weight)} × {s.reps}
                  </span>
                ))}
            </div>
          </div>
        ))
      )}
    </SubPage>
  );
}

/* ================= workout session ================= */

function WorkoutSession({
  day,
  exercises,
  existingDraft,
  onClose,
  unit,
  uLabel,
}: {
  day: string;
  exercises: Exercise[];
  existingDraft: Draft | null;
  onClose: () => void;
  unit: "kg" | "lb";
  uLabel: string;
}) {
  const { t } = useT();
  const toast = useToast();
  const [finishing, setFinishing] = useState(false);
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState("");

  const [draft, setDraft] = useState<Draft>(() => {
    if (existingDraft) return existingDraft;
    const sets: Record<number, DraftSet[]> = {};
    for (const e of exercises) {
      sets[e.id!] = Array.from({ length: e.sets }, () => ({ weight: "", reps: "", done: false }));
    }
    return { day, date: todayStr(), startedAt: Date.now(), sets };
  });

  // last session weights for placeholders
  const lastWeights = useLiveQuery(async () => {
    const map = new Map<number, number>();
    for (const e of exercises) {
      const logs = await db.setLogs.where("exerciseId").equals(e.id!).toArray();
      const series = topSetSeries(logs);
      if (series.length) map.set(e.id!, series[series.length - 1].weight);
    }
    return map;
  }, [exercises.map((e) => e.id).join(",")]);

  const update = (fn: (d: Draft) => Draft) => {
    setDraft((cur) => {
      const next = fn(structuredClone(cur));
      void setKV("activeSession", next);
      return next;
    });
  };

  const setField = (exId: number, i: number, field: "weight" | "reps", v: number | "") =>
    update((d) => {
      d.sets[exId][i][field] = v;
      return d;
    });

  const toggleDone = (exId: number, i: number) =>
    update((d) => {
      d.sets[exId][i].done = !d.sets[exId][i].done;
      return d;
    });

  const addSet = (exId: number) =>
    update((d) => {
      d.sets[exId] = [...(d.sets[exId] ?? []), { weight: "", reps: "", done: false }];
      return d;
    });

  const doneCount = Object.values(draft.sets).flat().filter((s) => s.done).length;
  const totalCount = Object.values(draft.sets).flat().length;

  const finish = async () => {
    const sessionId = await db.sessions.add({
      date: draft.date,
      day: draft.day,
      startedAt: draft.startedAt,
      endedAt: Date.now(),
      rating: rating || undefined,
      notes: notes.trim() || undefined,
    });
    const logs: SetLog[] = [];
    for (const [exIdStr, sets] of Object.entries(draft.sets)) {
      const exId = Number(exIdStr);
      sets.forEach((s, i) => {
        if (s.done && (s.weight !== "" || s.reps !== "")) {
          logs.push({
            sessionId: sessionId as number,
            exerciseId: exId,
            date: draft.date,
            setNo: i + 1,
            weight: s.weight === "" ? 0 : fromDisplayWeight(Number(s.weight), unit),
            reps: s.reps === "" ? 0 : Number(s.reps),
          });
        }
      });
    }
    if (logs.length) await db.setLogs.bulkAdd(logs);
    await db.kv.delete("activeSession");
    toast(t.sessionSaved);
    onClose();
  };

  const cancel = async () => {
    onClose(); // keep draft so user can resume
  };

  return (
    <SubPage
      title={day}
      onBack={cancel}
      action={
        <span className="badge accent">
          {doneCount}/{totalCount}
        </span>
      }
    >
      {exercises.map((e) => {
        const sets = draft.sets[e.id!] ?? [];
        const lastW = lastWeights?.get(e.id!);
        return (
          <div className="card mb12" key={e.id}>
            <div className="spread mb8">
              <div>
                <div style={{ fontWeight: 900 }}>{e.name}</div>
                <div className="muted">
                  {(t.muscles[e.muscle] ?? e.muscle)} · {e.sets}×{e.reps}
                  {e.warmupSets > 0 && ` · ${t.warmup} ${e.warmupSets}`}
                </div>
              </div>
              <span className="badge"><IcTimer size={12} /> {e.restSec}{t.sec[0]}</span>
            </div>
            {e.notes && (
              <div className="muted mb8" style={{ fontSize: "0.78rem", lineHeight: 1.5 }}>💡 {e.notes}</div>
            )}
            {sets.map((s, i) => (
              <div className="row mb8" key={i} style={{ gap: 8 }}>
                <span className="stat-label" style={{ width: 44, flexShrink: 0 }}>{t.setN(i + 1)}</span>
                <input
                  className="input"
                  style={{ minHeight: 44, padding: "8px 12px", opacity: s.done ? 0.55 : 1 }}
                  type="number"
                  inputMode="decimal"
                  placeholder={lastW ? `${round1(toDisplayWeight(lastW, unit))} ${uLabel}` : uLabel}
                  value={s.weight}
                  onChange={(ev) => setField(e.id!, i, "weight", ev.target.value === "" ? "" : Number(ev.target.value))}
                />
                <input
                  className="input"
                  style={{ minHeight: 44, padding: "8px 12px", opacity: s.done ? 0.55 : 1 }}
                  type="number"
                  inputMode="numeric"
                  placeholder={t.actualReps}
                  value={s.reps}
                  onChange={(ev) => setField(e.id!, i, "reps", ev.target.value === "" ? "" : Number(ev.target.value))}
                />
                <Checkbox on={s.done} onToggle={() => toggleDone(e.id!, i)} />
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" onClick={() => addSet(e.id!)}>
              <IcPlus size={15} /> {t.addSet}
            </button>
          </div>
        );
      })}

      <button className="btn btn-accent btn-block" onClick={() => setFinishing(true)}>
        <IcCheck size={18} /> {t.finishWorkout}
      </button>

      {finishing && (
        <Sheet open onClose={() => setFinishing(false)} title={t.rateWorkout}>
          <Stars value={rating} onChange={setRating} />
          <div className="mt16">
            <Field label={t.workoutNotes}>
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
          <button className="btn btn-primary btn-block" onClick={finish}>
            {t.save}
          </button>
        </Sheet>
      )}
    </SubPage>
  );
}

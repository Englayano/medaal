import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Ingredient, type Meal, type MealPlan } from "../db";
import { useApp } from "../ctx";
import { useT } from "../i18n";
import { Sheet, Field, NumInput, Seg, Checkbox, useToast, Empty } from "../components/ui";
import { Ring } from "../components/charts";
import { ProgressBar } from "../components/ui";
import { IcPlus, IcMeal, IcTrash, IcEdit, IcX, IcImport, IcChevron } from "../components/icons";
import { todayStr } from "../utils";
import { parseMealFile } from "../importers";

export default function Meals() {
  const { targets, plans, activePlan, setActivePlan } = useApp();
  const { t } = useT();
  const toast = useToast();
  const today = todayStr();
  const todayWd = new Date().getDay();

  const [editing, setEditing] = useState<Meal | "new" | null>(null);
  const [newMealDays, setNewMealDays] = useState<number[] | undefined>(undefined);
  const [editTargets, setEditTargets] = useState(false);
  const [plansSheet, setPlansSheet] = useState(false);
  const [importPreview, setImportPreview] = useState<Omit<Meal, "id">[] | null>(null);
  const [openDays, setOpenDays] = useState<number[]>([new Date().getDay()]);
  const fileRef = useRef<HTMLInputElement>(null);

  const allMeals = useLiveQuery(() => db.meals.orderBy("order").toArray(), []) ?? [];
  const meals = allMeals.filter((m) => m.planId === activePlan?.id);
  const logs = useLiveQuery(() => db.mealLogs.where("date").equals(today).toArray(), [today]) ?? [];

  const todayMeals = meals.filter((m) => m.days.length === 0 || m.days.includes(todayWd));
  const checkedIds = new Set(logs.map((l) => l.mealId));

  const consumed = todayMeals
    .filter((m) => checkedIds.has(m.id!))
    .reduce(
      (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );

  const toggle = async (meal: Meal) => {
    const existing = logs.find((l) => l.mealId === meal.id);
    if (existing) await db.mealLogs.delete(existing.id!);
    else await db.mealLogs.add({ date: today, mealId: meal.id! });
  };

  const remove = async (meal: Meal) => {
    if (!confirm(t.deleteConfirm)) return;
    await db.mealLogs.where("mealId").equals(meal.id!).delete();
    await db.meals.delete(meal.id!);
    toast(t.done + " ✓");
  };

  const onFile = async (f: File | undefined) => {
    if (!f || !activePlan?.id) return;
    try {
      const list = await parseMealFile(f, activePlan.id, meals.length);
      if (list.length === 0) throw new Error("empty");
      setImportPreview(list);
    } catch {
      toast(t.importError);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="page">
      <div className="spread" style={{ margin: "8px 4px 14px" }}>
        <h1 className="page-title" style={{ margin: 0 }}>{t.meals}</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="icon-btn" onClick={() => fileRef.current?.click()} aria-label={t.importMeals}>
            <IcImport size={19} />
          </button>
          <button
            className="icon-btn"
            style={{ background: "var(--ink)", color: "var(--bg)", border: "none" }}
            onClick={() => setEditing("new")}
            aria-label={t.addMeal}
          >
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

      {/* plan switcher */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 10, scrollbarWidth: "none", alignItems: "center" }}>
        {plans.map((p) => (
          <button
            key={p.id}
            className={`chip ${p.id === activePlan?.id ? "on" : ""}`}
            style={{ flexShrink: 0 }}
            onClick={() => setActivePlan(p.id!)}
          >
            {p.name} · {p.kcal}
          </button>
        ))}
        <button className="chip" style={{ flexShrink: 0 }} onClick={() => setPlansSheet(true)}>
          ⚙ {t.managePlans}
        </button>
      </div>

      {/* remaining macros header */}
      <div className="card" onClick={() => setEditTargets(true)} style={{ cursor: "pointer" }}>
        <div className="stat-label mb8">{t.remainingToday}</div>
        <div className="row" style={{ gap: 18 }}>
          <Ring value={consumed.kcal} max={targets.kcal} size={96}>
            <div style={{ fontWeight: 900, fontSize: "1.15rem", lineHeight: 1 }}>
              {Math.max(0, Math.round(targets.kcal - consumed.kcal))}
            </div>
            <div className="stat-label" style={{ fontSize: "0.62rem" }}>{t.kcal}</div>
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
                    {t.remaining}: {Math.max(0, Math.round(m - v))}g
                  </span>
                </div>
                <ProgressBar value={v} max={m} color={c} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* weekly plan view — the whole active plan, organized by weekday (week starts Saturday) */}
      <div className="section-title">
        {t.weeklyPlan}
        <span className="badge">
          {t.mealsDone(todayMeals.filter((m) => checkedIds.has(m.id!)).length, todayMeals.length)}
        </span>
      </div>

      {meals.length === 0 && (
        <div className="card mb8">
          <Empty icon={<IcMeal size={28} />} title={t.noMealsYet} sub={t.mealImportHint}>
            <button className="btn btn-primary" onClick={() => { setNewMealDays(undefined); setEditing("new"); }}>
              <IcPlus size={17} /> {t.addMeal}
            </button>
          </Empty>
        </div>
      )}

      {meals.length > 0 &&
        [6, 0, 1, 2, 3, 4, 5].map((wd) => {
          const dayMeals = meals.filter((m) => m.days.length === 0 || m.days.includes(wd));
          const isToday = wd === todayWd;
          const open = openDays.includes(wd);
          const dayKcal = dayMeals.reduce((s, m) => s + m.kcal, 0);
          return (
            <div className="card mb8" key={wd} style={{ padding: 0, overflow: "hidden", borderColor: isToday ? "var(--ink)" : undefined }}>
              <button
                className="spread"
                style={{ width: "100%", padding: "13px 16px", textAlign: "start" }}
                onClick={() => setOpenDays((c) => (c.includes(wd) ? c.filter((x) => x !== wd) : [...c, wd]))}
              >
                <span className="row" style={{ gap: 8 }}>
                  <span style={{ fontWeight: 900 }}>{t.wd[wd]}</span>
                  {isToday && <span className="badge accent">{t.today}</span>}
                </span>
                <span className="row" style={{ gap: 8 }}>
                  {dayMeals.length > 0 && (
                    <span className="muted" style={{ fontSize: "0.75rem" }}>
                      {dayMeals.length} · {dayKcal} {t.kcal}
                    </span>
                  )}
                  <span
                    style={{
                      color: "var(--ink-3)",
                      display: "flex",
                      transform: open ? "rotate(90deg)" : "var(--chev, none)",
                      transition: "transform .2s ease",
                    }}
                  >
                    <IcChevron size={15} />
                  </span>
                </span>
              </button>

              {open && (
                <div style={{ padding: "0 16px 12px", borderTop: "1px solid var(--line)" }}>
                  {dayMeals.length === 0 && (
                    <div className="muted" style={{ padding: "10px 0", fontSize: "0.82rem" }}>{t.noMealsToday}</div>
                  )}
                  {dayMeals.map((m) => {
                    const on = isToday && checkedIds.has(m.id!);
                    return (
                      <div className="list-item" key={m.id} style={{ opacity: on ? 0.65 : 1 }}>
                        {isToday && <Checkbox on={on} onToggle={() => toggle(m)} />}
                        <div
                          className="grow"
                          onClick={() => (isToday ? toggle(m) : setEditing(m))}
                          style={{ cursor: "pointer", minWidth: 0 }}
                        >
                          <div style={{ fontWeight: 700, textDecoration: on ? "line-through" : "none" }}>{m.name}</div>
                          <div className="muted" style={{ fontSize: "0.76rem" }}>
                            {m.kcal} {t.kcal} · {t.protein[0]} {m.protein} · {t.carbs[0]} {m.carbs} · {t.fat[0]} {m.fat}
                            {m.days.length > 0 && ` · ${m.days.map((d) => t.wdShort[d]).join("، ")}`}
                          </div>
                          {m.ingredients.length > 0 && (
                            <div className="muted" style={{ fontSize: "0.72rem", lineHeight: 1.5, marginTop: 2 }}>
                              {m.ingredients.map((i) => i.name).join(" · ")}
                            </div>
                          )}
                        </div>
                        <button className="icon-btn" style={{ width: 34, height: 34, minHeight: 34 }} onClick={() => setEditing(m)}>
                          <IcEdit size={14} />
                        </button>
                        <button className="icon-btn" style={{ width: 34, height: 34, minHeight: 34, color: "var(--bad)" }} onClick={() => remove(m)}>
                          <IcTrash size={14} />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    className="btn btn-ghost btn-sm mt8"
                    onClick={() => { setNewMealDays([wd]); setEditing("new"); }}
                  >
                    <IcPlus size={14} /> {t.addMeal} — {t.wd[wd]}
                  </button>
                </div>
              )}
            </div>
          );
        })}

      {editing && activePlan?.id && (
        <MealForm
          initial={editing === "new" ? null : editing}
          onClose={() => { setEditing(null); setNewMealDays(undefined); }}
          maxOrder={meals.length}
          planId={activePlan.id}
          defaultDays={newMealDays}
        />
      )}

      {editTargets && <TargetsSheet onClose={() => setEditTargets(false)} />}

      {plansSheet && <PlansSheet onClose={() => setPlansSheet(false)} />}

      {importPreview && (
        <Sheet open onClose={() => setImportPreview(null)} title={t.importPreview}>
          <p className="muted mb8" style={{ fontSize: "0.78rem" }}>{t.mealImportHint}</p>
          <div className="card" style={{ padding: "4px 16px", maxHeight: "40dvh", overflowY: "auto" }}>
            {importPreview.map((m, i) => (
              <div className="list-item" key={i}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{m.name}</div>
                  <div className="muted">
                    {m.kcal} {t.kcal} · {t.protein[0]} {m.protein} · {t.carbs[0]} {m.carbs} · {t.fat[0]} {m.fat}
                    {m.days.length > 0 && ` · ${m.days.map((d) => t.wdShort[d]).join("، ")}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button
            className="btn btn-primary btn-block mt16"
            onClick={async () => {
              await db.meals.bulkAdd(importPreview);
              toast(t.mealsImported(importPreview.length));
              setImportPreview(null);
            }}
          >
            {t.confirm}
          </button>
        </Sheet>
      )}
    </div>
  );
}

/* ---------- meal plans management ---------- */

function PlansSheet({ onClose }: { onClose: () => void }) {
  const { plans, activePlan, setActivePlan } = useApp();
  const { t } = useT();
  const toast = useToast();
  const [form, setForm] = useState<Partial<MealPlan> | null>(null);

  const savePlan = async () => {
    if (!form?.name?.trim()) return;
    const data = {
      name: form.name.trim(),
      kcal: Number(form.kcal) || 2000,
      protein: Number(form.protein) || 120,
      carbs: Number(form.carbs) || 200,
      fat: Number(form.fat) || 60,
    };
    if (form.id) {
      await db.mealPlans.update(form.id, data);
    } else {
      const id = (await db.mealPlans.add({ ...data, createdAt: new Date().toISOString() })) as number;
      await setActivePlan(id);
    }
    setForm(null);
    toast(t.done + " ✓");
  };

  const removePlan = async (id: number) => {
    if (!confirm(t.deletePlanWarn)) return;
    await db.meals.where("planId").equals(id).delete();
    await db.mealPlans.delete(id);
    if (activePlan?.id === id) {
      const rest = plans.filter((p) => p.id !== id);
      if (rest.length) await setActivePlan(rest[0].id!);
    }
    toast(t.done + " ✓");
  };

  return (
    <Sheet open onClose={onClose} title={t.mealPlansTitle}>
      <p className="muted mb12" style={{ fontSize: "0.78rem" }}>{t.planKeepNote}</p>
      {plans.map((p) => (
        <div className="card mb8" key={p.id} style={{ padding: 12 }}>
          <div className="row">
            <div className="grow">
              <div style={{ fontWeight: 700 }}>
                {p.name}
                {p.id === activePlan?.id && <span className="badge accent" style={{ marginInlineStart: 8 }}>{t.activeLabel}</span>}
              </div>
              <div className="muted" style={{ fontSize: "0.75rem" }}>
                {p.kcal} {t.kcal} · {t.protein[0]} {p.protein} · {t.carbs[0]} {p.carbs} · {t.fat[0]} {p.fat}
              </div>
            </div>
            {p.id !== activePlan?.id && (
              <button className="btn btn-ghost btn-sm" onClick={() => setActivePlan(p.id!)}>
                {t.activate}
              </button>
            )}
            <button className="icon-btn" style={{ width: 36, height: 36, minHeight: 36 }} onClick={() => setForm({ ...p })}>
              <IcEdit size={15} />
            </button>
            {plans.length > 1 && (
              <button
                className="icon-btn"
                style={{ width: 36, height: 36, minHeight: 36, color: "var(--bad)" }}
                onClick={() => removePlan(p.id!)}
              >
                <IcTrash size={15} />
              </button>
            )}
          </div>
        </div>
      ))}

      {form ? (
        <div className="card mt12" style={{ padding: 14 }}>
          <Field label={t.planName}>
            <input className="input" value={form.name ?? ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t.calories}>
            <NumInput value={form.kcal ?? ""} onChange={(v) => setForm({ ...form, kcal: v === "" ? undefined : v })} suffix={t.kcal} />
          </Field>
          <div className="input-row">
            <Field label={t.protein}>
              <NumInput value={form.protein ?? ""} onChange={(v) => setForm({ ...form, protein: v === "" ? undefined : v })} suffix="g" />
            </Field>
            <Field label={t.carbs}>
              <NumInput value={form.carbs ?? ""} onChange={(v) => setForm({ ...form, carbs: v === "" ? undefined : v })} suffix="g" />
            </Field>
            <Field label={t.fat}>
              <NumInput value={form.fat ?? ""} onChange={(v) => setForm({ ...form, fat: v === "" ? undefined : v })} suffix="g" />
            </Field>
          </div>
          <div className="row">
            <button className="btn btn-ghost" onClick={() => setForm(null)}>{t.cancel}</button>
            <button className="btn btn-primary grow" disabled={!form.name?.trim()} onClick={savePlan}>{t.save}</button>
          </div>
        </div>
      ) : (
        <button className="btn btn-primary btn-block mt12" onClick={() => setForm({})}>
          <IcPlus size={17} /> {t.addPlan}
        </button>
      )}
    </Sheet>
  );
}

/* ---------- targets ---------- */

function TargetsSheet({ onClose }: { onClose: () => void }) {
  const { targets, saveTargets, profile } = useApp();
  const { t } = useT();
  const [kcal, setKcal] = useState<number | "">(targets.kcal);
  const [protein, setProtein] = useState<number | "">(targets.protein);
  const [carbs, setCarbs] = useState<number | "">(targets.carbs);
  const [fat, setFat] = useState<number | "">(targets.fat);

  return (
    <Sheet open onClose={onClose} title={t.editTargets}>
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

/* ---------- meal form ---------- */

function MealForm({
  initial,
  onClose,
  maxOrder,
  planId,
  defaultDays,
}: {
  initial: Meal | null;
  onClose: () => void;
  maxOrder: number;
  planId: number;
  defaultDays?: number[];
}) {
  const { t } = useT();
  const toast = useToast();
  const [name, setName] = useState(initial?.name ?? "");
  const [method, setMethod] = useState<"manual" | "ingredients">(initial?.method ?? "manual");
  const [kcal, setKcal] = useState<number | "">(initial?.kcal ?? "");
  const [protein, setProtein] = useState<number | "">(initial?.protein ?? "");
  const [carbs, setCarbs] = useState<number | "">(initial?.carbs ?? "");
  const [fat, setFat] = useState<number | "">(initial?.fat ?? "");
  const [ings, setIngs] = useState<Ingredient[]>(initial?.ingredients ?? []);
  const [days, setDays] = useState<number[]>(initial?.days ?? defaultDays ?? []);
  const [everyDay, setEveryDay] = useState(initial ? initial.days.length === 0 : !defaultDays?.length);

  const sum = ings.reduce(
    (a, i) => ({ kcal: a.kcal + (i.kcal || 0), protein: a.protein + (i.protein || 0), carbs: a.carbs + (i.carbs || 0), fat: a.fat + (i.fat || 0) }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const macros =
    method === "ingredients"
      ? sum
      : { kcal: Number(kcal) || 0, protein: Number(protein) || 0, carbs: Number(carbs) || 0, fat: Number(fat) || 0 };

  const toggleDay = (d: number) =>
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const save = async () => {
    const meal: Meal = {
      ...(initial ?? { order: maxOrder, planId }),
      name: name.trim(),
      method,
      kcal: Math.round(macros.kcal),
      protein: Math.round(macros.protein * 10) / 10,
      carbs: Math.round(macros.carbs * 10) / 10,
      fat: Math.round(macros.fat * 10) / 10,
      ingredients: method === "ingredients" ? ings.filter((i) => i.name.trim()) : [],
      days: everyDay ? [] : [...days].sort(),
    };
    if (initial?.id) await db.meals.put(meal);
    else await db.meals.add(meal);
    toast(t.done + " ✓");
    onClose();
  };

  const setIng = (i: number, patch: Partial<Ingredient>) =>
    setIngs((cur) => cur.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Sheet open onClose={onClose} title={initial ? t.edit : t.addMeal}>
      <Field label={t.mealName}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>

      <div className="field">
        <Seg
          options={[
            { value: "manual" as const, label: t.manualMacros },
            { value: "ingredients" as const, label: t.fromIngredients },
          ]}
          value={method}
          onChange={setMethod}
        />
      </div>

      {method === "manual" ? (
        <>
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
        </>
      ) : (
        <>
          {ings.map((ing, i) => (
            <div className="card mb8" key={i} style={{ padding: 12 }}>
              <div className="row mb8">
                <input
                  className="input grow"
                  style={{ minHeight: 44 }}
                  placeholder={t.ingredientName}
                  value={ing.name}
                  onChange={(e) => setIng(i, { name: e.target.value })}
                />
                <button className="icon-btn" style={{ width: 36, height: 36, minHeight: 36, color: "var(--bad)" }} onClick={() => setIngs((c) => c.filter((_, j) => j !== i))}>
                  <IcX size={15} />
                </button>
              </div>
              <div className="input-row">
                {(["kcal", "protein", "carbs", "fat"] as const).map((f) => (
                  <input
                    key={f}
                    className="input"
                    style={{ minHeight: 42, padding: "6px 10px", fontSize: "0.88rem" }}
                    type="number"
                    inputMode="decimal"
                    placeholder={f === "kcal" ? t.kcal : t[f]}
                    value={ing[f] || ""}
                    onChange={(e) => setIng(i, { [f]: Number(e.target.value) || 0 })}
                  />
                ))}
              </div>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm mb12" onClick={() => setIngs((c) => [...c, { name: "", kcal: 0, protein: 0, carbs: 0, fat: 0 }])}>
            <IcPlus size={15} /> {t.addIngredient}
          </button>
          <div className="badge accent mb12" style={{ fontSize: "0.82rem" }}>
            {Math.round(sum.kcal)} {t.kcal} · {t.protein[0]} {Math.round(sum.protein)} · {t.carbs[0]} {Math.round(sum.carbs)} · {t.fat[0]} {Math.round(sum.fat)}
          </div>
        </>
      )}

      <Field label={t.mealDays}>
        <div className="chips">
          <button className={`chip ${everyDay ? "on" : ""}`} onClick={() => setEveryDay(true)}>
            {t.everyDay}
          </button>
          {t.wdShort.map((d, i) => (
            <button
              key={i}
              className={`chip ${!everyDay && days.includes(i) ? "on" : ""}`}
              onClick={() => {
                setEveryDay(false);
                toggleDay(i);
              }}
            >
              {d}
            </button>
          ))}
        </div>
      </Field>

      <button className="btn btn-primary btn-block" disabled={!name.trim()} onClick={save}>
        {t.save}
      </button>
    </Sheet>
  );
}

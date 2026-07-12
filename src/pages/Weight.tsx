import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type InBodyReport } from "../db";
import { useApp } from "../ctx";
import { useT } from "../i18n";
import { Sheet, Field, NumInput, useToast, Empty } from "../components/ui";
import { LineChart } from "../components/charts";
import { IcPlus, IcScale, IcTrash, IcBody, IcCheck } from "../components/icons";
import { todayStr, weeklyAverages, round1, toDisplayWeight, fromDisplayWeight } from "../utils";

export default function Weight() {
  const { settings } = useApp();
  const { t } = useT();
  const toast = useToast();
  const today = todayStr();
  const unit = settings.unit;
  const uLabel = unit === "kg" ? t.kg : t.lb;

  const [input, setInput] = useState<number | "">("");
  const [inbodyForm, setInbodyForm] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const weights = useLiveQuery(() => db.weights.orderBy("date").toArray(), []) ?? [];
  const inbody = useLiveQuery(() => db.inbody.orderBy("date").reverse().toArray(), []) ?? [];

  const todayEntry = weights.find((w) => w.date === today);
  const avgs = weeklyAverages(weights);

  const dv = (kg: number) => round1(toDisplayWeight(kg, unit));

  const saveToday = async () => {
    if (input === "") return;
    const kg = round1(fromDisplayWeight(Number(input), unit));
    if (todayEntry) await db.weights.update(todayEntry.id!, { weight: kg });
    else await db.weights.add({ date: today, weight: kg });
    setInput("");
    toast(t.weightSaved);
  };

  const feedback = (diff: number): { text: string; color: string } => {
    if (Math.abs(diff) < 0.1) return { text: t.fb_stable, color: "var(--ink-3)" };
    if (diff < 0) return { text: t.fb_great, color: "var(--good)" };
    return { text: t.fb_up, color: "var(--warn)" };
  };

  const chartData = weights.slice(-60).map((w) => ({ label: w.date.slice(5), value: toDisplayWeight(w.weight, unit) }));

  return (
    <div className="page">
      <h1 className="page-title">{t.weight}</h1>

      {/* log today */}
      <div className="card">
        <div className="stat-label mb8">{t.todayWeight}</div>
        <div className="row">
          <NumInput
            value={input}
            onChange={setInput}
            placeholder={todayEntry ? `${dv(todayEntry.weight)}` : "—"}
            suffix={uLabel}
            step={0.1}
          />
          <button className="btn btn-accent" style={{ flexShrink: 0 }} disabled={input === ""} onClick={saveToday}>
            <IcCheck size={17} /> {t.save}
          </button>
        </div>
        {todayEntry && (
          <div className="muted mt8">
            {t.today}: {dv(todayEntry.weight)} {uLabel} ✓
          </div>
        )}
      </div>

      {/* chart */}
      {chartData.length > 1 && (
        <div className="card mt12">
          <div className="stat-label mb8">{t.weightProgress}</div>
          <LineChart data={chartData} unit={uLabel} />
        </div>
      )}

      {/* weekly averages */}
      <div className="section-title">{t.weeklyAverages}</div>
      {avgs.length === 0 ? (
        <div className="card">
          <Empty icon={<IcScale size={28} />} title={t.noData} />
        </div>
      ) : (
        <div className="card" style={{ padding: "4px 16px" }}>
          {[...avgs].reverse().slice(0, 8).map((a, i, arr) => {
            const prev = arr[i + 1];
            const diff = prev ? round1(a.avg - prev.avg) : 0;
            const fb = prev ? feedback(diff) : null;
            return (
              <div className="list-item" key={a.week}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>
                    {t.week} {a.week.slice(5)}
                  </div>
                  <div className="muted">{a.count} {t.entries}</div>
                </div>
                {fb && (
                  <div style={{ textAlign: "end" }}>
                    <div style={{ fontSize: "0.78rem", fontWeight: 600, color: fb.color }}>{fb.text}</div>
                    <div className="muted" style={{ fontSize: "0.72rem" }}>
                      {diff > 0 ? "+" : ""}{dv(diff)} {uLabel}
                    </div>
                  </div>
                )}
                <span className="stat-num" style={{ fontSize: "1.15rem" }}>{dv(a.avg)}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* history */}
      {weights.length > 0 && (
        <>
          <div className="section-title">
            {t.weightHistory}
            {weights.length > 7 && (
              <button className="link" onClick={() => setShowAll(!showAll)}>
                {showAll ? t.close : t.viewAll}
              </button>
            )}
          </div>
          <div className="card" style={{ padding: "4px 16px" }}>
            {[...weights].reverse().slice(0, showAll ? undefined : 7).map((w) => (
              <div className="list-item" key={w.id}>
                <div className="grow" style={{ fontWeight: 500 }}>{w.date}</div>
                <span style={{ fontWeight: 700 }}>{dv(w.weight)} {uLabel}</span>
                <button
                  className="icon-btn"
                  style={{ width: 34, height: 34, minHeight: 34, color: "var(--bad)" }}
                  onClick={async () => {
                    if (confirm(t.deleteConfirm)) await db.weights.delete(w.id!);
                  }}
                >
                  <IcTrash size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* InBody */}
      <div className="section-title">
        {t.inbodyReports}
        <button className="link" onClick={() => setInbodyForm(true)}>+ {t.add}</button>
      </div>
      {inbody.length === 0 ? (
        <div className="card">
          <Empty icon={<IcBody size={28} />} title={t.noData}>
            <button className="btn btn-primary" onClick={() => setInbodyForm(true)}>
              <IcPlus size={17} /> {t.addInbody}
            </button>
          </Empty>
        </div>
      ) : (
        inbody.map((r) => (
          <div className="card mb8" key={r.id} style={{ padding: 14 }}>
            <div className="spread mb8">
              <span style={{ fontWeight: 900 }}>{r.date}</span>
              <button
                className="icon-btn"
                style={{ width: 34, height: 34, minHeight: 34, color: "var(--bad)" }}
                onClick={async () => {
                  if (confirm(t.deleteConfirm)) await db.inbody.delete(r.id!);
                }}
              >
                <IcTrash size={14} />
              </button>
            </div>
            <div className="grid-3">
              {(
                [
                  [t.weight, r.weight != null ? `${dv(r.weight)} ${uLabel}` : null],
                  [t.bodyFat, r.fatPct != null ? `${r.fatPct}%` : null],
                  [t.muscleMass, r.muscleMass != null ? `${dv(r.muscleMass)} ${uLabel}` : null],
                  [t.visceralFat, r.visceral != null ? `${r.visceral}` : null],
                  [t.water, r.water != null ? `${r.water}%` : null],
                  [t.bmr, r.bmr != null ? `${r.bmr}` : null],
                ] as [string, string | null][]
              )
                .filter(([, v]) => v !== null)
                .map(([k, v]) => (
                  <div key={k} className="tc" style={{ background: "var(--surface-2)", borderRadius: 12, padding: "8px 4px" }}>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{v}</div>
                    <div className="stat-label" style={{ fontSize: "0.68rem" }}>{k}</div>
                  </div>
                ))}
            </div>
            {r.notes && <div className="muted mt8">{r.notes}</div>}
          </div>
        ))
      )}

      {inbodyForm && <InBodyForm onClose={() => setInbodyForm(false)} unit={unit} uLabel={uLabel} />}
    </div>
  );
}

function InBodyForm({ onClose, unit, uLabel }: { onClose: () => void; unit: "kg" | "lb"; uLabel: string }) {
  const { t } = useT();
  const toast = useToast();
  const [date, setDate] = useState(todayStr());
  const [weight, setWeight] = useState<number | "">("");
  const [fatPct, setFatPct] = useState<number | "">("");
  const [muscle, setMuscle] = useState<number | "">("");
  const [visceral, setVisceral] = useState<number | "">("");
  const [water, setWater] = useState<number | "">("");
  const [bmr, setBmr] = useState<number | "">("");
  const [notes, setNotes] = useState("");

  const save = async () => {
    const r: InBodyReport = {
      date,
      weight: weight === "" ? undefined : fromDisplayWeight(Number(weight), unit),
      fatPct: fatPct === "" ? undefined : Number(fatPct),
      muscleMass: muscle === "" ? undefined : fromDisplayWeight(Number(muscle), unit),
      visceral: visceral === "" ? undefined : Number(visceral),
      water: water === "" ? undefined : Number(water),
      bmr: bmr === "" ? undefined : Number(bmr),
      notes: notes.trim() || undefined,
    };
    await db.inbody.add(r);
    toast(t.done + " ✓");
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={t.addInbody}>
      <Field label={t.today}>
        <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="input-row">
        <Field label={t.weight}>
          <NumInput value={weight} onChange={setWeight} suffix={uLabel} step={0.1} />
        </Field>
        <Field label={t.bodyFat}>
          <NumInput value={fatPct} onChange={setFatPct} suffix="%" step={0.1} />
        </Field>
      </div>
      <div className="input-row">
        <Field label={t.muscleMass}>
          <NumInput value={muscle} onChange={setMuscle} suffix={uLabel} step={0.1} />
        </Field>
        <Field label={t.visceralFat}>
          <NumInput value={visceral} onChange={setVisceral} step={0.5} />
        </Field>
      </div>
      <div className="input-row">
        <Field label={t.water}>
          <NumInput value={water} onChange={setWater} suffix="%" step={0.1} />
        </Field>
        <Field label={t.bmr}>
          <NumInput value={bmr} onChange={setBmr} suffix={t.kcal} />
        </Field>
      </div>
      <Field label={t.notes}>
        <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <button className="btn btn-primary btn-block" onClick={save}>
        {t.save}
      </button>
    </Sheet>
  );
}

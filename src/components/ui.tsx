import { type ReactNode, useEffect, useState, createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { IcCheck, IcChevron, IcX } from "./icons";

/* ---------- Sheet (bottom modal) ---------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        {title && (
          <div className="spread mb12">
            <h3 style={{ margin: 0 }}>{title}</h3>
            <button className="icon-btn" onClick={onClose} aria-label="close">
              <IcX size={18} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body
  );
}

/* ---------- Sub page (full screen) ---------- */
export function SubPage({
  title,
  onBack,
  children,
  action,
}: {
  title: string;
  onBack: () => void;
  children: ReactNode;
  action?: ReactNode;
}) {
  return createPortal(
    <div className="subpage">
      <div className="subpage-inner">
        <div className="subpage-head">
          <button className="icon-btn" onClick={onBack} aria-label="back" style={{ transform: "var(--flip, none)" }}>
            <IcChevron size={20} />
          </button>
          <h2>{title}</h2>
          {action}
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

/* ---------- Toast ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2400);
    return () => clearTimeout(id);
  }, [msg]);
  return (
    <ToastCtx.Provider value={setMsg}>
      {children}
      {msg && <div className="toast">{msg}</div>}
    </ToastCtx.Provider>
  );
}

/* ---------- Small pieces ---------- */
export function Checkbox({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      className={`check ${on ? "on" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      aria-checked={on}
      role="checkbox"
    >
      <IcCheck size={15} />
    </button>
  );
}

export function ProgressBar({
  value,
  max,
  color,
}: {
  value: number;
  max: number;
  color?: string;
}) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="pbar">
      <div style={{ width: `${pct}%`, background: color ?? "var(--accent)" }} />
    </div>
  );
}

export function Stars({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <div className="stars">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} className={n <= value ? "on" : ""} onClick={() => onChange?.(n)} aria-label={`${n}`}>
          ★
        </button>
      ))}
    </div>
  );
}

export function Seg<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="field">
      <label>
        {label}
        {hint && <span className="muted"> · {hint}</span>}
      </label>
      {children}
    </div>
  );
}

export function NumInput({
  value,
  onChange,
  placeholder,
  step,
  min,
  max,
  suffix,
}: {
  value: number | "";
  onChange: (v: number | "") => void;
  placeholder?: string;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
}) {
  return (
    <div style={{ position: "relative" }}>
      <input
        className="input"
        type="number"
        inputMode="decimal"
        value={value}
        step={step}
        min={min}
        max={max}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
        style={suffix ? { paddingInlineEnd: 52 } : undefined}
      />
      {suffix && (
        <span
          className="muted"
          style={{
            position: "absolute",
            insetInlineEnd: 16,
            top: "50%",
            transform: "translateY(-50%)",
            fontWeight: 600,
          }}
        >
          {suffix}
        </span>
      )}
    </div>
  );
}

export function Empty({ icon, title, sub, children }: { icon: ReactNode; title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="art">{icon}</div>
      <h4>{title}</h4>
      {sub && <p>{sub}</p>}
      {children && <div className="mt16">{children}</div>}
    </div>
  );
}

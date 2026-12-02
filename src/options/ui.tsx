import React from "react";
import { AlertTriangle, Check } from "lucide-react";
import { sanitizeCommandSlug } from "../shared/utils/id";

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  children,
  variant = "secondary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      {...props}
      className={cx(
        "pd-button",
        variant === "primary" && "pd-button-primary",
        variant === "secondary" && "pd-button-secondary",
        variant === "ghost" && "pd-button-ghost",
        variant === "danger" && "pd-button-danger",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-[var(--pd-border)] bg-[var(--pd-surface)] shadow-[var(--pd-shadow-sm)]", className)}>{children}</section>;
}

export function SectionHeader({
  title,
  description,
  action,
  icon
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {icon ? (
          <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--pd-accent-subtle)] text-[var(--pd-accent)]">{icon}</div>
        ) : null}
        <div>
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-[var(--pd-text)]">{title}</h2>
          {description ? <p className="mt-1 text-sm leading-5 text-[var(--pd-text-muted)]">{description}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("block", className)}>
      <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--pd-text-muted)]">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <span className="mt-1.5 flex items-center gap-1 text-xs leading-5 text-[var(--pd-danger)]">
          <AlertTriangle size={12} /> {error}
        </span>
      ) : hint ? (
        <span className="mt-1.5 block text-xs leading-5 text-[var(--pd-text-subtle)]">{hint}</span>
      ) : null}
    </label>
  );
}

const controlClass =
  "w-full rounded-xl border border-[var(--pd-border)] bg-[var(--pd-surface-sunken)] px-3 text-sm text-[var(--pd-text)] outline-none transition placeholder:text-[var(--pd-text-subtle)] focus:border-[var(--pd-accent)] focus:bg-[var(--pd-surface-elevated)] focus:ring-4 focus:ring-[var(--pd-focus-ring)] [&[aria-invalid=true]]:border-[var(--pd-danger)] [&[aria-invalid=true]]:focus:border-[var(--pd-danger)] [&[aria-invalid=true]]:focus:ring-[color-mix(in_srgb,var(--pd-danger)_25%,transparent)]";

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(controlClass, "h-10", props.className)} />;
}

/**
 * A "/command" editor whose leading slash is a fixed, non-editable glyph rather than
 * part of the text value — the user can only type the slug after it, and every
 * keystroke is sanitized to the same grammar the in-page trigger parser accepts
 * (see commandParser.ts COMMAND_BODY), so invalid commands can't be typed at all.
 */
export function CommandInput({
  value,
  onChange,
  className,
  invalid,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string;
  onChange(nextCommand: string): void;
  invalid?: boolean;
}) {
  const slug = value.replace(/^\//, "");
  return (
    <div
      className={cx(
        "flex h-10 items-center gap-0.5 rounded-xl border bg-[var(--pd-surface-sunken)] pl-3 pr-1 text-sm text-[var(--pd-text)] outline-none transition focus-within:bg-[var(--pd-surface-elevated)] focus-within:ring-4",
        invalid
          ? "border-[var(--pd-danger)] focus-within:border-[var(--pd-danger)] focus-within:ring-[color-mix(in_srgb,var(--pd-danger)_25%,transparent)]"
          : "border-[var(--pd-border)] focus-within:border-[var(--pd-accent)] focus-within:ring-[var(--pd-focus-ring)]",
        className
      )}
    >
      <span className="select-none font-mono text-[var(--pd-text-subtle)]" aria-hidden="true">
        /
      </span>
      <input
        {...props}
        value={slug}
        onChange={(event) => onChange(`/${sanitizeCommandSlug(event.target.value)}`)}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-sm text-[var(--pd-text)] outline-none focus:ring-0"
      />
    </div>
  );
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(controlClass, "resize-y p-3 leading-6", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(controlClass, "h-10", props.className)} />;
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "blue" | "green" | "red" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5",
        tone === "neutral" && "bg-[var(--pd-bg-subtle)] text-[var(--pd-text-muted)]",
        tone === "blue" && "bg-[var(--pd-accent-subtle)] text-[var(--pd-accent)]",
        tone === "green" && "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
        tone === "red" && "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
      )}
    >
      {children}
    </span>
  );
}

export function SaveState({ status, dirty }: { status: string; dirty: boolean }) {
  if (status && !(dirty && status === "Saved locally")) {
    const error = /fail|collision|error|missing|could not be confirmed/i.test(status);
    return (
      <span className={cx("inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold [&>svg]:shrink-0", error ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200")}>
        {error ? <AlertTriangle size={13} /> : <Check size={13} />}
        <span className="min-w-0 [overflow-wrap:anywhere]">{status}</span>
      </span>
    );
  }
  return (
    <span className={cx("inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold [&>svg]:shrink-0", dirty ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" : "bg-[var(--pd-bg-subtle)] text-[var(--pd-text-muted)]")}>
      {dirty ? "Unsaved changes" : "Saved"}
    </span>
  );
}

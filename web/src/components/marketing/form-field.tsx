import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** Поле формы публичной части: подпись, подсказка и ошибка связаны с полем через id (aria-describedby). */
export function FormField({
  id,
  label,
  hint,
  error,
  optionalLabel,
  className,
  children,
}: {
  id: string;
  label: React.ReactNode;
  hint?: string;
  error?: string;
  /** Подпись «необязательно» для необязательных полей. */
  optionalLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[15px] font-semibold">
        {label}
        {optionalLabel && <span className="font-normal text-muted-foreground"> · {optionalLabel}</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}
    </div>
  );
}

/** aria-атрибуты поля по ошибке и подсказке. */
export function describedBy(id: string, opts: { hint?: string; error?: string }) {
  const ids = [opts.error ? `${id}-error` : opts.hint ? `${id}-hint` : null].filter(Boolean);
  return {
    "aria-invalid": opts.error ? true : undefined,
    "aria-describedby": ids.length ? ids.join(" ") : undefined,
  } as const;
}

/** Базовый стиль полей ввода: 48 px в высоту, 16 px шрифт (без автоувеличения на iOS). */
export const inputClass =
  "block h-12 w-full rounded-xl border border-input bg-card px-4 text-base text-foreground shadow-[inset_0_1px_2px_rgba(43,27,18,0.06)] transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-destructive aria-invalid:ring-destructive/15 disabled:opacity-60";

export const textareaClass =
  "block min-h-28 w-full rounded-xl border border-input bg-card px-4 py-3 text-base text-foreground shadow-[inset_0_1px_2px_rgba(43,27,18,0.06)] transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

/** Ошибка формы целиком (вверху формы), объявляется скринридером. */
export function FormAlert({ message, className }: { message?: string; className?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-2xl border border-destructive/25 bg-danger-soft px-4 py-3 text-[15px] font-medium text-[#8f3424]",
        className,
      )}
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

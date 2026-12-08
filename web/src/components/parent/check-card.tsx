"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** Флажок-карточка: вся карточка — зона нажатия (≥ 48 px), заголовок и пояснение. */
export function CheckCard({
  id,
  checked,
  onChange,
  title,
  description,
  invalid,
  describedBy,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 px-3.5 py-3 transition-colors",
        checked ? "border-primary bg-peach-soft/70" : "border-border bg-background hover:border-primary/40",
        invalid && !checked && "border-destructive/60",
      )}
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="mt-0.5 size-5 rounded-[6px] border-2 bg-card"
      />
      <span className="min-w-0">
        <span className="block text-[15px] leading-snug font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}

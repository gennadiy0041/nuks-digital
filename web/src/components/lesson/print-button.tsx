"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** «Распечатать»: печатается только отчёт (см. стили печати на странице отчёта). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="outline" className="h-11 rounded-xl px-4" onClick={() => window.print()}>
      <Printer aria-hidden />
      {label}
    </Button>
  );
}

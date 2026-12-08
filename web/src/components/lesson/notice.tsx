import Link from "next/link";
import type { CoachKey } from "@nuks/engine";
import { CoachImage } from "@/components/coach-image";
import { Button } from "@/components/ui/button";

/** Дружелюбная заглушка экрана: зверушка, заголовок, текст и одно действие. */
export function Notice({
  coach = "owl",
  title,
  text,
  action,
  headingLevel = 1,
}: {
  coach?: CoachKey;
  title: string;
  text: string;
  action?: { href: string; label: string };
  headingLevel?: 1 | 2;
}) {
  const H = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="felt mx-auto flex max-w-xl flex-col items-center gap-4 rounded-3xl border bg-peach-soft px-6 py-10 text-center">
      <div className="w-28 sm:w-32">
        <CoachImage coach={coach} sizes="128px" alt="" />
      </div>
      <H className="font-display text-xl font-bold tracking-tight sm:text-2xl">{title}</H>
      <p className="max-w-md text-muted-foreground">{text}</p>
      {action && (
        <Button asChild className="h-12 rounded-xl px-6 text-base">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}

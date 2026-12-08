import Link from "next/link";
import { CoachImage } from "@/components/coach-image";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <div className="w-40">
        <CoachImage coach="owl" alt="Сова" />
      </div>
      <h1 className="font-display text-3xl font-bold">Такой страницы нет</h1>
      <p className="text-lg text-muted-foreground">
        Возможно, ссылка устарела или у вас нет доступа к этим данным.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/app" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground">
          В кабинет
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-xl border px-5 font-semibold">
          На главную
        </Link>
      </div>
    </main>
  );
}

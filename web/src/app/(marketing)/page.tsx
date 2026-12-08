import Link from "next/link";

/** ЗАГЛУШКА: лендинг пишет агент «Лендинг и демо». */
export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-24 text-center">
      <h1 className="font-display text-4xl font-bold">NUKS Digital</h1>
      <p className="mt-4 text-lg text-muted-foreground">Цифровой маршрут развития по методике НУКС</p>
      <Link href="/demo" className="mt-8 inline-block rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground">
        Попробовать демо
      </Link>
    </main>
  );
}

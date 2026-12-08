import { DemoButton } from "./demo-button";

/** ЗАГЛУШКА: страницу оформит агент «Лендинг и демо». Логика демо-входа — в ./actions.ts. */
export default function DemoPage() {
  return (
    <main className="mx-auto max-w-xl px-6 py-20 text-center">
      <h1 className="font-display text-3xl font-bold">Демо NUKS Digital</h1>
      <p className="mt-4 text-muted-foreground">
        Откроется ваша собственная песочница: демо-центр с тремя вымышленными детьми и историей занятий. Через 24 часа она
        удалится.
      </p>
      <div className="mt-8">
        <DemoButton />
      </div>
    </main>
  );
}

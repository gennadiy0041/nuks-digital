import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "Занятие",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#f7dcc1",
};

/**
 * Детский режим: во весь экран, без навигации, ссылок наружу и аналитики.
 * Тёплый персиковый фон с войлочной фактурой, как на листе референсов.
 */
export default function KidLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="felt fixed inset-0 overflow-hidden bg-kid-bg text-kid-ink [touch-action:manipulation] select-none">
      {children}
    </div>
  );
}

import { TeamTabs } from "./team-tabs";

/**
 * Шапка страниц раздела руководителя: «Руководитель центра · <центр>», h1 страницы, пояснение и вкладки раздела.
 * Серверный компонент: тексты приходят готовыми (getTeamT на странице).
 */
export function TeamHeader({
  area,
  orgName,
  title,
  description,
}: {
  area: string;
  orgName: string;
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="min-w-0 space-y-1.5">
        <p className="text-sm font-medium text-muted-foreground">
          {area} · <span className="text-foreground/80">{orgName}</span>
        </p>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="max-w-3xl text-muted-foreground">{description}</p>}
      </div>
      <TeamTabs />
    </div>
  );
}

import { cn } from "@/lib/utils";

type IconType = React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/**
 * Уровни заголовков экрана ребёнка. В кабинете родителя имя ребёнка — h1, разделы — h2;
 * в предпросмотре специалиста страница уже имеет h1 и h2 «Так видит родитель», поэтому всё на уровень ниже.
 */
export type HeadingBase = 2 | 3;

export function Heading({
  level,
  className,
  id,
  children,
}: {
  level: 1 | 2 | 3 | 4 | 5;
  className?: string;
  id?: string;
  children: React.ReactNode;
}) {
  const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4" | "h5";
  return (
    <Tag id={id} className={className}>
      {children}
    </Tag>
  );
}

/** Карточка-раздел кабинета родителя: значок в круге, заголовок, содержимое. */
export function ParentSection({
  id,
  icon: Icon,
  title,
  aside,
  base,
  className,
  children,
}: {
  id: string;
  icon: IconType;
  title: React.ReactNode;
  /** Справа от заголовка (счётчик, кнопка). */
  aside?: React.ReactNode;
  base: HeadingBase;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-24 rounded-3xl border bg-card p-5 shadow-xs @lg:p-7", className)}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <Heading
          level={base}
          id={`${id}-title`}
          className="flex items-center gap-3 font-display text-xl leading-tight font-bold tracking-tight @lg:text-2xl"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-peach-soft">
            <Icon className="size-5 text-primary" aria-hidden />
          </span>
          {title}
        </Heading>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Подраздел внутри карточки: небольшой значок и заголовок следующего уровня. */
export function ParentSubsection({
  icon: Icon,
  title,
  level,
  className,
  children,
}: {
  icon?: IconType;
  title: React.ReactNode;
  level: 3 | 4;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-2.5", className)}>
      <Heading level={level} className="flex items-center gap-2 text-base font-semibold @lg:text-lg">
        {Icon && <Icon className="size-5 shrink-0 text-primary" aria-hidden />}
        {title}
      </Heading>
      {children}
    </div>
  );
}

/** Маркированный список простым языком. */
export function Bullets({ items, className }: { items: React.ReactNode[]; className?: string }) {
  return (
    <ul className={cn("space-y-2", className)}>
      {items.map((text, i) => (
        <li key={i} className="flex gap-3 leading-relaxed">
          <span className="mt-2.5 size-2 shrink-0 rounded-full bg-primary/70" aria-hidden />
          <span className="min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}

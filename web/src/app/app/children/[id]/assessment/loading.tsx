import { useTranslations } from "next-intl";
import { PageSkeleton } from "@/components/cabinet/skeletons";

/** Скелетон только этого сегмента: выше страниц ребёнка loading.tsx не ставим — иначе чужой id даст 200 вместо 404. */
export default function Loading() {
  const t = useTranslations("cabinet");
  return <PageSkeleton cards={3} label={t("loading")} />;
}

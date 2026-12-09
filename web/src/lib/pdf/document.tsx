// Image из @react-pdf — не DOM-<img>: alt у него нет, а PDF без тегов. Псевдоним, чтобы jsx-a11y/alt-text не путал их.
import { Document, Image as PdfPicture, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { dateFormatter, intlTag } from "@/lib/format";
import { PDF_FONT_FAMILY } from "./fonts";
import { PdfIcon, type PdfIconName } from "./icons";
import type { PdfTranslate } from "./messages";
import type { PdfDomainLevel, PdfHomeTask, PdfImage, PdfLessonRow, PdfSpecialistData, ReportPdfData } from "./model";

/**
 * PDF-отчёт (A4). Для родителя — спокойный текст без процентов, уровней и терминов; для специалиста — то же
 * плюс уровни шести доменов, занятия со средней оценкой 0–3 и пояснение про AI-модуль.
 * Палитра — токены кабинета (globals.css, «войлок»). Курсив не используется: зарегистрированы только обычный и жирный.
 */

const C = {
  ink: "#2b1b12",
  muted: "#6b5a4e",
  primary: "#a8533a",
  peachSoft: "#fae9d8",
  cream: "#fbf6ef",
  sand: "#f5ede2",
  border: "#e8dccd",
  olive: "#6e7a33",
  warning: "#7a5410",
  warningSoft: "#fbf1dc",
  ai: "#3f5875",
  aiSoft: "#e8eef5",
  track: "#efe5d8",
  white: "#ffffff",
} as const;

const s = StyleSheet.create({
  page: {
    paddingTop: 34,
    paddingBottom: 58,
    paddingHorizontal: 44,
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 10.5,
    color: C.ink,
    backgroundColor: C.white,
  },
  // Межстрочный интервал — на обёртке содержимого, а не на Page: у @react-pdf 4.9 lineHeight, унаследованный
  // фиксированным колонтитулом с render, пересчитывается на каждой странице и уносит колонтитул за пределы листа.
  // lineHeight без своего fontSize считается от 18 pt — поэтому у каждого стиля с другим кеглем свой lineHeight.
  body: { fontSize: 10.5, lineHeight: 1.45 },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 44,
    right: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.75,
    borderTopColor: C.border,
    paddingTop: 6,
    fontSize: 8,
    color: C.muted,
  },
  footerLine: { flex: 1, paddingRight: 12 },

  brandRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  brand: { fontSize: 11.5, lineHeight: 1.3, fontWeight: 700, color: C.primary, letterSpacing: 0.2 },

  titleRow: { flexDirection: "row", alignItems: "center" },
  titleImage: { width: 74, height: 74, borderRadius: 15, marginRight: 16 },
  titleCol: { flex: 1 },
  overline: { fontSize: 8.5, lineHeight: 1.3, fontWeight: 700, color: C.primary, letterSpacing: 0.8, textTransform: "uppercase" },
  h1: { fontSize: 20, fontWeight: 700, lineHeight: 1.2, marginTop: 2 },
  childName: { fontSize: 15, lineHeight: 1.3, fontWeight: 700, marginTop: 4 },
  range: { fontSize: 10, lineHeight: 1.4, color: C.muted, marginTop: 2 },

  metaBox: {
    flexDirection: "row",
    backgroundColor: C.cream,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  metaCol: { flex: 1, paddingRight: 8 },
  metaLabel: { fontSize: 8.5, lineHeight: 1.35, color: C.muted },
  metaValue: { fontSize: 10, fontWeight: 700, lineHeight: 1.3 },
  metaSub: { fontSize: 9, lineHeight: 1.3 },

  section: { marginTop: 14, paddingTop: 11, borderTopWidth: 0.75, borderTopColor: C.border },
  sectionHead: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  bubble: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.peachSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  h2: { fontSize: 13.5, fontWeight: 700, lineHeight: 1.25 },
  p: { marginBottom: 3 },
  muted: { color: C.muted },
  small: { fontSize: 8.5, color: C.muted, marginTop: 4, lineHeight: 1.4 },

  bulletRow: { flexDirection: "row", marginBottom: 2.5 },
  bulletDot: { width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: C.primary, marginTop: 6, marginRight: 8 },
  bulletText: { flex: 1 },

  chips: { flexDirection: "row", flexWrap: "wrap", marginTop: 3 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 0.75,
    borderColor: C.border,
    borderRadius: 11,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginRight: 5,
    marginBottom: 5,
  },
  chipText: { fontSize: 9.5, lineHeight: 1.35 },
  tag: { marginLeft: 5, paddingHorizontal: 4, paddingVertical: 0.5, borderRadius: 4, backgroundColor: C.warningSoft },
  tagText: { fontSize: 7.5, fontWeight: 700, color: C.warning, lineHeight: 1.3 },

  card: { borderWidth: 0.75, borderColor: C.border, borderRadius: 12, padding: 10, marginTop: 7 },
  cardHead: { flexDirection: "row", alignItems: "center" },
  cardImage: { width: 52, height: 52, borderRadius: 10, marginRight: 10 },
  cardTitleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  cardTitle: { fontSize: 12, fontWeight: 700, lineHeight: 1.3 },
  cardMeta: { fontSize: 9, lineHeight: 1.4, color: C.muted, marginTop: 1 },
  cardDone: { fontSize: 9, lineHeight: 1.4, color: C.olive, fontWeight: 700, marginTop: 1 },
  sub: { fontSize: 9.5, lineHeight: 1.35, fontWeight: 700, color: C.primary, marginTop: 6, marginBottom: 1.5 },
  stepRow: { flexDirection: "row", marginBottom: 2 },
  stepNum: { width: 14, fontWeight: 700, color: C.muted },
  stopBox: { marginTop: 7, backgroundColor: C.peachSoft, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 9 },
  stopHead: { flexDirection: "row", alignItems: "center", marginBottom: 3 },
  stopTitle: { fontSize: 9.5, lineHeight: 1.35, fontWeight: 700, marginLeft: 5 },
  stopGrid: { flexDirection: "row", flexWrap: "wrap" },
  stopItem: { width: "50%", flexDirection: "row", paddingRight: 8, marginBottom: 1.5 },
  stopText: { flex: 1, fontSize: 9, lineHeight: 1.35 },
  note: { marginTop: 7, borderLeftWidth: 2, borderLeftColor: C.primary, paddingLeft: 8 },
  noteLabel: { fontSize: 9, lineHeight: 1.35, fontWeight: 700, color: C.muted },

  closing: {
    flexDirection: "row",
    backgroundColor: C.sand,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 16,
  },
  closingCol: { flex: 1, marginLeft: 8 },
  closingText: { fontSize: 9.5, lineHeight: 1.4 },
  closingNote: { fontSize: 8.5, lineHeight: 1.4, color: C.muted, marginTop: 3 },

  partLabel: { marginTop: 16, backgroundColor: C.peachSoft, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10 },
  partLabelText: { fontSize: 9.5, lineHeight: 1.35, fontWeight: 700 },

  levelRow: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
  levelName: { width: 178, flexDirection: "row", alignItems: "center", paddingRight: 8 },
  levelDot: { width: 7, height: 7, borderRadius: 3.5, marginRight: 6 },
  levelNameText: { fontSize: 9.5, lineHeight: 1.25, flex: 1 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.track, position: "relative" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 4 },
  marker: { position: "absolute", top: -2.5, width: 1.5, height: 13, backgroundColor: C.ink },
  levelValue: { width: 30, textAlign: "right", fontSize: 10.5, lineHeight: 1.3, fontWeight: 700 },
  levelChange: { width: 92, textAlign: "right", fontSize: 8.5, lineHeight: 1.3, color: C.muted },

  table: { marginTop: 2 },
  tr: { flexDirection: "row", paddingVertical: 3.5, paddingHorizontal: 6, borderBottomWidth: 0.5, borderBottomColor: C.border },
  th: { backgroundColor: C.cream, borderBottomWidth: 0, borderRadius: 6 },
  thText: { fontSize: 8.5, lineHeight: 1.3, fontWeight: 700, color: C.muted },
  cDate: { flex: 2.2 },
  cNum: { flex: 1, textAlign: "center" },
  cStop: { flex: 1.2, textAlign: "center" },
  cAvg: { flex: 1.6, textAlign: "right" },
  td: { fontSize: 9.5, lineHeight: 1.35 },

  aiBox: {
    flexDirection: "row",
    backgroundColor: C.aiSoft,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  aiText: { flex: 1, fontSize: 9, color: C.ai, marginLeft: 8, lineHeight: 1.4 },
});

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function pdfSrc(image: PdfImage) {
  return { data: image.data, format: image.format };
}

function DemoTag({ label }: { label: string }) {
  return (
    <View style={s.tag}>
      <Text style={s.tagText}>{label}</Text>
    </View>
  );
}

/**
 * Раздел с заголовком. lead — начало раздела, которое не отрывается от заголовка (переносится на новую страницу
 * вместе с ним): иначе заголовок «Что делать дома» оставался бы внизу страницы, а карточки — на следующей.
 */
function Section({
  icon,
  title,
  lead,
  children,
}: {
  icon: PdfIconName;
  title: string;
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const head = (
    <View style={s.sectionHead} minPresenceAhead={lead ? undefined : 36} wrap={false}>
      <View style={s.bubble}>
        <PdfIcon name={icon} size={12} color={C.primary} />
      </View>
      <Text style={s.h2}>{title}</Text>
    </View>
  );
  return (
    <View style={s.section}>
      {lead ? (
        <View wrap={false}>
          {head}
          {lead}
        </View>
      ) : (
        head
      )}
      {children}
    </View>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <View>
      {items.map((text, i) => (
        <View key={i} style={s.bulletRow} wrap={false}>
          <View style={s.bulletDot} />
          <Text style={s.bulletText}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Карточка задания не разрывается между страницами, пока она заведомо короче страницы. Длинный комментарий
 * специалиста или длинная инструкция — пусть переносится: неразрывный блок выше листа @react-pdf обрезал бы.
 */
function cardFitsPage(task: PdfHomeTask): boolean {
  const text = (task.note ?? "").length + task.instructions.join("").length + task.safety.join("").length;
  return text <= 1200 && task.instructions.length <= 8;
}

/** Полезные пункты безопасности: «Нет» (kk «Жоқ», en «None») в демо-каталоге — «особых мер не нужно», не печатаем. */
function meaningful(items: string[]): string[] {
  return items.map((x) => x.trim()).filter((x) => x !== "" && !/^(нет|жоқ|none)\.?$/i.test(x));
}

function HomeTaskCard({ task, t, demoLabel }: { task: PdfHomeTask; t: PdfTranslate; demoLabel: string }) {
  const meta = [
    t("home.coach", { name: task.coachName }),
    t("home.minutes", { count: task.minutes }),
    ...(task.equipment ? [t("home.equipment", { value: task.equipment })] : []),
  ].join(" · ");
  const safety = meaningful(task.safety);
  const stops = meaningful(task.stopSignals);
  return (
    <View style={s.card} wrap={!cardFitsPage(task)}>
      <View style={s.cardHead} wrap={false}>
        {task.image && <PdfPicture style={s.cardImage} src={pdfSrc(task.image)} />}
        <View style={{ flex: 1 }}>
          <View style={s.cardTitleRow}>
            <Text style={s.cardTitle}>{task.name}</Text>
            {task.demo && <DemoTag label={demoLabel} />}
          </View>
          <Text style={s.cardMeta}>{meta}</Text>
          {task.doneInPeriod > 0 && <Text style={s.cardDone}>{t("home.done", { count: task.doneInPeriod })}</Text>}
        </View>
      </View>

      {task.instructions.length > 0 && (
        <>
          <Text style={s.sub}>{t("home.how")}</Text>
          {task.instructions.map((step, i) => (
            <View key={i} style={s.stepRow}>
              <Text style={s.stepNum}>{i + 1}.</Text>
              <Text style={s.bulletText}>{step}</Text>
            </View>
          ))}
        </>
      )}

      {safety.length > 0 && (
        <>
          <Text style={s.sub}>{t("home.safety")}</Text>
          <Bullets items={safety} />
        </>
      )}

      {stops.length > 0 && (
        <View style={s.stopBox}>
          <View style={s.stopHead}>
            <PdfIcon name="stop" size={11} color={C.primary} />
            <Text style={s.stopTitle}>{t("home.stopIf")}</Text>
          </View>
          <View style={s.stopGrid}>
            {stops.map((text, i) => (
              <View key={i} style={s.stopItem}>
                <View style={[s.bulletDot, { marginTop: 5 }]} />
                <Text style={s.stopText}>{text}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {task.note && (
        <View style={s.note}>
          <Text style={s.noteLabel}>{t("home.note")}</Text>
          <Text>{task.note}</Text>
        </View>
      )}
    </View>
  );
}

function LevelRow({ level, t, signed }: { level: PdfDomainLevel; t: PdfTranslate; signed: (n: number) => string }) {
  const now = Math.max(0, Math.min(100, Math.round(level.now)));
  const start = level.start === null ? null : Math.max(0, Math.min(100, Math.round(level.start)));
  const delta = start === null ? null : now - start;
  return (
    <View style={s.levelRow} wrap={false}>
      <View style={s.levelName}>
        <View style={[s.levelDot, { backgroundColor: level.color }]} />
        <Text style={s.levelNameText}>{level.name}</Text>
      </View>
      <View style={s.track}>
        <View style={[s.fill, { width: `${now}%`, backgroundColor: level.color }]} />
        {start !== null && <View style={[s.marker, { left: `${start}%`, marginLeft: -0.75 }]} />}
      </View>
      <Text style={s.levelValue}>{String(now)}</Text>
      <Text style={s.levelChange}>
        {delta === null ? "" : delta === 0 ? t("specialist.levels.noChange") : t("specialist.levels.change", { value: signed(delta) })}
      </Text>
    </View>
  );
}

function LessonsTable({
  rows,
  t,
  fmtDate,
  fmtScore,
}: {
  rows: PdfLessonRow[];
  t: PdfTranslate;
  fmtDate: (iso: string) => string;
  fmtScore: (n: number) => string;
}) {
  return (
    <View style={s.table}>
      <View style={[s.tr, s.th]} wrap={false}>
        <Text style={[s.thText, s.cDate]}>{t("specialist.lessons.date")}</Text>
        <Text style={[s.thText, s.cNum]}>{t("specialist.lessons.rated")}</Text>
        <Text style={[s.thText, s.cStop]}>{t("specialist.lessons.stopped")}</Text>
        <Text style={[s.thText, s.cAvg]}>{t("specialist.lessons.avgQ")}</Text>
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tr} wrap={false}>
          <Text style={[s.td, s.cDate]}>{fmtDate(r.at)}</Text>
          <Text style={[s.td, s.cNum]}>{String(r.rated)}</Text>
          <Text style={[s.td, s.cStop]}>{String(r.stopped)}</Text>
          <Text style={[s.td, s.cAvg, { fontWeight: 700 }]}>
            {r.avgQ === null ? t("specialist.lessons.noScore") : fmtScore(r.avgQ)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function SpecialistPart({
  data,
  t,
  fmtDate,
  fmtScore,
  signed,
}: {
  data: PdfSpecialistData;
  t: PdfTranslate;
  fmtDate: (iso: string) => string;
  fmtScore: (n: number) => string;
  signed: (n: number) => string;
}) {
  return (
    <>
      <Section icon="chart" title={t("specialist.levels.title")}>
        {data.levels ? (
          <>
            {data.levels.map((level) => (
              <LevelRow key={level.code} level={level} t={t} signed={signed} />
            ))}
            <Text style={s.small}>{t("specialist.levels.legend")}</Text>
            {data.levelsAt && (
              <Text style={[s.small, { marginTop: 0 }]}>
                {t("specialist.levels.asOf", { date: fmtDate(data.levelsAt) })}
              </Text>
            )}
          </>
        ) : (
          <Text>{t("specialist.levels.none")}</Text>
        )}
      </Section>

      <Section icon="list" title={t("specialist.lessons.title")}>
        {data.lessons.length > 0 ? (
          <>
            <LessonsTable rows={data.lessons} t={t} fmtDate={fmtDate} fmtScore={fmtScore} />
            {data.lessonsTotal > data.lessons.length && (
              <Text style={s.small}>
                {t("specialist.lessons.shown", { shown: data.lessons.length, total: data.lessonsTotal })}
              </Text>
            )}
          </>
        ) : (
          <Text>{t("specialist.lessons.none")}</Text>
        )}
      </Section>

      <View style={s.aiBox} wrap={false}>
        <PdfIcon name="bot" size={13} color={C.ai} />
        <Text style={s.aiText}>{t("specialist.ai")}</Text>
      </View>
      <Text style={s.small}>{t("specialist.confidential")}</Text>
    </>
  );
}

export function ReportDocument({ data, t }: { data: ReportPdfData; t: PdfTranslate }) {
  // Даты и числа — на языке документа (ru-RU, kk-KZ, en-GB «8 December 2026») по времени Казахстана.
  const dateFmt = dateFormatter(data.locale, { day: "numeric", month: "long", year: "numeric" });
  const fmtDate = (iso: string) => dateFmt.format(new Date(iso));
  const scoreFmt = new Intl.NumberFormat(intlTag(data.locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmtScore = (n: number) => scoreFmt.format(n);
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

  const app = t("appName");
  const kind = t(`kind.${data.audience}`);
  const to = fmtDate(data.to);
  const range = data.from ? t("period.range", { from: fmtDate(data.from), to }) : t("period.allRange", { to });
  const demoLabel = t("demo.tag");
  const demoNote = <Text style={s.small}>{t("demo.note")}</Text>;
  const specialistLine = data.specialist
    ? [data.specialist.name, data.specialist.title].filter((x): x is string => !!x && x.trim() !== "")
    : [];

  return (
    <Document
      title={t("docTitle", { kind, name: data.childName })}
      author={data.centerName}
      subject={range}
      creator={app}
      producer={app}
      language={data.locale}
    >
      <Page size="A4" style={s.page}>
        <View style={s.footer} fixed>
          <Text style={s.footerLine}>{t("footer.line", { app, kind, name: data.childName })}</Text>
          <Text render={({ pageNumber, totalPages }) => t("footer.page", { page: pageNumber, total: totalPages })} />
        </View>

        <View style={s.body}>
          <View style={s.brandRow}>
            <Text style={s.brand}>{app}</Text>
          </View>

          <View style={s.titleRow}>
            {data.headerImage && <PdfPicture style={s.titleImage} src={pdfSrc(data.headerImage)} />}
            <View style={s.titleCol}>
              <Text style={s.overline}>{kind}</Text>
              <Text style={s.h1}>{t("heading")}</Text>
              <Text style={s.childName}>{data.childName}</Text>
              <Text style={s.range}>{range}</Text>
            </View>
          </View>

          <View style={s.metaBox}>
            <View style={s.metaCol}>
              <Text style={s.metaLabel}>{t("meta.center")}</Text>
              <Text style={s.metaValue}>{data.centerName}</Text>
            </View>
            <View style={s.metaCol}>
              <Text style={s.metaLabel}>{t("meta.specialist")}</Text>
              <Text style={s.metaValue}>{specialistLine[0] ?? t("meta.none")}</Text>
              {specialistLine[1] && <Text style={s.metaSub}>{specialistLine[1]}</Text>}
            </View>
            <View style={[s.metaCol, { flex: 0.8, paddingRight: 0 }]}>
              <Text style={s.metaLabel}>{t("meta.date")}</Text>
              <Text style={s.metaValue}>{to}</Text>
            </View>
          </View>

          {data.specialistData && (
            <>
              <SpecialistPart data={data.specialistData} t={t} fmtDate={fmtDate} fmtScore={fmtScore} signed={signed} />
              <View style={s.partLabel} minPresenceAhead={80} wrap={false}>
                <Text style={s.partLabelText}>{t("specialist.parentPart")}</Text>
              </View>
            </>
          )}

          <Section icon="footprints" title={t("did.title")}>
            {data.neverStarted ? (
              <Text>{t("did.notStarted")}</Text>
            ) : (
              <>
                <Text style={s.p}>{t("did.lessons", { count: data.lessonsCount })}</Text>
                {data.exercises.length > 0 && (
                  <>
                    <Text style={[s.p, s.muted]}>{t("did.exercises")}</Text>
                    <View style={s.chips}>
                      {data.exercises.map((ex) => (
                        <View key={ex.id} style={s.chip} wrap={false}>
                          <Text style={s.chipText}>{ex.name}</Text>
                          {ex.demo && <DemoTag label={demoLabel} />}
                        </View>
                      ))}
                    </View>
                    {data.demoNoteIn === "did" && demoNote}
                  </>
                )}
              </>
            )}
          </Section>

          <Section icon="sun" title={t("better.title")}>
            {data.better.length > 0 ? (
              <>
                <Text style={[s.p, s.muted]}>{t("better.note")}</Text>
                <Bullets items={data.better.map(capitalize)} />
              </>
            ) : (
              <Text>{t("better.empty")}</Text>
            )}
          </Section>

          {data.working.length > 0 && (
            <Section icon="sprout" title={data.neverStarted ? t("working.titleStart") : t("working.title")}>
              <Bullets items={data.working.map(capitalize)} />
            </Section>
          )}

          {data.stops.length > 0 && (
            <Section icon="pause" title={t("pauses.title")}>
              {data.stops.map((stop, i) => (
                <View key={i} style={s.bulletRow} wrap={false}>
                  <View style={s.bulletDot} />
                  <View style={[s.bulletText, { flexDirection: "row", flexWrap: "wrap", alignItems: "center" }]}>
                    <Text>
                      {t("pauses.item", { exercise: stop.exercise, reason: t(`pauses.reasons.${stop.reason}`) })}
                    </Text>
                    {stop.demo && <DemoTag label={demoLabel} />}
                  </View>
                </View>
              ))}
              <Text style={[s.p, s.muted, { marginTop: 2 }]}>{t("pauses.note")}</Text>
              {data.demoNoteIn === "pauses" && demoNote}
            </Section>
          )}

          {data.home.length > 0 ? (
            <Section
              icon="home"
              title={t("home.title")}
              lead={
                <>
                  <Text style={s.p}>{t("home.intro")}</Text>
                  <Text style={[s.p, s.muted]}>{t("home.video")}</Text>
                  {cardFitsPage(data.home[0]!) && <HomeTaskCard task={data.home[0]!} t={t} demoLabel={demoLabel} />}
                </>
              }
            >
              {data.home.slice(cardFitsPage(data.home[0]!) ? 1 : 0).map((task) => (
                <HomeTaskCard key={task.id} task={task} t={t} demoLabel={demoLabel} />
              ))}
              {data.demoNoteIn === "home" && demoNote}
            </Section>
          ) : (
            <Section icon="home" title={t("home.title")}>
              <Text>{t("home.none")}</Text>
            </Section>
          )}

          <View style={s.closing} wrap={false}>
            <PdfIcon name="leaf" size={13} color={C.olive} />
            <View style={s.closingCol}>
              <Text style={s.closingText}>{t("disclaimer")}</Text>
              {data.demoDataNote && <Text style={s.closingNote}>{data.demoDataNote}</Text>}
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}

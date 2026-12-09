import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PitchQr } from "./qr";
import "./pitch.css";

/**
 * Презентация для питча (Qoldau Hackathon, Shymkent Hub, декабрь 2026): 8 слайдов 16:9, только русский.
 * Это контент для жюри, а не интерфейс продукта, поэтому тексты здесь, а не в messages/.
 * PDF той же презентации — /pitch.pdf (scripts/pitch-pdf.mjs печатает эту страницу, 1 слайд = 1 страница).
 * Цифры проблемы — только с источниками (ссылки в подвале слайда 2). Скриншоты — живое демо, дети вымышленные.
 */
export const metadata: Metadata = {
  title: { absolute: "NUKS Digital — презентация" },
  description:
    "NUKS Digital: цифровой маршрут развития ребёнка с особыми образовательными потребностями — специалист, ребёнок и родитель в одной системе.",
};

const DEMO_URL = "https://nuks-digital.up.railway.app";

function Shot({ src, alt, w, h, phone, className, style }: { src: string; alt: string; w: number; h: number; phone?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`shot${phone ? " phone" : ""}${className ? ` ${className}` : ""}`} style={style}>
      <Image src={src} alt={alt} width={w} height={h} unoptimized loading="eager" />
    </div>
  );
}

function Eyebrow({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="eyebrow">
      <span className="num">{n}</span>
      {children}
    </p>
  );
}

export default function PitchPage() {
  return (
    <div className="pitch">
      <nav className="pitch-bar" aria-label="Презентация">
        <strong>NUKS Digital · презентация</strong>
        <a href="/pitch.pdf" download>
          Скачать PDF
        </a>
        <Link className="primary" href="/">
          Открыть сайт и демо
        </Link>
      </nav>

      {/* 1. Титул */}
      <section className="slide felt" aria-label="Слайд 1: NUKS Digital">
        <div className="slide-in">
          <div className="cols cols-7-5" style={{ alignItems: "center" }}>
            <div>
              <p className="eyebrow">Qoldau Hackathon 2026 · Shymkent Hub</p>
              <h1 className="title" style={{ fontSize: "calc(var(--u) * 92)", marginTop: "calc(var(--u) * 18)" }}>
                NUKS Digital
              </h1>
              <p className="lead" style={{ fontSize: "calc(var(--u) * 27)", maxWidth: "calc(var(--u) * 700)" }}>
                Цифровой маршрут развития ребёнка с особыми образовательными потребностями: специалист, ребёнок и родитель — в одной
                системе.
              </p>
              <p style={{ display: "flex", flexWrap: "wrap", gap: "calc(var(--u) * 10)", marginTop: "calc(var(--u) * 22)" }}>
                <span className="tag">Специалисты</span>
                <span className="tag">Дети 4–10 лет с ЗПР</span>
                <span className="tag">Родители</span>
                <span className="tag">Методика НУКС</span>
              </p>
              <div style={{ display: "flex", gap: "calc(var(--u) * 20)", alignItems: "center", marginTop: "calc(var(--u) * 34)" }}>
                <div className="qr">
                  <PitchQr value={DEMO_URL} label="QR-код: демо NUKS Digital" />
                </div>
                <div>
                  <p style={{ fontSize: "calc(var(--u) * 17)", fontWeight: 700, color: "var(--terra-dark)" }}>Живое демо — в один клик, без регистрации</p>
                  <p style={{ fontSize: "calc(var(--u) * 24)", fontWeight: 800, marginTop: "calc(var(--u) * 6)" }}>nuks-digital.up.railway.app</p>
                  <p style={{ fontSize: "calc(var(--u) * 15)", color: "var(--muted)", marginTop: "calc(var(--u) * 6)" }}>
                    Дети в демо вымышленные. Система не ставит диагнозов.
                  </p>
                </div>
              </div>
            </div>
            <div className="hide-phone" style={{ display: "flex", justifyContent: "center" }}>
              <Shot src="/pitch/p-kid-station.webp" alt="Экран ребёнка: медвежонок показывает упражнение" w={780} h={1688} phone style={{ width: "calc(var(--u) * 270)" }} />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Проблема */}
      <section className="slide" aria-label="Слайд 2: проблема">
        <div className="slide-in">
          <Eyebrow n={2}>Проблема</Eyebrow>
          <h2 className="title">Детей с особыми потребностями много, а специалистов не хватает</h2>
          <div className="body">
            <div className="cols cols-4" style={{ height: "auto" }}>
              <div className="card stat">
                <span className="value">237 217</span>
                <span className="label">детей с особыми образовательными потребностями на учёте ПМПК</span>
                <span className="src">Минпросвещения РК, 2026 [1]</span>
              </div>
              <div className="card stat">
                <span className="value">3 408</span>
                <span className="label">специалистов нужно дополнительно</span>
                <span className="src">Правительство РК, 21.04.2026 [1]</span>
              </div>
              <div className="card stat">
                <span className="value">≈10 000</span>
                <span className="label">детей с ООП в ноябре 2026 года стояли в очереди за помощью</span>
                <span className="src">Nur.kz, 16.11.2026 [2]</span>
              </div>
              <div className="card stat">
                <span className="value">≈13 000</span>
                <span className="label">детей с ООП в Шымкенте получают коррекционные услуги</span>
                <span className="src">Акимат г. Шымкент, 28.08.2026 [3]</span>
              </div>
            </div>
            <div className="card" style={{ marginTop: "calc(var(--u) * 20)", background: "var(--peach-soft)", borderColor: "transparent" }}>
              <h3>В чём боль на практике</h3>
              <div className="cols cols-3" style={{ marginTop: "calc(var(--u) * 6)", gap: "calc(var(--u) * 18)" }}>
                <ul>
                  <li>Оценка, план занятия и отчёты специалист собирает вручную — на бумаге и «в голове».</li>
                </ul>
                <ul>
                  <li>Динамику ребёнка трудно показать, сравнить и передать коллеге или ПМПК.</li>
                </ul>
                <ul>
                  <li>Родитель не видит прогресса и не знает, что безопасно делать с ребёнком дома.</li>
                </ul>
              </div>
            </div>
          </div>
          <p className="foot">
            Источники: [1] primeminister.kz — заседание Правительства 21.04.2026; bes.media, 17.11.2026 (данные ПМПК). [2] nur.kz, 16.11.2026. [3]
            gov.kz — акимат г. Шымкент, 28.08.2026.
          </p>
        </div>
      </section>

      {/* 3. Решение */}
      <section className="slide" aria-label="Слайд 3: решение">
        <div className="slide-in">
          <Eyebrow n={3}>Что мы сделали</Eyebrow>
          <h2 className="title">От оценки до отчёта родителю</h2>
          <div className="body">
            <div className="cols cols-5-7">
              <ol className="steps">
                <li>
                  <div>
                    <b>Оценка</b>
                    <span>18 наблюдений, шкала 0–3</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>Цифровой профиль</b>
                    <span>6 областей развития</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>AI-план занятия с объяснением</b>
                    <span>фильтр безопасности → подбор сложности → план</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>Занятие на двух экранах</b>
                    <span>специалист и ребёнок со зверушкой-тренером</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>Каждое упражнение — замер</b>
                    <span>профиль и сложность обновляются сами</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>Динамика и отчёт родителю</b>
                    <span>простым языком, PDF</span>
                  </div>
                </li>
              </ol>
              <div style={{ display: "flex", flexDirection: "column", gap: "calc(var(--u) * 14)", minWidth: 0 }}>
                <Shot src="/pitch/d-plan.webp" alt="AI-план: пять стадий и объяснения" w={1920} h={1200} style={{ aspectRatio: "16 / 9.4" }} />
                <p className="card" style={{ fontSize: "calc(var(--u) * 16)", lineHeight: 1.4, padding: "calc(var(--u) * 14) calc(var(--u) * 18)" }}>
                  <b>AI предлагает и объясняет — решает специалист.</b> Правила безопасности срабатывают до любого подбора; адаптивная модель (Эло /
                  IRT) держит сложность «посильной». Тест: 1 000 случайных профилей — ни одного опасного упражнения в плане.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Экраны */}
      <section className="slide" aria-label="Слайд 4: три экрана">
        <div className="slide-in">
          <Eyebrow n={4}>Работающий продукт</Eyebrow>
          <h2 className="title">Три экрана: специалист, ребёнок, родитель</h2>
          <div className="body">
            <div className="cols" style={{ gridTemplateColumns: "1.75fr 0.62fr 0.62fr 0.9fr", alignItems: "start" }}>
              <figure style={{ minWidth: 0 }}>
                <Shot src="/pitch/d-lesson.webp" alt="Экран специалиста во время занятия" w={1920} h={1200} style={{ aspectRatio: "16 / 10" }} />
                <figcaption className="shot-caption">
                  Специалист
                  <span>занятие: инструкция, таймер, оценка 0–3</span>
                </figcaption>
              </figure>
              <figure style={{ minWidth: 0 }}>
                <Shot src="/pitch/p-kid-station.webp" alt="Экран ребёнка: станция с медвежонком" w={780} h={1688} phone style={{ aspectRatio: "390 / 844" }} />
                <figcaption className="shot-caption">
                  Ребёнок
                  <span>зверушка показывает «как в зеркале»</span>
                </figcaption>
              </figure>
              <figure style={{ minWidth: 0 }}>
                <Shot src="/pitch/p-fireflies.webp" alt="Мини-игра «Светлячки»" w={780} h={1688} phone style={{ aspectRatio: "390 / 844" }} />
                <figcaption className="shot-caption">
                  Мини-игра
                  <span>«Светлячки»: память</span>
                </figcaption>
              </figure>
              <figure style={{ minWidth: 0 }}>
                <Shot src="/pitch/p-parent.webp" alt="Экран родителя: прогресс ребёнка" w={780} h={1430} phone style={{ aspectRatio: "390 / 600" }} />
                <figcaption className="shot-caption">
                  Родитель
                  <span>прогресс и задания домой</span>
                </figcaption>
              </figure>
            </div>
          </div>
          <p className="foot">
            Крупные кнопки от 64 px, озвучка каждой инструкции, никаких «неправильно» и красных крестиков, выход из детского режима — только кодом
            взрослого. Русский, казахский и английский. Работает в браузере на телефоне, планшете и ноутбуке.
          </p>
        </div>
      </section>

      {/* 5. Для кого */}
      <section className="slide" aria-label="Слайд 5: для кого">
        <div className="slide-in">
          <Eyebrow n={5}>Для кого</Eyebrow>
          <h2 className="title">Кому и что даёт NUKS Digital</h2>
          <div className="body big-cards">
            <div className="cols cols-4">
              <div className="card">
                <h3>Специалисты</h3>
                <p style={{ color: "var(--muted)", fontSize: "calc(var(--u) * 15)" }}>дефектологи, психологи, логопеды</p>
                <ul>
                  <li>План занятия с объяснением каждого решения</li>
                  <li>Оценка и учёт без бумаги</li>
                  <li>Динамика по 6 областям, PDF-отчёт</li>
                </ul>
              </div>
              <div className="card">
                <h3>Родители</h3>
                <p style={{ color: "var(--muted)", fontSize: "calc(var(--u) * 15)" }}>законные представители</p>
                <ul>
                  <li>Прогресс ребёнка простым языком, без процентов</li>
                  <li>Задания домой — только безопасные дома</li>
                  <li>Согласие, выгрузка и удаление данных</li>
                </ul>
              </div>
              <div className="card">
                <h3>ПМПК</h3>
                <p style={{ color: "var(--muted)", fontSize: "calc(var(--u) * 15)" }}>психолого-медико-педагогические консультации</p>
                <ul>
                  <li>Уже сейчас: PDF-отчёт специалиста с динамикой — к повторному обследованию</li>
                  <li>После пилота: доступ к динамике ребёнка с согласия семьи</li>
                </ul>
              </div>
              <div className="card">
                <h3>Реабцентры и центры развития</h3>
                <p style={{ color: "var(--muted)", fontSize: "calc(var(--u) * 15)" }}>а также кабинеты коррекции</p>
                <ul>
                  <li>Кабинет руководителя: команда, передача ребёнка</li>
                  <li>Единые стандарты занятий по методике</li>
                  <li>Данные детей — на сервере в РК</li>
                </ul>
              </div>
            </div>
          </div>
          <p className="foot">
            <b>Методика НУКС</b> (В. В. Захлебаева, Ю. И. Панчук): Н — нейрофизические, У — когнитивные упражнения, КС — краниосакральные техники. В
            цифру переносятся только Н и У; КС выполняются только очно.
          </p>
        </div>
      </section>

      {/* 6. Деньги и внедрение */}
      <section className="slide" aria-label="Слайд 6: деньги и внедрение">
        <div className="slide-in">
          <Eyebrow n={6}>Деньги и внедрение</Eyebrow>
          <h2 className="title">Как зарабатываем и что нужно для запуска</h2>
          <div className="body" style={{ display: "flex", flexDirection: "column", gap: "calc(var(--u) * 18)" }}>
            <div className="cols cols-3" style={{ height: "auto", flex: 1 }}>
              <div className="card">
                <h3>Модель: подписка</h3>
                <p style={{ marginTop: "calc(var(--u) * 12)" }}>Центр развития, реабцентр, школа</p>
                <p className="price">19 900 ₸ / мес</p>
                <p style={{ marginTop: "calc(var(--u) * 12)" }}>Частный специалист</p>
                <p className="price">от 3 900 ₸ / мес</p>
                <p style={{ marginTop: "calc(var(--u) * 12)", fontSize: "calc(var(--u) * 15)", color: "var(--muted)" }}>
                  Демо и пилот — бесплатно. Цены — гипотеза, проверяем на пилоте.
                </p>
              </div>
              <div className="card">
                <h3>Внедрение по шагам</h3>
                <ul>
                  <li>
                    <b>Бесплатный пилот</b> на 2 площадках, февраль–май 2027
                  </li>
                  <li>
                    <b>Сервер в Казахстане</b>: данные детей — по закону РК о персональных данных; Docker-образ готов
                  </li>
                  <li>
                    <b>Подписка</b> для центров и частных специалистов после пилота
                  </li>
                  <li>
                    <b>Госсектор</b> (ПМПК, кабинеты коррекции) — по итогам пилота
                  </li>
                </ul>
              </div>
              <div className="card" style={{ background: "var(--peach-soft)", borderColor: "transparent" }}>
                <h3>Что нужно для пилота</h3>
                <p className="price" style={{ fontSize: "calc(var(--u) * 40)", marginTop: "calc(var(--u) * 12)" }}>
                  750 000 ₸
                </p>
                <p style={{ fontSize: "calc(var(--u) * 15)", color: "var(--muted)" }}>бюджет запуска пилота (оценка команды)</p>
                <ul>
                  <li>Сервер в РК и сопровождение</li>
                  <li>Авторские материалы методики вместо демо + экспертная проверка</li>
                  <li>Обучение специалистов на 2 площадках</li>
                </ul>
              </div>
            </div>
            <div className="facts">
              <div>
                <b>0 ₸</b>на оборудование: нужен только браузер на планшете, телефоне или ноутбуке
              </div>
              <div>
                <b>1 клик</b>до демо: свой демо-центр без регистрации
              </div>
              <div>
                <b>РК</b>данные реальных детей — только на сервере в Казахстане
              </div>
              <div>
                <b>0</b>внешних API и трекеров: данные детей не уходят из системы
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Дорожная карта */}
      <section className="slide" aria-label="Слайд 7: дорожная карта">
        <div className="slide-in">
          <Eyebrow n={7}>Дорожная карта</Eyebrow>
          <h2 className="title">От MVP к пилоту и подписке</h2>
          <div className="body" style={{ marginTop: "calc(var(--u) * 34)" }}>
            <ol className="road">
              <li className="done">
                <span className="dot" />
                <p className="when">Декабрь 2026 ✓</p>
                <p className="what">
                  MVP работает: кабинет специалиста, AI-план, детский режим с 8 зверушками и мини-играми, кабинет родителя, PDF-отчёты, офлайн-режим
                  занятия.
                </p>
              </li>
              <li>
                <span className="dot" />
                <p className="when">Январь 2027</p>
                <p className="what">
                  Авторские материалы НУКС вместо демо-контента, экспертная проверка; казахский язык — проверка носителем.
                </p>
              </li>
              <li>
                <span className="dot" />
                <p className="when">Февраль–май 2027</p>
                <p className="what">Бесплатный пилот на 2 площадках, сервер в РК, сбор отзывов специалистов и родителей.</p>
              </li>
              <li>
                <span className="dot" />
                <p className="when">После пилота</p>
                <p className="what">Подписка для центров и частных специалистов; работа с ПМПК и реабцентрами по результатам пилота.</p>
              </li>
            </ol>
            <div className="card" style={{ marginTop: "calc(var(--u) * 30)", display: "flex", gap: "calc(var(--u) * 24)", alignItems: "center" }}>
              <p style={{ fontSize: "calc(var(--u) * 17)", lineHeight: 1.45 }}>
                <b>Основа — авторская методика, апробированная на малой группе.</b> Апробация НУКС: ОШ № 14 г. Кокшетау (2023–2024) и ОШ
                с. Родина; свидетельства об авторском праве № 48866 (метод) и № 57538 (программа занятий); письменное согласие обоих авторов
                на перенос в цифру. Апробация бумажной версии — не доказательство эффекта платформы: его проверит пилот.
              </p>
            </div>
            <div className="facts" style={{ marginTop: "calc(var(--u) * 22)" }}>
              <div>
                <b>8</b>зверушек-тренеров из «валяной шерсти»
              </div>
              <div>
                <b>51</b>анимация: тренер показывает упражнения «как в зеркале»
              </div>
              <div>
                <b>1 000</b>случайных профилей в тесте безопасности — 0 нарушений
              </div>
              <div>
                <b>3</b>языка: русский, казахский, английский
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Команда */}
      <section className="slide felt" aria-label="Слайд 8: команда">
        <div className="slide-in">
          <Eyebrow n={8}>Команда</Eyebrow>
          <h2 className="title">Кто делает NUKS Digital</h2>
          <div className="body">
            <div className="cols cols-7-5" style={{ alignItems: "start" }}>
              <div className="cols cols-2" style={{ height: "auto", gap: "calc(var(--u) * 16)" }}>
                <div className="card person">
                  <span className="mono" style={{ background: "#3f5875" }}>
                    КГ
                  </span>
                  <div>
                    <h3>Козлов Геннадий Владимирович</h3>
                    <p>Капитан команды, разработка платформы и AI-модуля</p>
                  </div>
                </div>
                <div className="card person">
                  <span className="mono" style={{ background: "#a8533a" }}>
                    ЖҰ
                  </span>
                  <div>
                    <h3>Жазитов Ұлан Муқатайұлы</h3>
                    <p>Тестирование и подготовка пилота</p>
                  </div>
                </div>
                <div className="card person">
                  <span className="mono" style={{ background: "#8a6a2f" }}>
                    АА
                  </span>
                  <div>
                    <h3>Аида Александровна</h3>
                    <p>Руководитель проекта: идея и стратегия</p>
                  </div>
                </div>
                <div className="card person">
                  <span className="mono" style={{ background: "#5f6b2b" }}>
                    НУКС
                  </span>
                  <div>
                    <h3>В. В. Захлебаева, Ю. И. Панчук</h3>
                    <p>Авторы методики НУКС, консультанты по психологии</p>
                  </div>
                </div>
              </div>
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "calc(var(--u) * 14)", alignItems: "center", textAlign: "center" }}>
                <div className="qr" style={{ width: "calc(var(--u) * 190)", height: "calc(var(--u) * 190)" }}>
                  <PitchQr value={DEMO_URL} label="QR-код: демо NUKS Digital" />
                </div>
                <p style={{ fontSize: "calc(var(--u) * 24)", fontWeight: 800 }}>Попробуйте сами</p>
                <p style={{ fontSize: "calc(var(--u) * 18)" }}>nuks-digital.up.railway.app</p>
                <p style={{ fontSize: "calc(var(--u) * 15)", color: "var(--muted)" }}>
                  Демо в один клик, без регистрации: свой демо-центр с тремя вымышленными детьми, удаляется через 24 часа.
                </p>
              </div>
            </div>
          </div>
          <p className="card" style={{ marginTop: "calc(var(--u) * 18)", fontSize: "calc(var(--u) * 19)", lineHeight: 1.4, background: "rgb(255 255 255 / 0.7)" }}>
            <b>Приглашаем на пилот</b> центры развития, реабцентры и кабинеты коррекции — в том числе в Шымкенте: бесплатно, февраль–май 2027.
          </p>
        </div>
      </section>
    </div>
  );
}

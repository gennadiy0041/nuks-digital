# Зверушки-тренеры в Blender

Восемь войлочных персонажей по `assets/references/characters_sheet.png` и арт-библии `docs/CHARACTERS.md`.
Всё строится скриптами, без ручной работы в интерфейсе Blender, и запускается в фоне.

## Запуск

`.env` в корне: `BLENDER_PATH=C:\Program Files\Blender Foundation\Blender 4.4\blender.exe` (файл в `.gitignore`).
Python для инструментов — 3.13 с Pillow и numpy (`py -3.13`), ffmpeg 7 в PATH. Рендеры — строго по одному.

```powershell
& $env:BLENDER_PATH -b -P blender/build.py -- gpu                    # версия Blender и устройства Cycles (OptiX/CUDA)
& $env:BLENDER_PATH -b -P blender/build.py -- still all              # стиллы 1024 px, Cycles, прозрачный фон
& $env:BLENDER_PATH -b -P blender/build.py -- still bear --preview   # быстрое превью 512 px для сверки
& $env:BLENDER_PATH -b -P blender/build.py -- anim bear idle happy NX-MOT-01   # анимации EEVEE 720×720 → MP4/WebM/JPG
& $env:BLENDER_PATH -b -P blender/build.py -- poses bear NX-MOT-01  # контактный лист ключевых поз (Cycles 360 px)
& $env:BLENDER_PATH -b -P blender/build.py -- blend bear             # сохранить blender/out/tmp/bear.blend для осмотра
sh blender/render_all.sh                                             # все анимации всех тренеров по очереди
py -3.13 blender/tools/palette.py      # цвета с листа референсов → blender/palette.json
py -3.13 blender/tools/calibrate.py bear --preview --apply   # подгонка альбедо по рендеру → blender/calib.json
py -3.13 blender/tools/compare.py one bear --preview --tag iter1 # лист «референс | рендер»
py -3.13 blender/tools/compare.py all  # blender/out/compare_all.png
py -3.13 blender/tools/qa.py           # петли, фон, мигание ≤ 2 Гц, читаемость упражнений с 2–3 м; силуэты 128 px → blender/out/qa.md
py -3.13 blender/tools/export.py       # ассеты в web/public/coaches/<animal>/ + coaches.json
```

## Устройство

- `build.py` — точка входа (`still`, `anim`, `poses`, `blend`, `gpu`); каждый тренер — отдельный процесс Blender.
- `lib/` — общая библиотека: `materials.py` (войлок, вязка, джинса, дерево, бусины, свечение, крылья),
  `fuzz.py` (волокна по силуэту), `parts.py` (глаза с бликами, брови, рот, конечности, суставы, пуговицы, строчка),
  `core.py` (метаболлы, сферы, трубки по сплайну, лепестки), `surf.py` (привязка деталей к поверхности, одежда-оболочка),
  `studio.py` (свет, тень, камера, настройки Cycles/EEVEE), `rig.py` (скелет, жёсткая привязка, позы, IK),
  `animate.py` (позы из JSON → ключи → кадры → ffmpeg).
- `characters/<animal>.py` — модель, скелет и именованные позы каждого тренера.
- `anim/*.json` — ключевые позы анимаций (формат — `anim/README.md`).
- `palette.json` (замеры с листа), `calib.json` (поправки альбедо), `LOG.md` (журнал итераций с картинками).
- `out/compare/*.jpg`, `out/compare_all.png`, `out/qa*.{md,png}` — в git; `out/tmp/`, `out/frames/`, `*.blend` — нет.

Размеры реальные: 1 px листа ≈ 1 мм (медвежонок 35 см), персонажи смотрят в −Y, их левая сторона — +X.

## Ассеты для веба

`web/public/coaches/<animal>/`: `still.png` и `still.webp` (1024×1024, прозрачный фон, мягкая контактная тень),
`avatar.webp` (256×256, голова и плечи, прозрачный фон), для каждой анимации `<ключ>.mp4` (H.264, yuv420p, faststart),
`<ключ>.webm` (VP9) и `<ключ>.jpg` (постер — первый кадр). Ключи: `idle`, `happy`, `wave`, `explain` и ID упражнений.
Манифест `web/public/coaches/coaches.json` (схема прежняя):

```json
"bear": {
  "name": "Медвежонок", "still": "/coaches/bear/still.webp", "stillSize": [1024, 1024], "avatar": "/coaches/bear/avatar.webp",
  "animations": {
    "idle": {"mp4": "...", "webm": "...", "poster": "...", "durationSec": 4.042, "loop": true, "mirrored": false, "exerciseId": null},
    "NX-MOT-01": {"...": "...", "mirrored": true, "exerciseId": "NX-MOT-01"}
  },
  "temporary": false
}
```

- Видео 720×720 на фоне `#FFF6EA` (`--kid-card`) — края сливаются с карточкой тренера; петли бесшовные:
  `<video autoplay muted loop playsinline poster>` с источниками WebM и MP4.
- `mirrored: true` — тренер показывает зеркально (ребёнок поднимает правую руку — зверушка левую, на экране справа).
  Незеркальный вид — `transform: scaleX(-1)` на видео.
- `prefers-reduced-motion`: показывать постер (`poster`) вместо проигрывания.
- `durationSec` — длина файла (кадры / 24); период петли на кадр короче (первый кадр равен последнему).

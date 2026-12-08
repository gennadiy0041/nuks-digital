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
py -3.13 blender/tools/qa.py           # проверка петель, фона, мигания; силуэты 128 px → blender/out/qa.md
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

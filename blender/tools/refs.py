"""Reference sheet geometry shared by the PIL tools (run with `py -3.13`).

Boxes are in pixels of assets/references/characters_sheet.png (1072x711).
"""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHEET = os.path.join(ROOT, "assets", "references", "characters_sheet.png")
BLENDER_DIR = os.path.join(ROOT, "blender")
OUT = os.path.join(BLENDER_DIR, "out")

# character crops on the sheet (left, top, right, bottom)
BOXES = {
    "monkey": (20, 20, 275, 345),
    "rabbit": (300, 0, 515, 345),
    "turtle": (510, 140, 785, 345),
    "fox": (815, 0, 1065, 345),
    "bear": (15, 335, 295, 700),
    "hedgehog": (295, 420, 530, 700),
    "owl": (555, 400, 770, 700),
    "firefly": (805, 395, 1060, 620),
}

ORDER = ["monkey", "rabbit", "turtle", "fox", "bear", "hedgehog", "owl", "firefly"]

NAMES = {
    "bear": "Медвежонок", "monkey": "Обезьянка", "rabbit": "Зайчик", "fox": "Лиса",
    "turtle": "Черепаха", "hedgehog": "Ёжик", "owl": "Сова", "firefly": "Светлячок",
}

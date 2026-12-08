#!/bin/sh
# Render every coach animation, one Blender process per coach, strictly one render at a time.
# Usage: sh blender/render_all.sh [coach ...]      (needs BLENDER_PATH in .env or the default install path)
cd "$(dirname "$0")/.." || exit 1
B="$(sed -n 's/^BLENDER_PATH=//p' .env 2>/dev/null | tr -d '\r')"
[ -n "$B" ] || B="C:/Program Files/Blender Foundation/Blender 4.4/blender.exe"
LOGDIR="blender/out/tmp/logs"
mkdir -p "$LOGDIR"

anims_for() {
  case "$1" in
    bear) echo "idle happy NX-MOT-01 NX-CRS-01" ;;
    monkey) echo "idle happy NX-FIN-01 NX-CRS-03" ;;
    rabbit) echo "idle happy NX-MOT-03 CG-REG-02" ;;
    fox) echo "idle happy NX-MOT-02" ;;
    turtle) echo "idle happy NX-REL-01" ;;
    *) echo "idle happy" ;;
  esac
}

COACHES="$*"
[ -n "$COACHES" ] || COACHES="bear monkey rabbit fox turtle hedgehog owl firefly"
for c in $COACHES; do
  echo "== $c: $(anims_for "$c")"
  "$B" -b -P blender/build.py -- anim "$c" $(anims_for "$c") > "$LOGDIR/anim_$c.log" 2>&1
  grep -E "\[anim\] (rendered|encoded|all done)|Error|Traceback" "$LOGDIR/anim_$c.log" | tail -12
done

#!/bin/zsh
# Renders rooms one after another, since they share one graphics chip. Pictures already there are kept (FRESH=1 redoes them).
#   PY=<python with bpy> DAY=<story.mjs output> PICS=<screen pictures> CACHE=<folder> OUT=<folder> render.sh cafe dinner work wake sleep
cd ${0:h}; export PYTHONDONTWRITEBYTECODE=1; W=${W:-1920}; N=${N:-32}; mkdir -p $OUT
go() { [[ $2 == plate && -f $3 && -z $FRESH ]] && return; $PY $1.py ${@:2} 2>&1 | grep "Error\|line [0-9]\|rendered" }
count() { python3 -c "import json,os;print(json.load(open(os.environ['DAY']+'/plan.json'))['$1']['frames'])" }
for room in $@; do
  case $room in
    work) export HOLES=1; go study plate $OUT/work.png $W 128; go study frames $OUT/work $W $N 0 $(count work); go study air $OUT/air-work $W $N; unset HOLES;;
    cafe|dinner) go $room plate $OUT/$room.png $W 128; go $room frames $OUT/$room $W $N 0 $(count $room); go $room air $OUT/air-$room $W $N;;
    wake) go bedroom plate $OUT/wake.png $W 128; go bedroom frames $OUT/wake $W $N 0 $(count wake); go bedroom air $OUT/air-wake $W $N
      DAWN=1 go bedroom plate $OUT/dawn.png $W 128; DAWN=1 go bedroom frames $OUT/dawn $W $N 0 10; RING=1 go bedroom frames $OUT/ring-a $W $N 0 1; RING=-1 go bedroom frames $OUT/ring-b $W $N 0 1;;
    sleep) export NIGHT=1; go bedroom plate $OUT/sleep.png $W 128; go bedroom frames $OUT/sleep $W $N 0 110; go bedroom air $OUT/air-sleep $W $N; export LAMP_OUT=1; go bedroom plate $OUT/dark.png $W 128; go bedroom frames $OUT/dark $W $N 109 119; unset NIGHT LAMP_OUT;;
  esac
  echo "done $room $(date +%H:%M:%S)"
done

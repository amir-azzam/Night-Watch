#!/usr/bin/env bash
# Run from the repo root. First argument is the capture directory, second the destination.
set -euo pipefail
source_dir=$1
dest=$2
mkdir -p "$dest"
for hero in pella sivra brontel ombru kestil dorrum veskir nacreth tullo torven; do
  magick "characters/maps/heroes/$hero.png" -resize 672x378 \( "characters/art/$hero.png" -resize x378 \) \( "$source_dir/$hero.jpg" -resize 672x378 \) -gravity center -background '#efe9de' +append -quality 89 "$dest/$hero.jpg"
done
for map in city camp farm hospital railyard; do
  magick "characters/maps/$map/concept.png" "$source_dir/$map.jpg" -resize 768x432 +append -quality 86 "$dest/$map.jpg"
done
for scene in start crowd infected tank split; do
  case $scene in
    crowd) ref=docs/screens/v4/crowd-minute-12.png ;;
    infected) ref=docs/screens/v4/run-hospital.png ;;
    tank) ref=characters/maps/hospital/waste_yard.png ;;
    split) ref=docs/screens/v4/boss-split.png ;;
    start) ref=docs/screens/v4/heroes-1.png ;;
  esac
  magick "$ref" "$source_dir/$scene.jpg" -resize 960x540 +append -quality 90 "$dest/$scene.jpg"
done
if [[ -f "$source_dir"/roll.jpg ]]; then
  magick montage "$source_dir"/{run,slash,smash,shoot,bow,cast,roll,hit,down,revive,death,win}.jpg -tile 3x4 -geometry '560x315+2+2' -background '#171819' -quality 91 "$dest/movement.jpg"
  magick docs/screens/v4/boss-sweep-swing.png "$source_dir/sweep.jpg" -resize 960x540 +append -quality 91 "$dest/sweep.jpg"
fi

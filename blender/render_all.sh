#!/bin/bash
B=/home/claude/tools/blender-4.2.9-linux-x64/blender
cd /home/claude/skep/blender
R=$PWD/renders
: > logs/all.txt
for v in real dream dark empty; do
  extra=""; [ $v = real ] && extra="--depth $R/depth.png"
  $B -b -P study.py -- --variant $v --out $R/$v.png $extra --samples 40 > logs/$v.log 2>&1
  echo "$v $(grep -c WROTE logs/$v.log)" >> logs/all.txt
done
echo DONE >> logs/all.txt

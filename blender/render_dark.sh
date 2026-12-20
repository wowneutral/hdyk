#!/bin/bash
B=/home/claude/tools/blender-4.2.9-linux-x64/blender
cd /home/claude/skep/blender
R=$PWD/renders
until grep -q DONE logs/all.txt; do sleep 10; done
$B -b -P study.py -- --variant dark --out $R/dark.png --samples 48 > logs/dark.log 2>&1; echo "dark $(grep -c WROTE logs/dark.log)" >> logs/all.txt
echo DARKDONE >> logs/all.txt

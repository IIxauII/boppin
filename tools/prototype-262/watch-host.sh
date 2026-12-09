#!/usr/bin/env bash
# PROTOTYPE for #262, never merged. Every 15 s, what the runner's memory and disk hold, for host.log; an app on the
# simulator that grew past 3 GB is ended, so a runaway app fails its scene instead of starving the runner, as may
# be what lost run 48420118910 its runner.
while true; do
  date -u +%H:%M:%S
  top -l 1 -n 6 -o mem -stats pid,mem,cpu,command | grep -E "PhysMem|Load Avg" || true
  top -l 1 -n 6 -o mem -stats pid,mem,cpu,command | tail -n 6 || true
  df -h / | tail -n 1
  ps -axo pid=,rss=,command= | awk '$2 > 3000000 && /Containers\/Bundle\/Application/ { print $1, $2 }' |
    while read -r pid rss; do
      echo "ending $pid, which holds $rss KB"
      kill -9 "$pid" || true
    done
  sleep 15
done

# PROTOTYPE for #389, never merged. On the emulator, as root: the runner's certificate authority among the system's.
set -e
store=/system/etc/security/cacerts
apex=/apex/com.android.conscrypt/cacerts
from=$store
[ -d $apex ] && from=$apex
rm -rf /data/local/tmp/cas
mkdir -p /data/local/tmp/cas
cp $from/* /data/local/tmp/cas/
mount -t tmpfs tmpfs $store
cp /data/local/tmp/cas/* $store/
cp /data/local/tmp/ca389/* $store/
chown root:root $store/*
chmod 644 $store/*
chcon u:object_r:system_file:s0 $store $store/*
if [ -d $apex ]; then
  for pid in 1 $(pidof zygote) $(pidof zygote64) $(ps -A -o PID,PPID | awk -v z="$(pidof zygote zygote64)" 'BEGIN{split(z,a," ");for(i in a)p[a[i]]=1} p[$2]{print $1}'); do
    nsenter --mount=/proc/$pid/ns/mnt -- /system/bin/mount --bind $store $apex || true
  done
fi
ls $store | wc -l

#!/usr/bin/env bash
# PROTOTYPE for #390, never merged. A certificate for the test hosts, trusted on the runner, and the hosts' names.
set -euo pipefail
out=$1; mkdir -p "$out"; cd "$out"
export MSYS_NO_PATHCONV=1
names="open.sender.test play.second-sender.test song.saved.test go.boppin-like.test"
printf '[req]\ndistinguished_name=d\nx509_extensions=e\n[d]\n[e]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\n' > ca.cnf
printf '[req]\ndistinguished_name=d\n[d]\n' > leaf.cnf
printf 'subjectAltName=%s\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n' "$(printf 'DNS:%s,' $names | sed 's/,$//')" > leaf.ext
openssl req -x509 -newkey rsa:2048 -nodes -days 60 -keyout ca.key -out ca.pem -subj "/CN=Prototype 390 root" -config ca.cnf
openssl req -newkey rsa:2048 -nodes -keyout key.pem -out leaf.csr -subj "/CN=open.sender.test" -config leaf.cnf
openssl x509 -req -in leaf.csr -CA ca.pem -CAkey ca.key -CAcreateserial -days 60 -extfile leaf.ext -out leaf.pem
cat leaf.pem ca.pem > cert.pem
if [[ "$(uname)" == Darwin ]]; then
  for name in $names; do echo "127.0.0.1 $name"; done | sudo tee -a /etc/hosts
  sudo security authorizationdb write com.apple.trust-settings.admin allow || true
  sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain ca.pem
else
  for name in $names; do echo "127.0.0.1 $name"; done >> /c/Windows/System32/drivers/etc/hosts
  certutil.exe -f -addstore Root "$(cygpath -w "$PWD/ca.pem")"
fi

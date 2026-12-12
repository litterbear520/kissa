#!/usr/bin/env bash
# An installed Passero only accepts an update signed by the certificate it was signed with.
set -euo pipefail
set +x

backup="${1:?usage: make-mac-cert.sh <backup folder, outside any git checkout>}"
here="$(cd "$(dirname "$0")" && pwd)"
name="$(node "$here/../print-identity.mjs" macSigningIdentity)"
repo="$(node "$here/../print-identity.mjs" releaseRepo.owner)/$(node "$here/../print-identity.mjs" releaseRepo.repo)"

if [ -e "$backup/kissa-mac-signing.p12" ]; then
  echo "$backup already holds a Passero certificate. Passero's certificate must never change; stopping." >&2
  exit 1
fi
if gh secret list -R "$repo" | awk '$1 == "MAC_CERT_P12_BASE64" { found = 1 } END { exit !found }'; then
  echo "$repo already has MAC_CERT_P12_BASE64. Passero's certificate must never change; stopping." >&2
  echo "Restore it from your backup instead (see passero/scripts/setup/README.md)." >&2
  exit 1
fi

umask 077
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
  -subj "/CN=$name" \
  -addext 'basicConstraints=critical,CA:false' \
  -addext 'keyUsage=critical,digitalSignature' \
  -addext 'extendedKeyUsage=critical,codeSigning' \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
openssl rand -base64 32 | tr -d '\n' > "$work/password"
# PBE-SHA1-3DES with a SHA-1 MAC: macOS `security import` rejects OpenSSL 3's default AES/PBKDF2 p12.
openssl pkcs12 -export -name "$name" \
  -keypbe PBE-SHA1-3DES -certpbe PBE-SHA1-3DES -macalg sha1 \
  -inkey "$work/key.pem" -in "$work/cert.pem" \
  -passout "file:$work/password" -out "$work/kissa-mac-signing.p12"

mkdir -p "$backup"
chmod 700 "$backup"
cp "$work/kissa-mac-signing.p12" "$work/password" "$work/cert.pem" "$backup/"
mv "$backup/password" "$backup/kissa-mac-signing.password"
mv "$backup/cert.pem" "$backup/kissa-mac-signing.cert.pem"
chmod 600 "$backup"/kissa-mac-signing.*
openssl pkcs12 -in "$backup/kissa-mac-signing.p12" -passin "file:$backup/kissa-mac-signing.password" -noout
echo "Backup written to $backup. If an upload below fails, finish it with the restore commands in passero/scripts/setup/README.md."

openssl base64 -A -in "$backup/kissa-mac-signing.p12" | gh secret set MAC_CERT_P12_BASE64 -R "$repo"
gh secret set MAC_CERT_PASSWORD -R "$repo" < "$backup/kissa-mac-signing.password"

echo "Stored MAC_CERT_P12_BASE64 and MAC_CERT_PASSWORD in $repo."
echo "Backup: $backup (keep it somewhere safe and off this machine's git checkouts)."
echo "Certificate \"$name\", $(openssl x509 -in "$work/cert.pem" -noout -fingerprint -sha1)"

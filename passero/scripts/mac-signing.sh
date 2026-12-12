#!/usr/bin/env bash
# electron-builder and upstream's helper signing only use an identity that `security find-identity -v`
# reports as valid, and a self-signed certificate is valid only once it is trusted for code signing, so
# the certificate is also trusted in the runner's System keychain. CSC_LINK stays unset: electron-builder
# would import the same identity into a second keychain, and codesign then reports the name as ambiguous.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
name="$(node "$here/print-identity.mjs" macSigningIdentity)"
dir="${RUNNER_TEMP:?}/passero-signing"
keychain="$dir/passero-signing.keychain-db"

import_identity() {
  : "${MAC_CERT_P12_BASE64:?MAC_CERT_P12_BASE64 is empty}"
  : "${MAC_CERT_PASSWORD:?MAC_CERT_PASSWORD is empty}"
  mkdir -p "$dir"
  chmod 700 "$dir"
  local keychain_password
  keychain_password="$(openssl rand -hex 24)"
  (umask 077 && printf '%s' "$MAC_CERT_P12_BASE64" | base64 --decode > "$dir/cert.p12")
  security create-keychain -p "$keychain_password" "$keychain"
  security set-keychain-settings -lut 21600 "$keychain"
  security unlock-keychain -p "$keychain_password" "$keychain"
  security import "$dir/cert.p12" -k "$keychain" -P "$MAC_CERT_PASSWORD" -T /usr/bin/codesign
  rm -f "$dir/cert.p12"
  security set-key-partition-list -S apple-tool:,apple: -s -k "$keychain_password" "$keychain" >/dev/null
  local keychains=()
  while IFS= read -r line; do
    line="${line#"${line%%[![:space:]]*}"}"
    keychains+=("${line//\"/}")
  done < <(security list-keychains -d user)
  security list-keychains -d user -s "$keychain" "${keychains[@]}"
  security find-certificate -c "$name" -p "$keychain" > "$dir/cert.pem"
  sudo security add-trusted-cert -d -r trustRoot -p codeSign -k /Library/Keychains/System.keychain "$dir/cert.pem"
  security find-identity -v -p codesigning "$keychain"
  local found
  found="$(security find-identity -v -p codesigning "$keychain" | grep -c "\"$name\"" || true)"
  if [ "$found" != 1 ]; then
    echo "::error::Expected one valid code-signing identity named \"$name\" in MAC_CERT_P12_BASE64, found $found"
    exit 1
  fi
  echo "CSC_NAME=$name" >> "$GITHUB_ENV"
}

case "${1:-}" in
  import) import_identity ;;
  remove) security delete-keychain "$keychain" 2>/dev/null || true; rm -rf "$dir" ;;
  *) echo "usage: $0 import | remove" >&2; exit 2 ;;
esac

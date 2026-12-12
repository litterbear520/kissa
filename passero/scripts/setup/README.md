# Setting up Passero's pipelines

Passero's two workflows need three secrets and one variable in the `litterbear520/passero` repository.
Secrets never go into a chat, a file in a checkout, or a log. Each command below either reads the value
from a prompt or makes the value itself.

| Name | Kind | Used by | What it is |
| --- | --- | --- | --- |
| `KISSA_SYNC_TOKEN` | secret | `passero-sync`, `passero-release` publish | Fine-grained token that pushes main and creates release tags |
| `MAC_CERT_P12_BASE64` | secret | `passero-release` | Passero's macOS signing certificate and key |
| `MAC_CERT_PASSWORD` | secret | `passero-release` | Password of that certificate file |
| `KISSA_SYNC_PUBLISHES` | variable | `passero-sync` | `true` lets the daily sync publish a release |

## 1. Turn on Actions

A fork starts with its workflows off. Open https://github.com/litterbear520/passero/actions and click
the button that enables workflows. Passero's own workflows turn the upstream ones off again on the first
sync; to do that right away, run this once:

```sh
GITHUB_REPOSITORY=litterbear520/passero bash passero/scripts/workflow-guard.sh disable
```

## 2. Create the sync token

The workflows' built-in token cannot push a merge that changes files under `.github/workflows`, so the
sync pushes with a token you create.

1. Open https://github.com/settings/personal-access-tokens/new.
2. Token name: `Passero sync`. Expiration: the longest one offered. Write down the date; the sync fails
   after it until you make a new token.
3. Resource owner: `litterbear520`. Repository access: **Only select repositories**, then
   `litterbear520/passero`.
4. Repository permissions: **Contents** read and write, **Workflows** read and write. Leave the rest.
5. Click **Generate token** and copy it.
6. In a terminal, run the command below and paste the token at its prompt:

```sh
gh secret set KISSA_SYNC_TOKEN -R litterbear520/passero
```

## 3. Make the macOS signing certificate

Run this once, on a machine with `openssl`, `node` and a `gh` login. The argument is a new folder for
the backup, outside any git checkout:

```sh
passero/scripts/setup/make-mac-cert.sh ~/kissa-mac-signing-backup
```

It makes a self-signed code-signing certificate named `Kissa Self-Signed` that is valid for 10 years,
stores it in `MAC_CERT_P12_BASE64` and `MAC_CERT_PASSWORD`, and writes the backup folder. It stops if
either the secret or the backup already exists.

Keep the backup folder safe, for example in a password manager, and delete the local copy afterwards.
An installed Passero only accepts an update signed with the certificate it was signed with. If the
certificate is lost, every Mac must download and install Passero again by hand.

To restore the secrets from the backup:

```sh
openssl base64 -A -in ~/kissa-mac-signing-backup/kissa-mac-signing.p12 | gh secret set MAC_CERT_P12_BASE64 -R litterbear520/passero
gh secret set MAC_CERT_PASSWORD -R litterbear520/passero < ~/kissa-mac-signing-backup/kissa-mac-signing.password
```

## 4. Build without publishing

This builds and checks all three platforms and keeps the packages as run artifacts. To check one
platform only, add `-f platforms=linux`, `windows` or `mac`:

```sh
gh workflow run passero-release.yml -R litterbear520/passero --ref main -f publish=false
gh run watch -R litterbear520/passero "$(gh run list -R litterbear520/passero -w passero-release.yml -L 1 --json databaseId --jq '.[0].databaseId')"
```

## 5. Publish

When a build is good, publish one release by hand:

```sh
gh workflow run passero-release.yml -R litterbear520/passero --ref main -f publish=true
```

Until the variable below is `true`, the daily sync merges, checks and builds, but publishes nothing.
Set it once releases should go out by themselves:

```sh
gh variable set KISSA_SYNC_PUBLISHES -R litterbear520/passero --body true
```

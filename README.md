# boppin

**One link for a song, whatever music app your friends use.** Live at <https://boppin.de>.

![A share page](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/e4a5048d67f6fdaa41d3f362005d4dd77b5b0a94/share-blade-runner-blues-1280-light.webp?raw=true)

## What it does

- **Paste a song link or type a song's name**, and get one short link: `boppin.de/s/<id>`.
- **A friend opens it** and sees the cover and one button per music app.
- **Picked an app once?** Next time the link opens the track there straight away.

## Supported providers

- Spotify
- Apple Music
- Deezer
- YouTube Music
- Tidal
- Audiomack
- QQ Music
- Bandcamp

## Develop

```sh
mise install
mise run install
npm run migrate:local
npm run dev
mise run check
```

`npm run dev` serves on <http://localhost:8787>; `mise run check` is the gate before a PR. Merging to `main` deploys.

More: [develop and deploy](docs/development.md), [glossary](GLOSSARY.md).

Licensed under the [GNU AGPL v3.0](LICENSE).

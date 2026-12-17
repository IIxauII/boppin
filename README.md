# boppin
- Web: <https://boppin.de>
- iOS: <https://apps.apple.com/de/app/boppin-music/id6841894901>
- Android (test): join <https://groups.google.com/g/bopping-test>, then become a tester at <https://play.google.com/apps/testing/de.boppin>

![A share page](https://github.com/IIxauII/boppin/blob/screenshots/screenshots/e4a5048d67f6fdaa41d3f362005d4dd77b5b0a94/share-blade-runner-blues-1280-light.webp?raw=true)

## Usage Web

- **Paste a song link or search for a song**, and get one short link: `boppin.de/s/<id>`.
- **A friend opens it** and sees the cover and one button per music app.
- **Picked an app once?** Next time the link opens the track there straight away.

## Additional Features Mobile App

- share actions (share song via boppin, open song via boppin)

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
pnpm -C worker run migrate:local

# serves on http://localhost:8787
pnpm -C worker run dev

#pre PR check
mise run check
```

More: [glossary](GLOSSARY.md).

Licensed under the [GNU AGPL v3.0](LICENSE).

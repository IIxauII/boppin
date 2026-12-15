#!/usr/bin/env bash
# PROTOTYPE for #390, never merged. Builds and installs the stand-in music app, which takes standin-music: links.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
if [[ "$(uname)" == Darwin ]]; then
  app="$HOME/Applications/Stand-in music.app"
  mkdir -p "$app/Contents/MacOS"
  swiftc -O -o "$app/Contents/MacOS/standin" "$here/Standin.swift"
  cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>de.standin.music</string>
<key>CFBundleName</key><string>Stand-in music</string>
<key>CFBundleExecutable</key><string>standin</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsArbitraryLoads</key><true/></dict>
<key>CFBundleURLTypes</key><array><dict><key>CFBundleURLName</key><string>Stand-in music</string><key>CFBundleURLSchemes</key><array><string>standin-music</string></array></dict></array>
</dict></plist>
PLIST
  codesign --force --sign - "$app"
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$app"
else
  export MSYS_NO_PATHCONV=1
  mkdir -p /c/standin
  /c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /target:winexe '/out:C:\standin\StandinMusic.exe' "$(cygpath -w "$here/Standin.cs")"
  reg.exe add 'HKCU\Software\Classes\standin-music' /ve /d 'URL:Stand-in music' /f
  reg.exe add 'HKCU\Software\Classes\standin-music' /v 'URL Protocol' /d '' /f
  reg.exe add 'HKCU\Software\Classes\standin-music\shell\open\command' /ve /d '"C:\standin\StandinMusic.exe" "%1"' /f
fi

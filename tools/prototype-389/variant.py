#!/usr/bin/env python3
"""PROTOTYPE for #389, never merged. Writes the debug manifest of one throwaway boppin. usage: variant.py <variant>
none: no music app's address. declared: in a filter of their own, no verification asked. aliasoff: the same on a
switched-off alias. mixed: the same filter with a scheme that isn't the web's. many: as many as boppin would need."""
import sys
from pathlib import Path

variant = sys.argv[1]
hosts = ["music.example.com", "open.example.com", "music.youtube.com"]
if variant == "many":
    hosts = [f"{n}.example.com" for n in ("open.first", "link.first", "music.second", "www.third", "link.third", "music.fourth", "short.fourth", "fifth", "sixth", "on.sixth", "music.seventh", "open.eighth", "ninth")]
data = "\n".join(f'                <data android:host="{h}" />' for h in hosts)
mixed = '\n                <data android:scheme="boppin-music" />' if variant == "mixed" else ""
links = "" if variant == "none" else f"""
        <activity-alias
            android:name=".MusicLinks389"
            android:enabled="{str(variant != 'aliasoff').lower()}"
            android:exported="true"
            android:targetActivity=".CaughtLink389">
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" />{mixed}
{data}
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="standinmusic" />
            </intent-filter>
        </activity-alias>"""
Path("android/app/src/debug/AndroidManifest.xml").write_text(f"""<?xml version="1.0" encoding="utf-8"?>
<!-- PROTOTYPE for #389, never merged: written by tools/prototype-389/variant.py. -->
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.ACCESS_LOCAL_NETWORK" />
    <queries>
        <intent>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="https" />
        </intent>
    </queries>
    <application android:networkSecurityConfig="@xml/stand_in">
        <activity
            android:name=".CaughtLink389"
            android:excludeFromRecents="true"
            android:exported="false"
            android:taskAffinity=""
            android:theme="@style/Theme.SeeThrough389" />
        <activity
            android:name=".Setup389"
            android:exported="true"
            android:taskAffinity="de.boppin.setup"
            android:theme="@android:style/Theme.DeviceDefault.Light.NoActionBar" />{links}
    </application>
</manifest>
""")

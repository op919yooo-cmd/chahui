#!/usr/bin/env bash
# 不使用 Gradle，直接以 Android SDK 工具打包並簽章
set -euo pipefail
cd "$(dirname "$0")"
V=$(cat VERSION)
BT=$(ls -d "$ANDROID_HOME"/build-tools/*/ | grep -E '/[0-9.]+/$' | sort -V | tail -1)
JAR="$ANDROID_HOME/platforms/android-35/android.jar"
rm -rf out; mkdir -p out/classes out/dex
"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 35 --version-code "$V" --version-name "1.$V" -o out/base.apk out/res.zip
javac -encoding UTF-8 --release 11 -classpath "$JAR" -d out/classes $(find src -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output out/dex $(find out/classes -name '*.class')
(cd out/dex && zip -q ../base.apk classes.dex)
"$BT/zipalign" -f -p 4 out/base.apk out/aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-type PKCS12 --ks-pass env:KS_PASS --out out/chahui.apk out/aligned.apk
"$BT/apksigner" verify --verbose --print-certs out/chahui.apk | grep -E "Verif|SHA-256" | head
"$BT/aapt2" dump badging out/chahui.apk | grep -E "^package|sdkVersion|targetSdk|application-label:"

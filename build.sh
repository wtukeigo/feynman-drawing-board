#!/bin/bash
# Build dist/feynman-drawing-board.zip: a Universal 2 app and a browser edition.
# Needs macOS 14 or later with the Xcode Command Line Tools. Writes only to build/ and dist/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf build dist
mkdir -p build dist
name="Feynman Drawing Board"
dir="build/$name"
app="$dir/$name.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/studio"
cp -R app server index.html server.mjs "$app/Contents/Resources/studio/"
cp -R app server server.mjs macos/README.txt macos/README.ja.txt LICENSE THIRD_PARTY.md "$dir/"
cp index.html "$dir/Open.html"
cp macos/Info.plist "$app/Contents/"
for arch in arm64 x86_64; do
  swiftc -swift-version 6 -module-cache-path build/modules -O -target "$arch-apple-macosx14.0" \
    macos/{main,Language,Strings}.swift -o "build/$arch"
done
lipo -create build/arm64 build/x86_64 -output "$app/Contents/MacOS/FeynmanDrawingBoard"
strip -Sx "$app/Contents/MacOS/FeynmanDrawingBoard"
codesign -s - --force "$app"
codesign --verify --strict "$app"
ditto -c -k --norsrc --keepParent "$dir" dist/feynman-drawing-board.zip
echo "dist/feynman-drawing-board.zip"

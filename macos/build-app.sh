#!/bin/zsh
set -euo pipefail

script_dir="${0:A:h}"
repo="${script_dir:h}"
output="${repo:h}/MoonBit准备/ContribCheck.app"
swiftc_bin="$(command -v swiftc)"
module_cache="/private/tmp/contribcheck-swift-cache-$$"

mkdir -p "$module_cache"
trap 'rm -rf "$module_cache"' EXIT

rm -rf "$output"
mkdir -p "$output/Contents/MacOS" "$output/Contents/Resources"

"$swiftc_bin" \
  -module-cache-path "$module_cache" \
  -framework AppKit \
  -framework Foundation \
  "$script_dir/ContribCheckHost.swift" \
  -o "$output/Contents/MacOS/ContribCheckHost"

cp "$script_dir/Info.plist" "$output/Contents/Info.plist"
chmod +x "$output/Contents/MacOS/ContribCheckHost"
/usr/bin/codesign --force --deep --sign - "$output"

echo "Built $output"

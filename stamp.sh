#!/bin/sh
# stamp.sh SOURCE OUT: the site as it is served. Everything a page loads goes to /v/<fingerprint of its content>/, and the
# pages ask for it there. A new version so has new addresses throughout: what a browser or Cloudflare still holds of the old
# one can never be mixed into it. (T-017, section 9. Run by the Dockerfile; without it the site works from the source folder.)
set -eu
src=$1 out=$2
parts='js css vendor assets lessons'
v=$(cd "$src" && find $parts -type f | LC_ALL=C sort | xargs sha256sum | sha256sum | cut -c1-12)
mkdir -p "$out/v/$v"
for d in $parts; do cp -R "$src/$d" "$out/v/$v/"; done
cp -R "$src/assets" "$out/" # icons and pictures under their plain address, for bookmarks and home screens
for page in index.html gia-lap/index.html bai-hoc/index.html bai-hoc/chay-dan/index.html; do
  mkdir -p "$out/$(dirname "$page")"
  sed -E -e "s#\"/(js|css|vendor|assets)/#\"/v/$v/\1/#g" -e "s#<meta name=\"version\" content=\"dev\">#<meta name=\"version\" content=\"$v\">#" "$src/$page" > "$out/$page"
done
echo "$v"

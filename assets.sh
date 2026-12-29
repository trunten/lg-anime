#!/bin/sh
set -eu
node -e "require('fs').writeFileSync('service/roots.json',JSON.stringify(require('tls').rootCertificates))"
convert -size 256x256 xc:'#191b2c' -fill '#bda5ff' -draw 'polygon 48,44 87,44 87,115 154,44 206,44 131,122 211,212 157,212 87,132 87,212 48,212' -fill '#7ce8cf' -draw 'polygon 166,121 210,94 210,148' app/large.png
convert app/large.png -resize 80x80 app/icon.png
ffmpeg -y -loglevel error -f lavfi -i 'testsrc2=s=1280x720:r=25:d=12' -vf "drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='KOMA   /   720p    •    %{pts\\:hms}':fontsize=40:box=1:boxcolor=black:fontcolor=white:x=(w-tw)/2:y=(h-th)/2" -an -c:v libx264 -profile:v main -crf 29 -movflags +faststart app/check.mp4
(
  echo 'var browserCore={};(function(exports){var modules={};function require(id){return modules[id];}'
  for file in service/providers/*.js; do
    echo '(function(exports){'
    cat "$file"
    echo "})(modules['./providers/$(basename "$file" .js)']={});"
  done
  cat service/core.js
  echo '})(browserCore);'
) >app/browser.js
node -e "require('fs').writeFileSync('app/release.js','var komaRelease = '+JSON.stringify(require('./notes.json'))+';')"

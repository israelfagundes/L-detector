#!/usr/bin/env bash
# Baixa os modelos uma vez; depois o app funciona sem internet.
set -euo pipefail
dest="$(dirname "$0")/../src/renderer/public/models"

fetch() {
  local name=$1 path=$2
  [[ -f "$dest/$name/model.json" ]] && return
  echo "Baixando modelo: $name"
  local tmp
  mkdir -p "$dest"
  tmp=$(mktemp -d "$dest/.tmp.XXXXXX")
  curl -fsSL --retry 3 "https://tfhub.dev/mediapipe/tfjs-model/$path?tfjs-format=compressed" -o "$tmp/model.tgz"
  tar xzf "$tmp/model.tgz" -C "$tmp"
  rm "$tmp/model.tgz"
  rm -rf "${dest:?}/$name"
  mv "$tmp" "$dest/$name"
  chmod 755 "$dest/$name"
}

fetch hand-detector handpose_3d/detector/full/1
fetch hand-landmark handpose_3d/landmark/full/1
fetch face face_detection/short/1

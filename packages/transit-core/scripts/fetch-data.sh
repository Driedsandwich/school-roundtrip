#!/usr/bin/env bash
# 伊賀の 2 つの GTFS-JP（CC BY 4.0）を data/ に取る。data/ は git に入れない。
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data
curl -fsSL -o data/igacity.zip 'https://api.gtfs-data.jp/v2/organizations/igacity/feeds/communitybus/files/feed.zip?uid=81ad2058-7a66-4482-85ff-f0d6f0c0eea2'
curl -fsSL -o data/sancoiga.zip 'https://api.gtfs-data.jp/v2/organizations/mie-kotsu/feeds/sancoiga/files/feed.zip?uid=0857e8b3-ee46-4c74-a1e1-5044a315f445'
ls -l data

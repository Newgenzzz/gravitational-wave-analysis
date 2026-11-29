#!/usr/bin/env bash
set -euo pipefail

# Download the exact 32-second, 4096 Hz, V2 GW150914 H1/L1 files
# and verify them against the official GWOSC MD5 hashes.

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAW_DIR="$PROJECT_DIR/data/raw"

mkdir -p "$RAW_DIR"

H1_FILE="H-H1_LOSC_4_V2-1126259446-32.hdf5"
L1_FILE="L-L1_LOSC_4_V2-1126259446-32.hdf5"

H1_URL="https://gwosc.org/GW150914data/$H1_FILE"
L1_URL="https://gwosc.org/GW150914data/$L1_FILE"

if [[ ! -s "$RAW_DIR/$H1_FILE" ]]; then
    echo "Downloading Hanford H1 file from GWOSC..."

    curl -fL --retry 3 --retry-delay 2 \
        -o "$RAW_DIR/$H1_FILE.part" "$H1_URL"

    printf '%s\n' \
        "50441a42c13fc1f14e5c4ea5527f1515  $RAW_DIR/$H1_FILE.part" \
        | md5sum --check -

    mv "$RAW_DIR/$H1_FILE.part" "$RAW_DIR/$H1_FILE"
else
    echo "H1 file already exists; checking its checksum."
fi

if [[ ! -s "$RAW_DIR/$L1_FILE" ]]; then
    echo "Downloading Livingston L1 file from GWOSC..."

    curl -fL --retry 3 --retry-delay 2 \
        -o "$RAW_DIR/$L1_FILE.part" "$L1_URL"

    printf '%s\n' \
        "361ae6a040a9fef7897b1e0124d5b0a1  $RAW_DIR/$L1_FILE.part" \
        | md5sum --check -

    mv "$RAW_DIR/$L1_FILE.part" "$RAW_DIR/$L1_FILE"
else
    echo "L1 file already exists; checking its checksum."
fi

echo
echo "Checking official GWOSC MD5 checksums..."

cd "$RAW_DIR"

printf '%s\n' \
    '50441a42c13fc1f14e5c4ea5527f1515  H-H1_LOSC_4_V2-1126259446-32.hdf5' \
    '361ae6a040a9fef7897b1e0124d5b0a1  L-L1_LOSC_4_V2-1126259446-32.hdf5' \
    | md5sum --check -

echo
echo "Both files passed the published checksum check."
echo "Location: $RAW_DIR"
echo "Do not edit or overwrite these raw files during analysis."

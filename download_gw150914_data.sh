#!/usr/bin/env bash
set -euo pipefail

# Download the exact 32-second, 4096 Hz, V2 GW150914 H1/L1 files
# and verify them against the official GWOSC MD5 hashes.

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAW_DIR="$PROJECT_DIR/data/raw"

mkdir -p "$RAW_DIR"

H1_FILE="H-H1_LOSC_4_V2-1126259446-32.hdf5"
L1_FILE="L-L1_LOSC_4_V2-1126259446-32.hdf5"

GWOSC_URL="https://gwosc.org/GW150914data"
MIRROR_URL="https://zenodo.org/api/records/16284550/files"
H1_MD5="50441a42c13fc1f14e5c4ea5527f1515"
L1_MD5="361ae6a040a9fef7897b1e0124d5b0a1"

verify_checksum() {
    printf '%s  %s\n' "$1" "$2" | md5sum --check -
}

download_and_verify() {
    local url="$1" destination="$2" checksum="$3"
    curl -fsSL --connect-timeout 8 --max-time 20 \
        -o "$destination" "$url" &&
        verify_checksum "$checksum" "$destination"
}

ensure_recording() {
    local filename="$1" mirror_name="$2" checksum="$3"
    local destination="$RAW_DIR/$filename"

    if [[ -s "$destination" ]]; then
        verify_checksum "$checksum" "$destination"
        return
    fi

    echo "Downloading $filename from GWOSC..."
    if ! download_and_verify "$GWOSC_URL/$filename" "$destination.part" "$checksum"; then
        echo "Trying the checksum-matched Zenodo mirror for $filename..."
        download_and_verify "$MIRROR_URL/$mirror_name/content" "$destination.part" "$checksum"
    fi

    mv "$destination.part" "$destination"
}

ensure_recording "$H1_FILE" "GW150914_H1_32s.hdf5" "$H1_MD5"
ensure_recording "$L1_FILE" "GW150914_L1_32s.hdf5" "$L1_MD5"

echo "Both files passed the published checksum check."
echo "Location: $RAW_DIR"
echo "Do not edit or overwrite these raw files during analysis."

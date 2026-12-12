"""Explore noise features in the verified GW150914 H1 and L1 files.

This script only reads the original HDF5 files. It does not filter or change
any detector data. It estimates ASD with Welch's method and lists prominent
spectral peaks so we can inspect them before choosing a filter.
"""

from pathlib import Path
import hashlib
import csv

import h5py
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import find_peaks, welch


DATA_FOLDER = Path("data/raw")
RESULTS_FOLDER = Path("results/yusuf_noise_analysis")

SAMPLE_RATE_EXPECTED = 4096.0
SAMPLES_EXPECTED = 131072
GPS_START_EXPECTED = 1126259446.0

# Use the exact reference files from the project starter pack.
FILES = {
    "H1": {
        "name": "H-H1_LOSC_4_V2-1126259446-32.hdf5",
        "md5": "50441a42c13fc1f14e5c4ea5527f1515",
    },
    "L1": {
        "name": "L-L1_LOSC_4_V2-1126259446-32.hdf5",
        "md5": "361ae6a040a9fef7897b1e0124d5b0a1",
    },
}

# Four-second Welch segments give 0.25 Hz bin spacing at 4096 samples/second.
NPERSEG = 16384
NOVERLAP = 8192


def calculate_md5(file_path):
    """Calculate the file hash in small blocks."""
    checksum = hashlib.md5()

    with file_path.open("rb") as file:
        while True:
            block = file.read(1024 * 1024)
            if not block:
                break
            checksum.update(block)

    return checksum.hexdigest()


def read_detector_file(detector, file_info):
    """Check a detector file and return its strain and sampling information."""
    file_path = DATA_FOLDER / file_info["name"]

    if not file_path.is_file():
        raise FileNotFoundError(f"Could not find {file_path}")

    print("\n" + "=" * 62)
    print(f"Reading {detector}: {file_path}")
    print("=" * 62)

    actual_md5 = calculate_md5(file_path)
    print(f"MD5: {actual_md5}")

    if actual_md5 != file_info["md5"]:
        raise ValueError(
            f"{detector} checksum does not match the official project value. "
            "Do not analyse this file."
        )

    print("Checksum: OK")

    with h5py.File(file_path, "r") as hdf:
        if "strain/Strain" not in hdf:
            raise KeyError("The strain/Strain dataset is missing.")

        strain_dataset = hdf["strain/Strain"]
        strain = np.asarray(strain_dataset[...], dtype=float).squeeze()

        gps_start = float(strain_dataset.attrs["Xstart"])
        sample_spacing = float(strain_dataset.attrs["Xspacing"])
        sample_rate = 1.0 / sample_spacing

        if strain.ndim != 1:
            raise ValueError(f"Expected a one-dimensional strain array, got {strain.shape}.")
        if strain.size != SAMPLES_EXPECTED:
            raise ValueError(f"Expected {SAMPLES_EXPECTED} samples, found {strain.size}.")
        if not np.isclose(sample_rate, SAMPLE_RATE_EXPECTED, rtol=0, atol=1e-6):
            raise ValueError(f"Unexpected sample rate: {sample_rate} Hz")
        if gps_start != GPS_START_EXPECTED:
            raise ValueError(f"Unexpected GPS start: {gps_start}")
        if not np.all(np.isfinite(strain)):
            raise ValueError("The strain array contains NaN or infinite values.")

        print(f"Detector: {detector}")
        print(f"GPS start: {gps_start:.3f}")
        print(f"Sample rate: {sample_rate:.3f} Hz")
        print(f"Samples: {strain.size:,}")
        print(f"Duration: {strain.size / sample_rate:.3f} s")
        print(f"Strain standard deviation: {np.std(strain):.6e}")

        # Print the relevant data-quality flags. A set bit means the flag passed.
        if "quality/simple/DQmask" in hdf:
            dq_mask = np.asarray(hdf["quality/simple/DQmask"][...], dtype=np.uint32)
            dq_flags = [
                "DATA",
                "CBC_CAT1",
                "CBC_CAT2",
                "CBC_CAT3",
                "BURST_CAT1",
                "BURST_CAT2",
                "BURST_CAT3",
            ]
            print("Data-quality flags:")
            for bit_number, flag_name in enumerate(dq_flags):
                passed = np.count_nonzero(dq_mask & (1 << bit_number))
                print(f"  {flag_name}: {passed}/{len(dq_mask)} seconds passed")
        else:
            print("WARNING: DQmask was not found.")

        # The injection mask records whether different hardware-injection
        # categories were absent. A zero bit does not mean the file is corrupt.
        if "quality/injections/Injmask" in hdf:
            inj_mask = np.asarray(hdf["quality/injections/Injmask"][...], dtype=np.uint32)
            injection_flags = [
                "No CBC hardware injection",
                "No burst hardware injection",
                "No detector-characterisation hardware injection",
                "No continuous-wave hardware injection",
                "No stochastic hardware injection",
            ]
            print("Hardware-injection flags:")
            for bit_number, flag_name in enumerate(injection_flags):
                passed = np.count_nonzero(inj_mask & (1 << bit_number))
                print(f"  {flag_name}: {passed}/{len(inj_mask)} seconds passed")
        else:
            print("WARNING: Injmask was not found.")

    return {
        "strain": strain,
        "gps_start": gps_start,
        "sample_rate": sample_rate,
    }


def calculate_asd(strain, sample_rate):
    """Estimate ASD from the strain using Welch's method."""
    frequencies, psd = welch(
        strain,
        fs=sample_rate,
        window="hann",
        nperseg=NPERSEG,
        noverlap=NOVERLAP,
        detrend="constant",
        scaling="density",
        average="mean",
    )

    asd = np.sqrt(psd)
    return frequencies, asd


def find_spectral_peaks(detector, frequencies, asd):
    """Find prominent local ASD peaks; this is a screening step, not line ID."""
    # Work in dB because the ASD plot spans several orders of magnitude.
    asd_db = 20.0 * np.log10(np.maximum(asd, np.finfo(float).tiny))

    # Ignore DC and frequencies below 10 Hz, which are not our target region.
    search_mask = (frequencies >= 10.0) & (frequencies <= 2000.0)
    search_indices = np.flatnonzero(search_mask)
    search_values = asd_db[search_mask]

    # A 6 dB prominence threshold keeps the list focused on distinct features.
    # Four bins correspond to 1 Hz at this 0.25 Hz frequency spacing.
    peak_indices, properties = find_peaks(
        search_values,
        prominence=6.0,
        distance=4,
    )

    rows = []
    for local_index, prominence in zip(peak_indices, properties["prominences"]):
        full_index = search_indices[local_index]
        frequency = float(frequencies[full_index])
        rows.append({
            "detector": detector,
            "frequency_hz": frequency,
            "asd_strain_per_sqrt_hz": float(asd[full_index]),
            "prominence_db": float(prominence),
            "inside_20_300_hz": 20.0 <= frequency <= 300.0,
        })

    # Put the most prominent features at the top of the printed table.
    rows.sort(key=lambda row: row["prominence_db"], reverse=True)
    return rows


def band_summary(frequencies, asd, low_hz, high_hz):
    """Return simple robust ASD summaries for a frequency interval."""
    band_values = asd[(frequencies >= low_hz) & (frequencies <= high_hz)]
    if band_values.size == 0:
        raise ValueError(f"No ASD frequency bins found in {low_hz}-{high_hz} Hz.")

    return {
        "low_hz": low_hz,
        "high_hz": high_hz,
        "median_asd": float(np.median(band_values)),
        "mean_asd": float(np.mean(band_values)),
        "minimum_asd": float(np.min(band_values)),
        "maximum_asd": float(np.max(band_values)),
        "number_of_bins": int(band_values.size),
    }


def save_peak_table(all_peak_rows):
    """Save the detected local peaks to a CSV file."""
    output_path = RESULTS_FOLDER / "noise_peak_table.csv"
    fieldnames = [
        "detector",
        "frequency_hz",
        "asd_strain_per_sqrt_hz",
        "prominence_db",
        "inside_20_300_hz",
    ]

    with output_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(all_peak_rows)

    return output_path


def save_band_summary(summary_rows):
    """Save the band summaries to a CSV file."""
    output_path = RESULTS_FOLDER / "noise_band_summary.csv"
    fieldnames = [
        "detector",
        "low_hz",
        "high_hz",
        "median_asd",
        "mean_asd",
        "minimum_asd",
        "maximum_asd",
        "number_of_bins",
    ]

    with output_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(summary_rows)

    return output_path


def make_plots(asd_data):
    """Save full-range and proposed-band ASD comparison figures."""
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    fig, ax = plt.subplots(figsize=(10, 5.5))
    for detector in ("H1", "L1"):
        frequencies, asd = asd_data[detector]
        ax.loglog(frequencies[1:], asd[1:], label=detector, linewidth=0.9)

    ax.set_xlim(10, 2000)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel(r"Amplitude spectral density (strain/$\sqrt{\mathrm{Hz}}$)")
    ax.set_title("H1 and L1 ASD — Welch estimate")
    ax.grid(True, which="both", alpha=0.25)
    ax.legend()
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "asd_full_range.png", dpi=200)
    plt.close(fig)

    fig, ax = plt.subplots(figsize=(10, 5.5))
    for detector in ("H1", "L1"):
        frequencies, asd = asd_data[detector]
        band = (frequencies >= 20) & (frequencies <= 300)
        ax.plot(frequencies[band], asd[band], label=detector, linewidth=0.9)

    ax.set_xlim(20, 300)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel(r"Amplitude spectral density (strain/$\sqrt{\mathrm{Hz}}$)")
    ax.set_title("H1 and L1 ASD — 20 to 300 Hz detail")
    ax.grid(True, alpha=0.25)
    ax.legend()
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "asd_20_300_hz.png", dpi=200)
    plt.close(fig)


def main():
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    print("GW150914 H1/L1 numerical noise analysis")
    print(f"Welch segment length: {NPERSEG} samples ({NPERSEG / SAMPLE_RATE_EXPECTED:.1f} s)")
    print(f"Welch overlap: {NOVERLAP} samples ({100 * NOVERLAP / NPERSEG:.0f}%)")
    print(f"Frequency-bin spacing: {SAMPLE_RATE_EXPECTED / NPERSEG:.3f} Hz")
    print("Peak-finding threshold: 6 dB prominence")
    print("No filtering is performed and the raw files are not changed.\n")

    detector_data = {}
    asd_data = {}
    all_peak_rows = []
    summary_rows = []

    for detector, file_info in FILES.items():
        detector_data[detector] = read_detector_file(detector, file_info)
        strain = detector_data[detector]["strain"]
        sample_rate = detector_data[detector]["sample_rate"]

        frequencies, asd = calculate_asd(strain, sample_rate)
        asd_data[detector] = (frequencies, asd)

        peaks = find_spectral_peaks(detector, frequencies, asd)
        all_peak_rows.extend(peaks)

        print(f"\nProminent local peaks for {detector} (top 15 by prominence):")
        print("Frequency (Hz) | ASD (strain/sqrt(Hz)) | Prominence (dB) | In 20-300 Hz")
        for row in peaks[:15]:
            print(
                f"{row['frequency_hz']:>14.2f} | "
                f"{row['asd_strain_per_sqrt_hz']:.4e} | "
                f"{row['prominence_db']:>14.2f} | "
                f"{str(row['inside_20_300_hz']):>13}"
            )

        for low_hz, high_hz in ((20.0, 300.0), (35.0, 250.0)):
            summary = band_summary(frequencies, asd, low_hz, high_hz)
            summary["detector"] = detector
            summary_rows.append(summary)

    print("\nMedian ASD comparison:")
    for low_hz, high_hz in ((20.0, 300.0), (35.0, 250.0)):
        h1_row = next(
            row for row in summary_rows
            if row["detector"] == "H1" and row["low_hz"] == low_hz
        )
        l1_row = next(
            row for row in summary_rows
            if row["detector"] == "L1" and row["low_hz"] == low_hz
        )
        ratio = l1_row["median_asd"] / h1_row["median_asd"]
        print(
            f"{low_hz:.0f}-{high_hz:.0f} Hz: "
            f"H1 median ASD = {h1_row['median_asd']:.4e}, "
            f"L1 median ASD = {l1_row['median_asd']:.4e}, "
            f"L1/H1 ratio = {ratio:.3f}"
        )

    peaks_path = save_peak_table(all_peak_rows)
    summary_path = save_band_summary(summary_rows)
    make_plots(asd_data)

    print("\nAnalysis finished.")
    print(f"Peak table: {peaks_path}")
    print(f"Band summary: {summary_path}")
    print(f"Figures saved in: {RESULTS_FOLDER}")
    print("Reminder: peaks are candidates for investigation, not automatically identified noise sources.")
    print("Reminder: the 20-300 Hz interval is still provisional, not a final filter decision.")


if __name__ == "__main__":
    main()

from pathlib import Path
import hashlib
import csv

import h5py
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import welch

from src.signal_filtering import butterworth_bandpass


# Folder locations
DATA_FOLDER = Path("data/raw")
RESULTS_FOLDER = Path("results/filter_band_comparison")

# Recording information
SAMPLE_RATE = 4096.0
GPS_START = 1126259446.0
EVENT_GPS = 1126259462.422

# Compare the current filter with one narrower alternative
FILTER_ORDER = 4
CURRENT_BAND = (20.0, 300.0)
ALTERNATIVE_BAND = (35.0, 250.0)

# Use the same data files and official checksums as the project pack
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


def calculate_md5(file_path):
    """Return the MD5 checksum of a file."""
    checksum = hashlib.md5()

    with open(file_path, "rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            checksum.update(block)

    return checksum.hexdigest()


def load_strain(detector, file_info):
    """Read one detector file after checking its checksum and basic metadata."""
    file_path = DATA_FOLDER / file_info["name"]

    if not file_path.exists():
        raise FileNotFoundError(f"Missing file: {file_path}")

    actual_md5 = calculate_md5(file_path)
    if actual_md5 != file_info["md5"]:
        raise ValueError(f"{detector} checksum failed. Do not use this file.")

    with h5py.File(file_path, "r") as hdf:
        strain_data = hdf["strain/Strain"]
        strain = np.asarray(strain_data[...], dtype=float).squeeze()
        gps_start = float(strain_data.attrs["Xstart"])
        sample_rate = 1.0 / float(strain_data.attrs["Xspacing"])

    if strain.ndim != 1 or len(strain) != 131072:
        raise ValueError(f"{detector} has an unexpected number of samples.")
    if not np.isclose(sample_rate, SAMPLE_RATE):
        raise ValueError(f"{detector} has an unexpected sample rate.")
    if gps_start != GPS_START or not np.all(np.isfinite(strain)):
        raise ValueError(f"{detector} has unexpected GPS information or invalid values.")

    return strain, sample_rate, gps_start


def make_event_plot(detector, raw, current_filtered, alternative_filtered):
    """Compare both filter bands in the same event-time window."""
    time = np.arange(len(raw)) / SAMPLE_RATE + GPS_START - EVENT_GPS
    event_window = (time >= -0.20) & (time <= 0.05)

    fig, axes = plt.subplots(3, 1, figsize=(10, 8), sharex=True)

    axes[0].plot(time[event_window], raw[event_window], linewidth=0.8)
    axes[0].set_title(f"{detector}: original strain")
    axes[0].set_ylabel("Strain")
    axes[0].grid(True, alpha=0.3)

    axes[1].plot(time[event_window], current_filtered[event_window], linewidth=0.8)
    axes[1].set_title(f"{detector}: Butterworth 20-300 Hz")
    axes[1].set_ylabel("Strain")
    axes[1].grid(True, alpha=0.3)

    axes[2].plot(time[event_window], alternative_filtered[event_window], linewidth=0.8)
    axes[2].set_title(f"{detector}: Butterworth 35-250 Hz")
    axes[2].set_ylabel("Strain")
    axes[2].set_xlabel("Time relative to GW150914 reference (s)")
    axes[2].grid(True, alpha=0.3)

    fig.suptitle(f"{detector}: comparison of two filter bands")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_band_comparison.png", dpi=200)
    plt.close(fig)


def make_edge_plot(detector, centered, current_filtered, alternative_filtered):
    """Show the beginning and end of the recording to inspect edge effects."""
    time = np.arange(len(centered)) / SAMPLE_RATE
    duration = len(centered) / SAMPLE_RATE
    edge_seconds = 0.25

    start_window = time <= edge_seconds
    end_window = time >= duration - edge_seconds

    fig, axes = plt.subplots(2, 2, figsize=(11, 7))

    axes[0, 0].plot(time[start_window], centered[start_window], linewidth=0.8)
    axes[0, 0].set_title("Original signal: beginning")
    axes[0, 0].set_ylabel("Strain")
    axes[0, 0].grid(True, alpha=0.3)

    axes[0, 1].plot(time[end_window], centered[end_window], linewidth=0.8)
    axes[0, 1].set_title("Original signal: end")
    axes[0, 1].grid(True, alpha=0.3)

    axes[1, 0].plot(time[start_window], current_filtered[start_window], label="20-300 Hz")
    axes[1, 0].plot(time[start_window], alternative_filtered[start_window], label="35-250 Hz")
    axes[1, 0].set_title("Filtered signal: beginning")
    axes[1, 0].set_xlabel("Time from file start (s)")
    axes[1, 0].set_ylabel("Strain")
    axes[1, 0].legend()
    axes[1, 0].grid(True, alpha=0.3)

    axes[1, 1].plot(time[end_window], current_filtered[end_window], label="20-300 Hz")
    axes[1, 1].plot(time[end_window], alternative_filtered[end_window], label="35-250 Hz")
    axes[1, 1].set_title("Filtered signal: end")
    axes[1, 1].set_xlabel("Time from file start (s)")
    axes[1, 1].legend()
    axes[1, 1].grid(True, alpha=0.3)

    fig.suptitle(f"{detector}: filter edge inspection")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_edge_effects.png", dpi=200)
    plt.close(fig)


def make_psd_plot(detector, raw, current_filtered, alternative_filtered):
    """Compare the ASD before and after applying the two filter bands."""
    frequencies, raw_psd = welch(
        raw, fs=SAMPLE_RATE, window="hann", nperseg=16384,
        noverlap=8192, detrend="constant", scaling="density"
    )
    _, current_psd = welch(
        current_filtered, fs=SAMPLE_RATE, window="hann", nperseg=16384,
        noverlap=8192, detrend="constant", scaling="density"
    )
    _, alternative_psd = welch(
        alternative_filtered, fs=SAMPLE_RATE, window="hann", nperseg=16384,
        noverlap=8192, detrend="constant", scaling="density"
    )

    fig, ax = plt.subplots(figsize=(10, 5))
    ax.semilogy(frequencies[1:], np.sqrt(raw_psd[1:]), label="Original")
    ax.semilogy(frequencies[1:], np.sqrt(current_psd[1:]), label="20-300 Hz")
    ax.semilogy(frequencies[1:], np.sqrt(alternative_psd[1:]), label="35-250 Hz")

    ax.set_xlim(10, 400)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel(r"ASD (strain/$\sqrt{\mathrm{Hz}}$)")
    ax.set_title(f"{detector}: ASD for both filter bands")
    ax.grid(True, which="both", alpha=0.3)
    ax.legend()

    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_band_asd_comparison.png", dpi=200)
    plt.close(fig)


def main():
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)
    summary_rows = []

    print("GW150914 filter-band comparison")
    print("Current band: 20-300 Hz")
    print("Alternative band: 35-250 Hz")
    print(f"Butterworth design order: {FILTER_ORDER}")
    print("Both bands use the same raw data and event-time window.")
    print("These are comparison trials; no final band is approved yet.")
    print("SciPy forward-backward filter default padding: 27 samples (about 6.59 ms).")
    print("This padding length does not guarantee that every edge transient ends after 6.59 ms.\n")

    for detector, file_info in FILES.items():
        raw, sample_rate, gps_start = load_strain(detector, file_info)
        centered = raw - np.mean(raw)

        current_filtered = butterworth_bandpass(
            centered, sample_rate, CURRENT_BAND[0], CURRENT_BAND[1], FILTER_ORDER
        )
        alternative_filtered = butterworth_bandpass(
            centered, sample_rate, ALTERNATIVE_BAND[0], ALTERNATIVE_BAND[1], FILTER_ORDER
        )

        make_event_plot(detector, raw, current_filtered, alternative_filtered)
        make_psd_plot(detector, centered, current_filtered, alternative_filtered)
        make_edge_plot(detector, centered, current_filtered, alternative_filtered)

        summary_rows.append({
            "detector": detector,
            "current_band_hz": "20-300",
            "alternative_band_hz": "35-250",
            "design_order": FILTER_ORDER,
            "raw_std_strain": float(np.std(centered)),
            "current_band_std_strain": float(np.std(current_filtered)),
            "alternative_band_std_strain": float(np.std(alternative_filtered)),
            "gps_start": gps_start,
            "sample_rate_hz": sample_rate,
            "event_gps_reference": EVENT_GPS,
            "filter_method": "sosfiltfilt (forward-backward)",
            "default_padlen_samples": 27,
            "default_pad_duration_s": 27 / SAMPLE_RATE,
            "edge_note": "Pad length sets the initial extension; it is not a guarantee that all edge transients end after 27 samples. Edge plots are provided for inspection.",
        })

        print(f"{detector}: checksum and metadata passed; both bands processed.")

    summary_file = RESULTS_FOLDER / "filter_band_summary.csv"
    with open(summary_file, "w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=summary_rows[0].keys())
        writer.writeheader()
        writer.writerows(summary_rows)

    print("\nFilter-band comparison finished.")
    print(f"Results saved in: {RESULTS_FOLDER}")
    print("Original HDF5 files and existing processed files were not changed.")


if __name__ == "__main__":
    main()

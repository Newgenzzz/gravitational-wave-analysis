"""Apply an initial Butterworth band-pass filter to the verified GW150914 data.

This script reads the original H1 and L1 HDF5 files, checks their checksums
and basic metadata, filters copies of the strain arrays, and saves plots and
processed NPZ files. The original HDF5 files are never changed.

The 20-300 Hz passband is an initial candidate because it covers the
approximate 35-250 Hz GW150914 chirp range. It is not a claim that all noise
inside that band has been removed. In particular, narrow instrumental lines
inside the passband can remain.
"""

from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path

import h5py
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import welch

from src.signal_filtering import butterworth_bandpass


# Input files and their published reference checksums.
DATA_FOLDER = Path("data/raw")
PROCESSED_FOLDER = Path("data/processed")
RESULTS_FOLDER = Path("results/filtering_trial")

FILES = {
    "H1": {
        "filename": "H-H1_LOSC_4_V2-1126259446-32.hdf5",
        "md5": "50441a42c13fc1f14e5c4ea5527f1515",
    },
    "L1": {
        "filename": "L-L1_LOSC_4_V2-1126259446-32.hdf5",
        "md5": "361ae6a040a9fef7897b1e0124d5b0a1",
    },
}

SAMPLE_RATE_EXPECTED = 4096.0
SAMPLES_EXPECTED = 131072
GPS_START_EXPECTED = 1126259446.0
EVENT_GPS_REFERENCE = 1126259462.44  # approximate peak reference from GWOSC tutorial

# Initial trial settings. Review them against the numerical noise table
# and the team decision before calling them final.
LOWCUT_HZ = 20.0
HIGHCUT_HZ = 300.0
FILTER_ORDER = 4

# Use the same Welch settings for raw and filtered PSD comparisons.
NPERSEG = 16384
NOVERLAP = 8192


def calculate_md5(file_path: Path) -> str:
    """Calculate a file's MD5 checksum in small blocks."""
    checksum = hashlib.md5()
    with file_path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            checksum.update(block)
    return checksum.hexdigest()


def load_detector_data(detector: str, file_info: dict) -> dict:
    """Check one HDF5 file and return its strain and metadata."""
    file_path = DATA_FOLDER / file_info["filename"]
    if not file_path.is_file():
        raise FileNotFoundError(f"Missing input file: {file_path}")

    actual_md5 = calculate_md5(file_path)
    if actual_md5 != file_info["md5"]:
        raise ValueError(
            f"{detector} checksum failed. Expected {file_info['md5']}, "
            f"but found {actual_md5}. Do not filter this file."
        )

    with h5py.File(file_path, "r") as hdf:
        if "strain/Strain" not in hdf:
            raise KeyError(f"{detector}: strain/Strain was not found.")

        strain_dataset = hdf["strain/Strain"]
        strain = np.asarray(strain_dataset[...], dtype=float).squeeze()
        gps_start = float(strain_dataset.attrs["Xstart"])
        sample_spacing = float(strain_dataset.attrs["Xspacing"])
        sample_rate = 1.0 / sample_spacing

        if strain.ndim != 1 or strain.size != SAMPLES_EXPECTED:
            raise ValueError(f"{detector}: unexpected strain shape {strain.shape}.")
        if not np.isclose(sample_rate, SAMPLE_RATE_EXPECTED, rtol=0, atol=1e-6):
            raise ValueError(f"{detector}: unexpected sample rate {sample_rate} Hz.")
        if gps_start != GPS_START_EXPECTED:
            raise ValueError(f"{detector}: unexpected GPS start {gps_start}.")
        if not np.all(np.isfinite(strain)):
            raise ValueError(f"{detector}: strain contains NaN or infinite values.")

        # Check the key data-quality bits: DATA, CBC_CAT1 and CBC_CAT2.
        dq_path = "quality/simple/DQmask"
        if dq_path not in hdf:
            raise KeyError(f"{detector}: {dq_path} is missing.")
        dq_mask = np.asarray(hdf[dq_path][...], dtype=np.uint32)
        for bit_number, flag_name in enumerate(("DATA", "CBC_CAT1", "CBC_CAT2")):
            passed = (dq_mask & (1 << bit_number)) != 0
            if not np.all(passed):
                raise ValueError(
                    f"{detector}: {flag_name} did not pass for every second. "
                    "Review the valid intervals before filtering."
                )

        # Report the injection information. A false NO_CW_HW_INJ bit is a
        # metadata caveat; it does not mean the HDF5 file is corrupt.
        injection_note = "Injection mask not available."
        inj_path = "quality/injections/Injmask"
        if inj_path in hdf:
            inj_mask = np.asarray(hdf[inj_path][...], dtype=np.uint32)
            no_cw_injection = (inj_mask & (1 << 3)) != 0
            if np.all(no_cw_injection):
                injection_note = "NO_CW_HW_INJ passed for all seconds."
            else:
                seconds_not_passed = int(np.count_nonzero(~no_cw_injection))
                injection_note = (
                    "NO_CW_HW_INJ did not pass for "
                    f"{seconds_not_passed}/{len(inj_mask)} seconds; retain this "
                    "as a documented caveat for interpretation."
                )

    print(f"{detector}: checksum and basic metadata passed.")
    print(f"  Sample rate: {sample_rate:.0f} Hz; samples: {strain.size:,}")
    print(f"  Mean strain: {np.mean(strain):.6e}")
    print(f"  Standard deviation: {np.std(strain):.6e}")
    print(f"  Injection note: {injection_note}")

    return {
        "strain": strain,
        "gps_start": gps_start,
        "sample_rate": sample_rate,
        "filename": file_info["filename"],
        "md5": actual_md5,
        "injection_note": injection_note,
    }


def make_filter_plots(detector: str, raw_strain: np.ndarray,
                      filtered_strain: np.ndarray, sample_rate: float,
                      gps_start: float) -> None:
    """Save event-window and PSD plots for one detector."""
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    time_from_event = (
        np.arange(raw_strain.size) / sample_rate
        + gps_start - EVENT_GPS_REFERENCE
    )
    event_window = (time_from_event >= -0.5) & (time_from_event <= 0.5)

    fig, axes = plt.subplots(2, 1, figsize=(10, 6), sharex=True)
    axes[0].plot(time_from_event[event_window], raw_strain[event_window], linewidth=0.8)
    axes[0].set_title(f"{detector}: raw strain around GW150914")
    axes[0].set_ylabel("Strain")
    axes[0].grid(True, alpha=0.3)

    axes[1].plot(time_from_event[event_window], filtered_strain[event_window], linewidth=0.8)
    axes[1].set_title(f"{detector}: filtered strain around GW150914")
    axes[1].set_ylabel("Strain")
    axes[1].set_xlabel("Time relative to approximate event peak (s)")
    axes[1].grid(True, alpha=0.3)
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_event_before_after.png", dpi=200)
    plt.close(fig)

    frequencies, raw_psd = welch(
        raw_strain, fs=sample_rate, window="hann", nperseg=NPERSEG,
        noverlap=NOVERLAP, detrend="constant", scaling="density",
    )
    _, filtered_psd = welch(
        filtered_strain, fs=sample_rate, window="hann", nperseg=NPERSEG,
        noverlap=NOVERLAP, detrend="constant", scaling="density",
    )

    fig, ax = plt.subplots(figsize=(10, 5.5))
    ax.semilogy(frequencies[1:], np.sqrt(raw_psd[1:]), label="Raw", linewidth=0.9)
    ax.semilogy(frequencies[1:], np.sqrt(filtered_psd[1:]), label="Filtered", linewidth=0.9)
    ax.set_xlim(10, 600)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel(r"Amplitude spectral density (strain/$\sqrt{\mathrm{Hz}}$)")
    ax.set_title(f"{detector}: ASD before and after filtering")
    ax.grid(True, which="both", alpha=0.25)
    ax.legend()
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_asd_before_after.png", dpi=200)
    plt.close(fig)


def main() -> None:
    PROCESSED_FOLDER.mkdir(parents=True, exist_ok=True)
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    print("GW150914 real-data filtering trial")
    print(f"Filter: Butterworth band-pass, design order {FILTER_ORDER}")
    print(f"Passband: {LOWCUT_HZ:.1f}-{HIGHCUT_HZ:.1f} Hz")
    print("These are trial settings; review the peak table and team settings before final approval.\n")

    summary_rows = []
    metadata = {
        "event": "GW150914",
        "event_gps_reference_approx": EVENT_GPS_REFERENCE,
        "filter_type": "Butterworth band-pass, forward-backward (sosfiltfilt)",
        "design_order": FILTER_ORDER,
        "lowcut_hz": LOWCUT_HZ,
        "highcut_hz": HIGHCUT_HZ,
        "sample_rate_hz": SAMPLE_RATE_EXPECTED,
        "welch_nperseg": NPERSEG,
        "welch_noverlap": NOVERLAP,
        "note": (
            "Initial real-data filtering trial, not a final team-approved choice. "
            "Narrow lines inside the passband may remain."
        ),
        "detectors": {},
    }

    for detector, file_info in FILES.items():
        data = load_detector_data(detector, file_info)
        raw_strain = data["strain"]

        # Remove the constant mean before filtering. This is especially useful
        # for L1, whose stored segment has a noticeable DC offset. The DC term
        # is outside the chosen band-pass region.
        centered_strain = raw_strain - np.mean(raw_strain)

        filtered_strain = butterworth_bandpass(
            centered_strain,
            sample_rate_hz=data["sample_rate"],
            lowcut_hz=LOWCUT_HZ,
            highcut_hz=HIGHCUT_HZ,
            order=FILTER_ORDER,
        )

        output_file = PROCESSED_FOLDER / (
            f"{detector}_filtered_{int(LOWCUT_HZ)}-{int(HIGHCUT_HZ)}Hz_order{FILTER_ORDER}.npz"
        )
        np.savez_compressed(
            output_file,
            detector=np.asarray(detector),
            strain_filtered=filtered_strain,
            sample_rate_hz=np.asarray(data["sample_rate"]),
            gps_start=np.asarray(data["gps_start"]),
            event_gps_reference_approx=np.asarray(EVENT_GPS_REFERENCE),
            filter_type=np.asarray("Butterworth band-pass, forward-backward (sosfiltfilt)"),
            filter_order=np.asarray(FILTER_ORDER),
            lowcut_hz=np.asarray(LOWCUT_HZ),
            highcut_hz=np.asarray(HIGHCUT_HZ),
            input_filename=np.asarray(data["filename"]),
            input_md5=np.asarray(data["md5"]),
            mean_removed_before_filter=np.asarray(True),
        )

        make_filter_plots(
            detector, raw_strain, filtered_strain,
            data["sample_rate"], data["gps_start"],
        )

        row = {
            "detector": detector,
            "input_file": data["filename"],
            "input_md5": data["md5"],
            "filter_order": FILTER_ORDER,
            "lowcut_hz": LOWCUT_HZ,
            "highcut_hz": HIGHCUT_HZ,
            "raw_mean_strain": float(np.mean(raw_strain)),
            "raw_std_strain": float(np.std(raw_strain)),
            "filtered_mean_strain": float(np.mean(filtered_strain)),
            "filtered_std_strain": float(np.std(filtered_strain)),
            "output_file": str(output_file),
            "injection_note": data["injection_note"],
        }
        summary_rows.append(row)
        metadata["detectors"][detector] = {
            "input_file": data["filename"],
            "input_md5": data["md5"],
            "output_file": str(output_file),
            "injection_note": data["injection_note"],
        }

        print(f"{detector}: filtered output saved to {output_file}")

    summary_path = RESULTS_FOLDER / "filtering_summary.csv"
    with summary_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=list(summary_rows[0].keys()))
        writer.writeheader()
        writer.writerows(summary_rows)

    metadata_path = RESULTS_FOLDER / "filter_parameters.json"
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print("\nFiltering trial finished.")
    print(f"Plots and summary: {RESULTS_FOLDER}")
    print(f"Processed data: {PROCESSED_FOLDER}")
    print("Original HDF5 files were not modified.")
    print("Review the results and get team agreement before sharing as final outputs.")


if __name__ == "__main__":
    main()

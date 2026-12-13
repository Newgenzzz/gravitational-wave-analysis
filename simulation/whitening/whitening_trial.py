"""Compare raw band-pass filtering with whitening followed by band-pass filtering.

This is an exploratory comparison for GW150914. It reads the verified H1/L1
HDF5 files but does not change them or overwrite the existing filtered files.
The whitened series is not calibrated strain, so it is saved only as a figure
for inspection and is not used as the team's filtered-strain handoff.
"""

from pathlib import Path
import hashlib

import h5py
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import welch

from src.signal_filtering import butterworth_bandpass


DATA_FOLDER = Path("data/raw")
RESULTS_FOLDER = Path("results/whitening_trial")

SAMPLE_RATE = 4096.0
GPS_START = 1126259446.0
EVENT_GPS = 1126259462.422  # reference time used in the GWOSC tutorial
LOWCUT = 20.0
HIGHCUT = 300.0
FILTER_ORDER = 4

NPERSEG = 16384
NOVERLAP = 8192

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


def file_md5(path):
    """Calculate the MD5 checksum in small blocks."""
    digest = hashlib.md5()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_strain(detector, file_info):
    """Read one verified detector strain series."""
    path = DATA_FOLDER / file_info["name"]
    if not path.is_file():
        raise FileNotFoundError(f"Missing data file: {path}")

    actual_md5 = file_md5(path)
    if actual_md5 != file_info["md5"]:
        raise ValueError(f"{detector} MD5 check failed. Stop before processing.")

    with h5py.File(path, "r") as hdf:
        strain_data = hdf["strain/Strain"]
        strain = np.asarray(strain_data[...], dtype=float).squeeze()
        gps_start = float(strain_data.attrs["Xstart"])
        sample_rate = 1.0 / float(strain_data.attrs["Xspacing"])

    if strain.ndim != 1 or strain.size != 131072:
        raise ValueError(f"{detector}: unexpected strain shape {strain.shape}")
    if not np.isclose(sample_rate, SAMPLE_RATE):
        raise ValueError(f"{detector}: unexpected sample rate {sample_rate}")
    if gps_start != GPS_START or not np.all(np.isfinite(strain)):
        raise ValueError(f"{detector}: GPS or finite-value check failed")

    return strain, sample_rate


def whiten_signal(strain, sample_rate):
    """Whiten using a Welch PSD estimate, following the GWOSC tutorial method."""
    centered = strain - np.mean(strain)

    psd_freqs, psd = welch(
        centered,
        fs=sample_rate,
        window="hann",
        nperseg=NPERSEG,
        noverlap=NOVERLAP,
        detrend="constant",
        scaling="density",
        average="mean",
    )

    dt = 1.0 / sample_rate
    fft_freqs = np.fft.rfftfreq(centered.size, d=dt)
    fft_values = np.fft.rfft(centered)

    # Interpolate the PSD onto the FFT frequency bins.
    psd_on_fft_grid = np.interp(fft_freqs, psd_freqs, psd)
    psd_on_fft_grid = np.maximum(psd_on_fft_grid, np.finfo(float).tiny)

    # Divide by the estimated noise amplitude spectrum.
    whitened_fft = fft_values / np.sqrt(psd_on_fft_grid / dt / 2.0)
    whitened = np.fft.irfft(whitened_fft, n=centered.size)

    return whitened


def make_comparison_plot(detector, raw, raw_bandpassed, whitened_bandpassed):
    """Plot the three processing stages around the event."""
    relative_time = (
        np.arange(raw.size) / SAMPLE_RATE + GPS_START - EVENT_GPS
    )
    window = (relative_time >= -0.20) & (relative_time <= 0.05)

    fig, axes = plt.subplots(3, 1, figsize=(11, 8), sharex=True)

    axes[0].plot(relative_time[window], raw[window], linewidth=0.8)
    axes[0].set_title(f"{detector}: original strain")
    axes[0].set_ylabel("Strain")
    axes[0].grid(True, alpha=0.3)

    axes[1].plot(relative_time[window], raw_bandpassed[window], linewidth=0.8)
    axes[1].set_title(f"{detector}: band-pass only (20-300 Hz)")
    axes[1].set_ylabel("Strain")
    axes[1].grid(True, alpha=0.3)

    axes[2].plot(relative_time[window], whitened_bandpassed[window], linewidth=0.8)
    axes[2].set_title(f"{detector}: whitened, then band-pass (20-300 Hz)")
    axes[2].set_ylabel("Whitened units")
    axes[2].set_xlabel("Time relative to GW150914 reference (s)")
    axes[2].grid(True, alpha=0.3)

    fig.suptitle(f"{detector}: comparison of processing methods")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / f"{detector.lower()}_whitening_comparison.png", dpi=200)
    plt.close(fig)


def main():
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    print("GW150914 whitening comparison trial")
    print("Raw input files are checked against the expected MD5 values.")
    print(f"Welch PSD: {NPERSEG} samples, {NOVERLAP} samples overlap")
    print(f"Band-pass: {LOWCUT:.0f}-{HIGHCUT:.0f} Hz, design order {FILTER_ORDER}")
    print("Whitened output is for visual comparison, not calibrated strain.\n")

    for detector, file_info in FILES.items():
        raw, sample_rate = load_strain(detector, file_info)
        centered = raw - np.mean(raw)

        raw_bandpassed = butterworth_bandpass(
            centered,
            sample_rate_hz=sample_rate,
            lowcut_hz=LOWCUT,
            highcut_hz=HIGHCUT,
            order=FILTER_ORDER,
        )

        whitened = whiten_signal(raw, sample_rate)
        whitened_bandpassed = butterworth_bandpass(
            whitened,
            sample_rate_hz=sample_rate,
            lowcut_hz=LOWCUT,
            highcut_hz=HIGHCUT,
            order=FILTER_ORDER,
        )

        make_comparison_plot(detector, raw, raw_bandpassed, whitened_bandpassed)

        print(f"{detector}: verified and processed")
        print(f"  Raw standard deviation: {np.std(raw):.4e} strain")
        print(f"  Band-pass standard deviation: {np.std(raw_bandpassed):.4e} strain")
        print(
            "  Whitened + band-pass standard deviation: "
            f"{np.std(whitened_bandpassed):.4e} whitened units"
        )
        print(f"  Plot: {RESULTS_FOLDER / (detector.lower() + '_whitening_comparison.png')}\n")

    print("Comparison finished. No HDF5 or existing processed files were changed.")


if __name__ == "__main__":
    main()

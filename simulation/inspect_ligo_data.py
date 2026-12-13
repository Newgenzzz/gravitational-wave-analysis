from pathlib import Path
import hashlib

import h5py
import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import welch


DATA_FOLDER = Path("data/raw")
RESULTS_FOLDER = Path("results/ligo_data_inspection")

SAMPLE_RATE_EXPECTED = 4096
SAMPLES_EXPECTED = 131072
GPS_START_EXPECTED = 1126259446

# GWOSC event page gives the GPS event time to the nearest second.
# The official GWOSC tutorial uses 1126259462.422 s for the plotted peak.
EVENT_GPS_ROUNDED = 1126259462
EVENT_GPS_PEAK_APPROX = 1126259462.44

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


def file_md5(file_path):
    """Calculate the MD5 checksum without reading the whole file at once."""
    checksum = hashlib.md5()

    with file_path.open("rb") as file:
        while True:
            block = file.read(1024 * 1024)
            if not block:
                break
            checksum.update(block)

    return checksum.hexdigest()


def read_hdf5_text(value):
    """Convert common HDF5 string values to readable text."""
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")

    if isinstance(value, np.ndarray) and value.size == 1:
        return read_hdf5_text(value.item())

    return str(value)


def print_quality_flags(detector, hdf):
    """Print the main data-quality and injection flags for this file."""
    print("\nQuality information:")

    dq_path = "quality/simple/DQmask"
    if dq_path in hdf:
        dq_mask = np.asarray(hdf[dq_path][...], dtype=np.uint32)
        print(f"  DQmask entries (normally one per second): {len(dq_mask)}")
        print(f"  DQmask values/counts: {np.unique(dq_mask, return_counts=True)}")

        dq_flags = {
            "DATA available": 0,
            "CBC_CAT1 passed": 1,
            "CBC_CAT2 passed": 2,
        }
        for label, bit_number in dq_flags.items():
            passed = (dq_mask & (1 << bit_number)) != 0
            print(f"  {label}: {int(passed.sum())}/{len(dq_mask)} seconds")
    else:
        print(f"  WARNING: {dq_path} was not found.")

    inj_path = "quality/injections/Injmask"
    if inj_path in hdf:
        inj_mask = np.asarray(hdf[inj_path][...], dtype=np.uint32)
        print(f"  Injmask entries: {len(inj_mask)}")
        print(f"  Injmask values/counts: {np.unique(inj_mask, return_counts=True)}")

        # A set bit means the corresponding 'NO injection' flag is true.
        injection_flags = {
            "No CBC hardware injection": 0,
            "No burst hardware injection": 1,
            "No detector-characterisation hardware injection": 2,
            "No continuous-wave hardware injection": 3,
            "No stochastic hardware injection": 4,
        }
        for label, bit_number in injection_flags.items():
            passed = (inj_mask & (1 << bit_number)) != 0
            print(f"  {label}: {int(passed.sum())}/{len(inj_mask)} seconds")
    else:
        print(f"  WARNING: {inj_path} was not found.")


def inspect_one_file(detector, file_info):
    """Verify one HDF5 file and return its strain array and metadata."""
    file_path = DATA_FOLDER / file_info["name"]

    print("\n" + "=" * 64)
    print(f"Checking {detector}: {file_path}")
    print("=" * 64)

    if not file_path.is_file():
        raise FileNotFoundError(
            f"Missing {file_path}. Download the official H1/L1 files first."
        )

    actual_md5 = file_md5(file_path)
    print(f"MD5: {actual_md5}")
    if actual_md5 != file_info["md5"]:
        raise ValueError(
            f"{detector} checksum does not match the official GWOSC value. "
            "Do not analyse this file; download it again."
        )
    print("Checksum: OK")

    with h5py.File(file_path, "r") as hdf:
        print("Top-level HDF5 groups:", list(hdf.keys()))

        if "strain/Strain" not in hdf:
            raise KeyError("The expected dataset strain/Strain was not found.")

        strain_dataset = hdf["strain/Strain"]
        strain = np.asarray(strain_dataset[...], dtype=float).squeeze()

        if strain.ndim != 1:
            raise ValueError(f"Expected one-dimensional strain, got shape {strain.shape}.")

        gps_start = strain_dataset.attrs.get("Xstart")
        sample_spacing = strain_dataset.attrs.get("Xspacing")

        if gps_start is None or sample_spacing is None:
            raise KeyError("Xstart or Xspacing is missing from strain/Strain attributes.")

        gps_start = float(gps_start)
        sample_spacing = float(sample_spacing)
        sample_rate = 1.0 / sample_spacing

        print(f"Detector: {detector}")
        print(f"GPS start: {gps_start:.6f}")
        print(f"Sample spacing: {sample_spacing:.12g} s")
        print(f"Sample rate: {sample_rate:.6f} Hz")
        print(f"Number of samples: {strain.size:,}")
        print(f"Duration from N/fs: {strain.size / sample_rate:.6f} s")
        print(f"Finite samples: {int(np.isfinite(strain).sum()):,}/{strain.size:,}")
        print(f"Minimum strain: {np.nanmin(strain):.6e}")
        print(f"Maximum strain: {np.nanmax(strain):.6e}")
        print(f"Mean strain: {np.nanmean(strain):.6e}")
        print(f"Standard deviation: {np.nanstd(strain):.6e}")

        if "meta/Detector" in hdf:
            print("HDF5 detector metadata:", read_hdf5_text(hdf["meta/Detector"][()]))
        if "meta/GPSstart" in hdf:
            print("HDF5 metadata GPS start:", float(hdf["meta/GPSstart"][()]))

        print_quality_flags(detector, hdf)

    if gps_start != GPS_START_EXPECTED:
        raise ValueError(f"Unexpected GPS start for {detector}: {gps_start}")
    if not np.isclose(sample_rate, SAMPLE_RATE_EXPECTED, rtol=0, atol=1e-6):
        raise ValueError(f"Unexpected sample rate for {detector}: {sample_rate}")
    if strain.size != SAMPLES_EXPECTED:
        raise ValueError(f"Unexpected number of samples for {detector}: {strain.size}")
    if not np.all(np.isfinite(strain)):
        raise ValueError(
            f"{detector} contains NaN or infinite strain values. Review the quality "
            "flags and valid segments before filtering."
        )

    return strain, gps_start, sample_rate


def make_raw_plots(data):
    """Save raw time-series and ASD figures without filtering the data."""
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    sample_rate = data["H1"]["sample_rate"]
    gps_start = data["H1"]["gps_start"]
    number_of_samples = len(data["H1"]["strain"])

    time_since_start = np.arange(number_of_samples) / sample_rate
    time_from_event = gps_start + time_since_start - EVENT_GPS_PEAK_APPROX

    # Full 32-second overview.
    fig, axes = plt.subplots(2, 1, figsize=(11, 7), sharex=True)
    for ax, detector in zip(axes, ("H1", "L1")):
        ax.plot(time_since_start, data[detector]["strain"], linewidth=0.6)
        ax.set_ylabel("Strain")
        ax.set_title(f"{detector} raw strain — 32-second recording")
        ax.grid(True, alpha=0.25)
    axes[-1].set_xlabel("Time since file start (s)")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "raw_strain_full_32s.png", dpi=200)
    plt.close(fig)

    # Short view around the approximate merger peak.
    event_mask = (time_from_event >= -0.5) & (time_from_event <= 0.5)
    fig, axes = plt.subplots(2, 1, figsize=(11, 7), sharex=True)
    for ax, detector in zip(axes, ("H1", "L1")):
        ax.plot(time_from_event[event_mask], data[detector]["strain"][event_mask], linewidth=0.7)
        ax.set_ylabel("Strain")
        ax.set_title(f"{detector} raw strain — around GW150914")
        ax.grid(True, alpha=0.25)
    axes[-1].set_xlabel("Time relative to approximate event peak (s)")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "raw_strain_event_window.png", dpi=200)
    plt.close(fig)

    # Welch PSD from the complete 32-second record; plot ASD for readability.
    fig, ax = plt.subplots(figsize=(10, 5.5))
    for detector in ("H1", "L1"):
        frequencies, psd = welch(
            data[detector]["strain"],
            fs=sample_rate,
            window="hann",
            nperseg=4096,
            noverlap=2048,
            detrend="constant",
            scaling="density",
        )
        ax.loglog(frequencies[1:], np.sqrt(psd[1:]), label=detector)

    ax.set_xlim(10, sample_rate / 2)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel(r"Amplitude spectral density (strain/$\sqrt{\mathrm{Hz}}$)")
    ax.set_title("Raw H1 and L1 amplitude spectral density")
    ax.grid(True, which="both", alpha=0.25)
    ax.legend()
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "raw_asd_h1_l1.png", dpi=200)
    plt.close(fig)


def main():
    print("GW150914 official H1/L1 pre-analysis")
    print("Expected data: LOSC_4_V2, 4096 Hz, 32 seconds, HDF5")
    print(f"Rounded event GPS time: {EVENT_GPS_ROUNDED}")
    print(f"Approximate peak reference used for the event plot: {EVENT_GPS_PEAK_APPROX}")
    print("No filtering is performed by this script.\n")

    data = {}
    for detector, file_info in FILES.items():
        strain, gps_start, sample_rate = inspect_one_file(detector, file_info)
        data[detector] = {
            "strain": strain,
            "gps_start": gps_start,
            "sample_rate": sample_rate,
        }

    if data["H1"]["gps_start"] != data["L1"]["gps_start"]:
        raise ValueError("H1 and L1 GPS start times differ; investigate before comparing them.")
    if data["H1"]["sample_rate"] != data["L1"]["sample_rate"]:
        raise ValueError("H1 and L1 sample rates differ; investigate before comparing them.")
    if len(data["H1"]["strain"]) != len(data["L1"]["strain"]):
        raise ValueError("H1 and L1 have different sample counts; investigate before comparing them.")

    make_raw_plots(data)

    event_offset_s = EVENT_GPS_PEAK_APPROX - GPS_START_EXPECTED
    event_sample = event_offset_s * SAMPLE_RATE_EXPECTED

    print("\nBasic checks passed for both official files.")
    print(f"Approximate event offset in the file: {event_offset_s:.3f} seconds")
    print(f"Approximate event sample position: {event_sample:.3f} (nearest sample {round(event_sample)})")
    print(f"Raw plots saved in: {RESULTS_FOLDER}")
    print("Review the printed quality and injection masks before final scientific analysis.")
    print("The files have not been filtered or changed.")


if __name__ == "__main__":
    main()

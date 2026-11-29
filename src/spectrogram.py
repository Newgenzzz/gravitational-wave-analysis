from pathlib import Path
import numpy as np
import h5py
from scipy import signal
import matplotlib.pyplot as plt

FS_DEFAULT = 4096.0
EVENT_GPS = 1126259462.0
RECORD_START_GPS = 1126259446.0


def bandpass_filter(
    strain: np.ndarray,
    fs: float = FS_DEFAULT,
    lowcut: float = 35.0,
    highcut: float = 350.0,
    order: int = 4,
) -> np.ndarray:
    """Apply zero-phase Butterworth bandpass filter to detector strain."""
    if fs <= 0:
        raise ValueError("Sampling rate fs must be positive.")
    nyq = 0.5 * fs
    if not (0 < lowcut < highcut < nyq):
        raise ValueError("Cutoff frequencies must satisfy 0 < lowcut < highcut < fs/2.")
    sos = signal.butter(order, [lowcut / nyq, highcut / nyq], btype="bandpass", output="sos")
    return signal.sosfiltfilt(sos, strain)


def compute_spectrogram(
    strain: np.ndarray,
    fs: float = FS_DEFAULT,
    nperseg: int = 512,
    overlap_ratio: float = 0.875,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Compute the Short-Time Fourier Transform (STFT) power spectrogram."""
    if strain.ndim != 1 or len(strain) == 0:
        raise ValueError("Input strain must be a non-empty 1D array.")
    if fs <= 0:
        raise ValueError("Sampling rate fs must be positive.")
    if nperseg <= 0 or nperseg > len(strain):
        raise ValueError("nperseg must be between 1 and len(strain).")
    if not (0.0 <= overlap_ratio < 1.0):
        raise ValueError("overlap_ratio must be in [0, 1).")

    noverlap = int(nperseg * overlap_ratio)
    f, t, Sxx = signal.spectrogram(
        strain,
        fs=fs,
        window="hann",
        nperseg=nperseg,
        noverlap=noverlap,
        scaling="density",
        mode="psd",
    )
    return f, t, Sxx


def load_detector_data(
    detector: str,
    raw_dir: Path = Path("data/raw"),
    processed_dir: Path = Path("data/processed"),
) -> tuple[np.ndarray, float, float, str]:
    """Load processed strain (.npz) if available, else raw GWOSC HDF5."""
    proc_npz = processed_dir / f"{detector}_filtered.npz"
    if proc_npz.exists():
        data = np.load(proc_npz)
        return (
            data["strain"],
            float(data.get("fs", FS_DEFAULT)),
            float(data.get("gps_start", RECORD_START_GPS)),
            f"{detector} (Processed team data, 35–350 Hz bandpass)",
        )

    hdf5_matches = sorted(raw_dir.glob(f"*{detector}*1126259446-32.hdf5"))
    if hdf5_matches:
        with h5py.File(hdf5_matches[0], "r") as hf:
            raw_strain = np.asarray(hf["strain/Strain"][:], dtype=np.float64)
            dt = float(hf["strain/Strain"].attrs.get("Xspacing", 1.0 / FS_DEFAULT))
            gps_start = float(hf["strain/Strain"].attrs.get("Xstart", RECORD_START_GPS))
            fs = 1.0 / dt
        filtered = bandpass_filter(raw_strain, fs=fs)
        return (
            filtered,
            fs,
            gps_start,
            f"{detector} (GWOSC V2, 4th-order Butterworth 35–350 Hz)",
        )

    raise FileNotFoundError(f"No data found for detector {detector} in {raw_dir} or {processed_dir}.")


def plot_window_comparison(
    nperseg: int,
    output_path: Path,
    zoom_half_window: float = 0.45,
    freq_limits: tuple[float, float] = (30.0, 320.0),
) -> None:
    """Generate a 2-panel (H1 & L1) frequency-normalized spectrogram around GW150914."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig, axes = plt.subplots(1, 2, figsize=(13, 5), sharey=True, constrained_layout=True)

    window_ms = (nperseg / FS_DEFAULT) * 1000.0
    df_hz = FS_DEFAULT / nperseg

    for ax, det in zip(axes, ["H1", "L1"]):
        strain, fs, gps_start, label = load_detector_data(det)
        f, t, Sxx = compute_spectrogram(strain, fs=fs, nperseg=nperseg, overlap_ratio=0.90)

        t_rel = (gps_start + t) - EVENT_GPS
        # Use a 4-second local background around the event to suppress stationary noise lines
        bg_mask = (t_rel >= -2.5) & (t_rel <= 2.5)
        time_mask = (t_rel >= -zoom_half_window) & (t_rel <= zoom_half_window)
        freq_mask = (f >= freq_limits[0]) & (f <= freq_limits[1])

        bg_median = np.median(Sxx[np.ix_(freq_mask, bg_mask)], axis=1, keepdims=True)
        Sxx_sub = Sxx[np.ix_(freq_mask, time_mask)]
        norm_power_db = 10.0 * np.log10(Sxx_sub / (bg_median + 1e-60) + 1e-30)

        mesh = ax.pcolormesh(
            t_rel[time_mask],
            f[freq_mask],
            norm_power_db,
            shading="gouraud",
            cmap="inferno",
            vmin=0.0,
            vmax=14.0,
        )
        ax.axvline(0.0, color="cyan", linestyle="--", linewidth=1.1, alpha=0.85, label="GPS 1126259462")
        ax.set_title(label, fontsize=11)
        ax.set_xlabel("Time relative to GPS 1126259462 (s)", fontsize=10)
        ax.legend(loc="upper left", fontsize=8.5)

    axes[0].set_ylabel("Frequency (Hz)", fontsize=10)
    cbar = fig.colorbar(mesh, ax=axes, label="Normalized Excess Power above Spectral Background (dB)")
    cbar.ax.tick_params(labelsize=9)

    fig.suptitle(
        f"GW150914 Time-Frequency Spectrogram — Window: {nperseg} samples "
        f"({window_ms:.1f} ms, Δf = {df_hz:.1f} Hz)",
        fontsize=12,
        fontweight="bold",
    )
    fig.savefig(output_path, dpi=300)
    plt.close(fig)


def main() -> None:
    """Produce two spectrograms with short and long analysis windows."""
    plot_window_comparison(
        nperseg=256,
        output_path=Path("results/figures/spectrogram_gw150914_short_win256.png"),
    )
    plot_window_comparison(
        nperseg=1024,
        output_path=Path("results/figures/spectrogram_gw150914_long_win1024.png"),
    )
    print("Saved spectrograms to results/figures/.")


if __name__ == "__main__":
    main()
from pathlib import Path
import numpy as np
from scipy import signal
import matplotlib.pyplot as plt

from src.config import load_config
from src.load_data import load_detector
from src.signal_filtering import butterworth_bandpass

DETECTOR_FILENAMES = {
    "H1": "H-H1_LOSC_4_V2-1126259446-32.hdf5",
    "L1": "L-L1_LOSC_4_V2-1126259446-32.hdf5",
}


def compute_spectrogram(
    strain: np.ndarray,
    fs: float = 4096.0,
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


def normalize_spectrogram_background(
    Sxx: np.ndarray,
    t_rel: np.ndarray,
    fs: float,
    nperseg: int,
    background_buffer_s: float = 1.5,
    edge_trim_s: float = 1.0,
) -> tuple[np.ndarray, np.ndarray]:
    """Normalize STFT power per frequency bin against an event-free background median.

    Excludes the event region [-background_buffer_s, +background_buffer_s] and
    boundary filter transients within edge_trim_s of the record edges, accounting
    for the full STFT window half-width (0.5 * nperseg / fs) so no background STFT
    window overlaps the excluded event region or trimmed edges.
    """
    if Sxx.ndim != 2 or t_rel.ndim != 1 or Sxx.shape[1] != len(t_rel):
        raise ValueError("Sxx must be 2D with columns matching len(t_rel).")
    if fs <= 0 or nperseg <= 0:
        raise ValueError("fs and nperseg must be positive.")
    if background_buffer_s < 0 or edge_trim_s < 0:
        raise ValueError("background_buffer_s and edge_trim_s must be non-negative.")

    half_win_s = 0.5 * (nperseg / fs)
    window_start = t_rel - half_win_s
    window_end = t_rel + half_win_s

    t_record_start = float(t_rel[0]) - half_win_s
    t_record_end = float(t_rel[-1]) + half_win_s

    non_overlapping_event = (window_end < -background_buffer_s) | (window_start > background_buffer_s)
    within_trimmed_bounds = (window_start >= t_record_start + edge_trim_s) & (
        window_end <= t_record_end - edge_trim_s
    )
    bg_mask = non_overlapping_event & within_trimmed_bounds

    if not np.any(bg_mask):
        raise ValueError("No valid background STFT windows remain after applying buffer and edge trim.")

    bg_median = np.median(Sxx[:, bg_mask], axis=1, keepdims=True)
    norm_power_db = 10.0 * np.log10(Sxx / (bg_median + 1e-60) + 1e-30)
    return norm_power_db, bg_mask


def prepare_filtered_strain(
    detector: str,
    cfg: dict,
) -> tuple[np.ndarray, float, float, str]:
    """Load raw strain via Geoscience's loader and filter via CE2's bandpass filter."""
    raw_dir = Path(cfg["paths"]["raw"])
    file_path = raw_dir / DETECTOR_FILENAMES[detector]

    time, raw_strain, fs = load_detector(file_path)
    gps_start = float(time[0])

    low_hz = float(cfg["filter"]["low_hz"])
    high_hz = float(cfg["filter"]["high_hz"])
    order = int(cfg["filter"]["order"])
    filtered = butterworth_bandpass(
        raw_strain,
        sample_rate_hz=fs,
        lowcut_hz=low_hz,
        highcut_hz=high_hz,
        order=order,
    )

    label = f"{detector} (GWOSC V2, {order}th-order Butterworth {low_hz:.0f}–{high_hz:.0f} Hz)"
    return filtered, fs, gps_start, label


def plot_window_comparison(
    nperseg: int,
    output_path: Path,
    cfg: dict,
    zoom_half_window: float = 0.45,
    freq_limits: tuple[float, float] = (30.0, 320.0),
) -> None:
    """Generate a 2-panel (H1 & L1) frequency-normalized spectrogram around GW150914."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    detectors = cfg["event"]["detectors"]
    event_gps = float(cfg["event"]["gps_time"])
    fs_cfg = float(cfg["data"]["sample_rate"])
    bg_buffer_s = float(cfg["analysis"]["background_buffer_seconds"])
    edge_trim_s = float(cfg["analysis"]["edge_trim_seconds"])

    fig, axes = plt.subplots(1, len(detectors), figsize=(13, 5), sharey=True, constrained_layout=True)

    window_ms = (nperseg / fs_cfg) * 1000.0
    df_hz = fs_cfg / nperseg

    for ax, det in zip(axes, detectors):
        strain, fs, gps_start, label = prepare_filtered_strain(det, cfg)
        f, t, Sxx = compute_spectrogram(strain, fs=fs, nperseg=nperseg, overlap_ratio=0.90)

        t_rel = (gps_start + t) - event_gps
        norm_power_db_full, _ = normalize_spectrogram_background(
            Sxx,
            t_rel=t_rel,
            fs=fs,
            nperseg=nperseg,
            background_buffer_s=bg_buffer_s,
            edge_trim_s=edge_trim_s,
        )

        time_mask = (t_rel >= -zoom_half_window) & (t_rel <= zoom_half_window)
        freq_mask = (f >= freq_limits[0]) & (f <= freq_limits[1])
        norm_power_db = norm_power_db_full[np.ix_(freq_mask, time_mask)]

        mesh = ax.pcolormesh(
            t_rel[time_mask],
            f[freq_mask],
            norm_power_db,
            shading="gouraud",
            cmap="inferno",
            vmin=0.0,
            vmax=14.0,
        )
        ax.axvline(0.0, color="cyan", linestyle="--", linewidth=1.1, alpha=0.85, label=f"GPS {event_gps:.3f}")
        ax.set_title(label, fontsize=11)
        ax.set_xlabel(f"Time relative to GPS {event_gps:.3f} (s)", fontsize=10)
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
    """Produce short-window and long-window spectrograms from upstream pipeline outputs."""
    cfg = load_config()
    figures_dir = Path(cfg["paths"]["figures"])
    plot_window_comparison(
        nperseg=256,
        output_path=figures_dir / "spectrogram_gw150914_short_win256.png",
        cfg=cfg,
    )
    plot_window_comparison(
        nperseg=1024,
        output_path=figures_dir / "spectrogram_gw150914_long_win1024.png",
        cfg=cfg,
    )
    print(f"Saved spectrograms to {figures_dir}/.")


if __name__ == "__main__":
    main()
import os
import h5py
import numpy as np
import pandas as pd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy import stats
from scipy.interpolate import interp1d
from src.signal_filtering import butterworth_bandpass, estimate_psd


def shift_signals(h1: np.ndarray, l1: np.ndarray, lag_s: float, fs: int) -> tuple[np.ndarray, np.ndarray]:
    """
    Shift H1 and L1 signals relative to each other by a given delay lag_s (in seconds)
    and trim non-overlapping edges so both arrays keep the exact same length.
    """
    lag = int(round(lag_s * fs))
    if lag > 0:
        return h1[:-lag], l1[lag:]
    elif lag < 0:
        return h1[-lag:], l1[:lag]
    return h1.copy(), l1.copy()


def window_correlation(h1_win: np.ndarray, l1_win: np.ndarray) -> float:
    """
    Compute the absolute Pearson correlation coefficient for a single time window.
    """
    if len(h1_win) != len(l1_win) or len(h1_win) < 2:
        raise ValueError("Windows h1_win and l1_win must have equal length >= 2.")
    if np.std(h1_win) == 0 or np.std(l1_win) == 0:
        return 0.0
    r, _ = stats.pearsonr(h1_win, l1_win)
    return float(abs(r))


def analyze_event_vs_noise(
    h1: np.ndarray,
    l1: np.ndarray,
    fs: int = 4096,
    lag_s: float = 0.0069,
    event_time_s: float = 16.4,
    window_len_s: float = 0.2,
    buffer_s: float = 1.5,
    edge_trim_s: float = 1.0,
) -> dict:
    """
    Align signals using the specified time delay lag_s, extract the event window and
    non-overlapping off-event background windows, and compute correlations and empirical p-value.
    """
    # 1. Apply the relative time shift between H1 and L1
    h1_aligned, l1_aligned = shift_signals(h1, l1, lag_s=lag_s, fs=fs)
    n_samples = len(h1_aligned)

    # 2. Convert durations from seconds to integer sample counts
    w = int(round(window_len_s * fs))
    event_center_idx = int(round(event_time_s * fs))
    event_start = event_center_idx - w // 2
    event_end = event_start + w

    if event_start < 0 or event_end > n_samples:
        raise ValueError("Event window exceeds the bounds of the available data array.")

    # Compute correlation in the event window
    h1_event_win = h1_aligned[event_start:event_end]
    l1_event_win = l1_aligned[event_start:event_end]
    event_corr = window_correlation(h1_event_win, l1_event_win)

    # 3. Collect non-overlapping background noise windows before and after the event
    #    (skipping filter edge artifacts at the start/end and a safety buffer around the event)
    safe_start_idx = int(round(edge_trim_s * fs))
    safe_end_idx = n_samples - safe_start_idx

    buffer_start_idx = max(safe_start_idx, int(round((event_time_s - buffer_s) * fs)))
    buffer_end_idx = min(safe_end_idx, int(round((event_time_s + buffer_s) * fs)))

    noise_corr_list = []

    # Noise windows before the event: from safe_start_idx to buffer_start_idx
    for start in range(safe_start_idx, buffer_start_idx - w + 1, w):
        h1_win = h1_aligned[start : start + w]
        l1_win = l1_aligned[start : start + w]
        noise_corr_list.append(window_correlation(h1_win, l1_win))

    # Noise windows after the event: from buffer_end_idx to safe_end_idx
    for start in range(buffer_end_idx, safe_end_idx - w + 1, w):
        h1_win = h1_aligned[start : start + w]
        l1_win = l1_aligned[start : start + w]
        noise_corr_list.append(window_correlation(h1_win, l1_win))

    noise_corrs = np.array(noise_corr_list, dtype=float)
    noise_windows_count = len(noise_corrs)
    if noise_windows_count == 0:
        raise ValueError("No valid background noise windows could be constructed.")

    # 4. Count how many noise windows reach or exceed the event correlation
    windows_above_event = 0
    for corr in noise_corrs:
        if corr >= event_corr:
            windows_above_event += 1

    p_empirical = windows_above_event / noise_windows_count
    p_upper_bound = (windows_above_event + 1) / (noise_windows_count + 1)

    noise_mean = float(np.mean(noise_corrs))
    noise_std = float(np.std(noise_corrs, ddof=1))
    noise_median = float(np.median(noise_corrs))
    noise_max = float(np.max(noise_corrs))
    _, shapiro_p = stats.shapiro(noise_corrs)

    return {
        "event_corr": event_corr,
        "noise_corrs": noise_corrs,
        "noise_windows_count": noise_windows_count,
        "windows_above_event": windows_above_event,
        "p_empirical": p_empirical,
        "p_upper_bound": p_upper_bound,
        "noise_mean": noise_mean,
        "noise_std": noise_std,
        "noise_median": noise_median,
        "noise_max": noise_max,
        "shapiro_p": float(shapiro_p),
        "window_len_s": window_len_s,
        "lag_s": lag_s,
    }


def save_results(results: dict, table_path: str, figure_path: str) -> None:
    """
    Save the summary statistics table to CSV and plot the event vs. background histogram.
    """
    os.makedirs(os.path.dirname(table_path), exist_ok=True)
    os.makedirs(os.path.dirname(figure_path), exist_ok=True)

    summary_df = pd.DataFrame(
        [
            {
                "window_length_s": results["window_len_s"],
                "applied_lag_ms": round(results["lag_s"] * 1000.0, 2),
                "event_abs_pearson_r": round(results["event_corr"], 4),
                "noise_windows_count": results["noise_windows_count"],
                "noise_mean_r": round(results["noise_mean"], 4),
                "noise_std_r": round(results["noise_std"], 4),
                "noise_median_r": round(results["noise_median"], 4),
                "noise_max_r": round(results["noise_max"], 4),
                "shapiro_normality_p": round(results["shapiro_p"], 4),
                "empirical_p_value": round(results["p_empirical"], 4),
                "empirical_p_upper_bound": round(results["p_upper_bound"], 4),
            }
        ]
    )
    summary_df.to_csv(table_path, index=False)

    # Plot histogram of background noise correlations vs. the event window value
    noise_corrs = results["noise_corrs"]
    event_corr = results["event_corr"]

    plt.figure(figsize=(8.5, 5.0))
    plt.hist(
        noise_corrs,
        bins=18,
        color="steelblue",
        edgecolor="black",
        alpha=0.8,
        label=f"Off-event noise windows (n = {results['noise_windows_count']})",
    )
    plt.axvline(
        results["noise_mean"],
        color="navy",
        linestyle=":",
        linewidth=1.5,
        label=f"Noise mean = {results['noise_mean']:.3f} ± {results['noise_std']:.3f}",
    )
    plt.axvline(
        event_corr,
        color="crimson",
        linestyle="--",
        linewidth=2.2,
        label=f"GW150914 event window |r| = {event_corr:.3f} (p < {results['p_upper_bound']:.3f})",
    )

    plt.title("GW150914: Event Window vs. Background Noise Correlation (H1 & L1)")
    plt.xlabel(f"Absolute Pearson Correlation |r| ({results['window_len_s']:.2f} s windows)")
    plt.ylabel("Number of Windows")
    plt.xlim(0.0, 1.0)
    plt.legend(loc="upper right")
    plt.grid(True, alpha=0.3)
    plt.tight_layout()
    plt.savefig(figure_path, dpi=200)
    plt.close()


def _whiten_strain(strain: np.ndarray, fs: int) -> np.ndarray:
    """
    Whiten strain data using the Welch PSD estimated by ChemE-2's estimate_psd
    so low-frequency seismic noise does not mask the 35-350 Hz chirp.
    """
    freqs_psd, psd = estimate_psd(strain, sample_rate_hz=fs)
    freqs_fft = np.fft.rfftfreq(len(strain), d=1.0 / fs)
    interp_psd = interp1d(freqs_psd, psd, bounds_error=False, fill_value="extrapolate")(freqs_fft)
    interp_psd = np.maximum(interp_psd, 1e-60)
    white_fft = np.fft.rfft(strain) / np.sqrt(interp_psd / (fs / 2.0))
    return np.fft.irfft(white_fft, n=len(strain))


def load_processed_data(
    processed_dir: str = "data/processed",
    raw_dir: str = "data/raw",
    fs: int = 4096,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Load filtered H1 and L1 strain data produced by ChemE-2 from data/processed/
    (NPZ with 'strain_filtered' key or NPY). If processed files are not on disk yet,
    load the official GW150914 HDF5 files from data/raw/, whiten with ChemE-2's
    estimate_psd, and apply ChemE-2's butterworth_bandpass filter (35-350 Hz, order 4).
    """
    h1_npz = os.path.join(processed_dir, "H1_filtered.npz")
    l1_npz = os.path.join(processed_dir, "L1_filtered.npz")
    if os.path.exists(h1_npz) and os.path.exists(l1_npz):
        h1 = np.load(h1_npz)["strain_filtered"]
        l1 = np.load(l1_npz)["strain_filtered"]
        return h1, l1

    h1_npy = os.path.join(processed_dir, "H1_filtered.npy")
    l1_npy = os.path.join(processed_dir, "L1_filtered.npy")
    if os.path.exists(h1_npy) and os.path.exists(l1_npy):
        return np.load(h1_npy), np.load(l1_npy)

    # Read official raw HDF5 files and whiten + filter using ChemE-2's functions
    h1_raw_path = os.path.join(raw_dir, "H-H1_LOSC_4_V2-1126259446-32.hdf5")
    l1_raw_path = os.path.join(raw_dir, "L-L1_LOSC_4_V2-1126259446-32.hdf5")

    if not os.path.exists(h1_raw_path) or not os.path.exists(l1_raw_path):
        raise FileNotFoundError(
            f"Neither processed files in '{processed_dir}' nor raw HDF5 files in '{raw_dir}' were found."
        )

    with h5py.File(h1_raw_path, "r") as f_h1:
        h1_raw = np.asarray(f_h1["strain"]["Strain"][:], dtype=float)
    with h5py.File(l1_raw_path, "r") as f_l1:
        l1_raw = np.asarray(f_l1["strain"]["Strain"][:], dtype=float)

    h1_white = _whiten_strain(h1_raw, fs=fs)
    l1_white = _whiten_strain(l1_raw, fs=fs)

    h1_clean = butterworth_bandpass(h1_white, sample_rate_hz=fs, lowcut_hz=35.0, highcut_hz=350.0, order=4)
    l1_clean = butterworth_bandpass(l1_white, sample_rate_hz=fs, lowcut_hz=35.0, highcut_hz=350.0, order=4)
    return h1_clean, l1_clean


def main():
    fs = 4096
    h1, l1 = load_processed_data(processed_dir="data/processed", raw_dir="data/raw", fs=fs)

    results = analyze_event_vs_noise(
        h1=h1,
        l1=l1,
        fs=fs,
        lag_s=-0.0069,
        event_time_s=16.41,
        window_len_s=0.12,
    )

    save_results(
        results=results,
        table_path="results/tables/statistics_summary.csv",
        figure_path="results/figures/event_vs_background.png",
    )

    print(f"Event window |r|: {results['event_corr']:.4f}")
    print(f"Noise mean ± SD: {results['noise_mean']:.4f} ± {results['noise_std']:.4f} (n={results['noise_windows_count']})")
    print(f"Empirical p-value: {results['p_empirical']:.4f} (upper bound < {results['p_upper_bound']:.4f})")


if __name__ == "__main__":
    main()
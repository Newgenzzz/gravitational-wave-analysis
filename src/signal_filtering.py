from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
from numpy.typing import ArrayLike, NDArray
from scipy.signal import butter, get_window, sosfiltfilt, welch

FloatArray = NDArray[np.float64]


def _validate_signal(signal: ArrayLike) -> FloatArray:
    """Return a validated one-dimensional float array."""
    values = np.asarray(signal, dtype=float)

    if values.ndim != 1:
        raise ValueError("Signal must be a one-dimensional array.")
    if values.size < 2:
        raise ValueError("Signal must contain at least two samples.")
    if not np.all(np.isfinite(values)):
        raise ValueError("Signal contains NaN or infinite values.")

    return values


def _validate_sample_rate(sample_rate_hz: float) -> float:
    """Check and return a positive, finite sampling frequency."""
    sample_rate_hz = float(sample_rate_hz)
    if not np.isfinite(sample_rate_hz) or sample_rate_hz <= 0:
        raise ValueError("Sample rate must be a positive finite number in Hz.")
    return sample_rate_hz


def make_time_axis(
    number_of_samples: int,
    sample_rate_hz: float,
    start_time_s: float = 0.0,
) -> FloatArray:
    """Create sample times, starting at ``start_time_s`` seconds."""
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)

    if not isinstance(number_of_samples, (int, np.integer)) or number_of_samples < 1:
        raise ValueError("number_of_samples must be a positive integer.")
    if not np.isfinite(start_time_s):
        raise ValueError("start_time_s must be finite.")

    return float(start_time_s) + np.arange(number_of_samples, dtype=float) / sample_rate_hz


def compute_fft(
    signal: ArrayLike,
    sample_rate_hz: float,
    window: str | tuple[Any, ...] = "hann",
    remove_mean: bool = True,
) -> tuple[FloatArray, FloatArray]:
    """Calculate a one-sided, window-corrected FFT amplitude spectrum.

    The returned amplitude is calibrated so that a bin-centred sinusoid with
    peak amplitude A has an amplitude-spectrum peak close to A. A Hann window
    is used by default to reduce spectral leakage. This is an amplitude
    spectrum, not a PSD.
    """
    values = _validate_signal(signal)
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)

    if remove_mean:
        values = values - np.mean(values)

    try:
        window_values = get_window(window, values.size, fftbins=True)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Invalid FFT window: {window!r}") from exc

    window_sum = float(np.sum(window_values))
    if not np.isfinite(window_sum) or window_sum == 0:
        raise ValueError("FFT window has an invalid amplitude correction.")

    fft_values = np.fft.rfft(values * window_values)
    frequencies = np.fft.rfftfreq(values.size, d=1.0 / sample_rate_hz)
    amplitude = np.abs(fft_values) / window_sum

    # Convert the two-sided FFT magnitude to a one-sided amplitude spectrum.
    if values.size % 2 == 0:
        amplitude[1:-1] *= 2.0  # Do not double DC or the Nyquist bin.
    else:
        amplitude[1:] *= 2.0  # There is no exact Nyquist bin for odd N.

    return frequencies.astype(float), amplitude.astype(float)


def estimate_psd(
    signal: ArrayLike,
    sample_rate_hz: float,
    nperseg: int | None = None,
    noverlap: int | None = None,
    window: str = "hann",
) -> tuple[FloatArray, FloatArray]:
    """Estimate power spectral density using Welch's method.

    PSD units are strain squared per Hz when the input is calibrated strain.
    ``nperseg`` is capped at the signal length so short test signals remain
    usable. The chosen segment length and overlap should be reported in the
    project's methods/results.
    """
    values = _validate_signal(signal)
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)

    if nperseg is None:
        nperseg = min(4096, values.size)
    if not isinstance(nperseg, (int, np.integer)) or nperseg < 2:
        raise ValueError("nperseg must be an integer of at least 2.")
    nperseg = min(int(nperseg), values.size)

    if noverlap is not None:
        if not isinstance(noverlap, (int, np.integer)) or noverlap < 0:
            raise ValueError("noverlap must be a non-negative integer or None.")
        if noverlap >= nperseg:
            raise ValueError("noverlap must be smaller than nperseg.")

    frequencies, psd = welch(
        values,
        fs=sample_rate_hz,
        window=window,
        nperseg=nperseg,
        noverlap=noverlap,
        detrend="constant",
        scaling="density",
    )

    return frequencies.astype(float), psd.astype(float)


def butterworth_bandpass(
    signal: ArrayLike,
    sample_rate_hz: float,
    lowcut_hz: float,
    highcut_hz: float,
    order: int = 4,
) -> FloatArray:
    """Apply a zero-phase Butterworth band-pass filter.

    ``sosfiltfilt`` applies the filter forward and backward, avoiding a net
    phase shift. It can still change amplitudes and create edge effects, so
    the filtered waveform must be inspected, especially near its boundaries.
    """
    values = _validate_signal(signal)
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)
    lowcut_hz = float(lowcut_hz)
    highcut_hz = float(highcut_hz)
    nyquist_hz = sample_rate_hz / 2.0

    if not np.isfinite(lowcut_hz) or not np.isfinite(highcut_hz):
        raise ValueError("Filter cutoffs must be finite numbers.")
    if not (0 < lowcut_hz < highcut_hz < nyquist_hz):
        raise ValueError(
            "Cutoffs must satisfy 0 < lowcut_hz < highcut_hz < Nyquist frequency."
        )
    if not isinstance(order, (int, np.integer)) or isinstance(order, bool) or order < 1:
        raise ValueError("Filter order must be a positive integer.")

    sos = butter(
        int(order),
        [lowcut_hz, highcut_hz],
        btype="bandpass",
        fs=sample_rate_hz,
        output="sos",
    )

    # Match SciPy's default padding-length calculation so we can explain a
    # too-short input clearly before calling sosfiltfilt.
    zeros_at_origin = min(
        int((sos[:, 2] == 0).sum()),
        int((sos[:, 5] == 0).sum()),
    )
    padlen = 3 * (2 * len(sos) + 1 - zeros_at_origin)
    if values.size <= padlen:
        raise ValueError(
            f"Signal is too short for this filter: need more than {padlen} samples."
        )

    return np.asarray(sosfiltfilt(sos, values), dtype=float)


def plot_frequency_spectrum(
    signal: ArrayLike,
    sample_rate_hz: float,
    max_frequency_hz: float | None = None,
    title: str = "One-sided FFT amplitude spectrum",
):
    """Create and return a frequency-spectrum figure and axes."""
    import matplotlib.pyplot as plt

    frequencies, amplitude = compute_fft(signal, sample_rate_hz)
    fig, ax = plt.subplots(figsize=(9, 4.5))
    ax.plot(frequencies, amplitude, linewidth=1.0)
    ax.set_title(title)
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("Amplitude (strain)")
    ax.grid(True, alpha=0.3)

    if max_frequency_hz is not None:
        if max_frequency_hz <= 0:
            raise ValueError("max_frequency_hz must be positive.")
        ax.set_xlim(0, min(float(max_frequency_hz), sample_rate_hz / 2.0))

    fig.tight_layout()
    return fig, ax


def plot_time_comparison(
    raw_signal: ArrayLike,
    filtered_signal: ArrayLike,
    sample_rate_hz: float,
    gps_start: float | None = None,
    event_gps: float | None = None,
    time_window_s: tuple[float, float] | None = None,
    detector: str = "Detector",
):
    """Plot raw and filtered data using a consistent time axis.

    If both ``gps_start`` and ``event_gps`` are supplied, the x-axis is time
    relative to the event (seconds), as recommended in the team handoff notes.
    If only ``gps_start`` is supplied, GPS time is shown. Otherwise, time since
    the start of the array is shown.
    """
    import matplotlib.pyplot as plt

    raw = _validate_signal(raw_signal)
    filtered = _validate_signal(filtered_signal)
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)

    if raw.size != filtered.size:
        raise ValueError("Raw and filtered signals must have the same length.")

    if gps_start is not None and not np.isfinite(gps_start):
        raise ValueError("gps_start must be finite or None.")
    if event_gps is not None and not np.isfinite(event_gps):
        raise ValueError("event_gps must be finite or None.")

    if gps_start is not None and event_gps is not None:
        times = make_time_axis(raw.size, sample_rate_hz, gps_start - event_gps)
        x_label = "Time relative to GW150914 (s)"
    elif gps_start is not None:
        times = make_time_axis(raw.size, sample_rate_hz, gps_start)
        x_label = "GPS time (s)"
    else:
        times = make_time_axis(raw.size, sample_rate_hz)
        x_label = "Time since start (s)"

    if time_window_s is not None:
        start_s, end_s = time_window_s
        if not (np.isfinite(start_s) and np.isfinite(end_s) and start_s < end_s):
            raise ValueError("time_window_s must be a finite (start, end) pair with start < end.")
        mask = (times >= start_s) & (times <= end_s)
        if not np.any(mask):
            raise ValueError("time_window_s does not overlap the supplied signal.")
        times = times[mask]
        raw = raw[mask]
        filtered = filtered[mask]

    fig, axes = plt.subplots(2, 1, figsize=(10, 6), sharex=True)
    axes[0].plot(times, raw, linewidth=0.8)
    axes[0].set_title(f"{detector}: original strain")
    axes[0].set_ylabel("Strain")
    axes[0].grid(True, alpha=0.3)

    axes[1].plot(times, filtered, linewidth=0.8)
    axes[1].set_title(f"{detector}: filtered strain")
    axes[1].set_ylabel("Strain")
    axes[1].set_xlabel(x_label)
    axes[1].grid(True, alpha=0.3)

    fig.tight_layout()
    return fig, axes


def plot_psd_comparison(
    raw_signal: ArrayLike,
    filtered_signal: ArrayLike,
    sample_rate_hz: float,
    nperseg: int | None = None,
    max_frequency_hz: float | None = None,
    detector: str = "Detector",
):
    """Plot Welch PSD estimates before and after filtering."""
    import matplotlib.pyplot as plt

    raw = _validate_signal(raw_signal)
    filtered = _validate_signal(filtered_signal)
    if raw.size != filtered.size:
        raise ValueError("Raw and filtered signals must have the same length.")

    frequencies, raw_psd = estimate_psd(raw, sample_rate_hz, nperseg=nperseg)
    _, filtered_psd = estimate_psd(filtered, sample_rate_hz, nperseg=nperseg)

    fig, ax = plt.subplots(figsize=(9, 4.5))
    ax.semilogy(frequencies, raw_psd, label="Original", linewidth=1.0)
    ax.semilogy(frequencies, filtered_psd, label="Filtered", linewidth=1.0)
    ax.set_title(f"{detector}: PSD before and after filtering")
    ax.set_xlabel("Frequency (Hz)")
    ax.set_ylabel("PSD (strain$^2$/Hz)")
    ax.grid(True, which="both", alpha=0.3)
    ax.legend()

    if max_frequency_hz is not None:
        if max_frequency_hz <= 0:
            raise ValueError("max_frequency_hz must be positive.")
        ax.set_xlim(0, min(float(max_frequency_hz), sample_rate_hz / 2.0))

    fig.tight_layout()
    return fig, ax


def save_filtered_npz(
    output_path: str | Path,
    filtered_signal: ArrayLike,
    detector: str,
    sample_rate_hz: float,
    gps_start: float,
    lowcut_hz: float,
    highcut_hz: float,
    order: int,
    input_filename: str = "",
) -> Path:
    """Save a filtered series and essential metadata in a compressed NPZ file.

    NPZ is a proposed handoff format only. Confirm the team's shared file
    format and naming convention before using it for the final handoff.
    """
    values = _validate_signal(filtered_signal)
    sample_rate_hz = _validate_sample_rate(sample_rate_hz)

    if not detector or not isinstance(detector, str):
        raise ValueError("detector must be a non-empty string such as 'H1' or 'L1'.")
    if not np.isfinite(gps_start):
        raise ValueError("gps_start must be finite.")
    if not (0 < float(lowcut_hz) < float(highcut_hz) < sample_rate_hz / 2.0):
        raise ValueError("Invalid filter cutoffs for the supplied sample rate.")
    if not isinstance(order, (int, np.integer)) or isinstance(order, bool) or order < 1:
        raise ValueError("Filter order must be a positive integer.")

    output_path = Path(output_path)
    if output_path.suffix.lower() != ".npz":
        output_path = output_path.with_suffix(".npz")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        output_path,
        detector=np.asarray(detector),
        strain_filtered=values,
        sample_rate_hz=np.asarray(sample_rate_hz),
        gps_start=np.asarray(float(gps_start)),
        filter_type=np.asarray("Butterworth band-pass, forward-backward"),
        lowcut_hz=np.asarray(float(lowcut_hz)),
        highcut_hz=np.asarray(float(highcut_hz)),
        filter_order=np.asarray(int(order)),
        input_filename=np.asarray(input_filename),
    )
    return output_path

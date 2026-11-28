"""Tests for the signal-filtering module."""

import numpy as np
import pytest

from src.signal_filtering import (
    butterworth_bandpass,
    compute_fft,
    estimate_psd,
    make_time_axis,
    save_filtered_npz,
)


SAMPLE_RATE = 4096


def make_test_signal(duration_s=8.0):
    """Create a three-tone signal: one out-of-band, one in-band, one out-of-band."""
    time = np.arange(int(duration_s * SAMPLE_RATE)) / SAMPLE_RATE
    signal = (
        1.0 * np.sin(2 * np.pi * 10 * time)
        + 0.7 * np.sin(2 * np.pi * 100 * time)
        + 0.5 * np.sin(2 * np.pi * 500 * time)
    )
    return time, signal


def amplitude_at(signal, frequency_hz):
    frequencies, amplitude = compute_fft(signal, SAMPLE_RATE)
    index = int(np.argmin(np.abs(frequencies - frequency_hz)))
    return amplitude[index]


def test_make_time_axis_has_correct_spacing():
    times = make_time_axis(5, sample_rate_hz=2, start_time_s=10)
    np.testing.assert_allclose(times, [10.0, 10.5, 11.0, 11.5, 12.0])


def test_fft_finds_known_frequencies():
    time = np.arange(4 * SAMPLE_RATE) / SAMPLE_RATE
    signal = np.sin(2 * np.pi * 50 * time) + 0.5 * np.sin(2 * np.pi * 120 * time)

    frequencies, amplitude = compute_fft(signal, SAMPLE_RATE)
    index_50 = int(np.argmin(np.abs(frequencies - 50.0)))
    index_120 = int(np.argmin(np.abs(frequencies - 120.0)))

    assert np.isclose(frequencies[index_50], 50.0)
    assert np.isclose(frequencies[index_120], 120.0)
    assert amplitude[index_50] == pytest.approx(1.0, rel=0.03)
    assert amplitude[index_120] == pytest.approx(0.5, rel=0.03)


def test_welch_psd_returns_finite_nonnegative_values():
    _, signal = make_test_signal()
    frequencies, psd = estimate_psd(signal, SAMPLE_RATE, nperseg=4096)

    assert frequencies.ndim == 1
    assert psd.ndim == 1
    assert frequencies.size == psd.size
    assert np.all(np.isfinite(psd))
    assert np.all(psd >= 0)
    assert frequencies[0] == 0


def test_bandpass_preserves_in_band_and_reduces_out_of_band_tones():
    _, signal = make_test_signal()
    filtered = butterworth_bandpass(
        signal,
        sample_rate_hz=SAMPLE_RATE,
        lowcut_hz=20,
        highcut_hz=300,
        order=4,
    )

    # Ignore the first and last second to reduce the influence of filter edges.
    start = SAMPLE_RATE
    end = -SAMPLE_RATE
    original_middle = signal[start:end]
    filtered_middle = filtered[start:end]

    original_10 = amplitude_at(original_middle, 10)
    original_100 = amplitude_at(original_middle, 100)
    original_500 = amplitude_at(original_middle, 500)
    filtered_10 = amplitude_at(filtered_middle, 10)
    filtered_100 = amplitude_at(filtered_middle, 100)
    filtered_500 = amplitude_at(filtered_middle, 500)

    assert filtered_100 > 0.85 * original_100
    assert filtered_10 < 0.10 * original_10
    assert filtered_500 < 0.10 * original_500


def test_filter_rejects_invalid_cutoffs():
    _, signal = make_test_signal()

    with pytest.raises(ValueError):
        butterworth_bandpass(signal, SAMPLE_RATE, 300, 20)

    with pytest.raises(ValueError):
        butterworth_bandpass(signal, SAMPLE_RATE, 20, SAMPLE_RATE / 2)


def test_functions_reject_non_finite_signal():
    signal = np.array([0.0, 1.0, np.nan, 0.0])

    with pytest.raises(ValueError):
        compute_fft(signal, SAMPLE_RATE)

    with pytest.raises(ValueError):
        estimate_psd(signal, SAMPLE_RATE)


def test_filtered_npz_saves_signal_and_metadata(tmp_path):
    _, signal = make_test_signal()
    filtered = butterworth_bandpass(signal, SAMPLE_RATE, 20, 300, order=4)

    output_path = save_filtered_npz(
        tmp_path / "H1_filtered",
        filtered,
        detector="H1",
        sample_rate_hz=SAMPLE_RATE,
        gps_start=1126259446,
        lowcut_hz=20,
        highcut_hz=300,
        order=4,
        input_filename="H-H1_LOSC_4_V2-1126259446-32.hdf5",
    )

    assert output_path.exists()
    assert output_path.suffix == ".npz"
    with np.load(output_path) as saved:
        assert saved["detector"].item() == "H1"
        assert saved["sample_rate_hz"].item() == SAMPLE_RATE
        assert saved["gps_start"].item() == 1126259446
        np.testing.assert_allclose(saved["strain_filtered"], filtered)

import sys
from pathlib import Path
import numpy as np
import pytest

# Ensure repository root is on sys.path for direct `pytest` invocation
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.spectrogram import compute_spectrogram, bandpass_filter


def test_spectrogram_dimensions_and_axes():
    """Confirm time and frequency arrays are valid and match Sxx dimensions."""
    fs = 4096.0
    duration = 2.0
    t_in = np.linspace(0.0, duration, int(fs * duration), endpoint=False)
    signal_in = np.sin(2.0 * np.pi * 100.0 * t_in)

    nperseg = 256
    f, t, Sxx = compute_spectrogram(signal_in, fs=fs, nperseg=nperseg, overlap_ratio=0.5)

    assert f.ndim == 1
    assert t.ndim == 1
    assert Sxx.ndim == 2
    assert Sxx.shape == (len(f), len(t))
    assert np.all(np.diff(f) > 0)
    assert np.all(np.diff(t) > 0)
    assert np.all(Sxx >= 0.0)
    assert np.isclose(f[-1], fs / 2.0)


def test_spectrogram_peak_frequency_localization():
    """Verify dominant frequency bin matches a known 128 Hz test tone."""
    fs = 4096.0
    t_in = np.arange(0.0, 1.0, 1.0 / fs)
    signal_in = np.sin(2.0 * np.pi * 128.0 * t_in)

    f, _, Sxx = compute_spectrogram(signal_in, fs=fs, nperseg=512, overlap_ratio=0.5)
    mean_psd = Sxx.mean(axis=1)
    peak_freq = f[np.argmax(mean_psd)]

    assert peak_freq == pytest.approx(128.0, abs=8.0)


def test_spectrogram_invalid_inputs():
    """Ensure invalid array shapes or window lengths raise ValueError."""
    with pytest.raises(ValueError):
        compute_spectrogram(np.array([]), fs=4096.0, nperseg=256)

    with pytest.raises(ValueError):
        compute_spectrogram(np.ones(100), fs=4096.0, nperseg=256)

    with pytest.raises(ValueError):
        bandpass_filter(np.ones(1000), fs=4096.0, lowcut=500.0, highcut=100.0)
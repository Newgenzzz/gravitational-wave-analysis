import numpy as np
import pytest
from src.spectrogram import compute_spectrogram


def test_compute_spectrogram_shapes_and_resolution():
    fs = 4096.0
    duration = 2.0
    t = np.linspace(0, duration, int(fs * duration), endpoint=False)
    synthetic = np.sin(2.0 * np.pi * 120.0 * t)

    nperseg = 512
    f, t_spec, Sxx = compute_spectrogram(synthetic, fs=fs, nperseg=nperseg, overlap_ratio=0.5)

    assert f.ndim == 1
    assert t_spec.ndim == 1
    assert Sxx.shape == (len(f), len(t_spec))
    assert np.isclose(f[1] - f[0], fs / nperseg)
    assert np.all(Sxx >= 0.0)


def test_compute_spectrogram_detects_chirp_frequency_sweep():
    fs = 4096.0
    duration = 2.0
    t = np.linspace(0, duration, int(fs * duration), endpoint=False)
    # Linear chirp sweeping from 50 Hz to 250 Hz
    f0, f1 = 50.0, 250.0
    phase = 2.0 * np.pi * (f0 * t + 0.5 * ((f1 - f0) / duration) * t**2)
    chirp = np.sin(phase)

    f, t_spec, Sxx = compute_spectrogram(chirp, fs=fs, nperseg=512, overlap_ratio=0.75)

    early_idx = np.argmin(np.abs(t_spec - 0.3))
    late_idx = np.argmin(np.abs(t_spec - 1.7))
    f_peak_early = f[np.argmax(Sxx[:, early_idx])]
    f_peak_late = f[np.argmax(Sxx[:, late_idx])]

    assert 65.0 <= f_peak_early <= 95.0
    assert 205.0 <= f_peak_late <= 235.0
    assert f_peak_late > f_peak_early


def test_compute_spectrogram_invalid_inputs():
    valid_signal = np.ones(1024)
    with pytest.raises(ValueError):
        compute_spectrogram(np.array([]))
    with pytest.raises(ValueError):
        compute_spectrogram(valid_signal, nperseg=2048)
    with pytest.raises(ValueError):
        compute_spectrogram(valid_signal, overlap_ratio=1.0)
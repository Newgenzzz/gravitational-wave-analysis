import numpy as np
import pytest
from src.spectrogram import compute_spectrogram, normalize_spectrogram_background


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


def test_background_normalization_excludes_event_and_overlapping_windows():
    fs = 4096.0
    nperseg = 1024  # window length = 0.25 s, half-window = 0.125 s
    half_win_s = 0.5 * (nperseg / fs)
    buffer_s = 1.5
    edge_trim_s = 1.0

    t_rel = np.round(np.arange(-8.0, 8.01, 0.05), 4)
    n_freqs = 16
    Sxx = np.full((n_freqs, len(t_rel)), 2.0, dtype=float)

    in_event = np.abs(t_rel) <= buffer_s
    Sxx[:, in_event] = 1e8

    overlapping_only = (~in_event) & (np.abs(t_rel) <= buffer_s + half_win_s)
    assert np.any(overlapping_only)
    Sxx[:, overlapping_only] = 1e8

    norm_db, bg_mask = normalize_spectrogram_background(
        Sxx,
        t_rel=t_rel,
        fs=fs,
        nperseg=nperseg,
        background_buffer_s=buffer_s,
        edge_trim_s=edge_trim_s,
    )

    assert np.all((t_rel[bg_mask] + half_win_s < -buffer_s) | (t_rel[bg_mask] - half_win_s > buffer_s))
    assert not np.any(bg_mask[overlapping_only])
    assert np.allclose(norm_db[:, bg_mask], 0.0, atol=1e-6)
    event_center_idx = np.argmin(np.abs(t_rel))
    assert np.all(norm_db[:, event_center_idx] > 75.0)


def test_compute_spectrogram_invalid_inputs():
    valid_signal = np.ones(1024)
    with pytest.raises(ValueError):
        compute_spectrogram(np.array([]))
    with pytest.raises(ValueError):
        compute_spectrogram(valid_signal, nperseg=2048)
    with pytest.raises(ValueError):
        compute_spectrogram(valid_signal, overlap_ratio=1.0)
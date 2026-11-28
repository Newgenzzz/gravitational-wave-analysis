import numpy as np
import pytest
from src.statistics import shift_signals, window_correlation, analyze_event_vs_noise


def test_matching_shifted_signals_give_high_correlation():
    """Verify that identical shifted signals yield correlation ~ 1.0 after alignment."""
    fs = 4096
    t = np.linspace(0, 0.2, int(0.2 * fs), endpoint=False)
    lag_s = 0.005  # 5 ms

    sig1 = np.sin(2 * np.pi * 80.0 * t)
    sig2 = np.sin(2 * np.pi * 80.0 * (t - lag_s))

    s1_aligned, s2_aligned = shift_signals(sig1, sig2, lag_s=lag_s, fs=fs)
    corr = window_correlation(s1_aligned, s2_aligned)

    assert corr == pytest.approx(1.0, abs=1e-2)


def test_unrelated_noise_gives_low_correlation_and_event_stands_out():
    """Verify that independent noise windows have low correlation while an injected event achieves p < 0.05."""
    fs = 4096
    rng = np.random.default_rng(123)
    t = np.arange(0, 32.0, 1.0 / fs)

    h1 = rng.normal(0, 1.0, size=len(t))
    l1 = rng.normal(0, 1.0, size=len(t))

    # Inject a common pulse at t = 16.4 s with a 6.9 ms time delay
    lag_s = 0.0069
    idx_h1 = (t >= 16.30) & (t < 16.50)
    idx_l1 = (t >= 16.30 + lag_s) & (t < 16.50 + lag_s)
    n_pts = min(int(np.sum(idx_h1)), int(np.sum(idx_l1)))

    pulse = 3.0 * np.sin(2 * np.pi * 100.0 * np.arange(n_pts) / fs)
    h1[np.where(idx_h1)[0][:n_pts]] += pulse
    l1[np.where(idx_l1)[0][:n_pts]] += pulse

    res = analyze_event_vs_noise(h1, l1, fs=fs, lag_s=lag_s, event_time_s=16.4, window_len_s=0.2)

    assert res["event_corr"] > 0.75
    assert res["noise_mean"] < 0.15
    assert res["p_empirical"] < 0.05
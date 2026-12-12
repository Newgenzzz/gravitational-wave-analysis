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
def test_negative_lag_alignment():
    rng = np.random.default_rng(42)
    fs = 4096
    delay = 28

    signal = rng.normal(size=4096)

    h1 = np.concatenate([np.zeros(delay), signal])
    l1 = np.concatenate([-signal, np.zeros(delay)])

    h1_aligned, l1_aligned = shift_signals(
        h1, l1,
        lag_s=-delay / fs,
        fs=fs
    )

    np.testing.assert_allclose(h1_aligned, signal)
    np.testing.assert_allclose(l1_aligned, -signal)

    assert window_correlation(
        h1_aligned, l1_aligned
    ) == pytest.approx(1.0)
def test_negative_lag_event_window():
    fs = 1000
    delay = 7
    rng = np.random.default_rng(42)

    h1 = rng.normal(size=10000)
    l1 = rng.normal(size=10000)

    pulse = rng.normal(size=100)

    h1[4950:5050] = pulse
    l1[4943:5043] = -pulse

    result = analyze_event_vs_noise(
        h1, l1,
        fs=fs,
        lag_s=-delay / fs,
        event_time_s=5.0,
        window_len_s=0.1,
        buffer_s=0.5,
        edge_trim_s=0.5
    )

    assert result["event_corr"] == pytest.approx(1.0)

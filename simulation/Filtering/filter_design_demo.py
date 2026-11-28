from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from scipy.signal import butter, freqz_sos


# These are the same settings used in our earlier examples.
sample_rate = 4096
low_cutoff = 20
high_cutoff = 300

results_folder = Path("results/yusuf_filter_design_demo")
results_folder.mkdir(parents=True, exist_ok=True)


# Compare a few filter orders while keeping the cutoffs the same.
filter_orders = [2, 4, 6]
frequency_responses = {}

for order in filter_orders:
    sos = butter(
        order,
        [low_cutoff, high_cutoff],
        btype="bandpass",
        fs=sample_rate,
        output="sos",
    )

    frequencies, response = freqz_sos(sos, worN=8192, fs=sample_rate)

    # sosfiltfilt runs the filter forward and backward.
    # Its combined amplitude response is the single-pass response squared.
    effective_amplitude = np.abs(response) ** 2
    effective_db = 20 * np.log10(np.maximum(effective_amplitude, 1e-10))
    frequency_responses[order] = effective_db


# Plot the response for each filter order.
fig, ax = plt.subplots(figsize=(10, 5))

for order in filter_orders:
    ax.plot(
        frequencies,
        frequency_responses[order],
        label=f"Butterworth design order {order}",
    )

ax.axvline(low_cutoff, linestyle="--", linewidth=1, label="Cutoff frequencies")
ax.axvline(high_cutoff, linestyle="--", linewidth=1)
ax.set_xlim(0, 600)
ax.set_ylim(-100, 5)
ax.set_title("Effect of filter order (20-300 Hz band-pass)")
ax.set_xlabel("Frequency (Hz)")
ax.set_ylabel("Forward-backward amplitude response (dB)")
ax.grid(True, alpha=0.3)
ax.legend()
fig.tight_layout()
fig.savefig(results_folder / "filter_order_comparison.png", dpi=200)
plt.close(fig)


# Now keep the order fixed and compare different cutoff choices.
cutoff_ranges = [
    (20, 300),
    (30, 250),
    (40, 200),
]

fig, ax = plt.subplots(figsize=(10, 5))

for low_cut, high_cut in cutoff_ranges:
    sos = butter(
        4,
        [low_cut, high_cut],
        btype="bandpass",
        fs=sample_rate,
        output="sos",
    )

    frequencies, response = freqz_sos(sos, worN=8192, fs=sample_rate)
    effective_amplitude = np.abs(response) ** 2
    effective_db = 20 * np.log10(np.maximum(effective_amplitude, 1e-10))

    ax.plot(
        frequencies,
        effective_db,
        label=f"{low_cut}-{high_cut} Hz",
    )

ax.set_xlim(0, 600)
ax.set_ylim(-100, 5)
ax.set_title("Effect of changing the cutoff frequencies (design order 4)")
ax.set_xlabel("Frequency (Hz)")
ax.set_ylabel("Forward-backward amplitude response (dB)")
ax.grid(True, alpha=0.3)
ax.legend(title="Passband")
fig.tight_layout()
fig.savefig(results_folder / "cutoff_comparison.png", dpi=200)
plt.close(fig)


# Print the effective gain at a few frequencies for the order-4 example.
sos = butter(
    4,
    [low_cutoff, high_cutoff],
    btype="bandpass",
    fs=sample_rate,
    output="sos",
)

check_frequencies = np.array([10, 20, 30, 100, 250, 300, 400, 500], dtype=float)
_, response_at_points = freqz_sos(sos, worN=check_frequencies, fs=sample_rate)
effective_gain = np.abs(response_at_points) ** 2

print("Filter design experiment finished.")
print(f"Sampling frequency: {sample_rate} Hz")
print(f"Example passband: {low_cutoff}-{high_cutoff} Hz")
print("The values below are the estimated forward-backward amplitude gain.")
print("Frequency (Hz) | Gain")

for frequency, gain in zip(check_frequencies, effective_gain):
    print(f"{frequency:14.0f} | {gain:.6f}")

print("These settings are for demonstration, not the final LIGO filter.")
print(f"Graphs saved in: {results_folder}")

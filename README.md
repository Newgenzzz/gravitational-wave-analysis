# Gravitational Wave Analysis

Computer Science for Physics and Chemistry (CSPC)  
French-Azerbaijani University (UFAZ)

---

## Table of Contents

- [Project Overview](#project-overview)
- [Research Question](#research-question)
- [Dataset](#dataset)
- [Black Hole Merger Simulation](#black-hole-merger-simulation)
  - [Requirements](#requirements)
  - [Downloading the Project](#downloading-the-project)
  - [Launching the Simulation](#launching-the-simulation)
  - [Running Simulation Tests](#running-simulation-tests)
  - [Troubleshooting](#troubleshooting)
- [Scientific Methods](#scientific-methods)
- [Results and Discussion](#results-and-discussion)
- [Repository Structure](#repository-structure)
- [Installation and Requirements](#installation-and-requirements)
- [Reproducing the Results](#reproducing-the-results)
- [Running Tests](#running-tests)
- [Team Contributions](#team-contributions)
- [Limitations](#limitations)
- [References](#references)
- [AI Use Disclosure](#ai-use-disclosure)
- [License](#license)

---

## Project Overview

This project studies the recovery of the first directly detected gravitational-wave event, GW150914, from public LIGO strain data. It combines an interactive binary-black-hole simulation with a reproducible Python workflow for noise characterization, filtering, whitening, time-frequency visualization, and an inter-detector correlation test. Analysis settings are centralized in `config.yaml`, and the workflow is orchestrated with Snakemake.

## Research Question

Can standard signal-processing and statistical methods recover evidence of GW150914 from the public 32-second H1 and L1 strain recordings, and how does the inter-detector correlation at the known event time compare with nearby background windows? The project treats GW150914 as an established signal; it does not attempt an independent discovery or a search-wide false-alarm estimate.

## Dataset

### GW150914

On September 14, 2015, the LIGO detectors at Hanford and Livingston recorded
GW150914. The signal rose in frequency from 35 Hz to 250 Hz and reached a peak
strain of $1.0 \times 10^{-21}$. The two black holes had estimated masses of
about 36 and 29 solar masses. The merger left a black hole of about 62 solar
masses and radiated energy equivalent to about three solar masses in
gravitational waves (Abbott et al., 2016).

### Hanford (H1)

The Hanford detector is located in eastern Washington, USA. Its 4-km arms sense gravitational-wave strain; the public V2 recording provides 32 seconds of calibrated strain at 4096 Hz starting at GPS 1126259446.

### Livingston (L1)

The Livingston detector is located in Louisiana, USA, and has the same 4-km arm length. The two sites are separated by about 3000 km, so a real gravitational wave arrives at slightly different times. This arrival-time difference supports the inter-detector correlation analysis.

## Black Hole Merger Simulation

The interactive simulation illustrates the inspiral, merger,
and ringdown of two black holes.

It is developed using HTML, CSS, JavaScript, and WebGL.

The simulation serves as an educational visualization of
the physical processes behind gravitational waves. Its
synthetic waveform is not real LIGO measurement data.

As the two black holes orbit each other, gravitational waves carry energy away
from the system. The orbit shrinks and the black holes orbit faster. In the
simulation's circular inspiral model, the gravitational-wave frequency is
$f = \frac{1}{\pi}\sqrt{GM/r^3}$, where $G$ is the gravitational constant,
$M$ is the total mass, and $r$ is the separation. As $r$ decreases, $f$ rises.
This rising-frequency signal is called a **chirp**.

The **chirp mass** determines how rapidly the frequency rises at a given
frequency during the inspiral. For black holes of masses $m_1$ and $m_2$,
the chirp mass is $M_c = (m_1 m_2)^{3/5}/(m_1 + m_2)^{1/5}$.
In the example simulation export, the masses are 35.98 and 29.02 solar masses,
giving a chirp mass of about 28.1 solar masses.

The exported time series is analyzed by `simulation/simulation_analysis.py`, which produces `results/figures/simulation_plot.png` and checks that the frequency rises as the separation decreases.

### Requirements

To launch the simulation, you need:

- A modern web browser with WebGL support
  (Chrome, Firefox, Edge, or Safari).
- Python 3 for running a local web server.
- Git for downloading the repository.

Node.js is required only for running the JavaScript tests.

### Downloading the Project

Open a terminal and execute:

```bash
git clone https://github.com/Newgenzzz/gravitational-wave-analysis.git
cd gravitational-wave-analysis
```

Alternatively, download the repository using the
**Code > Download ZIP** option on GitHub and extract it.

If you have already downloaded the repository, skip
the cloning step.

### Launching the Simulation

From the root directory of the project, execute:

**Linux / macOS:**

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

**Windows:**

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Open the following address in your web browser:

[Launch Simulation](http://localhost:8000/simulation/)

The simulation should now be accessible.

Keep the terminal running while using the simulation.

To stop the local server, return to the terminal and
press `Ctrl+C`.

### Running Simulation Tests

Make sure Node.js is installed:

```bash
node --version
```

From the project root, run:

```bash
node --test simulation/tests/physics.test.cjs simulation/tests/audio.test.cjs
```

These tests check selected physics calculations and
audio-related functionality.

### Troubleshooting

| Problem | Possible solution |
|---|---|
| Python command not found | Install Python 3 or activate your Conda environment. |
| Blank simulation screen | Check WebGL support and browser hardware acceleration. |
| Address already in use | Replace port 8000 with 8080 in the command and browser URL. |
| Page not found | Make sure the server was launched from the project root. |
| No sound | Interact with the simulation and check your browser audio permissions. |
| Node.js command not found | Install Node.js to run the simulation tests. |

For additional simulation documentation, see the
[Simulation README](simulation/README.md).

[Back to Table of Contents](#table-of-contents)

---

## Scientific Methods

### Fourier Analysis

Welch power spectral density (PSD) estimates are computed for both detectors to characterize the colored LIGO noise floor (`simulation/Noise Analysis/noise_analysis.py`). The analysis uses Hann-windowed segments of 16,384 samples with 8,192 samples of overlap and reports the amplitude spectral density (ASD), $\sqrt{S(f)}$, over the full band and over 20–300 Hz. Median ASD values in the 20–300 Hz and 35–250 Hz bands are summarized in `results/yusuf_noise_analysis/noise_band_summary.csv`.

### Signal Filtering

Zero-phase Butterworth bandpass filtering is implemented with second-order sections and `sosfiltfilt` (`src/signal_filtering.py`). The filtering trials (`simulation/Filtering/`) compare the main 20–300 Hz configuration with a 35–250 Hz alternative, inspect filter order and cutoff choices, and quantify edge effects. Whitening trials (`simulation/Whitening/whitening_trial.py`) divide each Fourier component by the square root of its estimated noise PSD before comparison across detectors.

### Statistical Analysis

To verify that the candidate transient signal observed in the LIGO Hanford (H1) and Livingston (L1) detectors at GPS time $1126259462.422$ ($t = 16.422\text{ s}$ within the $32\text{ s}$ strain segment sampled at $f_s = 4096\text{ Hz}$) represents a genuine astrophysical gravitational-wave event rather than coincidental instrumental noise, we perform a time-coincidence correlation test (`src/statistics.py`).

#### Hypothesis Formulation
Let $|r|$ denote the absolute Pearson linear correlation coefficient between the whitened, bandpass-filtered ($35\text{–}350\text{ Hz}$, 4th-order Butterworth filter) strain time series $h_{\text{H1}}(t)$ and $h_{\text{L1}}(t)$ within a time window of duration $\Delta t = 0.12\text{ s}$ ($492$ samples) after accounting for the inter-site light-travel propagation delay $\Delta \tau = -6.9\text{ ms}$ (where the wavefront arrives at L1 $6.9\text{ ms}$ prior to H1):

- **Null Hypothesis ($H_0$):** The observed cross-correlation $|r_{\text{event}}|$ between H1 and L1 during the GW150914 event window is consistent with random fluctuations of stationary background detector noise.
- **Alternative Hypothesis ($H_1$):** The H1 and L1 strain channels exhibit a statistically significant coherent phase-locked waveform at $\Delta \tau = -6.9\text{ ms}$, producing an absolute correlation $|r_{\text{event}}|$ significantly exceeding the background noise distribution ($\alpha = 0.05$).

#### Signal Alignment, Windowing, and Non-Parametric Empirical $p$-Value
Prior to correlation analysis, both strain channels are spectrally whitened using their Welch Power Spectral Density (PSD) estimates so that low-frequency seismic noise ($35\text{–}60\text{ Hz}$) does not dominate the cross-product, and filtered to the $35\text{–}350\text{ Hz}$ LIGO sensitivity band. The L1 strain array is shifted relative to H1 by $\Delta \tau = -6.9\text{ ms}$ ($-28$ samples at $4096\text{ Hz}$), and we extract:
1. **Event Window:** A $0.12\text{ s}$ window centered at $t_{\text{event}} = 16.422\text{ s}$, capturing the primary inspiral-merger-ringdown chirp.
2. **Off-Event Background Noise Windows:** Non-overlapping $0.12\text{ s}$ windows tiled across the remaining segment, excluding $1.0\text{ s}$ at both boundaries (to eliminate filter edge transients) and a $\pm 1.5\text{ s}$ safety buffer around $t_{\text{event}} = 16.422\text{ s}$ (yielding $n = 223$ independent background noise windows).

For each window $i$, we compute:
$$|r_i| = \left| \frac{\sum_{k=1}^{N} (x_{i,k} - \bar{x}_i)(y_{i,k} - \bar{y}_i)}{\sqrt{\sum_{k=1}^{N} (x_{i,k} - \bar{x}_i)^2} \sqrt{\sum_{k=1}^{N} (y_{i,k} - \bar{y}_i)^2}} \right|$$

Because a Shapiro–Wilk normality test rejects Gaussianity for the bounded, right-skewed background distribution $\{|r_i|\}_{i=1}^{223}$ ($p < 0.0001$), we compute a non-parametric empirical $p$-value directly from the background sample:
$$p_{\text{emp}} = \frac{k}{n}, \qquad p_{\text{upper}} = \frac{k + 1}{n + 1}$$
where $k$ is the number of background windows satisfying $|r_{\text{noise}, i}| \ge |r_{\text{event}}|$, and $p_{\text{upper}}$ provides the conservative Laplace upper bound when $k = 0$.

### Spectrogram Analysis
To track how the gravitational-wave signal frequency evolves over time, Short-Time Fourier Transform (STFT) power spectrograms (`scipy.signal.spectrogram`, Hann window, 90% overlap) are computed on 35–350 Hz zero-phase Butterworth bandpass-filtered `H1` and `L1` strain data (`src/spectrogram.py`, using `src.load_data.load_detector` and `src.signal_filtering.butterworth_bandpass`).

Unlike the statistical correlation pipeline (`src/statistics.py`), which applies frequency-domain Power Spectral Density (PSD) whitening (`filter.whitening: true`) prior to cross-detector time-lag correlation, the spectrogram pipeline operates on unwhitened bandpass-filtered strain and normalizes each STFT frequency bin by its off-event temporal median power ($\text{dB}$ excess above background). Per-frequency-bin median normalization equalizes LIGO's strongly colored noise floor and suppresses narrowband stationary instrumental lines while remaining robust against brief non-stationary background glitches.

To prevent signal leakage into the background baseline, the central event region $[-1.5\text{ s},\,+1.5\text{ s}]$ around `GPS 1126259462.422` (`analysis.background_buffer_seconds` in `config.yaml`) and boundary filter transients within `analysis.edge_trim_seconds` ($1.0\text{ s}$) are excluded, and only STFT windows whose full temporal span $[t_k - T_{\text{win}}/2,\, t_k + T_{\text{win}}/2]$ does not overlap the excluded regions are used to estimate the background median. Two window lengths are compared locally (`results/figures/`):
- **Short window (`nperseg = 256`, 62.5 ms, $\Delta f = 16.0\text{ Hz}$):** `results/figures/spectrogram_gw150914_short_win256.png`
- **Long window (`nperseg = 1024`, 250.0 ms, $\Delta f = 4.0\text{ Hz}$):** `results/figures/spectrogram_gw150914_long_win1024.png`

## Results and Discussion

### Noise Characterization and Filtering

Welch ASD estimates for the full 32-second records are summarized below; values are median ASD in units of $10^{-24}$ strain$/\sqrt{\mathrm{Hz}}$:

| Band (Hz) | H1 | L1 | L1/H1 |
| :--- | ---: | ---: | ---: |
| 20–300 | 8.524 | 8.998 | 1.056 |
| 35–250 | 8.406 | 9.161 | 1.090 |

Livingston has a slightly higher median ASD than Hanford in both bands. In the separate 20–300 Hz bandpass trial, the standard deviation of the calibrated H1 series decreased from $2.20\times10^{-19}$ to $1.55\times10^{-21}$; for L1 it decreased from $2.34\times10^{-19}$ to $2.36\times10^{-21}$. These are whole-record amplitude statistics, not signal-to-noise estimates.

### Detector Comparison

The raw H1 and L1 strain series are compared in `results/detector_comparison/raw_strain_h1_l1.png`. Both calibrated records are dominated by low-frequency noise, which motivates the filtering and whitening stages. The data-quality and injection masks are inspected separately by `simulation/inspect_ligo_data.py`.

### Time-Frequency Spectrogram Comparison (GW150914)
Both `H1` and `L1` spectrograms exhibit a concentrated burst of excess power above the stationary spectral background aligned with the GW150914 coalescence reference time (`GPS 1126259462.422`), illustrating the fundamental STFT time-frequency uncertainty trade-off ($\Delta t \cdot \Delta f \gtrsim \frac{1}{4\pi}$):
- **Short analysis window (`nperseg = 256`, 62.5 ms, $\Delta f = 16.0\text{ Hz}$):** Confines the merger transient tightly in time within roughly $\pm 0.04\text{ s}$ of `GPS 1126259462.422` in both detectors (reaching $\sim 12\text{–}14\text{ dB}$ normalized excess power in `H1` and $\sim 10\text{–}13\text{ dB}$ in `L1`), but smears energy vertically across $\sim 60\text{–}260\text{ Hz}$ so the upward chirp sweep appears nearly vertical.
- **Long analysis window (`nperseg = 1024`, 250.0 ms, $\Delta f = 4.0\text{ Hz}$):** Provides four times finer frequency spacing, separating lower-frequency inspiral power ($\sim 40\text{–}100\text{ Hz}$ just before $t = 0$) from higher-frequency merger power ($\sim 130\text{–}250\text{ Hz}$), at the cost of smearing the transient horizontally across roughly $\pm 0.13\text{ s}$ because a single $250\text{ ms}$ window spans the entire late inspiral and merger.

### Statistical Coincidence Results (GW150914)

The summary statistics comparing the GW150914 event window against the $n = 223$ off-event background noise windows are saved in `results/tables/statistics_summary.csv` and summarized below:

| Metric | Value |
| :--- | :--- |
| Analysis Window Length ($\Delta t$) | $0.12\text{ s}$ ($492$ samples) |
| Applied Inter-Detector Time Shift ($\Delta \tau$) | $-6.90\text{ ms}$ |
| **Event Window Correlation ($|r_{\text{event}}|$)** | **$0.7181$** |
| Background Noise Windows Count ($n$) | $223$ |
| Background Noise Mean $\pm$ SD | $0.0933 \pm 0.0707$ |
| Background Noise Median | $0.0775$ |
| Background Noise Maximum ($|r_{\text{max}}|$) | $0.3226$ |
| Shapiro–Wilk Normality Test ($p_{\text{Shapiro}}$) | $< 0.0001$ |
| Windows Exceeding Event ($k$) | $0$ of $223$ |
| **Empirical $p$-Value ($p_{\text{emp}}$)** | **$0.0000$ ($p < 0.0045$)** |

![GW150914 Event Window vs. Background Noise Correlation](results/figures/event_vs_background.png)
*Figure 1: Distribution of absolute Pearson correlation coefficients $|r|$ across $n = 223$ off-event background noise windows compared with the GW150914 event window ($|r| = 0.7181$, $p < 0.0045$).*

- **Strong Coherent Signal at Physical Lag:** At $\Delta \tau = -6.9\text{ ms}$, H1 and L1 exhibit a strong linear correlation of $|r_{\text{event}}| = 0.7181$, exceeding the background noise mean ($0.0933 \pm 0.0707$) by more than $8.8$ standard deviations and more than doubling the maximum background correlation ($0.3226$). Reversing the sign of the delay ($\Delta \tau = +6.9\text{ ms}$) reduces the event-window correlation to $|r| = 0.0532$ ($p = 0.7130$), confirming directional propagation from Livingston to Hanford.
- **Rejection of the Null Hypothesis:** Zero out of $223$ background noise windows reached or exceeded $|r_{\text{event}}| = 0.7181$, yielding $p_{\text{emp}} = 0.0000$ with a conservative upper bound of $p < 0.0045$ ($\frac{1}{224}$). Since $p < 0.0045 \ll \alpha = 0.05$, we reject $H_0$.

## Repository Structure

```text
gravitational-wave-analysis/
├── simulation/       # Interactive black hole simulation
│   ├── css/          # Styling
│   ├── js/           # Physics and visualization
│   ├── tests/        # JavaScript tests
│   ├── index.html    # Simulation entry point
│   └── README.md
├── src/              # Python scientific analysis
├── tests/            # Python tests
├── data/             # Scientific datasets
│   ├── raw/
│   └── processed/
├── results/          # Generated scientific outputs
│   ├── figures/
│   └── tables/
├── paper/            # Scientific paper
├── README.md
└── .gitignore
```

## Installation and Requirements

The scientific Python environment is pinned in `environment.yml`:

```bash
conda env create -f environment.yml
conda activate gw-analysis
```

The interactive simulation needs a modern browser and Python 3 for the local web server; Node.js is needed for the JavaScript tests. The raw GW150914 files are downloaded and checksum-verified automatically by the `download_data` Snakemake rule.

## Reproducing the Results

From the repository root, after activating the environment:

```bash
snakemake --cores 1
```

This runs the full analysis workflow: dataset acquisition and verification, synthetic inspiral analysis, noise characterization, filtering and whitening trials, detector comparison, statistical correlation, and the short- and long-window STFT spectrograms. Generated figures and tables are written under `results/`.

The manuscript is built with:

```bash
cd paper
latexmk -pdf main.tex
```

## Running Tests

- Python tests:

  ```bash
  python -m pytest -q
  ```

- JavaScript simulation tests:

  ```bash
  node --test simulation/tests/physics.test.cjs simulation/tests/audio.test.cjs
  ```

## Team Contributions

- **A. Habibzada (integration):** Interactive simulation, workflow integration, shared configuration, automated tests, and manuscript assembly.
- **R. Jabrayilov (CE1):** Inspiral physics, the synthetic waveform export, and the simulation analysis and plot.
- **Y. Shekerov (CE2):** Spectral noise analysis, Butterworth filtering and band comparisons, whitening trials, and the corresponding results.
- **A. Sidorov (CE3):** Inter-detector alignment, whitening integration, sliding-window Pearson correlation, empirical rank statistic, and statistical tests.
- **I. Talibov (GE):** GWOSC data loading and validation, raw-strain inspection, and the H1–L1 detector comparison.
- **M. Quliyev (PE):** STFT spectrogram pipeline, event-free background normalization, window-size comparison figures, tests, and spectrogram interpretation.

## Limitations

- **Sample Size Resolution in Statistical Testing:** Because the public GWOSC strain segment spans $32\text{ s}$, dividing the off-event region into non-overlapping $0.12\text{ s}$ windows limits the empirical $p$-value resolution to $1 / (n + 1) \approx 0.0045$. Extending background estimation via time-slide analysis across multi-hour LIGO observing runs would enable tighter significance bounds (e.g., $> 5\sigma$).
- **Independent detector normalization:** `H1` and `L1` spectrograms are normalized independently against each detector's own background median rather than combined coherently, discarding cross-detector phase consistency and the $\sim 6.9\text{ ms}$ inter-detector propagation delay.
- **Color-scale clipping:** Clamping normalized excess power to $[0,\,14]\text{ dB}$ suppresses sub-median noise troughs and saturates bright peaks above $14\text{ dB}$, improving visual contrast of the chirp track while masking true peak signal-to-noise ratios.
- **Spectral interpolation and window overlap:** Using 90% STFT overlap together with Gouraud shading (`shading="gouraud"`) interpolates discrete time-frequency cells into smooth contours, which can visually suggest finer time-frequency localization than the true resolution limit set by the analysis window duration.
- **No standalone detection significance:** Single-event time-frequency spectrograms serve as qualitative diagnostic visualizations and do not by themselves establish statistical detection significance or false-alarm probability; quantitative significance requires coherent multi-detector correlation against time-shifted background trials (`src/statistics.py`).

## References

- Abbott, B. P., et al. (2016). [Observation of Gravitational Waves from a Binary Black Hole Merger](https://doi.org/10.1103/PhysRevLett.116.061102). *Physical Review Letters*, 116, 061102.
- [Gravitational Wave Open Science Center — GW150914](https://gwosc.org/events/GW150914/)

## AI Use Disclosure

- **Statistical Analysis (`src/statistics.py`, `tests/test_statistics.py`):** In accordance with course academic integrity guidelines, an AI assistant (Gemini) was used during code development and debugging to structure defensive input validation (`ValueError` boundary checks), array-clamping safeguards (`max`/`min` index bounds in window extraction and PSD floor clamping), spectral whitening integration (`_whiten_strain`), and `pytest` unit-test boilerplate. All statistical hypotheses, methodological choices, parameter settings, and physical interpretations were verified and validated by the author.

## License

[Back to Table of Contents](#table-of-contents)
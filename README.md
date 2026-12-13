# Gravitational Wave Analysis

**Recovering GW150914 from Noise: A Computational Investigation**

**Authors:** Aykhan Habibzada, Ravan Jabrayilov, Aleksandr Sidorov, Ilkin Talibov, Murad Quliyev, Yusuf Shekerov

Computer Science for Physics and Chemistry (CSPC) · French-Azerbaijani University (UFAZ), Baku, Azerbaijan

This project investigates how standard computational methods can recover evidence of the first directly detected gravitational-wave event, GW150914, from public LIGO detector measurements. It combines an interactive binary black hole simulation with a Python analysis pipeline for noise characterization, filtering, whitening, time-frequency analysis and inter-detector correlation.

The objective is to study an established event, not to claim a new discovery or reproduce the full LIGO detection significance. The analysis is configured through `config.yaml` and automated using Snakemake.

## Contents

- [Research question](#research-question)
- [Dataset](#dataset)
- [Installation](#installation)
- [Reproducing the analysis](#reproducing-the-analysis)
- [Interactive simulation](#interactive-simulation)
- [Scientific methods](#scientific-methods)
- [Results](#results)
- [Limitations](#limitations)
- [Running tests](#running-tests)
- [Building the paper](#building-the-paper)
- [Repository structure](#repository-structure)
- [Team contributions](#team-contributions)
- [AI use disclosure](#ai-use-disclosure)
- [References](#references)
- [License](#license)

## Research question

Can standard signal-processing and statistical methods recover evidence of GW150914 from the public 32-second Hanford and Livingston strain recordings, and how does the correlation between the detectors at the known event time compare with nearby background windows?

The investigation connects three complementary components: a physical model explaining the expected inspiral chirp, signal processing revealing time-frequency structure, and a numerical comparison of the event with local background measurements.

## Dataset

The primary dataset is the public GW150914 strain data from the **[Gravitational Wave Open Science Center (GWOSC)](https://gwosc.org/events/GW150914/)**. The same dataset source is cited in the research paper.

GW150914 was observed on September 14, 2015, at an estimated luminosity distance of approximately 1.3 billion light-years. The original discovery paper reported a frequency evolution of approximately 35–250 Hz, a peak strain of approximately $10^{-21}$, and component black hole masses of approximately 36 and 29 solar masses. Its matched-filter search recovered the signal with a signal-to-noise ratio of 24 and a detection significance exceeding $5.1\sigma$ [1].

| Property | Value |
| --- | --- |
| Detectors | Hanford (H1), Livingston (L1) |
| Data release | V2 |
| Recording duration | 32 s per detector |
| Sampling frequency | 4096 Hz |
| Samples per detector | 131,072 |
| Start GPS time | 1126259446 |
| Analysis reference GPS time | 1126259462.422 |
| Time relative to recording start | 16.422 s |
| Format | HDF5; calibrated dimensionless strain and associated metadata |

The raw recordings are stored locally in `data/raw/`:

- `H-H1_LOSC_4_V2-1126259446-32.hdf5`
- `L-L1_LOSC_4_V2-1126259446-32.hdf5`

The workflow automatically acquires the missing recordings and verifies them against recorded MD5 checksums. The data loader checks finite strain values and the expected sampling frequency. The inspection logs report that the main data-quality mask is fully set for all 32 seconds in both detectors. The L1 injection mask does not assert the absence of continuous-wave hardware injections, and the mask alone does not establish their effect on this analysis. These checks are not a substitute for a complete detector-quality investigation.

A raw-strain comparison of the two detectors is generated as a diagnostic; both calibrated series are dominated by low-frequency noise, which motivates the filtering and whitening stages.

A separate dataset, `data/coalescence_export.csv`, contains the time series exported from the interactive simulation. It is synthetic and is used for physical illustration, not as measured detector strain or a matched-filter template.

## Installation

The scientific workflow uses Python 3.11.9, NumPy, SciPy, Matplotlib, pandas, h5py, pytest and Snakemake. Primary Python dependency versions are pinned in `environment.yml`.

Prerequisites:

- Git and Conda (or a compatible environment manager).
- Internet access for initial environment creation and dataset acquisition.
- Node.js for JavaScript tests.
- A WebGL-capable browser for the interactive simulation.
- A LaTeX installation with `latexmk` and the `acmart` document class to build the paper locally.

Clone the repository and create the environment:

```bash
git clone https://github.com/Newgenzzz/gravitational-wave-analysis.git
cd gravitational-wave-analysis
conda env create -f environment.yml
conda activate gw-analysis
```

If the environment already exists, activate it instead of creating it again. Confirm the active Python and Snakemake installations:

```bash
python --version
snakemake --version
```

The environment specifies Python 3.11.9 and Snakemake 8.25.5. If your shell still resolves Python to the system interpreter after activation, check `command -v python` and your PATH ordering. On Bash-compatible shells, `export PATH="$CONDA_PREFIX/bin:$PATH"` can restore the correct priority for the current session.

## Reproducing the analysis

From the repository root, with the environment active:

```bash
snakemake --cores 1
```

For the exact run reported in the manuscript, check out commit `189a6ae` first:

```bash
git checkout 189a6ae
snakemake --cores 1
```

Snakemake manages the analysis dependencies and generates the declared outputs. The workflow covers data acquisition, synthetic inspiral analysis, detector comparison, spectral noise characterization, filter design and comparison, whitening trials, inter-detector correlation and both spectrogram window sizes.

To inspect the execution plan without running the analysis:

```bash
snakemake --cores 1 -n
```

Analysis settings, including the event reference time, correlation lag, frequency band and background exclusions, are centralized in `config.yaml`. The individual experiments use their documented parameters; in particular, the filtering comparison and correlation analysis use different frequency bands.

Generated results are stored under `results/`. The main outputs used in the paper are:

| Output | Description |
| --- | --- |
| `results/figures/simulation_plot.png` | Synthetic waveform and frequency evolution |
| `results/yusuf_noise_analysis/asd_20_300_hz.png` | Detector amplitude spectral density |
| `results/yusuf_noise_analysis/noise_band_summary.csv` | Median ASD comparisons |
| `results/figures/spectrogram_gw150914_short_win256.png` | Short-window spectrograms |
| `results/figures/spectrogram_gw150914_long_win1024.png` | Long-window spectrograms |
| `results/figures/event_vs_background.png` | Event correlation compared with background windows |
| `results/tables/statistics_summary.csv` | Numerical correlation results |

Generated files may not be present immediately after cloning the repository. Run Snakemake before attempting to open them. Older output directories from previous runs should not be confused with the current workflow outputs.

The reported manuscript run used commit `189a6ae` and completed 11 scheduled Snakemake jobs. The checksum-verified recordings were already present, so that run did not exercise the download rule. Both spectrogram window sizes were generated.

## Interactive simulation

The interactive simulation is implemented in HTML, CSS, JavaScript and WebGL. It illustrates the inspiral of two black holes and appends an illustrative ringdown after the prescribed strong-field cutoff. It does not numerically solve the full relativistic merger.

For Linux or macOS, start a local server from the repository root:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, use:

```powershell
py -m http.server 8000 --bind 127.0.0.1
```

Open **[http://localhost:8000/simulation/](http://localhost:8000/simulation/)** in a modern browser. Keep the server running while using the simulation; press `Ctrl+C` to stop it.

If the page is blank, check WebGL support and browser hardware acceleration. If port 8000 is occupied, use another port, such as 8080, in both the command and the browser address. Audio may require an initial interaction with the page.

See the [simulation documentation](simulation/README.md) for additional details.

## Scientific methods

### Physical model

For a circular binary with masses $m_1$ and $m_2$, total mass $M=m_1+m_2$ and orbital separation $r$, the leading-order gravitational-wave frequency is

$$
f_{\mathrm{GW}}=\frac{1}{\pi}\sqrt{\frac{GM}{r^3}}.
$$

The circular-orbit quadrupole approximation [5] gives the separation evolution

$$
\frac{dr}{dt}=-\frac{64G^3m_1m_2M}{5c^5r^3}.
$$

As gravitational radiation removes orbital energy, the separation decreases and the frequency increases, producing a chirp. The chirp mass is

$$
\mathcal{M}=\frac{(m_1m_2)^{3/5}}{(m_1+m_2)^{1/5}}.
$$

The example simulation export uses component masses of approximately 35.98 and 29.02 solar masses. The corresponding chirp mass is approximately 28.1 solar masses. The script `simulation/simulation_analysis.py` analyzes the exported waveform and frequency evolution. Its normalized waveform is not a calibrated prediction of the measured LIGO strain.

### Noise characterization and filtering

The measured strain can be represented schematically as $s_i(t)=h_i(t)+n_i(t)$, where $h_i$ is the detector response to the gravitational-wave signal and $n_i$ is noise.

The spectral noise analysis uses Welch PSD estimates with Hann windows of 16,384 samples and 8,192 samples of overlap. The amplitude spectral density (ASD) is the square root of the PSD. The full 32-second recordings are used, so these estimates include the event.

The Butterworth filtering experiments compare 20–300 Hz and 35–250 Hz passbands. The filter is implemented in second-order sections and applied forward and backward using SciPy's `sosfiltfilt` to avoid net phase delay. The design parameter is `N=4`, corresponding to an eighth-order bandpass before the forward-backward application. Filter design, cutoff choices and edge effects are examined separately.

For the correlation experiment, the detectors are whitened before applying a 35–350 Hz bandpass. Whitening divides Fourier components by the square root of the estimated noise PSD, reducing the dominance of frequencies with higher noise power. The correlation-stage Welch PSD uses 4096-sample Hann windows with half-window overlap. The resulting whitened waveform is no longer calibrated strain.

### Time-frequency analysis

The spectrogram module (`src/spectrogram.py`) applies the 35–350 Hz bandpass to unwhitened strain and computes power spectrograms using Hann windows and approximately 90% overlap.

| Window | Samples | Duration | Fourier-bin spacing |
| --- | ---: | ---: | ---: |
| Short | 256 | 62.5 ms | 16 Hz |
| Long | 1024 | 250 ms | 4 Hz |

The duration is $N/f_s$ and the Fourier-bin spacing is $f_s/N$. Bin spacing is not the same as the full spectral resolving power of the Hann window.

Each frequency bin is normalized by the median power across eligible background STFT windows. The background excludes the central event region (±1.5 s) and the one-second boundary regions, accounting for the full duration of each STFT window. The displayed power ratio is

$$
10\log_{10}\left(\frac{P}{P_{\mathrm{med}}}\right).
$$

This relative-power normalization differs from the PSD whitening used by the correlation module. Each detector is normalized independently.

### Inter-detector correlation

The statistical analysis (`src/statistics.py`) compares the similarity of the two whitened, bandpass-filtered recordings at the known event time with the similarity measured in nearby background windows.

The configured lag is −6.9 ms, corresponding to Livingston receiving the signal earlier than Hanford under the adopted sign convention. At 4096 Hz this is rounded to −28 samples, giving an applied lag of approximately −6.84 ms. Non-overlapping ends are discarded.

The event window contains 492 samples (approximately 0.12 s). Background windows use the same length and lag, excluding one second at each aligned boundary and a ±1.5 s region around the event. Background windows do not overlap, although their statistical independence is not established.

For paired samples $x_j$ and $y_j$, the similarity statistic is the absolute Pearson correlation coefficient:

$$
R=\left|\frac{\sum_j(x_j-\bar{x})(y_j-\bar{y})}{\sqrt{\sum_j(x_j-\bar{x})^2\sum_j(y_j-\bar{y})^2}}\right|.
$$

The absolute value accommodates either relative polarity. Let $B$ be the number of background windows and $k$ the number with $R$ at least as large as the event statistic. We report the observed exceedance fraction and the add-one rank statistic:

$$
\frac{k}{B},\qquad q=\frac{k+1}{B+1}.
$$

The add-one statistic provides a nonzero descriptive comparison when no background window exceeds the event. It is not treated as a calibrated detection probability or a confidence bound. A Shapiro–Wilk test is also applied to the background correlation values as a diagnostic of normality; it is not needed to compute the rank statistic.

## Results

The values below correspond to the recorded analysis outputs and the numerical results reported in the manuscript.

### Noise characterization

Median ASD values from the 32-second recordings, in units of $10^{-24}$ strain per square root hertz:

| Frequency band | H1 | L1 | L1/H1 |
| --- | ---: | ---: | ---: |
| 20–300 Hz | 8.524 | 8.998 | 1.056 |
| 35–250 Hz | 8.406 | 9.161 | 1.090 |

Livingston has a slightly higher median ASD within both bands in this particular recording. In the separate 20–300 Hz filtering trial, the whole-record strain standard deviations changed as follows:

| Detector | Before filtering | After filtering |
| --- | ---: | ---: |
| H1 | $2.20\times10^{-19}$ | $1.55\times10^{-21}$ |
| L1 | $2.34\times10^{-19}$ | $2.36\times10^{-21}$ |

The decrease indicates that much of the original variation lies outside the retained frequency band. It does not by itself measure an improvement in signal-to-noise ratio.

### Time-frequency structure

The spectrogram comparison shows enhanced transient power near the known event time in both detectors. The short window provides better temporal localization, while the long window provides more closely spaced frequency bins at the cost of spreading the transient over a longer interval. This illustrates the time-frequency trade-off.

After reproducing the workflow, inspect the [short-window spectrogram](results/figures/spectrogram_gw150914_short_win256.png) and [long-window spectrogram](results/figures/spectrogram_gw150914_long_win1024.png) locally. The color scale represents power relative to the per-detector spectral median, not absolute strain power or SNR.

### Event versus background

| Statistic | Value |
| --- | ---: |
| Configured lag | −6.9 ms |
| Applied lag | −6.84 ms |
| Window duration | 0.12 s |
| **Event absolute Pearson correlation** | **0.7181** |
| Background windows | 223 |
| Background mean | 0.0933 |
| Background standard deviation | 0.0707 |
| Background median | 0.0775 |
| Background maximum | 0.3226 |
| Background exceedances | 0 of 223 |
| Observed exceedance fraction | 0 |
| Add-one rank statistic | 0.0045 (rounded) |

The event correlation is larger than every sampled background correlation. The observed exceedance fraction is zero and the add-one statistic is $1/224\approx0.00446$. This supports the recovery of a known event within the selected data segment; it is not an independent astrophysical detection. It does not establish that the true exceedance probability is zero or below 0.0045.

The Shapiro–Wilk p-value is reported as 0.0000 after rounding in the generated CSV (less than 0.0001). The exact unrounded value is not available in that output. Under the test assumptions, this is evidence against a normal model for the background correlation distribution.

The corresponding histogram is generated at `results/figures/event_vs_background.png`. Its source values are recorded in `results/tables/statistics_summary.csv`.

## Limitations

- **Known event and selected settings:** The event time, alignment lag and analysis band are informed by prior observations. The analysis is a case study, not a blind search for unknown events.
- **Finite local background:** Only 223 background windows are available. Non-overlap does not guarantee independence, and filtering and shared noise conditions may introduce dependencies. The add-one rank statistic cannot be converted into LIGO's original detection significance or a search-wide false-alarm rate.
- **Noise estimation:** The PSD used for whitening includes the event, and the data-quality and injection metadata have not been exhaustively investigated.
- **Spectrogram normalization:** Independently normalized detectors cannot be compared by absolute power using their colors. The 0–14 dB display range clips sub-median values and bright peaks; Gouraud interpolation smooths the displayed cells without adding information or improving resolution.
- **Synthetic physics:** The circular, leading-order inspiral approximation becomes inadequate near merger. The appended ringdown is illustrative; the model is not used to infer astrophysical parameters from the measured data.

Future extensions could use longer off-event data, time-shifted detector pairs and predefined sensitivity comparisons across passbands, whitening settings and window lengths. These would provide a more extensive evaluation of the influence of noise and analysis choices.

## Running tests

With the Conda environment active, run from the repository root:

```bash
python -m pytest -q
node --test simulation/tests/*.test.cjs
```

In the latest reported local verification, **17 Python tests and 5 JavaScript tests passed**. The JavaScript tests cover selected physics calculations, deterministic CSV generation, waveform continuity, playback and audio behavior.

A successful Snakemake dry run indicates that requested outputs are present and considered up to date; it is not, on its own, proof of a fresh end-to-end reproduction. A full reproduction should be checked separately on a clean checkout.

## Building the paper

The manuscript uses the course's ACM two-column LaTeX template. Run the analysis first, then copy the generated plots into the paper directory. From the repository root:

```bash
mkdir -p paper/figures
cp results/yusuf_noise_analysis/asd_20_300_hz.png paper/figures/
cp results/figures/simulation_plot.png paper/figures/
cp results/figures/spectrogram_gw150914_short_win256.png paper/figures/
cp results/figures/spectrogram_gw150914_long_win1024.png paper/figures/
cp results/figures/event_vs_background.png paper/figures/
cd paper
latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex
```

The compiled manuscript is `paper/main.pdf` (relative to the repository root). The analysis workflow generates the scientific outputs; manuscript assembly is a separate LaTeX step. Check that all four figures (five image files) are loaded and that the paper meets the course page limit.

## Repository structure

```text
gravitational-wave-analysis/
├── config.yaml             # Shared analysis configuration
├── environment.yml         # Pinned Python dependencies
├── Snakefile               # Scientific workflow
├── simulation/             # Interactive simulation and analysis experiments
│   ├── css/
│   ├── js/
│   ├── tests/              # JavaScript tests
│   ├── index.html
│   └── README.md
├── src/                    # Shared Python analysis modules
├── tests/                  # Python tests
├── data/                   # Synthetic export and local detector data
│   ├── raw/
│   └── processed/
├── results/                # Generated figures and tables
├── paper/                  # LaTeX manuscript and figures
├── README.md
├── .gitignore
└── LICENSE
```

## Team contributions

Author order and contribution summaries below follow the manuscript.

| Member / role | Contribution |
| --- | --- |
| A. Habibzada (CS) | Conceptualization, project administration, interactive simulation development, software architecture, scientific workflow integration, reproducibility automation, software testing, validation and manuscript preparation |
| R. Jabrayilov (CE1) | Inspiral physics and synthetic analysis |
| A. Sidorov (CE3) | Inter-detector statistical comparison |
| I. Talibov (GE) | Dataset loading and detector comparison |
| M. Quliyev (PE) | STFT and window-size comparison |
| Y. Shekerov (CE2) | Spectral noise analysis, filtering and whitening |

### CE2 — Spectral Noise Analysis and Signal Filtering

I developed the signal-processing components for investigating detector noise and filtering the H1 and L1 gravitational-wave recordings.

My main contributions included:

- **Noise analysis:** Used Welch's method to estimate the power spectral density (PSD), calculated amplitude spectral density (ASD), and investigated prominent noise peaks in both detectors.
- **Butterworth filtering:** Implemented fourth-order Butterworth band-pass filtering using second-order sections and forward-backward filtering (`sosfiltfilt`).
- **Filter comparison:** Compared the 20–300 Hz and 35–250 Hz frequency bands and evaluated their effects on the detector signals.
- **Signal-processing validation:** Created synthetic multi-frequency and chirp experiments to test the filtering behavior and wrote Python tests for the signal-processing functions.
- **Whitening experiment:** Conducted an additional whitening trial to investigate the detector signals in the frequency domain. The whitened data were used for visualization and are not calibrated strain measurements.

I also generated before-and-after filtering plots, ASD comparisons, frequency-response plots and CSV summaries of the noise analysis and filtering results.

### CE2 — Data Sources, Technical References and AI Assistance

**Data source:** The H1 and L1 gravitational-wave strain recordings were obtained from the GW150914 dataset published by the Gravitational Wave Open Science Center (GWOSC) [4]. The files were downloaded from a Zenodo mirror [10], which identifies GWOSC as the original source and provides matching MD5 checksums.

**Technical references:** The GWOSC signal-processing tutorial [3] was used as a reference for understanding PSD, ASD, filtering and whitening. SciPy documentation was also consulted for Welch's method [7], Butterworth filter design [8] and forward-backward filtering with `sosfiltfilt` [9].

**AI assistance:** ChatGPT (OpenAI) was used as a supplementary tool, particularly for understanding, implementing and debugging the Butterworth band-pass filtering process using second-order sections and forward-backward filtering. It also helped with understanding parts of the code and testing process. I ran the scripts, generated the plots, checked the numerical results and reviewed the outputs myself. AI assistance was partial and did not replace my own work.

## AI use disclosure

Gemini was used for brainstorming and for generating new ideas for the project. ChatGPT was used to assist with the development of the black hole simulation.

## References

1. Abbott, B. P., et al. (2016). [Observation of Gravitational Waves from a Binary Black Hole Merger](https://doi.org/10.1103/PhysRevLett.116.061102). *Physical Review Letters*, 116, 061102.
2. Abbott, B. P., et al. (2020). [A guide to LIGO–Virgo detector noise and extraction of transient gravitational-wave signals](https://doi.org/10.1088/1361-6382/ab685e). *Classical and Quantum Gravity*, 37, 055002.
3. [GWOSC — Signal processing with GW150914 open data](https://gwosc.org/s/events/GW150914/GW150914_tutorial.html).
4. [Gravitational Wave Open Science Center — GW150914 event data](https://gwosc.org/events/GW150914/).
5. Peters, P. C. (1964). [Gravitational Radiation and the Motion of Two Point Masses](https://doi.org/10.1103/PhysRev.136.B1224). *Physical Review*, 136, B1224–B1232.
6. Virtanen, P., et al. (2020). [SciPy 1.0: Fundamental Algorithms for Scientific Computing in Python](https://doi.org/10.1038/s41592-019-0686-2). *Nature Methods*, 17, 261–272.
7. SciPy Developers. *scipy.signal.welch — Estimate power spectral density using Welch's method.* https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.welch.html
8. SciPy Developers. *scipy.signal.butter — Butterworth digital and analog filter design.* https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.butter.html
9. SciPy Developers. *scipy.signal.sosfiltfilt — Forward-backward filtering using second-order sections.* https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.sosfiltfilt.html
10. LIGO Scientific Collaboration and Virgo Collaboration. *LIGO Gravitational Wave Strain Data — GW150914 and GW170817 Events.* Zenodo. https://zenodo.org/records/16284550

## License

See [LICENSE](LICENSE) for the repository's software license. The GWOSC data are provided separately under the data provider's applicable terms.

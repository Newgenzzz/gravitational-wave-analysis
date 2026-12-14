# Gravitational Wave Analysis

**Recovering GW150914 from Noise: A Computational Investigation**

**Authors:** Aykhan Habibzada, Ravan Jabrayilov, Aleksandr Sidorov, Ilkin Talibov, Murad Guliyev, Yusuf Shekerov

Computer Science for Physics and Chemistry (CSPC) · French-Azerbaijani University (UFAZ), Baku, Azerbaijan

This project examines how standard signal-processing methods recover evidence of GW150914 from public LIGO strain recordings. A Snakemake workflow characterizes detector noise, generates spectrograms, and compares the correlation at the known event time with correlations in nearby background windows. An interactive binary black hole simulation illustrates the inspiral that produces the characteristic chirp.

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

How does the correlation between Hanford and Livingston at the known time of GW150914 compare with correlations in nearby background windows from the same 32-second recordings?

## Dataset

The analysis uses public Hanford and Livingston strain recordings from the [Gravitational Wave Open Science Center (GWOSC)](https://gwosc.org/events/GW150914/).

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

The workflow downloads missing recordings and verifies their MD5 checksums. The data loader checks for finite strain values and confirms the expected sampling frequency. The inspection logs show that the main data-quality mask is set throughout both recordings. The L1 injection mask leaves the presence and impact of continuous-wave hardware injections unresolved.

The raw-strain comparison shows that low-frequency noise dominates both recordings, motivating the filtering and whitening steps. The separate file `data/synthetic_inspiral.csv` contains a synthetic waveform from the interactive simulation for illustrating inspiral physics.

## Installation

The workflow uses Python 3.11.9 and Snakemake 8.25.5. The analysis and test dependencies are pinned in [environment.yml](environment.yml).

Prerequisites:

- Git and Conda (or a compatible environment manager).
- Internet access for initial environment creation and dataset acquisition.
- Node.js for JavaScript tests.
- A WebGL-capable browser for the interactive simulation.
- A LaTeX installation with `latexmk` and the `acmart` document class to build the paper locally.

Clone the repository and create the environment:

```bash
git clone [https://github.com/Newgenzzz/gravitational-wave-analysis.git](https://github.com/Newgenzzz/gravitational-wave-analysis.git)
cd gravitational-wave-analysis
conda env create -f environment.yml
conda activate gw-analysis
```

If the environment already exists, activate it instead of creating it again. Confirm the active Python and Snakemake installations:

```bash
python --version
snakemake --version
```

If either version differs, check that the `gw-analysis` environment is active and that your shell resolves both commands from it.

## Reproducing the analysis

From the repository root, with the environment active:

```bash
snakemake --cores 1
```

For the exact run reported in the manuscript, check out commit `189a6ae` first:

```bash
git switch --detach 189a6ae
snakemake --cores 1
```

The workflow covers data acquisition, synthetic inspiral analysis, detector comparison, noise characterization, filter experiments, whitening, inter-detector correlation, and spectrogram generation.

To inspect the execution plan without running the analysis:

```bash
snakemake --cores 1 -n
```

Shared settings such as the event time, correlation lag, and background exclusions are defined in [config.yaml](config.yaml). The filter comparison and correlation analysis use the passbands described under [Scientific methods](#scientific-methods).

Generated results are stored under `results/`. The main outputs used in the paper are:

| Output | Description |
| --- | --- |
| `results/figures/simulation_plot.png` | Synthetic waveform and frequency evolution |
| `results/noise_analysis/asd_20_300_hz.png` | Detector amplitude spectral density |
| `results/noise_analysis/noise_band_summary.csv` | Median ASD comparisons |
| `results/figures/spectrogram_gw150914_short_win256.png` | Short-window spectrograms |
| `results/figures/spectrogram_gw150914_long_win1024.png` | Long-window spectrograms |
| `results/figures/event_vs_background.png` | Event correlation compared with background windows |
| `results/tables/statistics_summary.csv` | Numerical correlation results |

Run Snakemake to generate these files locally. If you checked out the manuscript commit, use the output paths in that commit’s README when building the paper.

The reported manuscript run used commit `189a6ae` and completed 11 scheduled Snakemake jobs. The checksum-verified recordings were already present, so that run did not exercise the download rule. Both spectrogram window sizes were generated.

## Interactive simulation

**Black Hole Merger Simulation** is implemented in HTML, CSS, JavaScript and WebGL. It illustrates the inspiral of two black holes and appends an illustrative ringdown after the prescribed strong-field cutoff. It does not numerically solve the full relativistic merger.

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

Inside the simulation, compare the modeled chirp with the shaded 35–350 Hz analysis band, or switch to the strain plot to inspect the inspiral and ringdown. Open **Detector data** to see the measured spectrograms and the manuscript’s event-versus-background result.

See the [simulation documentation](simulation/README.md) for the model and controls.

## Scientific methods

### Physical model

For a circular binary with masses $m_1$ and $m_2$, total mass $M=m_1+m_2$ and orbital separation $r$, the leading-order gravitational-wave frequency is

$$f_{\mathrm{GW}}=\frac{1}{\pi}\sqrt{\frac{GM}{r^3}}.$$

The circular-orbit quadrupole approximation [5] gives the separation evolution

$$\frac{dr}{dt}=-\frac{64G^3m_1m_2M}{5c^5r^3}.$$

As gravitational radiation removes orbital energy, the separation decreases and the frequency increases, producing a chirp. The chirp mass is

$$\mathcal{M}=\frac{(m_1m_2)^{3/5}}{(m_1+m_2)^{1/5}}.$$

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

$$10\log_{10}\left(\frac{P}{P_{\mathrm{med}}}\right).$$

This relative-power normalization differs from the PSD whitening used by the correlation module. Each detector is normalized independently.

### Inter-detector correlation

The statistical analysis (`src/statistics.py`) compares the similarity of the two whitened, bandpass-filtered recordings at the known event time with the similarity measured in nearby background windows.

The configured lag is −6.9 ms, corresponding to Livingston receiving the signal earlier than Hanford under the adopted sign convention. At 4096 Hz this is rounded to −28 samples, giving an applied lag of approximately −6.84 ms. Non-overlapping ends are discarded.

The event window contains 492 samples (approximately 0.12 s). Background windows use the same length and lag, excluding one second at each aligned boundary and a ±1.5 s region around the event. Background windows do not overlap, although their statistical independence is not established.

For paired samples $x_j$ and $y_j$, the similarity statistic is the absolute Pearson correlation coefficient:

$$R=\left\vert{}\frac{\sum_j(x_j-\bar{x})(y_j-\bar{y})}{\sqrt{\sum_j(x_j-\bar{x})^2\sum_j(y_j-\bar{y})^2}}\right\vert{}.$$

The absolute value accommodates either relative polarity. Let $B$ be the number of background windows and $k$ the number with $R$ at least as large as the event statistic. We report the observed exceedance fraction and the add-one rank statistic:

$$\frac{k}{B},\qquad q=\frac{k+1}{B+1}.$$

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

The workflow writes both plots to `results/figures/`. Each color scale represents power relative to that detector’s median background power at the same frequency.

### Event versus background

| Statistic | Value |
| --- | --- |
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

A Snakemake dry run shows which jobs would run and checks the execution plan. To reproduce the outputs from scratch, run the workflow in a clean checkout.

## Building the paper

The manuscript uses the course's ACM two-column LaTeX template. Run the analysis first, then copy the generated plots into the paper directory. From the repository root:

```bash
mkdir -p paper/figures
cp results/noise_analysis/asd_20_300_hz.png paper/figures/
cp results/figures/simulation_plot.png paper/figures/
cp results/figures/spectrogram_gw150914_short_win256.png paper/figures/
cp results/figures/spectrogram_gw150914_long_win1024.png paper/figures/
cp results/figures/event_vs_background.png paper/figures/
cd paper
latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex
```

The build writes `paper/main.pdf`. Check that the PDF includes all four figures, which use five image files, and meets the course page limit.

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
├── paper/                  # LaTeX manuscript, figures, and draft notes
├── README.md
├── .gitignore
└── LICENSE
```

## Team contributions

The table lists project roles and contributions. See the manuscript for the formal author contribution statement.

| Member / role | Contribution |
| --- | --- |
| A. Habibzada (CS) | Conceptualization, project administration, interactive simulation development, software architecture, scientific workflow integration, reproducibility automation, software testing, validation and manuscript preparation |
| R. Jabrayilov (CE1) | Inspiral physics and synthetic analysis |
| A. Sidorov (CE3) | Inter-detector statistical comparison |
| I. Talibov (GE) | Dataset loading and detector comparison |
| M. Guliyev (PE) | STFT and window-size comparison |
| Y. Shekerov (CE2) | Spectral noise characterization, Butterworth filter design and passband comparison, whitening experiments, and validation with synthetic signals and Python tests |

## AI use disclosure

Gemini was used for brainstorming and for generating new ideas for the project. ChatGPT was used to assist with the development of the black hole simulation.
### Aleksandr Sidorov (CE-3)
- **Tools used:** Google Gemini
- **Purpose:** Used to help structure and debug the Python statistical analysis code (`src/statistics.py`), write `pytest` unit tests (`tests/test_statistics.py`).
- **Verification:** All statistical hypotheses, parameter settings ($\Delta \tau = -6.9\text{ ms}$, $0.12\text{ s}$ window, $35\text{--}350\text{ Hz}$ band), numerical outputs, and physical interpretations were independently checked and validated by the author.

### Murad Guliyev (PE)
- **Tools used:** Google Gemini
- **Purpose:** Used to clarify time-frequency resolution trade-offs (256- vs. 1024-sample windows), debug the Python spectrogram script (`src/spectrogram.py`), write `pytest` unit tests (`tests/test_spectrogram.py`), and refine English wording for documentation and presentation slides.
- **Verification:** All scripts, unit tests, spectrogram parameters ($35\text{--}350\text{ Hz}$ band, 90% overlap, $\pm 1.5\text{ s}$ exclusion buffer), and generated figures were executed locally and verified by the author.

### Yusuf Shekerov (CE2)
- **Tools used:** ChatGPT (OpenAI)
- **Purpose:** Used as a supplementary tool for understanding, implementing, and debugging the Butterworth band-pass filtering process (second-order sections and forward-backward filtering), as well as understanding parts of the code and testing workflow.
- **Verification:** All scripts were executed locally, and all generated plots, numerical outputs, and results were independently checked and reviewed by the author.

### Ilkin Talibov (GE)
- **Tools used:** Claude (Anthropic)
- **Purpose:** Used as a supporting tool for the data-loading and detector-comparison modules (`src/load_data.py`, `src/compare_detectors.py`) to clarify gravitational-wave data concepts (strain, sampling rate, GPS time, GWOSC HDF5 structure, and MD5 checksums), draft and debug the data loader, `pytest` unit tests, and raw-strain plotting function, resolve Conda/Git/path issues, and refine English text for presentation slides and speech.
- **Verification:** All code and tests were reviewed and executed locally by the author, with explanatory comments added and all generated plots and numerical outputs independently checked.

### Ravan Jabrayilov (CE-1)
- **Tools used:** Claude (Anthropic)
- **Purpose:** Used for explaining the physics and my code, finding mistakes in my code (`src/simulation_analysis.py`, `tests/test_simulation_analysis.py`), checking my text and suggesting grammar corrections, and planning the slides. Claude gave me templates with blanks for code and sentences, and prepared two formula images for my part of the slides.
- **Verification:** I wrote the code, test, plot, text and my part of the slides myself, based on Claude's templates. All scripts were executed locally, and all numerical values were checked against Abbott et al. (2016); Claude also confirmed them against the abstract.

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

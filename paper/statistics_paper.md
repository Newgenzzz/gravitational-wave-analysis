# Statistical Hypothesis Testing and Coincidence Analysis

## 1. Objective and Hypothesis Formulation

To verify that the candidate transient signal observed in the LIGO Hanford (H1) and Livingston (L1) detectors at GPS time $1126259462.41$ ($t = 16.41\text{ s}$ within the $32\text{ s}$ strain segment sampled at $f_s = 4096\text{ Hz}$) represents a genuine astrophysical gravitational-wave event rather than coincidental instrumental noise, we perform a time-coincidence correlation test.

Let $|r|$ denote the absolute Pearson linear correlation coefficient between the whitened, bandpass-filtered ($35\text{–}350\text{ Hz}$, 4th-order Butterworth filter) strain time series $h_{\text{H1}}(t)$ and $h_{\text{L1}}(t)$ within a time window of duration $\Delta t = 0.12\text{ s}$ ($492$ samples) after accounting for the inter-site light-travel propagation delay $\Delta \tau = -6.9\text{ ms}$ (where the wavefront arrives at L1 $6.9\text{ ms}$ prior to H1):

* **Null Hypothesis ($H_0$):** The observed cross-correlation $|r_{\text{event}}|$ between H1 and L1 during the GW150914 event window is consistent with random fluctuations of stationary background detector noise ($|r_{\text{event}}|$ is drawn from the off-event noise correlation distribution).
* **Alternative Hypothesis ($H_1$):** The H1 and L1 strain channels exhibit a statistically significant coherent phase-locked waveform at $\Delta \tau = -6.9\text{ ms}$, producing an absolute correlation $|r_{\text{event}}|$ significantly exceeding the background noise distribution ($\alpha = 0.05$).

---

## 2. Methodology

### 2.1 Signal Alignment and Windowing
Because gravitational waves propagate at the speed of light $c$, a wavefront sweeping across the $3002\text{ km}$ baseline between Livingston and Hanford induces a physical arrival delay bounded by $|\Delta \tau| \le 10\text{ ms}$. Prior to correlation analysis, both strain channels are spectrally whitened using their Welch Power Spectral Density (PSD) estimates so that low-frequency seismic noise ($35\text{–}60\text{ Hz}$) does not dominate the cross-product, and subsequently filtered to the $35\text{–}350\text{ Hz}$ LIGO sensitivity band.

The L1 strain array is shifted relative to H1 by $\Delta \tau = -6.9\text{ ms}$ ($-28$ samples at $4096\text{ Hz}$), and non-overlapping edge samples are trimmed to maintain equal array lengths. We extract:
1. **Event Window:** A $0.12\text{ s}$ window centered at $t_{\text{event}} = 16.41\text{ s}$, capturing the primary inspiral-merger-ringdown chirp.
2. **Off-Event Background Noise Windows:** Non-overlapping $0.12\text{ s}$ windows tiled across the remaining segment, excluding $1.0\text{ s}$ at both boundaries (to eliminate digital filter edge transients) and a $\pm 1.5\text{ s}$ safety buffer around $t_{\text{event}} = 16.41\text{ s}$ (to prevent signal leakage into the background sample). This procedure yields $n = 223$ independent background noise windows.

### 2.2 Non-Parametric Empirical $p$-Value
For each window $i$, we compute the absolute Pearson correlation coefficient:
$$|r_i| = \left| \frac{\sum_{k=1}^{N} (x_{i,k} - \bar{x}_i)(y_{i,k} - \bar{y}_i)}{\sqrt{\sum_{k=1}^{N} (x_{i,k} - \bar{x}_i)^2} \sqrt{\sum_{k=1}^{N} (y_{i,k} - \bar{y}_i)^2}} \right|$$

A Shapiro–Wilk normality test applied to the background noise distribution $\{|r_i|\}_{i=1}^{223}$ rejects Gaussianity ($p < 0.0001$), as $|r|$ is bounded on $[0, 1]$ and right-skewed. Consequently, instead of relying on parametric $t$- or $z$-tests, we compute an empirical non-parametric $p$-value directly from the background distribution:
$$p_{\text{emp}} = \frac{k}{n}, \qquad p_{\text{upper}} = \frac{k + 1}{n + 1}$$
where $k$ is the number of off-event background windows satisfying $|r_{\text{noise}, i}| \ge |r_{\text{event}}|$, and $p_{\text{upper}}$ provides the conservative Laplace upper bound when $k = 0$.

---

## 3. Results

The summary statistics comparing the GW150914 event window against the $n = 223$ off-event background windows are presented in Table 1 (saved in `results/tables/statistics_summary.csv`) and illustrated in Figure 1 (`results/figures/event_vs_background.png`).

| Metric | Value |
| :--- | :--- |
| Analysis Window Length ($\Delta t$) | $0.12\text{ s}$ ($492$ samples) |
| Applied Inter-Detector Time Shift ($\Delta \tau$) | $-6.90\text{ ms}$ |
| **Event Window Correlation ($|r_{\text{event}}|$)** | **$0.7103$** |
| Background Noise Windows Count ($n$) | $223$ |
| Background Noise Mean $\pm$ SD | $0.0941 \pm 0.0700$ |
| Background Noise Median | $0.0785$ |
| Background Noise Maximum ($|r_{\text{max}}|$) | $0.3226$ |
| Shapiro–Wilk Normality Test ($p_{\text{Shapiro}}$) | $< 0.0001$ |
| Windows Exceeding Event ($k$) | $0$ of $223$ |
| **Empirical $p$-Value ($p_{\text{emp}}$)** | **$0.0000$ ($p < 0.0045$)** |

*Table 1: Statistical summary of H1–L1 cross-correlation during the GW150914 event window versus $223$ off-event background noise windows.*

![GW150914 Event Window vs. Background Noise Correlation](../results/figures/event_vs_background.png)
*Figure 1: Distribution of absolute Pearson correlation coefficients $|r|$ across $n = 223$ off-event background noise windows compared with the GW150914 event window ($|r| = 0.7103$, $p < 0.0045$).*

### Key Findings
1. **Strong Coherent Signal at Physical Lag:** At $\Delta \tau = -6.9\text{ ms}$, the H1 and L1 detectors exhibit a strong linear correlation of $|r_{\text{event}}| = 0.7103$, more than $8.8$ standard deviations above the background noise mean ($0.0941 \pm 0.0700$) and more than double the maximum correlation observed anywhere in the off-event noise ($0.3226$). Reversing the sign of the delay ($\Delta \tau = +6.9\text{ ms}$) reduces the event-window correlation to $|r| = 0.0532$ ($p = 0.7130$), confirming the directional propagation from Livingston to Hanford.
2. **Rejection of the Null Hypothesis:** Zero out of $223$ background noise windows reached or exceeded $|r_{\text{event}}| = 0.7103$, yielding an empirical $p$-value of $p_{\text{emp}} = 0.0000$ with a conservative upper bound of $p < 0.0045$ ($\frac{1}{224}$). Since $p < 0.0045 \ll \alpha = 0.05$, we reject the null hypothesis $H_0$.

---

## 4. Limitations, Reproducibility, and AI Use Disclosure

* **Sample Size Resolution:** Because the public GWOSC strain segment spans $32\text{ s}$, dividing the off-event region into non-overlapping $0.12\text{ s}$ windows limits the empirical resolution to $1 / (n + 1) \approx 0.0045$. Extending this background estimation via time-slide analysis across multi-hour LIGO observing runs would allow tighter significance bounds (e.g., $> 5\sigma$).
* **Reproducibility:** All statistical computations, unit tests (`tests/test_statistics.py`), summary tables (`results/tables/statistics_summary.csv`), and distribution plots (`results/figures/event_vs_background.png`) are fully automated and reproducible via `python -m src.statistics` and `python -m pytest tests/test_statistics.py`.
* **AI Use Disclosure:** In accordance with course academic integrity guidelines, an AI assistant (Gemini) was used during code development and debugging to structure defensive input validation (`ValueError` boundary checks), array-clamping safeguards (`max`/`min` index bounds in window extraction and PSD floor clamping), spectral whitening integration (`_whiten_strain`), and `pytest` unit-test boilerplate. All statistical hypotheses, methodological choices, parameter settings, and physical interpretations were verified and validated by the author.
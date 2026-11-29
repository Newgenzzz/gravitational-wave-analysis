# Gravitational Wave Analysis

Computer Science for Physics and Chemistry (CSPC)  
French-Azerbaijani University (UFAZ)

## Project Overview

## Research Question

## Dataset
### GW150914
### Hanford (H1)
### Livingston (L1)

## Black Hole Merger Simulation

## Scientific Methods
### Fourier Analysis
### Signal Filtering
### Statistical Analysis
### Spectrogram Analysis
To track how the signal frequency evolves over time, Short-Time Fourier Transform (STFT) power spectrograms (`scipy.signal.spectrogram`, Hann window, 90% overlap) are computed on 35–350 Hz zero-phase Butterworth bandpass-filtered `H1` and `L1` strain data (`src/spectrogram.py`). Each frequency bin is normalized against its local background median to suppress stationary instrumental lines and reveal the upward-sweeping GW150914 chirp around GPS `1126259462`. Two window lengths are compared to illustrate the time-frequency resolution trade-off:
- **Short window (`nperseg = 256`, 62.5 ms, $\Delta f = 16.0\text{ Hz}$):** `results/figures/spectrogram_gw150914_short_win256.png`
- **Long window (`nperseg = 1024`, 250.0 ms, $\Delta f = 4.0\text{ Hz}$):** `results/figures/spectrogram_gw150914_long_win1024.png`

## Results and Discussion

## Repository Structure

## Installation and Requirements

## Reproducing the Results
- **Time-frequency spectrograms (GW150914):**
  ```bash
  python -m src.spectrogram
```
## Running Tests
- **Spectrogram unit tests:**
  ```bash
  pytest -v tests/test_spectrogram.py
```
## Team Contributions
- **Petroleum Engineering (Member 6):** Time-frequency STFT spectrogram pipeline (`src/spectrogram.py`), window-size comparison figures (`results/figures/`), unit tests (`tests/test_spectrogram.py`), and spectrogram interpretation.

## Limitations

## References

## AI Use Disclosure

## License

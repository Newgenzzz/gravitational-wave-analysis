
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

## Research Question

## Dataset

### GW150914

On September 14, 2015, the LIGO detectors at Hanford and Livingston recorded
GW150914. The signal rose in frequency from 35 Hz to 250 Hz and reached a peak
strain of $1.0 \times 10^{-21}$. The two black holes had estimated masses of
about 36 and 29 solar masses. The merger left a black hole of about 62 solar
masses and radiated energy equivalent to about three solar masses in
gravitational waves (Abbott et al., 2016).

### Hanford (H1)

### Livingston (L1)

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

### Signal Filtering

### Statistical Analysis

### Spectrogram Analysis

## Results and Discussion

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

To be completed after the shared scientific Python
environment is configured.

## Reproducing the Results

To be completed after the Snakemake workflow is
implemented and verified.

## Running Tests

- JavaScript tests: see [Running Simulation Tests](#running-simulation-tests).
- Python tests: to be documented after integration.

## Team Contributions

## Limitations

## References

- Abbott, B. P., et al. (2016). [Observation of Gravitational Waves from a Binary Black Hole Merger](https://doi.org/10.1103/PhysRevLett.116.061102). *Physical Review Letters*, 116, 061102.
- [Gravitational Wave Open Science Center — GW150914](https://gwosc.org/events/GW150914/)

## AI Use Disclosure

## License

[Back to Table of Contents](#table-of-contents)


"""Compare the H1 and L1 detectors for GW150914."""
from pathlib import Path
import matplotlib.pyplot as plt
from src.load_data import load_detector
from src.config import load_config

config = load_config()

H1_FILE = "data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5"
L1_FILE = "data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5"
EVENT_GPS = config["event"]["gps_time"]
RESULTS_FOLDER = Path("results/detector_comparison")


def plot_raw_strain():
    """Plot the unfiltered H1 and L1 strain for the whole 32 s record."""
    RESULTS_FOLDER.mkdir(parents=True, exist_ok=True)

    fig, axes = plt.subplots(2, 1, figsize=(11, 7), sharex=True)

    for axis, name, file_path in zip(axes, ("H1", "L1"), (H1_FILE, L1_FILE)):
        time, strain, _ = load_detector(file_path)
        axis.plot(time - EVENT_GPS, strain, linewidth=0.6)
        axis.axvline(0, color="red", linestyle="--", label="approximate event time")
        axis.set_ylabel("Strain (dimensionless)")
        axis.set_title(f"{name} raw strain")
        axis.grid(True, alpha=0.3)
        axis.legend()

    axes[-1].set_xlabel("Time relative to GW150914 (s)")
    fig.tight_layout()
    fig.savefig(RESULTS_FOLDER / "raw_strain_h1_l1.png", dpi=200)
    plt.close(fig)


if __name__ == "__main__":
    plot_raw_strain()

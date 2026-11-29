"""Test that the official H1 and L1 files are read correctly."""

import numpy as np

from src.load_data import load_detector

H1_FILE = "data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5"
L1_FILE = "data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5"


def test_files_are_read_correctly():
    for file_path in (H1_FILE, L1_FILE):
        time, strain, sample_rate = load_detector(file_path)

        assert len(time) == len(strain) == 131072
        assert sample_rate == 4096.0
        assert time[0] == 1126259446.0
        assert np.allclose(np.diff(time), 1.0 / 4096.0)
import h5py
import numpy as np

def load_detector(file_path):
    with h5py.File(file_path, "r") as hdf:
        "r ancaq oxumaga qoyur"
        dataset = hdf["strain/Strain"]
        strain = np.array(dataset[...], dtype=float)
        gps_start = float(dataset.attrs["Xstart"])           
        spacing = float(dataset.attrs["Xspacing"])
        "attrs elmi tedqiqatlarda lazimli simvol"

        sample_rate = 1.0 / spacing     
        "frequency"

        if strain.size == 0:
            raise ValueError(f"No strain data found in {file_path}")
        
        if not np.all(np.isfinite(strain)):
            raise ValueError(f"Strain contains NaN or infinite values in {file_path}") 
        "NaN = Not a Number"
        
        if not np.isclose(sample_rate, 4096.0):
            raise ValueError(f"Unexpected sample rate {sample_rate} Hz in {file_path}")
    
        time = gps_start + np.arange(len(strain)) * spacing

        return time, strain, sample_rate
    
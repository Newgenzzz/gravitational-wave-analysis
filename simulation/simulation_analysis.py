import pandas as pd
import json
import matplotlib.pyplot as plt

def load_simulation(path):
    df=pd.read_csv(path)
    text=df.loc[0,"metadata_json"]
    metadata=json.loads(text)
    return df, metadata

def chirp_mass(m1,m2):
    chirp=((m1*m2)**(3/5))/((m1+m2)**(1/5))
    return chirp

def get_inspiral(df):
    inspiral=df[df["phase"]=="inspiral"]
    return inspiral

def plot_simulation(df, metadata, output_path):

    fig, (ax1, ax2)=plt.subplots(2,1,sharex=True)
    ax1.plot(df["time_s"], df["strain_normalized"])
    ax2.plot(df["time_s"], df["gw_frequency_hz"])
    ax1.axvline(metadata["cutoff_time_s"], color="red", linestyle="--", label="inspiral cutoff")
    ax2.axvline(metadata["cutoff_time_s"], color="red", linestyle="--", label="inspiral cutoff")
    ax1.set_ylabel("Normalized strain (dimensionless)")
    ax2.set_ylabel("GW Frequency (Hz)")
    ax2.set_xlabel("Time (s)")
    ax1.set_title("Synthetic Coalescence waveform (not LIGO data)")
    ax1.legend()
    plt.savefig(output_path, dpi=200)

if __name__=="__main__":
    df, metadata=load_simulation("data/coalescence_export.csv")
    print(df.shape)
    print(metadata["m1_solar"])

    m1=metadata["m1_solar"]
    m2=metadata["m2_solar"]
    print(chirp_mass(m1,m2))

    print(get_inspiral(df).shape)

    plot_simulation(df, metadata, "results/figures/simulation_plot.png")
    plt.close()







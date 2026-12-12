from simulation_analysis import load_simulation, get_inspiral

def test_frequency_rises_and_separation_falls():
    df, metadata=load_simulation("data/coalescence_export.csv")
    inspiral=get_inspiral(df)
    assert inspiral["gw_frequency_hz"].is_monotonic_increasing
    assert inspiral["separation_m"].is_monotonic_decreasing

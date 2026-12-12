rule all:
    input:
        "results/yusuf_filter_design_demo/filter_order_comparison.png",
        "results/yusuf_filter_design_demo/cutoff_comparison.png",
        "results/yusuf_real_data/raw_asd_h1_l1.png",
        "results/yusuf_real_data/raw_strain_event_window.png",
        "results/yusuf_real_data/raw_strain_full_32s.png",
        "results/whitening_trial/h1_whitening_comparison.png",
        "results/whitening_trial/l1_whitening_comparison.png",
        "results/filter_band_comparison/filter_band_summary.csv",
        "results/filter_band_comparison/h1_band_asd_comparison.png",
        "results/filter_band_comparison/h1_band_comparison.png",
        "results/filter_band_comparison/h1_edge_effects.png",
        "results/filter_band_comparison/l1_band_asd_comparison.png",
        "results/filter_band_comparison/l1_band_comparison.png",
        "results/filter_band_comparison/l1_edge_effects.png",
        "results/yusuf_noise_analysis/asd_20_300_hz.png",
        "results/yusuf_noise_analysis/asd_full_range.png",
        "results/yusuf_noise_analysis/noise_band_summary.csv",
        "results/yusuf_noise_analysis/noise_peak_table.csv",
        "results/detector_comparison/raw_strain_h1_l1.png",
        "results/figures/simulation_plot.png",
        "results/figures/spectrogram_gw150914_short_win256.png",
        "results/figures/spectrogram_gw150914_long_win1024.png",
        "results/tables/statistics_summary.csv",
        "results/figures/event_vs_background.png",
        "data/processed/H1_filtered_20-300Hz_order4.npz",
        "data/processed/L1_filtered_20-300Hz_order4.npz",
        "results/filtering_trial/filter_parameters.json",
        "results/filtering_trial/filtering_summary.csv",
        "results/filtering_trial/h1_asd_before_after.png",
        "results/filtering_trial/h1_event_before_after.png",
        "results/filtering_trial/l1_asd_before_after.png",
        "results/filtering_trial/l1_event_before_after.png"

rule simulation_analysis:
    input:
        csv="data/coalescence_export.csv",
        script="simulation/simulation_analysis.py"
    output:
        "results/figures/simulation_plot.png"
    shell:
        "mkdir -p results/figures && "
        "MPLBACKEND=Agg python {input.script}"

rule spectrogram_analysis:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="src/spectrogram.py",
        loader="src/load_data.py",
        filtering="src/signal_filtering.py",
        config_loader="src/config.py",
        settings="config.yaml"
    output:
        "results/figures/spectrogram_gw150914_short_win256.png",
        "results/figures/spectrogram_gw150914_long_win1024.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python -m src.spectrogram"

rule statistical_analysis:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="src/statistics.py",
        filtering="src/signal_filtering.py",
        loader="src/config.py",
        settings="config.yaml"
    output:
        table="results/tables/statistics_summary.csv",
        figure="results/figures/event_vs_background.png"
    shell:
        "python -m src.statistics"
rule detector_comparison:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/compare_detectors.py",
        loader="src/load_data.py",
        config_loader="src/config.py",
        settings="config.yaml"
    output:
        "results/detector_comparison/raw_strain_h1_l1.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script}"
rule filter_real_ligo_data:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/Filtering/filter_real_ligo_data.py",
        filtering="src/signal_filtering.py",
        settings="config.yaml"
    output:
        "data/processed/H1_filtered_20-300Hz_order4.npz",
        "data/processed/L1_filtered_20-300Hz_order4.npz",
        "results/filtering_trial/filter_parameters.json",
        "results/filtering_trial/filtering_summary.csv",
        "results/filtering_trial/h1_asd_before_after.png",
        "results/filtering_trial/h1_event_before_after.png",
        "results/filtering_trial/l1_asd_before_after.png",
        "results/filtering_trial/l1_event_before_after.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script}"
rule noise_analysis:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/Noise Analysis/noise_analysis.py",
        filtering="src/signal_filtering.py"
    output:
        "results/yusuf_noise_analysis/asd_20_300_hz.png",
        "results/yusuf_noise_analysis/asd_full_range.png",
        "results/yusuf_noise_analysis/noise_band_summary.csv",
        "results/yusuf_noise_analysis/noise_peak_table.csv"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script:q}"
rule filter_band_comparison:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/Filtering/filter_band_comparison.py",
        filtering="src/signal_filtering.py"
    output:
        "results/filter_band_comparison/filter_band_summary.csv",
        "results/filter_band_comparison/h1_band_asd_comparison.png",
        "results/filter_band_comparison/h1_band_comparison.png",
        "results/filter_band_comparison/h1_edge_effects.png",
        "results/filter_band_comparison/l1_band_asd_comparison.png",
        "results/filter_band_comparison/l1_band_comparison.png",
        "results/filter_band_comparison/l1_edge_effects.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script:q}"
rule whitening_analysis:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/Whitening/whitening_trial.py",
        filtering="src/signal_filtering.py"
    output:
        "results/whitening_trial/h1_whitening_comparison.png",
        "results/whitening_trial/l1_whitening_comparison.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script:q}"
rule download_data:
    input:
        script=ancient("download_gw150914_data.sh")
    output:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5"
    shell:
        "bash {input.script:q}"
rule inspect_raw_data:
    input:
        h1="data/raw/H-H1_LOSC_4_V2-1126259446-32.hdf5",
        l1="data/raw/L-L1_LOSC_4_V2-1126259446-32.hdf5",
        script="simulation/inspect_ligo_data.py",
        filtering="src/signal_filtering.py"
    output:
        "results/yusuf_real_data/raw_asd_h1_l1.png",
        "results/yusuf_real_data/raw_strain_event_window.png",
        "results/yusuf_real_data/raw_strain_full_32s.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script:q}"
rule filter_design_demo:
    input:
        script="simulation/Filtering/filter_design_demo.py"
    output:
        "results/yusuf_filter_design_demo/filter_order_comparison.png",
        "results/yusuf_filter_design_demo/cutoff_comparison.png"
    shell:
        "MPLBACKEND=Agg PYTHONPATH=. python {input.script:q}"

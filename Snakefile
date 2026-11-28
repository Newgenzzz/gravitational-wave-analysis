rule all:
	input:
		"results/figures/simulation_plot.png"

rule simulation_analysis:
	input:
		csv="data/coalescence_export.csv",
		script="simulation/simulation_analysis.py"
	output:
		"results/figures/simulation_plot.png"
	shell:
		"MPLBACKEND=Agg python {input.script}"


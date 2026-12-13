Physics explanation:

While two black holes orbit each other, they create gravitational waves. The waves carry energy away from the system. As a result, the black holes move closer to each other and the separation r decreases. The formula is f=(1/π)·√(G·M/r³), where f is the frequency of the gravitational waves, G is the gravitational constant, M is the total mass of the black holes, and r is the separation between the black holes. In the formula, r is in the denominator, so when r decreases, the frequency f increases. Physically, in a smaller orbit, the black holes move faster, so it takes less time to complete one orbit and the frequency of the gravitational waves increases. This rising-frequency signal is called a chirp.

Chirp mass:

The chirp mass determines how rapidly the gravitational-wave frequency increases. The formula is M_c =(m₁·m₂)^(3/5)/(m₁+m₂)^(1/5), where M_c is the chirp mass, m₁ is the mass of the first black hole, and m₂ is the mass of the second black hole. In our simulation, m₁=35.98 M☉ and m₂=29.02 M☉, so M_c≈28.1 M☉ (M☉ denotes the solar mass).

Related work:

The two detectors of the Laser Interferometer Gravitational-Wave Observatory (LIGO) recorded a gravitational-wave signal on September 14, 2015 (Abbott et al., 2016). The frequency of the signal rose from 35 Hz to 250 Hz (Abbott et al., 2016). The signal's peak strain was 1.0×10⁻²¹ (Abbott et al., 2016). The mass of the first black hole was about 36 M☉, and the second one was about 29 M☉ (Abbott et al., 2016). After they merged, the mass of the resulting black hole was 62 M☉, also 3.0 M☉c² of it emitted as gravitational waves (Abbott et al., 2016). In our simulation, the masses of the black holes are m₁=35.98 M☉ and m₂=29.02 M☉, which are close to the source-frame masses of about 36 M☉ and 29 M☉ reported for GW150914 (Abbott et al., 2016).

Model limitations:

Our simulation assumes a circular orbit, nonspinning black holes, a Newtonian description of the orbit, and energy loss given by the Peters formula. The simulation does not model the plunge, and the ringdown is represented by a single damped sinusoid, which makes it only illustrative. The strain in our simulation is normalized and dimensionless, so it cannot be compared with the detector peak strain of 1.0 × 10⁻²¹ in amplitude, but only in shape (Abbott et al., 2016). In addition, our simulation starts at about 13 Hz, whereas the observed signal rises from 35 Hz to 250 Hz (Abbott et al., 2016). Therefore, the simulation is used only to illustrate the physics of the chirp, not as an accurate model of the real event.

References:

Abbott, B. P. et al. (LIGO Scientific Collaboration and Virgo Collaboration) (2016).
Observation of Gravitational Waves from a Binary Black Hole Merger.
Physical Review Letters, 116, 061102.
DOI: 10.1103/PhysRevLett.116.061102
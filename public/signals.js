const sinc = (x) => x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
const gaussian = (x) => Math.exp(-Math.PI * x ** 2);

export const signals = [
  {
    name: "Rectangular pulse",
    signalDescription: "A flat pulse of height one between minus and plus half a second, with steep sides.",
    time: (t) => Math.abs(t) <= 0.5 ? 1 : 0,
    spectrumDescription: "A narrow central peak with a sequence of decreasing side lobes.",
    magnitude: (f) => Math.abs(sinc(f)),
    explanation: "A one-second rectangular pulse transforms to sinc(f). Its magnitude has nulls at every nonzero integer hertz.",
  },
  {
    name: "Triangular pulse",
    signalDescription: "A symmetric triangular pulse rising to one at zero seconds and falling to zero at plus and minus one second.",
    time: (t) => Math.max(1 - Math.abs(t), 0),
    spectrumDescription: "A narrow central peak with very small side lobes and regularly spaced nulls.",
    magnitude: (f) => sinc(f) ** 2,
    explanation: "Convolving two one-second rectangular pulses in time produces this triangle. Their Fourier transforms multiply to give sinc²(f).",
  },
  {
    name: "Gaussian pulse",
    signalDescription: "A smooth bell centered at zero seconds.",
    time: gaussian,
    spectrumDescription: "A smooth bell with a single peak at zero hertz and rapidly vanishing tails.",
    magnitude: gaussian,
    explanation: "With this scaling, exp(−πt²) transforms to exp(−πf²). The smooth bell keeps the same shape in frequency.",
  },
  {
    name: "Two-sided exponential",
    signalDescription: "A sharp peak at zero seconds with smoothly decaying tails on both sides.",
    time: (t) => Math.exp(-2 * Math.abs(t)),
    spectrumDescription: "A pointed central peak with smooth, heavy tails and no nulls.",
    magnitude: (f) => 1 / (1 + (Math.PI * f) ** 2),
    explanation: "The Fourier magnitude of exp(−2|t|) is 1/(1 + π²f²). Its tails decrease with the inverse square of frequency.",
  },
  {
    name: "Sine wave",
    signalDescription: "A repeating sine wave that completes three cycles every two seconds.",
    time: (t) => Math.sin(3 * Math.PI * t),
    spectrumDescription: "Two equal impulse stems at minus and plus one and a half hertz.",
    impulses: [-1.5, 1.5],
    explanation: "An ideal 1.5 Hz sine wave has Fourier impulses at −1.5 Hz and +1.5 Hz. Both have the same magnitude.",
  },
  {
    name: "Sinc pulse",
    signalDescription: "A central positive lobe with alternating weaker lobes on both sides.",
    time: sinc,
    spectrumDescription: "A flat band centered on zero hertz with sharp edges and no side lobes.",
    magnitude: (f) => Math.abs(f) <= 0.5 ? 1 : 0,
    explanation: "The transform of sinc(t) is a rectangular band between −0.5 Hz and +0.5 Hz. This is the pulse–sinc pair in reverse.",
  },
  {
    name: "Gaussian derivative",
    signalDescription: "One positive rounded lobe before zero seconds and one negative rounded lobe after it.",
    time: (t) => -t * gaussian(t) / gaussianSlopePeak,
    spectrumDescription: "Two smooth rounded lobes touching zero magnitude at zero hertz.",
    magnitude: (f) => Math.abs(f) * gaussian(f) / gaussianSlopePeak,
    explanation: "Differentiation multiplies the Fourier transform by j2πf. The Gaussian spectrum acquires a zero at DC and a peak on each side.",
  },
  {
    name: "Gaussian-windowed cosine",
    signalDescription: "A short burst of oscillations in a bell-shaped envelope.",
    time: (t) => gaussian(t) * Math.cos(4 * Math.PI * t),
    spectrumDescription: "Two bell-shaped peaks centered near minus and plus two hertz.",
    magnitude: (f) => (gaussian(f - 2) + gaussian(f + 2)) / (1 + gaussian(4)),
    explanation: "Multiplying a Gaussian by a 2 Hz cosine shifts a copy of its spectrum to both −2 Hz and +2 Hz.",
  },
];

const gaussianSlopePeak = gaussian(1 / Math.sqrt(2 * Math.PI)) / Math.sqrt(2 * Math.PI);

(() => {
  const root = document.getElementById("fourier-arcade");
  const find = (name) => root.querySelector("[data-" + name + "]");
  const ui = Object.fromEntries([
    "daily", "difficulty", "difficulty-label", "title", "given", "input-label", "formula", "answer-label", "prompt",
    "hint", "hint-text", "draw", "instruction", "undo", "zero", "next", "error",
    "result", "score", "explanation", "share", "share-box", "share-value", "retry",
    "cover", "board", "drawing-tools", "home",
    "game", "modes", "archive", "archive-rows", "archive-more",
    "scores", "scores-rows", "scores-table", "scores-empty",
    "orbit-key", "sandbox", "sandbox-signal", "sandbox-spectrum", "sandbox-undo",
  ].map((name) => [name, find(name)]));
  const modeButtons = [...root.querySelectorAll("[data-mode]")];
  const viewButtons = [...root.querySelectorAll("[data-view]")];
  const functionView = viewButtons.find((button) => button.dataset.view === "both");
  const pageButtons = [...root.querySelectorAll("[data-page]")];
  const sandboxPresets = [...root.querySelectorAll("[data-sandbox-preset]")];
  const directions = ["forward", "inverse"];
  const zero = () => 0;
  const gaussian = (x) => Math.exp(-Math.PI * x * x);
  const bellCos = (x) => gaussian(x) * Math.cos(Math.PI * x);
  const bellSin = (x) => gaussian(x) * Math.sin(Math.PI * x);
  const slopePeakAt = 1 / Math.sqrt(2 * Math.PI);
  const bellSlope = (x) => x * gaussian(x) / (slopePeakAt * gaussian(slopePeakAt));
  const launchPuzzles = {
    difficulty: "medium",
    forward: {
      given: [(t) => gaussian(t - .5), zero],
      answer: [bellCos, (f) => -bellSin(f)],
      formula: "x(t) = exp(−π(t − ½)²)",
      hint: "A delay leaves spectral magnitude unchanged and adds a frequency-dependent phase.",
      explanation: "A half-second delay multiplies the centered Gaussian spectrum by exp(−jπf). The real part is even and the imaginary part is odd.",
    },
    inverse: {
      given: [bellSlope, zero],
      answer: [zero, bellSlope],
      formula: "X(f) = C f exp(−πf²), peak = 1",
      hint: "Multiplication by f is related to differentiation in time.",
      explanation: "Inverting f times a Gaussian gives an imaginary derivative-shaped pulse. Its positive lobe is at positive time.",
    },
  };
  const millisInDay = 86400000;
  const launchDay = Date.UTC(2026, 11, 6) / millisInDay;
  let day = Math.max(launchDay, Math.floor(Date.now() / millisInDay));
  const formatter = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
  const archiveFormatter = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const formatDay = (dayNumber) => formatter.format(new Date(dayNumber * millisInDay));
  const archiveBatch = 30;
  let archiveLimit = archiveBatch;

  function shiftedGaussian(shift, axis) {
    const forward = axis === "t";
    const input = forward ? "x(t)" : "X(f)";
    const sign = forward ? -1 : 1;
    return {
      given: [(u) => gaussian(u - shift), zero],
      answer: [
        (v) => gaussian(v) * Math.cos(2 * Math.PI * shift * v),
        (v) => sign * gaussian(v) * Math.sin(2 * Math.PI * shift * v),
      ],
      formula: input + " = exp(−π(" + axis + " − " + shift + ")²)",
      hint: "Shifting a Gaussian leaves its transform magnitude unchanged and adds a linear phase.",
      explanation: "The transform is a centered Gaussian times a complex exponential. Its real part is even and its imaginary part is odd, with a " +
        (forward ? "negative" : "positive") + " phase slope.",
    };
  }

  function modulatedGaussian(frequency, axis) {
    const forward = axis === "t";
    const input = forward ? "x(t)" : "X(f)";
    const center = forward ? frequency : -frequency;
    return {
      given: [
        (u) => gaussian(u) * Math.cos(2 * Math.PI * frequency * u),
        (u) => gaussian(u) * Math.sin(2 * Math.PI * frequency * u),
      ],
      answer: [(v) => gaussian(v - center), zero],
      formula: input + " = exp(−π" + axis + "²) exp(j2π × " + frequency + axis + ")",
      hint: "A complex exponential shifts the bell in the other domain.",
      explanation: "The complex exponential shifts the Gaussian to " + center + (forward ? " Hz" : " seconds") +
        ". The imaginary part of the result is zero.",
    };
  }

  function windowedTone(frequency, axis) {
    return {
      given: [(u) => gaussian(u) * Math.cos(2 * Math.PI * frequency * u), zero],
      answer: [(v) => (gaussian(v - frequency) + gaussian(v + frequency)) / 2, zero],
      formula: axis === "t" ? "x(t) = exp(−πt²) cos(2π × " + frequency + "t)" :
        "X(f) = exp(−πf²) cos(2π × " + frequency + "f)",
      hint: "A cosine has two equal complex-exponential terms.",
      explanation: "Multiplying the Gaussian by a cosine produces two half-height copies in the other domain, centered at ±" + frequency + ". The imaginary part is zero.",
    };
  }

  function scaledGaussian(factor, axis) {
    return {
      given: [(u) => gaussian(factor * u), zero],
      answer: [(v) => gaussian(v / factor) / factor, zero],
      formula: axis === "t" ? "x(t) = exp(−π(" + factor + "t)²)" : "X(f) = exp(−π(" + factor + "f)²)",
      hint: "A narrower bell in the given domain becomes wider in the other domain.",
      explanation: "Scaling the input coordinate by " + factor + " broadens the result by that factor and divides its peak by the same factor.",
    };
  }

  function triangularPulse(width, axis) {
    const input = axis === "t" ? "x(t)" : "X(f)";
    const sinc = (u) => u === 0 ? 1 : Math.sin(Math.PI * u) / (Math.PI * u);
    return {
      given: [(u) => Math.max(1 - Math.abs(u / width), 0), zero],
      answer: [(v) => width * sinc(width * v) ** 2, zero],
      formula: input + " = max(1 − |" + axis + "|/" + width + ", 0)",
      hint: "A triangle can be formed by convolving two rectangular pulses.",
      explanation: "Convolution becomes multiplication, so the two sinc factors give a squared sinc. Its central peak is " + width + ", and the imaginary part is zero.",
    };
  }

  function delayedTone(frequency, axis) {
    const forward = axis === "t";
    const input = forward ? "x(t)" : "X(f)";
    const delay = .5;
    const centered = windowedTone(frequency, axis);
    const magnitude = centered.answer[0];
    const phase = (v) => (forward ? -1 : 1) * 2 * Math.PI * delay * v;
    return {
      given: [(u) => centered.given[0](u - delay), zero],
      answer: [(v) => magnitude(v) * Math.cos(phase(v)), (v) => magnitude(v) * Math.sin(phase(v))],
      formula: input + " = exp(−π(" + axis + " − ½)²) cos(2π × " + frequency + "(" + axis + " − ½))",
      hint: "First transform the centered cosine-windowed bell. Then account for the shift.",
      explanation: "The cosine makes two Gaussian peaks. The shift keeps that magnitude and adds a linear phase, giving an even real part and an odd imaginary part.",
    };
  }

  function unequalPulses(shift, axis) {
    const forward = axis === "t";
    const input = forward ? "x(t)" : "X(f)";
    const first = shiftedGaussian(-.45, axis);
    const second = shiftedGaussian(shift, axis);
    return {
      given: [(u) => .65 * first.given[0](u) + .35 * second.given[0](u), zero],
      answer: first.answer.map((component, i) => (v) => .65 * component(v) + .35 * second.answer[i](v)),
      formula: input + " = 0.65 exp(−π(" + axis + " + 0.45)²) + 0.35 exp(−π(" + axis + " − " + shift + ")²)",
      hint: "Transform each shifted pulse separately, then add the real and imaginary parts.",
      explanation: "Each pulse contributes the same Gaussian envelope with its own phase. Adding those contributions gives a real even part and an imaginary odd part that survives because the pulses are unequal.",
    };
  }

  const puzzleFamilies = {
    easy: [[scaledGaussian, 1.3], [triangularPulse, .55]],
    medium: [[windowedTone, .55], [shiftedGaussian, .33], [modulatedGaussian, .45]],
    hard: [[delayedTone, .55], [unequalPulses, .45]],
  };

  function weeklyDifficultyOrder(week) {
    // Shuffle one Monday–Sunday batch from its week number so all players share it.
    const order = ["easy", "easy", "easy", "medium", "medium", "hard", "hard"];
    let seed = Math.imul(week + 1, 0x9e3779b9);
    for (let i = order.length - 1; i > 0; i -= 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 2 ** 32 * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  function puzzlesFor(date) {
    if (date === launchDay) return launchPuzzles;
    const index = date - launchDay - 1;
    const difficulty = weeklyDifficultyOrder(Math.floor(index / 7))[index % 7];
    const families = puzzleFamilies[difficulty];
    const variant = ((index * 173) % 4093) / 8192;
    const makePuzzle = (offset, axis) => {
      const [build, base] = families[(index + offset) % families.length];
      return build(Number((base + variant).toFixed(4)), axis);
    };
    return { difficulty, forward: makePuzzle(0, "t"), inverse: makePuzzle(1, "f") };
  }

  const count = 121;
  const blank = () => Array(count).fill(null);
  const axes = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const face = { real: [1, 0, 0, 0], imag: axisRotation("x", -Math.PI / 2) };
  const home = multiply(axisRotation("z", .16),
    multiply(axisRotation("y", -.74), axisRotation("x", -Math.PI / 4)));
  const homeMatrix = rotationMatrix(home);
  const storageKey = "guess-the-ft:progress-v1";
  const cameraRevision = 2;
  const defaultFunctionCamera = () => ({ pose: home, zoom: 1, pan: [0, 0] });
  const newDraft = () => ({ lines: [blank(), blank()], undo: [[], []], ...defaultFunctionCamera(), done: false, hint: false });
  const sessions = new Map();
  const personalBests = new Map();
  const bounds = { x: 2, y: 1.2 };
  const perspectiveStrength = .105;
  const orbitCorners = [-bounds.x, bounds.x].flatMap((x) =>
    [-bounds.y, bounds.y].flatMap((value) => [[x, value, 0], [x, 0, value]]));
  const zoomRange = [.55, 3.5];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointer = matchMedia("(pointer: coarse)");
  let selectedDay = day;
  let screen = "game";
  let mode = "forward";
  let view = "real";
  let orientation = face.real;
  let orbitMix = 0;
  let cameraFraming = { zoom: 1, pan: [0, 0] };
  let turning = false;
  let planeTurnActive = false;
  let animation = 0;
  let active = null;
  let cameraSave = 0;
  const orbitPointers = new Map();
  const session = (date) => {
    if (!sessions.has(date)) {
      sessions.set(date, { drafts: { forward: newDraft(), inverse: newDraft() }, puzzles: puzzlesFor(date) });
    }
    return sessions.get(date);
  };
  const draft = () => session(selectedDay).drafts[mode];
  const challenge = () => session(selectedDay).puzzles[mode];
  const part = () => view === "imag" ? 1 : 0;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const hasInk = (values) => values.some((value) => value !== null);
  const xAt = (i) => bounds.x * (2 * i / (count - 1) - 1);
  const frequencyLimit = 4;
  const sandboxSeeds = {
    gaussian,
    pulse: (t) => Math.abs(t) < .5 ? 1 : Math.abs(t) === .5 ? .5 : 0,
    clear: zero,
  };
  const sandbox = { signal: sample(gaussian), undo: [], stroke: null, frame: 0, spectrum: null };
  let transformBasis;
  const colorProbe = document.createElement("span");
  colorProbe.style.cssText = "position:absolute;visibility:hidden";
  colorProbe.setAttribute("aria-hidden", "true");
  root.append(colorProbe);
  const colorOf = (token) => {
    colorProbe.style.color = "var(--" + token + ")";
    return getComputedStyle(colorProbe).color;
  };
  const theme = () => ({
    prompt: ["ticket-grid", "ticket-axis", "ticket-label", "ticket-real", "ticket-imag"].map(colorOf),
    scope: ["scope-grid", "scope-axis", "scope-label", "real", "imag"].map(colorOf),
    trace: colorOf("white-trace"),
    solution: colorOf("solution-trace"),
    edge: colorOf("trace-edge"),
    compass: colorOf("stage"),
  });
  let colors = theme();

  function axisRotation(axis, angle) {
    const half = angle / 2;
    return [Math.cos(half), ...axes[axis].map((component) => component * Math.sin(half))];
  }

  function multiply([w, x, y, z], [a, b, c, d]) {
    return [
      w * a - x * b - y * c - z * d,
      w * b + x * a + y * d - z * c,
      w * c - x * d + y * a + z * b,
      w * d + x * c - y * b + z * a,
    ];
  }

  function normalize(quaternion) {
    const length = Math.hypot(...quaternion);
    return quaternion.map((coordinate) => coordinate / length);
  }

  function interpolate(from, to, t) {
    let dot = from.reduce((sum, component, i) => sum + component * to[i], 0);
    const target = dot < 0 ? to.map((component) => -component) : to;
    dot = Math.abs(dot);
    if (dot > .9995) return normalize(from.map((component, i) => component + t * (target[i] - component)));
    const angle = Math.acos(clamp(dot, 0, 1));
    const a = Math.sin((1 - t) * angle) / Math.sin(angle);
    const b = Math.sin(t * angle) / Math.sin(angle);
    return from.map((component, i) => a * component + b * target[i]);
  }

  function rotationMatrix([w, x, y, z]) {
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ];
  }

  function turn(axis, amount) {
    if (view !== "both" || animation) return;
    draft().pose = normalize(multiply(axisRotation(axis, amount), draft().pose));
    orientation = draft().pose;
  }

  function panBy(dx, dy, rect) {
    const state = draft();
    state.pan = [clamp(state.pan[0] + dx / rect.width, -.85, .85), clamp(state.pan[1] + dy / rect.height, -.85, .85)];
    cameraFraming = { zoom: state.zoom, pan: state.pan };
  }

  function zoomBy(factor, rect, [x, y]) {
    const state = draft();
    const next = clamp(state.zoom * factor, ...zoomRange);
    const ratio = next / state.zoom;
    const { cx, cy } = chartFrame(rect.width, rect.height);
    const offsetX = x - rect.left - cx;
    const offsetY = y - rect.top - cy;
    const [px, py] = state.pan;
    state.zoom = next;
    state.pan = [
      clamp((offsetX - (offsetX - px * rect.width) * ratio) / rect.width, -.85, .85),
      clamp((offsetY - (offsetY - py * rect.height) * ratio) / rect.height, -.85, .85),
    ];
    cameraFraming = { zoom: state.zoom, pan: state.pan };
  }

  function context(canvas) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(10_000_000 / (width * height)));
    const pixelsWide = Math.round(width * dpr);
    const pixelsHigh = Math.round(height * dpr);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = clamp(12 + (width - 550) / 200, 12, 20) + "px ui-monospace, monospace";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    return { ctx, width, height };
  }

  function chartFrame(width, height) {
    return { cx: (width + 13) / 2, cy: (height - 15) / 2, sx: (width - 69) / 4, sy: (height - 49) / 2.4 };
  }

  function segment(ctx, [x0, y0], [x1, y1], stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function label(ctx, text, [x, y], align = "center", color = colors.scope[2]) {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function tickLabels(ctx, project, variable, width, height, color, xScale = 1, yScale = 1) {
    for (const x of [-2, -1, 0, 1, 2]) {
      const point = project(x, -bounds.y);
      label(ctx, String(x * xScale).replace("-", "−"), [point[0], height - 11], "center", color);
    }
    label(ctx, variable, [width - 9, height - 11], "right", color);
    for (const y of [-1, 0, 1]) {
      label(ctx, String(y * yScale).replace("-", "−"), [project(-bounds.x, y)[0] - 8, project(-bounds.x, y)[1]], "right", color);
    }
  }

  function grid(ctx, project, [gridColor, axisColor], opacity = 1, drawXAxis = true) {
    ctx.save();
    ctx.globalAlpha = opacity;
    for (const x of [-2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2]) {
      segment(ctx, project(x, -bounds.y), project(x, bounds.y), x === 0 ? axisColor : gridColor);
    }
    for (const y of [-1, -.5, 0, .5, 1]) {
      if (y !== 0 || drawXAxis) segment(ctx, project(-2, y), project(2, y), y === 0 ? axisColor : gridColor);
    }
    ctx.restore();
  }

  function curve(ctx, samples, project, color, { width = 2.75, dash = [], opacity = 1, outline } = {}) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let connected = false;
    for (const [i, value] of samples.entries()) {
      if (value === null) {
        connected = false;
        continue;
      }
      const point = project(xAt(i), value);
      if (connected) ctx.lineTo(...point);
      else {
        ctx.moveTo(...point);
        if (samples[i + 1] == null) ctx.lineTo(point[0] + .01, point[1]);
      }
      connected = true;
    }
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = width + 4;
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

  function sample(fn) {
    return Array.from({ length: count }, (_, i) => fn(xAt(i)));
  }

  function complexSamples(real, imaginary, submitted) {
    return real.map((value, i) => {
      const quadrature = imaginary[i];
      if (value !== null && quadrature !== null) return [value, quadrature];
      if (submitted && (value !== null || quadrature !== null)) return [value ?? 0, quadrature ?? 0];
      return null;
    });
  }

  function drawCover() {
    const cover = context(ui.cover);
    if (!cover) return;
    const { ctx, width, height } = cover;
    const flip = mode === "forward" ? 1 : -1;
    for (let track = -10; track <= 10; track += 1) {
      ctx.strokeStyle = track % 5 === 0 ? "#291e36" : "#ffe7c9";
      ctx.lineWidth = track === 0 ? 2.8 : 1.25;
      ctx.beginPath();
      for (let i = 0; i <= 220; i += 1) {
        const t = (i / 220) * 2 - 1;
        const x = width * (.55 + .58 * t) + track * 1.7;
        const center = t - flip * track * .017;
        const envelope = Math.exp(-3 * center * center);
        const y = height * (.51 + track * .024 + .28 * envelope * Math.sin(7.2 * center + track * .125));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function drawPrompt() {
    const plot = context(ui.prompt);
    if (!plot) return;
    const { ctx, width, height } = plot;
    const { cx, cy, sx, sy } = chartFrame(width, height);
    const project = (x, y) => [cx + x * sx, cy - y * sy];
    const palette = colors.prompt;
    grid(ctx, project, palette);
    tickLabels(ctx, project, mode === "forward" ? "t" : "f", width, height, palette[2]);
    const [real, imag] = challenge().given.map(sample);
    // The dashed style keeps the two components distinguishable without color.
    curve(ctx, imag, project, palette[4], { width: 1.7, dash: [5, 4] });
    curve(ctx, real, project, palette[3], { width: 1.7 });
  }

  function spectrumOf(signal) {
    // Trapezoidal quadrature of the continuous-time Fourier transform in hertz.
    if (!transformBasis) {
      const step = 2 * bounds.x / (count - 1);
      transformBasis = Array.from({ length: count }, (_, outputIndex) => {
        const f = frequencyLimit * (2 * outputIndex / (count - 1) - 1);
        const rate = -2 * Math.PI * f;
        const real = new Float64Array(count);
        const imag = new Float64Array(count);
        for (let inputIndex = 0; inputIndex < count; inputIndex += 1) {
          const weight = step * (inputIndex === 0 || inputIndex === count - 1 ? .5 : 1);
          const phase = rate * xAt(inputIndex);
          real[inputIndex] = weight * Math.cos(phase);
          imag[inputIndex] = weight * Math.sin(phase);
        }
        return [real, imag];
      });
    }
    const spectrum = [[], []];
    for (const [cosine, sine] of transformBasis) {
      let real = 0;
      let imag = 0;
      for (let index = 0; index < count; index += 1) {
        real += signal[index] * cosine[index];
        imag += signal[index] * sine[index];
      }
      spectrum[0].push(real);
      spectrum[1].push(imag);
    }
    return spectrum;
  }

  function drawSandboxPlot(canvas, series, variable, [xScale, yScale]) {
    const plot = context(canvas);
    if (!plot) return;
    const { ctx, width, height } = plot;
    const { cx, cy, sx, sy } = chartFrame(width, height);
    const normalized = (x, y) => [cx + x * sx, cy - y * sy];
    const project = (x, y) => normalized(x, y / yScale);
    const palette = colors.scope;
    grid(ctx, normalized, palette);
    tickLabels(ctx, normalized, variable, width, height, palette[2], xScale, yScale);
    for (const [index, samples] of series.entries()) {
      curve(ctx, samples, project, palette[3 + index], { width: 2.8, dash: index ? [6, 4] : [] });
    }
  }

  function drawSandbox() {
    if (screen !== "sandbox") return;
    sandbox.spectrum ??= spectrumOf(sandbox.signal);
    const peak = Math.max(...sandbox.spectrum.flat().map(Math.abs));
    const yScale = [.25, .5, 1, 2, 3, 4, 5].find((level) => level * bounds.y >= peak) ?? 5;
    drawSandboxPlot(ui["sandbox-signal"], [sandbox.signal], "t", [1, 1]);
    drawSandboxPlot(ui["sandbox-spectrum"], sandbox.spectrum, "f", [frequencyLimit / bounds.x, yScale]);
    ui["sandbox-undo"].disabled = sandbox.undo.length === 0;
  }

  function cameraPoint(matrix, x, real, imag, mix) {
    const [horizontal, vertical, depth] = matrix.map(([a, b, c]) => a * x + b * real + c * imag);
    const perspective = 1 / (1 - depth * perspectiveStrength * mix);
    return [horizontal * perspective, vertical * perspective];
  }

  function fitOrbit(matrix, width, height, curves) {
    let extentX = 0;
    let extentY = 0;
    const measure = (x, real, imag) => {
      const [horizontal, vertical] = cameraPoint(matrix, x, real, imag, 1);
      extentX = Math.max(extentX, Math.abs(horizontal));
      extentY = Math.max(extentY, Math.abs(vertical));
    };
    for (const corner of orbitCorners) measure(...corner);
    for (const curve of curves) {
      for (const [index, point] of curve.entries()) {
        if (point) measure(xAt(index), ...point);
      }
    }
    const padX = Math.max(23, width * .06);
    const padY = Math.max(26, height * .075);
    return Math.min((width / 2 - padX) / extentX, (height / 2 - padY) / extentY);
  }

  function drawAnswer() {
    const plot = context(ui.draw);
    if (!plot) return;
    const { ctx, width, height } = plot;
    const { cx, cy, sx, sy } = chartFrame(width, height);
    const state = draft();
    const finalOrbit = view === "both" && state.done;
    const sketch = view === "both" ? complexSamples(...state.lines, state.done) : [];
    const solution = finalOrbit ? complexSamples(...challenge().answer.map(sample), true) : [];
    const curves = [sketch, solution];
    const matrix = rotationMatrix(orientation);
    const scale = orbitMix > 0
      ? Math.min(fitOrbit(homeMatrix, width, height, curves), fitOrbit(matrix, width, height, curves)) * cameraFraming.zoom
      : 1;
    const scaleX = sx + (scale - sx) * orbitMix;
    const scaleY = sy + (scale - sy) * orbitMix;
    const originX = cx + cameraFraming.pan[0] * width * orbitMix;
    const originY = cy + cameraFraming.pan[1] * height * orbitMix;
    const project = (x, re, im) => {
      const [horizontal, vertical] = cameraPoint(matrix, x, re, im, orbitMix);
      return [originX + horizontal * scaleX, originY - vertical * scaleY];
    };
    const planes = [(x, y) => project(x, y, 0), (x, y) => project(x, 0, y)];
    const isFlat = !turning && view !== "both";
    const visiblePlanes = isFlat ? [part()] : Math.abs(matrix[2][2]) >= Math.abs(matrix[2][1]) ? [1, 0] : [0, 1];
    const palette = colors.scope;
    const variable = mode === "forward" ? "f" : "t";
    const reveal = finalOrbit ? clamp((orbitMix - .24) / .62, 0, 1) : 0;
    for (const [order, index] of visiblePlanes.entries()) {
      const projection = planes[index];
      if (!isFlat) {
        ctx.save();
        ctx.globalAlpha = (planeTurnActive ? .16 : .075) * orbitMix;
        ctx.fillStyle = palette[3 + index];
        ctx.beginPath();
        ctx.moveTo(...projection(-2, -1.2));
        for (const [x, y] of [[2, -1.2], [2, 1.2], [-2, 1.2]]) ctx.lineTo(...projection(x, y));
        ctx.closePath();
        ctx.fill();
        if (planeTurnActive) {
          ctx.globalAlpha = .62 * orbitMix;
          ctx.strokeStyle = palette[3 + index];
          ctx.lineWidth = 1.4;
          if (index === 1) ctx.setLineDash([5, 4]);
          ctx.stroke();
        }
        ctx.restore();
      }
      grid(ctx, projection, palette, isFlat || order === 1 ? 1 : .6, order === visiblePlanes.length - 1);
    }
    if (view === "both" && orbitMix > .26) {
      ctx.save();
      ctx.globalAlpha = .8 * orbitMix;
      segment(ctx, project(0, -bounds.y, 0), project(0, bounds.y, 0), palette[3]);
      segment(ctx, project(0, 0, -bounds.y), project(0, 0, bounds.y), palette[4]);
      ctx.restore();
    }
    if (isFlat) tickLabels(ctx, planes[part()], variable, width, height, palette[2]);
    const projectComplex = (x, [real, imag]) => project(x, real, imag);
    if (reveal > 0) {
      ctx.save();
      ctx.globalAlpha = reveal * .37;
      ctx.setLineDash([3, 4]);
      for (let index = 15; index < count - 1; index += 15) {
        const [real, imag] = state.lines.map((line) => line[index]);
        if (real === null || imag === null) continue;
        const x = xAt(index);
        const combined = project(x, real, imag);
        if (Math.abs(imag) > .04) segment(ctx, project(x, real, 0), combined, palette[3]);
        if (Math.abs(real) > .04) segment(ctx, project(x, 0, imag), combined, palette[4]);
      }
      ctx.restore();
      const traceWidth = clamp(width / 185, 5, 9);
      curve(ctx, solution, projectComplex, colors.solution, { width: traceWidth * .6, dash: [7, 5], opacity: reveal * .87 });
      curve(ctx, sketch, projectComplex, colors.trace, { width: traceWidth, outline: colors.edge, opacity: reveal });
    } else if (view === "both" && !state.done && orbitMix > .65) {
      curve(ctx, sketch, projectComplex, colors.trace, { width: 3.4, outline: colors.edge });
    }
    for (const index of visiblePlanes) {
      const plane = planes[index];
      if (state.done && !finalOrbit) {
        curve(ctx, sample(challenge().answer[index]), plane, colors.solution, { width: 2.2, dash: [6, 4] });
      }
      curve(ctx, state.lines[index], plane, palette[3 + index], {
        width: 2.75,
        dash: finalOrbit && index === 1 ? [6, 4] : [],
        opacity: finalOrbit ? .90 : 1,
      });
    }
    if (orbitMix > .65 || (planeTurnActive && orbitMix > .26)) {
      const anchors = [
        [variable, project(2.16, 0, 0), palette[2]],
        ["Re", project(0, 1.39, 0), palette[3]],
        ["Im", project(0, 0, 1.39), palette[4]],
      ];
      const placed = [];
      for (const [text, [x, y], color] of anchors) {
        if (x < 12 || x > width - 12 || y < 12 || y > height - 12) continue;
        const adjustedX = clamp(x, 13, width - 13);
        let adjustedY = clamp(y - 9, 12, height - 27);
        while (adjustedY + 15 < height - 10 && placed.some(([px, py]) => Math.abs(adjustedX - px) < 24 && Math.abs(adjustedY - py) < 14)) adjustedY += 15;
        label(ctx, text, [adjustedX, adjustedY], "center", color);
        placed.push([adjustedX, adjustedY]);
      }
      drawCompass(ctx, matrix, height, variable);
    }
  }

  function drawCompass(ctx, matrix, height, variable) {
    const origin = [40, height - 39];
    const labels = [variable, "Re", "Im"];
    const axisColors = [colors.scope[2], colors.scope[3], colors.scope[4]];
    ctx.save();
    ctx.font = "12px ui-monospace, monospace";
    ctx.beginPath();
    ctx.arc(...origin, 31, 0, Math.PI * 2);
    ctx.fillStyle = colors.compass;
    ctx.fill();
    const order = [0, 1, 2].sort((a, b) => matrix[2][a] - matrix[2][b]);
    for (const index of order) {
      const x = matrix[0][index];
      const y = -matrix[1][index];
      segment(ctx, origin, [origin[0] + x * 19, origin[1] + y * 19], axisColors[index]);
      if (Math.hypot(x, y) > .35) {
        label(ctx, labels[index], [origin[0] + x * 27, origin[1] + y * 27], "center", axisColors[index]);
      }
    }
    ctx.restore();
  }

  function rotate(changePlane = false) {
    cancelAnimationFrame(animation);
    const from = orientation;
    const to = view === "both" ? draft().pose : face[view];
    const initialMix = orbitMix;
    const targetMix = view === "both" ? 1 : 0;
    const fromFrame = cameraFraming;
    const toFrame = view === "both" ? { zoom: draft().zoom, pan: draft().pan } : { zoom: 1, pan: [0, 0] };
    if (reducedMotion.matches) {
      orientation = to;
      orbitMix = targetMix;
      cameraFraming = toFrame;
      turning = false;
      planeTurnActive = false;
      animation = 0;
      drawAnswer();
      return;
    }
    turning = true;
    planeTurnActive = changePlane;
    const duration = changePlane ? 1250 : 410;
    const started = performance.now();
    const step = (now) => {
      const t = clamp((now - started) / duration, 0, 1);
      const ease = changePlane ? (1 - Math.cos(Math.PI * t)) / 2 : 1 - (1 - t) ** 3;
      const bank = changePlane && t < 1 ? Math.sin(Math.PI * t) ** 2 : 0;
      orientation = interpolate(from, to, ease);
      orbitMix = initialMix + (targetMix - initialMix) * ease;
      if (bank > 0) {
        const lean = view === "imag" ? 1 : -1;
        orientation = multiply(axisRotation("z", lean * bank * .16),
          multiply(axisRotation("y", bank * -.39), orientation));
        orbitMix += (1 - orbitMix) * bank * .52;
      }
      cameraFraming = {
        zoom: fromFrame.zoom + (toFrame.zoom - fromFrame.zoom) * ease,
        pan: fromFrame.pan.map((value, i) => value + (toFrame.pan[i] - value) * ease),
      };
      turning = t < 1;
      planeTurnActive = changePlane && turning;
      drawAnswer();
      if (turning) animation = requestAnimationFrame(step);
      else {
        animation = 0;
        if (changePlane) syncTurnControls();
      }
    };
    animation = requestAnimationFrame(step);
  }

  function accuracy(values, answer) {
    const points = values.filter((value) => value !== null).length;
    const target = sample(answer);
    const rms = (series) => Math.sqrt(series.reduce((sum, value) => sum + value ** 2, 0) / count);
    const error = rms(values.map((value, i) => (value ?? 0) - target[i]));
    const tolerance = .025;
    const reference = Math.max(rms(target), .16);
    const likeness = 1 - clamp((error - tolerance) / (reference - tolerance), 0, 1);
    return 100 * likeness * (points / count) ** .55;
  }

  function scoreText(attempt = draft(), puzzle = challenge()) {
    const scores = attempt.lines.map((values, p) => Math.round(accuracy(values, puzzle.answer[p])));
    return { scores, total: Math.round((scores[0] + scores[1]) / 2) };
  }

  function recordScore(date, direction, total) {
    if (!Number.isInteger(date) || date > day || date < Math.min(launchDay, day - 3650) ||
        !Number.isInteger(total) || total < 0 || total > 100) return;
    const entry = personalBests.get(date) ?? {};
    entry[direction] = Math.max(total, entry[direction] ?? 0);
    personalBests.set(date, entry);
  }

  function makeDateRow(date, playable) {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    const time = document.createElement("time");
    heading.scope = "row";
    const dateValue = new Date(date * millisInDay);
    const dateLabel = archiveFormatter.format(dateValue);
    time.dateTime = dateValue.toISOString().slice(0, 10);
    time.textContent = playable && date === day ? "Today · " + dateLabel : dateLabel;
    heading.append(time);
    row.append(heading);
    for (const direction of directions) {
      const cell = document.createElement("td");
      const best = personalBests.get(date)?.[direction];
      if (playable) {
        const button = document.createElement("button");
        const name = direction === "forward" ? "forward FT" : "inverse FT";
        button.type = "button";
        button.textContent = best === undefined ? "Play →" : best + "% ↗";
        button.toggleAttribute("data-recorded", best !== undefined);
        button.setAttribute("aria-label", "Play " + name + " for " + dateLabel + (best === undefined ? "" : ", best " + best + "%"));
        button.addEventListener("click", () => {
          if (openPuzzle(date, direction)) modeButtons.find((control) => control.dataset.mode === direction).focus();
        });
        cell.append(button);
      } else {
        cell.textContent = best === undefined ? "—" : best + "%";
      }
      row.append(cell);
    }
    return row;
  }

  function renderPages() {
    const playing = screen === "game";
    ui.game.hidden = !playing;
    ui.modes.hidden = !playing;
    ui.archive.hidden = screen !== "archive";
    ui.scores.hidden = screen !== "scores";
    ui.sandbox.hidden = screen !== "sandbox";
    for (const button of pageButtons) {
      const activePage = playing ? (selectedDay === day ? "today" : "archive") : screen;
      button.setAttribute("aria-pressed", String(button.dataset.page === activePage));
    }
    if (screen === "archive") {
      const releasedCount = day - launchDay + 1;
      const dates = Array.from({ length: Math.min(releasedCount, archiveLimit) }, (_, i) => day - i);
      ui["archive-rows"].replaceChildren(...dates.map((date) => makeDateRow(date, true)));
      ui["archive-more"].hidden = releasedCount <= archiveLimit;
    } else if (screen === "scores") {
      const dates = [...personalBests.keys()].sort((a, b) => b - a);
      ui["scores-empty"].hidden = dates.length > 0;
      ui["scores-table"].hidden = dates.length === 0;
      ui["scores-rows"].replaceChildren(...dates.map((date) => makeDateRow(date, false)));
    }
  }

  function syncTurnControls() {
    const name = view === "imag" ? "imaginary" : "real";
    ui.draw.setAttribute("aria-busy", String(planeTurnActive));
    ui.next.setAttribute("aria-disabled", String(planeTurnActive));
    ui.next.textContent = planeTurnActive ? "Turning…" : view === "real" ? "Draw imaginary →" : "Check sketch";
    if (planeTurnActive) {
      ui.instruction.textContent = "Turning to the " + name + " plane…";
    } else if (view === "both") {
      ui.instruction.textContent = coarsePointer.matches ?
        "Drag to orbit · Pinch to zoom · Two-finger drag to pan or twist to roll." :
        "Drag to orbit · Scroll to zoom · Option-drag to pan · Shift-drag to roll.";
    } else if (draft().done) {
      ui.instruction.textContent = "Compare your sketch with the dashed solution.";
    } else {
      ui.instruction.textContent = "Draw the " + name + " part across the grid.";
    }
  }

  function render() {
    const forward = mode === "forward";
    const state = draft();
    const editing = view !== "both" && !state.done;
    renderPages();
    ui.daily.textContent = screen === "sandbox" ? "Practice" :
      (screen === "game" && selectedDay !== day ? "Archive puzzle · " + formatDay(selectedDay) :
        "Daily Fourier puzzle · " + formatDay(day)) + " UTC";
    ui.difficulty.hidden = screen !== "game";
    const difficulty = session(selectedDay).puzzles.difficulty;
    ui.difficulty.dataset.difficulty = difficulty;
    ui["difficulty-label"].textContent = difficulty[0].toUpperCase() + difficulty.slice(1);
    ui.title.textContent = forward ? "Draw the spectrum" : "Draw the time signal";
    ui.given.textContent = forward ? "Given · Time domain" : "Given · Frequency domain";
    ui["input-label"].textContent = forward ? "x(t)" : "X(f)";
    ui.formula.textContent = challenge().formula;
    ui.prompt.setAttribute("aria-label", "Given " + challenge().formula);
    ui["answer-label"].textContent = forward ? "Your X(f)" : "Your x(t)";
    ui["hint-text"].textContent = challenge().hint;
    ui["hint-text"].hidden = !state.hint;
    ui.hint.setAttribute("aria-expanded", String(state.hint));
    ui.hint.textContent = state.hint ? "Hint −" : "Hint +";
    for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    for (const button of viewButtons) button.setAttribute("aria-pressed", String(button.dataset.view === view));
    ui.draw.toggleAttribute("data-readonly", !editing);
    ui.draw.toggleAttribute("data-orbit", view === "both");
    ui.board.dataset.plane = view;
    ui.home.disabled = view !== "both";
    ui["orbit-key"].hidden = view !== "both" || !state.done;
    ui["drawing-tools"].hidden = !editing;
    ui.draw.setAttribute("aria-label", view === "both" ?
      (state.done ? "3D view of the real and imaginary plane traces, your combined complex sketch, and the dashed solution" : "Rotatable 3D view of the real and imaginary sketches") :
      "Drawing grid for the " + (view === "real" ? "real" : "imaginary") + " part");
    ui.undo.disabled = !editing || state.undo[part()].length === 0;
    ui.zero.disabled = !editing;
    ui.result.hidden = !state.done;
    syncTurnControls();
    if (state.done) {
      const { scores, total } = scoreText();
      ui.result.dataset.match = total >= 80 ? "high" : total >= 50 ? "medium" : "low";
      ui.score.textContent = "Match " + total + "% · Real " + scores[0] + "% · Imaginary " + scores[1] + "%";
      ui.explanation.textContent = challenge().explanation;
    }
    drawCover();
    drawPrompt();
    drawAnswer();
    drawSandbox();
  }

  function packDrafts(date) {
    const packed = {};
    for (const [key, state] of Object.entries(session(date).drafts)) {
      packed[key] = { done: state.done, hint: state.hint, lines: state.lines, pose: state.pose, zoom: state.zoom, pan: state.pan };
    }
    return packed;
  }

  function storeState() {
    const scores = [...personalBests.entries()].sort(([a], [b]) => b - a).slice(0, 60);
    const drafts = [...sessions.keys()].filter(isPublished).map((date) => [date, packDrafts(date)]);
    const saved = { day, selectedDay, screen, mode, view, cameraRevision, scores, drafts, sandboxSignal: sandbox.signal };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Storage may be disabled. The current session can still be played.
    }
  }

  function loadState() {
    try {
      return JSON.parse(window.localStorage.getItem(storageKey));
    } catch {
      return null;
    }
  }

  const isPublished = (date) => Number.isInteger(date) && date >= launchDay && date <= day;

  function unpackDrafts(date, packed, restoreCamera) {
    if (!isPublished(date) || !packed) return;
    const item = session(date);
    for (const [key, state] of Object.entries(item.drafts)) {
      const entry = packed[key];
      if (!Array.isArray(entry?.lines) || entry.lines.length !== 2) continue;
      if (!entry.lines.every((line) => Array.isArray(line) && line.length === count)) continue;
      state.lines = entry.lines.map((line) => line.map((value) => Number.isFinite(value) ? clamp(value, -bounds.y, bounds.y) : null));
      state.done = entry.done === true && state.lines.every(hasInk);
      state.hint = entry.hint === true;
      if (restoreCamera) {
        if (Array.isArray(entry.pose) && entry.pose.length === 4 && entry.pose.every(Number.isFinite) && Math.hypot(...entry.pose) > .001) {
          state.pose = normalize(entry.pose);
        }
        if (Number.isFinite(entry.zoom)) state.zoom = clamp(entry.zoom, ...zoomRange);
        if (Array.isArray(entry.pan) && entry.pan.length === 2 && entry.pan.every(Number.isFinite)) {
          state.pan = entry.pan.map((value) => clamp(value, -.85, .85));
        }
      }
      if (state.done) recordScore(date, key, scoreText(state, item.puzzles[key]).total);
    }
  }

  function snapCamera() {
    cancelAnimationFrame(animation);
    animation = 0;
    turning = false;
    planeTurnActive = false;
    orientation = view === "both" ? draft().pose : face[view];
    orbitMix = view === "both" ? 1 : 0;
    cameraFraming = view === "both" ? { zoom: draft().zoom, pan: draft().pan } : { zoom: 1, pan: [0, 0] };
  }

  function restoreState(saved) {
    if (!saved) return;
    if (Array.isArray(saved.scores)) {
      for (const entry of saved.scores) {
        if (!Array.isArray(entry)) continue;
        for (const direction of directions) recordScore(entry[0], direction, entry[1]?.[direction]);
      }
    }
    if (Array.isArray(saved.sandboxSignal) && saved.sandboxSignal.length === count) {
      sandbox.signal = saved.sandboxSignal.map((value) => Number.isFinite(value) ? clamp(value, -bounds.y, bounds.y) : 0);
      sandbox.spectrum = null;
    }
    const restoreCamera = saved.cameraRevision === cameraRevision;
    if (Array.isArray(saved.drafts)) {
      for (const entry of saved.drafts) {
        if (Array.isArray(entry)) unpackDrafts(entry[0], entry[1], restoreCamera);
      }
    }
    if (saved.day === day) {
      const savedSelection = saved.selectedDay ?? saved.day;
      const canRestoreSelection = isPublished(savedSelection);
      selectedDay = canRestoreSelection ? savedSelection : day;
      if (["game", "archive", "scores", "sandbox"].includes(saved.screen)) screen = saved.screen;
      if (directions.includes(saved.mode)) mode = saved.mode;
      if (canRestoreSelection && ["real", "imag", "both"].includes(saved.view)) view = saved.view;
      else if (draft().done) view = "both";
    }
    snapCamera();
    render();
  }

  function openPuzzle(date, direction) {
    if (!isPublished(date) || active || orbitPointers.size) return false;
    if (selectedDay !== date || mode !== direction || screen !== "game") {
      selectedDay = date;
      mode = direction;
      screen = "game";
      view = draft().done ? "both" : "real";
      if (view === "both") Object.assign(draft(), defaultFunctionCamera());
      ui.error.hidden = true;
      ui["share-box"].hidden = true;
      snapCamera();
      render();
      storeState();
    }
    return true;
  }

  function setView(next) {
    if (next === view || active || orbitPointers.size) return;
    const changePlane = view !== "both" && next !== "both";
    if (next === "both") Object.assign(draft(), defaultFunctionCamera());
    view = next;
    ui.error.hidden = true;
    rotate(changePlane);
    render();
    storeState();
  }

  function setError(message) {
    ui.error.textContent = message;
    ui.error.hidden = false;
  }

  function saveUndo(p) {
    const history = draft().undo[p];
    history.push([...draft().lines[p]]);
    if (history.length > 24) history.shift();
  }

  function writeStrokePoint(canvas, event, stroke, line) {
    const rect = canvas.getBoundingClientRect();
    const { cx, cy, sx, sy } = chartFrame(rect.width, rect.height);
    const x = clamp((event.clientX - rect.left - cx) / sx, -2, 2);
    const i = Math.round((x / bounds.x + 1) * (count - 1) / 2);
    const y = Math.round(clamp((cy - (event.clientY - rect.top)) / sy, -bounds.y, bounds.y) * 1000) / 1000;
    const { last } = stroke;
    if (last && last.i !== i) {
      const left = Math.min(i, last.i);
      const right = Math.max(i, last.i);
      for (let bin = left; bin <= right; bin += 1) {
        const value = last.y + (y - last.y) * (bin - last.i) / (i - last.i);
        line[bin] = Math.round(value * 1000) / 1000;
      }
    } else {
      line[i] = y;
    }
    stroke.last = { i, y };
  }

  function addPoint(event) {
    writeStrokePoint(ui.draw, event, active, draft().lines[part()]);
  }

  function sandboxPoint(event) {
    writeStrokePoint(ui["sandbox-signal"], event, sandbox.stroke, sandbox.signal);
    sandbox.spectrum = null;
    if (!sandbox.frame) {
      sandbox.frame = requestAnimationFrame(() => {
        sandbox.frame = 0;
        drawSandbox();
      });
    }
  }

  function saveSandboxUndo() {
    sandbox.undo.push([...sandbox.signal]);
    if (sandbox.undo.length > 24) sandbox.undo.shift();
  }

  function setSandboxSignal(signal) {
    sandbox.signal = signal;
    sandbox.spectrum = null;
    drawSandbox();
    storeState();
  }

  const sandboxCanvas = ui["sandbox-signal"];
  sandboxCanvas.addEventListener("pointerdown", (event) => {
    if (screen !== "sandbox" || sandbox.stroke || event.button !== 0) return;
    sandboxCanvas.setPointerCapture(event.pointerId);
    sandbox.stroke = { id: event.pointerId, last: null };
    saveSandboxUndo();
    sandboxPoint(event);
  });
  sandboxCanvas.addEventListener("pointermove", (event) => {
    if (sandbox.stroke?.id !== event.pointerId) return;
    const points = event.getCoalescedEvents?.();
    if (points?.length) points.forEach(sandboxPoint);
    else sandboxPoint(event);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    sandboxCanvas.addEventListener(type, (event) => {
      if (sandbox.stroke?.id !== event.pointerId) return;
      if (type === "pointerup") sandboxPoint(event);
      sandbox.stroke = null;
      storeState();
    });
  }
  for (const button of sandboxPresets) {
    button.addEventListener("click", () => {
      if (sandbox.stroke) return;
      saveSandboxUndo();
      setSandboxSignal(sample(sandboxSeeds[button.dataset.sandboxPreset]));
    });
  }
  ui["sandbox-undo"].addEventListener("click", () => {
    if (sandbox.stroke || !sandbox.undo.length) return;
    setSandboxSignal(sandbox.undo.pop());
  });

  function pointerPosition(event) {
    return [event.clientX, event.clientY];
  }

  function gesture(points) {
    const [[x1, y1], [x2, y2]] = points;
    return { angle: Math.atan2(y2 - y1, x2 - x1), distance: Math.hypot(x2 - x1, y2 - y1), center: [(x1 + x2) / 2, (y1 + y2) / 2] };
  }

  function dragCamera(event) {
    const previous = orbitPointers.get(event.pointerId);
    const point = pointerPosition(event);
    const rect = ui.draw.getBoundingClientRect();
    if (orbitPointers.size === 2) {
      const before = gesture(orbitPointers.values());
      orbitPointers.set(event.pointerId, point);
      const after = gesture(orbitPointers.values());
      panBy(after.center[0] - before.center[0], after.center[1] - before.center[1], rect);
      if (before.distance > 8 && after.distance > 8) zoomBy(after.distance / before.distance, rect, after.center);
      const delta = after.angle - before.angle;
      turn("z", -Math.atan2(Math.sin(delta), Math.cos(delta)));
    } else {
      orbitPointers.set(event.pointerId, point);
      const dx = point[0] - previous[0];
      const dy = point[1] - previous[1];
      if (event.altKey) panBy(dx, dy, rect);
      else if (event.shiftKey) turn("z", -dx * .011);
      else {
        turn("y", dx * .011);
        turn("x", dy * .011);
      }
    }
    drawAnswer();
  }

  function queueCameraSave() {
    clearTimeout(cameraSave);
    cameraSave = setTimeout(storeState, 160);
  }

  ui.draw.addEventListener("wheel", (event) => {
    if (view !== "both" || animation || orbitPointers.size || event.deltaY === 0) return;
    event.preventDefault();
    const rect = ui.draw.getBoundingClientRect();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
    zoomBy(Math.exp(clamp(-pixels * .002, -.6, .6)), rect, pointerPosition(event));
    drawAnswer();
    queueCameraSave();
  }, { passive: false });

  ui.draw.addEventListener("pointerdown", (event) => {
    if (animation || event.button !== 0) return;
    if (view === "both") {
      if (orbitPointers.size >= 2 || (orbitPointers.size && event.pointerType !== "touch")) return;
      ui.draw.setPointerCapture(event.pointerId);
      orbitPointers.set(event.pointerId, pointerPosition(event));
      ui.draw.toggleAttribute("data-dragging", true);
      return;
    }
    if (draft().done || active) return;
    ui.draw.setPointerCapture(event.pointerId);
    active = { id: event.pointerId, last: null };
    saveUndo(part());
    ui.error.hidden = true;
    addPoint(event);
    drawAnswer();
  });
  ui.draw.addEventListener("pointermove", (event) => {
    if (orbitPointers.has(event.pointerId)) {
      dragCamera(event);
      return;
    }
    if (active?.id !== event.pointerId) return;
    const samples = event.getCoalescedEvents?.();
    if (samples?.length) samples.forEach(addPoint);
    else addPoint(event);
    drawAnswer();
  });
  function endStroke(event) {
    if (orbitPointers.delete(event.pointerId)) {
      if (!orbitPointers.size) {
        ui.draw.toggleAttribute("data-dragging", false);
        storeState();
      }
      return;
    }
    if (active?.id !== event.pointerId) return;
    if (event.type === "pointerup") addPoint(event);
    active = null;
    render();
    storeState();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) ui.draw.addEventListener(type, endStroke);

  for (const button of pageButtons) button.addEventListener("click", () => {
    if (active || orbitPointers.size || sandbox.stroke) return;
    const next = button.dataset.page;
    if (next === "today") {
      openPuzzle(day, mode);
      return;
    }
    screen = next;
    render();
    storeState();
  });
  ui["archive-more"].addEventListener("click", () => {
    const firstAdded = ui["archive-rows"].rows.length;
    archiveLimit += archiveBatch;
    renderPages();
    ui["archive-rows"].rows[firstAdded]?.querySelector("button")?.focus();
  });
  for (const button of modeButtons) button.addEventListener("click", () => {
    openPuzzle(selectedDay, button.dataset.mode);
  });
  for (const button of viewButtons) button.addEventListener("click", () => setView(button.dataset.view));
  const arrowSteps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  functionView.addEventListener("keydown", (event) => {
    if (view !== "both" || animation || orbitPointers.size || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (Object.hasOwn(arrowSteps, event.key)) {
      const [dx, dy] = arrowSteps[event.key];
      if (event.shiftKey) panBy(dx * 24, dy * 24, ui.draw.getBoundingClientRect());
      else {
        turn("y", dx * Math.PI / 18);
        turn("x", dy * Math.PI / 18);
      }
    } else if (key === "+" || key === "=" || key === "-") {
      const rect = ui.draw.getBoundingClientRect();
      const { cx, cy } = chartFrame(rect.width, rect.height);
      zoomBy(key === "-" ? .8 : 1.25, rect, [rect.left + cx, rect.top + cy]);
    } else if (key === "q" || key === "e") {
      turn("z", (key === "q" ? 1 : -1) * Math.PI / 18);
    } else return;
    event.preventDefault();
    drawAnswer();
    queueCameraSave();
  });
  ui.home.addEventListener("click", () => {
    if (view !== "both" || orbitPointers.size) return;
    Object.assign(draft(), defaultFunctionCamera());
    rotate();
    storeState();
  });
  ui.hint.addEventListener("click", () => {
    draft().hint = !draft().hint;
    render();
    storeState();
  });
  ui.undo.addEventListener("click", () => {
    if (active || ui.undo.disabled) return;
    draft().lines[part()] = draft().undo[part()].pop();
    render();
    storeState();
  });
  ui.zero.addEventListener("click", () => {
    if (active || ui.zero.disabled) return;
    saveUndo(part());
    draft().lines[part()] = Array(count).fill(0);
    ui.error.hidden = true;
    render();
    storeState();
  });
  ui.next.addEventListener("click", () => {
    if (active || planeTurnActive || view === "both" || draft().done) return;
    if (view === "real") setView("imag");
    else if (draft().lines.every((values) => values.filter((value) => value !== null).length > 1)) {
      draft().done = true;
      recordScore(selectedDay, mode, scoreText().total);
      setView("both");
    } else {
      setError("Add a stroke or select Set zero on both planes.");
    }
  });
  ui.share.addEventListener("click", () => {
    const name = mode === "forward" ? "Forward FT" : "Inverse FT";
    ui["share-value"].value = "Guess the FT ∿ · " + formatDay(selectedDay) + " UTC\n" + name + " · " + scoreText().total + "% match";
    ui["share-box"].hidden = false;
    ui["share-value"].focus();
    ui["share-value"].select();
  });
  ui.retry.addEventListener("click", () => {
    if (active || orbitPointers.size) return;
    session(selectedDay).drafts[mode] = newDraft();
    ui["share-box"].hidden = true;
    setView("real");
    render();
    storeState();
  });

  const redraw = () => {
    root.toggleAttribute("data-compact", root.clientWidth <= 650);
    root.toggleAttribute("data-narrow", root.clientWidth <= 370);
    colors = theme();
    drawCover();
    drawPrompt();
    drawAnswer();
    drawSandbox();
  };
  const resize = new ResizeObserver(redraw);
  resize.observe(root);
  resize.observe(ui.draw);
  resize.observe(ui.prompt);
  resize.observe(ui.cover);
  resize.observe(ui["sandbox-signal"]);
  resize.observe(ui["sandbox-spectrum"]);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
  redraw();
  const saved = loadState();
  if (saved) restoreState(saved);
  else render();

  let midnightTimer;
  function refreshDay() {
    clearTimeout(midnightTimer);
    const now = Date.now();
    const utcDay = Math.floor(now / millisInDay);
    if (utcDay > day) {
      day = utcDay;
      render();
    }
    midnightTimer = setTimeout(refreshDay, (utcDay + 1) * millisInDay - now);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDay();
  });
  refreshDay();
})();

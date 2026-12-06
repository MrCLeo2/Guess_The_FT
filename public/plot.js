const mono = "11px ui-monospace, SFMono-Regular, Consolas, monospace";

export function drawPlot(canvas, { trace, impulses, isSignal = false }) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;

  const pixelRatio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);

  const ctx = canvas.getContext("2d");
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  const xLimit = isSignal ? 2 : 4;
  const yMin = isSignal ? -1.2 : 0;
  const yMax = 1.2;
  const left = isSignal ? 36 : 12;
  const right = width - (isSignal ? 23 : 12);
  const top = isSignal ? 16 : 4;
  const bottom = height - (isSignal ? 27 : 17);
  const x = (value) => left + (value + xLimit) / (2 * xLimit) * (right - left);
  const y = (value) => bottom - (value - yMin) / (yMax - yMin) * (bottom - top);
  const line = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  ctx.font = mono;
  ctx.fillStyle = "#9aa9a6";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  const labels = isSignal ? [-2, -1, 0, 1, 2] : [-4, 0, 4];
  for (let step = -4; step <= 4; step += 1) {
    const value = step * xLimit / 4;
    ctx.strokeStyle = step === 0 ? "#4a5b5d" : "#263335";
    line(x(value), top, x(value), bottom);
    if (labels.includes(value)) ctx.fillText(String(value).replace("-", "−"), x(value), bottom + 5);
  }

  const levels = isSignal ? [-1, -0.5, 0, 0.5, 1] : [0, 0.5, 1];
  for (const level of levels) {
    ctx.strokeStyle = level === 0 ? "#4a5b5d" : "#263335";
    line(left, y(level), right, y(level));
    if (isSignal && Number.isInteger(level)) {
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(String(level).replace("-", "−"), left - 8, y(level));
    }
  }

  const color = isSignal ? "#baf57f" : "#ffd195";
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = isSignal ? 2.6 : 1.7;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (impulses) {
    for (const frequency of impulses) {
      line(x(frequency), y(0), x(frequency), y(1));
      ctx.beginPath();
      ctx.arc(x(frequency), y(1), 2.5, 0, 2 * Math.PI);
      ctx.fill();
    }
    return;
  }

  const drawTrace = () => {
    ctx.beginPath();
    const samples = Math.ceil((right - left) * 2);
    for (let i = 0; i <= samples; i += 1) {
      const value = -xLimit + 2 * xLimit * i / samples;
      if (i === 0) ctx.moveTo(x(value), y(trace(value)));
      else ctx.lineTo(x(value), y(trace(value)));
    }
  };

  drawTrace();
  if (isSignal) {
    ctx.lineTo(right, y(0));
    ctx.lineTo(left, y(0));
    ctx.closePath();
    ctx.fillStyle = "#baf57f13";
    ctx.fill();
    drawTrace();
  }
  ctx.stroke();
}

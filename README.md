# Guess the Fourier Transform

A daily drawing game for forward and inverse Fourier transforms. Sketch the
real and imaginary parts, then compare your combined curve with the solution
in 3D.

- A new forward and inverse puzzle unlock at midnight UTC. The archive keeps every released puzzle from December 6, 2026 onward.
- Each Monday–Sunday schedule shuffles three Easy, two Medium, and two Hard days. Both directions share the day's difficulty.
- The scoreboard, drafts, and sandbox sketch are saved in the current browser.
- The sandbox shows the Fourier spectrum of a time signal as you draw.

## Run locally

From the repository root, run the following command.

```sh
python3 -m http.server 8000 --directory public
```

Open [the local site](http://localhost:8000).

## Deploy to Vercel

Import this repository in [Vercel](https://vercel.com/new) and use the repository root. The configuration serves `public/` directly without a build step or environment variables.

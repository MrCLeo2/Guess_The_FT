# Guess the Fourier Transform

A five-round visual quiz. Match each continuous-time signal to its normalized Fourier magnitude spectrum, then check the explanation. The first session introduces five signal pairs. Replays draw from the full question bank and shuffle the answer choices.

## Run locally

From the repository root, run:

```sh
python3 -m http.server 8000 --directory public
```

Open [the local quiz](http://localhost:8000).

## Deploy to Vercel

Import this repository at [Vercel New Project](https://vercel.com/new), leave the root directory at the repository root, and deploy. The configuration serves `public/` directly. No build, dependencies, or environment variables are required.

# Splitting spike

Open `/spike/` on the deployed site (https://amxth.github.io/stem-spitter/spike/). It downloads 4 models from Hugging Face (pinned revisions, cached on the phone):

| Model | Use | Size | Licence |
|---|---|---|---|
| WeSpeaker CAM++ (VoxCeleb) via `csukuangfj/speaker-embedding-models` | speaker fingerprints, "turns" split, labelling outputs | 29 MB | Apache-2.0 (WeSpeaker) |
| SepFormer/Conv-TasNet 2-speaker int8 via `Mazino0/conv-tasnet-onnx` | overlapping voices (8 kHz) | 31 MB | Apache-2.0 (SpeechBrain export) |
| Spleeter 2-stem int8 via `csukuangfj/sherpa-onnx-spleeter-2stems-int8` | voice vs instrument | 2 × 26 MB | MIT (Deezer Spleeter) |

Methods: `src/sep/methods/{turns,sepformer,spleeter}.ts`, tested against real speech in `tests/models/` (`npm run test:models`, needs the files in `SS_MODELS`).

Server benchmark (one CPU thread, 8 s take): Turns ×0.48 realtime, SepFormer ×5.1, Spleeter ×0.17.

---
jp: 作曲機
title: ACE Music V1 Flash
nav: ACE Music Flash
sub: Local songwriting on a 48 GB M5 Pro — MLX, CLI, web, API, prompts and reproducible experiments
order: 2.6
---

**Checked 2026-12-14** against tag `v0.1.2` (`d51f48d`, 2026-12-13) and `main` at `f2a5da7` (2026-12-14, 15 commits after v0.1.2). This is ACE Music V1 Flash, not ACE-Step 1.5 or the hosted ACE Music v1. It is a companion to the language-model catalog, not a catalog row. **Nothing on this page was executed on an M5 Pro.** Every number is labelled: **[doc]** upstream documentation, **[code]** read from upstream source, **[vendor]** vendor measurement on other hardware, **[community]** third-party report, **[estimate]** our arithmetic, **[not run]** a command we have not executed.

<div class="callout" markdown="1">
**The M5 Pro does not stream by default.** The service picks *staged* generation for every Apple chip whose name lacks "Max" or "Ultra" **[code: `plan.rs::for_apple`]**. On an M5 Pro the whole song is written first and audio starts only after all music tokens. The vendor's 10.7 s first-audio figure is a streamed M5 Max run and does not describe the default on this laptop. Whether an M5 Pro can stream fast enough is the first thing to measure (§9).
</div>

## Model and hardware

Three models run in a chain **[doc: HOW_IT_WORKS]**: a looped language model derived from Qwen3.5-2B (24 weight layers laid out 8 prelude + 8 recurrent + 8 coda; the recurrent block runs 1, 2 or 3 times, default 2, giving 24/32/40 layer evaluations), the DSpark draft model, a 2B DiT (16 evaluations per window) and a convolutional decoder with an inverse STFT. Music tokens: 25 Hz, vocabulary 32,768. Output: 48 kHz stereo, up to 600 s. Three of every four LM layers use gated linear attention; each recurrent pass keeps its own cache.

| Path on Apple silicon | Memory | Status |
|---|---|---|
| MLX, 4-bit LM (default) | 7.9 GB LM + drafter; 17 GB DiT + decoder incl. MLX buffer cache | [vendor] M5 Max, after one song |
| MLX, 8/16-bit LM | More LM memory; slower on M5 Max (below) | [vendor] speed only; no quality delta published |
| C++ (llama.cpp + ggml, Metal) | 4.3 GB LM at 4-bit, 4.9 GB 8-bit, 6.6 GB F16, plus 5.2 GB DiT + decoder and up to 4.5 GB droppable file pages | [vendor] M5 Max. Needs the `macos-arm64-metal` package and a GGUF conversion you run yourself |
| PyTorch audio on MPS + MLX LM | `--backend pytorch --audio-device mps --lm-backend mlx` | [doc] supported; not measured |
| Transformers LM baseline | `--lm-backend transformers --lm-device mps`; BF16, no drafter, one request | [doc] slow portable baseline |

On disk **[doc: HF card]**: `lm-mlx-4bit` 1.1 GB, `lm-mlx-8bit` 2.1 GB, `drafter` 3.1 GB, `dit` 5.9 GB, `decoder` 0.8 GB, plus `config.json`. The full repository is 26.7 GB because it also holds `lm`, `lm-int4/int8/fp8/mxfp8` for other backends; download only what you need.

**What the 4-bit LM saves is small.** The DiT is 5.9 GB on disk and is not quantized by `--bits` on MLX **[doc: service.md]**. The largest memory lever on Apple silicon is therefore the backend (C++ uses roughly half the MLX audio footprint on the M5 Max) or staged mode, not LM precision.

### Vendor speed (M5 Max 48 GB, ten prompts, ~220 s songs, with score) [vendor: RESULTS.md]

| Configuration | First audio | Whole song | RTF | Music tok/s |
|---|---:|---:|---:|---:|
| MLX 4-bit, streamed | 10.7 ± 1.4 s | 55.4 ± 16.4 s | 0.252 | 122 |
| MLX 8-bit, streamed | 13.1 ± 1.8 s | 64.5 ± 14.0 s | 0.293 | 105 |
| MLX 16-bit, streamed | 16.9 ± 1.3 s | 72.0 ± 14.4 s | 0.332 | 93 |
| MLX 4-bit, whole song at once | — | 42.1 ± 11.4 s | 0.192 | 321 |

Two things follow. Rendering once at the end finished sooner than streaming on the M5 Max, because the LM no longer shares the GPU with the DiT. And without the score stage the M5 Max first audio was 6.1 s. **No M5 Pro row exists.** The M5 Pro has about half the M5 Max's memory bandwidth (307 vs 614 GB/s) and fewer GPU cores, so a total time of roughly 1.5–2.5× the M5 Max figures is a plausible **[estimate]**, not a prediction. The only non-Max Apple data point upstream is an M2, where one 768-frame window took 41–68 s in the DiT while the LM was writing **[doc: service.md]** — the reason non-Max chips default to staged.

Sources: [model card](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash), [INSTALL](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/INSTALL.md), [RESULTS](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/RESULTS.md), [service guide](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/skills/acemusic/references/service.md), [releases](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases).

## 1. Install: official desktop or CLI

Desktop: `ACE-Music-macOS-arm64.dmg` from the [latest release](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/latest). The app is not signed by Apple yet; upstream documents `xattr -cr "/Applications/ACE Music.app"`. That clears quarantine for the whole bundle: only do it for a download whose source you trust. The app updates itself.

CLI **[not run]**. The installer is not pinned by its URL: `install.sh` always downloads the program from `releases/latest` unless `ACEMUSIC_RELEASE_BASE_URL` is set **[code: src/tools/install.sh]**. It then runs `acemusic setup` and `acemusic download`. The SHA-256 it checks is fetched from the same place as the archive, so it detects corruption, not a compromised release.

```bash
uname -m                       # must print arm64
sysctl -n machdep.cpu.brand_string
system_profiler SPHardwareDataType | grep -E "Chip|Memory"
df -h "$HOME"                  # ~13 GB models + Python env + songs
V=v0.1.2
curl -fL "https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/download/$V/install.sh" -o /tmp/ace-install.sh
less /tmp/ace-install.sh
ACEMUSIC_RELEASE_BASE_URL="https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/download/$V" \
  sh /tmp/ace-install.sh
~/.local/bin/acemusic --version
```

The program goes to `~/.local/bin` (PATH is not edited). Models are fetched from the Hugging Face `main` branch, not a pinned revision **[code: fetch.rs]**; record the HF commit you got (`hf download ... --revision` or the snapshot hash) next to every benchmark. A running service keeps the old binary until it is restarted.

```bash
acemusic hardware          # shows the plan; on an M5 Pro expect staged
acemusic download --dry-run
acemusic examples --language instrumental
acemusic run --example 009 -o smoke.flac    # 009 is a male/female duet
acemusic ps
```

`v0.1.2` lacks the Host/Origin check added on `main` in #78 ("Refuse API requests from other sites"). Until a release includes it, any web page open in your browser can send `POST` requests to the loopback API while the service runs. Stop the service (`acemusic service stop`) when you are not using it.

## 2. Explicit MLX configurations and model files

Precedence for each launch setting: a flag on this launch, then an environment variable, then the saved manual choice, then the recommendation **[doc: service.md]**. Startup flags are not saved as defaults. On Apple silicon only `staged` is chosen automatically.

```bash
acemusic service stop
acemusic hardware --json            # recommended plan for this chip
# Streamed on an M5 Pro (override the staged recommendation):
ACEMUSIC_AUTO_CONFIG=0 acemusic service start --backend mlx --bits 4
ACE=$(acemusic ps --json | jq -r .host)
curl -fsS "$ACE/api/launch" | jq '{recommended, mode, applied}'
curl -fsS "$ACE/api/info"   | jq '{lm_backend, flash_precision, audio_backend}'
```

To keep a choice across launches, write `{"launch": {"mode": "manual", "staged": false}}` into `~/.config/acemusic/settings.json`, or `POST /api/settings` with a `launch` object (this restarts the service). `launch.loop_depth` (1–3) is saved the same way; `--loop-depth` and `ACEMUSIC_LOOP_DEPTH` override it.

Model files **[not run]**, with the Hugging Face CLI (`uv tool install huggingface_hub`):

```bash
mkdir -p "$HOME/models/ace-flash" && cd "$HOME/models/ace-flash"
hf download ACE-Music/ACE-Music-V1-Flash --local-dir . \
  --include config.json "lm-mlx-4bit/*" "drafter/*" "dit/*" "decoder/*"
hf download ACE-Music/ACE-Music-V1-Flash --local-dir . --include "lm-mlx-8bit/*" "lm/*"
acemusic service start --models "$PWD" --backend mlx --bits 8
```

What `--bits` does on MLX **[doc]**: it sets LM *and drafter* precision (default 4); it never quantizes the DiT or decoder. A pre-quantized folder (`lm-mlx-4bit`, `lm-mlx-8bit`) loads at its own width; `--bits 16` loads `lm`, and if no MLX folder exists MLX quantizes `lm` while loading. Without restarting, `POST /api/model/initialize {"weight_bits": 8}` reloads only the LM; on `main` (not v0.1.2) that choice is saved as `mlx_bits`.

Other service flags: `--loop-depth 1|2|3`, `--staged`, `--draft-text N` and `--draft-music N` (0–8 proposals per round, 0 disables; with both 0 the drafter is not loaded), `--port`, `--out`. MLX's built-in draft lengths are 7 for plan and score, 4 for music at one request **[code: mlx/lm_runtime.py `DRAFT_CAP`]**.

### Build from source

Python ≥ 3.12 (setup installs a managed 3.13), uv ≥ 0.13.12, Rust ≥ 1.89 for the CLI (1.90 for the desktop app). `mlx>=0.32.5`, `mlx-lm>=0.32.2`, and `mlx-dspark==0.21.3` pinned exactly because the code patches its internals **[code: pyproject.toml]**.

```bash
git clone https://github.com/ACE-Music/ACE-Music-V1-Flash.git
cd ACE-Music-V1-Flash && git checkout v0.1.2
uv sync --extra mlx
cargo build --release --locked
export ACEMUSIC_PYTHON="$PWD/.venv/bin/python"
./target/release/acemusic serve --backend mlx    # foreground logs
```

## 3. Generate short, long and complete songs

All prompts below are original and **not listening-tested**. Duration semantics **[doc + code]**: the API accepts 0.08–600 s; with no duration the plan chooses, at least 30 s; the model may stop a little early and the result reports the real length. Streaming renders the first 768-frame window (30.72 s) once enough tokens exist, then 512 new frames per window with 256 frames of overlap. A song shorter than one window therefore cannot start playing early **[estimate from the window size]**.

```bash
mkdir -p songs
acemusic run "Instrumental, warm electric piano, soft brushed drums, mellow bass, gentle ending" \
  --duration 30 --seed 42 -o songs/preview.flac
acemusic run "Instrumental cinematic ambient, glassy pads, cello, slowly rising pulse, wide stereo" \
  --duration 90 --seed 43 -o songs/ambient.wav
acemusic run "Instrumental progressive electronic, evolving arpeggios, deep bass, spacious breakdown, slow finale" \
  --duration 600 --whole-song --seed 44 -o songs/long.flac
```

Useful `run` options that were missing before: `--lyrics TEXT` (inline), `--lyrics-file -` (stdin), `--whole-song` (render once at the end), `--format flac|mp3|wav`, `-o -` (audio to stdout), `--json`, `--concurrency N` (lets queued requests group; it does not create N songs). `acemusic pause|resume|stop SONG` control a running song from another terminal.

A caption alone never produces sung words: empty or tag-only lyrics become `[Instrumental]` **[doc: PROMPTING]**. Write the lyrics yourself or with a separate model.

## 4. Caption and lyrics contract

The LM receives exactly `# Caption` / `# Lyric` blocks, each lyric line stripped **[code: lm/contract.py]**. It writes a plan (tempo, key, metre, duration, language, restated caption) and everything after follows the plan. Caption is required; caption + lyrics ≤ 4,096 characters. Built-in captions run 29–597 characters, median ~350 **[code: examples.json]**.

- Describe what a listener hears, in English, in order of effect: genre, voice, instruments, mood/arc, production, tempo. Avoid naming artists; avoid contradictions.
- Words like "92 BPM" are hints. Exact tempo, key and metre need the API/page fields (§7); the CLI has no flags for them.
- Section tags: both `[Chorus - Full Band]` and `[Chorus: Choir]` occur in the official examples. Bare voice tags such as `[Male Vocal]`, `[Female Vocal]` and `[Vocal ad-lib]` also occur. Tags remain soft instructions.
- Most-used tags in the 200 examples: Chorus 405, Outro 180, Intro 161, Verse 1 161, Verse 2 154, Pre-Chorus 154, Bridge 142, Guitar Solo 87, Instrumental Break 35, Post-Chorus 33, Breakdown 23 **[code: our count]**.
- Repeat chorus text every time; the model sings what is written. Ad-libs and backing lines in parentheses. Vocalizations spelled out. Keep line lengths even within a section.

### Finnish: supported by training, not by evidence

The "30 languages" are the languages of the built-in examples and benchmark prompts. Finnish is **not** among them. Finnish (`fi`) **is** among the 50 vocal-language codes the DiT was trained with, and lyric language is detected with py3langid restricted to those codes **[code: lm/conditions.py]**. The published quality benchmark (WildSongBench) is Chinese and English only. Treat Finnish as plausible but unmeasured; compare against Swedish (`sv`), which has a built-in example. Write Finnish lyrics in standard orthography with ä/ö; romanized or mixed-language lines may be misdetected.

```bash
cat > songs/kaamos.txt <<'EOF'
[Intro - Sparse piano and distant guitar]

[Verse 1 - Close male vocal]
Yö laskeutuu kaupungin taa
Jää ikkunaan valoaan
Mä kuljen hiljaa lumen halki
Ja kuulen kuinka aamu alkaa

[Pre-Chorus - Rising drums]
Vaikka tie on vielä pitkä
En enää jää paikoilleni

[Chorus - Full band, layered harmonies]
Kun kaamos väistyy, valo jää
Ja uusi tuuli hengittää
Mä löydän tieni uudestaan
Kun taivas alkaa avautua

[Verse 2 - Bass and acoustic guitar]
Joki kantaa eilisen pois
Kuin sanat joita en sanonut
Nyt jokainen askel eteenpäin
On lupaus jonka itse tein

[Chorus - Full band]
Kun kaamos väistyy, valo jää
Ja uusi tuuli hengittää
Mä löydän tieni uudestaan
Kun taivas alkaa avautua

[Bridge - Half-time, intimate vocal]
Jos eksyn vielä uudelleen
Mä muistan mistä lähdin

[Guitar Solo - Melodic electric guitar]

[Final Chorus - Expansive harmonies]
Kun kaamos väistyy, valo jää
Ja uusi tuuli hengittää
Mä löydän tieni uudestaan
Kun taivas alkaa avautua

[Outro - Piano fades]
EOF
acemusic run "Nordic cinematic indie pop rock, Finnish male lead, intimate piano verses, warm bass, acoustic guitar and sweeping electric guitar chorus, natural drums, melancholic but hopeful" \
  --lyrics-file songs/kaamos.txt --duration 180 --seed 42 -o songs/kaamos.flac --json | tee songs/kaamos.json
acemusic show "$(jq -r .id songs/kaamos.json)"   # read the plan: language should be fi
```

Length rules of thumb **[doc]**: a 3-minute pop song is about two verses, a pre-chorus, two or three choruses and a bridge. Too many words get rushed or dropped; too few leave long instrumental passages.

## 5. Prompt bank: original recipes

Captions are starting points; supply lyrics for vocal styles. Seconds are suggestions.

| Style | Caption | Seconds |
|---|---|---:|
| Finnish pop | Nordic indie pop, intimate Finnish lead, acoustic guitar, warm piano, punchy drums, bright melodic hook, hopeful final chorus | 180 |
| Synthwave | Instrumental retro synthwave, gated drums, analog arpeggios, wide pads, pulsing bass, night-drive atmosphere, resolved ending | 120 |
| Metal | Melodic metal, tight palm-muted guitars, double-kick drums, clear powerful lead, melodic refrain, harmonized solo, dramatic finale | 210 |
| Lo-fi | Instrumental lo-fi hip hop, dusty piano chords, mellow bass, relaxed swung drums, tape texture | 60 |
| Techno | Instrumental hypnotic techno, rolling bass, metallic percussion, slow filter changes, breakdown then return (set bpm 130 via API) | 300 |
| Jazz | Instrumental small jazz trio, upright bass, brushed drums, expressive piano improvisation, warm room sound | 90 |
| Film score | Instrumental orchestral underscore, low cello ostinato, fragile piano, restrained brass swell, quiet resolution | 180 |
| Folk | Fingerpicked acoustic guitar, soft alto, intimate storytelling, subtle fiddle and brushed drums, natural room ambience | 150 |
| Duet | Duet, male tenor and female alto trading lines, sparse piano verses, call and response, stacked harmonies on the chorus | 180 |
| Ambient | Instrumental long-form ambient, slowly shifting granular pads, distant bells, evolving harmonics, gentle fade | 600 |
| Funk | Instrumental syncopated bass, dry drums, clavinet stabs, wah guitar, brass accents, danceable pocket | 120 |
| Jingle | Bright upbeat acoustic pop, playful glockenspiel, claps, short sung hook, clean ending | 30 |

**Duets** — the official examples put the voice in the tag: `[Verse 1 - Male Lead]`, `[Verse 2 - Female Lead Answers]`, `[Chorus: Male & Female Duet]`, `[Pre-Chorus - Duet Harmonies]` (26 example tags mention "Duet"). Put "duet (male + female)" in the caption too. Voice assignment is not hard routing.

**Structured instrumentals** — a tag-only lyric list sets section order: `[Intro - Filtered Synth]`, `[Groove A - Bass and Drums]`, `[Breakdown - Pads Only]`, `[Finale - Full Arrangement]`, `[Outro - Fade]`.

**Iteration recipe** — (1) start from the nearest built-in example (`acemusic examples --style jazz`, `--language sv`); (2) change one thing; (3) try three seeds before rewriting; (4) when the start is right and the end is wrong, `retake --at` instead of regenerating; (5) when the melody is right and the arrangement is wrong, keep the score (§6).

Not available natively: stem export, isolated instruments, sample-accurate loops, vocal cloning. Trim, crossfade and separate with external tools.

## 6. Seeds, scores, covers, retakes and export

```bash
for seed in 42 43 44; do
  acemusic run "Instrumental jazzy electric piano and brushed drums" \
    --duration 30 --seed "$seed" -o "songs/jazz-$seed.flac"
done
acemusic list
acemusic show SONG --json
acemusic retake SONG --at 30 --seed 7 -o songs/retake.flac
acemusic export SONG -o songs/export.mp3

acemusic run "Instrumental piano and cello ballad" --abc --duration 90 --seed 42 \
  --score-output songs/theme.abc -o songs/theme.flac
acemusic score SONG -o songs/theme.mid        # needs abc2midi
acemusic run "Instrumental string quartet, intimate chamber production" \
  --score songs/theme.abc --duration 90 -o songs/strings.flac
```

- **Seeds** reproduce only with the same weights, backend, precision, loop depth, drafting and concurrency. Record all of them, plus the HF revision.
- **Retake** keeps a prefix and regenerates the rest. The cut rounds down to one music token (80 ms). Over HTTP a retake can instead keep the opening bars of the score (`abc_prefix`).
- **Scores**: `--abc` writes melody and chords in ABC before the music. `--score` follows an edited ABC; its tempo, key and metre go into the plan. MIDI export needs `abc2midi`, MusicXML needs `abc2xml`; point `ACEMUSIC_ABC2MIDI` / `ACEMUSIC_ABC2XML` at them if not on PATH. This is a lead-sheet, not multitrack MIDI.
- **Export**: FLAC, MP3 or WAV at 48 kHz stereo, loudness-matched to −16 LUFS **[doc: API]**. Request `/pcm` for unnormalized float32 if you master yourself.
- **Covers** keep the source's melody and chords via a transcribed score. Transcription uses **SheetSage2, whose weights are CC BY-NC 4.0 (non-commercial)**; it needs Python 3.10/3.11, FFmpeg, access to two Hugging Face repos (~2.7 GB) and runs in its own venv (`acemusic sheetsage2 FOLDER`). On an M5 Max a 60 s song took 9–11 s on MPS **[vendor]**. A cover takes the original's length and, if you give none, its lyrics; pass `--lyrics-file` explicitly when covering a file, since an uploaded file's lyrics come only from its tags.

```bash
acemusic run "Acoustic folk, fingerpicked guitar, soft female vocal" \
  --cover songs/kaamos.flac --lyrics-file songs/kaamos.txt -o songs/cover.flac
```

## 7. Local HTTP API: exact musical constraints

Address: `127.0.0.1:23765`, or the next free port up to 23784; `acemusic ps` prints the one in use. The API does not start the service. `GET` reads, `POST` changes; JSON bodies ≤ 64 kB.

```bash
ACE=$(acemusic ps --json | jq -r .host)
ID=$(jq -n --rawfile lyr songs/kaamos.txt '{
  caption: "Nordic indie pop, Finnish male lead, warm piano, punchy drums",
  lyrics: $lyr, duration: 180, bpm: 92, keyscale: "F# minor",
  timesignature: 4, seed: 42, abc: true}' |
  curl -fsS -X POST "$ACE/api/sessions" -H 'Content-Type: application/json' -d @- | jq -er .id)
SEQ=0
while :; do
  PAGE=$(curl -fsS "$ACE/api/sessions/$ID/events?since=$SEQ")
  SEQ=$(jq '[.events[].seq] | max // '"$SEQ" <<<"$PAGE")
  jq -c '.events[] | select(.event=="first_pcm" or .event=="stage_end" or .event=="error")' <<<"$PAGE"
  case $(jq -r .status <<<"$PAGE") in complete|failed|stopped|paused) break;; esac
  sleep 2
done
curl -fsS "$ACE/api/sessions/$ID/flac" -o songs/api.flac
```

| Field | Notes |
|---|---|
| `duration`, `max_duration` | 0.08–600 s; >600 counts as 600 |
| `bpm`, `keyscale`, `timesignature` | Written into the plan. Key spelled `"B♭ major"` / `"F# minor"`. **Metre is beats per bar only** (3, 4, 6): no denominator, so 6/8 vs 6/4 and odd meters are untested |
| `seed`, `batch` | `batch: N` starts N songs with seeds seed, seed+1, … |
| `abc`, `score`, `music:false` | write a score first; follow an ABC; score only |
| `streaming:false` | same as `--whole-song` |
| `concurrency` | 1–4 queued songs generated together |
| `sampling` | per stage `plan` / `abc` / `music`: `temperature`, `top_k`, `top_p`, `penalty`, `window` |
| `sampler`, `steps`, `cfg_scale`, `redo`, `score_batch` | DiT solver (`ab3`, `euler16`) and seam settings; defaults are the evaluated recipe |

Default sampling **[doc]**: plan T 1.0 / top-k 30 / top-p 0.9; abc T 0.7 / 30 / 0.9 / penalty 1.005; music T 1.0 / top-k 100 / top-p 0.95 / penalty 1.2 / window 50. Lower music temperature gives safer, more repetitive songs. Change one value at a time.

## 8. Other execution routes

| Route | Status | What it lacks or adds |
|---|---|---|
| Official app / page / CLI / API / agent skill | [doc] one Rust service, one Python executor | Agent skill: `npx skills add ACE-Music/ACE-Music-V1-Flash`; Claude Code `/plugin marketplace add ACE-Music/ACE-Music-V1-Flash` |
| Official C++ (Metal) | [doc] `acemusic-cpp-macos-arm64-metal.tar.gz` (macOS 14+), GGUF converted locally with the pinned llama.cpp converter | No published GGUF from the vendor. `--backend pytorch --lm-backend cpp` mixes halves |
| [ComfyUI](https://comfyui-wiki.com/en/news/2026-12-11-ace-music-v1-flash) | [community] native nodes (PR 18379), template "ACE Music V1 Flash: Text to Music", checkpoint `ace_music_v1_flash_int8_convrot.safetensors` (6.92 GB) | No streaming, retake, cover or repaint; 15 steps, CFG 1; no Mac/MPS data; INT8 path on MPS unverified |
| [audio.cpp](https://github.com/0xShug0/audio.cpp/blob/main/docs/models/ace_music.md) | [community] family `ace_music` since v0.9.8-mr3 (2026-12-13); Metal backend; [GGUF](https://huggingface.co/audio-cpp/ACE-Music-V1-Flash-GGUF) F16 10.30 GB, Q8_0 6.77 GB, Q4_0 4.89 GB | Does not use the drafter. Q4_0 recovered 6/8 lyric lines vs 8/8 for Q8_0 in one ASR check. Experimental ANE decoder on Apple silicon. All published timings are CUDA |
| [Remiqora](https://github.com/inikolax/remiqora) | [community] MIT, "actively in development" | DAW-style UI over several music models incl. ACE Music |

Plain Ollama, LM Studio, generic llama.cpp or mlx-lm cannot render audio from the LM weights alone.

## 9. M5 Pro benchmark plan

Use `recipes/ace_bench.sh` in this repo (it only calls the documented API) together with `acemusic profile`. Record results in a new file, never next to vendor numbers.

**Fixed for every run:** chip and GPU core count (`system_profiler SPDisplaysDataType`), macOS build, `acemusic --version`, upstream commit, HF revision of each model folder, power adapter connected, Low Power Mode off, no other GPU apps, `GET /api/launch` and `/api/info` JSON saved.

| # | Question | Runs | Measure |
|---|---|---|---|
| 1 | Does the official benchmark work here? | `acemusic profile --yes --save p0.json` (4 fixed songs) | first audio, completion, RTF, memory peak |
| 2 | Staged (default) vs streamed vs whole-song | same prompt, 3 seeds × {staged, `ACEMUSIC_AUTO_CONFIG=0` streamed, `--whole-song`} | first audio, total time, swap |
| 3 | Can an M5 Pro stream without stalls? | streamed, 180 s song; read `dit`/`decoder` events | each window's DiT+decoder time vs 20.48 s of new audio |
| 4 | LM precision | `--bits 4/8/16`, streamed and staged | music tok/s, total; listen blind for quality |
| 5 | Loop depth | `--loop-depth 1/2/3` | tok/s and memory; blind listening |
| 6 | Drafting | `--draft-music 0/2/4/6/8`, `--draft-text 0/7` | music-stage tok/s from `lm.log` stage lines |
| 7 | Backend | MLX vs C++ Metal vs PyTorch-MPS audio | peak memory, total time |
| 8 | Length | 30 / 180 / 600 s | RTF, memory growth |
| 9 | Finnish | kaamos lyrics × 5 seeds | plan language, word coverage by ear or Finnish ASR |
| 10 | Cold vs warm | first song after `service start` vs third | load + warmup separated (`/api/startup`) |

Memory: report `acemusic profile`'s peak increase over baseline, Activity Monitor memory pressure colour, and swap used before/after (`sysctl vm.swapusage`). Throttling: repeat run 2 ten times back-to-back and compare first and last. Change one variable per run.

**Troubleshooting.** OOM: stop other GPU apps, `service stop`, use staged or C++, shorten. Slow: confirm `lm_backend: mlx` in `/api/info`, check whether staged is active, read `AUDIO_DIR/logs/`. Instrumental when you wanted vocals: lyrics contain only tags or are empty. Words skipped: fewer words or longer duration. Cover fails: `acemusic sheetsage2` and FFmpeg on PATH. Length check: `ffprobe -v error -show_entries format=duration songs/kaamos.flac`.

## 10. Modification, tuning and licensing

**Fine-tuning and LoRA.** The upstream repository contains no training, LoRA or fine-tuning code **[code: repository search]**. The weights are safetensors and the LM is Qwen3.5-2B-shaped, so LM-only LoRA is technically conceivable, but the looped injection, the 32,768-token music vocabulary and the matching DiT conditioning make it a research project, not a recipe. audio.cpp documents generic LoRA adapters for its runtime, not for ACE Music.

**Loop depth** is the cheapest modification and is officially supported. WildSongBench SongBench mean: 6.463 / 6.484 / 6.509 for 1 / 2 / 3 passes; one pass scored highest on Q3O (prompt adherence) and production quality **[vendor]**. The differences are small; listen before assuming 3 is better.

**Quantization opportunities.** MLX quantizes only the LM and drafter. The DiT (largest component) stays BF16 on MLX; audio.cpp exposes `dit_weight_type=q8_0` and ComfyUI ships an INT8 DiT, so a quantized DiT on Apple silicon is the open memory experiment. Upstream ships `src/tools/quantize_lm_mlx.py` for custom LM widths. In C++ the drafter floor is Q8_0: a 4-bit drafter lowered acceptance from 7.5 % to 4.0 % on an RX 9060 XT **[vendor]**.

**Speculative decoding.** DSpark raised the M5 Max C++ music stage from 81 to 166 tok/s **[vendor]**, yet the C++ default for music drafting is 0 because acceptance on an RX 9060 XT was ~20 % for music vs ~40 % for text. Acceptance is per-machine; test experiment 6.

**Licenses.** Code: Apache-2.0. Weights: [ACE Music v1 Flash Community License](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE). Key terms as read on 2026-12-13: commercial use allowed until annual revenue first exceeds USD 500,000 (notify within 30 days; 90 days to obtain a separate licence); offering the model as a music-generation service needs a separate licence at any revenue (exceptions: music inside a product whose main purpose is something else, finished-output production work, free research/demos); visible "ACE Music" attribution linked to acemusic.ai on create/play screens; derivatives must say they are based on ACE Music v1 Flash, with a NOTICE file; models and outputs may not be used to train other AI models (detection and watermark work excepted); the AUP bans imitating real artists' voices without consent; California law. SheetSage2 (covers) is CC BY-NC 4.0. *Not legal advice.*

## 11. What is still unknown

M5 Pro streaming viability, any M5 Pro timing or memory figure, Finnish pronunciation quality, quality differences between 4/8/16-bit LM, ComfyUI or audio.cpp on Metal, metres other than 3/4/6 beats, and any working LoRA recipe. Each stays labelled unknown here until measured on this machine.

Primary sources: [upstream](https://github.com/ACE-Music/ACE-Music-V1-Flash) · [CHANGELOG](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/CHANGELOG.md) · [CLI reference](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/skills/acemusic/references/cli.md) · [service guide](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/skills/acemusic/references/service.md) · [API](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/API.md) · [PROMPTING](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/PROMPTING.md) · [COVER](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/COVER.md) · [PROFILE](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/PROFILE.md) · [backend README](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/acemusic/backend/README.md).

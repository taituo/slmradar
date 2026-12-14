---
title: ACE Music V1 Flash
nav: ACE Music Flash
sub: Local songwriting on a 48 GB M5 Pro — MLX, CLI, web, API, prompts and reproducible experiments
order: 45
---

**Checked 2026-12-14.** Initial release 2026-12-11; latest observed release v0.1.2 (2026-12-13). This is ACE Music V1 Flash, not ACE-Step 1.5 or the hosted ACE Music V1. This guide is a companion to the language-model catalog, not a row in its LLM-only comparison. Commands are checked against upstream documentation, not executed on this Mac. Main-branch docs may differ from the installed release: always inspect local help.

## Model and hardware

The pipeline has a Qwen3.5-2B-derived recurrent language model (24 unique layers, middle eight repeated by default), DSpark speculative drafter, 2B diffusion transformer and convolutional audio decoder. Music tokens run at 25 Hz; output is stereo 48 kHz. Up to 600 seconds, approximately 30 lyric languages. The public model card documents 1–3 recurrent passes. Do not equate the LM's 2B with total pipeline parameters.

| Path | Memory / disk | Recommendation |
|---|---|---|
| Official MLX 4-bit | Vendor M5 Max reading: 7.9 GB LM + drafter; 17 GB DiT/decoder including MLX cache | Start here on M5 Pro 48 GB |
| MLX 8-bit / 16-bit LM | More LM memory; exact peak on M5 Pro unmeasured | A/B test after baseline |
| Staged | LM unloaded before audio render; no overlapping stream | If memory pressure is excessive |
| Native C++ | Metal/Vulkan/CPU options; separate worker setup | Experimental alternative |
| NVIDIA | vLLM + PyTorch; automatic precision, staged at low VRAM | Linux/Windows alternative |
| AMD | Linux ROCm vLLM; Windows nanovllm + PyTorch | See upstream install guide |

Disk components for MLX: 4-bit LM 1.1 GB, 8-bit 2.1 GB, BF16 3.9 GB, drafter 3.1 GB, DiT 5.9 GB, decoder 0.8 GB. One LM folder is enough. Allow 25–40 GB free as practical working headroom including environment, alternate weights and songs. The vendor reports 10.7 s to first audio and ~55 s to finish 220 s on **M5 Max**, not M5 Pro. Do not promise that speed on this laptop. 48 GB is a promising fit, not a measured guarantee; macOS and other apps share the memory.

Sources: [model card](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash), [install](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/INSTALL.md), [releases](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases).

## 1. Install: official desktop or CLI

Desktop: get the arm64 DMG from [official releases](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases), move app into Applications and follow model setup. Verify the release SHA256 before opening. If Gatekeeper blocks an unsigned build, prefer CLI or a signed future release rather than disabling system protection. The upstream README documents a per-app quarantine workaround; understand the security implications first.

CLI, native arm64 shell (no Docker required). Inspect the pinned installer before running:

```bash
uname -m
system_profiler SPHardwareDataType
df -h "$HOME"
curl -fL https://github.com/ACE-Music/ACE-Music-V1-Flash/releases/download/v0.1.2/install.sh -o /tmp/ace-install.sh
less /tmp/ace-install.sh
# Run only after verifying provenance and inspecting:
sh /tmp/ace-install.sh
acemusic --version
acemusic hardware
acemusic run --help
acemusic service start --help
acemusic examples
acemusic run --example 009 -o smoke.flac
```

If the pinned asset is unavailable, inspect the official release assets; the upstream quick-start uses releases/latest/download/install.sh. Follow the installer PATH instructions or open a fresh terminal. Manual runtime preparation with the native CLI already installed: `acemusic setup`, `acemusic download`. First generation loads the service; open [local web UI](http://127.0.0.1:23765) or use `acemusic ps` to discover its actual port. Desktop, web and CLI share the service. Stop it with `acemusic service stop` to free memory.

## 2. Explicit MLX configurations and model files

```bash
acemusic service stop
acemusic service start --backend mlx --lm-backend mlx --bits 4
acemusic ps
curl -fsS http://127.0.0.1:23765/api/info
acemusic profile
```

Use the automatic configuration first. The above explicitly selects both MLX workers and 4-bit LM. Compare 8/16-bit LM only after fetching the needed weights. With HF CLI installed (e.g. `uv tool install huggingface_hub`):

```bash
mkdir -p "$HOME/models/ace-flash"
cd "$HOME/models/ace-flash"
hf download ACE-Music/ACE-Music-V1-Flash --local-dir . --include config.json "lm-mlx-4bit/*" "drafter/*" "dit/*" "decoder/*"
hf download ACE-Music/ACE-Music-V1-Flash --local-dir . --include "lm-mlx-8bit/*" "lm/*"
acemusic service stop
acemusic service start --models "$PWD" --backend mlx --lm-backend mlx --bits 8
# For BF16 LM use --bits 16 on the next service launch.
```

`--bits` is LM precision, not a quantization setting for all weights. Other useful service flags: `--loop-depth 1|2|3` (choose one number; default 2), `--staged`, `--draft-text 0`, `--draft-music 0` (disable corresponding drafting). Change one setting at a time; stop service before switching. Foreground debugging uses `acemusic serve` instead of service start. Check actual backend/precision through /api/info; auto-config can change launch choices. If needed, upstream documents ACEMUSIC_AUTO_CONFIG=0 for manually controlled configurations.

### Build from source

Python 3.12+, uv, Rust 1.89+ for CLI (1.90+ desktop). Follow [development](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/DEVELOPMENT.md) for native build target and test steps.

```bash
git clone https://github.com/ACE-Music/ACE-Music-V1-Flash.git
cd ACE-Music-V1-Flash
git checkout v0.1.2
uv sync --extra mlx
# Use separately installed native acemusic CLI with this developer environment:
export ACEMUSIC_PYTHON="$PWD/.venv/bin/python"
acemusic service stop
acemusic serve --backend mlx --lm-backend mlx
```

The Python environment alone is not the native Rust CLI. On other platforms use the official install matrix, not the MLX extra.

## 3. Generate short, long and complete songs

All examples below are original suggested prompts, not listening-tested outputs. Duration is a target/cap in seconds, not sample-accurate editing. Automatic planning normally selects at least 30 seconds; exact lower explicit bound is not established here. Music may finish early. Use external editing for exact clips/loops.

```bash
mkdir -p songs
acemusic run "Instrumental, warm electric piano, soft brushed drums, mellow bass, gentle ending" --duration 30 --seed 42 -o songs/preview.flac
acemusic run "Instrumental cinematic ambient, glassy pads, cello, gradually rising pulse, wide stereo" --duration 90 --seed 43 -o songs/ambient.wav
acemusic run "Instrumental progressive electronic, evolving arpeggios, deep bass, spacious breakdown and slow finale" --duration 600 --seed 44 -o songs/long.flac
```

For vocals, supply your own UTF-8 lyric file. A caption alone should not be assumed to write sung lyrics: empty lyrics are treated as instrumental. Use a separate LLM or write them yourself.

## 4. Caption and lyrics contract

The two inputs are caption and lyrics, with a combined limit of 4,096 characters. Describe the audible result in English for a reliable starting point; use the desired sung language in the lyrics. A focused 1–3 sentence caption works well. Specify subgenre, voice, instrumentation, groove, emotional arc, production and ending. Avoid contradictory directions. BPM in caption is a hint, not a hard override.

Lyrics use bracketed section headings, optionally with short arrangement instructions after a dash. Write each sung phrase on its own line. Repeat chorus text in full each time. Parentheses are suitable for ad-libs/backing lines. Purely tagged or empty lyrics yield an instrumental. Tags are soft musical instructions, not a deterministic sequencer.

Common supported examples: Intro, Verse 1, Verse 2, Pre-Chorus, Chorus, Post-Chorus, Bridge, Breakdown, Instrumental Break, Guitar Solo, Interlude, Final Chorus, Outro. Other tags are experiments.

### Finnish whole song (original lyrics)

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
acemusic run "Nordic cinematic indie pop rock, Finnish male lead, intimate piano verses, warm bass, acoustic guitar and sweeping electric guitar chorus, natural drums, melancholic but hopeful, 92 BPM" --lyrics-file songs/kaamos.txt --duration 180 --seed 42 -o songs/kaamos.flac
```

Finnish pronunciation and language coverage must be verified by listening; do not assume every language is equally reliable. For 30–60 s use a short verse/hook; 2–4 min use complete verse/chorus/bridge structure; 5–10 min use instrumental sections, repeated hooks and a long-form arrangement within the character budget. More words do not automatically improve length or fidelity.

## 5. Prompt bank: original recipes

Use these as the caption and supply lyrics for vocal styles. For instrumentals omit lyrics or use section tags only. Suggested durations are starting points, not guarantees.

| Style | Caption | Seconds |
|---|---|---:|
| Finnish pop | Nordic indie pop, intimate Finnish lead, acoustic guitar, warm piano, punchy drums, bright melodic hook, hopeful final chorus | 180 |
| Synthwave | Instrumental retro synthwave, gated drums, analog arpeggios, wide pads, pulsing bass, night-drive atmosphere, resolved ending | 120 |
| Metal | Melodic metal, tight palm-muted guitars, double-kick drums, clear powerful lead, melodic refrain, harmonized solo, dramatic finale | 210 |
| Lo-fi | Instrumental lo-fi hip hop, dusty piano chords, mellow bass, relaxed swung drums, tape texture, no sung words | 60 |
| Techno | Instrumental hypnotic techno, 130 BPM pulse, rolling bass, metallic percussion, slow filter changes, breakdown then return | 300 |
| Jazz | Instrumental small jazz trio, upright bass, brushed drums, expressive piano improvisation, warm room sound | 90 |
| Film score | Instrumental orchestral underscore, low cello ostinato, fragile piano, restrained brass swell, quiet resolution | 180 |
| Folk | Fingerpicked acoustic guitar, soft alto, intimate storytelling, subtle fiddle and brushed drums, natural room ambience | 150 |
| Duet | Alternating male tenor and female alto, sparse piano in verses, call and response, combined harmonies on chorus | 180 |
| Ambient | Instrumental long-form ambient, slowly shifting granular pads, distant bells, evolving harmonics, gentle transitions and fade | 600 |
| Funk | Instrumental syncopated bass, dry drums, clavinet stabs, wah guitar, brass accents, danceable pocket | 120 |
| Jingle | Bright upbeat acoustic pop, playful glockenspiel, claps, memorable short sung hook and clean ending | 30 |

Duet lyrics: label sections with [Verse 1 - Male Lead], [Verse 2 - Female Lead], [Chorus - Both Voices]. The voice assignment is a prompt, not hard speaker routing. For instrumental development use [Intro - Filtered Synth], [Groove - Bass and Drums], [Breakdown - Pads Only], [Finale - Full Arrangement], [Outro - Fade]. For exact loop points trim and crossfade externally. No verified native stem export or guaranteed isolated instruments; use a separate separation tool if appropriate.

Official examples: `acemusic examples` lists 200 built-ins, including 40 instrumentals. See [prompting guide](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/PROMPTING.md) and upstream acemusic/data/examples.json. Start with a close example, change one component, compare.

## 6. Seeds, scores, covers, edits and export

```bash
for seed in 42 43 44; do
  acemusic run "Instrumental jazzy electric piano and brushed drums" --duration 30 --seed "$seed" -o "songs/jazz-$seed.flac"
done
acemusic list
# Replace SONG_ID with the real library ID:
acemusic show SONG_ID --json
acemusic retake SONG_ID --at 30
acemusic export SONG_ID -o songs/export.mp3

acemusic run "Instrumental piano and cello ballad" --abc --duration 90 --seed 42 --score-output songs/theme.abc -o songs/theme.flac
acemusic run "Instrumental string quartet, intimate chamber production" --score songs/theme.abc -o songs/strings.flac
acemusic run "Acoustic folk, warm guitar, soft vocal" --cover songs/kaamos.flac -o songs/cover.flac
```

Retake keeps the prefix and regenerates the remainder; not arbitrary DAW-style surgical editing. ABC provides melody/chords, not multitrack MIDI production. Score exports support ABC, MIDI and MusicXML (optional converter may be needed). Covers use a transcribed score; see [covers and CLI docs](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/CLI.md). Use only audio/lyrics you have rights to use. Same seed is reproducible only with equivalent weights/backend/precision/concurrency; save version and configuration.

## 7. Local HTTP API: exact musical constraints

Use web options or JSON fields for BPM, key and meter rather than inventing CLI flags. Start the service first; API does not start it. Install jq if needed (brew install jq). Keep the service on loopback; do not expose to the internet.

```bash
ACE=http://127.0.0.1:23765
curl -fsS "$ACE/api/info" | jq
ID=$(curl -fsS -X POST "$ACE/api/sessions" \
  -H 'Content-Type: application/json' \
  -d '{"caption":"Instrumental downtempo synth, soft keys, deep bass","duration":60,"bpm":96,"keyscale":"F# minor","timesignature":4,"seed":42,"abc":true}' | jq -er .id)
for i in {1..300}; do
  STATUS=$(curl -fsS "$ACE/api/sessions/$ID" | jq -r .status) || break
  echo "$STATUS"
  case "$STATUS" in
    complete) curl -fsS "$ACE/api/sessions/$ID/flac" -o songs/api.flac; break ;;
    failed|stopped|paused) break ;;
  esac
  sleep 2
done
```

For vocal requests include the lyrics string in JSON (use jq --rawfile with your text file to escape it). API fields include duration/max_duration, bpm, keyscale, timesignature, seed, abc, score, music (false = score only), streaming, batch, sampling per plan/abc/music stage; advanced DiT settings sampler, steps, cfg_scale, redo and score_batch. Keep defaults until baseline is recorded. Read [full API contract](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/API.md) for value ranges and release-specific behavior. Poll events with since sequence number for streaming progress and metadata.

## 8. Other execution routes

- Official native app, web interface, CLI, HTTP service, source checkout and agent skill are entrypoints into the same model runtime.
- Official C++ workers: Metal, Vulkan or CPU. See [install guide](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/INSTALL.md) for exact binaries and GGUF conversion. Do not confuse LM-only GGUF with full audio pipeline.
- ComfyUI: [Comfy-Org checkpoint](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash) and [workflow notes](https://comfyui-wiki.com/en/news/2026-12-11-ace-music-v1-flash). Update ComfyUI, place the matching checkpoint in models/checkpoints and use the ACE Music V1 Flash workflow template. Different backend, not assumed equal to MLX.
- Third-party [audio.cpp](https://github.com/0xShug0/audio.cpp) and [GGUF packages](https://huggingface.co/audio-cpp/ACE-Music-V1-Flash-GGUF) advertise F16/Q8_0/Q4_0 and streaming. Check current build docs and Metal support; no local Mac validation.
- [Remiqora](https://github.com/inikolax/remiqora) advertises ACE Music integration via the official service (community route, verify its release).
- Agent integration: `npx skills add ACE-Music/ACE-Music-V1-Flash`; Claude Code marketplace/plugin instructions in upstream README. Agents can call the CLI/API.
- Plain Ollama, LM Studio, generic llama.cpp or mlx-lm cannot be assumed to render this multi-model pipeline just by loading its language weights.

## 9. M5 Pro benchmark checklist and troubleshooting

Record chip/GPU cores, macOS, version, backend, LM precision, loop depth, drafting, seed, caption, lyrics, duration, actual audio length, first-audio latency, total seconds, real-time factor (generation seconds / audio seconds), Activity Monitor peak memory pressure and swap. Measure cold and warm runs separately. Compare 30/180/600 seconds; 4/8/16-bit LM; repeat three seeds. Use `acemusic profile` for standard samples; do not mix vendor M5 Max benchmarks with your measured results.

If OOM: stop other inference programs, stop/restart service, use 4-bit or staged mode, reduce target length, check free disk and memory pressure. If slow: verify MLX in /api/info, keep service warm, inspect logs from foreground serve. If output is silent/instrumental unexpectedly: ensure actual sung text in UTF-8 file. If words are skipped: reduce lyric density or increase duration. If chorus isn't repeated: write it out. If a cover or score export fails, check SheetSage2 and converter prerequisites in CLI docs. For exact length or mastering, edit externally (e.g. ffmpeg/Audacity/DAW). Example check: `ffprobe -v error -show_format -show_streams songs/kaamos.flac`.

## 10. Licensing and current gaps

Code Apache-2.0; weights use the [ACE Music V1 Flash Community License](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash/blob/main/LICENSE), not Apache. Commercial use is conditional, with USD 500k annual revenue threshold and separate license generally required for self-serve music generation services (read exceptions). Product attribution obligations and restrictions on training other AI models from weights or outputs apply. Read the actual license and AUP before deployment or fine-tuning. No verified full-pipeline LoRA/training recipe, exact Finnish quality, M5 Pro throughput, guaranteed sub-30s generation, isolated stems or DAW-grade control. Keep these labeled unknown.

## 11. Independent Claude review prompt

Copy this into Claude Code with access to the repository. It is an audit request, not permission to invent test results.

```text
Audit the entire taituo/slmradar repository and its published site:
https://taituo.github.io/slmradar/

Focus on content/ace-music-flash.md and compare its structure and depth
with the Qwen 4 guide and other existing model pages. Independently
check the latest official ACE Music V1 Flash GitHub release, pinned
source, CLI help/reference, HF model card, license, prompt examples,
API, and ComfyUI/audio.cpp documentation. Do not rely on this guide
as evidence for itself. Cite URLs, revision/tag and date for every
correction.

Target: 48 GB M5 Pro MacBook, native Apple Silicon.
1. Verify every command/flag, paths, install methods, model files,
   precision and service behavior; flag version drift.
2. Check actual minimum/maximum duration, text limits, supported
   languages including Finnish, exact lyrics/section syntax,
   instrumentals, vocal duets, covers, retakes, score editing,
   BPM/key/meter, export, seeds, API controls and unsupported features.
3. Identify missing runtimes, quantizations, tuning/training options,
   memory/throughput benchmarks, reproducible tests and license risks.
4. Review the entire SLM site for stale or unverified model names,
   parameter counts, licensing, hardware budgets, missing model
   families, duplicate entries and broken links. Preserve its schema.
5. On an available actual Mac only, run safe smoke tests with explicit
   approval for large downloads; record real results and distinguish
   them from upstream measurements. Otherwise mark NOT RUN.
6. Run python3 scripts/validate.py and python3 scripts/build.py;
   inspect generated navigation, mobile layout and code blocks.

Return a prioritized P0/P1/P2 findings table with evidence, affected
file/line, fix and test. Explicitly answer: What is missing? What
is wrong? What remains unverified? What should be added next?
Provide a patch or separate PR after review; do not silently change
existing data or expand catalog scope. Never invent benchmarks.
```

Primary source index: [upstream](https://github.com/ACE-Music/ACE-Music-V1-Flash) · [releases](https://github.com/ACE-Music/ACE-Music-V1-Flash/releases) · [model card](https://huggingface.co/ACE-Music/ACE-Music-V1-Flash) · [CLI reference](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/skills/acemusic/references/cli.md) · [prompting](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/PROMPTING.md) · [API](https://github.com/ACE-Music/ACE-Music-V1-Flash/blob/main/docs/API.md).

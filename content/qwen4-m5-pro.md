---
jp: 実地検証
title: Qwen4 on a 48 GB Mac
nav: Qwen4
sub: "A launch-day field guide to Qwen4-35B-A3B: SSD Engram offload, MLX and GGUF quants, community-submitted M5 Pro benchmarks, long context and refusal-reduced derivatives."
order: 2.5
---

<p class="lead">Qwen4-35B-A3B changes the local inference equation. A checkpoint with roughly 56–57 billion parameters can run on a 48 GB M5 Pro MacBook because a large embedding table can be read from SSD instead of occupying unified memory. The most useful launch-day configurations are 4-bit MLX for speed and long context, and Q6_K GGUF for higher numerical fidelity.</p>

**Research snapshot: December 4, 2026.** This is a release-day guide, not an in-house benchmark. Measurements below are attributed to publishers or community submissions; estimates and unverified reports are labelled separately. New runtimes and model revisions may change the results.

## 1. Architecture: why a 35B model downloads as 56–57B

Alibaba's Qwen Team released [Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B) on December 4 under Apache-2.0. The [Hugging Face launch article](https://huggingface.co/blog/qwen4) and [official project](https://github.com/QwenLM/Qwen4) explain the architecture.

| Component | Approximate size | Role |
|---|---:|---|
| Main language model | 35B | Mixture of experts (MoE), about 256 experts |
| Active weights per token | 3–3.8B | Only selected experts and shared weights are evaluated |
| Per-layer n-gram embedding (PLE / Engram) | 20–20.5B | Lookup table that can be stored on SSD |
| Multi-token prediction (MTP) | ~0.86B in the two MLX builds below | Built-in speculative decoding head |
| Vision encoder | Additional weights | Image/video input |
| Complete checkpoint | ~56–57B | Counts depend on packaging |
| Native context | 1,048,576 tokens | Architectural ceiling, not a laptop capacity guarantee |

Hybrid Gated DeltaNet linear/recurrent layers and sparse attention reduce the growth of context memory relative to a conventional full-attention transformer. Inputs may include text, images and video; output is text.

**Catalog scope:** SLMradar's structured catalog is limited to 3–35B total parameters. This model is covered as a special inference case study rather than mislabelled as a 35B-total checkpoint. Successful quantized inference does not imply that full fine-tuning or even LoRA on this architecture will fit.

## 2. The main trick: SSD Engram offload

MoE reduces computation per generated token, but the selectable experts normally still need to be accessible. The Engram is different: inference only needs particular rows of the lookup table. Supported runtimes can keep that table file-backed and retrieve the relevant parts as necessary.

For an interactive comparison and a placement checklist, see [Local Mac](mac-local.html). The following oMLX estimates were checked against the [4-bit](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ4e-mtp) and [6-bit](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ6e-mtp) cards on January 1, 2027.

| Build | Without SSD offload | With SSD offload | Difference |
|---|---:|---:|---:|
| oQ4e-MTP | 35.2 GB | 22.4 GB | 12.8 GB |
| oQ6e-MTP | 48.7 GB | 30.8 GB | 17.9 GB |

The difference is not guaranteed free system RAM. File-backed pages, OS caches, runtime allocations and the KV cache still consume memory. A smaller active working set is not the same thing as a smaller download.

On Apple Silicon, GPU allocations and CPU allocations share unified memory. Keep macOS, background apps, and SSD capacity in the budget. The figures below are approximate decimal GB from launch-day descriptions; they are not exact physical GiB measurements.

## 3. Quantization options and download links

| Format / quant | Approx. disk | Approx. resident weights with offload | 48 GB assessment |
|---|---:|---:|---|
| Unsloth IQ4_XS family | 32 GB | 20–22 GB | Comfortable |
| MLX oQ4e-MTP | 35.2 GB | 22.4 GB | Recommended starting point |
| GGML Q4_K_M | 36 GB | 21.9 GB | Comfortable |
| Unsloth UD-Q4_K_XL | 36 GB | 24.7 GB | Comfortable |
| Unsloth UD-Q5_K_XL | 43.2 GB | 27.8 GB | Worth testing |
| MLX oQ6e-MTP | 48.7 GB | 30.8 GB | Promising, shorter context first |
| GGML Q6_K | 51 GB | 29.2 GB | Recommended higher-fidelity GGUF |
| Unsloth UD-Q6_K_XL | 52.2 GB | 30.5 GB | Worth testing |
| GGML Q8_0 | 59.4 GB | 37.6 GB | Tight; not the default recommendation |
| Unsloth Q8_K_XL family | 62.3 GB | 40.5 GB | Very tight |
| BF16 | 111 GB | ~70 GB | Not a practical resident-weight fit |

These are launch-day sizing estimates, not measured system peaks. Exact files, quant labels, auxiliary heads and packaging can differ. The GGML team's reported starting recommendations are Q4_K_M for 32 GB, Q6_K for 48 GB and Q8_0 for 64 GB Macs.

Download sources:

- [MLX Community oQ4e-MTP](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ4e-mtp) and [oQ6e-MTP](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ6e-mtp).
- [MLX Community Qwen4 collection](https://huggingface.co/collections/mlx-community/qwen-4): additional bit depths and text-only builds.
- [GGML team's GGUF collection](https://huggingface.co/ggml-org/Qwen4-35B-A3B-GGUF).
- [Unsloth dynamic GGUF builds](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) and [Unsloth MLX 4-bit](https://huggingface.co/unsloth/Qwen4-35B-A3B-MLX-4bit).
- [Ollama model tags](https://ollama.com/library/qwen4/tags): verify availability and backend support for the specific tag before downloading.

### What accuracy do you lose?

The GGML quantization comparison cited in the launch-day review gives the following fidelity measurements relative to BF16:

| Quant | KL divergence (lower is better) | Same top token as reference |
|---|---:|---:|
| Q4_K_M | 0.1252 | 87.9% |
| Q6_K | 0.0479 | 92.9% |
| Q8_0 | 0.0359 | 94.0% |

These measure distribution and token agreement, not task-level intelligence. Q6 is a sensible compromise: the numerical improvement over Q4 is much larger than the improvement from Q6 to Q8 in this comparison. The [Unsloth repository](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF) was also reported to show BF16 at 95.3% and UD-Q4_K_XL at 95.0% on its small evaluation. Other quant-specific accuracy rows from early summaries were not substantiated and are deliberately omitted. The full primary tables could not be reopened during the final editorial pass; consult the linked model cards for revisions.

## 4. Real M5 Pro 48 GB benchmarks

The [oMLX community benchmark database](https://omlx.ai/benchmarks/performance?hide_specprefill=1&model=35B-A3B) contains launch-day tests of oQ4e-MTP with oMLX 0.8.5. These are submitted results rather than controlled SLMradar tests.

| GPU cores | Context | Decode tok/s | Reported inference peak |
|---:|---:|---:|---:|
| 16 | 1K | 69.0 | 21.4 GB |
| 16 | 8K | 59.8 | 21.9 GB |
| 16 | 64K | 57.3 | 26.0 GB |
| 20 | 1K | 90.3 | 21.9 GB |
| 20 | 32K | 105.2 | 23.3 GB |
| 20 | 64K | 51.7 | 22.6 GB |
| 20 | 128K | 61.6 | 26.3 GB |

Sources: [16-core results](https://omlx.ai/benchmarks/performance/6min8oem), [16-core recipe](https://omlx.ai/benchmarks/performance/k7o49lt8), [20-core results and settings](https://omlx.ai/benchmarks/performance/9p68bk2t), [128K result](https://omlx.ai/benchmarks/performance/9t1zom7s). Individual rows and settings were compiled from launch-day research; the complete pages were not all retrievable in the final pass. Workload, MTP acceptance, offload and cache settings vary, so these rows are not a controlled scaling experiment.

### The critical correction: system memory is not model memory

At 128K, the 20-core benchmark reports:

| Metric | Value |
|---|---:|
| Inference memory peak | 26.3 GB |
| Process footprint | 29.13 GB |
| Total system memory peak | 43.95 GB |
| Nominal remaining memory out of 48 GB | 4.05 GB |
| Time to first token | 58.679 seconds |
| Decode | 61.6 tok/s |
| SSD PLE offload | Off |
| TurboQuant | 4-bit |
| MTP | On |

The total system peak is explicitly reported in the [benchmark listing](https://omlx.ai/benchmarks/performance/9p68bk2t). A separate 64K offload-enabled run reportedly peaked at 38.54 GB system-wide. Do not subtract only the 26.3 GB inference metric from 48 GB and call the difference usable context memory.

A sensible expectation is roughly 50–90 tok/s across everyday workloads on this hardware, with higher numbers possible on predictable coding prompts and favorable MTP settings. This is a planning estimate, not a promise.

## 5. Experiences from X, Reddit and other Macs

Launch-day discussion is useful for discovering configurations, but user-submitted results lack a standardized prompt, thermal state, quant and measurement method.

- [X report by @pratikg](https://x.com/pratikg/status/2128747199072964721), M5 Pro 64 GB: reportedly 69.8 tok/s at short context, 61.8 at 32K, roughly 1,900 tok/s prefill, peak 34.5 GB at 32K and successful eight-fact retrieval up to 64K. Thinking was disabled. The original post could not be reopened in the final pass, so treat these as unconfirmed secondary notes, not a 48 GB test.
- A Hacker News report cited during the review mentioned about 84 tok/s with Unsloth Q4_K_S on an M5 MacBook Pro using llama-server. The exact comment was not recovered; do not treat it as verified.
- [M5 Max oMLX submission](https://omlx.ai/benchmarks/performance/gh7fw73b) reports 94 tok/s at 128K with oQ4e-MTP. [M5 Ultra Q6 submission](https://omlx.ai/benchmarks/performance/1y2q0v7j) reports 140.4 tok/s at 128K, and [Q4 submission](https://omlx.ai/benchmarks/performance/ec5c8bqt) reports 154.4. These are different machines, not predictions for the MacBook.
- Early discussion also mentions around 170 tok/s on M5 Ultra, 100+ on M5 Max Q6, 48 tok/s at a filled 750K context on M5 Max, 62–76 on M1 Max and 67–96 on M3 Ultra. These are anecdotal figures from the research thread, not independently verified. An M5 Ultra agent-loop report described malformed tool-call boundaries near 600K context; long-context reliability remains an open question.

Community discussion: [LocalLLaMA launch thread](https://www.reddit.com/r/LocalLLaMA/comments/1ycc36w/), [day-one megathread](https://www.reddit.com/r/hermesagent/comments/1ych5yi/), [oMLX 0.8.5 announcement](https://www.reddit.com/r/oMLX/comments/1ych66e/), [M1 Max discussion](https://www.reddit.com/r/hermesagent/comments/1yce07v/).

## 6. How much context is actually usable?

| Configured context | 48 GB M5 Pro assessment |
|---|---|
| 8–16K | Conservative starting point |
| 32K | Demonstrated; good everyday default |
| 64K | Demonstrated; enable SSD offload |
| 128K | Demonstrated with compressed cache, but system memory can be tight |
| 256K | Experimental; no verified exact-hardware run in this review |
| 512K | Experimental; no verified exact-hardware run |
| 1M | Native model limit, not established on this Mac |

Only a subset of the layers requires a conventional KV cache. An early community calculation estimates roughly 20 KiB per token at FP16. Use the following as a **simplified arithmetic illustration**, not a validated memory model.

| Filled context | FP16 KV (GiB) | Idealized 8-bit KV | Idealized 4-bit KV |
|---|---:|---:|---:|
| 32K | 0.625 | 0.313 | 0.156 |
| 128K | 2.5 | 1.25 | 0.625 |
| 256K | 5 | 2.5 | 1.25 |
| 512K | 10 | 5 | 2.5 |
| 1M | 20 | 10 | 5 |

Quantization metadata, recurrent states, attention buffers, MTP, vision, prefill temporaries, file-backed pages and the OS are missing from this illustration. The actual 128K benchmark above is a better guide. Merely allocating a million-token window does not demonstrate the ability to fill it, retrieve information accurately or generate reliably.

Test progressively, with real filled prompts and enough remaining space for generation. Record prefill, time to first token, generation speed, total system memory, swap and retrieval quality at each step. For repeated documents and coding sessions, prefix caching may be more valuable than a larger advertised context window.

## 7. Recommended setup: oMLX on Apple Silicon

Use [oMLX](https://omlx.ai/) 0.8.5 or a newer release explicitly supporting Qwen4. Start with the unmodified model as a reproducible baseline:

```text
mlx-community/Qwen4-35B-A3B-oQ4e-mtp
```

| Setting | Initial choice |
|---|---|
| SSD N-gram Offload | On |
| Lightning MTP | On; compare with off |
| Context | 32K, then 64K |
| TurboQuant KV cache | Off for short baseline; test 4-bit for long context |
| Concurrent requests | 1 |
| Prefix caching | On |
| Reasoning effort | Match task |
| Trust Remote Code | Only after reviewing and trusting the code |

Use Model Settings → Apply custom recipe to reproduce a community submission; inspect its settings rather than assuming it is optimal for another workload. Review model code, pin revisions when practical and avoid enabling remote-code execution indiscriminately.

Once stable, test 128K, then the [6-bit MTP build](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ6e-mtp) at 16–32K. Measure the quality difference using your actual tasks before keeping both large downloads.

## 8. Alternative: llama.cpp / GGUF

[llama.cpp](https://github.com/ggml-org/llama.cpp) provides detailed control over placement, context, speculative decoding and the local API. Use a release that explicitly supports Qwen4 and the flags below. A Homebrew installation may lag upstream on release day.

```bash
brew install llama.cpp
llama-server --help
```

Launch-day example for the Unsloth dynamic 4-bit model, text only:

```bash
llama-server -hf unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_XL \
  -ngl 999 -fa on --jinja \
  --load-mode mmap --lazy-mode on -ot per_layer_token_embd=CPU \
  --spec-type draft-mtp --spec-draft-n-max 2 \
  -c 65536 -np 1 --no-mmproj \
  --temp 1.0 --top-p 0.95 --top-k 20 --min-p 0.0 \
  --host 127.0.0.1 --port 8080
```

Open [localhost:8080](http://localhost:8080) or point an OpenAI-compatible client to the local server. Confirm the flags against the installed binary and the [Unsloth model card](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF); this command has not been executed by SLMradar. For higher fidelity, use `ggml-org/Qwen4-35B-A3B-GGUF:Q6_K` and start at `-c 32768`. Ensure the required Engram/MTP files are present.

`--no-mmproj` avoids loading the vision projector if text-only inference is sufficient (the projector is reported to be around 903 MB). Remove that option and follow the model-specific projector instructions for image/video use.

Other paths: [Unsloth Desktop](https://unsloth.ai/) offers automated Engram placement; [Ollama](https://ollama.com/library/qwen4/tags) may be convenient if its current engine supports the needed offload and MTP features. Ollama tags and settings were not fully verified in this review; check the registry and `ollama show` rather than assuming every build has equivalent performance.

## 9. Optimization checklist and gotchas

- **SSD Engram offload:** the largest memory saving. Keep it enabled for long contexts. Lazy mmap and CPU placement implement a related strategy in GGUF.
- **MTP:** speculative decoding with the native head; gains around 20–30% were reported in launch materials, but acceptance depends on prompts. Unsloth's cited starting depth is 2; the GGML recipe reportedly uses 3. Test 1, 2 and 3. Larger draft lengths can be slower.
- **Compressed KV:** TurboQuant 4-bit for longer contexts, or compare 8-bit/full precision for accuracy. In GGUF, inspect supported cache types and flags in the installed runtime.
- **Separate Engram precision:** Unsloth's split packaging supports selecting compatible tables using `--ple`. Approximate table sizes: BF16 40.96 GB, Q8_0 21.76 GB, Q5_1 15.36 GB, IQ4_NL 11.52 GB. The launch-day review found little measured quality benefit from higher table precision; a smaller table can save SSD space. A Q6 main model with IQ4_NL Engram is an interesting experiment, not a proven speed improvement. Do not assume ordinary K-quants work for the table; use explicitly supported formats.
- **Reasoning effort:** off, low, high and xhigh are available in supported templates. For thinking-on use the model's recommended sampling settings; for thinking-off the launch-day review cites `--reasoning off --temp 0.7 --top-p 0.8 --top-k 20 --min-p 0.0 --presence-penalty 1.5`. Verify current recommendations. Lower effort can cause more retries on complex agent tasks.
- **API reasoning field:** a launch-day report describes HTTP 500 when only `chat_template_kwargs.reasoning_effort` was supplied; the top-level `reasoning_effort` field reportedly worked. Treat this as version-specific troubleshooting, not a universal API rule.
- **Prefix caching:** avoid reprocessing identical long prompts. The cited 128K uncached time-to-first-token is nearly one minute.
- **Parallel requests:** a community oMLX run reportedly achieved 149.4 combined tok/s across four requests, about 1.65 times single-stream throughput. This does not mean each request was faster; concurrency can raise memory usage.
- **Vision:** skip the projector when unnecessary. A related Qwen3.8-Flash-Next report describes an OOM after attaching an image at long context with offload and MTP enabled; this is a caution, not a confirmed Qwen4 defect.
- **MoE expert caching:** may help on discrete GPUs with limited VRAM, but do not assume `--moe-cache-mib` helps on a unified-memory Mac when weights already fit. Leave experimental expert offloading off for the baseline.
- **Power and memory:** plug in, avoid Low Power Mode during benchmarks, close heavy apps, keep free SSD space and monitor Activity Monitor's Memory Pressure and Swap Used.

### GPU wired-memory limit

macOS may impose a GPU wired-memory limit below physical memory. Inspect it using:

```bash
sysctl iogpu.wired_limit_mb
```

A previously suggested override was 40960 MiB, but raising the limit does not create RAM and can starve the OS. Prefer lowering context, quant size or concurrency instead. The override is not part of the recommended setup; consult the [Local Mac guide](mac-local.html) for the site's general discussion. Q8 is particularly likely to leave too little headroom on a 48 GB system.

## 10. Abliterated, Heretic and non-refusal derivatives

Abliteration refers to weight editing aimed at changing learned refusal behavior. Heretic is a tool used for automated model modification; uncensored is a broad publisher label, while non-refusal is an intended behavior rather than a guarantee. A derivative can retain much of the original architecture while changing its responses, but quantization, editing and templates can alter unrelated capabilities too.

These are third-party releases, not official Qwen checkpoints. Links and claims are listed as a research inventory, not as a ranking or endorsement.

| MLX repository | Launch-day status |
|---|---|
| [Shiftedx MLX 4-bit Abliterated](https://huggingface.co/Shiftedx/Qwen4-35B-A3B-MLX-4bit-Abliterated) | Repository indexed; reported ~32 GB; MTP not included according to the review |
| [dsif2012 Uncensored oQ4e-MTP](https://huggingface.co/dsif2012/Qwen4-35B-A3B-Uncensored-oQ4e-mtp) | Indexed; MTP indicated by name, runtime behavior not verified |
| [OrcaRouter Abliterated MLX](https://huggingface.co/orcarouter/Qwen4-35B-A3B-abliterated-MLX) | Reported in launch-day discussion; full card not independently confirmed |
| [vanch007 Uncensored oQ6e-MTP](https://huggingface.co/vanch007/Qwen4-35B-A3B-Uncensored-oQ6e-mtp) | Previously reported; availability and MTP support not verified |

| GGUF / weights | Launch-day status |
|---|---|
| [OpenUncensored base weights](https://huggingface.co/OpenUncensored/Qwen4-35B-A3B-Uncensored) | Indexed; publisher reports an evaluation |
| [OpenUncensored GGUF](https://huggingface.co/OpenUncensored/Qwen4-35B-A3B-Uncensored-GGUF) | Indexed; Q4/Q6/Q8-family packaging reported |
| [synthetic0x Heretic GGUF](https://huggingface.co/synthetic0x/Qwen4-35B-A3B-Heretic-GGUF) | Indexed; inspect quant files and MTP support |
| [OrcaRouter Abliterated GGUF](https://huggingface.co/orcarouter/Qwen4-35B-A3B-abliterated-GGUF) | Indexed; publisher describes MTP and Engram |
| [Kitani Heretic GGUF](https://huggingface.co/kitaniai/Qwen4-35B-A3B-Uncensored-GGUF) | Previously reported; exact GGUF packaging not rechecked |
| [MouseWurX Uncensored GGUF](https://huggingface.co/MouseWurX/Qwen4-35B-A3B-Uncensored-GGUF) | Previously reported; not independently verified |
| [Abiray imatrix GGUF](https://huggingface.co/Abiray/Qwen4-35B-A3B-Uncensored-abliterated-i1-GGUF) | Indexed; based on OpenUncensored weights |
| [electroglyph Heretic weights](https://huggingface.co/electroglyph/Qwen4-35B-A3B-uncensored) | Indexed base derivative |

A [small OpenUncensored LoRA adapter](https://huggingface.co/OpenUncensored/Qwen4-35B-A3B-Uncensored-LoRA) was also reported at around 138 MB. The adapter's compatibility with quantized MLX and specific MTP runtimes has not been established here.

### What is actually known about quality?

The OpenUncensored base model's publisher was reported to have measured 97/100 versus 2/100 refusals (thinking off), and MMLU accuracy of 70.0% versus 71.3% for original and modified BF16 weights, respectively. These are small, publisher-reported evaluations, not independent evidence of general capability. In particular:

- No substantiated Q4/Q8 MMLU or post-quantization refusal measurements were recovered in the review. Do not repeat the unsupported claim that both scored 70.0%.
- The publisher warns that quantization can weaken the weight edit.
- The earlier claim of a Shiftedx 131K retrieval test on M4 Max 64 GB was not substantiated and should not be cited as a measured result.
- MTP, multimodal support, PLE placement and long context must be checked for each derivative. A model name alone is not evidence.
- Check provenance, license, hashes and remote code before running community artifacts. Evaluate legitimate tasks, factuality, coding, instruction following, privacy and safe handling of sensitive requests using a matched unmodified baseline.

Live discovery: [Abliterated search](https://huggingface.co/models?search=Qwen4-35B-A3B-abliterated&sort=lastModified), [Uncensored search](https://huggingface.co/models?search=Qwen4-35B-A3B-uncensored&sort=lastModified), [MLX search](https://huggingface.co/models?library=mlx&search=Qwen4&sort=lastModified).

## 11. Practical configurations for the 48 GB workbench

| Goal | Model | Starting context | Notes |
|---|---|---:|---|
| Everyday speed | MLX oQ4e-MTP | 32–64K | SSD offload and MTP |
| Higher fidelity | GGUF Q6_K | 32K | SSD offload; compare to Q4 |
| Native MLX higher fidelity | MLX oQ6e-MTP | 16–32K | Measure memory pressure |
| Coding and long documents | MLX oQ4e-MTP | 64–128K | Compressed cache and prefix reuse |
| Extreme context experiment | MLX Q4 | 256K then 512K | Unverified; increase gradually |
| Derivative evaluation | Matched 4-bit builds | 16–32K | Compare quality and runtime with original |
| Precision/size experiment | GGUF Q6 + smaller compatible Engram | 32–64K | Test SSD and memory behavior |

## 12. Reproducible benchmark plan

Start with one request, a fixed prompt and fixed output length. Record model repository and revision, runtime and version, GPU core count, quant, actual filled context, MTP depth, cache precision, offload, reasoning and whether the prefix was cached. Measure prompt processing, time to first token, decode throughput, total system peak, process footprint and swap delta. Repeat with MTP on/off and cache precision changed one setting at a time.

Then fill 32K, 64K and 128K with realistic documents, test retrieval at multiple positions, and try representative coding and multi-step tasks. Only increase to 256K or above if memory pressure is acceptable and the model remains reliable. Log results separately from publisher and community measurements.

See [Speed](speed.html), [Local Mac](mac-local.html), [Inference](inference.html), and [Tinkering](tinkering.html) for the broader workbench.

## 13. Source notes and editorial limitations

Primary launch references: [Qwen model card](https://huggingface.co/Qwen/Qwen4-35B-A3B), [official Qwen repository](https://github.com/QwenLM/Qwen4), [Hugging Face launch article](https://huggingface.co/blog/qwen4), [MLX collection](https://huggingface.co/collections/mlx-community/qwen-4), [GGML model card](https://huggingface.co/ggml-org/Qwen4-35B-A3B-GGUF), [Unsloth model card](https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF), [oMLX benchmark database](https://omlx.ai/benchmarks/performance?hide_specprefill=1&model=35B-A3B).

The launch announcement, indexed model repositories and the 128K benchmark's 43.95 GB system peak were corroborated in the final editorial search. Several direct model-card and benchmark fetches failed; details reproduced from the supplied launch-day fact-check and earlier research are attributed accordingly. Anecdotes, derivative compatibility, 256K–1M laptop capacity and exact quality differences need further verification. No local inference or fine-tuning was executed for this article.

**Bottom line:** a 48 GB M5 Pro is a credible Qwen4 inference workbench without a hardware upgrade. Start with 4-bit MLX and SSD offload, use 32–64K as the routine range, and try Q6 for quality. A 128K window is demonstrated but not cheap; a million-token architectural limit is not a measured laptop result.

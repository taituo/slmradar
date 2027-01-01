---
jp: 作業台
title: Local Mac
sub: Small local models, remote video workflows and SSD offload on Apple Silicon.
order: 2
---

<p class="lead">On an 8 GB M1 MacBook Air, start with a small quantized model and a short conversation. For video, use the browser to control a GPU worker and review clips locally.</p>

## A small first run

Try [Qwen3.5-0.8B](https://huggingface.co/Qwen/Qwen3.5-0.8B) in a supported 4-bit build. Start with one text request, a 2K context and no vision input. Check memory pressure and swap before trying a larger model. Prefer a preconverted build so conversion does not need to hold the original weights alongside the output.

For [video generation](video.html), send the workflow to a 12 GB RTX 4070 SUPER or a rented GPU over a private connection. Close the local model if the browser and preview start competing for memory.

## Start with the working set

Apple Silicon shares physical memory between CPU, GPU and macOS. Moving computation from Metal to the CPU still uses that pool. On a PC with a discrete GPU, moving layers to CPU RAM can actually free VRAM. Both systems can read selected data from storage when the runtime supports it.

The **36 GB** marker in the charts is a planning allowance for a 48 GB machine. [Metal's recommended working set](https://developer.apple.com/documentation/metal/mtldevice/recommendedmaxworkingsetsize) is a performance guideline. The wired limit governs pages that must stay resident. Neither tells you how much memory is free. Start with the defaults.

## Try a Qwen4 memory budget

The [oQ4e-MTP](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ4e-mtp/blob/d1223e32c3fcd2bcd984824c7ec2f5d7bd55921e/README.md) and [oQ6e-MTP](https://huggingface.co/mlx-community/Qwen4-35B-A3B-oQ6e-mtp/blob/02b161778cddb03fa5e4374f23862949d2397bc5/README.md) cards give these estimates for **oMLX**. Toggle SSD N-gram Offload in the model settings and reload the model. The lookup table stays on disk and the runtime reads the rows needed for each token.

| MLX build | Table in memory | SSD enabled | Table size |
|---|---:|---:|---:|
| oQ4e-MTP | 32.8 GiB | 20.9 GiB | 11.9 GiB |
| oQ6e-MTP | 45.4 GiB | 28.7 GiB | 16.7 GiB |

<div id="mac-budget" hidden>
<label>Physical memory (GiB)<input type="number" min="1" step="any" value="48" id="mac-total"></label>
<label>Model<select id="mac-quant"><option value="4">oQ4e-MTP</option><option value="6">oQ6e-MTP</option></select></label>
<label>macOS and apps (GiB)<input type="number" min="0" step="any" value="10" id="mac-os"></label>
<label>KV and other buffers (GiB)<input type="number" min="0" step="any" value="4" id="mac-extra"></label>
<output aria-live="polite" id="mac-result"></output>
</div>

Enter physical memory in GiB (`sysctl -n hw.memsize` gives bytes, divide by 1,073,741,824). The example reserves are editable assumptions. Subtract weights, apps, KV cache and working buffers once each. Positive headroom can disappear during prompt processing or image encoding. File-backed pages may remain cached. Check the actual peak before increasing context.

## Which offload method helps?

| Symptom | First experiment | What to check |
|---|---|---|
| Qwen4 barely loads | Enable PLE row reads on a local SSD | Confirm lazy reads in logs. Compare cold and warm starts. |
| A dense model fills a discrete GPU | Reduce GPU layers with `-ngl N` | Host RAM and CPU throughput. Layer sizes vary. |
| MoE experts dominate VRAM | Try `--n-cpu-moe 4`, then vary the count | This moves expert weights in the first four layers. `--cpu-moe` moves all experts. |
| Memory grows with the conversation | Start with one slot and a smaller context, then try cache quantization | Compare recall and latency at the same filled length. |
| The prompt alone causes a spike | Reduce the physical microbatch (`-ub` in llama.cpp) | Time to first token may increase. |
| Images trigger an allocation failure | Test text alone, then one small image | Projector, vision activations and image tokens add costs. |
| Several models overlap | Unload the previous model before loading the next | Check that the old process released its allocations. |

### GGUF on a local SSD

For a compatible Qwen4 GGUF, keep all parts together and start with the first shard. Check the [llama.cpp server options](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) for your version. This is a text-only diagnostic configuration for a build exposing these flags.

```bash
llama-server --help | grep -E 'load-mode|lazy-mode|cpu-moe|shard|cache-type'
llama-server -m "$MODEL" --host 127.0.0.1 -c 4096 -np 1 \
  --load-mode mmap --lazy-mode on --no-mmproj 2>&1 | tee qwen-run.log
```

Set `MODEL` to the local path first. In another terminal run `grep -iE 'lazy read|per_layer_token_embd|buffer size' qwen-run.log`. Check for a positive lazy-read message for the embedding tensor. A memory map alone gives the OS a file mapping. Lazy mode controls on-demand tensor reads. With split packages, `--ple` is an alias for `--shard` and supplies matching extra files. It does not activate lazy reads. Avoid locking the whole model when testing page eviction.

[AtomicChat's example](https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF/blob/0977e82240672727eaeb3e35ea4986292b7cee53/README.md) reports a **13.93 GB** peak for IQ2_XS on a Linux CPU with a 4,096-token allocation and short prompts. That figure applies to its specific memory-locking setup. A full prompt, Metal backend or different quant needs a separate measurement.

### Context and expert placement

In llama.cpp, try `-ctk q8_0 -ctv q8_0` if supported by your backend. On a discrete GPU, `--no-kv-offload` keeps the cache on the CPU side and can trade speed for VRAM. For CPU-resident experts, supported builds can reserve a GPU cache with `--moe-cache-mib`. Count that cache against VRAM. Change one setting per run.

[MLX LM](https://github.com/ml-explore/mlx-lm) has separate controls for compatible architectures. `--kv-bits` changes cache precision. `--max-kv-size` can rotate older entries out of the cache, changing what the model can attend to. Confirm support in `mlx_lm.generate --help` and test recall before relying on it. oMLX's SSD setting is specific to that runtime.

## Measure a useful run

1. Close unrelated models. Record the model revision, runtime build, quant, GPU cores and starting swap. In Activity Monitor open **Memory**.
2. Run one short prompt, then repeat it. Record time to first token and decode tokens per second separately. Note prompt caching.
3. Increase actual input from 4K to 8K, then 32K. Keep output length and concurrency fixed. Record system memory pressure, swap growth and the process peak during both prefill and decode.
4. Repeat with SSD reads disabled only if the resident weights fit. Stop if pressure stays high or swap grows on each run. macOS swap can stall the entire machine. Explicit row reads target a known table.

See the [Qwen4 field guide](qwen4-m5-pro.html) for a 128K example where the reported inference peak was 26.3 GB and the whole system reached 43.95 GB. Training also needs activation and optimizer memory. Use the [training estimates](hardware.html) for that workload.

<div data-viz="budgets"></div>

<div data-diagram="unified" data-caption="false"></div>

## What it feels like at each size

| Size | Feel | Good models |
|---|---|---|
| 3–4B | Instant. Many runs per hour, bf16 LoRA is fine too | Nanbeige4.2-3B, Qwen3.5-4B, Ministral 3 3B |
| 7–9B | Comfortable: **the sweet spot** | OLMo 3 7B, Ministral 3 8B, Qwen3.5-9B |
| 14B | Fine for short runs | Ministral 3 14B |
| 27–35B | Check the exact 4-bit build and context. Use for inference, merging and teacher work | Qwen3.6/3.8-27B, Muse Glimmer 30B, Nanbeige4.3-33B |

## The loop

This training example uses `mlx-lm`, a library you script, plus plain `mlx` for touching tensors directly.

```bash
mlx_lm.convert --hf-path Qwen/Qwen3.5-9B -q --q-bits 4 --mlx-path ./q9b
mlx_lm.lora --model ./q9b --train --data ./data --iters 300 --batch-size 1 \
  --num-layers 16 --adapter-path ./adapters/run1
mlx_lm.generate --model ./q9b --adapter-path ./adapters/run1 --prompt "..."
mlx_lm.fuse --model ./q9b --adapter-path ./adapters/run1 --save-path ./q9b-run1
```

`data/` holds `train.jsonl` and `valid.jsonl`, in chat (`messages`) or `text` format. `mlx_lm.lora` also does DoRA and full fine-tuning.

To edit weights by hand, load the safetensors as `mlx` arrays, change them, and save. See [Tinkering](tinkering.html).

## Check architecture support first

New architectures can reach mlx-lm later than transformers. Examples: the hybrid Gated DeltaNet in Qwen3.5/3.6/3.8, the looped Nanbeige4.2, and vision towers. Before planning around a model, run `mlx_lm.convert` on it. If that fails, use PyTorch on MPS, or pick a Llama-architecture model like Nanbeige4.3-33B or OLMo 3.

## When to leave the laptop

- A run won't finish in an evening.
- bf16 LoRA at 14B or more, or RL with many rollouts.
- You need CUDA-only kernels (Unsloth, FlashAttention, vLLM). See [Hardware](hardware.html).

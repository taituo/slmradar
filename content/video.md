---
jp: 映像
title: Video models and GPU sizing
nav: Video
sub: Start on 12 GB of VRAM, then decide when a larger GPU is worth renting.
order: 2.2
---

<p class="lead">Try Wan 2.2 5B for the first image-to-video run. Compare LTX-2.5 for motion and MiniMax-H3 for reference control. Keep the same input image so you can see which model preserves its details.</p>

## Three ways to run a clip

| Machine | Starting point | First limit to watch |
|---|---|---|
| RTX 4070 SUPER, 12 GB VRAM and 32 GB RAM | [Wan 5B template](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_wan2_2_5B_ti2v.json), batch one, one short clip, no upscale | VRAM during denoising and host memory when swapping stages |
| M1 MacBook Air, 8 GB unified | Prepare the input, edit the graph in a browser and review output from a remote worker | Keep the model on the worker. Download only inputs and results as needed. |
| Rented GPU | Reuse the local graph and seed. Increase resolution only after reproducing the baseline. | Setup time, transfer charges and cost per accepted clip |

**12 + 32 is two budgets.** Move the prompt encoder out of VRAM after encoding. Load the denoiser for sampling, then release it before VAE decoding if the workflow allows. Use tiled decoding if the peak occurs during decode. If sampling fails, reduce frame count or resolution within the model's supported shapes. Tiling the VAE alone will not fix a sampling peak.

## Which model to try

These are selected public releases checked on January 1, 2027. The links go to the publisher. Sizes below describe specific components, not measured system peaks.

| Model | Use it for | First comparison |
|---|---|---|
| [Wan 2.2 TI2V 5B](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B) | A compact baseline for text or image input | Try the native template before adding adapters. |
| [LTX-2.5](https://huggingface.co/Lightricks/LTX-2.5) | Fast iteration with synchronized audio | [I2V graph](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_ltx2_5_i2v.json). Use a compatible loader for GGUF. |
| [MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3) | Reference images and dialogue | [I2V graph](https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_minimax_h3_i2v.json). Compare lip sync and identity across frames. |
| [Kandinsky 6 Lite](https://huggingface.co/kandinskylab/Kandinsky-6.0-Lite-distill-5s-Diffusers) | Short draft clips | Compare the five-second distilled versions at the same size. |
| [Kandinsky 6 Pro](https://huggingface.co/kandinskylab/Kandinsky-6.0-Pro-distill-5s-Diffusers) | A larger alternative to Lite | Check the improvement on fine textures before paying for longer runs. |
| [Wan 2.2 I2V A14B](https://huggingface.co/Wan-AI/Wan2.2-I2V-A14B) | Motion from a still | Account for both noise stages and their separate weights. |
| [HunyuanVideo 1.5](https://huggingface.co/tencent/HunyuanVideo-1.5) | A second motion baseline | Compare camera moves with Wan. |
| [PAN2](https://huggingface.co/IFM/PAN2) | Longer motion sequences | Measure drift between the first and final frames. |
| [SANA-Video 2.5](https://huggingface.co/Efficient-Large-Model/SANA-Video_2.5) | Text-driven clips | Check prompt adherence separately from image-conditioned runs. |
| [AnimeGen-I2V](https://huggingface.co/aidealab/AnimeGen-I2V) | Stylized source drawings | Watch outlines and color consistency. |
| [MOVA 360p](https://huggingface.co/OpenMOSS-Team/MOVA-360p) | Low-resolution audio and motion tests | Check timing before attempting higher resolutions. |
| [MAGI-2 preview](https://huggingface.co/sand-ai/MAGI-2-preview) | Reproducing preview workflows | Pin the preview revision and loader. |
| [MAGI-2](https://huggingface.co/sand-ai/MAGI-2) | Large-scale experiments | Check the exact sharding and host-memory requirements before renting. |

## Read the file list before renting

The distilled [LTX Q4_K_M](https://huggingface.co/unsloth/LTX-2.5-GGUF) transformer is about 13.58 GB (12.65 GiB). It exceeds 12 GiB before activations. Try a smaller quant or a loader that moves blocks to RAM. Check that the encoder also fits during its own stage.

For [H3 GGUF](https://huggingface.co/unsloth/MiniMax-H3-GGUF), the pruned FL2VA Q4_K file is 11.42 GB and its Qwen3VL Q4_K_M encoder is 18.22 GB. That is **29.64 GB of downloads** before VAEs. Sequential loading changes the peak. With 32 GB host RAM, keeping both in RAM while other apps run leaves little margin. The standard graph uses different formats.

## Vast.ai starting profiles

These are search targets for one GPU each. Confirm the actual free VRAM and available host RAM. Size disk space for the container, selected weights, temporary downloads and exported clips. The examples below assume selective downloads.

| Profile | GPU | Host RAM target | Disk target | First job |
|---|---|---:|---:|---|
| Short test | RTX 3090 or 4090, 24 GB | 64 GB | 100 GB | Quantized LTX, staged encoder |
| Faster iteration | RTX 5090, 32 GB | 64 GB | 150 GB | Compare LTX and pruned H3 one at a time |
| More headroom | RTX 6000 Ada, 48 GB | 96 GB | 200 GB | Larger frames or less CPU transfer |
| Large workflow | A100 or H100, 80 GB | 128 GB | 300 GB | Larger precision or multiple stages in memory after checking peaks |

Use the [Vast.ai pricing guide](https://docs.vast.ai/guides/pricing) and the offer shown at launch. At an illustrative $0.60/hour, 20 minutes of GPU time costs $0.20. Add storage and transfer charges, then divide by the number of usable clips. A stopped instance can still incur storage charges.

## Compare runs fairly

Record the workflow revision, checkpoint, quantization, input, seed, frame dimensions, frame count, fps, steps and enabled audio stages. Time the first run separately from three warm runs. Record peak GPU and system memory, then score motion, identity, flicker and audio sync. Report failed attempts too. These profiles are planning examples without new hardware measurements.

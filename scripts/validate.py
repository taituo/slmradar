#!/usr/bin/env python3
"""Validate data/models.yml. Usage: python3 scripts/validate.py"""
import sys
from pathlib import Path
from urllib.parse import urlparse

import yaml

ROOT = Path(__file__).resolve().parent.parent
REQUIRED = ["id", "name", "publisher", "hf", "params_total", "arch", "license", "status", "checked"]
ARCH = {"dense", "moe", "looped", "hybrid"}
STATUS = {"verified", "partial"}
# Hosts that count as first-party for "verified" (model hub pages, papers and vendor sites).
FIRST_PARTY = ("huggingface.co", "github.com", "arxiv.org", "mistral.ai", "blog.google",
               "googleblog.com", "ai.google.dev", "alibabacloud.com", "qwen.ai", "qwenlm.github.io",
               "allenai.org", "openai.com", "microsoft.com", "ai.meta.com", "nvidia.com")


def first_party(url):
    host = urlparse(url).netloc.lower()
    path = urlparse(url).path
    if host == "huggingface.co" and path.startswith("/blog/"):
        return True  # launch posts written with the publisher
    return any(host == h or host.endswith("." + h) for h in FIRST_PARTY)


def main() -> int:
    models = yaml.safe_load((ROOT / "data/models.yml").read_text())
    errors, warnings, seen = [], [], set()
    for i, m in enumerate(models):
        tag = m.get("id", f"#{i}")
        for f in REQUIRED:
            if m.get(f) in (None, ""):
                errors.append(f"{tag}: missing {f}")
        if m.get("id") in seen:
            errors.append(f"{tag}: duplicate id")
        seen.add(m.get("id"))
        if m.get("arch") not in ARCH:
            errors.append(f"{tag}: arch must be one of {sorted(ARCH)}")
        if m.get("status") not in STATUS:
            errors.append(f"{tag}: status must be one of {sorted(STATUS)} (unverified goes to watchlist.yml)")
        p = m.get("params_total")
        if isinstance(p, (int, float)) and not 2.5 <= p <= 36:
            errors.append(f"{tag}: params_total {p}B outside 3–35B scope")
        if m.get("status") == "verified" and not m.get("sources"):
            errors.append(f"{tag}: verified entries need at least one source")
        if m.get("status") == "verified" and m.get("sources") and not any(map(first_party, m["sources"])):
            warnings.append(f"{tag}: verified but every source is secondary; add the model card or vendor page")
        hf_path = urlparse(m.get("hf") or "").path.strip("/")
        if m.get("hf") and "/" not in hf_path and not hf_path.startswith("collections"):
            warnings.append(f"{tag}: hf points to an organisation, not a model repo")
        if m.get("arch") == "looped" and m.get("params_active"):
            warnings.append(f"{tag}: params_active is for MoE; a looped model reads its shared layers more than once")
    yaml.safe_load((ROOT / "data/watchlist.yml").read_text())
    for e in errors:
        print("ERROR", e)
    for w in warnings:
        print("WARN ", w)
    print(f"{len(models)} models, {len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())

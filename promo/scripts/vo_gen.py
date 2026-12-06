#!/usr/bin/env python3
"""vo_gen.py — 逐句 edge-tts 合成（带缓存与时长测量），供 v02 旁白排槽。

用法:
  promo/.venv/bin/python promo/scripts/vo_gen.py \
      --project promo/v02-lab --plan promo/v02-lab/audio/vo-plan.json \
      --voice zh-CN-YunxiNeural --rate +10% --tag main

输出:
  <project>/audio/vo-cache/<key>.wav (+ .json 元数据)
  <project>/audio/vo-measured-<tag>.json  [{id,text,at,max,dur,file}]
网络：默认走 http://127.0.0.1:7890（可用 --proxy 或 DINGDONG_TTS_PROXY 覆盖）。
超槽位只报告不重写；由 vo-assemble.mjs 决定重合成或删字（只删不加）。
"""
import argparse
import asyncio
import hashlib
import json
import os
import subprocess
import sys

PROXY_DEFAULT = os.environ.get("DINGDONG_TTS_PROXY", "http://127.0.0.1:7890")


def ffprobe_duration(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


def normalize(src: str, dst: str) -> None:
    subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", src, "-ac", "2", "-ar", "48000",
         "-c:a", "pcm_s16le", dst], check=True)


async def synth_one(text: str, voice: str, rate: str, out_mp3: str, proxy: str) -> None:
    import edge_tts
    last = None
    for attempt in range(3):
        try:
            com = edge_tts.Communicate(text, voice, rate=rate, proxy=proxy)
            await com.save(out_mp3)
            return
        except Exception as exc:  # noqa: BLE001 — 网络抖动统一重试
            last = exc
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"edge-tts failed after retries: {last}")


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", required=True)
    ap.add_argument("--plan", required=True)
    ap.add_argument("--voice", required=True)
    ap.add_argument("--rate", default="+10%")
    ap.add_argument("--tag", required=True)
    ap.add_argument("--proxy", default=PROXY_DEFAULT)
    args = ap.parse_args()

    project = os.path.abspath(args.project)
    cache = os.path.join(project, "audio", "vo-cache")
    os.makedirs(cache, exist_ok=True)
    plan = json.load(open(args.plan, encoding="utf-8"))
    results = []
    overflow = []
    for seg in plan:
        key = hashlib.sha1(f"{seg['id']}|{seg['text']}|{args.voice}|{args.rate}".encode()).hexdigest()[:16]
        wav = os.path.join(cache, key + ".wav")
        meta = wav + ".json"
        dur = None
        if os.path.exists(wav) and os.path.exists(meta):
            try:
                dur = float(json.load(open(meta, encoding="utf-8")).get("dur") or 0) or None
            except Exception:  # noqa: BLE001
                dur = None
            if dur is None:
                dur = ffprobe_duration(wav)
        if dur is None:
            mp3 = os.path.join(cache, key + ".mp3")
            await synth_one(seg["text"], args.voice, args.rate, mp3, args.proxy)
            normalize(mp3, wav)
            dur = ffprobe_duration(wav)
            json.dump({"dur": dur, "text": seg["text"], "voice": args.voice, "rate": args.rate},
                      open(meta, "w", encoding="utf-8"), ensure_ascii=False)
            os.remove(mp3)
        results.append({**{k: seg[k] for k in ("id", "text", "at", "max")},
                        "dur": round(dur, 3), "file": os.path.relpath(wav, project)})
        flag = " ⚠ 超槽位" if dur > float(seg["max"]) + 1e-6 else ""
        if flag:
            overflow.append(seg["id"])
        print(f"{seg['id']} {dur:6.2f}s / {seg['max']:>4}s{flag}")

    out = os.path.join(project, "audio", f"vo-measured-{args.tag}.json")
    json.dump({"voice": args.voice, "rate": args.rate, "segments": results},
              open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("→", out)
    if overflow:
        print("! 超槽位句：", ", ".join(overflow), "——用更高语速重跑或删字（只删不加）", file=sys.stderr)


if __name__ == "__main__":
    asyncio.run(main())

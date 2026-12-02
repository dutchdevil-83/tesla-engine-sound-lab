"""Command-line entry point for the offline bench prototype."""

import argparse
import json
import math
import sys
from pathlib import Path
from .profiles import PROFILES
from .sources import CommanderTelemetrySource, ReplayTelemetrySource, SyntheticTelemetrySource
from .runtime import benchmark, benchmark_paced, play_synthetic, render_wav


def bounded_float(minimum: float, maximum: float):
    def parse(value: str) -> float:
        try:
            number = float(value)
        except ValueError as exc:
            raise argparse.ArgumentTypeError("must be a number") from exc
        if not math.isfinite(number) or not minimum <= number <= maximum:
            raise argparse.ArgumentTypeError(f"must be between {minimum} and {maximum}")
        return number
    return parse


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Offline engine sound bench prototype; local synthetic, replay and mocked inputs")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("profiles", help="list original procedural profiles")
    for name in ("render", "play", "benchmark"):
        command = sub.add_parser(name)
        command.add_argument("--profile", choices=sorted(PROFILES), default="i5_turbo")
        command.add_argument("--source", choices=("synthetic", "replay", "commander-mock"),
                             default="synthetic")
        command.add_argument("--replay-file", type=Path, help="local version 1 JSON trace for --source replay")
        if name != "benchmark":
            duration = command.add_mutually_exclusive_group()
            duration.add_argument("--seconds", type=bounded_float(1, 60), default=12)
            command.add_argument("--volume", type=bounded_float(0, .5), default=.18)
        if name == "render":
            command.add_argument("--output", type=Path, required=True, help="new WAV path; existing files are never overwritten")
        if name == "play":
            duration.add_argument("--bench-minutes", type=bounded_float(1, 30),
                                  help="continuous 1–30 minute local audio-device bench")
            command.add_argument("--device", help="optional PortAudio output device name")
        if name == "benchmark":
            command.add_argument("--paced", action="store_true", help="pace callbacks using a monotonic clock (not a sound-device test)")
            command.add_argument("--blocks", type=int, default=200, help="measured blocks per run (1-10000)")
            command.add_argument("--warmup", type=int, default=50, help="unmeasured warm-up blocks for paced runs (0-5000)")
            command.add_argument("--runs", type=int, default=1, help="independent repetitions (1-20)")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "profiles":
        for profile in PROFILES.values():
            print(f"{profile.id:12} {profile.label}")
        return 0
    try:
        profile = PROFILES[args.profile]
        if args.source == "replay":
            if args.replay_file is None:
                raise ValueError("--source replay requires --replay-file")
            source = ReplayTelemetrySource.load(args.replay_file)
        else:
            if args.replay_file is not None:
                raise ValueError("--replay-file requires --source replay")
            source = CommanderTelemetrySource() if args.source == "commander-mock" else SyntheticTelemetrySource()
        if args.command == "render":
            frames = render_wav(args.output, profile, args.seconds, args.volume, source=source)
            print(f"Wrote {frames} stereo frames at 48000 Hz to {args.output}")
        elif args.command == "benchmark":
            if not 1 <= args.runs <= 20:
                raise ValueError("runs must be an integer between 1 and 20")
            if args.paced and not 0 <= args.warmup <= 5000:
                raise ValueError("warmup must be an integer between 0 and 5000")
            results = [(benchmark_paced(profile, blocks=args.blocks, warmup_blocks=args.warmup, source=source)
                        if args.paced else benchmark(profile, blocks=args.blocks, source=source))
                       for _ in range(args.runs)]
            print(json.dumps(results[0] if args.runs == 1 else results, indent=2))
            print("Synthetic timing only; paced deadline misses are not PortAudio underflows or end-to-end latency.")
        else:
            print(f"Procedural audio ({source.capabilities.name}) will play on the selected local output. Start with the output volume low.")
            seconds = args.seconds if args.bench_minutes is None else 60 * args.bench_minutes
            print(json.dumps(play_synthetic(profile, seconds, args.volume, args.device, source=source,
                                            endurance=args.bench_minutes is not None)))
        return 0
    except (OSError, RuntimeError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

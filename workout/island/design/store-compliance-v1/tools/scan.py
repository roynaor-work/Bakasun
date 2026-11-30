#!/usr/bin/env python3
"""Produce a deterministic, offline index of data-handling candidates at a Git ref."""

import argparse
import csv
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

BASE = "6806a715a5507a62b6e07193e89c91b2519187be"
PATTERNS = {
    "storage": r"\b(?:localStorage|sessionStorage|indexedDB|IDBDatabase|IDBFactory|openDatabase|Preferences|SQLite|SharedPreferences|UserDefaults)\b|\.(?:getItem|setItem|removeItem)\s*\(|\bdocument\.cookie\b",
    "cache": r"\b(?:CacheStorage|caches|serviceWorker|FetchEvent)\b|\b(?:cache|cacheStore)\??\.(?:match|put|add|addAll|delete|keys)\b",
    "request": r"\b(?:fetch|fetcher|fetchJson|fetchAsset|fetchTimed|XMLHttpRequest|sendBeacon|WebSocket|EventSource|WebTransport|RTCPeerConnection|OkHttpClient|URLSession|HttpURLConnection|CapacitorHttp)\b|\b(?:axios|supabase|firebase|sentry|amplitude|mixpanel|analytics|admob)\b|\b(?:method|credentials)\s*:\s*['\"](?:POST|PUT|PATCH|DELETE|include)['\"]",
    "resource": r"\b(?:href|src|srcset)\s*=\s*['\"]|\.(?:src|href)\s*=|\burl\s*\(|\b(?:new Audio|new Image|FileLoader|GLTFLoader|TextureLoader|AudioLoader|importScripts)\b|https?://",
    "camera-or-mic": r"\b(?:getUserMedia|getDisplayMedia|enumerateDevices|MediaDevices|mediaDevices|MediaRecorder|createMediaStreamSource|SpeechRecognition|webkitSpeechRecognition|AVCaptureSession|AVAudioRecorder|AudioRecord|NSCameraUsageDescription|NSMicrophoneUsageDescription|NSSpeechRecognitionUsageDescription|RECORD_AUDIO|CAMERA)\b|\b(?:Permissions-Policy|mediaCapturePermission)\b|\bcapture\s*=",
    "speech": r"\b(?:speechSynthesis|SpeechSynthesisUtterance|createLearningVoice|localService|TextToSpeech|AVSpeechSynthesizer|promptVoice|voice\.speak)\b",
    "audio-output": r"\b(?:AudioContext|webkitAudioContext|OfflineAudioContext|decodeAudioData|createBufferSource|createOscillator|createGain|createPanner|Howl|AVAudioPlayer|MediaPlayer)\b|<audio\b|\b(?:playSound|playMusic)\s*\(",
    "files-or-share": r"\b(?:FileReader|fileURLToPath|createObjectURL|showOpenFilePicker|showSaveFilePicker|readFile|writeFile|writeFileSync|write_text|write_bytes|Files\.write|navigator\.(?:share|clipboard)|UIActivityViewController|ACTION_SEND|ACTION_VIEW)\b|\btype\s*=\s*['\"]file['\"]|\bdownload\s*=",
    "other-access": r"\b(?:geolocation|DeviceMotionEvent|DeviceOrientationEvent|devicemotion|deviceorientation|navigator\.(?:vibrate|userAgent|connection|hardwareConcurrency)|advertisingId|AD_ID|AppTrackingTransparency|NSUserTrackingUsageDescription|Notification\.requestPermission|android.permission|NSPrivacy|allowBackup|dataExtractionRules|fullBackupContent|ACCESS_FINE_LOCATION|ACCESS_COARSE_LOCATION)\b",
    "navigation-or-debug": r"\b(?:postMessage|window\.open|location\.(?:replace|assign)|openURL|allowNavigation|server\.url|console\.(?:log|error|warn|info)|__island)\b",
    "wasm-or-cdn": r"\bWebAssembly\b|\.wasm\b|\b(?:cdnjs|jsdelivr|unpkg|esm\.sh|fonts\.googleapis)\b",
}
PATTERNS = {name: re.compile(expr, re.IGNORECASE) for name, expr in PATTERNS.items()}
EXTENSIONS = set(".js .mjs .cjs .ts .tsx .html .htm .css .scss .json .jsonc .webmanifest .xml .plist .xcprivacy .swift .m .h .java .kt .kts .gradle .properties .pbxproj .entitlements .sh .py .toml .yaml .yml .rb .lock .xcconfig".split())


def git(*args):
    return subprocess.check_output(["git", *args])


def scope(path):
    location = PurePosixPath(path)
    if path.startswith("store/"):
        if any(part in {"tests", "test", "tools", "scripts", "docs", "fastlane"} for part in location.parts):
            return "store-build-test"
        return "store-native-config"
    area = location.parts[2]
    if area in {"tests", "verification", "tools", "notes"}:
        return "island-build-test"
    if area == "vendor":
        return "island-vendor"
    if area == "design":
        return "island-design"
    return "island-runtime-candidate"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", default=BASE)
    parser.add_argument("--areas", nargs="+", default=["workout/island", "store"])
    summary_args = parser.add_mutually_exclusive_group()
    summary_args.add_argument("--summary", action="store_true")
    summary_args.add_argument("--summary-file", type=Path)
    args = parser.parse_args()
    tree = git("ls-tree", "-r", "-z", args.ref, "--", *args.areas)
    inputs = []
    for row in tree.split(b"\0"):
        if not row:
            continue
        entry, raw_path = row.split(b"\t", 1)
        _, kind, oid = entry.decode("ascii").split()
        path = raw_path.decode()
        if kind == "blob" and (PurePosixPath(path).suffix in EXTENSIONS or PurePosixPath(path).name in {"Podfile", "Makefile", "Gemfile"}):
            inputs.append((path, oid))
    writer = csv.writer(sys.stdout, lineterminator="\n")
    if not args.summary:
        writer.writerow(("scope", "category", "path", "line", "matched_tokens"))
    counts = {}
    with subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
        for path, oid in inputs:
            group = scope(path)
            files, sites = counts.get(group, (0, 0))
            process.stdin.write(f"{oid}\n".encode("ascii"))
            process.stdin.flush()
            _, _, size = process.stdout.readline().split()
            source = process.stdout.read(int(size)).decode("utf-8-sig", errors="replace")
            process.stdout.read(1)
            for number, line in enumerate(source.splitlines(), 1):
                for category, pattern in PATTERNS.items():
                    tokens = sorted({match.group().strip() for match in pattern.finditer(line)})
                    if tokens:
                        if not args.summary:
                            writer.writerow((group, category, path, number, " · ".join(tokens)))
                        sites += 1
            counts[group] = files + 1, sites
        process.stdin.close()
    if process.returncode:
        raise SystemExit(process.returncode)
    if args.summary:
        write_summary(sys.stdout, counts)
    elif args.summary_file is not None:
        with args.summary_file.open("w", encoding="utf-8", newline="") as output:
            write_summary(output, counts)


def write_summary(output, counts):
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(("scope", "files_scanned", "category_line_matches"))
    for row, (files, sites) in sorted(counts.items()):
        writer.writerow((row, files, sites))


if __name__ == "__main__":
    main()

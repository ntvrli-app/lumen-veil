#!/usr/bin/env python3
"""Rebuild the trailer mix from the original 72s score and live sound module.

Requires Python 3.10+, Playwright for Python, Chromium and ffmpeg.
Run python tools/mix.py /path/to/score.wav --output /tmp/mix.m4a
Use --browser /path/to/chromium to override Playwright's Chromium.
"""
from __future__ import annotations

import argparse
import base64
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

DURATION = 72
RATE = 48000
SOURCE = Path(__file__).resolve().parents[1] / 'src' / 'sound.js'


def events():
    for t in (10, 13, 20, 23, 27, 29, 43, 45, 47, 49, 51, 53):
        yield [t - 1.2, 'hold', 1]
        yield [t, 'release', 1, 1]
    for t in (35, 37, 39):
        yield [t - 0.9, 'hold', -1]
        yield [t, 'release', 1, -1]
    for i, t in enumerate((14, 24, 30, 46, 50, 54)):
        yield [t, 'bloom', i]
    yield [55.5, 'finale']


def render_fx(path: Path, browser_path: str | None):
    """Transfer 32-bit stereo samples in small pieces, no audio device needed."""
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=browser_path, headless=True,
                                      args=['--disable-gpu', '--no-zygote', '--single-process'])
        try:
            tab = browser.new_page()
            tab.evaluate("""async ([source, seconds, timeline]) => {
                const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}))
                const { offlineCues } = await import(url)
                URL.revokeObjectURL(url)
                const mix = await offlineCues(seconds, timeline)
                const l = mix.getChannelData(0), r = mix.getChannelData(1)
                window.chunk = (offset) => {
                    const size = Math.min(48000, mix.length - offset)
                    const bytes = new Uint8Array(size * 8)
                    const dst = new DataView(bytes.buffer)
                    for (let i = 0; i < size; i++) {
                        dst.setFloat32(i * 8, l[offset + i], true)
                        dst.setFloat32(i * 8 + 4, r[offset + i], true)
                    }
                    let s = ''
                    for (let i = 0; i < bytes.length; i += 8192)
                        s += String.fromCharCode(...bytes.subarray(i, i + 8192))
                    return btoa(s)
                }
            }""", [SOURCE.read_text(encoding='utf-8'), DURATION, sorted(events())])
            with path.open('wb') as f:
                for frame in range(0, DURATION * RATE, RATE):
                    f.write(base64.b64decode(tab.evaluate('frame => window.chunk(frame)', frame)))
            if path.stat().st_size != DURATION * RATE * 8:
                raise ValueError('Incomplete offline audio')
        finally:
            browser.close()


def ff(*args):
    result = subprocess.run(['ffmpeg', '-nostdin', '-y', '-hide_banner', '-nostats',
                             *map(str, args)], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stderr


def premix(score: Path, cues: Path, combined: Path):
    # The quiet introduction yields to the crest at 54 s. Keep some room for
    # the crystal transients and let the raw air bed carry the final shot.
    # Materialize the stretched stem separately. Some versions of ffmpeg
    # terminate amix prematurely when atempo feeds the delayed input.
    stem = combined.with_name('stretch.wav')
    shape = (
        "atrim=end=57.77,asetpts=PTS-STARTPTS,atempo=0.90,"
        "afade=t=in:st=0:d=1.8,afade=t=out:st=59:d=5,"
        "adelay=3000:all=1,volume='1+1.5*clip((48-t)/33,0,1)':eval=frame"
    )
    ff('-i', score, '-af', shape, '-ar', RATE, '-ac', 2, '-c:a', 'pcm_f32le', stem)
    graph = (
        "[1:a]volume=0.78[fx];"
        "[0:a][fx]amix=inputs=2:duration=longest:normalize=0,"
        "highpass=f=27,atrim=duration=72[mix]"
    )
    ff('-i', stem, '-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', cues,
       '-filter_complex', graph, '-map', '[mix]', '-ar', RATE, '-ac', 2,
       '-c:a', 'pcm_f32le', combined)


def measure(path: Path):
    log = ff('-i', path, '-af', 'silencedetect=n=-62dB:d=1,ebur128=peak=true:framelog=verbose,volumedetect',
             '-f', 'null', '-')
    if 'silence_start' in log or 'n_samples: 6912000' not in log:
        raise ValueError('Expected an uninterrupted, 72-second stereo soundtrack')
    def last(pattern):
        return float(re.findall(pattern, log)[-1])
    loudness = last(r'I:\s+([\d.-]+) LUFS')
    true_peak = last(r'Peak:\s+([\d.-]+) dBFS')
    max_volume = last(r'max_volume:\s+([\d.-]+) dB')
    print(f'{path.name}: {loudness:.1f} LUFS, true peak {true_peak:.1f} dBTP, '
          f'max sample {max_volume:.1f} dBFS', flush=True)
    return loudness, true_peak, max_volume


def master(combined: Path, output: Path):
    # Preserve the dynamic range with a single gain stage and a lookahead
    # limiter. Check the decoded AAC since the codec can introduce overshoot.
    gain = -17.0 - measure(combined)[0]
    ceiling = -1.55
    for _ in range(3):
        filt = (f'volume={gain:.3f}dB,'
                f'alimiter=limit={10 ** (ceiling / 20):.6f}:attack=5:release=95:'
                'level=false:latency=1,apad,atrim=duration=72')
        ff('-i', combined, '-af', filt, '-ar', RATE, '-ac', 2, '-c:a', 'aac',
           '-b:a', '144k', '-movflags', '+faststart', output)
        loudness, true_peak, max_volume = measure(output)
        if abs(loudness + 17) <= .3 and true_peak <= -.9 and max_volume < 0:
            return
        gain += -17.0 - loudness
        if true_peak > -.9:
            ceiling -= true_peak + 1.1
    raise ValueError('Master outside loudness or peak target')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('score', type=Path)
    parser.add_argument('--browser', default=os.environ.get('CHROMIUM_PATH'))
    parser.add_argument('--output', type=Path, default=Path('mix.m4a'))
    args = parser.parse_args()
    if not args.score.is_file() or args.output.suffix.lower() != '.m4a':
        parser.error('Supply an existing score and a .m4a output path.')
    with TemporaryDirectory(prefix='lumen-mix-') as d:
        cues = Path(d) / 'effects.f32'
        combined = Path(d) / 'premix.wav'
        render_fx(cues, args.browser)
        print('Rendered 72s of stereo field effects.', flush=True)
        premix(args.score, cues, combined)
        master(combined, args.output)


if __name__ == '__main__':
    main()

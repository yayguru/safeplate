import json, re, subprocess, wave
import numpy as np
sh = lambda a: subprocess.run(a, check=True, capture_output=True)
VO = json.load(open('vo-timed.json')); FR = json.load(open('frames.json'))
by = {}
for sc, p in FR: by.setdefault(sc, []).append(p)
LEAD, GAP, XF = 0.5, 0.75, 0.3
# ---- timeline ----
plan = []; marks = []; t = LEAD
for ln in VO:
    sid = ln['id']; dur = ln['dur'] + GAP + (2.6 if sid == 'end' else 0) + (LEAD if sid == 'hook' else 0)
    fr = by[sid]
    weights = [1.5, 1.5, 1.9, max(1.0, dur - 4.9)] if sid == 'hook' else [1] * len(fr)
    tot = sum(weights)
    for f, w in zip(fr, weights): plan.append([f, dur * w / tot])
    marks.append({'id': sid, 'start': (t - LEAD if sid == 'hook' else t), 'vo': t + 0.15, 'dur': ln['dur'], 'say': ln['say']})
    t += dur - (LEAD if sid == 'hook' else 0) + (0 if sid != 'hook' else LEAD)
total = sum(d for _, d in plan)
# ---- video: stills with crossfades, rendered frame by frame (low memory) ----
from PIL import Image
FPS = 30
def load(p): return np.asarray(Image.open(p).convert('RGB').resize((1920, 1080)), dtype=np.float32)
proc = subprocess.Popen(['ffmpeg', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1920x1080', '-r', str(FPS), '-i', '-',
                         '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', 'video-silent.mp4'],
                        stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
starts = []; acc = 0.0
for f, d in plan: starts.append(acc); acc += d
nframes = int(round(total * FPS)); cache = {}
def img(i):
    if i not in cache:
        for k in list(cache):
            if k < i - 1: del cache[k]
        cache[i] = load(plan[i][0])
    return cache[i]
cur = 0
for fi in range(nframes):
    tt0 = fi / FPS
    while cur + 1 < len(plan) and tt0 >= starts[cur + 1]: cur += 1
    frame = img(cur)
    if cur + 1 < len(plan) and tt0 > starts[cur + 1] - XF:
        a = (tt0 - (starts[cur + 1] - XF)) / XF; frame = frame * (1 - a) + img(cur + 1) * a
    g = 1.0
    if tt0 < 0.4: g = tt0 / 0.4
    if tt0 > total - 0.8: g = max(0, (total - tt0) / 0.8)
    if g < 1: frame = frame * g
    proc.stdin.write(frame.clip(0, 255).astype(np.uint8).tobytes())
proc.stdin.close(); proc.wait()
# ---- music bed: soft pad + quiet plucks (synthesised here, no licensing) ----
sr = 44100; n = int(total * sr) + sr; tt = np.arange(n) / sr
chords = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (261.63, 329.63, 392.0), (196.0, 246.94, 293.66)]
bed = np.zeros(n)
for k in range(int(total // 4) + 2):
    c = chords[k % 4]; s0 = int(k * 4 * sr); s1 = min(n, s0 + int(4.4 * sr))
    if s0 >= n: break
    seg = tt[s0:s1] - k * 4
    env = np.minimum(1, seg / 0.8) * np.minimum(1, np.maximum(0, (4.4 - seg) / 0.8))
    bed[s0:s1] += env * sum(np.sin(2 * np.pi * f * tt[s0:s1]) + 0.3 * np.sin(4 * np.pi * f * tt[s0:s1]) for f in c) * 0.05
    for j in range(8):  # pluck arpeggio, eighth notes at 120 bpm
        f = c[j % 3] * (2 if j % 4 == 3 else 1); p0 = s0 + int(j * 0.5 * sr); p1 = min(n, p0 + int(0.5 * sr))
        if p0 >= n: break
        q = tt[p0:p1] - tt[p0]
        bed[p0:p1] += 0.045 * np.exp(-7 * q) * np.sin(2 * np.pi * f * 2 * tt[p0:p1])
fade = np.ones(n); fi = int(2 * sr); fade[:fi] = np.linspace(0, 1, fi); fo = int(3 * sr); end = int(total * sr)
fade[end - fo:end] = np.linspace(1, 0, fo); fade[end:] = 0
bed = bed * fade
# simple lowpass (one-pole) to soften
y = np.zeros_like(bed); a = 0.18
for i in range(1, n): y[i] = y[i - 1] + a * (bed[i] - y[i - 1])
y = y / (np.max(np.abs(y)) + 1e-9) * 0.5
with wave.open('bed.wav', 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((y * 32767).astype(np.int16).tobytes())
# ---- mix: voice on marks, bed ducked under voice ----
ain = ['-i', 'bed.wav']; af = []; labs = []
for i, m in enumerate(marks):
    ain += ['-i', f"audio/{m['id']}.mp3"]; d = int(m['vo'] * 1000)
    af.append(f'[{i + 1}:a]aresample=44100,aformat=channel_layouts=stereo,adelay={d}|{d}[v{i}]'); labs.append(f'[v{i}]')
af.append(''.join(labs) + f'amix=inputs={len(labs)}:normalize=0:duration=longest,apad,atrim=0:{total:.3f}[voice]')
af.append('[voice]asplit=2[vo1][vo2]')
af.append('[0:a]aformat=channel_layouts=stereo,volume=0.32[bg]')
af.append('[bg][vo2]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[bgd]')
af.append('[vo1][bgd]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]')
sh(['ffmpeg', '-y', *ain, '-filter_complex', ';'.join(af), '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', '-ar', '44100', 'mix.m4a'])
# ---- captions (ASS, 1080p coordinates) ----
def ts(x): h = int(x // 3600); mi = int(x % 3600 // 60); s = x % 60; return f'{h}:{mi:02}:{s:05.2f}'
ev = []
for m in marks:
    txt = re.sub(r'<break[^>]*/>', ' ', m['say']); txt = re.sub(r'\s+', ' ', txt).strip()
    words = txt.split(); chunks = []; cur = []
    for wd in words:
        cur.append(wd)
        if len(' '.join(cur)) > 44 or wd.endswith(('.', '?', ':')) and len(' '.join(cur)) > 18: chunks.append(' '.join(cur)); cur = []
    if cur: chunks.append(' '.join(cur))
    tot = sum(len(c) for c in chunks); s = m['vo']
    for c in chunks:
        e = s + m['dur'] * len(c) / tot; ev.append(f'Dialogue: 0,{ts(s)},{ts(e)},Cap,,0,0,0,,{c}'); s = e
ass = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter,40,&H00FFFFFF,&H00FFFFFF,&H50101814,&H50101814,1,0,0,0,100,100,0,0,3,14,0,1,110,820,120,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
""" + '\n'.join(ev) + '\n'
open('caps.ass', 'w').write(ass)
out = '/workspace/pi-next/media/safeplate-demo.mp4'
sh(['ffmpeg', '-y', '-i', 'video-silent.mp4', '-i', 'mix.m4a', '-vf', 'ass=caps.ass', '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', '-shortest', out])
json.dump(marks, open('marks.json', 'w'), indent=1)
print('total', round(total, 1), 's ->', out)

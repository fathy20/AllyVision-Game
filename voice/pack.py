"""Trims silence, evens the volume, compresses to MP3 and writes src/voices.js."""
import base64, io, json, sys, wave
import av
import numpy as np

folder, target = sys.argv[1:3]
lines = json.load(open(f"{folder}/lines.json", encoding="utf-8-sig"))
clips, seconds = {}, 0.0
for i, text in enumerate(l["key"] for l in lines):
    with wave.open(f"{folder}/{i}.wav") as w:
        rate, x = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    loud = np.flatnonzero(np.abs(x) > 0.01)
    assert len(loud), f"silent clip: {text}"
    x = x[max(0, loud[0] - rate // 50): loud[-1] + rate // 16]
    x = (x / np.abs(x).max() * 0.92 * 32767).astype(np.int16)
    seconds += len(x) / rate
    buf = io.BytesIO()
    with av.open(buf, "w", format="mp3") as out:
        st = out.add_stream("libmp3lame", rate=rate)
        st.bit_rate, st.layout = 40000, "mono"
        frame = av.AudioFrame.from_ndarray(x[None, :], format="s16", layout="mono")
        frame.sample_rate = rate
        fifo = av.AudioFifo(); fifo.write(frame)
        resample = av.AudioResampler("s16p", "mono", rate)
        while (f := fifo.read(1152, partial=True)) is not None:
            f.pts = None
            for g in resample.resample(f):
                out.mux(st.encode(g))
        out.mux(st.encode(None))
    clips[text] = base64.b64encode(buf.getvalue()).decode()
body = ",\n".join(f"  {json.dumps(t)}: '{b}'" for t, b in clips.items())
open(target, "w", encoding="utf-8", newline="\n").write(f"// Made by voice/make-voice.ps1. MP3 clips by the sentence they say.\nexport const VOICES = {{\n{body},\n}};\n")
print(f"{len(clips)} clips, {seconds:.0f} s, {sum(map(len, clips.values())) / 1024:.0f} KB")

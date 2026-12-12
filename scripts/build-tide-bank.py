"""Build the compact mono bank from the approved field kit. Requires numpy, scipy and ffmpeg.
Pass the kit root containing source/raw and media. Offsets in score.js are seconds.
"""
import sys, subprocess, warnings
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile

warnings.filterwarnings('ignore', category=wavfile.WavFileWarning)
base = Path(sys.argv[1])
src = base / 'source/raw'
rate = 44100
sounds = []

def take(p, sec, fade):
    if p.suffix == '.wav':
        hz, a = wavfile.read(p)
        assert hz == rate
        a = a.astype(float)
        if a.ndim == 2:
            a = a.mean(axis=1)
    else:
        b = subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(p),'-ar',str(rate),'-ac','1','-f','f32le','-'])
        a = np.frombuffer(b, dtype='<f4').astype(float)
    a = sosfilt(butter(2, 49, 'highpass', fs=rate, output='sos'), a)
    a = a / max(abs(a).max(), 1e-8)
    a = a[max(0, np.argmax(abs(a) > .04) - 260):]
    n = int(sec * rate)
    a = a[:n-1100].copy()
    a[:80] *= np.linspace(0, 1, 80)
    k = min(int(rate*fade),len(a))
    a[-k:] *= .5+.5*np.cos(np.linspace(0,np.pi,k))
    sounds.append(np.pad(a, (0,n-len(a))))

for key in 'C2 G2 C3 G3 C4 G4 C5 G5 C6'.split():
    take(src / ('UR1_' + key + '_pp_RR1.wav'), 3, .75)
for key in 'G3 B3 D4 F4 A4 C5 E5 G5'.split():
    take(src / ('KSHarp_' + key + '_mf.wav'), 2, .55)
take(src/'glock_medium_G4.wav', 2, .6)
take(src/'Tamb1-Shake_v1_rr1_Sum.wav', 1, .18)
for key in ['click_002','drop_003','glass_004','pluck_001','select_001']:
    take(src/'Audio'/(key+'.ogg'), .5, .09)
for key,span in zip(['pick','shield','storm','ring','return'],[.5,1,1,.5,1.5]):
    take(base/'media'/(key+'.mp3'),span,.09)
bank = np.concatenate(sounds)
assert len(bank) == 53*rate
subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(rate),'-ac','1','-i','pipe:0','-map_metadata','-1','-codec:a','libmp3lame','-ar','32000','-b:a','48k','site/tide-bank.mp3'],input=(bank*.78).astype('<f4').tobytes(),check=True)

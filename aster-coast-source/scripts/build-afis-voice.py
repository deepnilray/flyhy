#!/usr/bin/env python3
"""Render original simulated radio assets offline with a pinned Piper voice.
This is an optional build-time tool, never imported or loaded by the game.
Requires local Piper 1.9.3, FFmpeg, and the separately obtained model/config.
"""
import argparse, hashlib, json, random, subprocess, tempfile, wave, time, resource
from pathlib import Path
from piper_tts.voice import PiperVoice
from piper_tts.config import SynthesisConfig
PARSER=argparse.ArgumentParser();PARSER.add_argument('--model',required=True,type=Path);PARSER.add_argument('--model-card',required=True,type=Path);PARSER.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'public/assets/afis-voice');args=PARSER.parse_args()
model=args.model;cfg=Path(str(model)+'.json');out=args.output;out.mkdir(parents=True,exist_ok=True)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(model)=='1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7','Pinned voice model does not match'
assert sha(cfg)=='6214603a0dd60e9dcd05502e23ef07fbe3d9af36d3189c8cc3eb129e1a099d6f','Pinned voice configuration does not match'
assert sha(args.model_card)=='0190e1016a03c46c23f8e920f395a83fc82705ed1b49ba1ded185d7d8357dd6a','Pinned voice card does not match'
phrases={'station-airport':'Aster Coast, Helle Information.','station-leknes':'Aster Coast, Leknes Information.', 'weather-clear':'Clear.','weather-overcast':'Overcast.','weather-rain':'Rain.','weather-snow':'Snow.','weather-maritime':'Maritime conditions.','weather-storm':'Storm conditions.','wind-calm':'Wind calm.','wind-display':'Wind details are on screen.','runway-949':'Runway length nine hundred and forty nine metres.','runway-1071':'Runway length one thousand and seventy one metres.','runway-display':'Runway information is on screen.'}
digits=['zero','one','two','three','four','five','six','seven','eight','nine']
for h in range(0,360,10):phrases[f'wind-from-{h}']='Wind approximately from '+' '.join(digits[int(d)] for d in f'{h or 360:03}')+' degrees.'
words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];tens=['','','twenty','thirty','forty','fifty','sixty']
for s in range(1,61):
 w=words[s] if s<20 else tens[s//10]+(' '+words[s%10] if s%10 else '');phrases[f'wind-speed-{s}']=w+(' knot.' if s==1 else ' knots.')
# Approximate local place-name pronunciation without changing the written report.
spoken={'station-airport':'Aster Coast, [[hˈɛlə]] Information.','station-leknes':'Aster Coast, [[lˈɛknɛs]] Information.'}
voice=PiperVoice.load(model,use_cuda=False);settings=SynthesisConfig(length_scale=1.0,sentence_silence=.08,noise_scale=.5,noise_w_scale=.333,normalize_audio=True)
assert voice.session.get_providers()==['CPUExecutionProvider']
manifest=[];t0=time.monotonic();total_duration=0
ff=['ffmpeg','-y','-hide_banner','-loglevel','error','-threads','1','-filter_threads','1','-filter_complex_threads','1']
fx='[0:a]highpass=f=430,lowpass=f=2350,acompressor=threshold=0.085:ratio=5:attack=6:release=100,volume=1.6,asoftclip=type=tanh:threshold=.65[voice];[1:a]highpass=f=480,lowpass=f=2300[noise];[voice][noise]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-17:TP=-2:LRA=6[out]'
def append(p,text,phonemes=None):
 global total_duration
 duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]));total_duration+=duration
 entry={'file':p.name,'text':text,'bytes':p.stat().st_size,'sha256':sha(p),'seconds':round(duration,4)}
 if phonemes:entry['phonemes']=phonemes
 manifest.append(entry)
with tempfile.TemporaryDirectory() as td:
 wav=Path(td)/'voice.wav'
 for i,(k,text) in enumerate(phrases.items()):
  utterance=spoken.get(k,text);p=out/(k+'.mp3')
  with wave.open(str(wav),'wb') as f:voice.synthesize_wav(utterance,f,settings)
  subprocess.run(ff+['-i',str(wav),'-f','lavfi','-i',f'anoisesrc=r=22050:color=white:amplitude=0.018:seed={3900+i}','-filter_complex',fx,'-map','[out]','-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','24k',str(p)],check=True)
  append(p,text,''.join(voice.phonemize(utterance)[0]) if k.startswith('station-') else None)
  if i%20==0:print('Rendered',i+1,'of',len(phrases),flush=True)
# One short controlled squelch at the start/end of an entire radio transmission,
# not at each sentence. Original generated noise, no sourced sound recording.
for k,d,seed in [('squelch-open',.075,39),('squelch-close',.11,40)]:
 p=out/(k+'.mp3');subprocess.run(ff+['-f','lavfi','-i',f'anoisesrc=r=24000:color=white:amplitude=.10:seed={seed}:d={d}','-af',f'highpass=f=450,lowpass=f=2300,afade=t=in:st=0:d=0.009,afade=t=out:st={d-.032}:d=0.032,alimiter=limit=.40','-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','24k',str(p)],check=True);append(p,'Original short radio squelch')
(out/'manifest.json').write_text(json.dumps({'source':'Original game dialogue synthesized offline with pinned Piper Alba Scottish voice, plus original generated radio squelch; no external recording, music or runtime speech service.','model_revision':'cf910fb','model_sha256':sha(model),'config_sha256':sha(cfg),'model_card_sha256':sha(args.model_card),'codec':'MP3 24 kHz mono, 24 kbps, 430–2350 Hz coarse radio EQ, compression, mild noise, peak limited','phrases':manifest},indent=2)+'\n')
(out/'MODEL_CARD.txt').write_bytes(args.model_card.read_bytes())
print(json.dumps({'assets':len(manifest),'bytes':sum(r['bytes'] for r in manifest),'audio_seconds':round(total_duration,3),'generation_seconds':round(time.monotonic()-t0,3),'peak_rss_mib':round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,3)},indent=2),flush=True)

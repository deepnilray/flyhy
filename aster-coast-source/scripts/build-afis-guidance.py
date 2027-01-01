#!/usr/bin/env python3
"""Optional offline build of original route-information additions. Same pinned Scottish model and RF treatment as base AFIS, no model distribution."""
import argparse,hashlib,json,subprocess,tempfile,wave
from pathlib import Path
from piper_tts.voice import PiperVoice
from piper_tts.config import SynthesisConfig
P=argparse.ArgumentParser();P.add_argument('--model',required=True,type=Path);P.add_argument('--model-card',required=True,type=Path);P.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'public/assets/afis-voice');a=P.parse_args();out=a.output
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();assert sha(a.model)=='1f9da809b6da1ef4190bb5dd6cce4f4af803274539e9cf9e0693085150bac3d7';assert sha(Path(str(a.model)+'.json'))=='6214603a0dd60e9dcd05502e23ef07fbe3d9af36d3189c8cc3eb129e1a099d6f';assert sha(a.model_card)=='0190e1016a03c46c23f8e920f395a83fc82705ed1b49ba1ded185d7d8357dd6a'
phrases={'guide-departure':'Departure information. When airborne, check the route and terrain.', 'guide-cruise':'En route. Check the chart and terrain clearance.','guide-approach':'Arrival information. Check the runway axis and approach terrain.', 'guide-bearing':'Route bearing approximately', 'guide-degrees':'degrees true.', 'guide-altitude':'Target checkpoint altitude', 'guide-feet':'feet.', 'guide-level':'Maintain a safe level once clear of terrain.'}
for i,s in enumerate('zero one two three four five six seven eight nine'.split()):phrases['guide-digit-'+str(i)]=s
voice=PiperVoice.load(a.model,use_cuda=False);assert voice.session.get_providers()==['CPUExecutionProvider'];cfg=SynthesisConfig(length_scale=1.0,sentence_silence=.08,noise_scale=.5,noise_w_scale=.333,normalize_audio=True)
fx='[0:a]highpass=f=430,lowpass=f=2350,acompressor=threshold=0.085:ratio=5:attack=6:release=100,volume=1.6,asoftclip=type=tanh:threshold=.65[voice];[1:a]highpass=f=480,lowpass=f=2300[noise];[voice][noise]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-17:TP=-2:LRA=6[out]'
manifest=[]
with tempfile.TemporaryDirectory() as temp:
 for i,(name,text) in enumerate(phrases.items()):
  wav=Path(temp)/'voice.wav';p=out/(name+'.mp3')
  with wave.open(str(wav),'wb') as f:voice.synthesize_wav(text,f,cfg)
  subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-threads','1','-filter_threads','1','-filter_complex_threads','1','-i',str(wav),'-f','lavfi','-i',f'anoisesrc=r=22050:color=white:amplitude=0.018:seed={4190+i}','-filter_complex',fx,'-map','[out]','-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','24k',str(p)],check=True)
  seconds=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)]));manifest.append({'file':p.name,'text':text,'bytes':p.stat().st_size,'sha256':sha(p),'seconds':round(seconds,4)});print(name,seconds,flush=True)
(out/'guidance-manifest.json').write_text(json.dumps({'source':'Original game route information; same local Alba Scottish radio model and processing as manifest.json.','model_sha256':sha(a.model),'phrases':manifest},indent=2)+'\n');print('Generated',len(manifest),sum(x['bytes'] for x in manifest),'bytes')

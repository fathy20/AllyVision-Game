# Records Ally's lines with a Windows voice and packs them into src/voices.js.
# Run from the project folder: pwsh voice/make-voice.ps1   (needs Python with av and numpy)
param([string]$Voice = 'Microsoft Zira Desktop')
Add-Type -AssemblyName System.Speech; [Console]::OutputEncoding = [Text.Encoding]::UTF8
$dir = Join-Path ([IO.Path]::GetTempPath()) 'ally-voice'; New-Item -ItemType Directory -Force $dir | Out-Null
$lines = node voice/lines.mjs --print | ConvertFrom-Json
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice($Voice); $s.Rate = 1
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$i = 0; foreach ($l in $lines) { $s.SetOutputToWaveFile((Join-Path $dir "$i.wav"), $fmt); $s.Speak($l); $i++ }
$s.SetOutputToNull(); $s.Dispose()
node voice/lines.mjs --print | Set-Content -Encoding utf8 (Join-Path $dir 'lines.json')
python voice/pack.py $dir src/voices.js

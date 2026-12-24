# Records every spoken line with the Windows voices and packs them into src/voices.js.
# Run from the project folder: pwsh voice/make-voice.ps1   (needs Python with av and numpy)
Add-Type -AssemblyName System.Speech; [Console]::OutputEncoding = [Text.Encoding]::UTF8
$cast = @{ ally = @('Microsoft Zira Desktop', 1, '+0%'); adam = @('Microsoft David Desktop', 0, '-12%'); salma = @('Microsoft Zira Desktop', 0, '+14%'); colleague = @('Microsoft Mark', 1, '+0%') }
$dir = Join-Path ([IO.Path]::GetTempPath()) 'ally-voice'; Remove-Item (Join-Path $dir '*.wav') -ErrorAction Ignore; New-Item -ItemType Directory -Force $dir | Out-Null
$json = node voice/lines.mjs --print; $lines = $json | ConvertFrom-Json
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$i = 0; foreach ($l in $lines) {
  $v, $rate, $pitch = $cast[$l.who]; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try { $s.SelectVoice($v) } catch { $s.SelectVoice('Microsoft David Desktop') }
  $s.Rate = $rate; $s.SetOutputToWaveFile((Join-Path $dir "$i.wav"), $fmt)
  $s.SpeakSsml("<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><prosody pitch='$pitch'>$([Security.SecurityElement]::Escape($l.say))</prosody></speak>")
  $s.Dispose(); $i++
}
$json | Set-Content -Encoding utf8 (Join-Path $dir 'lines.json')
python voice/pack.py $dir src/voices.js

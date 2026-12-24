# AllyVision: A Day with Adam

A 3D browser game about a blind man's day before and after AllyVision, a headset that turns what a camera sees into touch on the forehead. Text is in English and Egyptian Arabic.

لعبة 3D في المتصفح عن يوم في حياة شخص كفيف، قبل جهاز AllyVision وبعده.

## Play

**[Play in your browser / العب من المتصفح](https://fathy20.github.io/AllyVision-Game/)**

Or download `AllyVision.html` and open it with a double-click. It is one file and works offline. Chrome is recommended.

نزّل `AllyVision.html` وافتحه بدبل كليك. ملف واحد وشغال من غير نت.

| Key | Action | |
| --- | --- | --- |
| W A S D | Move | حركة |
| Mouse or ← → | Look around | لف |
| Space | Tap the cane | دق بالعصاية |
| Q | Ask Ally what is ahead | اسأل آلي |
| V | See what is really there | شوف الحقيقة |
| E (hold) | Put the headset together | ركّب الجهاز |
| Enter | Skip a line | تخطي |
| M | Mute | كتم الصوت |
| Esc | Chapters | الفصول |

On a phone or tablet: left thumb walks, right thumb looks around, and buttons do the rest. Works upright or sideways.

على الموبايل: الإبهام الشمال للمشي، واليمين للف، والباقي بالزراير. شغالة بالطول وبالعرض.

## Chapters

1. Before: the street with a cane only
2. The device: seven parts, putting it on, live vision
3. Way to work
4. At work
5. Game night
6. Before and after

The before/after numbers come from your own run of the game. They are not test results of the device.

## Credits

- People and their movement: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, see `assets/people/LICENSE.txt`
- Surfaces and sky: [Poly Haven](https://polyhaven.com), CC0
- Voices: recorded with the Windows voices

## Change it

```
npm install
npm run dev     # preview at http://localhost:5178
npm run build   # writes AllyVision.html
```

Ally's voice is recorded in `src/voices.js`. After changing what Ally says, run `pwsh voice/make-voice.ps1` on Windows to record it again.

Built with [Three.js](https://threejs.org). SET497 Graduation Project 1, [allyvision.org](https://allyvision.org).

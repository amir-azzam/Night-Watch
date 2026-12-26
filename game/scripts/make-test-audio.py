"""Write a throwaway audio pack (short beeps) to check the audio path.

Usage: make-test-audio.py <output directory>. Never point this at public/audio/.
"""
import json
import math
import struct
import sys
import wave
from pathlib import Path

SFX = ["shot_rifle", "shot_cannon", "shot_bow", "shot_magic", "hit", "zombie_death", "zombie_groan", "player_hurt",
       "levelup", "card_pick", "countdown_tick", "countdown_go", "pickup_xp", "chest_open", "boss_roar", "ui_click"]
MUSIC = ["menu", "run", "boss"]
RATE = 22050
out = Path(sys.argv[1])


def tone(path, hz, seconds):
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes(b"".join(struct.pack("<h", int(3000 * math.sin(2 * math.pi * hz * i / RATE))) for i in range(int(RATE * seconds))))


for i, name in enumerate(SFX):
    tone(out / "sfx" / f"{name}.wav", 200 + 40 * i, 0.08)
for i, name in enumerate(MUSIC):
    tone(out / "music" / f"{name}.wav", 110 * (i + 1), 2)
(out / "manifest.json").write_text(json.dumps({
    "sfx": {name: [f"sfx/{name}.wav"] for name in SFX},
    "music": {name: f"music/{name}.wav" for name in MUSIC},
}))

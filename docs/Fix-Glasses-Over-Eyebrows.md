Some skins draw glasses on the **second skin layer**, also called the hat layer. An adjustment to the player models moves the second-layer eyebrow variants behind the hat plane, to reduce potential overlap with glasses. **This change has not yet been tested in Minecraft.**

## What changed

| Surface | Before | After |
| --- | --- | --- |
| Head face | −4.000 | −4.000 |
| Second-layer eyebrow variants | −4.550 | −4.350 |
| Hat layer | −4.500 | −4.500 |

The eight eyebrow variants (`right_brow5`–`8` and `left_brow5`–`8`) previously sat 0.05 units in front of the hat plane. They now sit 0.15 units behind it and 0.35 units in front of the face. This applies to both wide and slim models, including the overlay for Minecraft 1.21.2 and newer. The hat layer itself has not moved.

## Test in Minecraft

Try a skin with opaque glasses and second-layer eyebrows using the updated pack, matching Minecraft version and required mods. Check from different camera angles, then also try transparent glasses and a skin without glasses. The expected result is that opaque lenses cover the eyebrows where they overlap, while transparent areas may show them. Actual behavior, flickering and compatibility still need in-game verification.

The build checks eyebrow and hat coordinates in the source models, but those checks do not prove how they render in Minecraft.

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import build


def nodes(node, parent_z=0):
    z = parent_z + (node.get('translate') or [0, 0, 0])[2]
    yield node, z
    for child in node.get('submodels') or []:
        if isinstance(child, dict):
            yield from nodes(child, z)


class GlassesLayerTests(unittest.TestCase):
    def test_wide_slim_and_overlay_brows_are_behind_unchanged_hat(self):
        expected = {f'{side}_brow{i}' for side in ('right', 'left') for i in range(5, 9)}
        for directory in ('assets', 'v1_21_2/assets'):
            for filename in ('player.jem', 'player_slim.jem'):
                with self.subTest(directory=directory, filename=filename):
                    path = build.ROOT / directory / 'minecraft/optifine/cem' / filename
                    data = json.loads(path.read_text(encoding='utf8'))
                    head = next(m for m in data['models'] if m.get('id') == 'head')
                    hat = next(m for m in data['models'] if m.get('id') == 'headwear')
                    self.assertEqual(hat['boxes'][0]['coordinates'], [-4.5, 23.5, -4.5, 9, 9, 9])
                    brows = {n['id']: (n, z) for n, z in nodes(head) if n.get('id') in expected}
                    self.assertEqual(set(brows), expected)
                    for node, z in brows.values():
                        self.assertEqual(len(node['boxes']), 1)
                        box = node['boxes'][0]
                        front = z + box['coordinates'][2] - (box.get('sizeAdd', 0) or 0)
                        self.assertAlmostEqual(front, -4.35)
                        self.assertEqual(box['coordinates'][3:], [2, 1, 0.25])
                    build.check_head_layers(path)

    def test_validator_rejects_brow_in_front_and_hat_movement(self):
        path = build.ROOT / 'assets/minecraft/optifine/cem/player.jem'
        original = json.loads(path.read_text(encoding='utf8'))
        with tempfile.TemporaryDirectory() as tmp, patch.object(build, 'ROOT', Path(tmp)):
            target = Path(tmp) / 'player.jem'
            for change in ('brow', 'hat'):
                data = json.loads(json.dumps(original))
                head = next(m for m in data['models'] if m.get('id') == 'head')
                if change == 'brow':
                    brow = next(n for n, _ in nodes(head) if n.get('id') == 'right_brow5')
                    brow['boxes'][0]['coordinates'][2] = -0.15  # restore old -4.55 plane
                else:
                    hat = next(m for m in data['models'] if m.get('id') == 'headwear')
                    hat['boxes'][0]['coordinates'][2] = -4.4
                target.write_text(json.dumps(data), encoding='utf8')
                with self.subTest(change=change), contextlib.redirect_stdout(io.StringIO()) as out:
                    with self.assertRaises(SystemExit):
                        build.check_head_layers(target)
                    self.assertIn('right_brow5' if change == 'brow' else 'hat layer', out.getvalue())


if __name__ == '__main__':
    unittest.main()

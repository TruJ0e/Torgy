#!/usr/bin/env python3
"""Regression tests for generate-latest-json.py (stdlib only)."""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("generate-latest-json.py")
VERSION = "0.6.6-beta"


def write_signed(directory: Path, name: str) -> None:
    (directory / name).write_bytes(b"payload")
    (directory / f"{name}.sig").write_text(f"sig-for-{name}", encoding="ascii")


class GenerateLatestJsonTest(unittest.TestCase):
    def run_script(self, directory: Path) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPT), VERSION, str(directory)],
            capture_output=True,
            text=True,
            check=False,
        )

    def test_darwin_entry_points_at_updater_tarball_not_dmg(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            signed = Path(tmp)
            write_signed(signed, f"TruCalenZer_{VERSION}_x64-setup.exe")
            write_signed(signed, f"TruCalenZer_{VERSION}_aarch64.app.tar.gz")
            # A signed DMG must not be picked up as the updater payload.
            write_signed(signed, f"TruCalenZer_{VERSION}_aarch64.dmg")

            result = self.run_script(signed)

            self.assertEqual(result.returncode, 0, result.stderr)
            doc = json.loads(result.stdout)
            self.assertEqual(doc["version"], VERSION)
            self.assertEqual(
                set(doc["platforms"]), {"windows-x86_64", "darwin-aarch64"}
            )
            darwin = doc["platforms"]["darwin-aarch64"]
            self.assertTrue(
                darwin["url"].endswith(f"TruCalenZer_{VERSION}_aarch64.app.tar.gz")
            )
            self.assertEqual(
                darwin["signature"],
                f"sig-for-TruCalenZer_{VERSION}_aarch64.app.tar.gz",
            )

    def test_missing_macos_updater_artifact_fails_loud(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            signed = Path(tmp)
            write_signed(signed, f"TruCalenZer_{VERSION}_x64-setup.exe")
            write_signed(signed, f"TruCalenZer_{VERSION}_aarch64.dmg")

            result = self.run_script(signed)

            self.assertNotEqual(result.returncode, 0)
            self.assertIn("darwin-aarch64", result.stderr + result.stdout)


if __name__ == "__main__":
    unittest.main()

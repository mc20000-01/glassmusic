"""Keep every workflow action on a supported Node runtime.

GitHub Actions runs each action with the Node version its own ``action.yml``
declares. Node 20 is retired, so a pin below the release that moved an action
to Node 24 logs a deprecation warning on every step and will eventually stop
running. The table below records, per action, the first major that ships a
Node 24 runtime; the test fails if a workflow pins anything older.

Keep it offline: the table is asserted against the workflow files only, so CI
does not depend on the GitHub API.
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = sorted((ROOT / ".github" / "workflows").glob("*.yml"))

# First release of each action that runs on Node 24 or newer, taken from the
# upstream release notes for that major. Actions absent from this table are
# ignored rather than guessed at, so a new action never fails this gate until
# its runtime is known.
NODE24_FIRST_MAJOR = {
    "actions/checkout": 5,
    "actions/setup-node": 7,
    "actions/setup-python": 6,
    "actions/setup-java": 6,
    "actions/upload-artifact": 6,
    "actions/download-artifact": 7,
    "android-actions/setup-android": 4,
    "gradle/actions": 5,
}

# `uses: owner/repo@ref` and `uses: owner/repo/sub/path@ref`. Local composite
# actions (`./path`) and Docker actions (`docker://…`) do not match.
USES = re.compile(
    r"^\s*-?\s*uses:\s*([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)(/[^\s@]+)?@(\S+)\s*$",
    re.MULTILINE,
)
MAJOR_PIN = re.compile(r"v(\d+)(?:\.\d+)*")


def retired_pins(text: str) -> list[str]:
    """Every `uses:` in [text] that is pinned below a Node 24 runtime."""
    problems = []
    for repo, _subpath, ref in USES.findall(text):
        first = NODE24_FIRST_MAJOR.get(repo)
        if first is None:
            continue
        pin = MAJOR_PIN.fullmatch(ref)
        if pin is None:
            problems.append(f"{repo}@{ref} is not a major-version pin")
            continue
        if int(pin.group(1)) < first:
            problems.append(
                f"{repo}@{ref} still runs on a retired Node runtime; "
                f"use @v{first} or newer"
            )
    return problems


def actions_in(text: str) -> list[tuple[str, str]]:
    """(repo, ref) for every remote action reference in [text]."""
    return [(repo, ref) for repo, _subpath, ref in USES.findall(text)]


class WorkflowRuntimeTests(unittest.TestCase):
    def test_workflow_files_are_found(self) -> None:
        self.assertTrue(WORKFLOWS, "no workflow files were discovered")

    def test_every_workflow_pins_a_supported_runtime(self) -> None:
        self.assertTrue(WORKFLOWS)
        for path in WORKFLOWS:
            with self.subTest(workflow=path.name):
                problems = retired_pins(path.read_text(encoding="utf-8"))
                self.assertEqual([], problems, f"{path.name}: " + "; ".join(problems))

    def test_known_actions_are_still_in_use(self) -> None:
        # A blanket rename or a broken scanner would silently pass the check
        # above; this keeps the table honest about what it is guarding.
        seen = {
            repo
            for path in WORKFLOWS
            for repo, _ref in actions_in(path.read_text(encoding="utf-8"))
        }
        self.assertTrue(seen & set(NODE24_FIRST_MAJOR), f"scanner saw no known action: {seen}")

    def test_a_node20_pin_is_rejected(self) -> None:
        text = "      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n"
        problems = retired_pins(text)
        self.assertEqual(1, len(problems))
        self.assertIn("retired Node runtime", problems[0])
        self.assertIn("@v7", problems[0])

    def test_current_pins_pass(self) -> None:
        text = (
            "      - uses: actions/checkout@v7\n"
            "      - uses: actions/setup-python@v7\n"
            "      - uses: android-actions/setup-android@v4\n"
            "      - uses: gradle/actions/setup-gradle@v6\n"
        )
        self.assertEqual([], retired_pins(text))

    def test_floating_refs_on_known_actions_are_rejected(self) -> None:
        self.assertEqual(
            1, len(retired_pins("      - uses: actions/upload-artifact@main\n"))
        )

    def test_unknown_and_local_actions_are_ignored(self) -> None:
        text = (
            "      - uses: ./local/action\n"
            "      - uses: docker://alpine:3\n"
            "      - uses: someone/unknown-action@v1\n"
        )
        self.assertEqual([], retired_pins(text))


if __name__ == "__main__":
    unittest.main()

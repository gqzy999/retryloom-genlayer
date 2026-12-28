"""Run the actual transition functions with a small, deterministic host double."""
import json
from pathlib import Path
import sys
from types import SimpleNamespace as NS
import unittest
from unittest.mock import patch


def public(fn):
    return fn


owner, other, third = ["0x" + x * 40 for x in "abc"]
host = NS(Contract=object, message=NS(sender_address=owner),
          public=NS(write=public, view=public), vm=NS(UserError=ValueError),
          eq_principle=NS(strict_eq=lambda f: f()), nondet=NS())
source = Path(__file__).parent / "contracts/main.py"
scope = {}
with patch.dict(sys.modules, {"genlayer": NS(gl=host, TreeMap=dict)}):
    exec(compile(source.read_text(), str(source), "exec"), scope)


class Rules(unittest.TestCase):
    def setUp(self):
        self.c = scope["Retryloom"]()
        self.c.records = {}
        self.key = owner + "/1"
        host.message.sender_address = owner

    def read(self):
        return json.loads(self.c.inspect_record(self.key))

    def answer(self, fields):
        host.nondet.exec_prompt = lambda prompt: json.dumps(fields)

    def test_replay_recorded_transitions(self):
        """Reuse recorded findings, rerun each signed transition and compare all state."""
        import hashlib
        evidence = json.loads((source.parent.parent / "evidence.json").read_text())
        self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), evidence["source_sha256"])
        self.key = evidence["key"]
        for step in evidence["steps"]:
            host.message.sender_address = step["sender"].lower()
            state = step["state"]
            if step["fn"] == "diagnose":
                self.answer(state["log"][-1]["facts"])
            getattr(self.c, step["fn"])(*step["args"])
            self.assertEqual(self.read(), state)

    def test_malformed_fails_closed(self):
        self.answer({"field": ["YES", "NO"]})
        with self.assertRaises(ValueError):
            scope["classify"]("rule", [], {"field": ["YES", "NO"]})

    def test_normalization(self):
        self.answer({"field": " yes "})
        self.assertEqual(scope["classify"]("rule", [], {"field": ["YES"]}), {"field": "YES"})

    def test_risk_matrix(self):
        for effect, guard, result in [
            ("UNSENT", "UNSAFE", "PERMIT"), ("CONFLICT", "ACTIVE", "HOLD"),
            ("UNKNOWN", "UNSAFE", "HOLD"), ("COMMITTED", "ACTIVE", "STOP"),
            ("UNKNOWN", "ACTIVE", "PERMIT")
        ]:
            self.assertEqual(scope["verdict"](dict(effect=effect, guard=guard)), result)

    def test_single_consumption(self):
        self.c.register(1, "Deduplicate within an hour", other)
        self.answer(dict(effect="UNKNOWN", guard="ACTIVE"))
        trace = "Same key, payload and time window."
        with self.assertRaises(ValueError):
            self.c.diagnose(self.key, 0, trace)
        host.message.sender_address = other
        self.c.diagnose(self.key, 0, trace)
        with self.assertRaises(ValueError):
            self.c.consume(self.key, 0)
        self.c.consume(self.key, 1)
        with self.assertRaises(ValueError):
            self.c.consume(self.key, 2)
        self.assertEqual(self.read()["status"], "SPENT")


if __name__ == "__main__":
    unittest.main()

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
        host.nondet.web = NS(get=lambda url: NS(body=b"POST,no,no,reference"))

    def read(self):
        return json.loads(self.c.inspect_record(self.key))

    def answer(self, fields):
        aliases = {'UNVERIFIED': 'UNCLEAR'}
        raw = {k: aliases.get(v, v) if isinstance(v, str) else v for k, v in fields.items()}
        host.nondet.exec_prompt = lambda prompt: json.dumps(raw)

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

    def test_registry_requires_one_unambiguous_row(self):
        for data in [b"", b"PUT,no,yes", b"POST,no,yes\nPOST,no,no"]:
            host.nondet.web = NS(get=lambda url: NS(body=data))
            with self.assertRaises(ValueError):
                scope["registry_flag"]("POST")

    def test_native_depends_on_registry(self):
        f = dict(effect="UNKNOWN", protection="NATIVE", request="IDENTICAL")
        decide = scope["verdict"]
        self.assertEqual(decide(f, "yes", True), "PERMIT")
        self.assertEqual(decide(f, "no", True), "HOLD")
        self.assertEqual(decide(f, "yes", False), "HOLD")
        self.assertEqual(decide(dict(f, effect="COMMITTED"), "yes", True), "STOP")

    def test_report_suspends_permit(self):
        self.c.register(1, "POST", "Deduplicate within an hour", other)
        self.answer(dict(effect="UNKNOWN", protection="KEY", request="IDENTICAL"))
        trace = "Same key and payload within one minute"
        host.message.sender_address = other
        self.c.diagnose(self.key, 0, trace)
        self.assertEqual(self.read()["status"], "HOLD")
        with self.assertRaises(ValueError):
            self.c.attest(self.key, 1, trace)
        host.message.sender_address = owner
        self.c.attest(self.key, 1, trace)
        host.message.sender_address = other
        self.c.diagnose(self.key, 2, trace)
        self.assertEqual(self.read()["status"], "PERMIT")
        host.message.sender_address = owner
        self.c.attest(self.key, 3, "New proof of successful delivery")
        host.message.sender_address = other
        for rev in [3, 4]:
            with self.assertRaises(ValueError):
                self.c.consume(self.key, rev)

    def test_protection_equivalence(self):
        f = dict(effect="UNKNOWN", request="IDENTICAL", protection="EXPIRED")
        self.assertEqual(scope["canonical"](dict(f, protection="MISSING")), scope["canonical"](f))


if __name__ == "__main__":
    unittest.main()

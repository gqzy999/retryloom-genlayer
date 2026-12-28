# Retryloom

[Open Retryloom](https://gqzy999.github.io/retryloom-genlayer/) · [Intelligent Contract](contracts/main.py) · [Transaction evidence](evidence.json)

A worker lost the response to a write. Retrying could duplicate the job. The endpoint owner knows the replay policy, the worker knows what happened on the wire, and neither gets a button that simply grants permission.

## Decide a retry

1. The owner calls `register(number, policy, operator)` with a separate operator address. Include endpoint, payload constraints, key scope and time window. Share the resulting URL.
2. The operator calls `diagnose(key, revision, trace)`. Describe one write without real identifiers. Add follow-up evidence while on hold, up to six reports. Validators interpret the entire history against the immutable policy.
3. Only that operator can call `consume(key, revision)` once. An integration should wait for finality, check the successful consumption transaction and enforce its own idempotency at the remote endpoint.

| Evidence | Result |
| --- | --- |
| Durable success | STOP |
| Proven never sent | PERMIT |
| Unknown delivery with guaranteed same-key, same-payload protection in window | PERMIT |
| Conflicting reports or unprotected uncertainty | HOLD |

A consumed permit becomes SPENT. After six unresolved observations the record remains on hold. A conventional registry would have to trust a worker or service to interpret ambiguous delivery and the policy exception. GenLayer binds the two findings to the permit transition. It cannot verify the honesty of the reports, measure wall time from prose, or send the external request. Recheck expiry before use. This is an advisory incident record.

## Consensus boundary

Validators independently interpret untrusted text inside `gl.eq_principle.strict_eq`. Each execution normalizes case and field ordering and retries malformed output once. All required semantic labels must agree under the equivalence check. Missing or unsupported labels after retry abort the write. Deterministic code applies the state transition. Models can still make mistakes or follow malicious text. Keep sensitive information off chain.

## Inspect or reproduce

- GenLayer Studionet contract `0xe32a0C119403eD994ea64513DeADc6F373315308`
- Deployment `0x960e2a1eeb209ed7be9fdb06e0c13c99a6e90776ab1092bbbfca9f02aa7b4167`
- Example key `0x003909fb656a29ce1174b58574ca9f8724b3bfe8/1`

Call `inspect_record(key)` for JSON. An unknown key returns an empty object. Deploy the Python file unchanged with no constructor arguments in GenLayer Studio. Follow the positional arguments and signer roles in evidence.json with fresh addresses. Use the lowercase creator address followed by a slash and an unused number from 1 to 9999. Replace nominated addresses too. Read the current `rev` before each update. It starts at zero. The example uses synthetic inputs and real network transactions. Accepted state can change before finality.

Run `python -m unittest -v` with Python 3.11+ for offline checks. These exercise the source with a simulated host and fixed semantic responses. Live agreement is tested separately on Studionet.

## Local application

With Node 22+, npm and Python 3, run `npm ci` then `npm start`. Visit http://127.0.0.1:4270. Read the example without signing. Use an injected EIP-1193 wallet for writes and review network and fees. The client stores a pending transaction hash and record key locally. Reload to resume polling after an interruption. Verify the receipt before resubmitting. The public deployment serves only the static files from the gh-pages branch.

### Recorded run

The timeout first produced HOLD. Additional evidence of identical payload, key and timing changed the finding to PERMIT. The operator consumed it and the record closed as SPENT.

The replay test checks the source digest, injects the recorded semantic findings, runs every method as its recorded sender and compares each intermediate state. It does not independently verify signatures or model output. The vote counts are snapshots from transaction receipts. Use the hashes to inspect the network independently.

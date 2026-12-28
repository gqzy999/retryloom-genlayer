# Retryloom

[Open Retryloom](https://gqzy999.github.io/retryloom-genlayer/) · [Contract](contracts/main.py) · [Evidence](evidence.json) · [Tests](test_rules.py)

Retryloom combines the IANA HTTP method registry with signed service reports and independent operator traces. Validators determine whether delivery succeeded, whether the retry is identical and what protection actually applies. A stale permit cannot survive a new service report.

## Diagnose one write

1. The service desk calls `register(number, method, policy, operator)`. Assign a separate operator. Choose POST, PATCH, PUT or DELETE. State the endpoint, key scope, time limit and conditions for safe replay.
2. Share the record URL. The operator calls `diagnose(key, revision, trace)`. Reports are cumulative. A known durable commit stops the incident. No permit can issue without a service report.
3. The desk calls `attest(key, revision, report)` with the service perspective. A new signed report returns an outstanding permit to HOLD. Reload before each write.
4. The operator diagnoses again. A changed or uncertain request or conflicting reports keep the record on hold. A verified identical retry needs corroborated non-dispatch, active key protection, or explicit native safety and an idempotent IANA flag.
5. Only the operator can call `consume(key, revision)` once. The flag is fetched again. A mismatch prevents consumption. Wait for finality and check real expiry before performing any operation.

### Why distributed interpretation matters

Each lookup uses [IANA's HTTP method registry](https://www.iana.org/assignments/http-methods/methods.csv). Nodes compare the requested row's idempotence flag, ignoring unrelated registry changes. Missing or duplicate rows abort the write. Registry semantics alone cannot tell whether this specific attempt used an identical payload or a live deduplication key. The separate language assessment collapses missing and expired protection into UNSAFE while retaining native and key-based protection separately.

The contract records authorization only. It cannot call your endpoint, verify server ownership, measure elapsed time from reports or prove that a log is true. Six traces and five desk reports are allowed. Exhaustion or nonparticipation can leave the incident on hold. A safety-critical client must independently check the endpoint before acting.

## Recorded run

POST returned an IANA idempotence flag of no. The timeout alone produced HOLD. A separate service report and the operator's matching key, payload and time-window statement established a protected retry. The operator consumed the permit and the incident ended SPENT.

- Studionet contract `0x66BA563B863D479D9794566DA98Cf573011eA2E9`
- Deployment `0xbf5a65a25e47ed62a58cb343f45d50897a9f94bd75ca2a5d7fbae824807840c8`
- Record `0x6ff76fe94353bc59d40d09983447cc3ab1403516/1`
- [Previous deployment and evidence](https://github.com/gqzy999/retryloom-genlayer/tree/59e244b27ce1aea3bc06fa6008d75e9ea540162e)

This is a fresh deployment. Old keys remain on the previous address. No records were migrated. All examples use synthetic evidence and actual Studionet transactions.

## Verify or integrate

Deploy the Python source without constructor arguments in GenLayer Studio. Choose an unused number from 1 to 9999. Keys are the lowercase creator address, slash and number. Read `inspect_record(key)` for JSON. A missing record returns an empty object. Read `rev` before every update. It starts at zero. To replay, follow the method order and roles in evidence.json, substituting your own wallets and key.

Run `python -m unittest -v` with Python 3.11+. Offline tests use a host double. The replay checks the source digest and recomputes each transition from the recorded findings. It does not reproduce model inference or verify signatures. Use the transaction hashes to check the network independently. Vote counts are receipt snapshots. Accepted state may change before finality.

Each node normalizes a closed vocabulary to business effects before `gl.eq_principle.strict_eq`. Different raw labels can agree when the resulting effects match. Incomplete outputs retry once and then fail closed. This cannot guarantee correct interpretation. Avoid private data and adversarial prompts.

## Run the client

With Node 22+, npm and Python 3, run `npm ci` and `npm start`. Open http://127.0.0.1:4270. Read without signing or connect an injected EIP-1193 wallet to write. Check the network and fees. The browser saves the pending hash and record key for receipt recovery after a reload. Refresh before retrying stale transactions. Only the static client is published on gh-pages.

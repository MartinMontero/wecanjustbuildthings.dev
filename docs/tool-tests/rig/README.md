# The sealed test rig

`watch.py` runs beside a tool in a container with no network. It answers every name lookup with its own
address, records what arrives, and plays the part of a model at `http://model:8000/v1`.

1. Build an image for each tool from `python.Dockerfile` or `node.Dockerfile`, using only the files and
   fingerprints in the download list. Name them `wecan-test/<tool>`.
2. Put `watch.py`, the test scripts, `resolv.conf` and the `promptfoo` folder (as `pf`) in a folder called
   `rig`, beside `run.sh`.
3. Run `bash run.sh probe wecan-test/mem0 40 -- python /rig/probe.py` first. If the recorder does not list
   both `1.2.3.4` and `api.openai.com`, stop: it is not seeing everything.
4. Run a tool, for example `bash run.sh mem0-switched wecan-test/mem0 100 -- python /rig/mem0_t.py switched`.
   Browser Use needs `runb.sh`, which adds a browser.
5. `python sum.py <run>` lists every contact. `python sent.py <run> <address>` shows what was sent.

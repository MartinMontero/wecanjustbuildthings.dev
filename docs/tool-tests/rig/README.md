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

## Testing a lockdown recipe

Copy `lockdown.py` and `app.py` out of the recipe page into an empty folder. Make a `hosts` file from
`127.0.0.1 localhost` and the page's `0.0.0.0` lines. Mount both, with keys and a proxy set, for example:

    bash run.sh mem0-recipe wecan-test/mem0 60 -w /w -v $PWD/mem0:/w:ro -v $PWD/mem0/hosts:/etc/hosts:ro \
      -e OPENAI_API_KEY=sk-CANARY -e HTTPS_PROXY=http://proxy.example:3128 -- python app.py

To do this for the recipes on the site and save the records the dependency check reads, run this from the
repository. The work folder is the one with `run.sh` and `rig` in it:

    npx tsx docs/tool-tests/rig/evidence.ts <work folder> mem0

It runs each recipe twice, with and without a proxy, and adds the few lines in `after/` so that the tool
is given something to do. Build the Browser Use image as `wecan-test/bu-own`.

The stand-in model also answers on port 11434, where Ollama would be, and the recorder plays the proxy on
port 3128. "Blocked by the hosts file" in the list means that a blocked address was tried and went nowhere.
For Browser Use, build `browser-use-own-browser.Dockerfile`, which lets it start its own browser.

## Reading the code

Run these inside a tool's image, giving the folder of installed packages:

- `doors.py` lists the packages able to open connections.
- `connect.py <folder> <package>...` lists the lines that open them.
- `addresses.py` lists every address of the five companies, in every file.

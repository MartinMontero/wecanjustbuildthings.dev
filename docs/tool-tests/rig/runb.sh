# like run.sh, with the browser sharing the tool's sealed network. runb.sh <name> [docker args --] cmd...
N=$1; shift; export MSYS_NO_PATHCONV=1
( for i in $(seq 60); do docker exec wt-$N true 2>/dev/null && break; sleep .2; done; docker run -d --rm --name wt-$N-browser --network container:wt-$N --shm-size 512m --entrypoint /headless-shell/headless-shell chromedp/headless-shell@sha256:7b6ac0a9d719d06dee479f6d97460cee0cb7432194dd544724ea29f375486972 --no-sandbox --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --ignore-certificate-errors about:blank >/dev/null 2>log/$N-browser.txt ) &
bash run.sh $N wecan-test/browser-use 90 "$@"; docker logs wt-$N-browser 2>&1 | tail -3; docker rm -f wt-$N-browser >/dev/null 2>&1

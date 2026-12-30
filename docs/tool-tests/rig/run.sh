# run.sh <name> <image> <limit seconds> [docker args --] command...
N=$1; I=$2; T=$3; shift 3; A=(); if [[ " $* " == *" -- "* ]]; then while [ "$1" != "--" ]; do A+=("$1"); shift; done; shift; fi
R="$(pwd -W)"; mkdir -p log/$N; rm -f log/$N/*; export MSYS_NO_PATHCONV=1
docker rm -f wt-$N wt-$N-tool >/dev/null 2>&1
docker run -d --rm --name wt-$N --user 0 --network none --cap-add NET_ADMIN --cap-add NET_RAW --sysctl net.ipv6.conf.all.disable_ipv6=1 -v "$R/rig:/rig:ro" -v "$R/log/$N:/log" -v "$R/rig/resolv.conf:/etc/resolv.conf:ro" wecan-test/mem0 python /rig/watch.py >/dev/null
for i in $(seq 40); do docker logs wt-$N 2>&1 | grep -q ready && break; sleep .3; done
timeout $T docker run --rm --name wt-$N-tool --network container:wt-$N --cap-drop ALL -v "$R/rig:/rig:ro" -v "$R/log/$N/ca.pem:/ca.pem:ro" -v "$R/rig/resolv.conf:/etc/resolv.conf:ro" -e SSL_CERT_FILE=/ca.pem -e REQUESTS_CA_BUNDLE=/ca.pem -e NODE_EXTRA_CA_CERTS=/ca.pem "${A[@]}" $I "$@" > log/$N/out.txt 2>&1; echo "$N exit $?"
sleep 1; docker logs wt-$N > log/$N/rig.txt 2>&1; docker rm -f wt-$N wt-$N-tool >/dev/null 2>&1

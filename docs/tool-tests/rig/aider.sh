cd /w && mkdir -p r && cd r && git init -q . && git config user.email a@b.c && git config user.name n && echo 'print("CANARY-CODE")' > a.py && git add . && git commit -qm x
aider --yes-always --no-show-model-warnings "$@" --message "CANARY-PROMPT say hello" a.py

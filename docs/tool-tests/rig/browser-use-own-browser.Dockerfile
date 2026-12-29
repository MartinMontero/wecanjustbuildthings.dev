FROM chromedp/headless-shell@sha256:7b6ac0a9d719d06dee479f6d97460cee0cb7432194dd544724ea29f375486972
COPY --from=wecan-test/browser-use /usr/local /usr/local
RUN ldconfig; useradd -m u && mkdir -p /w && chown u /w
USER u
WORKDIR /w
ENTRYPOINT []

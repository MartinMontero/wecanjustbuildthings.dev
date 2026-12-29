FROM python:3.12-slim-bookworm@sha256:139b4d7d7a59d354cc889099e972f4b3e1652b71ee03209024e74c76660d8ac7
RUN useradd -m u && mkdir /w && chown u /w
COPY req.txt /req.txt
RUN pip install --no-cache-dir --disable-pip-version-check --no-deps --require-hashes --only-binary :all: -r /req.txt
USER u
WORKDIR /w

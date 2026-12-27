"""Fill missing Chinese card descriptions locally during the AGX Pages build."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys

# Xenova's quantized Helsinki-NLP/opus-mt-en-zh. Fetch model files only, never game content.
MODEL = "https://huggingface.co/Xenova/opus-mt-en-zh/resolve/046f55aec303cdee3e0318604406d4df20f1e8ea/"
FILES = {
    "source.spm": "5775ddc9e3ff2fae91554da56468ad35ff56edaba870fea74447bc7234bfdaa8",
    "vocab.json": "22c957348eed495ee925afc40a36da3e387c8a34a734c8486967c2dca271613e",
    "onnx/encoder_model_quantized.onnx": "d3b7912bf6a9bd27e4c074c2df91d4ff3d5b4bc5f7f6c8d7cc9c805c98fbafee",
    "onnx/decoder_model_quantized.onnx": "2c66a3981099b40edbb3a0d65e015d05964d42fecb9780f8422776eff5939112",
}


def translator(directory):
    """Return a bounded English to simplified Chinese translator for short pitches."""
    import numpy as np
    import onnxruntime as ort
    import sentencepiece as sp

    directory.mkdir(parents=True, exist_ok=True)
    for name, digest in FILES.items():
        path = directory / Path(name).name
        if not path.exists():
            subprocess.run(["curl", "-fsSL", "--retry", "2", "--max-time", "100", MODEL + name,
                            "-o", str(path)], check=True)
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"invalid translation model file {name}")
    vocab = json.loads((directory / "vocab.json").read_bytes())
    tokens = {v: k for k, v in vocab.items()}
    tokenizer = sp.SentencePieceProcessor(model_file=str(directory / "source.spm"))
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    encoder, decoder = (ort.InferenceSession(str(directory / f"{kind}_model_quantized.onnx"), options,
                                             providers=["CPUExecutionProvider"]) for kind in ("encoder", "decoder"))

    def translate(text):
        pieces = tokenizer.encode(text[:400], out_type=str)
        ids = [vocab[">>cmn_Hans<<"], *(vocab.get(piece, 1) for piece in pieces[:160]), 0]
        mask = np.ones((1, len(ids)), dtype=np.int64)
        hidden = encoder.run(None, {"input_ids": np.array([ids], dtype=np.int64), "attention_mask": mask})[0]
        result = [vocab["<pad>"]]
        for _ in range(88):
            logits = decoder.run(["logits"], {"encoder_attention_mask": mask, "encoder_hidden_states": hidden,
                                  "input_ids": np.array([result], dtype=np.int64)})[0]
            token = int(logits[0, -1].argmax())
            if token == 0:
                break
            result.append(token)
        else:
            return ""
        value = "".join(tokens[i] for i in result[1:]).replace("▁", " ").strip()
        if "<" in value or re.search(r"(.{2,})\1\1", value) or not re.search("[一-鿿]", value):
            return ""
        value = re.sub(r"(?<=[一-鿿]) +(?=[一-鿿])", "", value)
        return value.translate(str.maketrans({",": "，", "?": "？", "!": "！"})).removesuffix(".").rstrip()

    return translate


def enrich(catalog, directory):
    """Keep author-supplied Chinese intact. Mark generated translations in the catalog."""
    translate = None
    for card in catalog["games"]:
        pitch = card.get("pitch") or {}
        if not card.get("playable") or (pitch.get("zh-CN") or "").strip() or not pitch.get("en"):
            continue
        translate = translate or translator(directory)
        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z])", pitch["en"].strip())[:3]
        sentences = [translate(part) for part in parts]
        if all(sentences):
            pitch["zh-CN"] = "".join(s if s.endswith(("。", "！", "？")) else s + "。" for s in sentences)
            card["pitchSourceZh"] = "opus-mt-en-zh"


if __name__ == "__main__":
    target = Path(sys.argv[1])
    data = json.loads(target.read_bytes())
    enrich(data, Path(sys.argv[2]))
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False))
    tmp.replace(target)

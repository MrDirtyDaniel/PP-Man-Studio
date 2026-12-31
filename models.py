import sys
from pathlib import Path
from huggingface_hub import snapshot_download

lm = sys.argv[1]
base = Path("checkpoints")
folders = ["acestep-v15-turbo", "vae", "Qwen3-Embedding-0.6B"]
planner = "acestep-5Hz-lm-" + lm
if lm == "1.7B":
    folders.append(planner)
snapshot_download("ACE-Step/Ace-Step1.5", revision="19671f406d603126926c1b7e2adc169acbcade22",
                  local_dir=base, allow_patterns=["config.json"] + [f+"/*" for f in folders])
revisions = {"0.6B":"148d8ea0225bdab342ee1ae3a354275ccd60ca80",
             "4B":"0a3ec94b557aea7d508da38b31cfe7341f6ff737"}
if lm in revisions:
    snapshot_download("ACE-Step/"+planner, revision=revisions[lm], local_dir=base/planner)
    folders.append(planner)
for folder in folders:
    if not any((base/folder).glob("*.safetensors")):
        raise RuntimeError("Missing weights: "+folder)
ui = Path('acestep/acestep_v15_pipeline.py')
data=ui.read_bytes().replace(b'inbrowser=True,', b'inbrowser=False,')
ui.write_bytes(data.replace(b'inbrowser=False,',b'inbrowser=os.getenv("ACE_OPEN_BROWSER") == "1",'))

from branding import gradio
gradio(Path.cwd())

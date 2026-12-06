"""Compare independently rendered RGB frames before combining them at their native size."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

from inventory import PACKAGE


def compare(row, scratch):
    rank = row["rank"]
    images = [Image.open(scratch / f"{rank:02d}.{side}.png").convert("RGB") for side in ("before","after")]
    before, after = [np.asarray(im).astype(np.int16) for im in images]
    if before.shape != after.shape:
        raise ValueError("Different render sizes")
    delta = np.abs(before - after)
    count = int(delta.any(axis=2).sum())
    width,height = images[0].size
    pair = Image.new("RGB",(2*width,height))
    for i,im in enumerate(images):
        pair.paste(im,(width*i,0))
    target = PACKAGE / "verification" / f"{rank:02d}.webp"
    pair.save(target,lossless=True,method=6)
    with Image.open(target) as readback:
        if readback.convert("RGB").tobytes() != pair.tobytes():
            raise ValueError("The evidence changed during encoding")
    hashes = [hashlib.sha256(im.tobytes()).hexdigest() for im in images]
    return dict(rank=rank, pair=target.name, width=width,height=height,
                differingPixels=count, maxChannelDelta=int(delta.max()), meanChannelDelta=float(delta.mean()),
                beforeRgbSha256=hashes[0],afterRgbSha256=hashes[1])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scratch",type=Path)
    args = parser.parse_args()
    rows = json.loads((PACKAGE/"verification/sizes.json").read_bytes())
    result = [compare(row,args.scratch) for row in rows]
    (PACKAGE/"verification/pixels.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")

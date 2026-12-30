"""Render the JS film timeline with the game's GLSL on an EGL OpenGL device.

Requires ffmpeg, moderngl, glcontext, NumPy and Pillow. After running frames.mjs,
run python3 tools/render.py --out build/film.mp4 --stills 0,240,550
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import time

import moderngl as gl
import numpy as np
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
FIELD_BYTES = 128 * 128 * 4


def desktop(shader):
    # In desktop GLSL noise2 is a built-in with a different return type.
    shader = re.sub(r"^#version 300 es", "#version 330 core", shader)
    shader = re.sub(r"(?m)^precision\s+\w+\s+\w+;", "", shader)
    return re.sub(r"\bnoise2\b", "veilNoise", shader)


def texture(ctx, size, data=None, repeat=False):
    tex = ctx.texture(size, 4, data, dtype="f1")
    tex.repeat_x = tex.repeat_y = repeat
    tex.filter = gl.LINEAR, gl.LINEAR
    return tex


def target(ctx, size, depth=False):
    return ctx.framebuffer([texture(ctx, size)],
                           ctx.depth_renderbuffer(size) if depth else None)


def make_pass(ctx, shaders, vs, fs, mesh=None):
    def source(key):
        return desktop(shaders["common"] + shaders[key])

    program = ctx.program(vertex_shader=source(vs), fragment_shader=source(fs))
    mode, count = gl.TRIANGLES, 3
    if mesh is None:
        vao = ctx.vertex_array(program, [])
    else:
        verts, indices = mesh
        vbo = ctx.buffer(np.asarray(verts, dtype="f4").tobytes())
        # The driver optimizes unused attributes out of several programs.
        layout = (vbo, "3f 3f", "pos", "info") if "info" in program else (vbo, "3f 12x", "pos")
        ibo = None
        if indices is not None:
            ibo = ctx.buffer(np.asarray(indices, dtype="u4").tobytes())
            count = len(indices)
        else:
            mode, count = gl.POINTS, len(verts) // 6
        vao = ctx.vertex_array(program, [layout], index_buffer=ibo, index_element_size=4)

    def draw(world):
        for key, value in world.items():
            if key not in program:
                continue
            uniform = program[key]
            if key in ("targets","school","course"):
                uniform.write(np.asarray(value, dtype="f4").ravel()[:(2 if key=="course" else 4) * uniform.array_length].tobytes())
            else:
                uniform.value = tuple(value) if isinstance(value, list) else value
        vao.render(mode, vertices=count)

    return draw


def renderer(ctx, size, config):
    shaders, meshes = config["shaders"], config["meshes"]
    passes = {name: make_pass(ctx, shaders, "quad", name)
              for name in ("sky", "grade", "blur")}
    for name, key in [("rays","ray"), ("crown","crown"), ("landscape", "mountain"), ("water", "water"),
                      ("crystals", "crystal"), ("silk", "veil"), ("halo", "halo"),
                      ("sparkle", "dust"), ("seeds", "seed"), ("bridges", "bridge")]:
        passes[name] = make_pass(ctx, shaders, key + "V", key + "F", meshes[name])

    field = texture(ctx, (128, 128))
    noise = texture(ctx, (256, 256), bytes(config["noise"]), True)
    tile_path = ROOT / "caustics.webp"
    if tile_path.exists():
        # WebGL uploads image rows in file order (UNPACK_FLIP_Y_WEBGL is false).
        image = Image.open(tile_path).convert("RGBA")
        tile = texture(ctx, image.size, image.tobytes(), True)
        tile.build_mipmaps()
        tile.filter = gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR
    else:
        print("Caustic tile absent, using the game's analytic fallback", flush=True)
        tile = texture(ctx, (1, 1), bytes(4), True)

    background = target(ctx, size)
    base, output = target(ctx, size, True), target(ctx, size)
    h, v, x, y = [target(ctx, tuple(max(1, d // scale) for d in size)) for scale in (3, 3, 9, 9)]
    defaults = dict(res=size, field=0, noiseMap=1, tile=2, baked=float(tile_path.exists()),
                    pic=3, glow=4, haze=5, backdrop=6, visible=1., ending=0., brightness=1.,
                    links=(0., 0., 0.), cursor=(0., 0., 0., 0.))
    ctx.disable(gl.CULL_FACE)
    ctx.enable(gl.PROGRAM_POINT_SIZE)
    ctx.depth_func = "<"
    ctx.blend_func = gl.ONE, gl.ONE

    def render(frame, data):
        world = {**defaults, **frame}
        field.write(data)
        field.use(0)
        noise.use(1)
        tile.use(2)
        ctx.disable(gl.DEPTH_TEST | gl.BLEND)
        base.use()
        base.depth_mask = True
        base.clear()
        passes["sky"](world)
        ctx.enable(gl.DEPTH_TEST)
        for name in ("landscape", "water"):
            passes[name](world)
        ctx.copy_framebuffer(background,base)
        base.use()
        background.color_attachments[0].use(6)
        passes["crystals"](world)
        ctx.enable(gl.BLEND)
        base.depth_mask = False
        for name in ("silk", "crown", "halo", "sparkle"):
            passes[name](world)
        ctx.blend_func = gl.ONE, gl.ONE_MINUS_SRC_ALPHA
        passes["rays"](world)
        ctx.blend_func = gl.ONE, gl.ONE
        if world["visible"] > 0:
            passes["seeds"](world)
        if max(world["links"]) > 0:
            passes["bridges"](world)
        ctx.disable(gl.DEPTH_TEST | gl.BLEND)
        for src, dst, dx, dy in [(base, h, 1, 0), (h, v, 0, 1), (v, x, 1.6, 0), (x, y, 0, 1.6)]:
            dst.use()
            src.color_attachments[0].use(3)
            passes["blur"]({**world, "axis": (dx / dst.width, dy / dst.height)})
        output.use()
        for unit, src in enumerate((base, v, y), 3):
            src.color_attachments[0].use(unit)
        passes["grade"](world)
        return output.read(components=4)

    return render


def end_title(size):
    width, height = size
    card = Image.new('RGBA', size)
    draw = ImageDraw.Draw(card)
    def label(words, filename, top, scale, gap):
        files = list(Path('/usr/share/fonts').rglob(filename))
        if not files:
            files = list(Path('/usr/share/fonts').rglob('*Regular.ttf'))
        font = ImageFont.truetype(str(files[0]), int(scale*width)) if files else ImageFont.load_default()
        x = .07*width
        for c in words:
            draw.text((x,top*height),c,font=font,fill=(222,243,255,255))
            x += draw.textlength(c,font=font)+width*gap
    label('LUMEN VEIL','DejaVuSerif.ttf',.41,.046,.003)
    label('N T V R L I    W O R L D','DejaVuSans.ttf',.543,.010,.001)
    mask = Image.fromarray(np.tile((np.clip(1.-np.arange(width)/(width*.64),0.,1.)**.68*215).astype('u1'),(height,1)))
    shade = Image.new('RGBA',size,(1,7,19,255))
    shade.putalpha(mask)
    return Image.alpha_composite(shade,card)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--width", type=int, default=1920)
    parser.add_argument("--height", type=int, default=1080)
    parser.add_argument("--fps", type=int, default=24)
    parser.add_argument("--frames", type=int, help="Limit to the first N frames")
    parser.add_argument("--stills", default="", help="Zero-based frame numbers separated by commas")
    parser.add_argument("--out", type=Path, default=BUILD / "film.mp4")
    parser.add_argument("--nvenc", action="store_true", help="Use hardware H.264 instead of libx264")
    args = parser.parse_args()
    size = args.width, args.height
    if any(n <= 0 or n % 2 for n in size) or args.fps < 1:
        parser.error("Use positive even dimensions and a positive frame rate")
    stills = {int(i) for i in args.stills.split(",") if i.strip()}
    frames = json.loads((BUILD / "frames.json").read_bytes())[:args.frames]
    fields = BUILD / "fields.bin"
    if not frames or fields.stat().st_size < len(frames) * FIELD_BYTES:
        parser.error("Missing frame or field data. Run frames.mjs first.")
    ctx = gl.create_standalone_context(require=330, backend="egl")
    print("OpenGL", ctx.info["GL_RENDERER"], ctx.info["GL_VERSION"], flush=True)
    render = renderer(ctx, size, json.loads((BUILD / "config.json").read_bytes()))
    codec = (["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "15", "-b:v", "0"]
             if args.nvenc else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"])
    args.out.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo",
           "-pix_fmt", "rgba", "-s", f"{args.width}x{args.height}", "-r", str(args.fps),
           "-i", "pipe:0", "-i", str(ROOT / "score.m4a"), "-c:a", "copy", "-shortest", "-vf", "vflip,scale=in_range=full:out_range=tv:out_color_matrix=bt709",
           *codec, "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_trc", "bt709",
           "-color_primaries", "bt709", "-movflags", "+faststart", str(args.out)]
    title = end_title(size)
    start = time.monotonic()
    with fields.open("rb") as src, subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        for i, frame in enumerate(frames):
            pixels = render(frame, src.read(FIELD_BYTES))
            t = i/args.fps
            if t >= 64:
                alpha = min(1., (t-64)/1.6, (72-t)/2.4)
                img = Image.frombytes('RGBA',size,pixels,'raw','RGBA',0,-1)
                logo = title.copy()
                logo.putalpha(title.getchannel('A').point(lambda v: v*alpha))
                pixels = Image.alpha_composite(img,logo).transpose(Image.Transpose.FLIP_TOP_BOTTOM).tobytes()
            encoder.stdin.write(pixels)
            if i in stills:
                image = Image.frombytes("RGBA", size, pixels, "raw", "RGBA", 0, -1)
                image.convert("RGB").save(args.out.with_name(f"{args.out.stem}-{i:04d}.png"))
            if i == 0 or (i + 1) % 120 == 0 or i + 1 == len(frames):
                rate = (i + 1) / (time.monotonic() - start)
                print(f"{i+1}/{len(frames)} frames at {rate:.1f} fps", flush=True)
    if encoder.returncode:
        raise SystemExit(f"ffmpeg exited with status {encoder.returncode}")


if __name__ == "__main__":
    main()

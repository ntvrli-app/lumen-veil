"""Run python3 tools/bake.py with NumPy and Pillow. Outputs go to the current directory.

The tile stores irradiance E as E/(E+2.75). Read the red channel as linear
data with repeat wrapping. An undeformed surface would be 1/3.75 throughout.
"""
import numpy as np
from PIL import Image

SIZE = 512
SAMPLES = 8  # Per axis. Only one subpixel pass is resident at once.
DEPTH = 360.0  # In texels, as are surface displacement and height.
ETA = 1.0 / 1.333


def surface(kx, kz):
    """Shape real noise into four periodic wave bands with controlled RMS slopes."""
    rng = np.random.default_rng(24603)
    freq = np.hypot(kx, kz) * (SIZE / (2 * np.pi))
    height = np.zeros(freq.shape, dtype=np.complex128)
    for center, width, slope in [(4.5, 1.2, .20), (7.4, 1.9, .09),
                                 (16, 3.8, .0225), (31, 6, .005)]:
        band = np.fft.rfft2(rng.standard_normal((SIZE, SIZE)))
        band *= np.exp(-.5 * ((freq - center) / width) ** 2)
        band[(freq == 0) | (freq >= SIZE / 2)] = 0
        power = sum(np.mean(np.fft.irfft2(1j * k * band) ** 2) for k in (kx, kz))
        height += band * (slope / np.sqrt(.5 * power))
    return height


def splat(light, x, z):
    """Deposit unit flux on the four surrounding texels, including across seams."""
    ix, iz = np.floor(x), np.floor(z)
    fx, fz = x - ix, z - iz
    ix, iz = ix.astype(np.int32) % SIZE, iz.astype(np.int32) % SIZE
    for row, wz in [(iz, 1 - fz), ((iz + 1) % SIZE, fz)]:
        for col, wx in [(ix, 1 - fx), ((ix + 1) % SIZE, fx)]:
            bins = (row * SIZE + col).ravel()
            light += np.bincount(bins, (wx * wz).ravel(), minlength=light.size)


def bake():
    kx = 2 * np.pi * np.fft.rfftfreq(SIZE)[None, :]
    kz = 2 * np.pi * np.fft.fftfreq(SIZE)[:, None]
    spectrum = surface(kx, kz)
    light = np.zeros(SIZE * SIZE)
    z, x = np.ogrid[:SIZE, :SIZE]
    offsets = (np.arange(SAMPLES) + .5) / SAMPLES - .5
    for dz in offsets:
        for dx in offsets:
            # Fourier shifts sample the same smooth interface at every subpixel.
            h = spectrum * np.exp(1j * (kx * dx + kz * dz))
            hx = np.fft.irfft2(1j * kx * h)
            hz = np.fft.irfft2(1j * kz * h)
            # Snell refraction of vertical rays, projected onto the receiver plane.
            ci = 1 / np.sqrt(1 + hx * hx + hz * hz)
            ct = np.sqrt(1 - ETA * ETA * (1 - ci * ci))
            bend = ci * (ct - ETA * ci)
            reach = (DEPTH + np.fft.irfft2(h)) * bend / (ETA + bend)
            splat(light, x + dx + reach * hx, z + dz + reach * hz)

    energy = light.reshape(SIZE, SIZE) / SAMPLES ** 2
    if not np.isclose(energy.mean(), 1) or energy.min() < 0:
        raise ValueError("Flux conservation failed")
    return energy


def encode(energy):
    return Image.fromarray(np.rint(255 * energy / (energy + 2.75)).astype(np.uint8))


if __name__ == "__main__":
    flux = bake()
    tile = encode(flux)
    tile.save("caustics.png")
    # Filter before the nonlinear shoulder so fine, bright folds survive minification.
    small = flux.reshape(SIZE // 2, 2, SIZE // 2, 2).mean(axis=(1, 3))
    encode(small).save("caustics.webp", quality=90, method=6)
    print("8-bit tile percentiles (1, 50, 90, 99, 100)",
          np.percentile(np.array(tile), [1, 50, 90, 99, 100]))

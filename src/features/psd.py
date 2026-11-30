import numpy as np
from scipy.signal import welch

FS = 100.0
BAND = (0.5, 30.0)


def band_bins(nperseg, fs=FS, band=BAND):
    freqs = np.fft.rfftfreq(nperseg, 1.0 / fs)
    keep = (freqs >= band[0]) & (freqs <= band[1])
    return freqs[keep], np.flatnonzero(keep)


def log_psd(X, nperseg=512, relative=True, fs=FS, band=BAND):
    freqs, idx = band_bins(nperseg, fs, band)
    _, p = welch(X, fs=fs, nperseg=nperseg, noverlap=nperseg // 2, window="hann", detrend=False, axis=-1)
    lp = np.log(p[..., idx] + 1e-12)
    if relative:
        lp = lp - lp.mean(axis=-1, keepdims=True)
    return lp.reshape(len(X), -1).astype(np.float32), freqs

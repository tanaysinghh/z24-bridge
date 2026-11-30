import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from src.features.psd import band_bins


class LogPSD(nn.Module):
    def __init__(self, nperseg=512, fs=100.0, band=(0.5, 30.0)):
        super().__init__()
        _, idx = band_bins(nperseg, fs, band)
        n = np.arange(nperseg)
        window = np.hanning(nperseg + 1)[:-1]
        angle = 2 * np.pi * np.outer(idx, n) / nperseg
        basis = np.concatenate([np.cos(angle) * window, -np.sin(angle) * window]).astype(np.float32)
        self.register_buffer("basis", torch.from_numpy(basis)[:, None, :])
        self.n_bins = len(idx)
        self.nperseg = nperseg

    def forward(self, x):
        n, c, t = x.shape
        frames = F.conv1d(x.float().reshape(n * c, 1, t), self.basis, stride=self.nperseg // 2)
        re, im = frames[:, : self.n_bins], frames[:, self.n_bins :]
        power = (re * re + im * im).mean(dim=-1)
        lp = torch.log(power + 1e-12)
        lp = lp - lp.mean(dim=-1, keepdim=True)
        return lp.reshape(n, c * self.n_bins)


class SpectralFusion(nn.Module):
    def __init__(self, backbone, in_channels, num_classes, nperseg=512, hidden=128, dropout=0.2):
        super().__init__()
        feat_dim = backbone.head.in_features
        backbone.head = nn.Identity()
        self.backbone = backbone
        self.psd = LogPSD(nperseg)
        psd_dim = in_channels * self.psd.n_bins
        self.psd_net = nn.Sequential(nn.LayerNorm(psd_dim), nn.Linear(psd_dim, hidden), nn.GELU(), nn.Dropout(dropout))
        self.head = nn.Linear(feat_dim + hidden, num_classes)

    def forward(self, x):
        h = self.backbone(x)
        with torch.autocast(device_type=x.device.type, enabled=False):
            s = self.psd_net(self.psd(x))
        return self.head(torch.cat([h.float(), s], dim=1))

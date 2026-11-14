## WaveNet screening (seed 42, 50 epochs)

| Run | Change | Train window | Val window | Val recording | Reference | Delta val window | Best epoch |
|---|---|---|---|---|---|---|---|
| base | Baseline protocol (crop + sign flip only), single channel 22 | 67.9 | 58.1 | 71.8 | - |  | 37 |
| jitscale | + Gaussian jitter (sd 0.05) and amplitude scaling (sd 0.1) | 68.3 | 58.1 | 65.9 | base | +0.0 | 42 |
| mc | Multi-channel input, reference channels 22-26 | 87.9 | 62.8 | 72.9 | base | +4.7 | 37 |
| mc_lr3e-3 | Multi-channel + learning rate 3e-3 | 92.2 | 69.4 | 78.8 | mc | +6.6 | 25 |
| mc_lr6e-3 | Multi-channel + learning rate 6e-3 | 88.7 | 66.4 | 74.1 | mc | +3.5 | 31 |
| mc_mixup | Multi-channel + mixup (alpha 0.2) | 84.5 | 62.9 | 72.9 | mc | +0.1 | 34 |
| mc_reg | Multi-channel + weight decay 0.05, dropout 0.3 | 84.6 | 63.2 | 72.4 | mc | +0.4 | 37 |
| mc_twarp | Multi-channel + time warp (+-2 %) | 86.2 | 53.3 | 55.9 | mc | -9.5 | 43 |

## InceptionTime screening (seed 42, 50 epochs)

| Run | Change | Train window | Val window | Val recording | Reference | Delta val window | Best epoch |
|---|---|---|---|---|---|---|---|
| base | Baseline protocol (crop + sign flip only), single channel 22 | 78.0 | 56.6 | 67.1 | - |  | 28 |
| lr3e-3 | Learning rate 3e-3 (baseline 1e-3) | 95.2 | 56.2 | 67.6 | base | -0.4 | 46 |
| lr3e-4 | Learning rate 3e-4 (baseline 1e-3) | 72.1 | 50.7 | 61.8 | base | -5.9 | 29 |
| mixup | + mixup (alpha 0.2) | 88.0 | 54.2 | 65.3 | base | -2.4 | 50 |
| reg | Stronger regularisation: weight decay 0.05, dropout 0.3 | 85.9 | 54.6 | 62.4 | base | -2.0 | 48 |
| mc | Multi-channel input, reference channels 22-26 | 87.8 | 53.9 | 67.1 | base | -2.7 | 21 |
| mc_reg | Multi-channel + weight decay 0.05, dropout 0.3 | 98.5 | 55.8 | 64.1 | mc | +1.9 | 40 |

## MiniRocket

| Run | Change | Ridge alpha | Val window | Val recording |
|---|---|---|---|---|
| mr_val_alpha | Ridge alpha chosen on setup 7 (Review 2 protocol) | 1e+03 | 30.0 | 34.7 |
| mr_loso_alpha | Ridge alpha by leave-one-setup-out CV over setups 1-6 | 3.16e+03 | 28.0 | 33.5 |
| mr_aug | LOSO alpha + 3 augmented crops per segment (jitter, scaling, sign flip) | 1e+04 | 26.4 | 31.2 |
| mr_mc | LOSO alpha, multivariate MiniRocket on channels 22-26 | 3.16e+03 | 37.3 | 47.6 |

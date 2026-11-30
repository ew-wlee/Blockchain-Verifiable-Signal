# Blockchain Verifiable Signal

Recover quantitative research files, verify their registered version, and use signals under on-chain rules.

**[【简体中文】](README.zh-CN.md)** · **[Try Signal Archive](https://blockchain-verifiable-signal.onrender.com/)** · **[User guide](docs/platform-user-guide.md)**

[![Platform checks](https://github.com/ew-wlee/Blockchain-Verifiable-Signal/actions/workflows/platform.yml/badge.svg?branch=main)](https://github.com/ew-wlee/Blockchain-Verifiable-Signal/actions/workflows/platform.yml)

## Why this project

A backtest is difficult to review if its original prices, signals or results have gone missing—or have been replaced. This project packages a fixed BTC/ETH research dataset, registers its fingerprints on Ethereum's Sepolia testnet, and reconstructs the package from surviving storage fragments. Reviewers can recover the files and check that they match the registered version.

The browser interface, **Signal Archive**, makes these checks available without installing the project.

## What you can do

- **Recover files.** Try three simulated storage conditions using real Reed–Solomon reconstruction. Filter corrupt fragments, recover from enough valid fragments, or see a safe rejection when too few remain. Download the six reconstructed files after a successful recovery.
- **Verify a version.** Calculate a manifest's SHA-256 fingerprint in your browser and compare it with the live Sepolia registry. Recovery separately checks the complete bundle against the saved registry snapshot.
- **Use precommitted signals.** The `SignalGate` contract enforces advance registration, provider identity, a validity window and single use. Its wallet interface records simulated actions, not asset trades. Transactions require a deployed, configured Sepolia gate and test ETH; see [gate setup](docs/platform-user-guide.md#one-time-signal-gate-setup).

## Get started

**Use the website:** open [Signal Archive](https://blockchain-verifiable-signal.onrender.com/), choose **Partial failure**, then click **Recover research files**. Recovery and manifest verification do not require a wallet. The [user guide](docs/platform-user-guide.md) walks through each screen, expected result and download. The free hosting service may need time to wake up after inactivity.

**Run locally:** with Node.js 22, npm and Python 3.12 installed, run from the repository root:

```bash
npm ci
npm run web:build
python -m web_service.server
```

Open `http://127.0.0.1:8080`. If your Python 3.12 executable is named `python3`, use that in the last command. The web service needs no additional Python packages or model download. For public hosting, follow the [Render deployment tutorial (Chinese)](docs/free-platform-deployment.zh-CN.md).

## Results and scope

The evaluation compares **RS(2,4), RS(3,6) and two full replicas** across two environments: **18,000 attempts**, with the same bundle and **2× payload storage**. Independent replay checks and seed-level 95% confidence intervals accompany the results.

Under default conditions, the RS schemes had slightly higher observed recovery rates. Under stress, two replicas achieved both higher recovery and lower communication cost. No incorrect object was accepted in the tested attempts. See the [evaluation report](report/04-member3-evaluation.md) for exact values, figures and assumptions, and the [reproduction guide](docs/part3-reproduction.md) to repeat the checks.

Storage nodes and delays are simulated. Sepolia fingerprints identify registered versions; they do not prove source-data truth, model quality or profitability. The browser manifest check covers only that file's bytes. The retrieval model assumes an authentic saved chain snapshot, a trusted fragment catalog and three honest validators, and does not model shared infrastructure outages or full Byzantine consensus. Gate source and tests are included; website availability alone is not evidence of a completed gate deployment or wallet acceptance run.

## Documentation and source

- [Website user guide](docs/platform-user-guide.md) — recovery, version checks, gate setup and wallet operations.
- [Deployment tutorial · 中文](docs/free-platform-deployment.zh-CN.md) — free hosting and shared gate configuration.
- [Experiment reproduction](docs/part3-reproduction.md) — execution, audit, statistics and independent replay.
- [Application pipeline](docs/member1-pipeline.md) and [artifact review](report/03-member1-review.md) — data, model, signals, bundle generation and the scope of independent checks.
- [Retrieval design](report/02-member2-retrieval.md) and [integrated report](report/final-report.md) — methods, evidence and limitations.

Source is grouped into [application generation](src/signal_pipeline/), [recovery](retrieval/), [evaluation](evaluation/), [contracts](contracts/), and the [web interface](web/src/) with its [Python service](web_service/). Frozen evidence remains in [artifacts](artifacts/) and [deployments](deployments/).

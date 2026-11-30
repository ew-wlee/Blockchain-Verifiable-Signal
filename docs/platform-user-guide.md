# Signal Archive User Guide

Use the public workspace at **https://blockchain-verifiable-signal.onrender.com/**. You do not need to download the repository or run commands to use the website.

[简体中文操作手册](platform-user-guide.zh-CN.md) · [Project home](../README.md) · [项目中文介绍](../README.zh-CN.md) · [Hosting tutorial · 中文](free-platform-deployment.zh-CN.md)

## Before you start

The sidebar contains three screens:

- **Recover files:** reconstruct the supplied research bundle under preset storage conditions. No wallet required.
- **Verify a version:** check a local manifest against the Sepolia registry. No wallet required.
- **Signal gate:** register and use example signals, or inspect public records. Registration and use require a browser wallet, Sepolia test ETH and a configured gate contract. Public record checks do not require a connected wallet.

Storage nodes are simulated, but successful recovery actually reconstructs and verifies file bytes. The registry is deployed on the real Sepolia testnet. Signal use records an example action; it does not trade assets.

The free hosting service can sleep after inactivity. Allow it time to wake up before retrying. For a presentation, open the site and run a recovery before your session begins.

### Deployment status

As of **30 November 2026**, the public website is configured with the shared Sepolia SignalGate at **`0xc800ee983E46421039F2701c9edF0Bb0627F1036`**. Ordinary visitors do not enter this address or deploy a contract. Each provider uses their own wallet against the same shared contract; owning a ticket does not let someone impersonate its provider.

An address being supplied is distinct from a successful live code check. The page first reports **Address provided**, then **Contract code and record interface verified on Sepolia** after checking runtime bytecode and the record interface. If that check fails, use **Retry contract check**; a failed query is not proof of a valid or invalid deployment. Recovery and manifest verification are independent of gate setup. Deployment and local contract tests do not establish completion of the public two-wallet acceptance run.

### A few terms

- **Bundle:** the six-file package: `dataset.csv`, `signals.csv`, `backtest_summary.json`, `config.json`, `model_reference.json` and `manifest.json`.
- **Manifest:** the package's contents list, including file sizes and fingerprints.
- **Fingerprint / hash:** a value calculated from file bytes. This project uses SHA-256 for file integrity checks.
- **Signal:** an example buy, sell or hold instruction for an asset.
- **Ticket:** a JSON file containing the exact signal fields needed to check or use a commitment. It is not a wallet key.
- **Contract address:** identifies a deployed program on Sepolia. A transaction hash identifies one operation, such as deploying that program; they are different values.

## Recover research files

Open **Recover files**. Follow **Prepare data → Simulate failure → Recover & verify**. Storage and faults are simulated; encoding, reconstruction and integrity checks use the project's fixed, registered research bundle. Preparation does not generate new market data.

### Try a partial failure first

1. Click **Prepare demo data**. Inspect the six source filenames and sizes and six intact storage fragments. The files are packed together and encoded with RS(3,6); each fragment is a piece of the whole bundle, not one source file. Any three intact fragments can reconstruct all six files.
2. Select **Partial failure**, then click **Simulate failure**. Only applying the selection changes the nodes: one node does not respond, one fragment is corrupt and four remain intact. Reconstruction has not run yet.
3. Click **Recover research files** and wait for the result. The corrupt fragment is checked and labelled **Corrupt · filtered**. Three valid fragments are highlighted as used to reconstruct the bundle; the fourth intact fragment remains available.
4. Expect **Research bundle recovered** and **Verified against snapshot**, with **3 / 3** collected valid fragments / required. This is distinct from the four intact fragments currently available in storage.
5. Click **Download recovered files**. Extract the ZIP to inspect the six files. These are the reconstructed bytes, not a substitute download of the originals after failed recovery.
6. Click **Download recovery report** for the JSON execution record. Expand **Inspect execution evidence** to read it in the page.

The initial comparison uses the saved Sepolia registry snapshot. For a separate online check, click **Check against live Sepolia**. A successful query displays a block number and reports whether the reconstructed manifest matches the live record. If the query is unavailable, the page reports that failure; it does not turn a saved-snapshot result into a live match. Live registry responses can be cached for up to 30 seconds.

### Compare the other conditions

- **All nodes available:** after preparation, skip the failure step and recover directly. Six intact fragments are available. The collector stops after receiving the three needed to reconstruct the bundle.
- **Not enough fragments:** select this option, click **Simulate failure**, then recover. Three nodes do not respond and one fragment is corrupt, leaving two intact fragments. Expect **Recovery safely rejected** and **2 / 3**. There is no recovered-file download. A recovery report is still available.

Changing the failure selection clears the previous recovery result and pauses recovery until the new selection is applied. **Current storage** always identifies the applied condition shown by the nodes. Failed actions retain the last confirmed storage state and can be retried. **Reset demo** clears this page's files, faults and results and returns to preparation; preparing again restores the same intact registered bundle. Reloading also starts over. Visitors do not share mutable demo state.

An expected rejection demonstrates the threshold rule; it is not a website crash. The displayed milliseconds are simulated service time, not measured browser, decoding or blockchain latency. Fixed scenario results are cached after execution within the service process.

The website uses the supplied bundle and fixed scenarios. It does not accept arbitrary datasets for storage or run model inference.

## Verify a local manifest

Open **Verify a version**. This checks whether your manifest's bytes match the fingerprint registered for the supplied research bundle.

1. Click **Download the registered sample manifest** and save it.
2. Click **Select manifest.json** and choose that file. Maximum size: 2 MB.
3. Click **Verify against Sepolia**.
4. Expect **Registered version confirmed** and **Live Sepolia match**. The result shows your calculated SHA-256, the registered SHA-256 and the queried block number.
5. Click **Download check report** to save the result, or **Inspect public registry** to open the contract's block explorer page.

To try a mismatch, duplicate the sample, change one character or append a newline, save it, and verify the modified copy. Expect **File does not match**. Whitespace changes affect a byte-level fingerprint; a different JSON file is also expected to fail.

Your file stays in the browser. The page asks the service for the live registry record; it does not upload the selected file. This check covers the manifest alone: it does not establish that all files listed inside it are present or correct, that source prices are authentic, or that the model or backtest is correct. Full recovered-bundle checks are part of the recovery flow.

If **Live verification unavailable** appears, the local fingerprint may have been calculated, but the online comparison did not complete. Retry later; do not interpret that message as a match or mismatch.

## One-time signal gate setup

This section is for a project maintainer. Ordinary visitors should use the shared deployment once configured; they do not need to deploy their own gate.

The original **SignalRegistry** stores the research bundle's version fingerprints. The separate **SignalGate** enforces example signal-use rules. Do not enter the original registry address as the gate address.

### Prepare a wallet

1. Open the website in a browser with an Ethereum wallet extension installed. An embedded browser without an extension can still run recovery and file checks, but cannot sign transactions.
2. Select **Sepolia**, enabling test networks in your wallet if needed.
3. Obtain enough **Sepolia test ETH** to cover the fees displayed by the wallet for deployment and subsequent operations. Faucet availability and eligibility vary; use your wallet's official testnet guidance. Mainnet ETH is not required for this demonstration.

The server does not need a private key. Do not enter a recovery phrase, wallet password or private key into the website or Render environment variables.

### Deploy through the website

1. Open **Signal gate**, then click **Connect wallet**.
2. Approve the connection for the intended account and switch to Sepolia when prompted.
3. Expand **Advanced setup**, if collapsed.
4. Click **Deploy gate with wallet**. Confirm the website prompt, then review the deployment transaction in your wallet. Check that the network is Sepolia before approving.
5. Wait for chain confirmation. A submitted transaction alone is not a successful deployment.
6. On success, the page displays **SignalGate deployed**, the contract address and a deployment transaction URL. Open that URL on Sepolia Etherscan and confirm its status is **Success**.
7. Click **Download deployment details** to save the address and transaction information.
8. Copy the **contract address**, not the transaction hash, for the next step.

The new address is saved in this browser. It is not automatically published to other visitors.

### Configure the shared website on Render

1. Open your Render Dashboard and select the **Blockchain-Verifiable-Signal** web service.
2. Open **Environment**, edit the service variables and add:

   ```text
   SIGNAL_GATE_ADDRESS=0xYourNewSignalGateContractAddress
   ```

   Enter `SIGNAL_GATE_ADDRESS` in KEY and the complete deployed address in VALUE. Keep the existing `HOST`, `PORT` and `SEPOLIA_RPC_URL` settings.
3. Choose **Save and deploy** to restart the existing build with the new runtime variable. Saving without deploying does not activate the value in the running service. No private key is required.
4. Wait until the deployment is **Live**.
5. Open the public website in a fresh browser profile or incognito window so a saved custom address does not override the shared configuration.
6. Open **Signal gate**. Expect **Site-shared Sepolia gate contract**, and confirm the full address matches your deployment.
7. Wait for the automatic code check to pass, or click **Retry contract check**. No custom address needs to be saved. The site checks that the Sepolia address has code, its runtime bytecode matches this project's gate build, and its record-query interface responds.

**Check and save only changes the current browser's custom address.** The Render variable supplies the default to everyone. A configured-address label alone is not proof that all wallet operations have been tested.

Changing the gate source or compiler settings can change the expected runtime hash. Investigate a bytecode mismatch after an update rather than bypassing it.

### Shared default versus a browser override

The full shared address, **Copy address** and **View on Etherscan** are shown on the Signal gate screen. **Advanced setup** is collapsed by default and is for developers or other deployments. **Check and save** validates an alternative address before changing this browser's selection. It does not change the Render variable for other visitors.

A different selection is labelled **Custom contract in this browser**. Click **Use site default** to remove only the address override. The saved ticket remains. If it belongs to another contract, the page explains the mismatch: return to that contract or register a new signal on the shared default. Do not edit the ticket's address to move an existing registration; commitments are contract-specific.

## Register and use a signal

Once the shared gate is configured, use the same provider wallet for registration and consumption.

### Register

1. Open **Signal gate** and click **Connect wallet**.
2. Under **Register a signal**, choose an **Asset** (`BTCUSDT` or `ETHUSDT`) and an **Action** (`Buy`, `Sell` or `Hold`).
3. Click **Register on Sepolia**. The website creates a unique ticket and asks the contract to register its commitment.
4. Approve the wallet transaction, then wait for confirmation. Expect **Registration confirmed**, with a clickable transaction hash and confirmation block. Use **Check public record** to read the provider and use window.
5. Click **Download ticket** and keep the file. The page also saves the latest ticket in this browser. Registering another signal replaces the browser's latest ticket, so download each ticket you want to retain.

The window starts **two minutes after the latest chain block used when the ticket is created**, and lasts **30 minutes**. It is not two minutes after registration confirms. Registration must confirm before the window begins. If approval or confirmation takes too long, create a fresh registration with a new ticket.

### Check and consume

1. Keep the original ticket in **Saved signal ticket**, or restore it with **Import ticket**.
2. Click **Check public record**. This reads the contract and reports whether the signal is unregistered, waiting, ready, expired or already used. It does not send a transaction.
3. Wait until **Ready** is reported from a fresh chain query. Time is determined by the chain, not just your computer clock.
4. Click **Use original signal**. A read-only preflight runs first. If it passes, approve the transaction in your wallet.
5. Wait for confirmation. Expect a successful confirmation in the transaction area and **Already used** in the refreshed record. No assets were traded. Follow the transaction link to inspect the receipt.
6. The refreshed **Already used** state disables further use. Local contract tests separately verify that another consumption is rejected.

To use a saved ticket after refreshing or on another computer, use its original gate (normally the site default), import the ticket and connect its provider wallet. The ticket does not authorize another account to consume that provider's signal.

### Test a changed action

With a registered ticket loaded, click **Test a changed action**. The page changes the action and makes a **read-only contract simulation** from the ticket's provider address. It does not broadcast a transaction or spend test ETH.

A changed action normally has no matching registration and is rejected. If that exact alternative signal was independently registered and is currently usable, the contract can accept the simulation; the page reports this rather than forcing a rejection display.

This checks the contract's response to the supplied arguments. It is not an executed trade or a second consumption transaction.

## Check another provider and test account isolation

### Public lookup

1. Under **Check and use a signal**, enter a **Provider address** and its **Commitment**.
2. Click **Look up another provider**.
3. Inspect the returned status and Sepolia block number. Use the ticket check for its full use window. A missing registration is reported as **Not registered**.

The provider address identifies the account; the commitment identifies one signal in that account's namespace. Neither is a private key. Public lookup does not require a connected wallet.

### Two-account acceptance check

1. Wallet A registers a signal and saves its ticket.
2. Switch to wallet B. Import A's ticket and try to use it. The interface should report a different provider account; the contract also binds consumption to the caller.
3. Wallet B registers a separate signal and saves its own ticket. It can consume its signal during its window without changing A's record.
4. Switch back to A, import A's ticket to check or use it.

The contract allows multiple provider addresses. This demonstrates account isolation, not a benchmark of large-scale traffic or a multi-party consensus protocol.

## Feedback, pending transactions and retries

The wallet header shows the current account or **Switch to Sepolia** when the network is wrong. Account and network changes refresh the identity automatically. Read-only recovery and public checks work without a connected wallet.

During registration, use or deployment, the page distinguishes waiting for wallet confirmation, transaction submission and chain confirmation. The transaction hash is a clickable Etherscan link and remains visible even if confirmation times out. An unresolved transaction is saved in this browser across reloads. Use **Check transaction receipt** to query it; the website never automatically sends it again. Conflicting operations are disabled while a wallet operation or unresolved transaction is in progress. If the wallet is cancelled before submission, no transaction hash is issued.

**Check public record** reports waiting, ready, expired, used or not registered using the latest chain block. The countdown is an estimate; reaching zero triggers another chain query. It does not authorize use from the computer clock. **Use original signal** also performs a fresh chain check and contract preflight. Expired or used tickets require a new registration, not repeated clicks.

Errors appear near the relevant action. Failed live queries can be retried with the same check button. Changing the selected manifest clears its previous result, including results from an older in-flight query. A saved-snapshot match and a live Sepolia match remain separate results. Ticket import errors preserve the imported text so it can be inspected; copy and download actions report their outcome locally.

## What counts as successful gate integration

Keep the following evidence before describing the gate as deployed and tested:

- A successful Sepolia deployment receipt and the new gate address.
- The same address supplied by the shared website in a fresh session, with the runtime-code check passing.
- A successful registration and an in-window consumption transaction.
- Rejection evidence for changed or unregistered signals, early or expired use, and reuse. Local automated tests cover these rules; distinguish them from public wallet checks actually performed.
- Separate provider registrations and account-isolation checks.

Commitments enforce advance registration relative to their use window. They do not prove that saved 2024 historical signals were published before those market events, authenticate a model, verify a backtest computation or establish profitability.

## Troubleshooting

- **Website takes time to open:** the free service may be waking up. Wait, then retry. A failed request is not a successful check.
- **No wallet detected:** use a browser with an Ethereum wallet extension. Recovery and version checks remain available without it.
- **Gate deployment required:** a maintainer must deploy the contract and set `SIGNAL_GATE_ADDRESS`, or supply an existing matching gate address.
- **Gate configured, but operations fail:** confirm it is a SignalGate on Sepolia, not the SignalRegistry. Use **Retry contract check** to check code and interface.
- **Bytecode does not match:** confirm the address and deployed build. Do not bypass the check with an arbitrary contract.
- **Not registered:** check the provider, gate and ticket. Changed fields or an unconfirmed registration may explain the result.
- **Window has not opened:** wait for chain time to reach the start. Refresh with **Check public record**.
- **Expired or registration too late:** create a new registration; editing the old ticket does not extend its window.
- **Already used:** single-use enforcement is working. Use a separately registered ticket for another action.
- **Different wallet:** reconnect the ticket's provider. Possessing a ticket does not confer permission to use it.
- **Wallet request cancelled:** no success was recorded. If a transaction hash was already issued, inspect it before submitting again.
- **Insufficient test ETH:** obtain enough Sepolia test ETH for the estimated fee. The platform does not fund wallets.
- **Live verification unavailable / RPC errors:** retry later. Saved-snapshot recovery can still succeed, but no live match should be claimed until the query succeeds.
- **Manifest mismatch:** select the unchanged registered sample; formatting, line endings and whitespace change its fingerprint.
- **Only this browser sees a custom gate:** publish the address through the Render variable, deploy, then check a fresh session.
- **Ticket belongs to another gate:** select the original matching gate or register a new signal. Commitments are bound to the chain and contract.

For hosting setup see the [Chinese deployment tutorial](free-platform-deployment.zh-CN.md). For experimental assumptions and evidence see the [evaluation report](../report/04-member3-evaluation.md) and [reproduction guide](part3-reproduction.md).

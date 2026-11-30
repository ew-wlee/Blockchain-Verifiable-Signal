// Buildless UI: copy pinned local ethers and public contract artifacts; never copy .env or keys.
const fs = require('node:fs');
const path = require('node:path');
const { id, keccak256 } = require('ethers');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'web/dist');
fs.mkdirSync(out, { recursive: true });
for (const name of ['index.html', 'styles.css', 'ui-state.js', 'app.js']) {
  fs.copyFileSync(path.join(root, 'web/src', name), path.join(out, name));
}
const ethersRoot = path.resolve(path.dirname(require.resolve('ethers')), '..');
fs.copyFileSync(path.join(ethersRoot, 'dist/ethers.umd.min.js'), path.join(out, 'ethers.min.js'));
const anchor = JSON.parse(fs.readFileSync(path.join(root, 'deployments/sepolia.json')));
const gate = JSON.parse(fs.readFileSync(path.join(root, 'build/hardhat-artifacts/contracts/SignalGate.sol/SignalGate.json')));
const gatePath = path.join(root, 'deployments/signal-gate.sepolia.json');
const deployed = fs.existsSync(gatePath) ? JSON.parse(fs.readFileSync(gatePath)) : {};
const publicConfig = {
  chain_id: 11155111,
  rpc_url: process.env.PUBLIC_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com',
  registry_address: anchor.contract_address,
  registry_selector: id('getSignal(bytes32)').slice(0, 10),
  object_id: anchor.object_id,
  snapshot_manifest_hash: anchor.manifest_hash,
  registration_tx: anchor.registration_tx,
  registration_block: anchor.registration_block_number,
  gate_address: process.env.SIGNAL_GATE_ADDRESS || deployed.contract_address || null,
  gate_abi: gate.abi,
  gate_bytecode: gate.bytecode,
  gate_runtime_hash: keccak256(gate.deployedBytecode),
};
fs.writeFileSync(path.join(out, 'config.json'), JSON.stringify(publicConfig, null, 2)+'\n');
fs.copyFileSync(path.join(root, 'artifacts/step2/bundle/manifest.json'), path.join(out, 'sample-manifest.json'));
fs.copyFileSync(path.join(ethersRoot, 'LICENSE.md'), path.join(out, 'ethers-LICENSE.md'));
console.log('Platform built in web/dist; no credentials included.');

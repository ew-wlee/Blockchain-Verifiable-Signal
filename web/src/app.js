/* All file hashes are calculated locally. Wallet signing stays in the wallet. */
'use strict';
const $ = id => document.getElementById(id);
const E = window.ethers;
let config, wallet, signer, account, recoveredResult;
const explorer = 'https://sepolia.etherscan.io';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short = value => value ? `${value.slice(0,8)}…${value.slice(-6)}` : 'Not configured';
const api = path => path;
function notice(message) { $('global-status').textContent = message; $('global-status').hidden = !message; }
function signalStatus(message, kind='') { $('signal-output').className = `signal-result ${kind}`; $('signal-output').textContent = message; }
function errorText(error) {
  const name = error?.revert?.name;
  const messages = {NotRegistered:'Rejected: this signal is not registered for this provider. A field may have changed.',TooEarly:'Rejected: the signal window has not opened yet.',Expired:'Rejected: this signal has expired.',AlreadyUsed:'Rejected: this signal has already been used.',AlreadyRegistered:'Rejected: this signal is already registered.',InvalidWindow:'Rejected: registration must confirm before the use window begins.',InvalidSignal:'Rejected: invalid signal fields.'};
  if (messages[name]) return messages[name];
  if (error?.code === 4001 || error?.code === 'ACTION_REJECTED') return 'The wallet request was cancelled. No success was recorded.';
  return error?.shortMessage || error?.message || 'Request failed. Please retry.';
}
async function busy(button, operation) {
  const label = button.textContent; button.disabled = true; button.textContent = 'Working…';
  try { await operation(); } catch (error) { notice(errorText(error)); } finally { button.disabled=false; button.textContent=label; }
}
async function jsonFetch(path) {
  const response = await fetch(api(path), {signal: AbortSignal.timeout(90000), cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function download(name, value) {
  const url = URL.createObjectURL(new Blob([typeof value === 'string' ? value : JSON.stringify(value,null,2)], {type:'application/json'}));
  const a=document.createElement('a'); a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function route() {
  const view=['recover','verify','signals'].includes(location.hash.slice(1))?location.hash.slice(1):'recover';
  for(const el of document.querySelectorAll('.view')) el.hidden=el.id!==`view-${view}`;
  for(const el of document.querySelectorAll('[data-view]')) {const active=el.dataset.view===view;el.classList.toggle('active',active); if(active) el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');}
}
function renderNodes(nodes=[], indices=[], reconstructed=true) {
  $('nodes').innerHTML=Array.from({length:6},(_,i)=>{
    const node=nodes.find(n=>n.index===i);const status=node?.status||'';
    return `<div class="node ${esc(status)} ${indices.includes(i)?'selected':''}"><span class="fragment" aria-hidden="true">▤</span><strong>Fragment ${i+1}</strong><small>${indices.includes(i)?(reconstructed?'Used to reconstruct':'Valid · below threshold'):({available:'Available',corrupt:'Corrupt · filtered',silent:'No response'}[status]||'Not tested')}</small></div>`;
  }).join('');
}
async function runRecovery() {
  notice('');const scenario=document.querySelector('[name="scenario"]:checked').value;
  $('node-caption').textContent='Running actual reconstruction and integrity checks…';
  $('recovery-output').hidden=true;
  try {
    const result=await jsonFetch(`/api/recover/${scenario}`);recoveredResult=result;
    renderNodes(result.nodes,result.valid_indices,result.accepted);
    $('node-caption').textContent=result.accepted?'Highlighted fragments were used to reconstruct the bundle.':'The recovery threshold was not reached. No recovered download is available.';
    const box=$('recovery-output');box.hidden=false;
    box.innerHTML=`<div class="result-head"><h2>${result.accepted?'Research bundle recovered':'Recovery safely rejected'}</h2><span class="status-label ${result.accepted?'':'fail'}">${result.accepted?'Verified against snapshot':'Insufficient valid fragments'}</span></div>
      <div class="result-metrics"><div class="metric"><b>${result.valid_fragments} / ${result.required_fragments}</b><span>Valid fragments / required</span></div><div class="metric"><b>${result.accepted?'Match':'Not recovered'}</b><span>Saved manifest fingerprint</span></div><div class="metric"><b>${result.completion_time===null?'—':result.completion_time+' ms'}</b><span>Simulated service time</span></div></div>
      ${result.accepted?`<p class="helper">Reconstructed manifest SHA-256</p><div class="hash">${esc(result.reconstructed_manifest_hash)}</div><div class="button-row"><a class="button primary" href="${esc(api(result.download_url))}">Download recovered files</a><button id="check-recovered-live" class="button secondary">Check against live Sepolia</button></div><p id="live-recovery-status" class="helper">Recovery checked the saved registry snapshot. Live Sepolia has not been queried for this result.</p>`:'<p>There are not enough distinct valid fragments to rebuild the file. The service does not substitute the original bundle for a failed recovery.</p>'}
      <button id="download-recovery-report" class="button secondary" style="margin-top:16px">Download recovery report</button><details><summary>Inspect execution evidence</summary><pre>${esc(JSON.stringify(result,null,2))}</pre></details>`;
    $('download-recovery-report').onclick=()=>download(`recovery-${scenario}.json`,result);
    if(result.accepted) $('check-recovered-live').onclick=()=>busy($('check-recovered-live'),async()=>{
      const status=$('live-recovery-status'); status.textContent='Reading Sepolia…';
      try {const live=await jsonFetch('/api/registry');const matches=live.manifest_hash.toLowerCase()===result.reconstructed_manifest_hash.toLowerCase();status.textContent=matches?`Live match at Sepolia block ${live.block_number}.`:'Mismatch: recovered fingerprint differs from the live record.';status.className=`helper ${matches?'success-text':'error-text'}`;}catch(e){status.textContent=errorText(e);status.className='helper error-text';}
    });
  }catch(e){$('node-caption').textContent='Recovery could not run. No new result was produced.';renderNodes();throw e;}
}
async function verifyFile() {
  notice('');const file=$('manifest-file').files[0];if(!file) throw new Error('Choose a manifest.json file first.');
  if(file.size>2*1024*1024) throw new Error('Manifest must be no larger than 2 MB.');
  const bytes=await file.arrayBuffer();const fingerprint='0x'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const box=$('verify-output');box.hidden=false;box.innerHTML='<p>File fingerprint calculated. Reading the live Sepolia registry…</p>';
  try {
    const live=await jsonFetch('/api/registry');const matches=fingerprint.toLowerCase()===live.manifest_hash.toLowerCase();
    const report={schema_version:'browser-manifest-check-v1',filename:file.name,bytes:file.size,calculated_sha256:fingerprint,registered_sha256:live.manifest_hash,matches,registry:live,scope:'manifest bytes only; not a full bundle or backtest verification'};
    box.innerHTML=`<div class="result-head"><h2>${matches?'Registered version confirmed':'File does not match'}</h2><span class="status-label ${matches?'':'fail'}">${matches?'Live Sepolia match':'Mismatch'}</span></div><p class="helper">Your file SHA-256</p><div class="hash">${esc(fingerprint)}</div><p class="helper">Live registered SHA-256</p><div class="hash">${esc(live.manifest_hash)}</div><p class="helper">Queried at block ${live.block_number}. This check covers the manifest bytes only.</p><div class="button-row"><button id="download-verification" class="button secondary">Download check report</button><a href="${explorer}/address/${config.registry_address}" target="_blank" rel="noopener" class="text-link">Inspect public registry</a></div>`;
    $('download-verification').onclick=()=>download('manifest-check.json',report);
  }catch(e){box.innerHTML=`<h2>Live verification unavailable</h2><p>${esc(errorText(e))}</p><p class="helper">Calculated locally; not verified on chain</p><div class="hash">${esc(fingerprint)}</div>`;}
}
function readProvider() {return new E.JsonRpcProvider(config.rpc_url,11155111,{staticNetwork:true,batchMaxCount:1});}
function gateAddress() {const address=localStorage.getItem('signal-archive-gate')||config.gate_address;if(!address||!E.isAddress(address))throw new Error('The signal gate is not deployed yet. Deploy it or set its verified Sepolia address.');return E.getAddress(address);}
async function checkedGate(runner) {
  const address=gateAddress();const provider=runner.provider||runner;
  const network=await provider.getNetwork();if(network.chainId!==11155111n)throw new Error('Please use Sepolia.');
  const code=await provider.getCode(address);if(code==='0x')throw new Error('No contract exists at this Sepolia address.');
  if(E.keccak256(code)!==config.gate_runtime_hash)throw new Error('Contract bytecode does not match this platform’s SignalGate build.');
  const gate=new E.Contract(address,config.gate_abi,runner);
  // Probe the expected interface so a random address is not labelled a valid gate.
  await gate.getRecord(E.ZeroAddress,E.ZeroHash);
  return gate;
}
async function connect() {
  if(!window.ethereum)throw new Error('Install an Ethereum browser wallet to register or use signals. Recovery and verification work without one.');
  wallet=new E.BrowserProvider(window.ethereum);await wallet.send('eth_requestAccounts',[]);
  try {await wallet.send('wallet_switchEthereumChain',[{chainId:'0xaa36a7'}]);}
  catch(e){if(e.code===4902)await wallet.send('wallet_addEthereumChain',[{chainId:'0xaa36a7',chainName:'Sepolia',nativeCurrency:{name:'Sepolia ETH',symbol:'ETH',decimals:18},rpcUrls:[config.rpc_url],blockExplorerUrls:[explorer]}]);else throw e;}
  wallet=new E.BrowserProvider(window.ethereum);signer=await wallet.getSigner();account=await signer.getAddress();
  if((await wallet.getNetwork()).chainId!==11155111n)throw new Error('Switch the wallet to Sepolia.');
  $('connect-wallet').textContent=short(account);signalStatus(`Connected ${account}. Transactions use Sepolia test ETH only.`);
}
async function signingGate(){if(!signer)await connect();return checkedGate(signer);}
function ticket(){
  const value=JSON.parse($('signal-ticket').value);
  if(value.schema_version!=='signal-gate-ticket-v1'||value.chain_id!==11155111||!E.isAddress(value.provider)||!E.isAddress(value.gate_address)||!E.isHexString(value.nonce,32)||!E.isHexString(value.asset,32)||!Number.isInteger(value.action)||value.action<0||value.action>2||!Number.isSafeInteger(value.valid_from)||!Number.isSafeInteger(value.valid_until)||value.valid_from<0||value.valid_until<=value.valid_from)throw new Error('Invalid signal ticket.');
  if(E.getAddress(value.gate_address)!==gateAddress())throw new Error('This ticket belongs to another gate contract. Set the matching gate address first.');
  return value;
}
const argsOf=t=>[t.nonce,t.asset,t.action,t.valid_from,t.valid_until];
function saveTicket(t){$('signal-ticket').value=JSON.stringify(t,null,2);localStorage.setItem('signal-archive-ticket',$('signal-ticket').value);}
async function registerSignal(){
  const gate=await signingGate();const block=await wallet.getBlock('latest');
  const t={schema_version:'signal-gate-ticket-v1',chain_id:11155111,gate_address:await gate.getAddress(),provider:account,nonce:E.hexlify(E.randomBytes(32)),asset:E.encodeBytes32String($('signal-asset').value),action:Number($('signal-action').value),valid_from:block.timestamp+120,valid_until:block.timestamp+1920};
  t.commitment=await gate.hashSignal(t.provider,...argsOf(t));saveTicket(t);
  signalStatus('Approve registration in your wallet. The ticket is saved in this browser; download a copy.');
  const tx=await gate.register(t.commitment,t.valid_from,t.valid_until);t.registration_tx=tx.hash;saveTicket(t);signalStatus(`Registration submitted: ${explorer}/tx/${tx.hash}\nWaiting for confirmation…`);
  const receipt=await tx.wait();if(receipt.status!==1)throw new Error('Registration failed.');
  signalStatus(`Registered on Sepolia.\nProvider: ${t.provider}\nUse after: ${new Date(t.valid_from*1000).toLocaleString()}\nExpires: ${new Date(t.valid_until*1000).toLocaleString()}\n${explorer}/tx/${tx.hash}`,'success');
}
async function inspectSignal(){const t=ticket();const gate=await checkedGate(readProvider());const hash=await gate.hashSignal(t.provider,...argsOf(t));await showRecord(gate,t.provider,hash);}
async function showRecord(gate,provider,hash){
  const record=await gate.getRecord(provider,hash);const block=await gate.runner.getBlock('latest');
  const status=record.registeredAt===0n?'Not registered':record.used?'Already used':block.timestamp<Number(record.validFrom)?'Registered · waiting for window':block.timestamp>Number(record.validUntil)?'Expired':'Ready to use';
  signalStatus(`${status}\nProvider: ${provider}\nCommitment: ${hash}\nRegistered: ${record.registeredAt===0n?'—':new Date(Number(record.registeredAt)*1000).toLocaleString()}\nUse window: ${record.validFrom===0n?'—':new Date(Number(record.validFrom)*1000).toLocaleString()+' to '+new Date(Number(record.validUntil)*1000).toLocaleString()}\nRead from Sepolia block ${block.number}`);
  $('lookup-provider').value=provider;$('lookup-commitment').value=hash;
}
async function useSignal(tamper=false){
  const t=ticket();
  if(tamper){const provider=readProvider();const gate=await checkedGate(provider);const args=argsOf(t);args[2]=(args[2]+1)%3;
    try{await gate.consume.staticCall(...args,{from:t.provider});signalStatus('The changed action would be accepted. It may have been independently registered. No transaction was sent.');}
    catch(e){if(e.code==='CALL_EXCEPTION'&&e.revert?.name){signalStatus(errorText(e)+'\nRead-only contract simulation; no transaction or test ETH spent.','success');}else throw e;}return;
  }
  const gate=await signingGate();if(E.getAddress(t.provider)!==account)throw new Error('This ticket belongs to a different wallet. Switch to its provider account.');
  await gate.consume.staticCall(...argsOf(t));signalStatus('Signal accepted by preflight. Approve the simulated-use transaction in your wallet.');
  const tx=await gate.consume(...argsOf(t));signalStatus(`Submitted: ${explorer}/tx/${tx.hash}\nWaiting for confirmation…`);const receipt=await tx.wait();if(receipt.status!==1)throw new Error('Signal use failed.');
  signalStatus(`Signal used once. No assets were traded.\n${explorer}/tx/${tx.hash}`,'success');
}
function renderDeployment(){
  const address=localStorage.getItem('signal-archive-gate')||config.gate_address;
  $('gate-deployment').innerHTML=`<div class="card-heading"><div><div class="eyebrow">SIGNAL GATE · SEPOLIA</div><h2>${address?'Gate address configured':'Gate deployment required'}</h2></div><span class="small-tag">No funds held</span></div>${address?`<a class="hash" href="${explorer}/address/${esc(address)}" target="_blank" rel="noopener">${esc(address)}</a>`:'<p class="helper">Recovery and file verification are ready independently. The gate needs one Sepolia deployment before signal transactions can be used.</p>'}<details ${address?'':'open'}><summary>Set up a gate contract</summary><p class="helper">Deploy the compiled SignalGate through your wallet using test ETH, or enter an existing deployment address. A custom address is saved only in this browser. To share it with all visitors, set SIGNAL_GATE_ADDRESS on the hosting service.</p><div class="deploy-input"><label class="field">Sepolia gate address<input id="gate-address" placeholder="0x…" value="${esc(address||'')}"></label><button id="set-gate" class="button secondary">Check and save</button></div><div class="deployment-actions"><button id="deploy-gate" class="button secondary">Deploy gate with wallet</button><button id="export-deployment" class="button secondary">Download deployment details</button></div></details>`;
  $('set-gate').onclick=()=>busy($('set-gate'),async()=>{
    const next=$('gate-address').value.trim();if(!E.isAddress(next))throw new Error('Enter a valid contract address.');
    const previous=localStorage.getItem('signal-archive-gate');localStorage.setItem('signal-archive-gate',E.getAddress(next));
    try{await checkedGate(readProvider());renderDeployment();notice('Gate interface and runtime bytecode checked. The custom address is saved in this browser.');}catch(e){if(previous)localStorage.setItem('signal-archive-gate',previous);else localStorage.removeItem('signal-archive-gate');throw e;}
  });
  $('deploy-gate').onclick=()=>busy($('deploy-gate'),async()=>{
    if(!signer)await connect();if(!confirm('Deploy SignalGate on Sepolia? This spends test ETH only. Your wallet will show the transaction for approval.'))return;
    const factory=new E.ContractFactory(config.gate_abi,config.gate_bytecode,signer);const gate=await factory.deploy();
    const tx=gate.deploymentTransaction();signalStatus(`Deployment submitted: ${explorer}/tx/${tx.hash}\nWaiting for confirmation…`);await gate.waitForDeployment();
    const address=await gate.getAddress();localStorage.setItem('signal-archive-gate',address);localStorage.setItem('signal-archive-deployment-tx',tx.hash);renderDeployment();signalStatus(`SignalGate deployed: ${address}\n${explorer}/tx/${tx.hash}\nSet SIGNAL_GATE_ADDRESS=${address} on your service to share it with all visitors.`,'success');
  });
  $('export-deployment').onclick=()=>{try{download('signal-gate.sepolia.json',{chain_id:11155111,contract_address:gateAddress(),deployment_tx:localStorage.getItem('signal-archive-deployment-tx')||null});}catch(e){notice(errorText(e));}};
}
async function init(){
  route();renderNodes();window.addEventListener('hashchange',route);
  try{config=await jsonFetch('/api/config');if(!E)throw new Error('Local wallet library did not load. Refresh the page.');
    $('registry-link').href=`${explorer}/address/${config.registry_address}`;renderDeployment();
    $('signal-ticket').value=localStorage.getItem('signal-archive-ticket')||'';
    $('connect-wallet').onclick=()=>busy($('connect-wallet'),connect);
    $('run-recovery').onclick=()=>busy($('run-recovery'),runRecovery);
    $('verify-file').onclick=()=>busy($('verify-file'),verifyFile);
    const operations={'register-signal':registerSignal,'inspect-signal':inspectSignal,'use-signal':()=>useSignal(false),'tamper-signal':()=>useSignal(true),'lookup-record':async()=>{
      const provider=$('lookup-provider').value.trim(),hash=$('lookup-commitment').value.trim();if(!E.isAddress(provider)||!E.isHexString(hash,32))throw new Error('Enter a valid provider address and 32-byte commitment.');await showRecord(await checkedGate(readProvider()),provider,hash);
    }};
    for(const [id,op]of Object.entries(operations))$(id).onclick=()=>busy($(id),async()=>{notice('');try{await op();}catch(e){signalStatus(errorText(e),'error');throw e;}});
    $('save-ticket').onclick=()=>{try{download('signal-ticket.json',ticket());}catch(e){notice(errorText(e));}};
    $('import-ticket').onchange=async()=>{try{const file=$('import-ticket').files[0];if(!file)return;if(file.size>16384)throw new Error('Ticket is too large.');$('signal-ticket').value=await file.text();const t=ticket();saveTicket(t);signalStatus('Ticket imported. Check its public record before use.');}catch(e){notice(errorText(e));}};
    if(window.ethereum){window.ethereum.on('accountsChanged',()=>{signer=null;account=null;$('connect-wallet').textContent='Connect wallet';signalStatus('Wallet account changed. Reconnect before signing.');});window.ethereum.on('chainChanged',()=>{signer=null;wallet=null;account=null;$('connect-wallet').textContent='Connect wallet';});}
  }catch(e){notice('Platform initialization failed: '+errorText(e));}
}
init();

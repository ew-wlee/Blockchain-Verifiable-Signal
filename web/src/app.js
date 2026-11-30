/* All file hashes are calculated locally. Wallet signing stays in the wallet. */
'use strict';
const $ = id => document.getElementById(id);
const E = window.ethers;
let config, wallet, signer, account, recoveredResult;
const UI = window.SignalUI;
const manifestRevision = UI.revision();
const recordRevision = UI.revision();
const demoRevision = UI.revision();
const demo = {storage:null, draft:null, busy:null};
const conditionNames = {normal:'All nodes available', partial:'Partial failure', insufficient:'Not enough fragments'};
const explorer = 'https://sepolia.etherscan.io';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const short = value => value ? `${value.slice(0,8)}…${value.slice(-6)}` : 'Not configured';
const api = path => path;
function notice(message) { $('global-status').textContent = message; $('global-status').hidden = !message; }
function errorText(error) {
  const name = error?.revert?.name;
  const messages = {NotRegistered:'Rejected: this signal is not registered for this provider. A field may have changed.',TooEarly:'Rejected: the signal window has not opened yet.',Expired:'Rejected: this signal has expired.',AlreadyUsed:'Rejected: this signal has already been used.',AlreadyRegistered:'Rejected: this signal is already registered.',InvalidWindow:'Rejected: registration must confirm before the use window begins.',InvalidSignal:'Rejected: invalid signal fields.'};
  if (messages[name]) return messages[name];
  if (error?.code === 'TIMEOUT' || error?.name === 'TimeoutError' || error?.name === 'AbortError') return 'The request timed out. Retry the query. If a transaction was submitted, check its existing hash before sending anything else.';
  if (error?.code === 4001 || error?.code === 'ACTION_REJECTED') return 'The wallet request was cancelled. No success was recorded.';
  return error?.shortMessage || error?.message || 'Request failed. Please retry.';
}
async function busy(button, operation, labelText='Loading…') {
  const label = button.textContent; button.disabled = true; button.textContent = labelText; button.setAttribute('aria-busy','true');
  try { await operation(); } catch (error) { notice(errorText(error)); } finally { button.disabled=false; button.textContent=label; button.removeAttribute('aria-busy'); }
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
function renderNodes(nodes=[], indices=[], reconstructed=true, events=[]) {
  $('nodes').innerHTML=Array.from({length:6},(_,i)=>{
    const node=nodes.find(n=>n.index===i);const status=node?.status||'';
    const filtered=events.some(e=>e.index===i && e.reason==='fragment_hash_mismatch');
    return `<div class="node ${esc(status)} ${indices.includes(i)?'selected':''}"><span class="fragment" aria-hidden="true">▤</span><strong>Fragment ${i+1}</strong><small>${indices.includes(i)?(reconstructed?'Used to reconstruct':'Valid · below threshold'):({available:'Available',corrupt:filtered?'Corrupt · filtered':'Corrupt',silent:'No response'}[status]||'Not prepared')}</small></div>`;
  }).join('');
}
function invalidateRecovery() {
  demoRevision.next();recoveredResult=null;
  $('recovery-output').hidden=true;$('recovery-output').innerHTML='';
  message('recovery-feedback','');
}
function renderDemo() {
  const ready=Boolean(demo.storage), locked=Boolean(demo.busy);
  const pending=ready && demo.draft!==null && demo.draft!==demo.storage.scenario;
  $('prepare-demo').hidden=ready;$('prepare-demo').disabled=locked;
  $('prepare-demo').textContent=demo.busy==='prepare'?'Preparing fragments…':'Prepare demo data';
  $('reset-demo').hidden=!ready&&!locked;
  $('failure-step').hidden=!ready;$('recover-step').hidden=!ready;
  $('failure-options').disabled=!ready||locked;
  for(const input of document.querySelectorAll('[name="scenario"]')) input.disabled=!ready||locked;
  $('apply-failure').disabled=!ready||locked||!pending;
  $('apply-failure').textContent=demo.busy==='failure'?'Applying failure…':'Simulate failure';
  $('run-recovery').disabled=!ready||locked||pending;
  $('run-recovery').textContent=demo.busy==='recover'?'Recovering files…':'Recover research files';
  $('recovery-lab').setAttribute('aria-busy',String(locked));
  for(const [id,kind] of [['prepare-demo','prepare'],['apply-failure','failure'],['run-recovery','recover']]) {
    if(demo.busy===kind) $(id).setAttribute('aria-busy','true');else $(id).removeAttribute('aria-busy');
  }
  $('bundle-files').hidden=!ready;$('node-legend').hidden=!ready;
  $('applied-condition').textContent=ready?`Current storage: ${conditionNames[demo.storage.scenario]} · ${demo.storage.available_fragments} / 6 intact · 3 required`:'Current storage: not prepared';
  $('recovery-condition').textContent=pending?'Selection not applied. Click Simulate failure before recovering.':ready?`Recover from: ${conditionNames[demo.storage.scenario]}. ${demo.storage.available_fragments} intact fragments available; 3 required.`:'Prepare the data first.';
  renderNodes(demo.storage?.nodes,recoveredResult?.valid_indices,recoveredResult?.accepted,recoveredResult?.events);
  $('node-caption').textContent=demo.busy==='recover'?'Running actual reconstruction and integrity checks…':recoveredResult?(recoveredResult.accepted?`${demo.storage.available_fragments} intact fragments available; ${recoveredResult.valid_fragments} collected and used to reconstruct the bundle.`:'Only two valid fragments were collected. Three are required; no recovered download is available.'):ready?`${demo.storage.available_fragments} intact fragments available; 3 needed. No reconstruction has run.${pending?' The new selection has not been applied.':''}`:'Prepare the demo data to create six storage fragments.';
  $('progress-prepare-status').textContent=ready?'Prepared':demo.busy==='prepare'?'Preparing…':'Start here';
  $('progress-failure-status').textContent=!ready?'Optional · after preparation':pending?'Selection not applied':demo.storage.scenario==='normal'?'Optional · storage intact':`Applied · ${conditionNames[demo.storage.scenario]}`;
  $('progress-recover-status').textContent=demo.busy==='recover'?'Recovering…':recoveredResult?(recoveredResult.accepted?'Recovered · snapshot checked':'Rejected · below threshold'):ready?(pending?'Apply the selection first':'Ready to recover'):'After preparation';
  const active=!ready?'prepare':pending||(!recoveredResult&&demo.storage.scenario==='normal'&&demo.busy!=='recover')?'failure':'recover';
  for(const step of ['prepare','failure','recover']) {
    const el=$(`progress-${step}`);if(step===active)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
  }
}
async function demoOperation(kind, operation) {
  if(demo.busy)return;
  const revision=demoRevision.next(), current=()=>demoRevision.current(revision);
  demo.busy=kind;renderDemo();
  const feedback={prepare:'prepare-feedback',failure:'failure-feedback',recover:'recovery-feedback'}[kind];
  message(feedback,{prepare:'Preparing the registered bundle and encoding six fragments…',failure:'Simulating missing responses and damaged fragment bytes…',recover:'Reconstructing and checking the supplied bundle…'}[kind]);
  try {await operation(current);}
  catch(e) {if(current())message(feedback,'Service unavailable: '+errorText(e)+' Retry the same action.','error-text');}
  finally {if(current()){demo.busy=null;renderDemo();}}
}
async function prepareDemo() {
  if(demo.storage||demo.busy)return;
  invalidateRecovery();
  return demoOperation('prepare',async current=>{
    const storage=await jsonFetch('/api/storage/normal');if(!current())return;
    demo.storage=storage;demo.draft=null;
    $('source-files').innerHTML=storage.files.map(file=>`<li><span>${esc(file.name)}</span><span>${esc(new Intl.NumberFormat('en-US').format(file.bytes))} bytes</span></li>`).join('');
    message('prepare-feedback','Prepared: six registered source files encoded into six intact fragments.','success-text');
    renderDemo();$('failure-heading').focus();
  });
}
function selectFailure(value) {
  if(!demo.storage||demo.busy||!['partial','insufficient'].includes(value))return;
  invalidateRecovery();demo.draft=value;
  message('failure-feedback',value===demo.storage.scenario?'This failure is already applied. Recover the current storage or choose another failure.':'Selection changed. Click Simulate failure to apply it; the nodes still show the current storage.');
  renderDemo();
}
async function applyFailure() {
  if(!demo.storage||demo.busy||!demo.draft||demo.draft===demo.storage.scenario)return;
  const scenario=demo.draft;invalidateRecovery();
  return demoOperation('failure',async current=>{
    const storage=await jsonFetch(`/api/storage/${scenario}`);if(!current())return;
    demo.storage=storage;
    message('failure-feedback',`Applied: ${conditionNames[scenario]}. ${storage.available_fragments} intact fragments remain. Run recovery to check the responses.`,scenario==='insufficient'?'':'success-text');
  });
}
function resetDemo() {
  invalidateRecovery();demo.storage=null;demo.draft=null;demo.busy=null;
  for(const input of document.querySelectorAll('[name="scenario"]'))input.checked=false;
  $('source-files').innerHTML='';message('prepare-feedback','');message('failure-feedback','');
  renderDemo();$('prepare-demo').focus();
}
function initDemo() {
  renderDemo();
  $('prepare-demo').onclick=prepareDemo;$('apply-failure').onclick=applyFailure;
  $('reset-demo').onclick=resetDemo;$('run-recovery').onclick=runRecovery;
  for(const input of document.querySelectorAll('[name="scenario"]'))input.onchange=()=>selectFailure(input.value);
}
async function runRecovery() {
  if(!demo.storage||demo.busy||(demo.draft!==null&&demo.draft!==demo.storage.scenario))return;
  const scenario=demo.storage.scenario;invalidateRecovery();
  return demoOperation('recover',async current=>{
    const result=await jsonFetch(`/api/recover/${scenario}`);if(!current())return;recoveredResult=result;
    $('recovery-feedback').textContent=result.accepted?'Recovery completed. Snapshot integrity checks passed.':'Expected rejection: only two valid fragments remain; three are required.';
    const box=$('recovery-output');box.hidden=false;
    box.innerHTML=`<div class="result-head"><h2>${result.accepted?'Research bundle recovered':'Recovery safely rejected'}</h2><span class="status-label ${result.accepted?'':'fail'}">${result.accepted?'Verified against snapshot':'Insufficient valid fragments'}</span></div>
      <div class="result-metrics"><div class="metric"><b>${result.valid_fragments} / ${result.required_fragments}</b><span>Collected valid fragments / required</span></div><div class="metric"><b>${result.accepted?'Match':'Not recovered'}</b><span>Saved manifest fingerprint</span></div><div class="metric"><b>${result.completion_time===null?'—':result.completion_time+' ms'}</b><span>Simulated service time</span></div></div>
      ${result.accepted?`<p class="helper">Reconstructed manifest SHA-256</p><div class="hash">${esc(result.reconstructed_manifest_hash)}</div><div class="button-row"><a class="button primary" href="${esc(api(result.download_url))}">Download recovered files</a><button id="check-recovered-live" class="button secondary">Check against live Sepolia</button></div><p id="live-recovery-status" class="helper">Recovery checked the saved registry snapshot. Live Sepolia has not been queried for this result.</p>`:'<p>There are not enough distinct valid fragments to rebuild the file. The service does not substitute the original bundle for a failed recovery.</p>'}
      <button id="download-recovery-report" class="button secondary" style="margin-top:16px">Download recovery report</button><details><summary>Inspect execution evidence</summary><pre>${esc(JSON.stringify(result,null,2))}</pre></details>`;
    $('download-recovery-report').onclick=()=>download(`recovery-${scenario}.json`,result);
    if(result.accepted) $('check-recovered-live').onclick=()=>busy($('check-recovered-live'),async()=>{
      const status=$('live-recovery-status'); status.textContent='Reading Sepolia…';
      try {const live=await jsonFetch('/api/registry');if(!current())return;const matches=live.manifest_hash.toLowerCase()===result.reconstructed_manifest_hash.toLowerCase();status.textContent=matches?`Live match at Sepolia block ${live.block_number}.`:'Mismatch: recovered fingerprint differs from the live record.';status.className=`helper ${matches?'success-text':'error-text'}`;}catch(e){if(current()){status.textContent=errorText(e);status.className='helper error-text';}}
    });
  });
}
async function verifyFile() {
  const revision=manifestRevision.next();
  const current=()=>manifestRevision.current(revision);
  notice('');const file=$('manifest-file').files[0];if(!file) throw new Error('Choose a manifest.json file first.');
  if(file.size>2*1024*1024) throw new Error('Manifest must be no larger than 2 MB.');
  $('verify-feedback').textContent='Calculating this file’s fingerprint…';
  const bytes=await file.arrayBuffer();const fingerprint='0x'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(!current())return;
  $('verify-feedback').textContent='Querying the live Sepolia registry…';
  const box=$('verify-output');box.hidden=false;box.innerHTML='<p>File fingerprint calculated. Reading the live Sepolia registry…</p>';
  try {
    const live=await jsonFetch('/api/registry');const matches=fingerprint.toLowerCase()===live.manifest_hash.toLowerCase();
    if(!current())return;
    $('verify-feedback').textContent=matches?'Live version check completed: match.':'Live version check completed: mismatch.';
    const report={schema_version:'browser-manifest-check-v1',filename:file.name,bytes:file.size,calculated_sha256:fingerprint,registered_sha256:live.manifest_hash,matches,registry:live,scope:'manifest bytes only; not a full bundle or backtest verification'};
    box.innerHTML=`<div class="result-head"><h2>${matches?'Registered version confirmed':'File does not match'}</h2><span class="status-label ${matches?'':'fail'}">${matches?'Live Sepolia match':'Mismatch'}</span></div><p class="helper">Your file SHA-256</p><div class="hash">${esc(fingerprint)}</div><p class="helper">Live registered SHA-256</p><div class="hash">${esc(live.manifest_hash)}</div><p class="helper">Queried at block ${live.block_number}. This check covers the manifest bytes only.</p><div class="button-row"><button id="download-verification" class="button secondary">Download check report</button><a href="${explorer}/address/${config.registry_address}" target="_blank" rel="noopener" class="text-link">Inspect public registry</a></div>`;
    $('download-verification').onclick=()=>download('manifest-check.json',report);
  }catch(e){if(!current())return;$('verify-feedback').textContent='Live check did not complete. Use Verify against Sepolia to retry.';box.innerHTML=`<h2>Live verification unavailable</h2><p>${esc(errorText(e))}</p><p class="helper">Calculated locally; not verified on chain</p><div class="hash">${esc(fingerprint)}</div>`;}
}

// Wallet mutations and contract changes share a lock. Read-only recovery stays independent.
let activeOperation = null, walletEpoch = 0, connecting = false, wrongNetwork = false;
let checkedAddress = null, gateCheckEpoch = 0, recordView = null, refreshing = false;
const gateKey = 'signal-archive-gate', pendingKey = 'signal-archive-pending-tx';
let pendingTx = null;
try { pendingTx = JSON.parse(localStorage.getItem(pendingKey) || 'null'); } catch (_) { localStorage.removeItem(pendingKey); }
if (pendingTx && (!E.isHexString(pendingTx.hash,32) || !E.isAddress(pendingTx.gate))) pendingTx=null;
const rpc = () => readProvider();
let publicProvider;
function readProvider() {
  if(!publicProvider){const request=new E.FetchRequest(config.rpc_url);request.timeout=20000;publicProvider=new E.JsonRpcProvider(request,11155111,{staticNetwork:true,batchMaxCount:1});}
  return publicProvider;
}
function selection() { return UI.gateSelection(config.gate_address,localStorage.getItem(gateKey)); }
function gateAddress() {
  const address=selection().address;
  if(!address || !E.isAddress(address)) throw new Error('No gate address is configured. A maintainer can configure the shared gate in Advanced setup.');
  return E.getAddress(address);
}
function message(id,text,kind='') {
  const box=$(id);box.textContent=text;box.className=`helper feedback ${kind}`;
}
function updateControls() {
  const locked=Boolean(activeOperation || pendingTx);
  for(const id of ['register-signal','use-signal','deploy-gate','set-gate','default-gate']) if($(id)) $(id).disabled=locked;
  $('connect-wallet').disabled=Boolean(activeOperation);
  $('signal-asset').disabled=locked;$('signal-action').disabled=locked;
  $('signal-ticket').readOnly=locked;$('import-ticket').disabled=locked;
  for(const id of ['inspect-signal','tamper-signal','lookup-record']) $(id).disabled=Boolean(activeOperation);
  if(recordView && recordView.input === $('signal-ticket').value && UI.sameAddress(recordView.gate,selection().address)) {
    const unavailable=recordView.state!=='ready' || Boolean(recordView.stale);
    $('use-signal').disabled=locked || unavailable;
  }
  $('connect-wallet').textContent=connecting?'Connecting…':wrongNetwork?'Switch to Sepolia':account?short(account):'Connect wallet';
  $('wallet-status').textContent=wrongNetwork?'Wrong network · Sepolia required':account?`Connected · ${account}`:'Not connected · public checks need no wallet';
}
async function operate(id,output,fn) {
  if(activeOperation) return;
  if(pendingTx && ['register-signal','use-signal','deploy-gate','set-gate','default-gate'].includes(id)) {
    message(output,'A submitted transaction is unresolved. Check its receipt below before starting another transaction.','error-text');return;
  }
  const button=$(id),label=button.textContent;
  activeOperation=id;button.setAttribute('aria-busy','true');button.textContent='Checking…';updateControls();
  try {await fn();}
  catch(e){message(output,errorText(e),'error-text');$(output).focus({preventScroll:true});}
  finally {activeOperation=null;button.removeAttribute('aria-busy');button.textContent=label;updateControls();}
}
async function checkedGate(runner,address=gateAddress()) {
  const provider=runner.provider||runner;
  if((await provider.getNetwork()).chainId!==11155111n)throw new Error('Switch your wallet to Sepolia, then retry.');
  const code=await provider.getCode(address);
  if(code==='0x')throw new Error('No contract exists at this Sepolia address. Check the address and retry.');
  if(E.keccak256(code)!==config.gate_runtime_hash)throw new Error('The contract code does not match this platform’s SignalGate. Check the address; do not use the research registry address.');
  const gate=new E.Contract(address,config.gate_abi,runner);
  await gate.getRecord(E.ZeroAddress,E.ZeroHash);
  return gate;
}
async function verifyGate() {
  const epoch=++gateCheckEpoch,address=selection().address;checkedAddress=null;
  message('gate-check','Address provided · checking contract code on Sepolia…');
  try {
    await checkedGate(rpc(),address);
    if(epoch!==gateCheckEpoch)return;
    checkedAddress=address;message('gate-check','Contract code and record interface verified on Sepolia.','success-text');
  } catch(e) {
    if(epoch!==gateCheckEpoch)return;
    message('gate-check','Contract check incomplete: '+errorText(e)+' Use Retry contract check.','error-text');
  }
}
async function refreshWallet() {
  const epoch=++walletEpoch;signer=null;account=null;wallet=null;wrongNetwork=false;updateControls();
  if(!window.ethereum){updateControls();return;}
  try {
    const [accounts,chain]=await Promise.all([window.ethereum.request({method:'eth_accounts'}),window.ethereum.request({method:'eth_chainId'})]);
    if(epoch!==walletEpoch)return;
    wrongNetwork=accounts.length>0 && Number(chain)!==11155111;
    if(accounts.length)account=E.getAddress(accounts[0]);
    if(account && !wrongNetwork) {
      const provider=new E.BrowserProvider(window.ethereum);
      const nextSigner=await provider.getSigner(account);
      if(epoch!==walletEpoch)return;
      wallet=provider;signer=nextSigner;
    }
  } catch(e) {if(epoch===walletEpoch)message('wallet-feedback','Wallet status unavailable. Reconnect to retry.');}
  finally {if(epoch===walletEpoch)updateControls();}
}
async function connect() {
  if(!window.ethereum)throw new Error('Open this website in a browser with an Ethereum wallet extension. Recovery and version checks need no wallet.');
  connecting=true;updateControls();message('wallet-feedback','Waiting for wallet connection and Sepolia approval…');
  try {
    await window.ethereum.request({method:'eth_requestAccounts'});
    if(Number(await window.ethereum.request({method:'eth_chainId'}))!==11155111){
      try {await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:'0xaa36a7'}]});}
      catch(e){if(e.code===4902)await window.ethereum.request({method:'wallet_addEthereumChain',params:[{chainId:'0xaa36a7',chainName:'Sepolia',nativeCurrency:{name:'Sepolia ETH',symbol:'ETH',decimals:18},rpcUrls:[config.rpc_url],blockExplorerUrls:[explorer]}]});else throw e;}
    }
    await refreshWallet();
    if(!signer || wrongNetwork)throw new Error('Wallet is not ready on Sepolia. Connect the intended account and retry.');
    message('wallet-feedback',`Connected on Sepolia: ${account}`,'success-text');
  } finally {connecting=false;updateControls();}
}
async function signingGate() {
  if(!signer || wrongNetwork)await connect();
  await refreshWallet();
  if(!signer || wrongNetwork)throw new Error('Wallet changed. Connect the intended account on Sepolia, then retry.');
  const epoch=walletEpoch,gate=await checkedGate(signer);
  if(epoch!==walletEpoch)throw new Error('Wallet changed during the check. Please retry with the current account.');
  return gate;
}
function parsedTicket() {
  let value;
  try {value=JSON.parse($('signal-ticket').value);}catch(_){throw new Error('Ticket is not valid JSON. Import the original ticket or fix the text. Your input has been kept.');}
  return UI.validateTicket(value,E);
}
function ticket() {
  const value=parsedTicket();
  if(!UI.sameAddress(value.gate_address,gateAddress()))throw new Error('This ticket belongs to another contract. Your ticket has been kept. Use its original contract in Advanced setup, or register a new signal on the site default.');
  return value;
}
const argsOf=t=>[t.nonce,t.asset,t.action,t.valid_from,t.valid_until];
function invalidateRecord() {recordRevision.next();recordView=null;message('signal-state','Check the public record to read this ticket’s current chain status.');message('signal-countdown','');updateControls();}
function ticketFeedback() {
  invalidateRecord();
  if(!$('signal-ticket').value.trim()){message('ticket-feedback','Register a signal or import its saved ticket.');return;}
  try {ticket();message('ticket-feedback','Ticket fields are valid. Check its public record before use.');}
  catch(e){message('ticket-feedback',errorText(e),'error-text');}
}
function saveTicket(t) {
  $('signal-ticket').value=JSON.stringify(t,null,2);localStorage.setItem('signal-archive-ticket',$('signal-ticket').value);ticketFeedback();
}
function txOutput() {
  const box=$('transaction-status');
  if(!pendingTx){box.hidden=true;return;}
  box.hidden=false;
  box.innerHTML=`<strong>${esc(pendingTx.kind)} transaction submitted</strong><p><a href="${explorer}/tx/${esc(pendingTx.hash)}" target="_blank" rel="noopener">${esc(pendingTx.hash)}</a></p><p id="tx-stage">Waiting for chain confirmation. Do not send again.</p><button id="check-pending" class="button secondary">Check transaction receipt</button>`;
  $('check-pending').onclick=()=>operate('check-pending','signal-output',async()=>{
    const receipt=await rpc().getTransactionReceipt(pendingTx.hash);
    if(!receipt){message('tx-stage','Still pending or not yet found by this RPC. Check Etherscan or retry this query; no new transaction has been sent.');return;}
    await finishTransaction(receipt);
  });
}
async function finishTransaction(receipt) {
  const tx=pendingTx;if(!tx)return;
  if(receipt.status===1 && tx.kind==='Deployment' && receipt.contractAddress) {
    localStorage.setItem(gateKey,receipt.contractAddress);localStorage.setItem('signal-archive-deployment-tx',tx.hash);renderDeployment();ticketFeedback();
  }
  pendingTx=null;localStorage.removeItem(pendingKey);
  if(tx.kind==='Registration')message('register-feedback',receipt.status===1?'Registration confirmed. Download the ticket and check its use window.':'Registration failed. Inspect the receipt, then register a new signal.',receipt.status===1?'success-text':'error-text');
  message('tx-stage',receipt.status===1?`Confirmed successfully in block ${receipt.blockNumber}.`:`Transaction failed in block ${receipt.blockNumber}. Inspect the existing receipt before retrying.`,receipt.status===1?'success-text':'error-text');
  $('check-pending').hidden=true;updateControls();
  if(receipt.status===1 && tx.kind!=='Deployment') {
    // A changed account/ticket must never receive the previous ticket's state.
    try {await inspectSignal();}catch(e){message('signal-output','Transaction confirmed. Record refresh unavailable: '+errorText(e));}
  }
}
async function trackTransaction(tx,kind,gate) {
  pendingTx={hash:tx.hash,kind,gate};localStorage.setItem(pendingKey,JSON.stringify(pendingTx));txOutput();updateControls();
  try {
    const receipt=await tx.wait(1,90000);
    if(receipt)await finishTransaction(receipt);
  } catch(e) {
    // Hash remains visible and survives reload. Never automatically resend a timed-out transaction.
    if(e.receipt && e.receipt.hash===tx.hash){await finishTransaction(e.receipt);return;}
    message('tx-stage','Confirmation was not established. '+errorText(e)+' Check transaction receipt or Etherscan.','error-text');
  }
}
async function registerSignal() {
  const gate=await signingGate(),provider=await gate.runner.getAddress();
  const block=await gate.runner.provider.getBlock('latest');
  const t={schema_version:'signal-gate-ticket-v1',chain_id:11155111,gate_address:await gate.getAddress(),provider,nonce:E.hexlify(E.randomBytes(32)),asset:E.encodeBytes32String($('signal-asset').value),action:Number($('signal-action').value),valid_from:block.timestamp+120,valid_until:block.timestamp+1920};
  t.commitment=await gate.hashSignal(t.provider,...argsOf(t));saveTicket(t);
  message('register-feedback','Waiting for wallet confirmation. The ticket is saved in this browser; download a copy.');
  const tx=await gate.register(t.commitment,t.valid_from,t.valid_until);
  t.registration_tx=tx.hash;saveTicket(t);message('register-feedback','Registration submitted. Follow its confirmation below.');
  await trackTransaction(tx,'Registration',t.gate_address);
}
const stateLabels={unregistered:'Not registered · confirm registration or check the original ticket.',waiting:'Waiting · the use window has not opened.',ready:'Ready · chain time is inside the use window.',expired:'Expired · register a new signal; editing the ticket cannot extend its window.',used:'Already used · this signal can be consumed only once.'};
async function inspectSignal() {
  const revision=recordRevision.next(),input=$('signal-ticket').value,t=ticket(),address=gateAddress();
  recordView={input,gate:address,state:'checking'};
  message('signal-state','Checking the current chain status…');updateControls();
  message('signal-output','Reading the ticket’s public record from Sepolia…');
  try {
  const gate=await checkedGate(rpc(),address),hash=await gate.hashSignal(t.provider,...argsOf(t));
  const [record,block]=await Promise.all([gate.getRecord(t.provider,hash),rpc().getBlock('latest')]);
  if(!recordRevision.current(revision) || input!==$('signal-ticket').value || !UI.sameAddress(address,selection().address))return;
  recordView={input,gate:address,state:UI.recordState(record,block.timestamp),record,chainTime:block.timestamp,readAt:performance.now(),recheckAt:0};
  message('signal-state',stateLabels[recordView.state],recordView.state==='ready'?'success-text':'');
  message('signal-output',`Provider: ${t.provider}\nCommitment: ${hash}\nRead from Sepolia block ${block.number}. Use window: ${new Date(t.valid_from*1000).toLocaleString()} – ${new Date(t.valid_until*1000).toLocaleString()}.`);
  $('lookup-provider').value=t.provider;$('lookup-commitment').value=hash;updateControls();countdown();
  }catch(e){
    if(recordRevision.current(revision)){recordView={input,gate:address,state:'unavailable'};message('signal-state','Current chain status unavailable. Click Check public record to retry.','error-text');updateControls();}
    throw e;
  }
}
function countdown() {
  if(!recordView)return;
  const view=recordView;if(!['waiting','ready'].includes(view.state))return;
  const now=performance.now(),estimate=view.chainTime+(now-view.readAt)/1000;
  const boundary=view.state==='waiting'?Number(view.record.validFrom):Number(view.record.validUntil)+1;
  const seconds=Math.max(0,Math.ceil(boundary-estimate));
  $('signal-countdown').textContent=seconds?`Approximately ${Math.floor(seconds/60)}m ${seconds%60}s until ${view.state==='waiting'?'the window opens':'expiry'}. Estimate only; Sepolia decides.`:'Time boundary reached; checking Sepolia. This estimate does not authorize use.';
  if(seconds===0){
    // Disable use until a fresh block confirms readiness; failed reads remain retryable.
    view.stale=true;updateControls();
    if(!activeOperation && !refreshing && now>=view.recheckAt){
      refreshing=true;view.recheckAt=now+15000;
      inspectSignal().catch(e=>{message('signal-state','Chain refresh unavailable. Click Check public record to retry. '+errorText(e),'error-text');}).finally(()=>{refreshing=false;});
    }
  }
}
async function useSignal(tamper=false) {
  const t=ticket();
  if(tamper){
    const gate=await checkedGate(rpc()),args=argsOf(t);args[2]=(args[2]+1)%3;
    try {await gate.consume.staticCall(...args,{from:t.provider});message('signal-output','The changed action would be accepted; it may have been independently registered. Read-only simulation; no transaction sent.');}
    catch(e){if(e.code==='CALL_EXCEPTION' && e.revert?.name)message('signal-output','Expected contract rejection. '+errorText(e)+' Read-only simulation; no test ETH spent.','success-text');else throw e;}
    return;
  }
  // Always query the chain again. Browser countdowns never grant permission.
  await inspectSignal();if(!recordView || recordView.stale || recordView.state!=='ready')throw new Error(stateLabels[recordView?.state]||'Read the current public record before using this ticket.');
  const gate=await signingGate();
  if(!UI.sameAddress(t.provider,await gate.runner.getAddress()))throw new Error('This ticket belongs to another wallet. Switch to its provider account, then retry.');
  await gate.consume.staticCall(...argsOf(t));
  message('signal-output','Preflight passed. Waiting for wallet confirmation of simulated use; no assets are traded.');
  const tx=await gate.consume(...argsOf(t));await trackTransaction(tx,'Signal use',t.gate_address);
}
async function lookupRecord() {
  const provider=$('lookup-provider').value.trim(),hash=$('lookup-commitment').value.trim();
  if(!E.isAddress(provider)||!E.isHexString(hash,32))throw new Error('Enter a valid provider address and a 32-byte commitment.');
  const gate=await checkedGate(rpc());
  const [record,block]=await Promise.all([gate.getRecord(provider,hash),rpc().getBlock('latest')]);
  message('lookup-feedback',`${stateLabels[UI.recordState(record,block.timestamp)]}\nProvider: ${provider}\nRead at Sepolia block ${block.number}. This lookup does not replace your saved ticket.`);
}
function renderDeployment() {
  const {address,custom}=selection();++gateCheckEpoch;checkedAddress=null;
  $('gate-deployment').innerHTML=`<div class="card-heading"><div><div class="eyebrow">SIGNAL GATE · SEPOLIA</div><h2>${custom?'Custom contract in this browser':'Site-shared Sepolia gate contract'}</h2></div><span class="small-tag">No funds held</span></div>
    <p class="helper">${custom?'This browser is using a custom contract. Other visitors still use the site default.':'All visitors can use this shared contract with their own wallets. You do not need to enter an address or deploy a contract.'}</p>
    ${address?`<div class="hash">${esc(address)}</div><div class="button-row"><button id="copy-gate" class="button secondary">Copy address</button><a class="text-link" href="${explorer}/address/${esc(address)}" target="_blank" rel="noopener">View on Etherscan</a>${custom?'<button id="default-gate" class="button secondary">Use site default</button>':''}</div>`:'<p>No shared address is configured. A maintainer must complete setup.</p>'}
    <p id="gate-feedback" class="helper feedback" role="status" tabindex="-1"></p><p id="gate-check" class="helper feedback" role="status">${address?'Address provided · not yet checked':'No contract address provided'}</p>${address?'<button id="retry-gate" class="button secondary">Retry contract check</button>':''}
    <details><summary>Advanced setup</summary><p class="helper">For developers and other deployments only. Custom addresses affect this browser. To change the shared default, a maintainer sets SIGNAL_GATE_ADDRESS in Render and deploys the service.</p>
    <div class="deploy-input"><label class="field">Custom Sepolia gate address<input id="gate-address" placeholder="0x…" value="${esc(address||'')}" spellcheck="false" autocomplete="off"></label><button id="set-gate" class="button secondary">Check and save</button></div>
    <div class="deployment-actions"><button id="deploy-gate" class="button secondary">Deploy gate with wallet</button><button id="export-deployment" class="button secondary">Download deployment details</button></div></details>`;
  if(address){
    $('copy-gate').onclick=async()=>{try{await navigator.clipboard.writeText(address);message('gate-feedback','Address copied.','success-text');}catch(_){message('gate-feedback','Copy unavailable. Select and copy the full address shown above.','error-text');}};
    $('retry-gate').onclick=()=>busy($('retry-gate'),verifyGate,'Checking contract…');
    verifyGate();
  }
  if(custom)$('default-gate').onclick=()=>operate('default-gate','gate-feedback',async()=>{
    localStorage.removeItem(gateKey);renderDeployment();ticketFeedback();message('gate-feedback','Site default restored. Your saved ticket has been kept.','success-text');
  });
  $('set-gate').onclick=()=>operate('set-gate','gate-feedback',async()=>{
    const next=$('gate-address').value.trim();if(!E.isAddress(next))throw new Error('Enter a valid Sepolia contract address. Your input has been kept.');
    message('gate-feedback','Checking the contract before saving…');
    await checkedGate(rpc(),E.getAddress(next));
    if(UI.sameAddress(next,config.gate_address))localStorage.removeItem(gateKey);else localStorage.setItem(gateKey,E.getAddress(next));
    renderDeployment();ticketFeedback();message('gate-feedback','Contract checked and address selection saved for this browser.','success-text');
  });
  $('deploy-gate').onclick=()=>operate('deploy-gate','gate-feedback',async()=>{
    if(!confirm('Deploy another SignalGate on Sepolia using test ETH? Visitors normally use the existing site-shared contract.'))return;
    await signingGateForDeployment();
    message('gate-feedback','Waiting for wallet confirmation of deployment…');
    const factory=new E.ContractFactory(config.gate_abi,config.gate_bytecode,signer),gate=await factory.deploy();
    await trackTransaction(gate.deploymentTransaction(),'Deployment',await gate.getAddress());
  });
  $('export-deployment').onclick=()=>{try{download('signal-gate.sepolia.json',{chain_id:11155111,contract_address:gateAddress(),deployment_tx:localStorage.getItem('signal-archive-deployment-tx')||null});message('gate-feedback','Deployment details download started.','success-text');}catch(e){message('gate-feedback',errorText(e),'error-text');}};
  updateControls();
}
async function signingGateForDeployment(){if(!signer || wrongNetwork)await connect();await refreshWallet();if(!signer)throw new Error('Connect the intended wallet on Sepolia.');}
async function init() {
  route();initDemo();window.addEventListener('hashchange',route);
  try {
    config=await jsonFetch('/api/config');if(!E || !UI)throw new Error('The local browser libraries did not load. Refresh this page.');
    $('registry-link').href=`${explorer}/address/${config.registry_address}`;
    $('signal-ticket').value=localStorage.getItem('signal-archive-ticket')||'';
    renderDeployment();ticketFeedback();txOutput();updateControls();
    $('connect-wallet').onclick=()=>operate('connect-wallet','wallet-feedback',connect);
    $('manifest-file').onchange=()=>{
      manifestRevision.next();$('verify-output').hidden=true;$('verify-output').innerHTML='';
      message('verify-feedback',$('manifest-file').files[0]?'File changed. Verify this file to obtain a new result.':'Choose a manifest to begin.');
    };
    $('verify-file').onclick=()=>busy($('verify-file'),async()=>{try{await verifyFile();}catch(e){message('verify-feedback',errorText(e),'error-text');}},'Verifying file…');
    for(const [id,output,fn] of [['register-signal','register-feedback',registerSignal],['inspect-signal','signal-output',inspectSignal],['use-signal','signal-output',()=>useSignal(false)],['tamper-signal','signal-output',()=>useSignal(true)],['lookup-record','lookup-feedback',lookupRecord]])$(id).onclick=()=>operate(id,output,fn);
    $('signal-ticket').oninput=()=>{localStorage.setItem('signal-archive-ticket',$('signal-ticket').value);ticketFeedback();};
    $('save-ticket').onclick=()=>{try{const t=parsedTicket();download('signal-ticket.json',t);message('ticket-feedback','Ticket download started. Keep this file to check or use the same signal.','success-text');}catch(e){message('ticket-feedback',errorText(e),'error-text');}};
    $('import-ticket').onchange=async()=>{
      const file=$('import-ticket').files[0];if(!file)return;
      try{if(file.size>16384)throw new Error('Ticket exceeds 16 KB. Choose the original signal ticket.');
        const text=await file.text();if(activeOperation || pendingTx)throw new Error('Finish checking the pending operation before importing a different ticket.');
        $('signal-ticket').value=text;localStorage.setItem('signal-archive-ticket',text);ticketFeedback();ticket();message('ticket-feedback','Ticket imported. Check its public record before use.','success-text');
      }catch(e){message('ticket-feedback',errorText(e),'error-text');}
      finally{$('import-ticket').value='';}
    };
    if(window.ethereum){
      const changed=()=>{refreshWallet();message('wallet-feedback','Wallet account or network changed. Current identity is being checked.');};
      window.ethereum.on('accountsChanged',changed);window.ethereum.on('chainChanged',changed);window.ethereum.on('disconnect',changed);
      await refreshWallet();
    }
    setInterval(countdown,1000);
  }catch(e){notice('Platform initialization failed: '+errorText(e));}
}
init();

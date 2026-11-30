const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {test}=require('node:test'),ethers=require('ethers'),UI=require('../web/src/ui-state.js');
const A='0xf20A5732a3315139B3a24Fa1D27722970Da4fae0',B='0x0000000000000000000000000000000000000001',G='0xc800ee983E46421039F2701c9edF0Bb0627F1036';
const ticket=()=>({schema_version:'signal-gate-ticket-v1',chain_id:11155111,gate_address:G,provider:A,nonce:ethers.ZeroHash,asset:ethers.encodeBytes32String('BTCUSDT'),action:0,valid_from:100,valid_until:200});
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject};}
function harness(){
  const elements=new Map(),storage=new Map(),events={};
  function element(id){
    if(elements.has(id))return elements.get(id);
    const e={id,value:'',textContent:'',hidden:false,disabled:false,files:[],className:'',dataset:{},classList:{toggle(){}},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},focus(){this.focused=true;},click(){},get innerHTML(){return this.html||'';},set innerHTML(v){this.html=v;for(const m of v.matchAll(/id="([^"]+)"/g))element(m[1]);}};
    elements.set(id,e);return e;
  }
  const html=fs.readFileSync('web/src/index.html','utf8');for(const m of html.matchAll(/id="([^"]+)"/g))element(m[1]);
  const scenarios=['partial','insufficient'].map(value=>Object.assign(element('scenario-'+value),{value,checked:false}));
  element('signal-action').value='0';element('signal-asset').value='BTCUSDT';
  const chain={chainId:11155111n,accounts:[A],timestamp:150,record:{registeredAt:50n,validFrom:100n,validUntil:200n,used:false},receipt:null,code:'0x6000'};
  class Provider{getNetwork(){return Promise.resolve({chainId:chain.chainId});}getCode(){return Promise.resolve(chain.code);}getBlock(){return Promise.resolve({timestamp:chain.timestamp,number:50});}getTransactionReceipt(){return Promise.resolve(chain.receipt);}async getSigner(a){return {provider:this,getAddress:async()=>a};}}
  class Contract{constructor(address,abi,runner){this.runner=runner;this.address=address;
    this.consume=async()=>{chain.consumeCount=(chain.consumeCount||0)+1;return {hash:'0x'+'cd'.repeat(32),wait:async()=>{chain.record.used=true;return {status:1,blockNumber:55};}};};this.consume.staticCall=async()=>{};
    this.register=async()=>({hash:'0x'+'ef'.repeat(32),wait:async()=>({status:1,blockNumber:55})});}getRecord(){return Promise.resolve(chain.record);}hashSignal(){return Promise.resolve(ethers.ZeroHash);}getAddress(){return Promise.resolve(this.address);}}
  const ethereum={on(name,fn){events[name]=fn;},async request({method}){if(method==='eth_accounts'||method==='eth_requestAccounts')return chain.accounts;if(method==='eth_chainId')return '0x'+chain.chainId.toString(16);if(method==='wallet_switchEthereumChain'){chain.chainId=11155111n;events.chainChanged?.();return;}throw Error(method);}};
  const context=vm.createContext({console,window:{ethers:{...ethers,JsonRpcProvider:Provider,BrowserProvider:Provider,Contract},SignalUI:UI,ethereum,addEventListener(){}},document:{getElementById:element,querySelectorAll:selector=>selector==='[name="scenario"]'?scenarios:[],querySelector:()=>scenarios.find(e=>e.checked),createElement:()=>element('download-link')},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},location:{hash:'#signals'},navigator:{clipboard:{writeText:async()=>{}}},performance:{now:()=>1000},setInterval(){},setTimeout(){},URL,Blob,AbortSignal,crypto:require('node:crypto').webcrypto,confirm:()=>false,fetch:async()=>{throw Error('offline');}});
  const source=fs.readFileSync('web/src/app.js','utf8').replace(/init\(\);\s*$/,'');vm.runInContext(source,context);
  vm.runInContext(`config={gate_address:'${G}',gate_runtime_hash:E.keccak256('0x6000'),gate_abi:[],rpc_url:'test',registry_address:'${G}'};`,context);
  return{element,storage,chain,context,events,run:s=>vm.runInContext(s,context),set:(k,v)=>context[k]=v};
}
test('chain-time boundaries: unregistered, waiting, inclusive window, used and expired',()=>{
  const r={registeredAt:1n,validFrom:100n,validUntil:200n,used:false};
  assert.equal(UI.recordState(r,99),'waiting');assert.equal(UI.recordState(r,100),'ready');assert.equal(UI.recordState(r,200),'ready');assert.equal(UI.recordState(r,201),'expired');assert.equal(UI.recordState({...r,used:true},150),'used');assert.equal(UI.recordState({...r,registeredAt:0n},150),'unregistered');
});
test('shared default needs no override; reset retains another-contract ticket and explains mismatch',async()=>{
  const h=harness();h.storage.set('signal-archive-gate',B);h.element('signal-ticket').value=JSON.stringify({...ticket(),gate_address:B});h.storage.set('signal-archive-ticket',h.element('signal-ticket').value);
  h.run('renderDeployment()');assert.match(h.element('gate-deployment').innerHTML,/Custom contract in this browser/);
  await h.element('default-gate').onclick();assert.equal(h.storage.has('signal-archive-gate'),false);assert.match(h.element('gate-deployment').innerHTML,/Site-shared Sepolia/);assert.match(h.element('ticket-feedback').textContent,/another contract/);assert.equal(JSON.parse(h.storage.get('signal-archive-ticket')).gate_address,B);
});
test('failed code check never saves an alternative address or reports success',async()=>{
  const h=harness();h.run('renderDeployment()');h.chain.code='0x';h.element('gate-address').value=B;await h.element('set-gate').onclick();assert.equal(h.storage.has('signal-archive-gate'),false);assert.equal(h.element('gate-address').value,B);assert.match(h.element('gate-feedback').textContent,/No contract/);await h.run('verifyGate()');assert.match(h.element('gate-check').textContent,/incomplete/);
});
test('wallet refresh follows new account, wrong network, disconnect and rejects stale asynchronous reads',async()=>{
  const h=harness();await h.run('refreshWallet()');assert.equal(h.run('account'),A);h.chain.accounts=[B];await h.run('refreshWallet()');assert.equal(h.run('account'),ethers.getAddress(B));h.chain.chainId=1n;await h.run('refreshWallet()');assert.equal(h.run('signer'),null);assert.match(h.element('connect-wallet').textContent,/Switch to Sepolia/);h.chain.accounts=[];await h.run('refreshWallet()');assert.equal(h.run('account'),null);
  const d=deferred();h.context.oldAccounts=d.promise;h.run("window.ethereum.request=({method})=>method==='eth_accounts'?oldAccounts:Promise.resolve('0xaa36a7')");const old=h.run('refreshWallet()');h.run("window.ethereum.request=({method})=>Promise.resolve(method==='eth_accounts'?[]:'0xaa36a7')");await h.run('refreshWallet()');d.resolve([A]);await old;assert.equal(h.run('account'),null);
});
test('wallet cancellation stays local and operation lock prevents duplicate dispatch',async()=>{
  const h=harness(),d=deferred();h.set('operation',()=>d.promise);let count=0;h.set('duplicate',async()=>{count++;});const first=h.run("operate('register-signal','register-feedback',operation)");assert.equal(h.element('use-signal').disabled,true);await h.run("operate('register-signal','register-feedback',duplicate)");assert.equal(count,0);d.resolve();await first;
  h.set('cancel',async()=>{throw{code:4001};});await h.run("operate('register-signal','register-feedback',cancel)");assert.match(h.element('register-feedback').textContent,/cancelled/);assert.equal(h.run('activeOperation'),null);
});
test('submitted transaction timeout retains clickable hash, persists and blocks resend; receipt query resolves it',async()=>{
  const h=harness(),hash='0x'+'ab'.repeat(32);h.set('tx',{hash,wait:async()=>{throw{code:'TIMEOUT'};}});await h.run(`trackTransaction(tx,'Registration','${G}')`);assert.match(h.element('transaction-status').innerHTML,new RegExp('/tx/'+hash));assert.equal(JSON.parse(h.storage.get('signal-archive-pending-tx')).hash,hash);assert.equal(h.element('register-signal').disabled,true);assert.match(h.element('tx-stage').textContent,/not established/);
  h.chain.receipt={status:0,blockNumber:55};await h.element('check-pending').onclick();assert.equal(h.storage.has('signal-archive-pending-tx'),false);assert.match(h.element('tx-stage').textContent,/failed/);assert.equal(h.element('register-signal').disabled,false);
});
test('ticket chain states disable known unavailable use; malformed ticket text is kept',async()=>{
  const h=harness();h.element('signal-ticket').value=JSON.stringify(ticket());h.chain.timestamp=99;await h.run('inspectSignal()');assert.equal(h.element('use-signal').disabled,true);assert.match(h.element('signal-state').textContent,/Waiting/);h.chain.timestamp=100;await h.run('inspectSignal()');assert.equal(h.element('use-signal').disabled,false);h.chain.record.used=true;await h.run('inspectSignal()');assert.match(h.element('signal-state').textContent,/Already used/);assert.equal(h.element('use-signal').disabled,true);
  h.element('signal-ticket').value='{bad';h.run('ticketFeedback()');assert.equal(h.element('signal-ticket').value,'{bad');assert.match(h.element('ticket-feedback').textContent,/kept/);
});
test('a countdown reaching zero requires a chain refresh; failed refresh never grants readiness',async()=>{
  const h=harness();h.element('signal-ticket').value=JSON.stringify(ticket());h.chain.timestamp=99;await h.run('inspectSignal()');h.run('recordView.readAt=-100000; activeOperation="query"; countdown()');assert.equal(h.run('recordView.state'),'waiting');assert.equal(h.element('use-signal').disabled,true);assert.match(h.element('signal-countdown').textContent,/does not authorize/);
});
test('switching manifests during an in-flight query cannot display the old result',async()=>{
  const h=harness(),d=deferred();h.element('manifest-file').files=[{name:'old.json',size:2,arrayBuffer:async()=>new Uint8Array([123,125]).buffer}];h.set('response',d.promise);h.run('jsonFetch=()=>response');const verify=h.run('verifyFile()');await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));h.run('manifestRevision.next()');h.element('verify-output').innerHTML='';h.element('verify-output').hidden=true;d.resolve({manifest_hash:'0x00',block_number:10});await verify;assert.equal(h.element('verify-output').hidden,true);assert.equal(h.element('verify-output').innerHTML,'');
});
test('manifest match, mismatch and RPC failure are distinct results',async()=>{
  const h=harness(),bytes=new Uint8Array([123,125]);h.element('manifest-file').files=[{name:'manifest.json',size:2,arrayBuffer:async()=>bytes.buffer}];h.set('live',{manifest_hash:ethers.sha256(bytes),block_number:10});h.run('jsonFetch=async()=>live');await h.run('verifyFile()');assert.match(h.element('verify-output').innerHTML,/Registered version confirmed/);h.set('live',{manifest_hash:ethers.ZeroHash,block_number:11});await h.run('verifyFile()');assert.match(h.element('verify-output').innerHTML,/File does not match/);h.run("jsonFetch=async()=>{throw Error('RPC unavailable')}");await h.run('verifyFile()');assert.match(h.element('verify-output').innerHTML,/Live verification unavailable/);assert.doesNotMatch(h.element('verify-output').innerHTML,/Registered version confirmed/);
});

test('use checks the provider wallet and fresh chain time before requesting a transaction',async()=>{
  const h=harness();h.element('signal-ticket').value=JSON.stringify(ticket());h.chain.accounts=[B];await h.run('refreshWallet()');await assert.rejects(h.run('useSignal(false)'),/another wallet/);assert.equal(h.chain.consumeCount,undefined);
  h.chain.accounts=[A];h.chain.timestamp=99;await assert.rejects(h.run('useSignal(false)'),/Waiting/);assert.equal(h.chain.consumeCount,undefined);
  h.chain.timestamp=150;await h.run('useSignal(false)');assert.equal(h.chain.consumeCount,1);assert.equal(h.run('recordView.state'),'used');assert.match(h.element('transaction-status').innerHTML,/etherscan.io\/tx/);
});
test('registration retains the exact ticket, use window and confirmed transaction',async()=>{
  const h=harness();await h.run('registerSignal()');const t=JSON.parse(h.storage.get('signal-archive-ticket'));assert.equal(t.provider,A);assert.equal(t.valid_from,270);assert.equal(t.valid_until,2070);assert.match(t.registration_tx,/^0x/);assert.match(h.element('register-feedback').textContent,/confirmed/);
});

test('failed record refresh invalidates an earlier ready state until a successful retry',async()=>{
  const h=harness();h.element('signal-ticket').value=JSON.stringify(ticket());await h.run('inspectSignal()');assert.equal(h.element('use-signal').disabled,false);
  h.run("readProvider().getBlock=async()=>{throw Error('RPC timeout')}");await assert.rejects(h.run('inspectSignal()'),/RPC timeout/);assert.equal(h.element('use-signal').disabled,true);assert.equal(h.run('recordView.state'),'unavailable');assert.match(h.element('signal-state').textContent,/retry/);
});

function demoStorage(scenario='normal'){
  const nodes=Array.from({length:6},(_,index)=>({index,status:scenario==='normal'?'available':index===0||(scenario==='insufficient'&&index>=4)?'silent':index===1?'corrupt':'available'}));
  return {scenario,nodes,available_fragments:nodes.filter(n=>n.status==='available').length,required_fragments:3,total_fragments:6,
    files:['dataset.csv','signals.csv','backtest_summary.json','config.json','model_reference.json','manifest.json'].map(name=>({name,bytes:1024}))};
}
function demoResult(scenario){
  const accepted=scenario!=='insufficient';
  return {...demoStorage(scenario),accepted,valid_fragments:accepted?3:2,valid_indices:scenario==='normal'?[0,1,2]:accepted?[2,3,4]:[2,3],
    events:scenario==='normal'?[]:[{index:1,reason:'fragment_hash_mismatch'}],reconstructed_manifest_hash:accepted?ethers.ZeroHash:null,
    completion_time:accepted?61:null,download_url:accepted?'/api/download/'+scenario:null};
}
function recoveryHarness(){
  const h=harness(),calls=[];
  h.set('demoFetch',async path=>{
    calls.push(path);const scenario=path.split('/').at(-1);
    return path.startsWith('/api/storage/')?demoStorage(scenario):demoResult(scenario);
  });
  h.run('jsonFetch=demoFetch; initDemo()');return {...h,calls};
}
test('recovery starts with preparation only; intact storage can be recovered as a control',async()=>{
  const h=recoveryHarness();
  assert.equal(h.element('prepare-demo').hidden,false);assert.equal(h.element('failure-step').hidden,true);
  assert.equal(h.element('run-recovery').disabled,true);assert.equal(h.element('apply-failure').disabled,true);
  assert.match(h.element('nodes').innerHTML,/Not prepared/);assert.deepEqual(h.calls,[]);
  await h.run('runRecovery()');await h.run('applyFailure()');assert.deepEqual(h.calls,[]);
  await h.element('prepare-demo').onclick();
  assert.deepEqual(h.calls,['/api/storage/normal']);assert.equal(h.element('run-recovery').disabled,false);
  assert.equal(h.element('apply-failure').disabled,true);assert.equal(h.run('demo.draft'),null);
  assert.match(h.element('source-files').innerHTML,/dataset.csv/);assert.match(h.element('source-files').innerHTML,/1,024 bytes/);
  assert.equal(h.element('bundle-files').hidden,false);assert.match(h.element('applied-condition').textContent,/6 \/ 6 intact/);
  await h.element('run-recovery').onclick();
  assert.match(h.element('recovery-output').innerHTML,/Research bundle recovered/);
  assert.match(h.element('node-caption').textContent,/6 intact fragments available; 3 collected/);
});
test('selecting a failure invalidates a prior result; only applying changes the nodes and recovery scenario',async()=>{
  const h=recoveryHarness();await h.run('prepareDemo()');await h.run('runRecovery()');
  h.element('scenario-partial').onchange();
  assert.equal(h.element('recovery-output').hidden,true);assert.equal(h.element('recovery-output').innerHTML,'');
  assert.equal(h.run('recoveredResult'),null);assert.equal(h.element('run-recovery').disabled,true);
  assert.match(h.element('applied-condition').textContent,/All nodes available/);assert.doesNotMatch(h.element('nodes').innerHTML,/Corrupt/);
  const before=h.calls.length;await h.run('runRecovery()');assert.equal(h.calls.length,before);
  await h.element('apply-failure').onclick();
  assert.match(h.element('nodes').innerHTML,/Corrupt/);assert.doesNotMatch(h.element('nodes').innerHTML,/filtered/);
  assert.match(h.element('applied-condition').textContent,/Partial failure · 4 \/ 6 intact/);assert.equal(h.element('run-recovery').disabled,false);
  await h.run('runRecovery()');
  assert.equal(h.calls.at(-1),'/api/recover/partial');assert.match(h.element('nodes').innerHTML,/Corrupt · filtered/);
  assert.match(h.element('node-caption').textContent,/4 intact fragments available; 3 collected/);
  assert.match(h.element('recovery-output').innerHTML,/Download recovered files/);
  h.run("selectFailure('insufficient')");await h.run('applyFailure()');await h.run('runRecovery()');
  assert.match(h.element('recovery-feedback').textContent,/Expected rejection/);
  assert.match(h.element('recovery-output').innerHTML,/Recovery safely rejected/);
  assert.doesNotMatch(h.element('recovery-output').innerHTML,/Download recovered files|check-recovered-live/);
  assert.match(h.element('nodes').innerHTML,/Valid · below threshold/);
});
test('preparation, failure and recovery errors keep confirmed state and permit retries',async()=>{
  const h=recoveryHarness();h.run("jsonFetch=async()=>{throw Error('offline')}");await h.run('prepareDemo()');
  assert.equal(h.element('failure-step').hidden,true);assert.match(h.element('prepare-feedback').textContent,/Service unavailable/);
  assert.equal(h.element('prepare-demo').disabled,false);
  h.run('jsonFetch=demoFetch');await h.run('prepareDemo()');h.run("selectFailure('partial'); jsonFetch=async()=>{throw Error('offline')}");
  await h.run('applyFailure()');assert.match(h.element('failure-feedback').textContent,/Service unavailable/);
  assert.match(h.element('applied-condition').textContent,/All nodes available/);assert.equal(h.element('run-recovery').disabled,true);
  h.run('jsonFetch=demoFetch');await h.run('applyFailure()');await h.run('runRecovery()');
  h.run("jsonFetch=async()=>{throw Error('offline')}");await h.run('runRecovery()');
  assert.match(h.element('recovery-feedback').textContent,/Service unavailable/);assert.equal(h.element('recovery-output').hidden,true);
  assert.equal(h.run('recoveredResult'),null);assert.match(h.element('applied-condition').textContent,/Partial failure/);
  assert.doesNotMatch(h.element('nodes').innerHTML,/Used to reconstruct|filtered/);assert.equal(h.element('run-recovery').disabled,false);
  h.run('jsonFetch=demoFetch');await h.run('runRecovery()');assert.match(h.element('recovery-output').innerHTML,/Research bundle recovered/);
});
test('reset clears files, faults and downloads and permits preparing the original bundle again',async()=>{
  const h=recoveryHarness();await h.run('prepareDemo()');h.element('scenario-partial').checked=true;
  h.run("selectFailure('partial')");await h.run('applyFailure()');await h.run('runRecovery()');h.element('reset-demo').onclick();
  assert.equal(h.element('scenario-partial').checked,false);assert.equal(h.element('recovery-output').innerHTML,'');
  assert.equal(h.element('source-files').innerHTML,'');assert.match(h.element('nodes').innerHTML,/Not prepared/);
  assert.equal(h.element('prepare-demo').hidden,false);assert.equal(h.element('run-recovery').disabled,true);
  assert.equal(h.element('prepare-demo').focused,true);await h.run('prepareDemo()');
  assert.equal(h.run('demo.storage.scenario'),'normal');assert.match(h.element('applied-condition').textContent,/6 \/ 6 intact/);
});
test('duplicate requests are locked and reset discards late preparation, failure and recovery responses',async()=>{
  for(const kind of ['prepare','failure','recover']){
    const h=recoveryHarness(),d=deferred();
    if(kind!=='prepare')await h.run('prepareDemo()');
    if(kind==='failure')h.run("selectFailure('partial')");
    let count=0;h.set('slowFetch',()=>{count++;return d.promise;});h.run('jsonFetch=slowFetch');
    const fn={prepare:'prepareDemo()',failure:'applyFailure()',recover:'runRecovery()'}[kind];
    const pending=h.run(fn);await h.run(fn);assert.equal(count,1);
    assert.equal(h.element('run-recovery').disabled,true);assert.equal(h.element('failure-options').disabled,true);
    h.run('resetDemo(); jsonFetch=demoFetch');await h.run('prepareDemo()');
    d.resolve(kind==='recover'?demoResult('normal'):demoStorage(kind==='failure'?'partial':'normal'));await pending;
    assert.equal(h.run('demo.storage.scenario'),'normal');assert.equal(h.run('demo.busy'),null);
    assert.equal(h.element('recovery-output').hidden,true);assert.equal(h.run('recoveredResult'),null);
    assert.equal(h.element('run-recovery').disabled,false);
  }
});
test('a late live check cannot alter a new recovery result after reset',async()=>{
  const h=recoveryHarness(),d=deferred();await h.run('prepareDemo()');await h.run('runRecovery()');
  h.set('liveResponse',d.promise);h.run('jsonFetch=()=>liveResponse');const old=h.element('check-recovered-live').onclick();
  h.run('resetDemo(); jsonFetch=demoFetch');await h.run('prepareDemo()');await h.run('runRecovery()');
  const status=h.element('live-recovery-status');status.textContent='New result: not checked live';
  d.resolve({manifest_hash:ethers.ZeroHash,block_number:123});await old;
  assert.equal(status.textContent,'New result: not checked live');
});

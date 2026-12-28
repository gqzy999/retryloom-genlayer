import {createClient, isSuccessful} from 'genlayer-js'
import {studionet as chain} from 'genlayer-js/chains'

const $ = id => document.getElementById(id)
const address = '0x66BA563B863D479D9794566DA98Cf573011eA2E9'
const sample = '0x6ff76fe94353bc59d40d09983447cc3ab1403516/1'
const reader = createClient({chain})
const slot = address + ':pending'
let me, signer, key, state, provider
const say = message => {
  $('status').textContent = message
  if (document.activeElement?.closest('#create,#action') || pending())
    $('status').scrollIntoView({block:'center'})
}
const pending = () => JSON.parse(localStorage.getItem(slot) || 'null')
const short = s => s.slice(0,6) + '…' + s.slice(-4)
$('contract').textContent = address

async function account(p) {
  if (Number(await p.request({method:'eth_chainId'})) !== chain.id)
    throw Error('Switch to GenLayer Studionet and reconnect.')
  return (await p.request({method:'eth_accounts'}))[0]?.toLowerCase()
}

async function connect() {
  const p = window.ethereum
  if (!p) throw Error('Open this page in a browser with an Ethereum wallet.')
  await p.request({method:'eth_requestAccounts'})
  const chainId = '0x' + chain.id.toString(16)
  const select = () => p.request({method:'wallet_switchEthereumChain',params:[{chainId}]})
  if (Number(await p.request({method:'eth_chainId'})) !== chain.id) {
    try { await select() } catch (e) {
      if (Number(e.code) !== 4902) throw e
      await p.request({method:'wallet_addEthereumChain',params:[{
        chainId, chainName:'GenLayer Studionet', nativeCurrency:chain.nativeCurrency,
        rpcUrls:chain.rpcUrls.default.http
      }]})
      await select()
    }
  }
  const selected = await account(p)
  if (!selected) throw Error('Authorize an account first.')
  if (provider !== p) {
    provider = p
    for (const event of ['accountsChanged','chainChanged']) p.on?.(event, () => {
      me = signer = undefined
      $('wallet').textContent = 'Connect wallet'
      say('Wallet changed. Reconnect before writing.')
      render()
    })
  }
  const guarded = {async request(options) {
    if (options.method === 'eth_sendTransaction' &&
        (await account(p) !== selected || me !== selected ||
         options.params[0].from.toLowerCase() !== selected)) throw Error('Signer changed.')
    return p.request(options)
  }}
  signer = createClient({chain, account:selected, provider:guarded})
  me = selected
  $('wallet').textContent = short(me)
  say('Connected · ' + me)
}

async function load(id) {
  if (!pending()) $('hash').textContent = ''
  id = id.trim().toLowerCase()
  if (!/^0x[a-f0-9]{40}[/][1-9][0-9]{0,3}$/.test(id)) throw Error('Expected address/number')
  say('Reading Studionet…')
  const next = JSON.parse(await reader.readContract({address,functionName:'inspect_record',
    args:[id],stateStatus:'accepted'}))
  if (!next.owner) throw Error('Record unavailable. Check the number or refresh later.')
  key = id
  state = next
  $('key').value = key
  history.replaceState(null,'','#'+key)
  say('Accepted state · revision ' + state.rev)
}

async function receipt() {
  const {hash,id} = pending()
  $('hash').textContent = hash
  say('Waiting for validator consensus…')
  const r = await reader.waitForTransactionReceipt({hash,waitUntil:'decided',interval:3000,retries:110})
  const status = r.status_name || r.statusName
  if (!isSuccessful(r)) {
    if (['ACCEPTED','FINALIZED','CANCELED','UNDETERMINED'].includes(status))
      localStorage.removeItem(slot)
    throw Error(status + ' · ' + (r.txExecutionResultName || 'No decision') + '. Refresh before retrying.')
  }
  await load(id)
  localStorage.removeItem(slot)
  say(status + ' · Write successful · revision ' + state.rev)
}

async function send(functionName,args,id=key) {
  if (pending()) return receipt()
  if (!signer || await account(provider) !== me) throw Error('Connect the correct wallet first.')
  if (id === key && value('key').toLowerCase() !== key)
    throw Error('Load the changed key before submitting.')
  $('status').scrollIntoView({block:'center'})
  if (!confirm('Publish '+functionName+' to Studionet? All text is public.')) return
  say('Estimating fees…')
  const fees = await signer.estimateTransactionFees({leaderTimeunitsAllocation:180n,validatorTimeunitsAllocation:180n})
  say('Confirm in your wallet…')
  const hash = await signer.writeContract({address,functionName,args,fees})
  $('hash').textContent = hash
  localStorage.setItem(slot,JSON.stringify({hash,id}))
  await receipt()
  if (['request','register'].includes(functionName))
    $('number').value = Number(value('number')) % 9999 + 1
  $('action').reset()
  $('inspect')?.reset()
  $('attest')?.reset()
}

async function run(fn) {
  const controls = document.querySelectorAll('input,textarea,button,select')
  controls.forEach(x => x.disabled = true)
  try { await fn() }
  catch (e) {
    say(String(e.shortMessage || e.message || e).slice(0,300))
    $('status').scrollIntoView({block:'center'})
  }
  finally {
    controls.forEach(x => x.disabled = false)
    $('resume').hidden = !pending()
    render()
  }
}
const click = (id,fn) => $(id).onclick = () => run(fn)
const form = (id,fn) => $(id).onsubmit = e => { e.preventDefault(); run(fn) }
const value = id => $(id).value.trim()
function entry(title,body) {
  const item = document.createElement('article')
  const head = document.createElement('strong')
  head.textContent = title
  item.append(head,document.createElement('br'),body)
  $('entries').append(item)
}
click('share',async ()=>{
  if (!key) throw Error('Load a record first.')
  await navigator.clipboard.writeText(location.origin+location.pathname+'#'+key)
  say('Record link copied.')
})
click('wallet',connect)
click('resume',receipt)
click('sample',()=>load(sample))
form('lookup',()=>load(value('key')))

function render() {
  $('action').hidden = $('claim').hidden = true
  $('share').hidden = !state
  if (!state) return
  const operator = me === state.operator
  $('phase').textContent = state.status
  $('summary').textContent = state.method + ' · ' + state.policy
  $('role').textContent = 'Service desk ' + short(state.owner) + ' / Operator ' + state.operator
  $('entries').replaceChildren()
  const events = [...state.log,...state.attestations].sort((a,b)=>a.revision-b.revision)
  for (const e of events) {
    const tag = String(e.revision+1).padStart(2,'0')
    if (e.report) entry(tag+' / SERVICE REPORT · HOLD',e.report)
    else entry(tag+' / '+e.facts.effect+' → '+e.decision,
      e.trace+'\n\nIANA idempotent · '+e.iana+' / '+e.facts.request+' / '+e.facts.protection)
  }
  if (!events.length) entry('Awaiting trace','The designated operator files the first report.')
  if (state.status==='SPENT') entry('Permit consumed','This incident is closed.')
  if (state.status==='HOLD') entry('On hold',state.log.length===6 ? 'Trace limit reached.' :
    state.attestations.length ? 'Operator · review the service evidence and submit an updated trace.' :
    'Service desk · sign an independent report before a permit can be issued.')
  $('attest').hidden = !(me===state.owner && ['HOLD','PERMIT'].includes(state.status)
    && state.attestations.length<5 && (state.log.length<6 || state.status==='PERMIT'))
  $('action').hidden = !(operator && ['READY','HOLD'].includes(state.status) && state.log.length<6)
  $('claim').hidden = !(operator && state.status==='PERMIT')
}
form('attest',()=>send('attest',[key,state.rev,value('report')]))
form('create',()=>{
  const n = Number(value('number'))
  return send('register',[n,value('method'),value('text'),value('operator')],me+'/'+n)
})
form('action',()=>send('diagnose',[key,state.rev,value('trace')]))
click('claim',()=>send('consume',[key,state.rev]))

$('number').value = 1 + Math.floor(Math.random()*9999)
run(pending() ? receipt : ()=>load(location.hash.slice(1) || sample))

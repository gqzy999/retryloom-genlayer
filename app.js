import {createClient, isSuccessful} from 'genlayer-js'
import {studionet as chain} from 'genlayer-js/chains'

const $ = id => document.getElementById(id)
const address = '0xe32a0C119403eD994ea64513DeADc6F373315308'
const sample = '0x003909fb656a29ce1174b58574ca9f8724b3bfe8/1'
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
}

async function run(fn) {
  const controls = document.querySelectorAll('input,textarea,button')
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
  await navigator.clipboard.writeText(location.href)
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
  $('summary').textContent = state.policy
  $('role').textContent = 'Operator · ' + state.operator
  $('entries').replaceChildren()
  state.log.forEach(({trace,facts,decision},i) =>
    entry('0'+(i+1)+' / '+facts.effect+' · '+facts.guard+' → '+decision,trace))
  if (!state.log.length) entry('Waiting for trace','Only the assigned operator can report.')
  $('action').hidden = !(operator && ['READY','HOLD'].includes(state.status) && state.rev < 6)
  $('claim').hidden = !(operator && state.status === 'PERMIT')
}
form('create',()=>{
  const n = Number(value('number'))
  return send('register',[n,value('text'),value('operator')],me+'/'+n)
})
form('action',()=>send('diagnose',[key,state.rev,value('trace')]))
click('claim',()=>send('consume',[key,state.rev]))

$('number').value = 1 + Math.floor(Math.random()*9999)
run(pending() ? receipt : ()=>load(location.hash.slice(1) || sample))

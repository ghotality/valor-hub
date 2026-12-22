"use strict";
const fs=require("node:fs"),path=require("node:path");
const {randomBytes}=require("node:crypto");
const ENDPOINT="wss://valorhub-api.squareweb.app/v1/hub";

function deviceStore(folder,storage){
  const file=path.join(folder,"valor-discord-device.bin");
  async function protect(){
    if(!await storage.isAsyncEncryptionAvailable() ||
        (process.platform==="linux" && storage.getSelectedStorageBackend?.()==="basic_text"))throw Error();
  }
  return {
    exists:()=>fs.existsSync(file),
    async read(){
      await protect();
      const {result}=await storage.decryptStringAsync(fs.readFileSync(file));
      if(!/^[a-f0-9]{64}$/.test(result))throw Error();
      return result;
    },
    async save(key){
      await protect();
      const data=await storage.encryptStringAsync(key);
      fs.writeFileSync(file+".tmp",data,{mode:0o600});
      fs.renameSync(file+".tmp",file);
    },
    remove(){fs.rmSync(file,{force:true});}
  };
}

// Apenas conexões de saída. O servidor pode solicitar o PNG, nunca ações no jogo.
function createRelay({store,render,connect=()=>new WebSocket(ENDPOINT)}){
  let socket,timer,timeout,failures=0,stopped=false,generation=0,issuing=false;
  let state={phase:"off",online:false};
  const status=()=>({...state,...(state.expires<=Date.now()?{code:null}:{})});
  function disconnect(){
    ++generation;
    clearTimeout(timer);
    clearTimeout(timeout);
    socket?.close();
    socket=null;
    state={phase:"off",online:false};
  }
  async function start(){
    disconnect();
    const rev=generation;
    state={phase:"connecting",online:false};
    let key, authorized=store.exists();
    try{key=authorized?await store.read():randomBytes(32).toString("hex");}
    catch{if(rev===generation)state.phase="storage";return;}
    if(stopped || rev!==generation)return;
    const retry=()=>{
      if(rev!==generation || stopped)return;
      disconnect();
      state.phase="network";
      if(store.exists())timer=setTimeout(start,Math.min(60000,2000*2**Math.min(5,failures++))+Math.random()*1500);
    };
    try{socket=connect();}catch{return retry();}
    const ws=socket;
    timeout=setTimeout(retry,12000);
    ws.onclose=ws.onerror=retry;
    ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({op:"hello",key}));};
    let busy=false,last=0;
    ws.onmessage=async({data})=>{
      if(socket!==ws)return;
      let m;
      try{if(typeof data!=="string"||data.length>120000)throw Error();m=JSON.parse(data);}
      catch{return retry();}
      if(m?.op==="state"){
        clearTimeout(timeout);
        failures=0;
        // Só permita enviar um cartão depois de o usuário pedir o vínculo
        // neste PC ou de restaurar uma chave protegida do mesmo perfil.
        const linked=authorized && m.linked===true;
        if(!linked && !m.code && state.linked){
          authorized=false;
          try{store.remove();}catch{disconnect();state.phase="storage";return;}
        }
        state={online:true,phase:"ready",linked,name:linked?String(m.name).slice(0,48):null,
          code:authorized && !linked && typeof m.code==="string" && /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(m.code)?m.code:null,
          expires:Number(m.expires)||0};
      }else if(m?.op==="render" && state.linked && !busy && Date.now()-last>1000 &&
          typeof m.id==="string" && m.id.length===36){
        busy=true;
        last=Date.now();
        const link=state;
        let png;
        try{png=(await render(m.profile)).toString("base64");}catch{/* avise sem repassar dados internos */}
        finally{busy=false;}
        if(socket===ws && ws.readyState===1 && state===link)
          ws.send(JSON.stringify({op:"image",id:m.id,png:png?.length<=3000000?png:null}));
      }
    };
    ws.issue=async()=>{
      if(issuing || state.linked)return;
      issuing=true;
      try{
        if(!store.exists())await store.save(key);
        if(socket===ws && ws.readyState===1){
          authorized=true;
          ws.send('{"op":"issue"}');
        }
      }catch{disconnect();state.phase="storage";}
      finally{issuing=false;}
    };
  }
  async function control(op="status"){
    if(stopped)return status();
    if(op==="retry" || (op==="status" && state.phase==="off"))await start();
    else if(state.online && op==="issue")await socket.issue();
    else if(state.online && op==="unlink"){
      socket.send('{"op":"unlink"}');
      state={...state,linked:false,name:null,code:null};
      disconnect();
      try{store.remove();}catch{state.phase="storage";return status();}
      await start();
    }
    return status();
  }
  if(store.exists())void start();
  return {control,stop(){stopped=true;disconnect();}};
}
module.exports={createRelay,deviceStore};

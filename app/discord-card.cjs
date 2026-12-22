"use strict";

const path = require("node:path");
const { createCanvas, loadImage, GlobalFonts, Path2D } = require("@napi-rs/canvas");
const INVITE="https://discord.gg/Vjaws9aVH2";
// Mesmo símbolo e código de convite usados na V2. Tudo é impresso no PNG.
const discordIcon=new Path2D("M20.3 4.4a20 20 0 0 0-5-1.55l-.65 1.28a19 19 0 0 0-5.3 0L8.7 2.85a20 20 0 0 0-5 1.55C.53 9.1-.28 13.67.12 18.16a20 20 0 0 0 6.14 3.09l1.26-2.03a12 12 0 0 1-1.95-.94l.47-.36a14.8 14.8 0 0 0 11.92 0l.47.36c-.63.37-1.28.69-1.95.94l1.26 2.03a20 20 0 0 0 6.14-3.09c.4-4.49-.41-9.06-3.58-13.76ZM8.16 15.4a2.16 2.44 0 1 1 0-4.88 2.16 2.44 0 1 1 0 4.88Zm7.68 0a2.16 2.44 0 1 1 0-4.88 2.16 2.44 0 1 1 0 4.88Z");
const shortInvite=".gg/"+new URL(INVITE).pathname.slice(1);
const fs = require("node:fs");
for (const [font, family] of [["Jersey10-Regular.ttf","ValorPixel"],["BarlowCondensed-Bold.ttf","ValorText"]]) {
  GlobalFonts.register(fs.readFileSync(path.join(__dirname,"fonts",font)),family);
}
const clock = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", day:"2-digit", month:"2-digit", hour:"2-digit", minute:"2-digit",
});
const clean = value => typeof value==="string" ? value.replace(/[\p{Cc}\p{Cf}]/gu," ").slice(0,70).trim() : "";
function activityLines(activity) {
  const mode = clean(activity?.mode) || "Em jogo";
  const detail = typeof activity?.detail === "string" ? activity.detail.slice(0, 140) : "";
  // A campanha ao vivo inclui o nome do mapa. O save começa pela dificuldade.
  const parts = detail.split("·").map(s => s.trim()).filter(Boolean);
  const world = parts.map(s => s.match(/^Mundo\s+(\d+)\b\s*(.*)$/i)).find(Boolean);
  const phase = detail.match(/\bFase\s+(\d+)(?:\s*\/\s*(\d+))?/i);
  if (!world || !phase) return { stage: mode, difficulty: "", detail: clean(detail) };
  const difficulty = parts.find(s => !/^(?:Mundo|Fase|Campanha)\b/i.test(s) && s !== mode);
  return {
    stage: "Mundo " + world[1] + " · Fase " + phase[1] + (phase[2] ? "/" + phase[2] : ""),
    difficulty: clean(difficulty),
    detail: [mode, clean(world[2])].filter(Boolean).join(" · "),
  };
}

// Somente os retratos PNG e ícones WebP sem perda. Nunca peça ao decodificador que
// abra caminhos locais, SVG ou URLs vindos da sessão.
function portrait(value) {
  if (typeof value!=="string" || value.length>100000) return;
  if(value.startsWith("data:image/webp;base64,")) {
    const img=Buffer.from(value.slice(23),"base64");
    if(img.length<25 || img.toString("ascii",0,4)!=="RIFF" || img.toString("ascii",8,16)!=="WEBPVP8L" ||
        img[20]!==47 || img.readUInt32LE(16)+20+(img.readUInt32LE(16)%2)!==img.length) return;
    const wh=img.readUInt32LE(21);
    if((wh&16383)<256 && ((wh>>>14)&16383)<256) return img;
    return;
  }
  if (!value.startsWith("data:image/png;base64,")) return;
  const png=Buffer.from(value.slice(22),"base64");
  if (png.length<33 || png.subarray(0,16).toString("hex")!=="89504e470d0a1a0a0000000d49484452") return;
  if (png.readUInt32BE(16)>256 || png.readUInt32BE(20)>256) return;
  return png;
}

function accountView(reports, { hideNicks = true, now = Date.now() } = {}) {
  const display = value => Number.isFinite(value) ? value.toLocaleString("pt-BR") : clean(value) || "—";
  const rows = Array.from({length:4}, (_, i) => {
    const slot=i+1, s=reports.get(slot), name="Conta #"+slot;
    if (!s?.nick || s.saved) return {slot,name,active:false,status:"Fora do jogo"};
    const bag=display(s.inventory), [used,limit]=bag.split("/").map(Number);
    return {
      slot, active:true, name:hideNicks === false ? clean(s.nick)||name : name, level:display(s.king),
      ...activityLines(s.activity),
      power:display(s.power), xp:display(s.activity?.xpHour).replace(/^≈\s*/,""),
      gold:display(s.gold), dia:display(s.dia), frag:display(s.frag), chests:display(s.chests),
      bag, full:limit>0 && used>=limit,
      heroes:(Array.isArray(s.party)?s.party:[]).slice(0,5).map(h=>({
        name:clean(h?.name),level:display(h?.lv),rarity:h?.rarity,png:portrait(h?.icon),power:display(h?.power),
      })),
    };
  });
  return {at:now,rows,online:rows.filter(r=>r.active).length};
}

// Reutilize os símbolos locais do HUB. Nenhum SVG vem do jogo ou do Discord.
function symbols() {
  const html=fs.readFileSync(path.join(__dirname,"manual.html"),"utf8");
  const icons={};
  for (const [,id,body] of html.matchAll(/<symbol id="(power|gold|frag|inventory|chests)"[^>]*>(.*?)<\/symbol>/gs)) {
    const key=({inventory:"bag",chests:"chest"})[id]||id;
    icons[key]=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke-width="1.9">'+body+'</svg>');
  }
  return icons;
}

let assets;
async function renderCard(view,profile) {
  const W=1080,H=960,c=createCanvas(W,H),g=c.getContext("2d");
  const white="#fff7f3",muted="#ccc1d6",gold="#ffd17e",mint="#85e8be";
  const colors=["#b4abc8","#53ae79","#5796da","#a470d8","#e3a542","#e46161","#38cabc","#bd95ff","#ffdd74"];
  function box(x,y,w,h,fill){
    g.fillStyle=fill;
    g.fillRect(x,y,w,h);
  }
  function bevel(x,y,w,h,col,step=3){
    box(x+2*step,y,w-4*step,h,col);
    box(x+step,y+step,step,h-2*step,col);
    box(x+w-2*step,y+step,step,h-2*step,col);
    box(x,y+2*step,step,h-4*step,col);
    box(x+w-step,y+2*step,step,h-4*step,col);
  }
  function gradient(x,y,w,h,stops){
    const grad=g.createLinearGradient(x,y,x+w,y+h);
    for(const [pos,color] of stops)grad.addColorStop(pos,color);
    return grad;
  }
  function label(value,x,y,size,color=white,max=W,align="left",pixel=false) {
    g.font=size+'px "'+(pixel?"ValorPixel":"ValorText")+'", "Segoe UI"';
    g.textAlign=align;g.fillStyle=color;g.fillText(String(value),x,y,max);
  }
  function imageAt(img,x,y,w,h) {
    if(!img)return;
    const k=Math.min(w/img.width,h/img.height);
    const a=Math.round(img.width*k),b=Math.round(img.height*k);
    g.drawImage(img,Math.round(x+(w-a)/2),Math.round(y+(h-b)/2),a,b);
  }
  const decode=async data=>data?loadImage(data).catch(()=>null):null;
  assets ||= Promise.all([
    ...["valor-hub-red.png","launch-party.png"].map(f=>decode(fs.readFileSync(path.join(__dirname,"../icons",f)))),
    Promise.all(Object.entries(symbols()).map(async ([key,v])=>[key,await decode(v)])).then(Object.fromEntries),
  ]);
  const [logo,party,icons]=await assets;
  g.imageSmoothingEnabled=false;
  box(0,0,W,H,"#101117");
  imageAt(logo,18,8,79,80);
  label("VALOR",107,49,47,white,115,"left",true);
  label("HUB",213,49,47,"#ff4b53",85,"left",true);
  box(110,66,8,8,view.online===4?mint:gold);
  label(view.online+"/4 online  ·  "+clock.format(view.at).slice(-5)+" BRT",125,77,20,muted);

  const segments=new Intl.Segmenter("pt-BR",{granularity:"grapheme"});
  function fit(text,size,width){
    g.font=size+'px "ValorText", "Segoe UI"';
    if(g.measureText(text).width<=width)return text;
    let result="";
    for(const {segment} of segments.segment(text)){
      if(g.measureText(result+segment+"…").width>width)break;
      result+=segment;
    }
    return result+"…";
  }
  if(profile){
    const handle=clean(profile.username);
    const name=clean(profile.displayName)||handle||"Discord";
    const avatar=await decode(portrait(profile.avatar));
    box(304,23,2,52,"#393343");
    bevel(321,20,56,56,"#620f28",3);
    bevel(322,21,54,54,gradient(0,21,0,54,[[0,"#ff7868"],[.4,"#de263e"],[1,"#a91436"]]),2);
    bevel(324,23,50,50,"#251424",2);
    if(avatar){
      g.imageSmoothingEnabled=true;
      imageAt(avatar,325,24,48,48);
      g.imageSmoothingEnabled=false;
    }else{
      const first=segments.segment(name).containing(0).segment;
      label(first.toLocaleUpperCase("pt-BR"),349,61,38,"#ff8588",42,"center",true);
    }
    label(fit(name,26,120),389,handle?44:57,26,white,120);
    if(handle)label(fit("@"+handle,20,120),389,70,20,muted,120);
  }

  label("EQUIPES",1055,43,35,gold,250,"right",true);
  label("Contas em jogo  ·  "+clock.format(view.at).split(",")[0].slice(0,5),1055,73,22,muted,385,"right");

  function diamond(x,y){
    for(const [i,w] of [4,10,16,20,16,10,4].entries())
      box(x-w/2,y+i*3,w,3,i<4?"#79d9ff":"#41a8ef");
    box(x-4,y+5,5,4,"#d9faff");
  }
  function resources(row,x,y){
    const stats=[
      [0,"power",row.power],[87,"gold",row.gold],[184,"dia",row.dia],
      [246,"frag",row.frag],[328,"bag",row.bag],[434,"chest",row.chests]
    ];
    for(const [i,[offset,key,value]] of stats.entries()){
      const left=x+offset,space=(stats[i+1]?.[0]||490)-offset;
      if(key==="dia")diamond(left+10,y+2);
      else imageAt(icons[key],left,y,24,25);
      const text=key==="frag"&&!icons.frag?"F "+value:value;
      label(text,left+28,y+21,22,key==="bag"&&row.full?"#ff8484":white,space-34);
    }
  }
  function ruby(cx,cy){
    const palette=["#280419","#a5092b","#f62c3e","#ff8670","#ffcab1","#fffbe8"];
    const rows=["....0....","...030...","..03430..",".0344320.","034543210",
      ".0233210.","..02210..","...010...","....0...."];
    for(const [i,line] of rows.entries())for(let j=0;j<line.length;j++){
      if(line[j]!==".")box(cx+(j-4)*2-1,cy+(i-4)*2-1,2,2,palette[Number(line[j])]);
    }
  }
  function accountFrame(x,y){
    const w=515,h=393;
    bevel(x-2,y-2,w+4,h+6,"#0d040e",6);
    bevel(x,y,w,h,"#730d29",5);
    bevel(x+2,y+2,w-4,h-4,gradient(0,y,0,h,[
      [0,"#ff6459"],[.10,"#e13242"],[.54,"#7a1635"],[1,"#cd2338"]
    ]),4);
    bevel(x+4,y+4,w-8,h-8,"#390d20",4);
    bevel(x+6,y+6,w-12,h-12,"#22232c");
    const mid=x+257;
    for(const side of [-1,1]){
      g.save();
      g.translate(mid,y);g.scale(side,1);
      // Pequenas asas escalonadas em volta da gema do brasão.
      for(let i=0;i<3;i++){
        const len=39-i*11;
        box(5,1+i*3,len,4,"#480319");
        box(5,1+i*3,len-3,2,i===0?"#ffb395":"#ed293a");
      }
      g.restore();
    }
    ruby(mid,y+4);
    for(const dx of [0,1])for(const dy of [0,1]){
      g.save();
      g.translate(x+dx*w,y+dy*h);g.scale(dx?-1:1,dy?-1:1);
      for(let i=0;i<4;i++){
        box(2+i*3,11-i*3,4,4,"#ff6f61");
        box(2+i*3,11-i*3,2,2,"#ffb893");
      }
      box(14,2,28,2,"#ff6554");box(2,14,2,22,"#ff6554");
      box(14,4,11,2,"#bf0b26");box(4,14,2,10,"#bf0b26");
      g.restore();
    }
  }
  async function member(h,x,y){
    const accent=colors[h.rarity]||muted;
    bevel(x,y,234,72,"#473045",3);
    bevel(x+1,y+1,232,70,"#14101e",3);
    box(x+4,y+4,76,64,gradient(x+4,0,76,0,[[0,accent+"36"],[1,accent+"00"]]));
    box(x,y+6,4,60,accent);
    box(x+4,y+3,12,3,accent);
    box(x+4,y+66,12,3,accent);
    imageAt(await decode(h.png),x+8,y+3,64,66);
    label(h.name,x+80,y+31,26,white,146);
    label("Nv. "+h.level,x+80,y+57,20,muted,58);
    imageAt(icons.power,x+149,y+40,16,18);
    label(h.power,x+169,y+57,21,muted,58);
  }
  for(const row of view.rows){
    const x=18+((row.slot-1)%2)*529,y=103+Math.floor((row.slot-1)/2)*407;
    accountFrame(x,y);
    if(party){
      const w=party.height*(row.slot===4 ? .82 : .73);
      const sx=(party.width-w)*[0,.328,.647,1][row.slot-1];
      g.drawImage(party,sx,0,w,party.height,x+16,y+12,Math.round(w*59/party.height),59);
    }
    const name=fit(row.name,30,186);
    label(name,x+74,y+36,30,white);
    if(!row.active){
      label(row.status,x+258,y+210,28,muted,408,"center");
      continue;
    }
    const nameWidth=g.measureText(name).width;
    label("Rei "+row.level,x+87+nameWidth,y+35,21,gold,86);
    const stage=fit(row.stage,26,row.difficulty?212:296);
    label(stage,x+74,y+64,26,gold);
    const stageWidth=g.measureText(stage).width;
    if(row.difficulty) label(fit(row.difficulty,22,286-stageWidth),x+84+stageWidth,y+63,22,white);
    label(fit(row.detail,21,298),x+74,y+88,21,muted);
    box(x+380,y+20,1,65,"#514052");
    label(row.xp,x+443,y+48,29,mint,112,"center");
    imageAt(icons.power,x+413,y+55,19,20);
    label("XP/h",x+438,y+73,19,muted,56);
    box(x+17,y+99,481,1,"#694055");
    resources(row,x+17,y+108);
    for(const [i,h] of row.heroes.entries()){
      const center=i===row.heroes.length-1 && i%2===0;
      await member(h,x+(center?141:18+(i%2)*245),y+144+Math.floor(i/2)*79);
    }
  }
  g.font='27px "ValorText"';
  const start=Math.round((W-42-g.measureText(shortInvite).width)/2);
  g.save();
  g.translate(start,916);g.scale(1.34,1.34);g.fillStyle="#a8b5ff";
  g.fill(discordIcon,"evenodd");
  g.restore();
  label(shortInvite,start+42,941,27,white);
  return c.encode("png");
}
module.exports={accountView,renderCard,portrait,INVITE};

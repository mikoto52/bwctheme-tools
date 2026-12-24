// Render the supplied screen mockup inside a shadow root so its styles stay local.
export function createPreview(host, onPick) {
const shadow = host.attachShadow({ mode: "open" });
const stylesheet = document.createElement("link");
stylesheet.rel = "stylesheet";
stylesheet.href = "./theme-preview.css";
const stage = document.createElement("div");
stage.id = "stage";
shadow.append(stylesheet, stage);
const LAVENDER={"format": "v1", "id": "lavender-clay", "name": "Lavender Clay", "glass": true, "light": {"primary": "#76679A", "primaryText": "#76679A", "onPrimary": "#FFFFFF", "accent": "#76679A", "background": "#F6F4F9", "surface": "#FFFFFF", "bubble": "#FFFFFF", "field": "#ECE8F4", "ink": "#2C2740", "muted": "#8A84A0", "disabled": "#D9D3E8", "danger": "#E5484D", "shadow": "#3376679A", "shadowStrong": "#5976679A", "linkColor": "#2C2740"}, "dark": {"primary": "#8676B3", "primaryText": "#B9ABDF", "onPrimary": "#FFFFFF", "accent": "#A493D6", "background": "#1B1826", "surface": "#2A2539", "bubble": "#3D3655", "field": "#221E30", "ink": "#ECE9F5", "muted": "#9C96B3", "disabled": "#3A3450", "danger": "#E5484D", "shadow": "#66000000", "shadowStrong": "#80000000", "linkColor": "#ECE9F5"}, "bubbles": {"sent": {"first": {"normal": {"radius": 18, "fill": "#76679A"}}, "continued": {"normal": {"radius": 18, "fill": "#76679A"}}}, "received": {"first": {"normal": {"radius": 18}}, "continued": {"normal": {"radius": 18}}}}};
const BASE14="primary primaryText onPrimary accent background surface bubble field ink muted disabled danger shadow shadowStrong".split(" ");
/* 적지 않은 색이 따르는 색 (docs/theme-format.md) */
const FOLLOW={chatBackground:"background",listBackground:"background",glassTint:"accent",linkColor:"accent",lockDots:"primary",banner:"primary",unreadColor:"primary",
 sentText:"onPrimary",receivedText:"ink",timeColor:"muted",lockBackground:"background",lockText:"ink",lockKey:"surface",lockKeyText:"ink"};
const TINTS=["#E5484D","#12A594","#F76B15","#8E4EC6","#E93D82","#2E7BFF"];
const st = { theme: LAVENDER, screen: "room", mode: "light", selected: false };
const COLOR = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;
const isColor = value => typeof value === "string" && COLOR.test(value);
const isObj = value => value && typeof value === "object" && !Array.isArray(value);
const css = color => color.length === 9 ? "#" + color.slice(3) + color.slice(1, 3) : color;
const images = new Map();
const objectUrls = new Map();

function palette(theme, mode) {
  const custom = theme[mode] ?? {};
  const result = {};
  for (const key of BASE14) result[key] = isColor(custom[key]) ? custom[key] : LAVENDER[mode][key];
  for (const [key, fallback] of Object.entries(FOLLOW)) {
    result[key] = isColor(custom[key]) ? custom[key] : result[fallback];
  }
  return result;
}

function setImages(assets) {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url);
  objectUrls.clear();
  images.clear();
  for (const [name, variants] of assets) {
    images.set(name, variants.filter(asset => asset.blob instanceof Blob));
  }
}

function pic(name) {
  const variants = images.get(name) ?? [];
  const asset = variants.find(item => item.scale >= devicePixelRatio) ?? variants.at(-1);
  if (!asset) return null;
  if (!objectUrls.has(asset.blob)) objectUrls.set(asset.blob, URL.createObjectURL(asset.blob));
  return {
    url: objectUrls.get(asset.blob), s: asset.scale,
    w: asset.width / asset.scale, h: asset.height / asset.scale,
  };
}

/* ---- 아이콘 ---- */
const S=(p,f)=>`<svg viewBox="0 0 24 24" ${f?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"'}>${p}</svg>`;
const GEAR='<path fill-rule="evenodd" d="M10.3 2h3.4l.5 2.7 1.7.7 2.3-1.6 2.4 2.4L19 8.500l.7 1.700 2.700.500v3.400l-2.700.500-.700 1.700 1.600 2.300-2.400 2.400-2.300-1.600-1.700.700-.500 2.700h-3.400l-.500-2.700-1.700-.700-2.300 1.600-2.400-2.400L4 16.300l-.700-1.700L.600 14.100v-3.400l2.700-.500L4 8.500 2.400 6.200l2.400-2.400 2.300 1.600 1.700-.7zM12 8.500a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400z" transform="translate(1.100 .8) scale(.91)"/>';
const I={
 friends:S('<circle cx="8.500" cy="8" r="3.500"/><path d="M1.500 19c.3-3.500 3-5.500 7-5.500s6.700 2 7 5.500z"/><path d="M15 4.800a3.300 3.300 0 1 1 .5 6.400M17.500 13.500c3 .3 4.800 2.200 5 5.500h-4"/>'),
 friendsF:S('<circle cx="8.500" cy="8" r="4"/><path d="M1 19.500c.3-3.900 3-6 7.500-6s7.200 2.100 7.500 6z"/><path d="M14.200 4.700a3.700 3.700 0 1 1 .3 6.800c1-2.100 1-4.700-.3-6.800zM16.500 13.200c4 0 6.200 2 6.500 6.300h-5.200c-.2-2.700-.8-4.600-2.300-6.200z"/>',1),
 chats:S('<path d="M5.500 4h13A3.500 3.500 0 0 1 22 7.500v6a3.500 3.500 0 0 1-3.500 3.500H11l-4.500 4v-4h-1A3.500 3.500 0 0 1 2 13.500v-6A3.500 3.500 0 0 1 5.500 4z"/>'),
 chatsF:S('<path d="M5.500 3.500h13a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-7.300L6 22v-4.500h-.5a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4z"/>',1),
 settings:S(GEAR),settingsF:S(GEAR,1),
 person:S('<circle cx="12" cy="7.500" r="4.700"/><path d="M2.800 21c.4-5 3.800-7.500 9.200-7.500s8.800 2.500 9.200 7.500z"/>',1),
 addp:S('<circle cx="10" cy="7.500" r="4"/><path d="M2.500 20c.3-4 3-6.300 7.500-6.300 1 0 2 .1 2.800.4M18 14v7M14.500 17.500h7"/>'),
 pen:S('<path d="M20 12v6a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 18V7a2.500 2.500 0 0 1 2.500-2.500H13M10 14l1-3.500L19.500 2 22 4.500 13.500 13z"/>'),
 find:S('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>'),back:S('<path d="M15 4l-8 8 8 8"/>'),
 call:S('<path d="M6 3l3 .5 1.300 4.500-2.300 2a13 13 0 0 0 6 6l2-2.300 4.500 1.300.5 3c.1 1.700-1.300 3-3 3C10 20.500 3.500 14 3 6c0-1.700 1.300-3 3-3z"/>'),
 menu:S('<path d="M3 6.500h18M3 12h18M3 17.500h18"/>'),pin:S('<path d="M8 2h8l-1.200 6.500L18 12v2h-5v7l-1 1.500L11 21v-7H6v-2l3.200-3.500z"/>',1),
 mute:S('<path d="M12 3a6 6 0 0 0-6 6v4l-2 4h16l-2-4V9a6 6 0 0 0-6-6zM9.500 19a2.500 2.500 0 0 0 5 0"/><path d="M3 3l18 18"/>'),bell:S('<path d="M12 3a6 6 0 0 0-6 6v4l-2 4h16l-2-4V9a6 6 0 0 0-6-6zM9.500 19.500a2.500 2.500 0 0 0 5 0"/>'),
 cal:S('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 2.500V6M16 2.500V6"/>'),err:S('<path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM10.800 6h2.400l-.3 7.500h-1.800zM12 15.200a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z"/>',1),
 plus:S('<path d="M12 4v16M4 12h16"/>'),smile:S('<circle cx="12" cy="12" r="9.500"/><path d="M8 14c1 2 2.300 3 4 3s3-1 4-3M8.500 9v.5M15.500 9v.5"/>'),
 mic:S('<rect x="8.500" y="2" width="7" height="12.500" rx="3.500"/><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V22" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"/>',1),
 send:S('<path d="M2.500 11L21.500 2.500 14 21.500l-3-8z"/>',1),clip:S('<path d="M20 11l-8.500 8.500a5 5 0 0 1-7-7L13 4a3.500 3.500 0 0 1 5 5l-8.500 8.500a1.800 1.800 0 0 1-2.500-2.500L14.500 7.500"/>'),
 horn:S('<path d="M3 9.500h4L17 5v14L7 14.500H3zM19 9.500c1.500 1 1.500 4 0 5M7 15l1.500 5H11l-1.300-4.500z"/>',1),
 next:S('<path d="M8 4l8 8-8 8"/>'),lock:S('<path fill-rule="evenodd" d="M7 10V7.500a5 5 0 0 1 10 0V10h.5A2.500 2.500 0 0 1 20 12.500v7a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 19.500v-7A2.500 2.500 0 0 1 6.500 10zm2 0h6V7.500a3 3 0 0 0-6 0z"/>',1),
 face:S('<path d="M3 8V5.500A2.500 2.500 0 0 1 5.500 3H8M16 3h2.500A2.500 2.500 0 0 1 21 5.500V8M21 16v2.500a2.500 2.500 0 0 1-2.500 2.500H16M8 21H5.500A2.500 2.500 0 0 1 3 18.500V16M8.500 9v1.500M15.500 9v1.500M12 9v4h-1M8.500 15.500c2 1.700 5 1.700 7 0"/>'),
 id:S('<rect x="2.500" y="5" width="19" height="14" rx="3"/><circle cx="8.500" cy="10.500" r="1.800"/><path d="M5.500 15.500c.5-1.700 5.500-1.700 6 0M14.500 10h4M14.500 14h4"/>'),
 brush:S('<path d="M20.500 3.500L11 13l-2-2 9.500-9.500zM9 12.500c-3 0-3.500 2.500-3.500 4S4 19.500 2.500 20c4 1.500 9 .5 9-4z"/>'),box:S('<path d="M3 4h18v4.500H3zM4.500 8.500V20h15V8.500M9.500 12.500h5"/>'),out:S('<path d="M14 4H6v16h8M10 12h11M17.500 8l4 4-4 4"/>'),type:S('<rect x="2.500" y="6" width="19" height="12" rx="3"/><path d="M7 12h.01M12 12h.01M17 12h.01"/>'),more:S('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>')};

/* ---- 부품 ---- */
const PEOPLE={haneul:"하늘",bada:"바다",gureum:"구름",minseo:"민서",star_:"별"};
function avatar(user,size,extra=""){/* user null = 나 */
  const l=Array.isArray(st.theme.defaultAvatars)?st.theme.defaultAvatars:[];
  const sum=user?[...user].reduce((a,c)=>a+c.codePointAt(0),0):0,p=l.length?pic(l[user?sum%l.length:0]):null;
  const box=`width:${size}px;height:${size}px;${extra}`;
  if(p)return`<div class="av" data-k="defaultAvatars" style="${box}background-image:url(${p.url})"></div>`;
  if(!user)return`<div class="av" data-k="field primaryText" style="${box}background:var(--field);color:var(--primaryText)">${I.person}</div>`;
  const t=TINTS[sum%6];
  return`<div class="av" data-k="defaultAvatars" style="${box}background:${t}2b;color:${t};font-size:${size*.38}px">${PEOPLE[user][0]}</div>`;
}
const group=(size)=>{const h=size*.47;return`<div class="quad" style="width:${size}px;height:${size}px;flex:none">${["bada","gureum","minseo","star_"].map((u,i)=>avatar(u,h,`${i%2?"right":"left"}:0;${i>1?"bottom":"top"}:0;`)).join("")}</div>`};
function bubble(side,pos,html,pc){
  const variants=st.theme.bubbles?.[side]?.[pos];
  const state=st.selected&&isObj(variants?.selected)?"selected":"normal",s=variants?.[state],o=isObj(s)?s:{};
  const k=`bubbles.${side}.${pos}.${state}`,txt=side==="sent"?"sentText":"receivedText";
  const p="image"in o?pic(o.image):null,four=a=>[0,1,2,3].map(i=>Math.min(2048,Math.max(0,+(a?.[i])||0)));
  if(p){
    const c=four(o.stretch),d=four(o.padding);
    return`<div class="bub pic" data-k="${k} ${txt}" style="--src:url(${p.url});--slice:${c.map(v=>v*p.s).join(" ")};--bw:${c.map(v=>v+"px").join(" ")};padding:${d.map(v=>v+"px").join(" ")};min-width:${c[1]+c[3]+1}px;min-height:${c[0]+c[2]+1}px"><span>${html}</span></div>`;
  }
  const builtin=st.theme.id==="lavender-clay",r=pc&&(builtin||o.radius==null)?13:Math.min(2048,Math.max(0,+(o.radius??18)||0));
  const fill=isColor(o.fill)?css(o.fill):`var(--${side==="sent"?"primary":"bubble"})`,bw=Math.min(2048,Math.max(0,+o.borderWidth||0));
  const line=isColor(o.border)&&bw?`box-shadow:inset 0 0 0 ${bw}px ${css(o.border)}${pc?"":",0 5px 12px var(--shadow)"};`:"";
  return`<div class="bub shape" data-k="${k} ${isColor(o.fill)?"":side==="sent"?"primary ":"bubble "}${txt}" style="border-radius:${r}px;background:${fill};${line}padding:${pc?"7px 11px":"10px 14px"}"><span>${html}</span></div>`;
}
function msg({user,name,first,html,time,read,fail,typing},pc){
  const me=!user,size=pc?32:36,meta=time?`<div class="meta" data-k="${pc?"muted":"timeColor"}${read?" primaryText":""}">${read?`<b>${read}</b>`:""}${time}</div>`:"";
  const b=bubble(me?"sent":"received",first?"first":"continued",typing?'<span class="dots" data-k="muted"><i></i><i></i><i></i></span>':html,pc);
  return`<div class="ms${me?" me":""}">${me?"":first?avatar(user,size):'<div class="sp"></div>'}<div class="c">${name?`<div class="n" data-k="muted">${name}</div>`:""}<div class="ln">${me?(fail?`<span class="err" data-k="danger">${I.err}</span>`:meta)+b:b+meta}</div></div></div>`;
}
const talk=pc=>[
 {user:"bada",name:"바다",first:1,html:"이번 주 토요일에 산책 갈래요?"},
 {user:"bada",html:`코스는 여기 있어요 <u data-k="linkColor">example.com/walk</u>`,time:"오후 6:02"},
 {first:1,html:"좋아요!"},
 {html:"오전 10시에 공원 입구에서 만나요. 비 오면 일요일로 미뤄요",time:"오후 6:03",read:"3명 읽음"},
 {user:"gureum",name:"구름",first:1,html:"네",time:"오후 6:05"},
 {first:1,html:"간식은 제가 챙길게요",fail:1},
 {user:"minseo",first:1,typing:1}].map(m=>msg(m,pc)).join("");
const bg=key=>{const p=pic(st.theme[key]);return p?`<div class="bgimg" style="background-image:url(${p.url})"></div>`:""};
const NAMES={friends:"친구",chats:"대화",settings:"설정"};
function tabIcon(t,on){
  const x=isObj(st.theme.tabs)&&isObj(st.theme.tabs[t])?st.theme.tabs[t]:{},p=pic(on?x.selected??x.normal:x.normal??x.selected);
  return p?`<span class="ic" style="background-image:url(${p.url})"></span>`:`<span class="ic">${I[t+(on?"F":"")]}</span>`;
}
function tabs(sel){
  const glass=st.theme.glass!==false,text=st.theme.tabText!==false;
  return`<div class="tabs ${glass?"glass gl":"clay"}${text?"":" big"}" ${glass?"":'data-k="surface shadowStrong"'}>${Object.keys(NAMES).map(t=>{
    const on=t===sel,ic=tabIcon(t,on),bd=t==="chats"?`<span class="badge" data-k="primary onPrimary">7</span>`:"";
    const k=`tabs.${t}.${on?"selected":"normal"} ${on?"primaryText"+(glass?"":" primary onPrimary"):glass?"":"muted"}`;
    return`<div class="t${on?" on":""}" data-k="${k}">${glass?`<span class="ic" style="overflow:visible">${ic}${bd}</span>`:`<span class="pl">${ic}${bd}</span>`}${text?`<span>${NAMES[t]}</span>`:""}</div>`}).join("")}</div>`;
}
const stat='<div class="stat"><span>9:41</span><i></i></div>';
const nav=(t,ic)=>`<div class="nav"><span data-k="ink">${t}</span>${ic?`<span class="nb gl r" data-k="primaryText">${ic}</span>`:""}</div>`;

/* ---- 화면 ---- */
const V={
friends:()=>`<div class="scr phone" data-k="listBackground listBackgroundImage" style="background:var(--listBackground)">${bg("listBackgroundImage")}${stat}${nav("친구",I.addp)}<div class="search gl">${I.find}이름 또는 아이디 검색</div>
 <div class="card" data-k="surface shadow">${avatar(null,52)}<div><div class="nm" data-k="ink">나</div><div class="sub" data-k="muted">나와의 채팅</div></div></div>
 <div class="sec" data-k="muted">친구 5</div>${[["haneul","오늘도 좋은 하루"],["bada","바다 보러 가고 싶다"],["gureum",""],["minseo","누르고 있는 줄",1],["star_","밤 산책 좋아해요"]].map(([u,s,p])=>`<div class="fr${p?" press":""}" ${p?'data-k="field"':""}>${avatar(u,52)}<div><div class="nm" data-k="ink">${PEOPLE[u]}</div>${s?`<div class="sub" data-k="muted">${s}</div>`:""}</div></div>`).join("")}${tabs("friends")}</div>`,
chats:()=>`<div class="scr phone" data-k="listBackground listBackgroundImage" style="background:var(--listBackground)">${bg("listBackgroundImage")}${stat}${nav("대화",I.pen)}<div class="search gl">${I.find}이름 또는 아이디로 대화 찾기</div>
 <div class="chips"><span class="on" data-k="primary primaryText">전체</span><span data-k="muted">개인</span><span data-k="muted">단체</span><span data-k="muted">안 읽음</span></div>
 ${[["haneul","하늘",I.pin,"내일 회의 자료 올려 뒀어요","오후 6:20",3],["g","산책 모임 <em>4</em>","","구름: 네","오후 6:05",4],["bada","바다",I.mute,"ㅋㅋ 알겠어","어제"],["gureum","구름","","다음 주에 봐요","월요일"],["","나와의 채팅","","장보기: 우유, 달걀","12월 20일"],["star_","별","","사진","12월 3일"]]
 .map(([u,n,ic,s,t,c])=>`<div class="rm">${u==="g"?group(52):avatar(u||null,52)}<div class="m"><div class="nm" data-k="ink">${n}${ic}</div><div class="sub" data-k="muted">${s}</div></div><div class="e"><span data-k="muted">${t}</span>${c?`<span class="badge" data-k="primary onPrimary">${c}</span>`:""}</div></div>`).join("")}${tabs("chats")}</div>`,
room:()=>`<div class="scr phone room" data-k="chatBackground chatBackgroundImage">${bg("chatBackgroundImage")}<div class="top">${stat}
 <div class="rhead"><span class="nb gl" data-k="primaryText">${I.back}</span><span class="who gl" data-k="ink">${group(34)}산책 모임</span><span class="acts gl" data-k="primaryText">${I.find}${I.call}${I.menu}</span></div></div>
 <div class="note gl" data-k="primaryText">${I.horn}<span data-k="ink">토요일 오전 10시, 공원 입구</span>${I.pin}</div>
 <div class="msgs"><div class="day" data-k="field ink muted">${I.cal}2026년 12월 24일 목요일</div>${talk()}</div>
 <div class="comp" ${st.theme.glass===false?'data-k="surface shadowStrong"':""}><span class="plus gl" data-k="primaryText">${I.plus}</span><span class="fld gl" data-k="${st.theme.glass===false?"field ":""}muted">메시지${I.smile}</span><span class="go" data-k="primary onPrimary shadowStrong">${I.mic}</span></div></div>`,
settings:()=>{const row=(ic,t,s,v="",d)=>`<div class="st${d?" dg":""}" ${d?'data-k="danger"':""}><span class="bx" data-k="${d?"danger":"field primaryText"}">${ic}</span><div><div class="tt" ${d?"":'data-k="ink"'}>${t}</div>${s?`<div class="ss" data-k="muted">${s}</div>`:""}</div>${v==="sw"?'<span class="sw" data-k="accent"></span>':`<span class="v" data-k="muted">${v}${d?"":I.next}</span>`}</div>`,sec=t=>`<div class="sec" style="padding-left:32px" data-k="muted">${t}</div>`;
 return`<div class="scr phone" data-k="background">${stat}${nav("설정")}
 <div class="grp" data-k="surface"><div class="st" style="padding:14px 16px">${avatar(null,56)}<div><div class="nm" style="font-size:19px;font-weight:800" data-k="ink">나</div><div class="sub" data-k="muted">my_account</div></div><span class="v">${I.next}</span></div></div>
 ${sec("개인정보")}<div class="grp" data-k="surface">${row(I.id,"계정 정보","비밀번호 · 휴대폰 번호 · 이메일")}${row(I.lock,"개인정보 보호","메시지 수신 · 전화 · 단톡방 초대")}</div>
 ${sec("앱")}<div class="grp" data-k="surface">${row(I.bell,"알림","알림음 · 내용 표시 · 방해 금지")}${row(I.brush,"모양","대화방 · 테마")}${row(I.type,"입력 중 표시","","sw")}${row(I.box,"백업 및 복원","내보내기 · 가져오기")}</div>
 ${sec("계정")}<div class="grp" data-k="surface">${row(I.out,"로그아웃","","",1)}</div>${tabs("settings")}</div>`},
lock:()=>{const bl=isObj(st.theme.lockBullets)?st.theme.lockBullets:{},hi=pic(st.theme.lockKeyHighlightedImage);
 const dots=["first","second","third","fourth","fifth","sixth"].map((n,i)=>{const f=i<3,x=isObj(bl[n])?bl[n]:{},p=pic(f?x.selected:x.normal),k=`lockBullets.${n}.${f?"selected":"normal"}`;
  if(!p)return`<i class="${f?"f":""}" data-k="${k} ${f?"lockDots":"field"}"></i>`;
  const m=Math.min(1,40/Math.max(p.w,p.h));return`<img alt="" src="${p.url}" width="${p.w*m}" height="${p.h*m}" data-k="${k}">`}).join("");
 const key=n=>`<div class="key${n===5?" p":""}${hi?" hi":""}" data-key style="${hi?`--ki:url(${hi.url})`:""}" data-k="lockKey lockKeyText lockKeyHighlightedImage">${n}</div>`;
 return`<div class="scr phone lock" data-k="lockBackground lockBackgroundImage">${bg("lockBackgroundImage")}${stat}<div class="t" data-k="lockText">${I.lock}<b>PIN을 입력해 주세요</b></div><div class="pin">${dots}</div>
 <div class="keys">${[1,2,3,4,5,6,7,8,9].map(key).join("")}<div class="key no" data-k="lockKeyText">${I.face}</div>${key(0)}<div class="key no" data-k="lockKeyText">지우기</div></div><div class="fg" data-k="lockText">PIN을 잊었어요</div></div>`},
pc:()=>{const rb=(t,on,b)=>`<div class="rb${on?" on":""}" data-k="tabs.${t}.${on?"selected":"normal"}${on?" primary":""}">${tabIcon(t,on)}${b?`<span class="badge" data-k="danger">${b}</span>`:""}</div>`;
 return`<div class="scr pc" data-k="background"><div class="tl"><i></i><i></i><i></i></div>
 <div class="rail" data-k="background disabled"><div class="rb ham" data-k="muted">${I.menu}</div>${rb("friends")}${rb("chats",1,7)}<div style="flex:1"></div><div class="rb">${I.bell}</div>${rb("settings")}</div>
 <div class="list" data-k="listBackground listBackgroundImage" style="background:var(--listBackground)">${bg("listBackgroundImage")}<div class="lh" data-k="ink">대화${I.pen}</div><div class="q" data-k="field muted">${I.find}대화 찾기</div>
 <div class="ch"><span class="on" data-k="primary onPrimary">전체</span><span data-k="surface disabled ink">개인</span><span data-k="surface disabled ink">단체</span><span data-k="surface disabled ink">안 읽음</span></div>
 ${[["haneul","하늘","내일 회의 자료 올려 뒀어요","오후 6:20",3],["g","산책 모임","구름: 네","오후 6:05"],["bada","바다","ㅋㅋ 알겠어","어제"],["gureum","구름","다음 주에 봐요","월요일",4],["","나와의 채팅","장보기: 우유, 달걀","12월 20일"]].map(([u,n,s,t,c])=>`<div class="rw${u==="g"?" on":""}" ${u==="g"?'data-k="primary primaryText"':""}>${u==="g"?group(44):avatar(u||null,44)}<div class="m"><div class="nm" data-k="ink">${n}</div><div class="sub" data-k="muted">${s}</div></div><div class="e" data-k="muted">${t}<br>${c?`<span class="badge" data-k="danger">${c}</span>`:"&nbsp;"}</div></div>`).join("")}</div>
 <div class="pane" data-k="chatBackground chatBackgroundImage">${bg("chatBackgroundImage")}<div class="ph" data-k="ink disabled">${group(32)}산책 모임${I.more}</div><div class="msgs">${talk(1)}</div><div class="co" data-k="muted disabled">${I.clip}<div class="in" data-k="disabled muted">메시지</div><span class="sd" data-k="disabled onPrimary">${I.send}</span></div></div></div>`}};


function resize() {
  const desktop = st.screen === "pc";
  const width = desktop ? 900 : 393;
  const height = desktop ? 640 : 852;
  const scale = Math.max(0, Math.min(1, (host.clientWidth - 24) / width, (host.clientHeight - 24) / height));
  stage.style.setProperty("--preview-scale", scale);
}

function render() {
  const dark = st.mode === "dark";
  const colors = palette(st.theme, st.mode);
  const screen = document.createElement("div");
  screen.classList.add("set", dark ? "dk" : "lt");
  for (const [key, color] of Object.entries(colors)) screen.style.setProperty("--" + key, css(color));
  screen.style.setProperty("--chosen", dark
    ? "color-mix(in srgb,var(--primaryText) 15%,transparent)"
    : "color-mix(in srgb,var(--primary) 12%,transparent)");
  screen.innerHTML = V[st.screen]();
  if (st.theme.glass === false) screen.querySelector(".phone")?.classList.add("flat");
  screen.querySelector(".key.p.hi")?.classList.add("im");
  stage.replaceChildren(screen);
  resize();
}

stage.addEventListener("click", event => {
  const target = event.target.closest("[data-k]");
  if (!target) return;
  stage.querySelector(".hit")?.classList.remove("hit");
  target.classList.add("hit");
  onPick(target.dataset.k.trim().split(/\s+/));
});
stage.addEventListener("pointerdown", event => {
  const target = event.target.closest("[data-key]");
  if (!target) return;
  stage.querySelector(".key.p")?.classList.remove("p", "im");
  target.classList.add("p");
  if (target.classList.contains("hi")) target.classList.add("im");
});
function releaseKey() {
  stage.querySelector(".key.p")?.classList.remove("p", "im");
}
stage.addEventListener("pointerup", releaseKey);
stage.addEventListener("pointercancel", releaseKey);
new ResizeObserver(resize).observe(host);

return ({ theme, screen, mode, selected, images }) => {
  if (images) setImages(images);
  st.theme = theme;
  if (Object.hasOwn(V, screen)) st.screen = screen;
  st.mode = mode === "dark" ? "dark" : "light";
  st.selected = selected === true;
  render();
};
}

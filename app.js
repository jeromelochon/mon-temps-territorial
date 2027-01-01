const $=id=>document.getElementById(id);const STORE='monTempsTerritorial_v1';
const baseCodes=[{code:'TR',label:'Travail habituel',color:'#2785cb'},{code:'ALSH',label:'ALSH',color:'#269d72'},{code:'CA',label:'Congé annuel',color:'#e4ab32'},{code:'RTT',label:'RTT',color:'#9975c5'},{code:'ENT',label:'Entretien',color:'#d77b42'},{code:'PRE',label:'Prérentrée',color:'#249e9a'},{code:'ETE',label:'Travail été',color:'#237b58'},{code:'MER',label:'Mercredi travaillé',color:'#69a9d7'},{code:'JF',label:'Jour férié',color:'#64748b'},{code:'REP',label:'Repos',color:'#a9b5b9'},{code:'MAL',label:'Maladie',color:'#d96b78'},{code:'ANC',label:"Congé d'ancienneté",color:'#8b9b45'},{code:'GRE',label:'Grève',color:'#596579'},{code:'FORM',label:'Formation',color:'#3976c8'},{code:'JM',label:'Journée du maire',color:'#b06ab8'},{code:'FRAC',label:'Congé de fractionnement',color:'#d18b36'},{code:'JNT',label:'Journée non travaillée',color:'#87939b'},{code:'ABS',label:'Absence justifiée',color:'#7a9e7e'}];
const defaultState=()=>({year:new Date().getFullYear(),name:'Mon profil',quotity:100,target:1607,quotityStart:`${new Date().getFullYear()}-01-01`,leave:25,rtt:0,counters:{CA:25,RTT:0,FORM:0,JM:0,FRAC:0,JNT:0},changes:[],codes:baseCodes,schedule:[['08:00','12:00','13:00','16:30'],['08:00','12:00','13:00','16:30'],['08:00','12:00','',''],['08:00','12:00','13:00','16:30'],['08:00','12:00','13:00','15:30'],['','','',''],['','','','']],days:{}});
// --- Profils d'agents (v12) ---
// Les données sont rangées par agent : {version:2,currentAgentId,agents:[{id,...profil}]}.
// `state` désigne toujours le profil de l'agent courant, pour que tous les écrans
// (calendrier, saisie, bilan, exports) travaillent sur l'agent choisi.
function makeAgentId(){return 'agent-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function normalizeAgent(raw,fallbackName){
 let a={...defaultState(),...(raw&&typeof raw==='object'?raw:{})};
 if(!a.id)a.id=makeAgentId();
 if(!a.name||a.name==='Mon profil')a.name=fallbackName||'Jérôme Lochon';
 if(!Array.isArray(a.codes)||!a.codes.length)a.codes=JSON.parse(JSON.stringify(baseCodes));
 // Ajoute les nouveaux codes standards aux profils déjà enregistrés, sans toucher aux codes personnalisés.
 for(const c of baseCodes){if(!a.codes.some(existing=>existing.code===c.code))a.codes.push({...c})}
 a.counters={CA:a.leave??25,RTT:a.rtt??0,FORM:0,JM:0,FRAC:0,JNT:0,...(a.counters||{})};
 if(!a.days||typeof a.days!=='object')a.days={};
 if(!Array.isArray(a.changes))a.changes=[];
 if(!Array.isArray(a.schedule)||a.schedule.length!==7)a.schedule=defaultState().schedule;
 return a;
}
function storeFromData(data){
 // Accepte le format v12 (plusieurs agents) et l'ancien format v11 (un seul profil).
 if(data&&Array.isArray(data.agents)&&data.agents.length){
  let agents=data.agents.map((a,i)=>normalizeAgent(a,i===0?'Jérôme Lochon':'Agent '+(i+1)));
  let current=agents.some(a=>a.id===data.currentAgentId)?data.currentAgentId:agents[0].id;
  return {version:2,currentAgentId:current,agents};
 }
 // Anciennes données d'un seul agent : elles deviennent le premier agent, sans perte.
 return {version:2,currentAgentId:null,agents:[normalizeAgent(data&&typeof data==='object'?data:{},'Jérôme Lochon')]};
}
function feriesAnnee(y){let a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mois=Math.floor((h+l-7*m+114)/31),jour=((h+l-7*m+114)%31)+1;let paques=new Date(Date.UTC(y,mois-1,jour));let plus=n=>{let d=new Date(paques);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};return [iso(y,0,1),plus(1),iso(y,4,1),iso(y,4,8),plus(39),plus(50),iso(y,6,14),iso(y,7,15),iso(y,10,1),iso(y,10,11),iso(y,11,25)]}
function ensureFeries(agent){let now=new Date().getFullYear();for(let y=now-3;y<=now+5;y++){feriesAnnee(y).forEach(dt=>{let j=dateObj(dt).getDay();if(j===0||j===6)return;if(!agent.days[dt])agent.days[dt]={code:'JF',ms:'',me:'',as:'',ae:'',xs:'',xe:'',br:0,note:'Jour férié'}})}}
let store;try{store=storeFromData(JSON.parse(localStorage.getItem(STORE)||'{}'))}catch{store=storeFromData({})}
store.agents.forEach(ensureFeries);
const codesSansHoraires=['CA','RTT','JF','REP','MAL','ANC','GRE','JM','FRAC','JNT','ABS'];
function viderHoraires(v){v.ms='';v.me='';v.as='';v.ae='';v.xs='';v.xe='';v.br=0;return v}
store.agents.forEach(a=>{Object.values(a.days).forEach(v=>{if(codesSansHoraires.includes(v.code))viderHoraires(v)})});
if(!store.currentAgentId)store.currentAgentId=store.agents[0].id;
let state=store.agents.find(a=>a.id===store.currentAgentId)||store.agents[0];
let selectedDate='';let deferredInstall=null;
function persist(){store.currentAgentId=state.id;localStorage.setItem(STORE,JSON.stringify(store))}
function save(){persist();render()}
function switchAgent(id){
 let next=store.agents.find(a=>a.id===id);if(!next||next===state)return;
 let keepYear=state.year;state=next;state.year=keepYear;
 selectedDate=selectedDate&&selectedDate>=yearStart(keepYear)&&selectedDate<=yearEnd(keepYear)?selectedDate:yearStart(keepYear);
 persist();render();selectDay(selectedDate);
}
function addAgent(name){
 name=String(name||'').trim();if(!name)return null;
 let a=normalizeAgent({name,year:state.year,codes:JSON.parse(JSON.stringify(state.codes))},name);
 ensureFeries(a);
 store.agents.push(a);switchAgent(a.id);return a;
}
function renameAgent(id,name){
 let a=store.agents.find(x=>x.id===id);name=String(name||'').trim();
 if(!a||!name)return false;a.name=name;save();return true;
}
function deleteAgent(id){
 if(store.agents.length<=1)return false;
 let idx=store.agents.findIndex(a=>a.id===id);if(idx<0)return false;
 let wasCurrent=store.agents[idx]===state;
 store.agents.splice(idx,1);
 if(wasCurrent){state=store.agents[0];selectedDate=yearStart(state.year);persist();render();selectDay(selectedDate)}
 else save();
 return true;
}
function renderAgentUI(){
 let sel=$('agentSelect');if(sel){sel.innerHTML=store.agents.map(a=>`<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('');sel.value=state.id}
 document.querySelectorAll('.current-agent-name').forEach(el=>el.textContent=state.name);
 let list=$('agentsList');if(list){
  list.innerHTML=store.agents.map(a=>`<div class="agent-row ${a===state?'current':''}"><strong>${escapeHtml(a.name)}</strong>${a===state?'<span class="agent-current-tag">Agent affiché</span>':`<button type="button" class="outline" data-agent-open="${escapeHtml(a.id)}">Ouvrir</button>`}<button type="button" class="outline" data-agent-rename="${escapeHtml(a.id)}">Renommer</button><button type="button" class="danger-outline" data-agent-delete="${escapeHtml(a.id)}" ${store.agents.length<=1?'disabled title="Le dernier agent ne peut pas être supprimé"':''}>Supprimer</button></div>`).join('');
 }
}
function pad(n){return String(n).padStart(2,'0')}function iso(y,m,d){return `${y}-${pad(m+1)}-${pad(d)}`}function fmtHours(min){let h=Math.floor(Math.abs(min)/60),m=Math.abs(min)%60;return `${min<0?'-':''}${h} h ${pad(m)}`}function minutes(t){if(!t)return null;let [h,m]=t.split(':').map(Number);return h*60+m}function dayMinutes(day){const ms=minutes(day.ms),me=minutes(day.me),as=minutes(day.as),ae=minutes(day.ae),xs=minutes(day.xs),xe=minutes(day.xe);let sum=0;const hasSplit=(ms!==null&&me!==null)||(as!==null&&ae!==null);if(!hasSplit&&ms!==null&&ae!==null){sum=Math.max(0,ae-ms)}else{[[ms,me],[as,ae],[xs,xe]].forEach(([a,b])=>{if(a!==null&&b!==null&&b>=a)sum+=b-a})}return Math.max(0,sum-(Number(day.br)||0))}function dateObj(s){return new Date(s+'T12:00:00')}function isSchool(){return state.yearMode==='scolaire'}function yearStart(y){return isSchool()?`${y}-09-01`:`${y}-01-01`}function yearEnd(y){return isSchool()?`${y+1}-08-31`:`${y}-12-31`}function inPeriod(date){return date>=yearStart(state.year)&&date<=yearEnd(state.year)}function periodMonths(){let y=state.year;return isSchool()?[[y,8],[y,9],[y,10],[y,11],[y+1,0],[y+1,1],[y+1,2],[y+1,3],[y+1,4],[y+1,5],[y+1,6],[y+1,7]]:Array.from({length:12},(_,m)=>[y,m])}function yearLabel(){return isSchool()?state.year+'-'+(state.year+1):''+state.year}function monthLabel(y,m){return new Date(y,m,1).toLocaleDateString('fr-FR',{month:'long'})+(isSchool()?' '+y:'')}
function codeInfo(code){return state.codes.find(c=>c.code===code)||state.codes[0]}function getSegment(date){let list=[{date:state.quotityStart||yearStart(state.year),q:Number(state.quotity)||100,t:Number(state.target)||1607},...state.changes].filter(x=>x.date<=date).sort((a,b)=>a.date.localeCompare(b.date));return list[list.length-1]||{date:yearStart(state.year),q:Number(state.quotity)||100,t:Number(state.target)||1607}}
function targetForDate(date){let cy=Number(date.slice(0,4)),py=isSchool()?(Number(date.slice(5,7))>=9?cy:cy-1):cy,daysYear=(dateObj(yearEnd(py))-dateObj(yearStart(py)))/86400000+1,seg=getSegment(date);let target=Number(seg.t),q=Number(seg.q);if(!Number.isFinite(target)||target<=0||target>4000)target=1607;if(!Number.isFinite(q)||q<=0||q>100)q=100;return target*q/100/daysYear}
function targetYear(){let y=state.year,total=0;let start=dateObj(yearStart(y)),end=dateObj(yearEnd(y));for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){let s=iso(y,d.getMonth(),d.getDate());total+=targetForDate(s)}return total}
function expectedForDate(date){let d=dateObj(date),weekday=(d.getDay()+6)%7,seg=getSegment(date);let template=state.schedule[weekday]||['','','',''];let base=dayMinutes({ms:template[0],me:template[1],as:template[2],ae:template[3]});return base*(Number(seg.q)||100)/(Number(state.quotity)||100)}
function isWorkCode(code){return ['TR','ALSH','ENT','PRE','ETE','MER','FORM','JM'].includes(code)}function allStats(){let y=state.year,real=0,expected=0,daysDone=0;Object.entries(state.days).forEach(([date,v])=>{if(inPeriod(date)){real+=dayMinutes(v);daysDone++}});let today=new Date(),todayS=iso(today.getFullYear(),today.getMonth(),today.getDate());let upto=todayS<yearStart(y)?yearStart(y):(todayS>yearEnd(y)?yearEnd(y):todayS);for(let d=dateObj(yearStart(y));d<=dateObj(upto);d.setDate(d.getDate()+1)){let s=iso(d.getFullYear(),d.getMonth(),d.getDate()),v=state.days[s];if(v){if(isWorkCode(v.code))expected+=expectedForDate(s)}else expected+=expectedForDate(s)}let objective=targetYear()*60;let forecast=real;for(let d=dateObj(upto);d<=dateObj(yearEnd(y));d.setDate(d.getDate()+1)){let s=iso(d.getFullYear(),d.getMonth(),d.getDate());if(!state.days[s]&&d>dateObj(upto))forecast+=expectedForDate(s)}return {real,expected,objective,forecast,remaining:Math.max(0,objective-real),gap:real-expected,daysDone}}
function renderStats(){let s=allStats(),gap=Math.round(s.real-s.objective);let cards=[['Objectif annuel',fmtHours(Math.round(s.objective)),'Objectif proratisé selon les périodes',''],['Heures réalisées',fmtHours(s.real),'Saisies dans le calendrier',''],['Écart à l\'objectif',(gap>0?'+':'')+fmtHours(gap),gap>=0?'Objectif atteint':'Objectif pas encore atteint',gap>=0?'stat-pos':'stat-neg'],['Heures restantes',fmtHours(Math.round(s.remaining)),'Objectif moins réalisé','']];$('stats').innerHTML=cards.map(x=>`<div class="stat ${x[3]}"><span>${x[0]}</span><strong>${x[1]}</strong><em>${x[2]}</em></div>`).join('')}
function renderLegend(){$('legend').innerHTML=state.codes.map(c=>`<span class="legend-item"><i class="dot" style="background:${c.color}"></i>${c.code}</span>`).join('')}
function renderCalendar(){let html='';for(let [y,m] of periodMonths()){let first=new Date(y,m,1),offset=(first.getDay()+6)%7,last=new Date(y,m+1,0).getDate();html+=`<article class="month"><h3>${monthLabel(y,m)}</h3><div class="month-days">${['L','M','M','J','V','S','D'].map(x=>`<span class="weekday">${x}</span>`).join('')}`;for(let i=0;i<offset;i++)html+='<span class="date-cell empty"></span>';for(let d=1;d<=last;d++){let date=iso(y,m,d),v=state.days[date],weekend=[0,6].includes(new Date(y,m,d).getDay()),code=v?.code||(weekend?'REP':''),color=code?codeInfo(code).color:'#e8eff0';html+=`<button class="date-cell ${selectedDate===date?'selected':''}" data-date="${date}" style="background:${color};${v||weekend?'':'color:#71848a'}" title="${date} ${code}">${d}${code?`<span class="mini">${code}</span>`:''}</button>`}html+='</div></article>'} $('annualCalendar').innerHTML=html;$('annualCalendar').querySelectorAll('[data-date]').forEach(b=>b.addEventListener('click',()=>{selectDay(b.dataset.date);showDayBubble(b.dataset.date)}));renderSelectedPreview()}
function renderDayCodeButtons(){let current=$('dayCode').value||'TR';let selected=state.codes.find(c=>c.code===current)||state.codes[0];if(selected){$('dayCodeCurrent').textContent=`${selected.code} – ${selected.label}`;$('dayCodeToggle').style.setProperty('--selected-code-color',selected.color)}$('dayCodeButtons').innerHTML=state.codes.map(c=>`<button type="button" class="day-code-button ${c.code===current?'active':''}" data-day-code="${c.code}" aria-pressed="${c.code===current}" style="--code-color:${c.color}"><strong>${c.code}</strong><span>${c.label}</span></button>`).join('');$('dayCodeButtons').querySelectorAll('[data-day-code]').forEach(b=>b.addEventListener('click',()=>{$('dayCode').value=b.dataset.dayCode;if(codesSansHoraires.includes(b.dataset.dayCode)){['morningStart','morningEnd','afternoonStart','afternoonEnd','extraStart','extraEnd'].forEach(id=>$(id).value='');$('breakMinutes').value=0;updateDayTotal()}$('dayCodeButtons').classList.add('hidden');$('dayCodeToggle').setAttribute('aria-expanded','false');renderDayCodeButtons();updateQuotityInfo();updateNewQuotityInfo()}))}
function selectDay(date){selectedDate=date;let weekend=[0,6].includes(dateObj(date).getDay());let v=state.days[date]||(()=>{let t=state.schedule[(dateObj(date).getDay()+6)%7]||['','','',''],has=t.some(x=>x);return {code:has?'TR':(weekend?'REP':'TR'),ms:t[0]||'',me:t[1]||'',as:t[2]||'',ae:t[3]||'',xs:'',xe:'',br:0,note:''}})();if(codesSansHoraires.includes(v.code))viderHoraires(v);
$('dayDate').value=date;$('dayCode').value=v.code||'TR';renderDayCodeButtons();$('morningStart').value=v.ms||'';$('morningEnd').value=v.me||'';$('afternoonStart').value=v.as||'';$('afternoonEnd').value=v.ae||'';$('extraStart').value=v.xs||'';$('extraEnd').value=v.xe||'';$('breakMinutes').value=v.br||0;$('dayNote').value=v.note||'';updateDayTotal();renderCalendar();}
function renderSelectedPreview(){let date=selectedDate||yearStart(state.year),v=state.days[date];$('selectedPreview').innerHTML=`<div><h3>${dateObj(date).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h3><p>${v?codeInfo(v.code).label+' · '+(v.note||'Aucune note'):'Aucune saisie enregistrée pour cette journée.'}</p></div><div class="selected-hours"><strong>${v?fmtHours(dayMinutes(v)):'—'}</strong><button class="outline" id="editSelected">Modifier</button></div>`;$('editSelected').onclick=()=>switchTab('entry')}
function updateDayTotal(){let v={ms:$('morningStart').value,me:$('morningEnd').value,as:$('afternoonStart').value,ae:$('afternoonEnd').value,xs:$('extraStart').value,xe:$('extraEnd').value,br:$('breakMinutes').value};$('dayTotal').textContent=fmtHours(dayMinutes(v))}
function counterUsage(code){return Object.entries(state.days).filter(([date,v])=>inPeriod(date)&&v.code===code).reduce((n,[date,v])=>n+1,0)}
function renderCounters(){const defs=[['CA','Congés annuels'],['RTT','RTT'],['FORM','Formation'],['JM','Journée du maire'],['FRAC','Fractionnement'],['JNT','Journée non travaillée']];$('counterRows').innerHTML=defs.map(([code,label])=>{let right=Number(state.counters[code]??0),used=counterUsage(code),remaining=right-used;return `<div class="counter-row"><label>${label}<input type="number" min="0" step="0.5" data-counter="${code}" value="${right}"></label><div class="counter-usage"><span>Pris : <strong>${used}</strong></span><span>Restant : <strong>${remaining}</strong></span></div></div>`}).join('')}
function renderSettings(){ renderCounters();if($('yearMode'))$('yearMode').value=state.yearMode||'civil';$('agentName').value=state.name;$('quotity').value=state.quotity;$('annualTarget').value=state.target;$('quotityStart').value=state.quotityStart;$('annualLeave').value=state.leave;$('rttDays').value=state.rtt;$('weeklySchedule').innerHTML=['Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi','Dimanche'].map((d,i)=>`<div class="weekday-row"><strong>${d}</strong><label>Début<input type="time" data-week="${i}" data-slot="0" value="${state.schedule[i][0]||''}"></label><label>Fin<input type="time" data-week="${i}" data-slot="1" value="${state.schedule[i][1]||''}"></label><label>Début 2<input type="time" data-week="${i}" data-slot="2" value="${state.schedule[i][2]||''}"></label><label>Fin 2<input type="time" data-week="${i}" data-slot="3" value="${state.schedule[i][3]||''}"></label></div>`).join('');$('codesList').innerHTML=state.codes.map((c,i)=>`<div class="code-row"><span class="code-chip" style="background:${c.color}">${c.code}</span><input aria-label="Libellé ${c.code}" data-code-label="${i}" value="${c.label}"><input aria-label="Couleur ${c.code}" data-code-color="${i}" type="color" value="${c.color}"><button type="button" data-delete-code="${i}" title="Supprimer">Supprimer</button></div>`).join('');$('changesList').innerHTML=state.changes.length?state.changes.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(c=>`<div class="change-item"><span>${c.date} · ${c.q}% · objectif ${c.t} h</span><button class="remove-change" data-change="${c.date}">Supprimer</button></div>`).join(''):'<p class="tiny muted">Aucun changement programmé.</p>';let opts=state.codes.map(c=>`<option value="${c.code}">${c.code} – ${c.label}</option>`).join('');$('dayCode').innerHTML=opts; if(state.days[selectedDate])$('dayCode').value=state.days[selectedDate].code;renderDayCodeButtons();updateQuotityInfo();updateNewQuotityInfo()}
function renderSummary(){
 let y=state.year,monthly=[],grand={hours:0,days:0},yearByCode={};
 for(let [yy,m] of periodMonths()){ y=yy;
  let last=new Date(y,m+1,0).getDate(),byCode={},workedDays=0,totalMinutes=0,forecast=0;
  for(let d=1;d<=last;d++){
   let date=iso(y,m,d),v=state.days[date],weekday=new Date(y,m,d).getDay();
   if(v){let code=v.code||'TR',mins=dayMinutes(v);if(!byCode[code])byCode[code]={days:0,minutes:0};byCode[code].days++;byCode[code].minutes+=mins;if(isWorkCode(code)){workedDays++;totalMinutes+=mins}}
   else if(weekday!==0&&weekday!==6){forecast+=expectedForDate(date)}
  }
  grand.hours+=totalMinutes;grand.days+=workedDays;Object.entries(byCode).forEach(([code,x])=>{if(!yearByCode[code])yearByCode[code]={days:0,minutes:0};yearByCode[code].days+=x.days;yearByCode[code].minutes+=x.minutes});
  monthly.push({name:monthLabel(y,m),byCode,workedDays,totalMinutes,forecast});
 }
 let codeRows=state.codes.map(c=>`<th>${c.code}</th>`).join('');
 let monthlyRows=monthly.map((month,idx)=>`<tr><td>${month.name}</td><td>${month.workedDays}</td><td>${fmtHours(month.totalMinutes)}</td><td>${fmtHours(Math.round(month.forecast))}</td></tr>`).join('');
 let details=monthly.map(month=>{let rows=state.codes.filter(c=>month.byCode[c.code]).map(c=>{let x=month.byCode[c.code];return `<tr><td><span class="code-chip" style="background:${c.color}">${c.code}</span> ${c.label}</td><td>${x.days}</td><td>${fmtHours(x.minutes)}</td></tr>`}).join('');return `<details class="month-detail"><summary>${month.name} · ${month.workedDays} jour(s) travaillé(s) · ${fmtHours(month.totalMinutes)}</summary><div class="table-scroll"><table class="summary-table"><thead><tr><th>Catégorie</th><th>Jours</th><th>Heures</th></tr></thead><tbody>${rows||'<tr><td colspan="3">Aucune saisie ce mois-ci</td></tr>'}</tbody></table></div></details>`}).join('');
 $('summaryContent').innerHTML=`<div class="form-card summary-totals"><h3>Total de l'année ${yearLabel()} — ${escapeHtml(state.name)}</h3><div class="stats" style="padding:0"><div><span class="muted tiny">Jours travaillés</span><strong>${grand.days}</strong></div><div><span class="muted tiny">Heures travaillées</span><strong>${fmtHours(grand.hours)}</strong></div><div><span class="muted tiny">Objectif annuel</span><strong>${fmtHours(Math.round(targetYear()*60))}</strong></div></div></div><h3 class="summary-subtitle">Nombre de jours par catégorie — année ${yearLabel()}</h3><div class="table-scroll"><table class="summary-table"><thead><tr><th>Catégorie</th><th>Jours</th><th>Heures</th></tr></thead><tbody>${state.codes.filter(c=>yearByCode[c.code]).map(c=>{let x=yearByCode[c.code];return `<tr><td><span class="code-chip" style="background:${c.color}">${c.code}</span> ${c.label}</td><td>${x.days}</td><td>${fmtHours(x.minutes)}</td></tr>`}).join('')||'<tr><td colspan="3">Aucune saisie cette année</td></tr>'}</tbody></table></div><h3 class="summary-subtitle">Récapitulatif par mois</h3><div class="table-scroll"><table class="summary-table"><thead><tr><th>Mois</th><th>Jours travaillés</th><th>Heures réalisées</th><th>Prévisionnel</th></tr></thead><tbody>${monthlyRows}</tbody></table></div><h3 class="summary-subtitle">Détail mensuel par activité</h3><p class="tiny muted">Ouvre un mois pour voir les jours et les heures par catégorie : travail, congés, entretien, ALSH, RTT, maladie, etc.</p>${details}<p class="tiny muted">Les jours de repos du samedi et du dimanche sont exclus du prévisionnel par défaut. Ils restent modifiables : une journée saisie le week-end est prise en compte. Le traitement des congés, RTT, jours fériés et autres absences dépend des règles de votre collectivité.</p>`;
}
function render(){ $('yearSelect').value=state.year;renderAgentUI();fillExportMonths();renderStats();renderLegend();renderCalendar();renderSettings();renderSummary()}
function switchTab(name){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===name+'Panel'));}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>switchTab(b.dataset.tab)));$('yearSelect').addEventListener('change',e=>{state.year=Number(e.target.value);selectedDate=yearStart(state.year);persist();render()});function fillYears(){let y=new Date().getFullYear();$('yearSelect').innerHTML=Array.from({length:7},(_,i)=>y-2+i).map(v=>`<option value="${v}">${isSchool()?v+'-'+(v+1):v}</option>`).join('');$('yearSelect').value=state.year}
['morningStart','morningEnd','afternoonStart','afternoonEnd','extraStart','extraEnd','breakMinutes'].forEach(id=>$(id).addEventListener('input',updateDayTotal));$('dayDate').addEventListener('change',e=>{selectedDate=e.target.value;let v=state.days[selectedDate];if(v)selectDay(selectedDate);else{renderCalendar();renderSelectedPreview()}});
$('dayCodeToggle').addEventListener('click',()=>{let open=$('dayCodeButtons').classList.toggle('hidden')===false;$('dayCodeToggle').setAttribute('aria-expanded',String(open))});
$('dayForm').addEventListener('submit',e=>{e.preventDefault();let date=$('dayDate').value;if(!date)return;let v={code:$('dayCode').value,ms:$('morningStart').value,me:$('morningEnd').value,as:$('afternoonStart').value,ae:$('afternoonEnd').value,xs:$('extraStart').value,xe:$('extraEnd').value,br:Number($('breakMinutes').value)||0,note:$('dayNote').value};if(codesSansHoraires.includes(v.code))viderHoraires(v);if(dayMinutes(v)<0)return;state.days[date]=v;selectedDate=date;save();showNotice('Journée enregistrée',`La journée du ${date} a été enregistrée. Durée calculée : ${fmtHours(dayMinutes(v))}.`)});$('printCalendar').addEventListener('click',()=>{$('printTitle').textContent=`Calendrier annuel ${yearLabel()} — ${state.name} — Mon Temps Territorial (application réalisée par Jérôme Lochon)`;window.print()});
$('applyMulti').addEventListener('click',()=>{let start=$('multiStart').value,end=$('multiEnd').value;if(!start||!end)return showNotice('Dates manquantes','Choisissez la date de début (« Du ») et la date de fin (« Au ») de la période.');if(end<start)return showNotice('Période incorrecte','La date de fin doit être après la date de début.');let v={code:$('dayCode').value,ms:$('morningStart').value,me:$('morningEnd').value,as:$('afternoonStart').value,ae:$('afternoonEnd').value,xs:$('extraStart').value,xe:$('extraEnd').value,br:Number($('breakMinutes').value)||0,note:$('dayNote').value};if(codesSansHoraires.includes(v.code))viderHoraires(v);if(dayMinutes(v)<0)return showNotice('Horaires incorrects','Vérifiez les horaires de la journée à appliquer.');let chosen=new Set([...document.querySelectorAll('[data-multi-day]')].filter(c=>c.checked).map(c=>Number(c.dataset.multiDay)));if(!chosen.size)return showNotice('Aucun jour coché','Cochez au moins un jour de semaine (Lun, Mar…).');let dates=[];for(let d=dateObj(start);d<=dateObj(end);d.setDate(d.getDate()+1)){let wd=(d.getDay()+6)%7;if(chosen.has(wd))dates.push(iso(d.getFullYear(),d.getMonth(),d.getDate()))}if(!dates.length)return showNotice('Aucun jour dans la période','Aucune date de la période ne correspond aux jours cochés.');let existing=dates.filter(x=>state.days[x]).length;if(!confirm(`Appliquer cette journée (${v.code}, ${fmtHours(dayMinutes(v))}) à ${dates.length} jour(s) ?${existing?`\nAttention : ${existing} journée(s) déjà saisie(s) seront remplacée(s).`:''}`))return;dates.forEach(x=>state.days[x]={...v});selectedDate=dates[0];save();selectDay(selectedDate);showNotice('Saisie multiple terminée',`${dates.length} journée(s) enregistrée(s) pour ${state.name} du ${start} au ${end}.`)});$('multiStart').value=selectedDate;$('multiEnd').value=selectedDate;$('dayDate').addEventListener('change',()=>{if(!$('multiStart').value)$('multiStart').value=$('dayDate').value});
$('clearDay').onclick=()=>{let date=$('dayDate').value;if(state.days[date]){delete state.days[date];save();selectDay(date);showNotice('Journée effacée','La saisie de cette journée a été supprimée.')}};
function parseNum(v){let n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isNaN(n)?0:n}
function fmtHM(min){min=Math.round(min);let h=Math.floor(min/60),m=min%60;return m?`${h} h ${String(m).padStart(2,'0')}`:`${h} h`}
function quotityText(q){if(!q)return'';let base=parseNum(($('annualTarget')||{}).value)||1607;let sem=35*60*q/100,an=base*q/100;return `À ${String(q).replace('.',',')} % : temps de travail ≈ <strong>${fmtHM(sem)} par semaine</strong> · avec l'objectif de référence à ${String(base).replace('.',',')} h, l'application affichera un objectif annuel de ≈ <strong>${fmtHM(an*60)}</strong> (elle applique la quotité toute seule : laissez la valeur de référence, par exemple 1 607, dans le champ Objectif).`}
function updateQuotityInfo(){let el=$('quotityInfo');if(el)el.innerHTML=quotityText(parseNum($('quotity').value))}
function updateNewQuotityInfo(){let el=$('newQuotityInfo');if(el)el.innerHTML=quotityText(parseNum($('newQuotity').value))}
$('profileForm').addEventListener('submit',e=>{e.preventDefault();state.name=$('agentName').value.trim()||state.name;state.quotity=parseNum($('quotity').value)||100;state.target=parseNum($('annualTarget').value)||1607;state.quotityStart=$('quotityStart').value||yearStart(state.year);state.leave=Number($('annualLeave').value)||0;state.rtt=Number($('rttDays').value)||0;let newMode=$('yearMode')?$('yearMode').value:'civil';if(newMode!==(state.yearMode||'civil')){state.yearMode=newMode;selectedDate=yearStart(state.year);fillYears()}save();showNotice('Profil enregistré','Les paramètres du profil ont été mis à jour.')});$('counterForm').addEventListener('submit',e=>{e.preventDefault();document.querySelectorAll('[data-counter]').forEach(input=>state.counters[input.dataset.counter]=Math.max(0,Number(input.value)||0));state.leave=state.counters.CA;state.rtt=state.counters.RTT;save();showNotice('Compteurs enregistrés','Les droits annuels ont été mis à jour. Les consommations sont calculées à partir des journées saisies.')});
$('changeForm').addEventListener('submit',e=>{e.preventDefault();let date=$('changeDate').value;if(!date)return;state.changes=state.changes.filter(c=>c.date!==date);state.changes.push({date,q:parseNum($('newQuotity').value),t:parseNum($('newTarget').value)});save();showNotice('Changement ajouté',`La nouvelle quotité de ${$('newQuotity').value}% s'applique à partir du ${date}. Les heures antérieures sont conservées.`)});
$('quotity').addEventListener('input',updateQuotityInfo);$('annualTarget').addEventListener('input',updateQuotityInfo);$('newQuotity').addEventListener('input',updateNewQuotityInfo);updateQuotityInfo();updateNewQuotityInfo();
$('weeklySchedule').addEventListener('input',()=>{});$('scheduleForm').addEventListener('submit',e=>{e.preventDefault();document.querySelectorAll('[data-week]').forEach(inp=>state.schedule[Number(inp.dataset.week)][Number(inp.dataset.slot)]=inp.value);save();showNotice('Horaires enregistrés','Les horaires habituels ont été mis à jour. Les journées déjà saisies ne sont pas modifiées.')});$('codesList').addEventListener('change',e=>{let i=e.target.dataset.codeLabel??e.target.dataset.codeColor;if(i===undefined)return;let c=state.codes[Number(i)];if(e.target.dataset.codeLabel!==undefined)c.label=e.target.value;if(e.target.dataset.codeColor!==undefined)c.color=e.target.value;save()});$('codesList').addEventListener('click',e=>{let i=e.target.dataset.deleteCode;if(i!==undefined){let c=state.codes.splice(Number(i),1)[0];Object.values(state.days).forEach(d=>{if(d.code===c.code)d.code='TR'});save()}});$('addCode').onclick=()=>{let code=$('newCode').value.trim().toUpperCase(),label=$('newLabel').value.trim();if(!code||!label)return showNotice('Informations manquantes','Indiquez une abréviation et un libellé.');if(state.codes.some(c=>c.code===code))return showNotice('Code déjà utilisé','Choisissez une autre abréviation.');state.codes.push({code,label,color:$('newColor').value});$('newCode').value='';$('newLabel').value='';save()};$('changesList').addEventListener('click',e=>{let d=e.target.dataset.change;if(d){state.changes=state.changes.filter(c=>c.date!==d);save()}});

// Export PDF mensuel : détail des heures par catégorie + détail jour par jour.
function fillExportMonths(){let sel=$('exportMonth');if(!sel)return;let current=sel.value;sel.innerHTML=periodMonths().map(([y,m])=>`<option value="${y}-${m}">${monthLabel(y,m)}</option>`).join('');let now=new Date(),def=`${now.getFullYear()}-${now.getMonth()}`;sel.value=[...sel.options].some(o=>o.value===current)?current:([...sel.options].some(o=>o.value===def)?def:sel.options[0]?.value||'')}
function escapeHtml(x){return String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')}
function exportPdfMonth(){
 let [y,m]=$('exportMonth').value.split('-').map(Number),last=new Date(y,m+1,0).getDate();
 let monthName=new Date(y,m,1).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});
 let byCode={},dayRows=[],workedDays=0,workedMinutes=0,totalMinutes=0;
 for(let d=1;d<=last;d++){
  let date=iso(y,m,d),v=state.days[date];if(!v)continue;
  let code=v.code||'TR',mins=dayMinutes(v),info=codeInfo(code);
  if(!byCode[code])byCode[code]={days:0,minutes:0};byCode[code].days++;byCode[code].minutes+=mins;totalMinutes+=mins;
  if(isWorkCode(code)){workedDays++;workedMinutes+=mins}
  let ranges=[[v.ms,v.me],[v.as,v.ae],[v.xs,v.xe]].filter(([a,b])=>a&&b).map(([a,b])=>`${a} – ${b}`).join(' · ')||'—';
  dayRows.push(`<tr><td>${dateObj(date).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'})}</td><td><span class="chip" style="background:${info.color}">${escapeHtml(code)}</span> ${escapeHtml(info.label)}</td><td>${ranges}</td><td>${Number(v.br)||0} min</td><td class="num">${fmtHours(mins)}</td><td>${escapeHtml(v.note||'')}</td></tr>`);
 }
 let catRows=state.codes.filter(c=>byCode[c.code]).map(c=>{let x=byCode[c.code];return `<tr><td><span class="chip" style="background:${c.color}">${escapeHtml(c.code)}</span> ${escapeHtml(c.label)}</td><td class="num">${x.days}</td><td class="num">${fmtHours(x.minutes)}</td></tr>`}).join('');
 let html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Mon Temps Territorial — ${escapeHtml(state.name)} — ${monthName}</title><style>
 @page{size:A4;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#17323a;margin:0}h1{font-size:22px;margin:0 0 4px;color:#176b80}h2{font-size:16px;margin:22px 0 8px;color:#176b80}.sub{color:#5b737a;margin:0 0 14px}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.card{border:1px solid #cfe0e4;border-radius:10px;padding:10px 14px;min-width:130px}.card span{display:block;color:#5b737a;font-size:12px}.card strong{font-size:18px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border-bottom:1px solid #dbe7ea;padding:7px 8px;text-align:left;vertical-align:top}th{background:#eef5f6}.num{text-align:right;white-space:nowrap}.chip{display:inline-block;color:#fff;font-weight:bold;border-radius:6px;padding:2px 7px;font-size:11px}.foot{color:#5b737a;font-size:11px;margin-top:18px}@media print{button{display:none}}
 </style></head><body>
 <h1>Mon Temps Territorial — ${escapeHtml(state.name)} — ${monthName}</h1>
 <p class="sub">${escapeHtml(state.name||'Mon profil')} · Export mensuel du ${new Date().toLocaleDateString('fr-FR')}</p>
 <div class="cards"><div class="card"><span>Jours travaillés</span><strong>${workedDays}</strong></div><div class="card"><span>Heures travaillées</span><strong>${fmtHours(workedMinutes)}</strong></div><div class="card"><span>Total toutes catégories</span><strong>${fmtHours(totalMinutes)}</strong></div></div>
 <h2>Détail des heures par catégorie</h2>
 <table><thead><tr><th>Catégorie</th><th class="num">Jours</th><th class="num">Heures</th></tr></thead><tbody>${catRows||'<tr><td colspan="3">Aucune saisie ce mois-ci</td></tr>'}</tbody></table>
 <h2>Détail jour par jour</h2>
 <table><thead><tr><th>Date</th><th>Catégorie</th><th>Horaires</th><th>Pause</th><th class="num">Durée</th><th>Note</th></tr></thead><tbody>${dayRows.join('')||'<tr><td colspan="6">Aucune saisie ce mois-ci</td></tr>'}</tbody></table>
 <p class="foot">Document généré par Mon Temps Territorial. Choisissez « Enregistrer au format PDF » dans la fenêtre d'impression pour conserver ce bilan.</p>
 <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`;
 let w=window.open('','_blank');
 if(!w){showNotice('Fenêtre bloquée',"Autorisez les fenêtres pop-up pour générer le PDF, puis réessayez.");return}
 w.document.open();w.document.write(html);w.document.close();
}

$('exportCsv').onclick=()=>{let rows=[['Agent','Date','Code','Début matin','Fin matin','Début après-midi','Fin après-midi','Autre début','Autre fin','Pause minutes','Total minutes','Note']];Object.entries(state.days).filter(([d])=>inPeriod(d)).sort(([a],[b])=>a.localeCompare(b)).forEach(([d,v])=>rows.push([state.name,d,v.code,v.ms,v.me,v.as,v.ae,v.xs,v.xe,v.br,dayMinutes(v),v.note]));let csv='\ufeff'+rows.map(r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(';')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=`mon-temps-${state.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase()||'agent'}-${yearLabel()}.csv`;a.click();URL.revokeObjectURL(a.href)};
function showNotice(title,text){$('noticeTitle').textContent=title;$('noticeText').textContent=text;$('noticeDialog').showModal()}$('closeNotice').onclick=()=>$('noticeDialog').close();window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').classList.remove('hidden')});$('installBtn').onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').classList.add('hidden')}};
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});fillYears();selectedDate=yearStart(state.year);$('dayDate').value=selectedDate;$('quotityStart').value=state.quotityStart;render();selectDay(selectedDate);

// Export PDF annuel détaillé : totaux par catégorie, récap par mois, détail par mois et jour par jour.
function monthData(y,m){let last=new Date(y,m+1,0).getDate(),byCode={},dayRows=[],workedDays=0,workedMinutes=0,totalMinutes=0;
 for(let d=1;d<=last;d++){let date=iso(y,m,d),v=state.days[date];if(!v)continue;let code=v.code||'TR',mins=dayMinutes(v),info=codeInfo(code);
  if(!byCode[code])byCode[code]={days:0,minutes:0};byCode[code].days++;byCode[code].minutes+=mins;totalMinutes+=mins;
  if(isWorkCode(code)){workedDays++;workedMinutes+=mins}
  let ranges=[[v.ms,v.me],[v.as,v.ae],[v.xs,v.xe]].filter(([a,b])=>a&&b).map(([a,b])=>`${a} – ${b}`).join(' · ')||'—';
  dayRows.push(`<tr><td>${dateObj(date).toLocaleDateString('fr-FR',{weekday:'short',day:'numeric',month:'short'})}</td><td><span class="chip" style="background:${info.color}">${escapeHtml(code)}</span> ${escapeHtml(info.label)}</td><td>${ranges}</td><td>${Number(v.br)||0} min</td><td class="num">${fmtHours(mins)}</td><td>${escapeHtml(v.note||'')}</td></tr>`);}
 return {byCode,dayRows,workedDays,workedMinutes,totalMinutes}}
function catRowsHtml(byCode){return state.codes.filter(c=>byCode[c.code]).map(c=>{let x=byCode[c.code];return `<tr><td><span class="chip" style="background:${c.color}">${escapeHtml(c.code)}</span> ${escapeHtml(c.label)}</td><td class="num">${x.days}</td><td class="num">${fmtHours(x.minutes)}</td></tr>`}).join('')}
function exportPdfYear(){
 let y=state.year,months=periodMonths().map(([yy,mm])=>monthData(yy,mm));
 let yearByCode={},workedDays=0,workedMinutes=0,totalMinutes=0;
 months.forEach(mo=>{workedDays+=mo.workedDays;workedMinutes+=mo.workedMinutes;totalMinutes+=mo.totalMinutes;Object.entries(mo.byCode).forEach(([code,x])=>{if(!yearByCode[code])yearByCode[code]={days:0,minutes:0};yearByCode[code].days+=x.days;yearByCode[code].minutes+=x.minutes})});
 let s=allStats(),gap=Math.round(s.real-s.objective);
 let monthRows=months.map((mo,m)=>`<tr><td>${new Date(y,m,1).toLocaleDateString('fr-FR',{month:'long'})}</td><td class="num">${mo.workedDays}</td><td class="num">${fmtHours(mo.workedMinutes)}</td><td class="num">${fmtHours(mo.totalMinutes)}</td></tr>`).join('');
 let details=months.map((mo,m)=>{let name=new Date(y,m,1).toLocaleDateString('fr-FR',{month:'long',year:'numeric'});return `<h2 style="page-break-before:always">${name}</h2><p class="sub">${mo.workedDays} jour(s) travaillé(s) · ${fmtHours(mo.workedMinutes)} travaillées · total toutes catégories ${fmtHours(mo.totalMinutes)}</p><h3>Détail des heures par catégorie</h3><table><thead><tr><th>Catégorie</th><th class="num">Jours</th><th class="num">Heures</th></tr></thead><tbody>${catRowsHtml(mo.byCode)||'<tr><td colspan="3">Aucune saisie ce mois-ci</td></tr>'}</tbody></table><h3>Détail jour par jour</h3><table><thead><tr><th>Date</th><th>Catégorie</th><th>Horaires</th><th>Pause</th><th class="num">Durée</th><th>Note</th></tr></thead><tbody>${mo.dayRows.join('')||'<tr><td colspan="6">Aucune saisie ce mois-ci</td></tr>'}</tbody></table>`}).join('');
 let html=`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Mon Temps Territorial — ${escapeHtml(state.name)} — Année ${yearLabel()}</title><style>
 @page{size:A4;margin:14mm}body{font-family:Arial,Helvetica,sans-serif;color:#17323a;margin:0}h1{font-size:22px;margin:0 0 4px;color:#176b80}h2{font-size:17px;margin:22px 0 8px;color:#176b80}h3{font-size:14px;margin:16px 0 6px;color:#176b80}.sub{color:#5b737a;margin:0 0 14px}.cards{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}.card{border:1px solid #cfe0e4;border-radius:10px;padding:10px 14px;min-width:130px}.card span{display:block;color:#5b737a;font-size:12px}.card strong{font-size:18px}.neg{color:#dc2626}.pos{color:#059669}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border-bottom:1px solid #dbe7ea;padding:7px 8px;text-align:left;vertical-align:top}th{background:#eef5f6}.num{text-align:right;white-space:nowrap}.chip{display:inline-block;color:#fff;font-weight:bold;border-radius:6px;padding:2px 7px;font-size:11px}.foot{color:#5b737a;font-size:11px;margin-top:18px}
 </style></head><body>
 <h1>Mon Temps Territorial — ${escapeHtml(state.name)} — Année ${yearLabel()}</h1>
 <p class="sub">${escapeHtml(state.name||'Mon profil')} · Export annuel détaillé du ${new Date().toLocaleDateString('fr-FR')}</p>
 <div class="cards"><div class="card"><span>Objectif annuel</span><strong>${fmtHours(Math.round(s.objective))}</strong></div><div class="card"><span>Heures réalisées</span><strong>${fmtHours(s.real)}</strong></div><div class="card"><span>Écart à l'objectif</span><strong class="${gap>=0?'pos':'neg'}">${gap>0?'+':''}${fmtHours(gap)}</strong></div><div class="card"><span>Jours travaillés</span><strong>${workedDays}</strong></div><div class="card"><span>Heures travaillées</span><strong>${fmtHours(workedMinutes)}</strong></div><div class="card"><span>Total toutes catégories</span><strong>${fmtHours(totalMinutes)}</strong></div></div>
 <h2>Détail des heures par catégorie — année ${y}</h2>
 <table><thead><tr><th>Catégorie</th><th class="num">Jours</th><th class="num">Heures</th></tr></thead><tbody>${catRowsHtml(yearByCode)||'<tr><td colspan="3">Aucune saisie cette année</td></tr>'}</tbody></table>
 <h2>Récapitulatif par mois</h2>
 <table><thead><tr><th>Mois</th><th class="num">Jours travaillés</th><th class="num">Heures travaillées</th><th class="num">Total toutes catégories</th></tr></thead><tbody>${monthRows}</tbody></table>
 ${details}
 <p class="foot">Document généré par Mon Temps Territorial. Choisissez « Enregistrer au format PDF » dans la fenêtre d'impression pour conserver ce bilan annuel.</p>
 <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`;
 let w=window.open('','_blank');
 if(!w){showNotice('Fenêtre bloquée',"Autorisez les fenêtres pop-up pour générer le PDF, puis réessayez.");return}
 w.document.open();w.document.write(html);w.document.close();
}

$('exportPdfMonth').onclick=exportPdfMonth;
$('exportPdfYear').onclick=exportPdfYear;

// Bulle info au clic sur une date du calendrier annuel.
function closeDayBubble(){let el=$('dayBubbleOverlay');if(el)el.remove()}
function showDayBubble(date){
 closeDayBubble();
 let v=state.days[date],info=v?codeInfo(v.code||'TR'):null;
 let ranges=v?[[v.ms,v.me],[v.as,v.ae],[v.xs,v.xe]].filter(([a,b])=>a&&b).map(([a,b])=>`${a} – ${b}`).join(' · '):'';
 let body=v?`<div class="bubble-cat"><span class="code-chip" style="background:${info.color}">${escapeHtml(v.code||'TR')}</span> ${escapeHtml(info.label)}</div>
 <div class="bubble-lines">Horaires : ${ranges||'—'}<br>Pause : ${Number(v.br)||0} min<br><strong>Durée : ${fmtHours(dayMinutes(v))}</strong>${v.note?`<br>Note : ${escapeHtml(v.note)}`:''}</div>`
 :`<div class="bubble-lines">Aucune saisie enregistrée pour cette journée.</div>`;
 let overlay=document.createElement('div');overlay.id='dayBubbleOverlay';overlay.className='bubble-overlay';
 overlay.innerHTML=`<div class="bubble-card" role="dialog" aria-modal="true">
 <div class="bubble-date">${dateObj(date).toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
 ${body}
 <div class="bubble-actions"><button type="button" class="outline" id="bubbleEdit">Modifier</button><button type="button" class="primary" id="bubbleClose">Fermer</button></div></div>`;
 document.body.appendChild(overlay);
 overlay.addEventListener('click',e=>{if(e.target===overlay)closeDayBubble()});
 $('bubbleClose').onclick=closeDayBubble;
 $('bubbleEdit').onclick=()=>{closeDayBubble();selectDay(date);switchTab('entry')};
}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDayBubble()});

// Sauvegarde / restauration des données par fichier.
function backupData(){
 persist();
 let payload={app:'mon-temps-territorial',version:2,savedAt:new Date().toISOString(),data:store};
 let blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 let a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download=`mon-temps-territorial-sauvegarde-${new Date().toISOString().slice(0,10)}.json`;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 showNotice('Sauvegarde téléchargée',`Conservez ce fichier en lieu sûr. Il contient les ${store.agents.length} agent(s), leurs heures, catégories et réglages.`);
}
function restoreData(file){
 if(!file)return;
 file.text().then(text=>{
  let parsed;try{parsed=JSON.parse(text)}catch{showNotice('Fichier illisible',"Ce fichier n'est pas une sauvegarde valide de Mon Temps Territorial.");return}
  let data=parsed&&parsed.data?parsed.data:parsed;
  let isMulti=data&&Array.isArray(data.agents)&&data.agents.length&&data.agents.every(a=>a&&typeof a==='object'&&a.days&&typeof a.days==='object');
  let isLegacy=data&&typeof data==='object'&&data.days&&typeof data.days==='object';
  if(!isMulti&&!isLegacy){showNotice('Fichier illisible',"Ce fichier n'est pas une sauvegarde valide de Mon Temps Territorial.");return}
  if(!confirm('Restaurer cette sauvegarde ? Les données présentes sur cet appareil (tous les agents) seront remplacées par celles du fichier.'))return;
  store=storeFromData(data);
  if(!store.currentAgentId)store.currentAgentId=store.agents[0].id;
  state=store.agents.find(a=>a.id===store.currentAgentId)||store.agents[0];
  selectedDate=yearStart(state.year);save();selectDay(selectedDate);
  showNotice('Sauvegarde restaurée',`Les données ont été restaurées sur cet appareil : ${store.agents.length} agent(s).`);
 }).catch(()=>showNotice('Fichier illisible',"Impossible de lire ce fichier de sauvegarde."));
}
$('backupData').onclick=backupData;
$('restoreData').addEventListener('change',e=>{restoreData(e.target.files[0]);e.target.value=''});

// Gestion des agents : sélecteur en haut + liste dans Paramètres.
$('agentSelect').addEventListener('change',e=>switchAgent(e.target.value));
$('addAgent').onclick=()=>{
 let name=$('newAgentName').value.trim();
 if(!name)return showNotice('Nom manquant',"Indiquez le nom du nouvel agent, par exemple « Marie Dupont ».");
 if(store.agents.some(a=>a.name.toLowerCase()===name.toLowerCase()))return showNotice('Agent déjà présent',`Un agent nommé « ${name} » existe déjà. Choisissez un nom différent, ou ouvrez l'agent existant dans la liste.`);
 $('newAgentName').value='';addAgent(name);
 showNotice('Agent ajouté',`L'agent « ${name} » a été créé et est maintenant affiché. Réglez son objectif et ses compteurs dans Paramètres, puis saisissez ses journées.`);
};
$('newAgentName').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('addAgent').click()}});
$('agentsList').addEventListener('click',e=>{
 let openId=e.target.dataset.agentOpen,renameId=e.target.dataset.agentRename,deleteId=e.target.dataset.agentDelete;
 if(openId){switchAgent(openId);window.scrollTo({top:0,behavior:'smooth'});return}
 if(renameId){
  let a=store.agents.find(x=>x.id===renameId);if(!a)return;
  let name=prompt("Nouveau nom de l'agent :",a.name);
  if(name===null)return;
  if(!name.trim())return showNotice('Nom manquant',"Le nom de l'agent ne peut pas être vide.");
  renameAgent(renameId,name);return;
 }
 if(deleteId){
  let a=store.agents.find(x=>x.id===deleteId);if(!a)return;
  if(store.agents.length<=1)return showNotice('Suppression impossible',"C'est le dernier agent : il ne peut pas être supprimé.");
  if(!confirm(`Supprimer l'agent « ${a.name} » ?\n\nToutes ses saisies, son objectif et ses compteurs seront supprimés de cet appareil. Pensez à faire une sauvegarde avant si vous voulez les conserver.\n\nCette suppression est définitive sur cet appareil.`))return;
  deleteAgent(deleteId);
  showNotice('Agent supprimé',`L'agent « ${a.name} » et ses données ont été supprimés de cet appareil.`);
 }
});

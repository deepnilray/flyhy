// The Last Light: seven days, eight legs. Character choices record words/actions, not morality scores.
export const HISTORY_KEY='aster-coast-last-light-dialogue-v1';
export const options=Object.freeze({'d1-father':['ask','carry'],'d2-seats':['ask','alternatives'],'d4-delay':['honest','call'],'d4-home':['work','struggle'],'d5-account':['signed','protected'],'d6-hall':['come','silence'],'d7-crew':['help','alternatives'],'epilogue-seat':['sit','speak']});
export function normalizeLastLightHistory(old){
 const next={version:1,choices:{},films:{},epilogue:'unseen'};
 if(old?.version!==1)return next;
 for(const [id,v]of Object.entries(old.choices||{}))if(Object.hasOwn(options,id)&&options[id].includes(v))next.choices[id]=v;
 for(const [id,v]of Object.entries(old.films||{}))if(id==='epilogue'&&['finished','skip','error'].includes(v))next.films[id]=v;
 if(['pending','complete'].includes(old.epilogue))next.epilogue=old.epilogue;
 return next;
}
export function createLastLightHistory(storage=null,transaction=null){
 const fresh=()=>normalizeLastLightHistory(null);
 let state=fresh(),localOnly=!storage;
 function refresh(){
  if(transaction){state=normalizeLastLightHistory(transaction.read());return}
  if(localOnly)return;
  try{const old=JSON.parse(storage?.getItem(HISTORY_KEY)||'null');if(old?.version!==1)return;state=normalizeLastLightHistory(old)}catch{localOnly=true}
 }
 function save(){
  if(transaction){if(transaction.write(state))return true;refresh();return false}
  if(!localOnly)try{storage.setItem(HISTORY_KEY,JSON.stringify(state))}catch{localOnly=true}
  return true;
 }
 refresh();
 return Object.freeze({
  get:id=>{refresh();return state.choices[id]},
  choose(id,v){refresh();if(!Object.hasOwn(options,id)||!options[id].includes(v))return false;if(state.choices[id])return state.choices[id]===v;state.choices[id]=v;return save()},
  film:id=>{refresh();return state.films[id]},
  recordFilm(id,result){refresh();if(id!=='epilogue'||!['finished','skip','error'].includes(result))return false;if(state.films[id])return state.films[id]===result;state.films[id]=result;return save()},
  epilogueStatus(){refresh();return state.epilogue},
  beginEpilogue(){refresh();if(state.epilogue==='unseen'){state.epilogue='pending';if(!save())return false}return state.epilogue==='pending'},
  enterEpilogue(){refresh();if(transaction){if(state.epilogue==='complete')return false;return transaction.enterEpilogue()}if(state.epilogue==='unseen'){state.epilogue='pending';save()}return state.epilogue==='pending'},
  completeEpilogue(){refresh();if(state.epilogue==='complete')return true;state.epilogue='complete';return save()},
  snapshot:()=>{refresh();return structuredClone(state)},
  reset(){state=fresh();return save()}
 })
}
// A validated old completed campaign predates film history; recover the new
// finale once without touching its flight receipts or replaying eight legs.
export function recoverLegacyEpilogue(history,campaign,totalLegs){
 if(campaign?.status==='finished'&&Number.isInteger(totalLegs)&&totalLegs>0&&campaign.completed?.length===totalLegs&&history.epilogueStatus()==='unseen')return history.beginEpilogue();
 return false;
}
const l=(speaker,text)=>({speaker,text}),o=(id,text,speaker,reply)=>({id,text,reply:l(speaker,reply)}),c=(id,speaker,text,...opts)=>({id,speaker,text,options:opts});
const cb=(h,id,v,a,b)=>h.get(id)===v?a:b;
export function opening(m,h,{brief=false}={}){switch(m.id){
case 'letters-1':return [...(brief?[]:[l('Story summary','Ingrid offers Trygve a temporary position with the island air service. His first job is carrying spare parts and island post.'),l('Story summary','Trygve accepts the manifest. The post includes eight parcels and a sealed letter for Anders in Leknes.')]),c('d1-father','Ingrid','She waits for you to ask about your father.',o('ask','Is he still in Leknes?','Ingrid','Looking for workshop equipment. He didn’t ask about you.'),o('carry','I’ll take the letter.','Ingrid','It is addressed to your father, Trygve. Not just a delivery.')),{...l('Manifest','Eight parcels. One unstamped letter. He runs a thumb over his father’s name. The envelope stays sealed.'),paper:'letter'},...(brief?[]:[l('Eirik','Ceiling has lifted. Operations released the flight. Nobody needs you proving anything in the air.'),l('Trygve','The letter is still sealed.')])];
case 'cooler-1':return [l('Ingrid','The post is signed for. You are still on the roster. Asta has a cooler waiting for the return flight to Helle.'),l('Asta','Routine clinic supplies. Yellow seal intact, blue side up. There is another way if the weather closes.'),l('On the apron','Trygve pulls twice on the third strap. Asta stands there with the pen.'),l('Trygve','Do you want me to sign for it?'),l('Asta','Four years ago I took your word for it. Give me the strap.')];
case 'classroom-1':return [l('Ingrid','Yesterday, Signe asked about two seats. Leif can take Nora to her appointment in Gravdal. Liv has the school visit list for the same flight to Leknes.'),l('Leif','Henrik offered a cheaper connection. People here can’t pay more just to keep you flying.'),l('Trygve','Keep it. As an option.'),l('Manifest','Check passenger names and onward arrangements. Henningsvær is optional; the appointments and the visit come first.')];
case 'catch-1':return [l('Signe','Nora made it to her appointment yesterday. Today it is Leif’s order we’re trying to get through. These sealed fishery samples need to reach Helle.'),l('Henrik · dispatch','Snow has already cost time. This is exactly what our proposal would remove.'),c('d4-delay','Signe','Can you promise they will arrive on time?',o('honest','I can’t promise that.','Signe','Then say so in the record. I need the real figures.'),o('call','I’ll call when it’s safe.','Signe','All right. But I need the real figures, not a promise.')),l('Operations','The departure was held. Conditions have now been assessed for release. Direct is fine; Kabelvåg is optional.')];
case 'ferry-1':return [l('Ingrid','Signe lost yesterday’s order. Today rain has disrupted the ferry. Henrik is travelling with the passengers to see how the Helle–Leknes service works.'),l('Ingrid','His figures matter. So do the delays he can’t buy his way out of.'),l('Manifest','Passengers and essentials. Record the actual departure time, not the scheduled one.'),l('Passenger','A former air-force pilot ought to handle a little rain.'),l('Trygve','…'),l('Eirik','A watch isn’t a forecast. Operations released this flight after the wait.')];
case 'repair-1':return [l('Ingrid','The independent review says you can fly. Yesterday’s meeting does not erase the work still waiting. The pump part is here in Leknes; your father is expecting it.'),l('Anders · phone','Forty-seven. Not forty-seven B. I found it in Leknes.'),l('Marta · phone','The replacement bulb for the harbour hall is in the small box.'),l('Trygve','I’ll check both labels.'),l('Anders','That’s all I’m asking.')];
case 'harbour-1':return [l('Ingrid','The pump is back on, but the response teams are bringing patients off Skrova. There is no runway there. Rescue crews bring them ashore by sea when conditions allow; medical staff are in charge.'),l('Henrik · dispatch','My mother is one of them.'),c('d7-crew','Ingrid','We are waiting for the authorized transfer.',o('help','If they choose someone else, I’ll help load.','Ingrid','Good. This is about the patients.'),o('alternatives','Keep the other transport options ready.','Ingrid','The coordinators are doing that. We wait.')),l('Operations','Medical staff and response coordinators have accounted for the patients and equipment. The transfer to Leknes is assessed and authorized. Alternatives remain available.')];
case 'harbour-2':return [
 l('Leknes · The apron','Two ambulances pull away for Gravdal. Anders is in the first. Henrik’s mother is in the second. The support team waits beside the replacement supplies.'),
 l('Elias','Trygve. You’re checking that strap for the third time.'),
 l('Trygve','It was the third one that came loose.'),
 l('Elias','I know. I was the one who fastened it.'),
 l('Flight deck','Rain drums against the roof. Elias pulls the strap tight, then holds it out for Trygve to check.'),
 l('Elias',cb(h,'d5-account','protected','You said you were protecting me. For four years I could hardly bear to hear anyone call me a good pilot.','You signed the report. I let you sit in that room alone.')),
 l('Trygve','Then stay. Read it back to me.'),
 l('Elias','Support team aboard. Replacement supplies secured. Third strap checked by both crew.'),
 l('Helle · Radio','Heavy rain across the sound. Runway lights at high intensity.'),
 l('Trygve','If we lose the lights?'),
 l('Elias','We go around. I’ll sign the delay myself.'),
 l('Trygve','Leave room for two signatures.')
];
default:return [l(m.dispatcher||'Dispatch',m.dispatch||'Check your manifest.'),l('Manifest',m.cargo||'Confirm load.')];}}
export function arrival(m,h){switch(m.id){
case 'letters-1':return [l('Marta · phone','Anders received the letter. It was Henrik’s proposal: cheaper freight if the workshop uses only his network.'),l('Marta · phone',cb(h,'d1-father','ask','He hasn’t signed it. He asked whether you knew what was in it.','He hasn’t signed it. He didn’t ask why you hadn’t come.')),l('Trygve','It was sealed.'),l('Ingrid · radio','Post signed for. Tomorrow’s roster… in pencil. Asta has a clinic cooler for the flight back to Helle.')];
case 'cooler-1':return [l('Eirik','The yellow seal is unbroken. Coffee?'),l('Asta · radio','Received. You can put my name down next to yours.'),l('Eirik','She checked for herself. That’s a good thing.'),l('Signe · phone','Leif has to escort Nora to Gravdal. Henrik’s cheaper route may not make their appointment.'),c('d2-seats','Signe','Can we keep a place for them?',o('ask','How many seats do they need?','Signe','Two. Let Ingrid confirm.'),o('alternatives','Check both connections first.','Signe','I will. We won’t promise what we can’t provide.'))];
case 'classroom-1':return [l('Leif','Nora made her onward appointment. I’ll keep my options open, rather than sign Henrik’s agreement today.'),l('Liv','We can justify the charter without preventing families from using cheaper alternatives.'),l('Nora','You forgot a line.'),l('Leif','She’s been drawing your route on the back of the timetable.'),l('Trygve','There’s Helle. There’s Leknes. Which line did I miss?'),l('Nora','The one that takes us home.'),l('Narration','Blue islands, yellow wings. Trygve folds the drawing into his flight notes.')];
case 'catch-1':return [l('Signe','The buyer turned away part of our samples. We lost the order. I won’t write that it was delivered as planned.'),l('Trygve',cb(h,'d4-delay','honest','Write the delay and loss.','I called, but it was still late. Write that.')),l('Eirik','You kept the crew safe. It still cost Signe money.'),l('Signe','Anders has written the number of a pump part on the back of this receipt. If it turns up in Leknes, he needs it here.'),l('Anders · phone','You have been flying past the harbour all week. Why haven’t you come home?'),c('d4-home','Anders','The answer does not come easily.',o('work','There’s work.','Anders','There was work here, too.'),o('struggle','I don’t know how to…','Anders','You could have tried.'))];
case 'ferry-1':return [l('Dispatch','The passengers made their connections. That night, the old investigation finding is circulated. A parent cancels a booking.'),l('Later · Leknes meeting','Anders is linked by video from Skrova. Ingrid asks the whole finding be considered.'),l('Elias','I made the original cargo mistake. He brought the aircraft down. A passenger was injured and clinic supplies were damaged.'),l('Elias','He concealed what happened to protect me. I told the investigators the truth months later.'),l('Henrik','Was Trygve’s report true?'),l('Elias','No.'),c('d5-account','Elias','The room turns to Trygve.',o('signed','The report was mine. I signed it.','Ingrid','And that is the report we have to answer for.'),o('protected','I thought I could protect him. I lied.','Ingrid','Loyalty didn’t excuse the false report.')),l('Trygve','I was responsible for it.'),l('Anders · video','I defended you. Then you were gone.'),l('Trygve',cb(h,'d4-home','struggle','I… left you to answer for me. I’m sorry.','I let you believe the wrong thing. Then I disappeared.')),l('Anders · video','Four years, Trygve.'),l('Ingrid','The operator will review your eligibility independently. I won’t go around that decision.'),l('Later · operations','The independent review confirms Trygve remains eligible. Trust is still to be earned.')];
case 'repair-1':return [l('Eirik','Pump component and the hall bulb delivered here at Helle. They can go onward to Skrova.'),l('Later · Anders by phone','It turns again. Your mother didn’t hope people would admire you. She hoped they could trust you.'),l('Trygve','…'),c('d6-hall','Anders','The line stays open.',o('come','I’ll come to the hall.','Anders','All right.'),o('silence','Stay on the line.','Anders','I’m here.'))];
case 'harbour-1':return [l('Response coordinator','Medical staff received the patients at Leknes for onward care at Gravdal. Anders and Henrik’s mother are among those transferred.'),l('Narration','Trygve watches the ambulances leave for Gravdal.'),l('Operations','Replacement supplies and a support team are ready for Helle. The regional response continues.')];
case 'harbour-2':{
 const seconds=Number.isFinite(m.completedTime)?Math.round(m.completedTime):null;
 const record=seconds===null?'Eighth delivery received.':('Leknes to Helle. '+Math.floor(seconds/60)+' minutes, '+seconds%60+' seconds. Eighth delivery received.');
 return [
  l('Helle · Operations',record+' The support team heads out into the rain.'),
  l('Ingrid','The time, the waits, the decisions. Check it before you sign.'),
  l('The logbook','Trygve signs. He slides the book across to Elias, who unfolds a sheet tucked inside the cover.'),
  l('Elias','Look what your father sent back with the pump receipt.'),
  {...l('Henrik’s proposal',cb(h,'d1-father','ask','The letter from the first flight. Now Trygve knows why his father asked if he’d read it.','The letter from the first flight. Trygve recognises the torn corner where he ran his thumb along the seal.')),paper:'clause'},
  {...l('Anders · In pencil','Both ways.'),paper:'amendment'},
  l('Henrik · Phone',cb(h,'d7-crew','alternatives','You kept the other transport standing by. That was my driver at the quay.','The van that brought her to the quay was one of ours.')),
  l('Henrik · Phone','Mum rang from Gravdal. She wanted to know who to thank.'),
  l('Henrik · Phone','I got as far as the driver, the boat crew, you two… Then she asked me which one I was trying to put out of work.'),
  l('Trygve','What did you tell her?'),
  l('Henrik · Phone','I asked for a pencil.'),
  l('Ingrid','A trial. Air, road and ferry. We keep the figures for all three.'),
  l('The logbook','Elias turns back to the eighth page. He signs beside Trygve.'),
  l('Elias','There. Now you can go and see him.')
 ];
}
default:return [l(m.handoverWho||'Dispatch',m.handoverLine||'Handover received.')];}}
export function epilogue(h){return [l('Several weeks later','Skrova residents return after safety checks and repairs. Anders is recovering. Henrik’s mother has returned home.'),l('The harbour hall','The repaired lamp above the door is shining. Nora’s yellow-winged aeroplane hangs beside the post list.'),l('Ingrid · message','Next week’s roster. Your name is in ink.'),l('Trygve','Dad, I brought the new agreement.'),l('Anders','Put it with the post. You can stay even when you’ve nothing to deliver.'),l('Anders',cb(h,'d6-hall','come','You came. I saved you a seat.','There’s a seat, Trygve.')),c('epilogue-seat','Anders','He leaves a seat for you.',o('sit','Take the saved seat.','Anders','Coffee?'),o('speak','I… should have come sooner.','Anders','Yes. Sit down.')),{film:'epilogue',speaker:'The reunion',text:'The conversation continues.',fallback:[l('Anders',"You don't have to explain it tonight."),l('Trygve','I never knew how.'),l('Anders','I know.'),l('Anders',"Your coffee's getting cold.")]},l('The harbour hall','Under the lamp, someone has drawn a second line on Nora’s map. It runs all the way home.'),l('Anders','You keeping that coat on?'),l('Narration','Trygve takes it off.')];}

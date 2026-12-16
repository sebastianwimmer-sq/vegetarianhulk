(function(){
  'use strict';
  var EN=(document.documentElement.lang||'').indexOf('en')===0;function L(d,e){return EN?e:d;}   // eine Datei für DE und EN
  var ruhig=VB.ruhig(),buch=document.getElementById('buch'),links=document.getElementById('links'),rechts=document.getElementById('rechts');
  var seite=0,laeuft=false,schmal=function(){return innerWidth<=760;};
  var NAME_KEY='vb2027-gehoert';
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function heute(){return new Date().toLocaleDateString(L('de-DE','en-GB'),{day:'numeric',month:'long',year:'numeric'});}

  /* Seiteninhalt: 0 = Vorsatz + Inhalt, 1..6 = Bereich */
  function linksHtml(i){
    if(i===0){var n='';try{n=localStorage.getItem(NAME_KEY)||'';}catch(e){}
      return '<div class="vorsatz" style="position:absolute;inset:0"><div class="gehoert"><p>'+L('Dieses Buch gehört','This book belongs to')+'</p><input id="gehoert" type="text" maxlength="60" autocomplete="name" aria-label="'+L('Dieses Buch gehört','This book belongs to')+'" value="'+esc(n)+'" placeholder="'+L('Dein Name','Your name')+'"></div></div><span class="bund"></span>';}
    var b=VB.bereiche()[i-1];
    return '<div class="foto-seite" style="position:absolute;inset:0;background-image:url('+b.bild+')"><span class="unterschrift">'+esc(b.name)+'</span></div><span class="bund"></span>';
  }
  function rechtsHtml(i){
    if(i===0){
      return '<div class="inhalt"><h2>'+L('Sechs Gipfel für dieses Jahr','Six summits for this year')+'</h2><ol>'+VB.bereiche().map(function(b,k){var ok=VB.voll(b);
        return '<li><button type="button" data-geh="'+(k+1)+'"><span class="n">'+esc(b.name)+'</span><span class="s'+(ok?' da':'')+'">'+(ok?L('eingetragen','entered'):L('noch offen','still open'))+'</span></button></li>';}).join('')+'</ol></div><span class="bund"></span>';}
    var b=VB.bereiche()[i-1],ok=VB.voll(b);
    return '<form class="eintrag" data-id="'+b.id+'"><div class="kopfzeile"><span>'+L('Gipfelbuch 2027','Summit book 2027')+'</span><span>'+L('Seite ','Page ')+(i*2+1)+'</span></div>'+
      '<h2>'+esc(b.name)+'</h2>'+(VB.istBeispiel()?'<p class="bsp">'+L('Beispieltext. Schreib einfach darüber.','Example text. Just write over it.')+'</p>':'')+'<div data-vb-foto="'+b.id+'"></div>'+
      VB.felder.map(function(f){return '<div class="zeile"><label for="c-'+f.id+'">'+esc(f.titel)+'</label><textarea id="c-'+f.id+'" data-feld="'+f.id+'" rows="1" maxlength="280" placeholder="'+esc(f.hilfe)+'">'+esc(b[f.id]||'')+'</textarea></div>';}).join('')+
      '<div class="fuss"><span id="c-gesichert" aria-live="polite"></span><span class="stempel'+(ok?' da':'')+'">'+L('Eingetragen · ','Entered · ')+esc(b.datum||heute())+'</span></div></form><span class="bund"></span>';
  }
  function hoehe(t){t.style.height='auto';t.style.height=t.scrollHeight+'px';}
  function zeigen(i){links.innerHTML=linksHtml(i);rechts.innerHTML=rechtsHtml(i);seite=i;
    [].forEach.call(rechts.querySelectorAll('textarea'),hoehe);
    document.getElementById('wo').textContent=i===0?L('Inhalt','Contents'):(L('Gipfel ','Summit ')+i+L(' von 6',' of 6'));
    document.getElementById('zurueck').disabled=i===0;document.getElementById('weiter').disabled=i===6;}
  zeigen(0);

  /* Aufschlagen */
  function aufschlagen(){buch.classList.remove('zu');buch.classList.add('offen');document.getElementById('deckel').inert=true;document.getElementById('steuer').hidden=false;
    setTimeout(function(){var b=rechts.querySelector('button');if(b)b.focus({preventScroll:true});},ruhig?0:1300);}
  document.getElementById('auf').addEventListener('click',aufschlagen);
  if(VB.weg&&VB.weg().fertig)aufschlagen();   // wer den Weg gegangen ist, kommt zu seinem offenen Buch zurück, nicht zum Deckel

  /* Umblättern: ein echtes Blatt dreht sich um den Bund */
  function blaettern(ziel){
    if(laeuft||ziel===seite||ziel<0||ziel>6)return;
    if(ruhig||schmal()){
      if(schmal()&&!ruhig){buch.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}],{duration:180,easing:'ease-in'}).onfinish=function(){zeigen(ziel);scrollTo({top:0});buch.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'});};}
      else zeigen(ziel);return;}
    laeuft=true;var vor=ziel>seite,blatt=document.createElement('div');blatt.className='blatt';
    if(vor){blatt.style.right='0';blatt.style.transformOrigin='left center';
      blatt.innerHTML='<div class="vs papier">'+rechts.innerHTML+'</div><div class="rs">'+linksHtml(ziel)+'</div><span class="glanz"></span>';
      rechts.innerHTML=rechtsHtml(ziel);}
    else{blatt.style.left='0';blatt.style.transformOrigin='right center';
      blatt.innerHTML='<div class="vs">'+links.innerHTML+'</div><div class="rs papier">'+rechtsHtml(ziel)+'</div><span class="glanz"></span>';
      links.innerHTML=linksHtml(ziel);}
    // Das Blatt ist nur ein Bild der Seite: keine doppelten IDs (Labels, Fokus, Vorleser), nicht bedienbar
    [].forEach.call(blatt.querySelectorAll('[id]'),function(e){e.removeAttribute('id');});[].forEach.call(blatt.querySelectorAll('label[for]'),function(e){e.removeAttribute('for');});
    blatt.setAttribute('aria-hidden','true');blatt.inert=true;
    buch.appendChild(blatt);
    [].forEach.call(blatt.querySelectorAll('textarea'),hoehe);
    var w=vor?-180:180;
    var a=blatt.animate([{transform:'rotateY(0deg)'},{transform:'rotateY('+(w/2)+'deg) translateZ(30px)',offset:.5},{transform:'rotateY('+w+'deg)'}],{duration:1050,easing:'cubic-bezier(.45,.05,.25,1)',fill:'forwards'});
    blatt.querySelector('.glanz').animate([{opacity:0},{opacity:.9,offset:.45},{opacity:0}],{duration:1050,fill:'forwards'});
    a.onfinish=function(){blatt.remove();zeigen(ziel);laeuft=false;var t=rechts.querySelector('textarea,button');if(t)t.focus({preventScroll:true});};
  }
  document.getElementById('weiter').addEventListener('click',function(){blaettern(seite+1);});
  document.getElementById('zurueck').addEventListener('click',function(){blaettern(seite-1);});
  addEventListener('keydown',function(e){if(!buch.classList.contains('offen'))return;var t=e.target.tagName;if(t==='TEXTAREA'||t==='INPUT')return;
    if(e.key==='ArrowRight')blaettern(seite+1);if(e.key==='ArrowLeft')blaettern(seite-1);});
  var x0=null;buch.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;},{passive:true});
  buch.addEventListener('touchend',function(e){if(x0===null)return;var d=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(d)>60)blaettern(seite+(d<0?1:-1));});

  rechts.addEventListener('click',function(e){var b=e.target.closest('[data-geh]');if(b)blaettern(+b.dataset.geh);});
  var zeit;
  rechts.addEventListener('input',function(e){var t=e.target;if(!t.dataset.feld)return;hoehe(t);var id=t.closest('form').dataset.id;VB.setze(id,t.dataset.feld,t.value);
    var b=VB.bereich(id);if(VB.voll(b)&&!b.datum){b.datum=heute();}
    var st=rechts.querySelector('.stempel');if(st){st.classList.toggle('da',VB.voll(b));}
    var bsp=rechts.querySelector('.bsp');if(bsp)bsp.remove();
    clearTimeout(zeit);var g=document.getElementById('c-gesichert');g.textContent='';zeit=setTimeout(function(){g.textContent=L('Im Browser gesichert','Saved in your browser');},500);});
  links.addEventListener('input',function(e){if(e.target.id==='gehoert'){try{localStorage.setItem(NAME_KEY,e.target.value.slice(0,60));}catch(x){}}});

  /* Licht folgt der Maus, Buch kippt leicht */
  if(VB.feinZeiger()&&!ruhig){var bg=document.querySelector('.szene .berg');
    addEventListener('pointermove',function(e){var x=e.clientX/innerWidth-.5,y=e.clientY/innerHeight-.5;
      bg.style.transform='scale(1.08) translate3d('+(-x*24).toFixed(1)+'px,'+(-y*14).toFixed(1)+'px,0)';
      if(!laeuft&&buch.classList.contains('offen'))buch.style.transform='rotateX('+(y*-3).toFixed(2)+'deg) rotateY('+(x*4).toFixed(2)+'deg)';});}
})();

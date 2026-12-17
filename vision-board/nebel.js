(function(){
  'use strict';
  var EN=(document.documentElement.lang||'').indexOf('en')===0;function L(d,e){return EN?e:d;}   // eine Datei für DE und EN
  var ruhig=VB.ruhig(),raum=document.getElementById('raum'),root=document.documentElement;
  /* Lage im Raum: x/y in %, z 0 (fern) bis 1 (nah), Neigung wie lose im Raum */
  var LAGE=[{x:15,y:31,z:.75,rx:6,ry:14,rz:-3},{x:84,y:28,z:.55,rx:4,ry:-16,rz:3},{x:10,y:74,z:.3,rx:-5,ry:18,rz:2},
            {x:30,y:80,z:.9,rx:-8,ry:10,rz:-2},{x:71,y:79,z:.8,rx:-7,ry:-12,rz:2.5},{x:91,y:70,z:.2,rx:-3,ry:-20,rz:-2}];
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function zeichnen(){
    raum.innerHTML=VB.bereiche().map(function(b,i){var l=LAGE[i];
      return '<button type="button" class="kachel'+(l.z<.4?' fern':'')+(VB.voll(b)?' voll':'')+'" data-id="'+b.id+'" data-z="'+l.z+'" style="--x:'+l.x+';--y:'+l.y+';--z:'+l.z+';--rx:'+l.rx+'deg;--ry:'+l.ry+'deg;--rz:'+l.rz+'deg;z-index:'+Math.round(l.z*10)+'">'+
        '<span class="innen"><span class="bild"><img src="'+b.bild+'" alt="" width="400" height="500" decoding="async"><span class="sonne'+(VB.voll(b)?' da':'')+'"></span><span class="name">'+esc(b.name)+(VB.voll(b)?'':'<small class="offen">'+L('Antippen und ausfüllen','Tap to fill in')+'</small>')+'</span></span></span>'+
        '<span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">'+(VB.voll(b)?L('Plan steht','Plan in place'):L('Plan fehlt noch','Plan still missing'))+'</span></button>';}).join('');
    stand();
  }
  function stand(){var n=VB.fortschritt();
    document.getElementById('zaehler').textContent=n===6?L('Alle sechs Pläne stehen. Die Sonne ist da.','All six plans are in place. The sun is up.'):(n+L(' von 6 Plänen stehen',' of 6 plans in place'));
    if(bereit)root.style.setProperty('--hell',(n/6).toFixed(3));}
  var bereit=false;zeichnen();
  requestAnimationFrame(function(){
    if(ruhig){raum.classList.remove('vorher');bereit=true;stand();return;}
    [].forEach.call(raum.children,function(k,i){k.style.transitionDelay=(300+i*120)+'ms';});
    raum.classList.remove('vorher');
    setTimeout(function(){[].forEach.call(raum.children,function(k){k.style.transitionDelay='';});bereit=true;stand();},1500);
  });

  /* Raum antwortet auf die Maus: nah bewegt sich mehr als fern */
  var ebenen=[].slice.call(document.querySelectorAll('.szene .ebene'));
  if(VB.feinZeiger()&&!ruhig&&innerWidth>820){
    var ziel={x:0,y:0},jetzt={x:0,y:0},laeuft=false;
    addEventListener('pointermove',function(e){ziel.x=e.clientX/innerWidth-.5;ziel.y=e.clientY/innerHeight-.5;if(!laeuft){laeuft=true;requestAnimationFrame(schritt);}});
    function schritt(){jetzt.x+=(ziel.x-jetzt.x)*.07;jetzt.y+=(ziel.y-jetzt.y)*.07;
      [].forEach.call(raum.children,function(k){var z=+k.dataset.z;k.style.setProperty('--px',(-jetzt.x*(14+z*46)).toFixed(1)+'px');k.style.setProperty('--py',(-jetzt.y*(10+z*30)).toFixed(1)+'px');k.style.setProperty('--ty',(jetzt.x*(10+z*16)).toFixed(2)+'deg');k.style.setProperty('--tx',(-jetzt.y*(8+z*12)).toFixed(2)+'deg');});
      ebenen.forEach(function(el,i){var t=[12,20,28,36,0,0][i];el.style.transform='translate3d('+(-jetzt.x*t).toFixed(1)+'px,'+(-jetzt.y*t*.5).toFixed(1)+'px,0)';});
      if(Math.abs(ziel.x-jetzt.x)+Math.abs(ziel.y-jetzt.y)>.0008)requestAnimationFrame(schritt);else laeuft=false;}
  }

  /* Halten (WCAG 2.2.2) */
  var halt=document.getElementById('halt');
  function setzeStill(s){root.classList.toggle('still',s);halt.setAttribute('aria-pressed',String(s));halt.textContent=s?L('Nebel bewegen','Move the fog'):L('Nebel anhalten','Stop the fog');}
  if(ruhig)setzeStill(true);
  halt.addEventListener('click',function(){setzeStill(!root.classList.contains('still'));});

  /* Ansicht */
  var ansicht=document.getElementById('ansicht'),schleier=document.getElementById('schleier'),offen=null,quelle=null;
  function hoehe(t){t.style.height='auto';t.style.height=t.scrollHeight+'px';}
  function oeffnen(k){
    VB.blattAuf(schliessen, 'karte');
    var b=VB.bereich(k.dataset.id);offen=b;quelle=k;
    document.getElementById('a-foto').style.backgroundImage='url('+b.bild+')';document.getElementById('a-foto-feld').setAttribute('data-vb-foto',b.id);
    document.getElementById('a-titel').textContent=b.name;document.getElementById('a-bsp').hidden=!VB.istBeispiel();document.getElementById('a-gesichert').textContent='';
    document.getElementById('a-felder').innerHTML=VB.felder.map(function(f){return '<label for="b-'+f.id+'">'+esc(f.titel)+'<small>'+esc(f.hilfe)+'</small></label><textarea id="b-'+f.id+'" data-feld="'+f.id+'" rows="1" maxlength="280">'+esc(b[f.id]||'')+'</textarea>';}).join('');
    ansicht.classList.add('an');schleier.classList.add('an');
    [].forEach.call(ansicht.querySelectorAll('textarea'),hoehe);
    var r=k.querySelector('.bild').getBoundingClientRect(),a=ansicht.getBoundingClientRect();
    var von='translate(-50%,-50%) translate('+(r.left+r.width/2-innerWidth/2)+'px,'+(r.top+r.height/2-innerHeight/2)+'px) scale('+(r.width/a.width)+','+(r.height/a.height)+')';
    if(ruhig)ansicht.style.transform='translate(-50%,-50%)';
    else{k.style.opacity='0';ansicht.animate([{transform:von,opacity:.6},{transform:'translate(-50%,-50%)',opacity:1}],{duration:700,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});}
    setTimeout(function(){var t=ansicht.querySelector('textarea');if(t)t.focus({preventScroll:true});},ruhig?0:650);
  }
  function schliessen(){
    if(!offen)return;VB.blattZu('karte');var k=quelle,id=offen.id;
    var fertig=function(){ansicht.classList.remove('an');ansicht.getAnimations().forEach(function(x){x.cancel();});ansicht.style.transform='';offen=null;zeichnen();
      var neu=raum.querySelector('[data-id="'+id+'"]');if(neu){neu.style.transition='none';neu.style.opacity='1';requestAnimationFrame(function(){neu.style.transition='';});neu.focus({preventScroll:true});}};
    schleier.classList.remove('an');
    if(ruhig){fertig();return;}
    var r=k.querySelector('.bild').getBoundingClientRect(),a=ansicht.getBoundingClientRect();
    ansicht.animate([{transform:'translate(-50%,-50%)',opacity:1},{transform:'translate(-50%,-50%) translate('+(r.left+r.width/2-innerWidth/2)+'px,'+(r.top+r.height/2-innerHeight/2)+'px) scale('+(r.width/a.width)+','+(r.height/a.height)+')',opacity:.4}],{duration:560,easing:'cubic-bezier(.6,0,.3,1)',fill:'forwards'}).onfinish=fertig;
  }
  raum.addEventListener('click',function(e){var k=e.target.closest('.kachel');if(k)oeffnen(k);});
  (function(){var z=document.getElementById('a-zu'),f=document.getElementById('a-form'),k=document.createElement('div');z.className='vb-zurueck';k.className='vb-karte-kopf';k.appendChild(z);f.insertBefore(k,f.firstChild);})();
  document.getElementById('a-zu').addEventListener('click',schliessen);schleier.addEventListener('click',schliessen);
  addEventListener('keydown',function(e){if(e.key==='Escape'&&offen)schliessen();
    if(e.key==='Tab'&&offen){var f=[].slice.call(ansicht.querySelectorAll('textarea,button')),a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}});
  var zeit;
  document.getElementById('a-form').addEventListener('input',function(e){var t=e.target;if(!t.dataset.feld)return;hoehe(t);VB.setze(offen.id,t.dataset.feld,t.value);document.getElementById('a-bsp').hidden=true;
    clearTimeout(zeit);var g=document.getElementById('a-gesichert');g.textContent='';zeit=setTimeout(function(){g.textContent=L('Im Browser gesichert','Saved in your browser');},500);stand();});
  VB.sicher(document.getElementById('leeren'),function(){VB.leeren();zeichnen();});
  VB.sicher(document.getElementById('beispiel'),function(){VB.beispielLaden();zeichnen();});
})();

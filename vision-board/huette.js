(function(){
  'use strict';
  var EN=(document.documentElement.lang||'').indexOf('en')===0;function L(d,e){return EN?e:d;}   // eine Datei für DE und EN
  var wand=document.getElementById('wand'), ruhig=VB.ruhig();
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

  function zeichnen(){
    wand.innerHTML=VB.bereiche().map(function(b){
      var ok=VB.voll(b);
      return '<button type="button" class="abzug" data-id="'+b.id+'"><span class="nadel"></span>'+
        '<span class="foto"><img src="'+b.bild+'" alt="" width="600" height="750" loading="lazy" decoding="async"></span>'+
        '<span class="unter"><span class="name">'+esc(b.name)+'</span><span class="haken'+(ok?' da':'')+'">'+(ok?L('Plan steht','Plan in place'):L('Antippen und ausfüllen','Tap to fill in'))+'</span></span>'+
        '<span class="wunsch">'+esc(b.wunsch||L('Noch kein Wunsch.','No wish yet.'))+'</span></button>';
    }).join('');
    stand();
  }
  function stand(){
    var n=VB.fortschritt();
    document.getElementById('zahl').textContent=n;
    document.getElementById('standtext').textContent=(n===1?L('von 6 Plänen steht','of 6 plans in place'):L('von 6 Plänen stehen','of 6 plans in place'));
    if(bereit)document.documentElement.style.setProperty('--morgen',(0.35+0.65*n/6).toFixed(2));
  }
  var bereit=false;
  zeichnen();

  /* Ankommen: jeder Abzug wird nacheinander angepinnt */
  requestAnimationFrame(function(){
    var abz=[].slice.call(wand.children);
    if(ruhig){wand.classList.remove('vorher');return;}
    abz.forEach(function(a,i){a.style.transitionDelay=(250+i*140)+'ms';});
    wand.classList.remove('vorher');
    setTimeout(function(){abz.forEach(function(a){a.style.transitionDelay='';});},1400);
  });

  /* Licht folgt der Maus, Szene in Ebenen */
  var ebenen=[].slice.call(document.querySelectorAll('.szene .ebene'));
  if(VB.feinZeiger()&&!ruhig){
    var ziel={x:.5,y:.5},jetzt={x:.5,y:.5},laeuft=false;
    addEventListener('pointermove',function(e){ziel.x=e.clientX/innerWidth;ziel.y=e.clientY/innerHeight;if(!laeuft){laeuft=true;requestAnimationFrame(schritt);}});
    function schritt(){
      jetzt.x+=(ziel.x-jetzt.x)*.08;jetzt.y+=(ziel.y-jetzt.y)*.08;
      document.documentElement.style.setProperty('--lx',(18+jetzt.x*30).toFixed(1));
      ebenen.forEach(function(el,i){var t=[10,18,0,0][i]||0;el.style.transform='translate3d('+((.5-jetzt.x)*t).toFixed(2)+'px,'+((.5-jetzt.y)*t*.6).toFixed(2)+'px,0)';});
      if(Math.abs(ziel.x-jetzt.x)+Math.abs(ziel.y-jetzt.y)>.001)requestAnimationFrame(schritt);else laeuft=false;
    }
  }

  /* Staub im Lichtkegel: Tiefe über Größe, Tempo, Deckkraft */
  var cv=document.querySelector('canvas.staub'),cx=cv.getContext('2d'),teile=[],still=ruhig,dpr=Math.min(devicePixelRatio||1,2);
  function groesse(){cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;}
  groesse();addEventListener('resize',groesse);
  for(var i=0;i<70;i++){var z=Math.random();teile.push({x:Math.random(),y:Math.random(),z:z,r:(.6+z*2.2),v:(.02+z*.06)/60,ph:Math.random()*6.3});}
  function staub(t){
    cx.clearRect(0,0,cv.width,cv.height);
    var lx=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lx'))||30)/100;
    teile.forEach(function(p){
      if(!still){p.y-=p.v;p.x+=Math.sin(t/2400+p.ph)*.00012;if(p.y<-.02)p.y=1.02;}
      var d=Math.hypot((p.x-lx)*1.3,(p.y-.46)*1.6),a=Math.max(0,1-d/.45)*(.25+p.z*.6);if(a<.02)return;
      var X=p.x*cv.width,Y=p.y*cv.height,R=p.r*dpr*2.2,g=cx.createRadialGradient(X,Y,0,X,Y,R);
      g.addColorStop(0,'rgba(255,226,180,'+a+')');g.addColorStop(1,'rgba(255,226,180,0)');cx.fillStyle=g;cx.beginPath();cx.arc(X,Y,R,0,6.29);cx.fill();
    });
    if(!still)requestAnimationFrame(staub);
  }
  requestAnimationFrame(staub);
  var halt=document.getElementById('halt');
  if(ruhig){halt.textContent=L('Staub bewegen','Move the dust');halt.setAttribute('aria-pressed','true');}
  halt.addEventListener('click',function(){still=!still;halt.setAttribute('aria-pressed',String(still));halt.textContent=still?L('Staub bewegen','Move the dust'):L('Staub anhalten','Stop the dust');if(!still)requestAnimationFrame(staub);});

  /* Karte: vom Abzug in die Hand, umdrehen, Rückseite beschreiben */
  var karte=document.getElementById('karte'),dreher=document.getElementById('dreher'),dunkel=document.getElementById('dunkel'),offen=null,quelle=null;
  function felderBauen(b){
    document.getElementById('k-felder').innerHTML=VB.felder.map(function(f){
      return '<label for="f-'+f.id+'">'+esc(f.titel)+'<small>'+esc(f.hilfe)+'</small></label><textarea id="f-'+f.id+'" data-feld="'+f.id+'" rows="2" maxlength="280">'+esc(b[f.id]||'')+'</textarea>';
    }).join('');
    [].forEach.call(document.querySelectorAll('#k-felder textarea'),hoehe);
  }
  function hoehe(t){t.style.height='auto';t.style.height=t.scrollHeight+'px';}
  function oeffnen(knopf){
    VB.blattAuf(schliessen, 'karte');
    var b=VB.bereich(knopf.dataset.id);offen=b;quelle=knopf;
    document.getElementById('k-bild').src=b.bild;document.getElementById('k-klein').src=b.bild;document.getElementById('k-vname').textContent=b.name;document.getElementById('k-foto').setAttribute('data-vb-foto',b.id);
    document.getElementById('k-titel').textContent=b.name;document.getElementById('k-bsp').hidden=!VB.istBeispiel();
    document.getElementById('k-gesichert').textContent='';felderBauen(b);
    var r=knopf.getBoundingClientRect(),kw=karte.offsetWidth||560,kh=karte.offsetHeight||720;
    karte.classList.add('an');dunkel.classList.add('an');knopf.style.visibility='hidden';
    var kr=karte.getBoundingClientRect();kw=kr.width;kh=kr.height;
    var dx=r.left+r.width/2-(innerWidth/2),dy=r.top+r.height/2-(innerHeight/2),s=r.width/kw;
    var von='translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale('+s+') rotate('+(getComputedStyle(knopf).getPropertyValue('--dreh')||'0deg')+')';
    var zu='translate(-50%,-50%)';
    if(ruhig){karte.style.transform=zu;dreher.style.transform='rotateY(180deg)';}
    else{
      karte.animate([{transform:von},{transform:zu}],{duration:620,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
      dreher.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(0deg)',offset:.35},{transform:'rotateY(180deg)'}],{duration:1100,easing:'cubic-bezier(.5,0,.2,1)',fill:'forwards'});
    }
    setTimeout(function(){var t=karte.querySelector('textarea');if(t)t.focus({preventScroll:true});},ruhig?0:1050);
  }
  function schliessen(){
    if(!offen)return;VB.blattZu('karte');var knopf=quelle;
    var r=knopf.getBoundingClientRect(),kr=karte.getBoundingClientRect();
    var dx=r.left+r.width/2-innerWidth/2,dy=r.top+r.height/2-innerHeight/2,s=r.width/kr.width;
    var fertig=function(){karte.classList.remove('an');karte.getAnimations().forEach(function(a){a.cancel();});dreher.getAnimations().forEach(function(a){a.cancel();});karte.style.transform='';dreher.style.transform='';zeichnen();var neu=wand.querySelector('[data-id="'+offen.id+'"]');offen=null;if(neu)neu.focus({preventScroll:true});};
    dunkel.classList.remove('an');
    if(ruhig){fertig();return;}
    dreher.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(360deg)'}],{duration:520,easing:'cubic-bezier(.5,0,.2,1)',fill:'forwards'});
    karte.animate([{transform:'translate(-50%,-50%)'},{transform:'translate(-50%,-50%) translate('+dx+'px,'+dy+'px) scale('+s+')'}],{duration:560,delay:380,easing:'cubic-bezier(.6,0,.3,1)',fill:'forwards'}).onfinish=fertig;
  }
  wand.addEventListener('click',function(e){var k=e.target.closest('.abzug');if(k)oeffnen(k);});
  // 17.12.: Zurück steht oben auf der Rückseite, wie in jedem Blatt (vorher nur unten, auf dem Handy unter dem Falz)
  (function(){var z=document.getElementById('k-zu'),f=document.getElementById('k-form'),k=document.createElement('div');z.className='vb-zurueck';k.className='vb-karte-kopf';k.appendChild(z);f.insertBefore(k,f.firstChild);})();
  document.getElementById('k-zu').addEventListener('click',schliessen);
  dunkel.addEventListener('click',schliessen);
  addEventListener('keydown',function(e){if(e.key==='Escape'&&offen)schliessen();
    if(e.key==='Tab'&&offen){var f=[].slice.call(karte.querySelectorAll('textarea,button')),a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus();}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}}});
  var zeit;
  document.getElementById('k-form').addEventListener('input',function(e){var t=e.target;if(!t.dataset.feld)return;hoehe(t);VB.setze(offen.id,t.dataset.feld,t.value);
    document.getElementById('k-bsp').hidden=true;clearTimeout(zeit);var g=document.getElementById('k-gesichert');g.textContent='';zeit=setTimeout(function(){g.textContent=L('Im Browser gesichert','Saved in your browser');},500);stand();});
  VB.sicher(document.getElementById('leeren'),function(){VB.leeren();zeichnen();});
  VB.sicher(document.getElementById('beispiel'),function(){VB.beispielLaden();zeichnen();});
  setTimeout(function(){bereit=true;document.documentElement.style.setProperty('--morgen',(0.35+0.65*VB.fortschritt()/6).toFixed(2));},ruhig?0:200);
})();

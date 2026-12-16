(function () {
  'use strict';

  // Endereços que abrem cada app no iPad
  var APPS = {
    gmaps:   { nome: 'Google Maps', url: 'comgooglemaps://' },
    waze:    { nome: 'Waze',        url: 'waze://' },
    radar:   { nome: 'Radarbot',    url: 'radarbot://' },
    spotify: { nome: 'Spotify',     url: 'spotify:' },
    youtube: { nome: 'YouTube',     url: 'youtube://' }
  };

  // ---------- Ajustes salvos só neste aparelho ----------
  var CHAVE = 'painel-carro-ajustes';
  var padrao = { endereco: '', mapaCasa: 'gmaps', falar: true, radarAtalho: false, cidade: '' };

  function lerAjustes() {
    try {
      var salvo = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      return Object.assign({}, padrao, salvo);
    } catch (e) { return Object.assign({}, padrao); }
  }
  function gravarAjustes(a) {
    try { localStorage.setItem(CHAVE, JSON.stringify(a)); } catch (e) {}
  }
  var ajustes = lerAjustes();

  // ---------- Aviso na tela e voz ----------
  var aviso = document.getElementById('aviso');
  var timerAviso;
  function avisar(texto) {
    aviso.textContent = texto;
    aviso.classList.add('mostrar');
    clearTimeout(timerAviso);
    timerAviso = setTimeout(function () { aviso.classList.remove('mostrar'); }, 3500);
  }

  function falar(texto) {
    if (!ajustes.falar || !('speechSynthesis' in window)) return;
    try {
      var f = new SpeechSynthesisUtterance(texto);
      f.lang = 'pt-BR';
      var voz = speechSynthesis.getVoices().filter(function (v) { return v.lang === 'pt-BR'; })[0];
      if (voz) f.voice = voz;
      speechSynthesis.cancel();
      speechSynthesis.speak(f);
    } catch (e) {}
  }

  // ---------- Abrir apps ----------
  var timerFalha;
  function abrir(url, nome) {
    clearTimeout(timerFalha);
    // Se a página continuar aberta depois de 2,5 s, o app provavelmente não está instalado
    timerFalha = setTimeout(function () {
      if (document.visibilityState === 'visible') {
        avisar('Não consegui abrir: ' + nome + '. Confira se está instalado.');
        falar('Não consegui abrir ' + nome);
      }
    }, 2500);
    // Abre na hora, dentro do toque, senão o iPad pode bloquear
    window.location.href = url;
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') clearTimeout(timerFalha);
    else pedirTelaLigada();
  });

  function irPraCasa() {
    if (!ajustes.endereco) {
      avisar('Coloque o endereço de casa nos ajustes');
      falar('Coloque o endereço de casa nos ajustes');
      abrirAjustes();
      return;
    }
    var bruto = ajustes.endereco.trim();
    var coord = bruto.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    var destino = coord ? (coord[1] + ',' + coord[2]) : encodeURIComponent(bruto);
    if (ajustes.mapaCasa === 'waze') {
      var paramWaze = coord ? ('ll=' + destino) : ('q=' + destino);
      abrir('waze://?' + paramWaze + '&navigate=yes', 'Waze');
    } else {
      abrir('comgooglemaps://?daddr=' + destino + '&directionsmode=driving', 'Google Maps');
    }
  }

  Array.prototype.forEach.call(document.querySelectorAll('.app'), function (botao) {
    botao.addEventListener('click', function () {
      var id = botao.getAttribute('data-app');
      if (id === 'casa') return irPraCasa();
      if (id === 'radar' && ajustes.radarAtalho) {
        return abrir('shortcuts://run-shortcut?name=Radarbot', 'Atalho Radarbot');
      }
      var app = APPS[id];
      if (app) abrir(app.url, app.nome);
    });
  });

  // ---------- Hora e data ----------
  var hora = document.getElementById('hora');
  var data = document.getElementById('data');
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function relogio() {
    var agora = new Date();
    hora.textContent = dois(agora.getHours()) + ':' + dois(agora.getMinutes());
    try {
      var texto = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
      data.textContent = texto.charAt(0).toUpperCase() + texto.slice(1);
    } catch (e) { data.textContent = agora.toLocaleDateString(); }
  }
  relogio();
  setInterval(relogio, 1000);

  // ---------- Internet ----------
  var rede = document.getElementById('rede');
  function estadoRede() {
    if (navigator.onLine) { rede.textContent = 'Com internet'; rede.className = 'chip ok'; }
    else { rede.textContent = 'Sem internet'; rede.className = 'chip alerta'; }
  }
  window.addEventListener('online', estadoRede);
  window.addEventListener('offline', estadoRede);
  estadoRede();

  // ---------- Velocidade pelo GPS ----------
  var vel = document.getElementById('velocidade');
  var gps = document.getElementById('gps');
  var arcoVel = document.getElementById('arcoVelocidade');
  var arcoBrilho = document.getElementById('arcoBrilho');
  var ARCO_TOTAL = 401.43;
  var VEL_MAX = 160;
  var ultimaLeitura = 0;

  function atualizarArco(kmh) {
    if (!arcoVel) return;
    var offset;
    if (kmh === null || kmh === undefined || isNaN(kmh)) {
      offset = ARCO_TOTAL - 7;
    } else {
      var frac = Math.min(Math.max(kmh, 0), VEL_MAX) / VEL_MAX;
      offset = ARCO_TOTAL * (1 - frac);
      if (frac === 0) offset = ARCO_TOTAL - 7;
    }
    var valor = offset.toFixed(1);
    arcoVel.style.strokeDashoffset = valor;
    if (arcoBrilho) arcoBrilho.style.strokeDashoffset = valor;
  }
  atualizarArco(null);

  function marcarGps(texto, classe) { gps.textContent = texto; gps.className = 'chip ' + (classe || ''); }

  if ('geolocation' in navigator) {
    navigator.geolocation.watchPosition(function (pos) {
      ultimaLeitura = Date.now();
      var v = pos.coords.speed;
      if (v === null || v === undefined || isNaN(v) || v < 0) {
        vel.textContent = '0';
        atualizarArco(0);
      } else {
        var kmh = Math.round(v * 3.6);
        var exibido = kmh < 2 ? 0 : kmh;
        vel.textContent = String(exibido);
        atualizarArco(exibido);
      }
      marcarGps('GPS ok', 'ok');
    }, function (erro) {
      if (erro.code === 1) marcarGps('GPS bloqueado', 'alerta');
      else marcarGps('Procurando GPS', 'alerta');
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });

    // Sem leitura nova há 10 s: mostra que o sinal sumiu
    setInterval(function () {
      if (ultimaLeitura && Date.now() - ultimaLeitura > 10000) {
        vel.textContent = '--';
        atualizarArco(null);
        marcarGps('Procurando GPS', 'alerta');
      }
    }, 2000);
  } else {
    marcarGps('Sem GPS', 'alerta');
  }

  // ---------- Tela sempre ligada (quando o iPad deixar) ----------
  var trava = null;
  function pedirTelaLigada() {
    if (!('wakeLock' in navigator) || trava) return;
    navigator.wakeLock.request('screen').then(function (t) {
      trava = t;
      t.addEventListener('release', function () { trava = null; });
    }).catch(function () {});
  }
  document.addEventListener('click', pedirTelaLigada);
  pedirTelaLigada();

  // ---------- Janela de ajustes ----------
  var janela = document.getElementById('ajustes');
  var campoEndereco = document.getElementById('enderecoCasa');
  var campoMapa = document.getElementById('mapaCasa');
  var campoFalar = document.getElementById('falar');
  var campoRadarAtalho = document.getElementById('radarAtalho');
  var campoCidade = document.getElementById('cidadeMapa');

  function abrirAjustes() {
    campoEndereco.value = ajustes.endereco;
    campoMapa.value = ajustes.mapaCasa;
    campoFalar.checked = !!ajustes.falar;
    if (campoRadarAtalho) campoRadarAtalho.checked = !!ajustes.radarAtalho;
    campoCidade.value = ajustes.cidade;
    if (janela.showModal) janela.showModal(); else janela.setAttribute('open', '');
  }
  document.getElementById('abrirAjustes').addEventListener('click', abrirAjustes);

  function guardarCampos() {
    ajustes = {
      endereco: campoEndereco.value.trim(),
      mapaCasa: campoMapa.value,
      falar: campoFalar.checked,
      radarAtalho: campoRadarAtalho ? campoRadarAtalho.checked : false,
      cidade: campoCidade.value.trim()
    };
    gravarAjustes(ajustes);
  }

  janela.addEventListener('close', function () {
    guardarCampos();
    avisar('Ajustes salvos');
  });

  // Botões que abrem a App Store direto no app
  Array.prototype.forEach.call(document.querySelectorAll('[data-loja]'), function (botao) {
    botao.addEventListener('click', function () {
      guardarCampos();
      abrir('itms-apps://apps.apple.com/br/app/id' + botao.getAttribute('data-loja'), 'App Store');
    });
  });

  // Abre a cidade no Google Maps para baixar o mapa sem internet
  document.getElementById('baixarMapa').addEventListener('click', function () {
    guardarCampos();
    if (!ajustes.cidade) {
      avisar('Escreva o nome da cidade primeiro');
      falar('Escreva o nome da cidade primeiro');
      campoCidade.focus();
      return;
    }
    abrir('comgooglemaps://?q=' + encodeURIComponent(ajustes.cidade), 'Google Maps');
  });

  // Botão para forçar recarga limpa do painel (útil durante testes)
  var btnAtualizar = document.getElementById('atualizarPainel');
  if (btnAtualizar) {
    btnAtualizar.addEventListener('click', function () {
      guardarCampos();
      avisar('Atualizando painel...');
      var limpar = ('caches' in window)
        ? caches.keys().then(function (nomes) {
            return Promise.all(nomes.map(function (n) { return caches.delete(n); }));
          }).catch(function () {})
        : Promise.resolve();
      limpar.then(function () {
        if ('serviceWorker' in navigator) {
          return navigator.serviceWorker.getRegistrations().then(function (regs) {
            return Promise.all(regs.map(function (r) { return r.update().catch(function () {}); }));
          }).catch(function () {});
        }
      }).then(function () {
        window.location.reload();
      });
    });
  }

  // ---------- Funcionar sem internet ----------
  if ('serviceWorker' in navigator) {
    var recarregando = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (recarregando) return;
      recarregando = true;
      window.location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ST = { c: 'Confirmado', r: 'A reservar', i: 'Ideia' };
const COR = { porto: 1, londres: 1, paris: 1, alpes: 1, genebra: 1, rio: 1 };
const cor = c => COR[c] ? `--c:var(--${c})` : '--c:var(--acao)';
const web = u => /^https:\/\//.test(u) ? u : '#';

/* ---------- armazenamento no aparelho ---------- */
let bancoP;
const banco = () => bancoP ??= new Promise((ok, no) => {
  const r = indexedDB.open('guia-viagem', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('docs', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { bancoP = null; no(r.error); };
});
async function tx(lojas, modo, fn) {
  const db = await banco();
  return new Promise((ok, no) => {
    const t = db.transaction(lojas, modo);
    let req;
    t.oncomplete = () => ok(req?.result);
    t.onabort = t.onerror = () => no(t.error);
    req = fn(...lojas.map(l => t.objectStore(l)));
  });
}
const ler = k => tx(['kv'], 'readonly', s => s.get(k));
const gravar = (k, v) => tx(['kv'], 'readwrite', s => s.put(v, k));

/* ---------- estado ---------- */
let trip, docs = [], marcas = {}, notas = {}, aba = 'dias', diaSel = null, usarNoNavegador = false;
const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const ehIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const data = iso => new Date(iso + 'T12:00:00');
const fmt = (iso, o) => data(iso).toLocaleDateString('pt-BR', o);
const dm = iso => iso.slice(8) + '/' + iso.slice(5, 7);

let avisoT;
function aviso(t) { $('#aviso').textContent = t; clearTimeout(avisoT); avisoT = setTimeout(() => $('#aviso').textContent = '', 5000); }

async function carregar() {
  trip = await ler('trip'); marcas = await ler('marcas') || {}; notas = await ler('notas') || {};
  docs = ((await tx(['docs'], 'readonly', s => s.getAll())) || []).map(({ bytes, ...d }) => d)
    .sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || a.nome.localeCompare(b.nome));
}

/* ---------- telas ---------- */
const ICO = {
  dias: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  reservas: '<path d="M4 7h16v3.5a1.6 1.6 0 0 0 0 3V17H4v-3.5a1.6 1.6 0 0 0 0-3zM14 7v10"/>',
  custos: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-1-1.5-1.5-2.8-1.5-1.6 0-2.8.8-2.8 2.1 0 3 5.7 1.4 5.7 4.4 0 1.3-1.2 2.1-2.9 2.1-1.4 0-2.5-.6-3-1.600M12 6v12"/>',
  docs: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>',
  listas: '<path d="m4 7 1.5 1.5L8 5.5M4 16l1.5 1.5L8 14.5M12 7h8M12 16h8"/>',
};
const NOMES = { dias: 'Roteiro', reservas: 'Reservas', custos: 'Custos', docs: 'Documentos', listas: 'Listas' };

function desenhar() {
  const pronto = trip && (instalado || !ehIOS || usarNoNavegador);
  $('#abas').hidden = !pronto;
  if (ehIOS && !instalado && !usarNoNavegador) return telaInstalar();
  if (!trip) return telaImportar();
  if (aba === 'custos' && !trip.custos) aba = 'dias';
  $('#abas').innerHTML = Object.keys(NOMES).filter(k => k !== 'custos' || trip.custos).map(k =>
    `<button data-aba="${k}"${k === aba ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>${NOMES[k]}</button>`).join('');
  $('#tela').innerHTML = { dias: telaDias, reservas: telaReservas, custos: telaCustos, docs: telaDocs, listas: telaListas }[aba]();
  if (aba === 'dias') {
    const f = $('.faixa'), b = f.querySelector('[aria-current]');
    if (b) f.scrollLeft = b.offsetLeft - f.offsetLeft - f.clientWidth / 2 + 25;
  }
}

function telaInstalar() {
  $('#tela').innerHTML = `<h1>Coloque na Tela de Início</h1>
  <p>Instalado, o guia abre como aplicativo e funciona sem internet.</p>
  <ol class="passos">
    <li>No Safari, toque em <b>Compartilhar</b>. Se ele não aparecer, toque antes no botão de menu da página.</li>
    <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
    <li>Deixe ligada a opção <b>Abrir como App da Web</b>, se aparecer, e toque em <b>Adicionar</b>.</li>
    <li>Abra pelo ícone novo, chamado <b>Viagem</b>, e importe o arquivo da viagem lá.</li>
  </ol>
  <p class="suave">O que você importar aqui no Safari pode não aparecer no aplicativo instalado.</p>
  <button data-acao="navegador">Usar no navegador mesmo assim</button>`;
}
function telaImportar() {
  $('#tela').innerHTML = `<h1>Falta o arquivo da viagem</h1>
  <p>Roteiro, reservas e PDFs vêm num arquivo só. Ele fica guardado neste aparelho e não é enviado a lugar nenhum.</p>
  <ol class="passos">
    <li>Salve o arquivo da viagem no app <b>Arquivos</b>.</li>
    <li>Toque no botão abaixo e escolha o arquivo.</li>
  </ol>
  <button class="cheio" data-acao="importar">Escolher arquivo da viagem</button>`;
}

const botaoDoc = id => { const d = docs.find(x => x.id === id); return d ? `<button data-doc="${esc(id)}">${esc(d.curto || d.nome)}</button>` : ''; };
const mapa = m => m ? `<a class="botao" target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(m)}">Mapa</a>` : '';
const links = l => (l || []).map(x => `<a class="botao" target="_blank" rel="noopener" href="${esc(web(x.u))}">${esc(x.t)}</a>`).join('');
const acoes = i => { const h = (i.docs || []).map(botaoDoc).join('') + mapa(i.mapa) + links(i.links); return h ? `<div class="acoes">${h}</div>` : ''; };

const TR = {
  pe: ['A pé', '<circle cx="13" cy="4.5" r="1.8"/><path d="m9 21 2.5-6-2-3 1-4.5 3 .5 1.5 3 2.5 1M11.5 15l3 2 .5 4M7.5 12l.5-3 2.5-1.5"/>'],
  trem: ['Trem ou metrô', '<rect x="5.5" y="3.5" width="13" height="13" rx="3"/><path d="M5.5 10.500h13M8.5 20l1.5-3.500M15.5 20 14 16.500M9 13.500h.01M15 13.500h.01"/>'],
  onibus: ['Ônibus', '<rect x="4" y="5" width="16" height="12" rx="2.5"/><path d="M4 11.500h16M7.5 17v2M16.5 17v2M8 14.300h.01M16 14.300h.01"/>'],
  carro: ['Carro', '<path d="M4 16v-3.500l2-5.500h12l2 5.500V16zM4 12.500h16M7 16v2M17 16v2"/>'],
};
const guia = n => {
  const g = trip.guias?.[n]; if (!g) return '';
  return g.b.map(([k, v]) => k === 'p' ? `<p${/^(Se algo falhar|Atenção|Limite)/.test(v) ? ' class="plano"' : ''}>${esc(v)}</p>` : k === 'ord' || k === 'ordered' ? `<ol>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : Array.isArray(v) ? `<ul>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(v)}</p>`).join('');
};
const passoAPasso = i => trip.guias?.[i.g] ? `<details class="passo"><summary>Passo a passo</summary>${guia(i.g)}</details>` : '';
const atividade = i => `<div class="item"><time${/^\d/.test(i.h) ? '' : ' class="vago"'}>${esc(i.h)}</time><div><h3>${esc(i.t)}</h3><span class="st ${i.s in ST ? i.s : 'i'}">${ST[i.s] || ST.i}</span>${i.n ? `<p>${esc(i.n)}</p>` : ''}${acoes(i)}${passoAPasso(i)}</div></div>`;
function trajeto(i) {
  const [nome, ico] = TR[i.tr] || TR.trem, passos = i.como.split('; ');
  const custo = 'min' in i ? `${i.v} (${faixaRs(i.min, i.max)})` : i.v;
  const rota = i.de ? `<a target="_blank" rel="noopener" href="https://maps.apple.com/?saddr=${encodeURIComponent(i.de)}&daddr=${encodeURIComponent(i.para)}&dirflg=${i.tr === 'pe' ? 'w' : 'r'}">Ver rota</a>` : '';
  return `<div class="item traj"><svg viewBox="0 0 24 24" role="img" aria-label="${nome}">${ico}</svg><div><h3>${esc(i.t)}</h3>${passos.length > 1 ? `<ol>${passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : `<p>${esc(passos[0])}</p>`}<p class="meta"><span>${esc(i.dur)}</span>${custo ? `<span>${esc(custo)}</span>` : ''}${rota}</p>${passoAPasso(i)}</div></div>`;
}

function telaDias() {
  const hoje = hojeISO(), ds = trip.dias;
  if (!ds.some(d => d.d === diaSel)) diaSel = (ds.findLast(d => d.d <= hoje) || ds[0]).d;
  const d = ds.find(x => x.d === diaSel);
  const falta = Math.round((data(trip.inicio) - data(hoje)) / 864e5);
  const topo = falta > 1 ? `Faltam ${falta} dias` : falta === 1 ? 'É amanhã' : hoje <= trip.fim ? `Hoje é ${fmt(hoje, { weekday: 'long', day: 'numeric', month: 'long' })}` : 'Viagem concluída';
  return `<p class="suave" style="margin:0 0 2px">${esc(topo)}</p><h1>${esc(trip.titulo)}</h1>
  <div class="faixa">${ds.map(x => `<button style="${cor(x.cor)}" data-dia="${esc(x.d)}"${x.d === diaSel ? ' aria-current="date"' : ''} aria-label="${esc(fmt(x.d, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + x.cidade)}">${esc(fmt(x.d, { weekday: 'short' }).replace('.', ''))}<b>${+x.d.slice(8)}</b></button>`).join('')}</div>
  <p class="cidade" style="${cor(d.cor)}">${esc(d.cidade)}</p>
  <h2 style="margin:0 0 14px;font-size:24px">${esc(fmt(d.d, { weekday: 'long' }).replace(/^./, c => c.toUpperCase()))}, ${esc(fmt(d.d, { day: 'numeric', month: 'long' }))}</h2>
  ${d.alerta ? `<div class="alerta">${esc(d.alerta)}</div>` : ''}
  ${d.itens.map(i => i.tr ? trajeto(i) : atividade(i)).join('')}
  ${d.itens.some(i => i.tr) ? '<p class="suave">Tempos com “cerca de”, saídas de rua e sentidos precisam ser conferidos no dia. Valores para os três.</p>' : deslocamentos(d.d)}
  <h2>Suas anotações</h2>
  <textarea data-nota="${esc(d.d)}" aria-label="Anotações do dia" placeholder="Ficam só neste aparelho">${esc(notas[d.d] || '')}</textarea>
  <p class="suave">Horários locais de cada cidade.</p>`;
}

const rs = n => 'R$\u00a0' + n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const faixaRs = (a, b) => a === b ? rs(a) : `${rs(a)} a ${rs(b).slice(3)}`;
const soma = l => faixaRs(l.reduce((t, x) => t + x.min, 0), l.reduce((t, x) => t + x.max, 0));
const linhaCusto = (x, dia) => `<div class="custo"><div>${dia ? `<small>${esc(dm(x.d))}${x.ate ? ' a ' + esc(dm(x.ate)) : ''}</small>` : ''}<h3>${esc(x.t)}</h3>${x.s in ST ? `<span class="st ${x.s}">${ST[x.s]}</span>` : ''}<p>${esc(x.como)}</p></div><div class="valor"><b>${faixaRs(x.min, x.max)}</b><small>${esc(x.v)}</small></div></div>`;
function deslocamentos(dia) {
  const c = trip.custos; if (!c) return '';
  const no = l => l.filter(x => x.d === dia || (x.ate && dia >= x.d && dia <= x.ate));
  const bloco = (t, l) => l.length ? `<h2>${t}</h2>${l.map(x => linhaCusto(x)).join('')}` : '';
  const h = bloco('Viagem entre cidades', no(c.entre)) + bloco('Transporte local', no(c.locais));
  return h && h + '<p class="suave">Estimativas para os três.</p>';
}
function telaCustos() {
  const c = trip.custos, cidades = [...new Set(c.locais.map(x => x.cidade))];
  return `<h1>Custos de transporte</h1><p class="suave">${esc(c.n)}</p>
  <div class="bloco"><dl class="totais"><dt>Transporte local</dt><dd>${soma(c.locais)}</dd><dt>Entre cidades</dt><dd>${soma(c.entre)}</dd><dt><b>Total</b></dt><dd><b>${soma([...c.locais, ...c.entre])}</b></dd></dl></div>
  <h2>Viagens entre cidades</h2>${c.entre.map(x => linhaCusto(x, true)).join('')}
  <h2>Transporte local</h2>${cidades.map(k => { const l = c.locais.filter(x => x.cidade === k); return `<div class="grupo" style="${cor(l[0].cor)}"><b>${esc(k)}</b><b>${soma(l)}</b></div>${l.map(x => linhaCusto(x, true)).join('')}`; }).join('')}
  <p class="suave">${esc(c.fora)}</p>`;
}

function telaReservas() {
  return `<h1>Reservas</h1>` + [['c', 'Confirmadas'], ['r', 'A reservar']].map(([s, t]) => {
    const l = trip.reservas.filter(r => r.s === s);
    return l.length ? `<h2>${t}</h2>` + l.map(r => `<div class="bloco"><h3>${esc(r.t)}</h3><dl>${r.campos.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>${r.n ? `<p class="suave">${esc(r.n)}</p>` : ''}${acoes(r)}</div>`).join('') : '';
  }).join('');
}

function telaDocs() {
  const linha = d => `<div class="linha"><button class="doc" data-doc="${esc(d.id)}"><span>${esc(d.nome)}${d.data ? `<small>${esc(dm(d.data))}${d.detalhe ? ' · ' + esc(d.detalhe) : ''}</small>` : ''}</span></button>${d.meu ? `<button data-apagar="${esc(d.id)}" aria-label="Apagar ${esc(d.nome)}">Apagar</button>` : ''}</div>`;
  const pac = docs.filter(d => !d.meu), meus = docs.filter(d => d.meu);
  return `<h1>Documentos</h1><p class="suave">Todos abrem sem internet.</p>${pac.map(linha).join('')}
  <h2>Adicionados neste aparelho</h2>${meus.map(linha).join('') || '<p class="suave">Guarde aqui cartões de embarque, bilhetes de trem e vouchers novos.</p>'}
  <button data-acao="adicionar">Adicionar PDF ou imagem</button>`;
}

function telaListas() {
  const off = navigator.serviceWorker?.controller;
  return `<h1>Listas</h1><p class="suave">As marcações ficam só neste aparelho.</p>
  ${trip.listas.map(l => { const n = l.itens.filter(i => marcas[i.id]).length; return `<h2>${esc(l.t)} <span class="suave" data-conta="${esc(l.t)}">${n}/${l.itens.length}</span></h2>${l.n ? `<p class="suave">${esc(l.n)}</p>` : ''}<div class="lista">${l.itens.map(i => `<label><input type="checkbox" data-marca="${esc(i.id)}"${marcas[i.id] ? ' checked' : ''}><span>${esc(i.t)}${i.n ? `<small>${esc(i.n)}</small>` : ''}</span></label>`).join('')}</div>`; }).join('')}
  ${trip.gerais ? `<h2>Transporte: antes de sair</h2>${trip.gerais.map(n => `<details class="passo"><summary>${esc(trip.guias[n].t)}</summary>${guia(n)}</details>`).join('')}` : ''}
  <h2>Úteis</h2>${trip.uteis.map(u => `<div class="bloco"><h3>${esc(u.t)}</h3><p style="font-size:15px">${esc(u.n)}</p>${u.tel ? `<div class="acoes"><a class="botao" href="tel:${esc(u.tel)}">Ligar ${esc(u.tel)}</a></div>` : acoes(u)}</div>`).join('')}
  <h2>Este aparelho</h2><div class="bloco"><dl>
    <dt>Sem internet</dt><dd>${off ? 'Pronto' : 'Ainda não: feche e abra com internet'}</dd>
    <dt>Documentos</dt><dd>${docs.length} guardados</dd>
    <dt>Roteiro de</dt><dd>${esc(trip.versao.split('-').reverse().join('/'))}</dd></dl>
    <div class="acoes"><button data-acao="importar">Atualizar arquivo da viagem</button><button data-acao="limpar">Apagar tudo</button></div></div>`;
}

/* ---------- importar ---------- */
const deB64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
async function importarPacote(f) {
  let p;
  try { p = JSON.parse(await f.text()); } catch { return aviso('Este não é o arquivo da viagem. Procure o que termina em .json.'); }
  if (p?.tipo !== 'guia-viagem' || !Array.isArray(p.trip?.dias) || !Array.isArray(p.docs)) return aviso('Este arquivo não tem o roteiro da viagem.');
  try {
    const novos = p.docs.map(({ b64, ...d }) => ({ ...d, bytes: deB64(b64) }));
    // Uma transação só: se algo falhar, a versão anterior continua intacta.
    await tx(['kv', 'docs'], 'readwrite', (kv, ds) => {
      kv.put(p.trip, 'trip');
      docs.filter(d => !d.meu).forEach(d => ds.delete(d.id));
      novos.forEach(d => ds.put(d));
    });
    await carregar(); navigator.storage?.persist?.().catch(() => { });
    aba = 'dias'; desenhar(); scrollTo(0, 0);
    aviso(`Pronto: ${trip.dias.length} dias e ${novos.length} documentos guardados.`);
  } catch (e) { console.error(e); aviso('Não consegui guardar. Libere espaço no iPhone e tente de novo.'); }
}
async function adicionarDocs(fs) {
  let n = 0;
  for (const f of fs) {
    try {
      const bytes = await f.arrayBuffer();
      const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
      const d = { id: 'meu-' + Date.now() + '-' + n, nome: f.name.replace(/\.[^.]+$/, ''), mime: pdf ? 'application/pdf' : f.type, meu: true, bytes };
      await tx(['docs'], 'readwrite', s => s.put(d)); n++;
    } catch (e) { console.error(e); }
  }
  await carregar(); desenhar();
  aviso(n === fs.length ? `${n} ${n > 1 ? 'guardados' : 'guardado'} neste aparelho.` : 'Um dos arquivos não foi guardado. Tente de novo.');
}

/* ---------- leitor de PDF ---------- */
let aberto = null, zoom = 1, rodada = 0, voltarPara = null, pdfjsP;
const pdfjs = () => pdfjsP ??= import('./pdf.js').then(m => { m.GlobalWorkerOptions.workerSrc = './pdf.worker.js'; return m; }).catch(e => { pdfjsP = null; throw e; });
async function abrirDoc(id) {
  const d = await tx(['docs'], 'readonly', s => s.get(id));
  if (!d) return aviso('Documento não encontrado neste aparelho.');
  voltarPara = document.activeElement; zoom = 1;
  aberto = { d, arquivo: new File([d.bytes], d.nome + (d.mime === 'application/pdf' ? '.pdf' : ''), { type: d.mime }) };
  const pode = navigator.canShare?.({ files: [aberto.arquivo] });
  $('#leitor').innerHTML = `<header><button data-acao="fechar">Fechar</button><strong>${esc(d.nome)}</strong><button data-acao="menos" aria-label="Diminuir">−</button><button data-acao="mais" aria-label="Aumentar">+</button>${pode ? '<button data-acao="enviar">Enviar</button>' : ''}</header><div id="paginas"></div>`;
  $('#leitor').hidden = false; document.body.style.overflow = 'hidden';
  $('#leitor button').focus({ preventScroll: true });
  history.pushState({ leitor: 1 }, '');
  await pintar();
}
async function pintar() {
  const minha = ++rodada, a = aberto, alvo = $('#paginas');
  const larg = Math.min(alvo.clientWidth, 820) * zoom;
  try {
    if (a.d.mime !== 'application/pdf') {
      a.url ??= URL.createObjectURL(a.arquivo);
      alvo.innerHTML = `<img alt="${esc(a.d.nome)}" src="${a.url}" style="width:${larg}px">`; return;
    }
    const lib = await pdfjs();
    if (!a.pdf) { a.tarefa = lib.getDocument({ data: a.d.bytes.slice(0), standardFontDataUrl: './fonts/', isEvalSupported: false }); a.pdf = await a.tarefa.promise; }
    const folha = document.createDocumentFragment();
    for (let n = 1; n <= a.pdf.numPages; n++) {
      const pg = await a.pdf.getPage(n);
      const base = pg.getViewport({ scale: 1 });
      const nit = Math.min(devicePixelRatio || 1, 2);
      const vp = pg.getViewport({ scale: larg / base.width * nit });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height; c.style.width = larg + 'px';
      await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (minha !== rodada) return;
      if (n === 1) alvo.replaceChildren(c); else alvo.append(c);
    }
  } catch (e) {
    if (minha !== rodada) return;
    console.error(e); alvo.innerHTML = '<p style="color:#fff;padding:20px">Não consegui abrir este documento aqui. Toque em Enviar para abri-lo em outro aplicativo.</p>';
  }
}
function fecharDoc() {
  if (!aberto) return;
  rodada++; aberto.tarefa?.destroy(); if (aberto.url) URL.revokeObjectURL(aberto.url);
  aberto = null; $('#leitor').hidden = true; $('#leitor').innerHTML = ''; document.body.style.overflow = '';
  voltarPara?.focus?.({ preventScroll: true });
}
addEventListener('popstate', fecharDoc);
addEventListener('keydown', e => { if (e.key === 'Escape' && aberto) history.back(); });

/* ---------- toques ---------- */
let confirmar = null;
const doisToques = (b, chave, texto) => {
  if (confirmar === chave) { confirmar = null; return true; }
  confirmar = chave; const antes = b.textContent; b.textContent = texto;
  setTimeout(() => { if (confirmar === chave) confirmar = null; if (b.isConnected) b.textContent = antes; }, 4000);
  return false;
};
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const { aba: a, dia, doc, acao, apagar } = b.dataset;
  if (a) { aba = a; desenhar(); scrollTo(0, 0); }
  else if (dia) { diaSel = dia; const x = $('.faixa').scrollLeft; desenhar(); $('.faixa').scrollLeft = x; $(`[data-dia="${dia}"]`).focus({ preventScroll: true }); }
  else if (doc) abrirDoc(doc).catch(() => aviso('Não consegui abrir o documento.'));
  else if (apagar) { if (doisToques(b, apagar, 'Confirmar')) { await tx(['docs'], 'readwrite', s => s.delete(apagar)); await carregar(); desenhar(); } }
  else if (acao === 'navegador') { usarNoNavegador = true; desenhar(); }
  else if (acao === 'importar') $('#arqPacote').click();
  else if (acao === 'adicionar') $('#arqDoc').click();
  else if (acao === 'fechar') history.back();
  else if (acao === 'mais' || acao === 'menos') { zoom = Math.min(3, Math.max(1, zoom + (acao === 'mais' ? .5 : -.5))); pintar(); }
  else if (acao === 'enviar') navigator.share({ files: [aberto.arquivo] }).catch(() => { });
  else if (acao === 'limpar' && doisToques(b, 'tudo', 'Toque de novo para apagar')) {
    await tx(['kv', 'docs'], 'readwrite', (k, d) => { k.clear(); d.clear(); }); diaSel = null; await carregar(); desenhar();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'arqPacote' && t.files[0]) { importarPacote(t.files[0]); t.value = ''; }
  if (t.id === 'arqDoc' && t.files.length) { adicionarDocs([...t.files]); t.value = ''; }
  if (t.dataset.marca) {
    marcas[t.dataset.marca] = t.checked; gravar('marcas', marcas).catch(() => aviso('A marcação não foi guardada.'));
    const l = trip.listas.find(x => x.itens.some(i => i.id === t.dataset.marca));
    document.querySelectorAll('[data-conta]').forEach(s => { if (s.dataset.conta === l.t) s.textContent = `${l.itens.filter(i => marcas[i.id]).length}/${l.itens.length}`; });
  }
});
document.addEventListener('input', e => {
  const k = e.target.dataset.nota; if (!k) return;
  notas[k] = e.target.value; gravar('notas', notas).catch(() => aviso('A anotação não foi guardada.'));
});
// Ao reabrir em outro dia, volta para o dia de hoje.
let vistoEm = hojeISO();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && vistoEm !== hojeISO() && !aberto) { vistoEm = hojeISO(); diaSel = null; if (trip) desenhar(); }
});

if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(e => console.error(e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (tinha) aviso('Há uma versão nova. Feche e abra o aplicativo.');
    else if (trip && aba === 'listas') desenhar();
  });
}
carregar().catch(e => { console.error(e); aviso('Não consegui ler os dados deste aparelho.'); }).finally(desenhar);

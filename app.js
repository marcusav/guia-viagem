import { cena } from './cenas.js';
import { icone } from './icones.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ST = { c: 'Confirmado', r: 'A reservar', i: 'Ideia' };
const COR = { porto: '#5fa8dc', londres: '#e8705f', paris: '#8d6fc4', alpes: '#4db1c4', genebra: '#f2a65a', rio: '#ff9d6c' };
const cor = c => COR[c] ? `c-${c}` : 'c-geral';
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
let trip, caixa, subCusto = 'caixa', importado, importando = false, resultado = null, docs = [], marcas = {}, notas = {}, aba = 'dias', diaSel = null, usarNoNavegador = false;
const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const ehIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const data = iso => new Date(iso + 'T12:00:00');
const fmt = (iso, o) => data(iso).toLocaleDateString('pt-BR', o);
const dm = iso => iso.slice(8) + '/' + iso.slice(5, 7);

let avisoT;
function aviso(t, fica) { $('#aviso').textContent = t; clearTimeout(avisoT); if (!fica) avisoT = setTimeout(() => $('#aviso').textContent = '', 5000); }

async function carregar() {
  trip = await ler('trip'); marcas = await ler('marcas') || {}; notas = await ler('notas') || {}; importado = await ler('importado');
  caixa = { inicio: null, incl: {}, l: [], ...(await ler('caixa')) };
  docs = ((await tx(['docs'], 'readonly', s => s.getAll())) || []).map(({ bytes, ...d }) => d)
    .sort((a, b) => (a.data || '9').localeCompare(b.data || '9') || a.nome.localeCompare(b.nome));
}

/* ---------- telas ---------- */
const ICO = { dias: 'calendar-days', reservas: 'ticket', custos: 'wallet', docs: 'file-text', listas: 'list-checks' };
const NOMES = { dias: 'Roteiro', reservas: 'Reservas', custos: 'Custos', docs: 'Docs', listas: 'Listas' };

// A barra de status do aparelho acompanha a cor do topo da tela.
const pintarBarra = c => document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.dataset.base ??= m.content; m.content = c || m.dataset.base; });
const capa = (c, h1, sobre, sob) => `<header class="capa ${cor(c)}" style="background:${COR[c] || COR.rio}">${cena(COR[c] ? c : 'rio')}<div>${sobre ? `<p class="sobre">${sobre}</p>` : ''}<h1${h1.length > 9 ? ' class="longo"' : ''}>${esc(h1)}</h1>${sob ? `<p class="sob">${sob}</p>` : ''}</div></header>`;

function desenhar() {
  pintarBarra();
  const pronto = trip && (instalado || !ehIOS || usarNoNavegador);
  $('#abas').hidden = !pronto;
  if (ehIOS && !instalado && !usarNoNavegador) return telaInstalar();
  if (!trip) return telaImportar();
  if (aba === 'custos' && !trip.custos) aba = 'dias';
  $('#abas').innerHTML = Object.keys(NOMES).filter(k => k !== 'custos' || trip.custos).map(k =>
    `<button data-aba="${k}"${k === aba ? ' aria-current="page"' : ''}>${icone(ICO[k], 23)}${NOMES[k]}</button>`).join('');
  $('#tela').innerHTML = { dias: telaDias, reservas: telaReservas, custos: telaCustos, docs: telaDocs, listas: telaListas }[aba]();
  if (aba === 'listas') globalThis.caches?.keys().then(k => { const v = $('[data-versao]'); if (v) v.textContent = 'Versão ' + (k.filter(x => x.startsWith('guia-viagem-v')).map(x => +x.slice(13)).sort((a, b) => b - a)[0] || 'sem internet pendente'); });
  if (aba === 'dias') {
    const f = $('.faixa'), b = f.querySelector('[aria-current]');
    if (b) f.scrollLeft = b.offsetLeft - f.offsetLeft - f.clientWidth / 2 + 25;
  }
}

const passo = (ic, t) => `<li><i class="ico">${icone(ic)}</i><span>${t}</span></li>`;
function telaInstalar() {
  pintarBarra(COR.alpes);
  $('#tela').innerHTML = `${capa('alpes', 'Viagem', '', 'O guia da família, sem internet')}<div class="folha c-alpes"><h2>Coloque na Tela de Início</h2>
  <p>Instalado, o guia abre como aplicativo e funciona sem internet.</p>
  <ol class="passos">
    ${passo('share', 'No Safari, toque em <b>Compartilhar</b>. Se ele não aparecer, toque antes no botão de menu da página.')}
    ${passo('plus', 'Escolha <b>Adicionar à Tela de Início</b>.')}
    ${passo('check', 'Deixe ligada a opção <b>Abrir como App da Web</b>, se aparecer, e toque em <b>Adicionar</b>.')}
    ${passo('smartphone', 'Abra pelo ícone novo, chamado <b>Viagem</b>, e importe o arquivo da viagem lá.')}
  </ol>
  <p class="suave">O que você importar aqui no Safari pode não aparecer no aplicativo instalado.</p>
  <button data-acao="navegador">Usar no navegador mesmo assim</button></div>`;
}
function telaImportar() {
  pintarBarra(COR.paris);
  $('#tela').innerHTML = `${capa('paris', 'Viagem', '', 'Só falta o arquivo da viagem')}<div class="folha c-paris"><h2>Falta o arquivo da viagem</h2>
  <p>Roteiro, reservas e PDFs vêm num arquivo só. Ele fica guardado neste aparelho e não é enviado a lugar nenhum.</p>
  <ol class="passos">
    ${passo('file-text', 'Salve o arquivo da viagem no app <b>Arquivos</b>.')}
    ${passo('upload', 'Toque no botão abaixo e escolha o arquivo.')}
  </ol>
  <button class="cheio" data-acao="importar">${icone('upload')}Escolher arquivo da viagem</button></div>`;
}

/* Ícone pelo assunto do texto. O pacote pode mandar outro no campo "ic". */
const ASSUNTOS = [
  [/ônibus/i, 'bus'], [/eurostar|tgv|\btrem\b|metrô/i, 'train-front'], [/^chegada a/i, 'plane-landing'], [/\bvoos?\b|aeroporto|embarque|\bt(ap|p\d)|latam/i, 'plane'],
  [/autoriza|\beta\b|passaporte|seguro/i, 'shield-check'], [/malas/i, 'luggage'],
  [/almoço|jantar|restaurante/i, 'utensils'], [/^café/i, 'coffee'],
  [/check-(in|out)|hotel|hostel|\bibis\b|noites/i, 'bed-double'], [/ingresso|\bqr\b/i, 'qr-code'],
  [/por terra|trechos/i, 'route'],
  [/ x /, 'volleyball'], [/estúdio/i, 'wand-sparkles'], [/museu|museum|louvre|science/i, 'landmark'],
  [/^torre/i, 'castle'], [/catedral|igreja|dame|chapelle/i, 'church'], [/jardim|parque|vale/i, 'trees'],
  [/lago|barco/i, 'sailboat'], [/montanha|teleférico/i, 'mountain'], [/emergência/i, 'phone'],
  [/câmbio|dinheiro/i, 'coins'], [/anos$/i, 'user'], [/descanso|livre/i, 'coffee'], [/passeio|caminhada|centro|bairro/i, 'footprints'],
];
const icoDe = (x, reserva = 'map-pin') => x.ic || ASSUNTOS.find(([r]) => r.test(x.t))?.[1] || reserva;
const icoDoc = d => /^image/.test(d.mime) ? 'camera' : icoDe({ t: d.nome }, 'file-text');

const botaoDoc = id => { const d = docs.find(x => x.id === id); return d ? `<button class="forte" data-doc="${esc(id)}">${icone(icoDoc(d), 19)}${esc(d.curto || d.nome)}</button>` : ''; };
const mapa = m => m ? `<a class="botao" target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(m)}">${icone('map-pin', 19)}Mapa</a>` : '';
const links = l => (l || []).map(x => `<a class="botao" target="_blank" rel="noopener" href="${esc(web(x.u))}">${icone('external-link', 19)}${esc(x.t)}</a>`).join('');
const acoes = i => { const h = (i.docs || []).map(botaoDoc).join('') + mapa(i.mapa) + links(i.links); return h ? `<div class="acoes">${h}</div>` : ''; };

const TR = { pe: ['A pé', 'footprints'], trem: ['Trem ou metrô', 'train-front'], onibus: ['Ônibus', 'bus'], carro: ['Carro', 'car'] };
const guia = n => {
  const g = trip.guias?.[n]; if (!g) return '';
  return g.b.map(([k, v]) => k === 'p' ? `<p${/^(Se algo falhar|Atenção|Limite)/.test(v) ? ' class="plano"' : ''}>${esc(v)}</p>` : k === 'ord' || k === 'ordered' ? `<ol>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : Array.isArray(v) ? `<ul>${v.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(v)}</p>`).join('');
};
const seta = icone('chevron-down', 20);
const passoAPasso = i => trip.guias?.[i.g] ? `<details class="passo"><summary>Passo a passo${seta}</summary>${guia(i.g)}</details>` : '';
const selo = s => s === 'r' ? `<span class="st r">${icone('clock', 15)}${ST.r}</span>` : '';
const estado = i => i.s in ST ? i.s : 'i';
const atividade = i => `<div class="item e-${estado(i)}"><time${/^\d/.test(i.h) ? '' : ' class="vago"'}>${esc(i.h)}</time><i class="no">${icone(icoDe(i), 20)}</i><div><h3>${esc(i.t)}<span class="oculto">, ${ST[estado(i)]}</span></h3>${selo(i.s)}${i.n ? `<p>${esc(i.n)}</p>` : ''}${acoes(i)}${passoAPasso(i)}</div></div>`;
function trajeto(i, n) {
  const [nome, ico] = TR[i.tr] || TR.trem, passos = i.como.split('; ');
  const custo = 'min' in i ? `${i.v} (${faixaRs(i.min, i.max)})` : i.v;
  const rota = i.de ? `<div class="acoes"><a class="botao" target="_blank" rel="noopener" href="https://maps.apple.com/?saddr=${encodeURIComponent(i.de)}&daddr=${encodeURIComponent(i.para)}&dirflg=${i.tr === 'pe' ? 'w' : 'r'}">${icone('route', 19)}Ver rota</a></div>` : '';
  const g = guia(i.g);
  return `<div class="item traj"><i class="no"></i><details class="passo" id="traj-${n}"><summary>${icone(ico, 21)}<span><b><span class="oculto">${nome}: </span>${esc(i.t)}</b><small><span>${esc(i.dur)}</span>${custo ? `<span>${esc(custo)}</span>` : ''}</small></span>${seta}</summary>
  <div class="dentro"><h4>Resumo</h4>${passos.length > 1 ? `<ol>${passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : `<p>${esc(passos[0])}</p>`}${rota}${g ? `<h4>Passo a passo</h4>${g}` : ''}</div></details></div>`;
}

/* Hora aproximada de um item, em minutos, para achar o próximo do dia. */
const VAGOS = [[/^até 0:00/i, 1439], [/^manhã/i, 720], [/^almoço/i, 810], [/^tarde/i, 1080], [/^fim do dia/i, 1200], [/^noite/i, 1320]];
const minutos = h => { const m = /(\d{1,2}):(\d\d)/.exec(h); return VAGOS.find(([r]) => r.test(h))?.[1] ?? (m ? m[1] * 60 + +m[2] : 0); };
function destaque(d) {
  const agora = new Date(), min = agora.getHours() * 60 + agora.getMinutes(), hoje = d.d === hojeISO();
  const k = d.itens.findIndex(i => !i.tr && (hoje ? minutos(i.h) > min : i.s === 'c' && i.docs?.length));
  if (k < 0) return '';
  const i = d.itens[k], ant = d.itens[k - 1];
  const quando = /^\d/.test(i.h) ? `, às ${i.h}` : `: ${i.h.toLowerCase()}`;
  // Vários bilhetes ficam na linha do tempo; aqui entra um atalho só.
  const um = i.docs?.length === 1 ? botaoDoc(i.docs[0]) : i.docs?.length ? `<button class="forte" data-ir="item-${k}">${icone('ticket', 19)}${i.docs.length} documentos</button>` : '';
  const ir = ant?.tr ? `<button data-ir="traj-${k - 1}">${icone('route', 19)}Como chegar</button>` : mapa(i.mapa);
  return `<section class="prox"><div><i>${icone(icoDe(i), 27)}</i><p><small>${hoje ? 'A seguir' : 'Reservado'}${esc(quando)}</small><b>${esc(i.t)}</b></p></div>${um || ir ? `<div class="acoes">${um}${ir}</div>` : ''}</section>`;
}

function telaDias() {
  const hoje = hojeISO(), ds = trip.dias;
  if (!ds.some(d => d.d === diaSel)) diaSel = (ds.findLast(d => d.d <= hoje) || ds[0]).d;
  const d = ds.find(x => x.d === diaSel);
  const falta = Math.round((data(trip.inicio) - data(hoje)) / 864e5);
  const topo = falta > 1 ? `Faltam ${falta} dias` : falta === 1 ? 'É amanhã' : hoje <= trip.fim ? (d.d === hoje ? 'Hoje' : `Hoje é ${fmt(hoje, { weekday: 'long', day: 'numeric' })}`) : 'Viagem concluída';
  const dataLonga = fmt(d.d, { weekday: 'long' }).replace(/^./, c => c.toUpperCase()) + ', ' + fmt(d.d, { day: 'numeric', month: 'long' });
  pintarBarra(COR[d.cor]);
  return `${capa(d.cor, d.cidade, `${esc(trip.titulo)} · ${esc(topo)}`, esc(dataLonga))}
  <div class="folha ${cor(d.cor)}">
  <div class="faixa">${ds.map(x => `<button class="${cor(x.cor)}" data-dia="${esc(x.d)}"${x.d === diaSel ? ' aria-current="date"' : ''} aria-label="${esc(fmt(x.d, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + x.cidade)}">${esc(fmt(x.d, { weekday: 'short' }).replace('.', ''))}<b>${+x.d.slice(8)}</b></button>`).join('')}</div>
  ${resultado ? `<section class="bloco resultado" role="status"><div class="cab"><i class="ico">${icone('refresh-cw', 24)}</i><h3>${esc(resultado.t)}</h3></div><ul>${resultado.l.map(x => `<li>${esc(x)}</li>`).join('')}</ul><button data-acao="ok">Entendi</button></section>` : ''}
  ${destaque(d)}
  ${d.alerta ? `<div class="alerta">${icone('info')}<span>${esc(d.alerta)}</span></div>` : ''}
  <div class="linhadia">${d.itens.map((i, n) => i.tr ? trajeto(i, n) : atividade(i).replace('<div ', `<div id="item-${n}" `)).join('')}</div>
  <p class="legenda"><span class="e-c"><i></i>Confirmado</span><span class="e-r"><i></i>A reservar</span><span class="e-i"><i></i>Ideia</span></p>
  ${d.itens.some(i => i.tr) ? '<p class="suave">Tempos com “cerca de”, saídas de rua e sentidos precisam ser conferidos no dia. Valores para os três.</p>' : deslocamentos(d.d)}
  <h2>Suas anotações</h2>
  <textarea data-nota="${esc(d.d)}" aria-label="Anotações do dia" placeholder="Ficam só neste aparelho">${esc(notas[d.d] || '')}</textarea>
  <p class="suave">Horários locais de cada cidade.</p></div>`;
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
const medio = l => l.reduce((t, x) => t + (x.min + x.max) / 2, 0);
function telaCustos() {
  if (!trip.desembolso) return telaTransporte();
  const b = (k, t) => `<button data-sub="${k}" aria-pressed="${k === subCusto}">${t}</button>`;
  return `<div class="pagina"><h1>Custos</h1><div class="seg" role="group" aria-label="O que mostrar">${b('caixa', 'Desembolso')}${b('transporte', 'Transporte')}</div></div>${subCusto === 'caixa' ? telaCaixa() : telaTransporte()}`;
}
function telaTransporte() {
  const c = trip.custos, cidades = [...new Set(c.locais.map(x => x.cidade))].map(k => { const l = c.locais.filter(x => x.cidade === k); return { k, l, m: medio(l) }; });
  const me = medio(c.entre), ml = medio(c.locais), maior = Math.max(1, ...cidades.map(x => x.m));
  return `<div class="pagina${trip.desembolso ? ' segue' : ''}">${trip.desembolso ? '' : '<h1>Custos</h1>'}<p class="suave">Transporte para os três</p><p class="total">${soma([...c.locais, ...c.entre])}</p>
  <div class="barra" aria-hidden="true"><i class="entre" style="flex:${me}"></i><i class="local" style="flex:${ml}"></i></div>
  <dl class="totais"><div class="entre"><dt>Entre cidades</dt><dd>${soma(c.entre)}</dd></div><div class="local"><dt>Transporte local</dt><dd>${soma(c.locais)}</dd></div></dl>
  <h2>Entre cidades</h2>${c.entre.map(x => `<div class="custo tem-ico"><i class="ico ${cor(corDoDia(x.d))}">${icone(icoDe({ t: x.t + ' ' + x.como }, 'route'))}</i>${linhaCusto(x, true).replace('<div class="custo">', '')}`).join('')}
  <h2>Transporte local</h2><p class="suave">Toque na cidade para ver cada trecho.</p>
  ${cidades.map(({ k, l, m }) => `<details class="gasto ${cor(l[0].cor)}"><summary><i class="mini">${cena(l[0].cor)}</i><span><b>${esc(k)}</b><s style="width:${Math.max(4, m / maior * 100)}%"></s></span><b>${soma(l)}</b>${seta}</summary>${l.map(x => linhaCusto(x, true)).join('')}</details>`).join('')}
  <p class="suave">${esc(c.n)}</p><p class="suave">${esc(c.fora)}</p></div>`;
}

/* ---------- desembolso ---------- */
const CAT = { alimentacao: ['Alimentação', 'utensils'], transporte: ['Transporte', 'train-front'], ingressos: ['Ingressos', 'ticket'], hospedagem: ['Hospedagem', 'bed-double'], compras: ['Compras', 'wallet'], outros: ['Outros', 'coins'] };
const SIMB = { EUR: '€', GBP: '£', CHF: 'CHF\u00a0', BRL: 'R$\u00a0' };
const n2 = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const din = (v, m = 'EUR') => (v < 0 ? '−' : '') + SIMB[m] + n2(Math.abs(v));
const eu = v => (v < 0 ? '−' : '') + '€' + Math.round(Math.abs(v)).toLocaleString('pt-BR');
const faixaEu = (a, b) => Math.round(a) === Math.round(b) ? eu(a) : `${eu(a)} a ${eu(b).replace('€', '')}`;
const emEuro = (v, m) => v * trip.desembolso.cambio[m] / trip.desembolso.cambio.EUR;
const inicioCaixa = () => caixa.inicio ?? trip.desembolso.base;
const naCarteira = i => i.cat === 'ingressos' && i.quando !== 'pago' ? caixa.incl[i.id] ?? i.quando === 'viagem' : i.quando === 'viagem';
const somaEu = (l, k) => l.reduce((t, i) => t + emEuro(i[k], i.moeda), 0);
const gastoEu = l => l.reduce((t, x) => t + emEuro(x.v, x.m), 0);
const guardarCaixa = () => gravar('caixa', caixa).catch(() => aviso('O gasto não foi guardado. Tente de novo.', true));

/* Dia passado vale o que foi gasto; hoje e adiante vale o previsto, descontado o que já saiu no dia. */
function projetar() {
  const hoje = hojeISO(), itens = trip.desembolso.itens.filter(naCarteira), da = caixa.l.filter(x => !x.fora);
  let a = inicioCaixa(), b = a;
  const dias = [...new Set([...trip.dias.map(d => d.d), ...itens.map(i => i.d), ...caixa.l.map(x => x.d)])].sort().map(d => {
    const prev = itens.filter(i => i.d === d), g = gastoEu(da.filter(x => x.d === d)), mn = somaEu(prev, 'min'), mx = somaEu(prev, 'max');
    a -= d < hoje ? g : Math.max(g, mn); b -= d < hoje ? g : Math.max(g, mx);
    return { d, prev, g, mn, mx, max: a, min: b, passou: d < hoje };
  });
  return { dias, agora: inicioCaixa() - gastoEu(da), gasto: gastoEu(da), max: a, min: b };
}
const linhaGasto = x => `<div class="lanc"><i class="ico">${icone(CAT[x.cat]?.[1] || 'coins')}</i><div><b>${esc(x.t || CAT[x.cat]?.[0])}</b><small>${x.fora ? 'Fora da carteira' : 'Saiu da carteira'}${x.m !== 'EUR' ? ` · ${din(emEuro(x.v, x.m))}` : ''}</small></div><b>${din(x.v, x.m)}</b><button data-editar="${esc(x.id)}" aria-label="Editar ${esc(x.t || 'gasto')}">${icone('pencil', 19)}</button></div>`;
const valorPrev = i => i.vt ? esc(i.vt) : i.min === i.max ? din(i.min, i.moeda) : `${din(i.min, i.moeda)} a ${n2(i.max)}`;
const BASE = { oficial: 'Fonte oficial', secundaria: 'Fonte secundária', estimativa: 'Estimativa' };
const linhaPrev = (i, troca) => `<div class="previsto"><i class="ico">${icone(i.cat === 'transporte' ? icoDe({ t: i.t + ' ' + (i.n || '') }, 'train-front') : CAT[i.cat]?.[1] || 'coins')}</i><div><b>${esc(i.t)}</b><small>${i.link ? `<a target="_blank" rel="noopener" href="${esc(web(i.link))}">${BASE[i.base]}</a>` : BASE[i.base] || ''}${i.n ? ' · ' + esc(i.n) : ''}</small></div><span><b>${valorPrev(i)}</b>${i.moeda !== 'EUR' && !i.vt ? `<small>${faixaEu(emEuro(i.min, i.moeda), emEuro(i.max, i.moeda))}</small>` : ''}</span>${troca ? `<label><input type="checkbox" data-incl="${esc(i.id)}"${naCarteira(i) ? ' checked' : ''}><span>Pagar com os ${eu(inicioCaixa())}</span></label>` : ''}</div>`;
function telaCaixa() {
  const p = projetar(), D = trip.desembolso, ini = inicioCaixa(), falta = p.min < 0;
  const ingr = D.itens.filter(i => i.quando !== 'pago' && i.cat === 'ingressos'), longe = D.itens.filter(i => i.quando === 'antes' && i.cat !== 'ingressos'), pagos = D.itens.filter(i => i.quando === 'pago'), foraL = caixa.l.filter(x => x.fora);
  const cats = Object.keys(CAT).map(k => { const l = D.itens.filter(i => i.cat === k && naCarteira(i)); return { k, mn: somaEu(l, 'min'), mx: somaEu(l, 'max'), g: gastoEu(caixa.l.filter(x => x.cat === k && !x.fora)) }; }).filter(c => c.mx || c.g);
  const maior = Math.max(1, ...cats.map(c => Math.max(c.mx, c.g)));
  const pc = v => Math.max(0, Math.min(100, v / ini * 100));
  return `<div class="pagina segue">
  <section class="saldo"><small>Saldo na carteira</small><p>${din(p.agora)}</p><small>de ${eu(ini)} levados, cerca de ${rs(p.agora * D.cambio.EUR)}</small>
    <div class="barra" aria-hidden="true"><i class="g" style="width:${pc(p.gasto)}%"></i><i class="f" style="width:${pc(p.agora - p.min)}%"></i></div>
    <dl><div><dt>Gasto</dt><dd>${eu(p.gasto)}</dd></div><div><dt>Ainda previsto</dt><dd>${faixaEu(p.agora - p.max, p.agora - p.min)}</dd></div><div><dt>${p.max < 0 ? 'Falta' : p.min < 0 ? 'Saldo final' : 'Sobra'}</dt><dd>${p.max < 0 ? faixaEu(-p.max, -p.min) : `${eu(p.min)} a ${eu(p.max)}`}</dd></div></dl>
    <button data-acao="lancar">${icone('plus')}Lançar gasto</button></section>
  ${falta ? `<div class="alerta">${icone('info')}<span>${p.max < 0 ? 'O previsto passa do valor levado.' : 'No valor máximo, o previsto passa do valor levado.'}</span></div>` : ''}
  <h2>Dia a dia</h2><p class="suave">O saldo ao lado supõe o valor máximo previsto.</p>
  ${p.dias.map(x => { const dd = trip.dias.find(d => d.d === x.d), l = caixa.l.filter(y => y.d === x.d); return `<details class="gasto ${cor(dd?.cor)}"><summary><i class="dia">${esc(fmt(x.d, { weekday: 'short' }).replace('.', ''))}<b>${+x.d.slice(8)}</b></i><span><b>${esc(dd?.cidade || dm(x.d))}</b><small>${x.g ? `Gasto ${eu(x.g)}${x.passou ? '' : `, previsto ${faixaEu(x.mn, x.mx)}`}` : x.mx ? `Previsto ${faixaEu(x.mn, x.mx)}` : 'Nada previsto'}</small></span><b class="${x.min < 0 ? 'neg' : ''}">${eu(x.min)}</b>${seta}</summary><div class="dentro">
    ${l.length ? `<h4>Lançado</h4>${l.map(linhaGasto).join('')}` : ''}${x.prev.length ? `<h4>Previsto</h4>${x.prev.map(i => linhaPrev(i)).join('')}` : ''}
    <button data-acao="lancar" data-no="${esc(x.d)}">${icone('plus', 19)}Lançar neste dia</button></div></details>`; }).join('')}
  ${cats.length ? `<h2>Por categoria</h2><div class="bloco">${cats.map(c => `<div class="cat"><i class="ico">${icone(CAT[c.k][1])}</i><div><b>${CAT[c.k][0]}</b><s><i style="width:${Math.min(c.mx, maior) / maior * 100}%"></i><u style="width:${Math.min(c.g, maior) / maior * 100}%"></u></s></div><span><b>${eu(c.g)}</b><small>de ${faixaEu(c.mn, c.mx)}</small></span></div>`).join('')}</div>` : ''}
  ${ingr.length ? `<h2>Ingressos</h2><p class="suave">Marcado sai dos ${eu(ini)}: ${faixaEu(somaEu(ingr.filter(naCarteira), 'min'), somaEu(ingr.filter(naCarteira), 'max'))}. Desmarcado é pago à parte, no cartão: ${faixaEu(somaEu(ingr.filter(i => !naCarteira(i)), 'min'), somaEu(ingr.filter(i => !naCarteira(i)), 'max'))}.</p>
  <div class="acoes"><button data-todos="1">${icone('check', 19)}Marcar todos</button><button data-todos="">${icone('x', 19)}Desmarcar todos</button></div>
  <div class="bloco">${ingr.map(i => linhaPrev(i, true)).join('')}</div>` : ''}
  ${longe.length ? `<h2>Viagens entre cidades</h2><p class="suave">Pagas à parte, fora dos ${eu(ini)}: ${faixaEu(somaEu(longe, 'min'), somaEu(longe, 'max'))}.</p><div class="bloco">${longe.map(i => linhaPrev(i)).join('')}</div>` : ''}
  ${pagos.length ? `<h2>Já pago, fora da conta</h2><div class="bloco">${pagos.map(i => linhaPrev(i)).join('')}</div>` : ''}
  ${foraL.length ? `<p class="suave">Lançado fora da carteira: ${din(gastoEu(foraL))}.</p>` : ''}
  <h2>Ajustes</h2><div class="bloco"><label class="campo">Valor levado, em euros<input id="cxInicio" inputmode="decimal" value="${esc(n2(ini))}"></label>
    <p class="suave">Câmbio usado: £1 = ${din(emEuro(1, 'GBP'))}, CHF 1 = ${din(emEuro(1, 'CHF'))} e €1 = ${din(D.cambio.EUR, 'BRL')}. Tarifas do cartão e IOF ficam fora.</p>
    ${(D.notas || []).map(t => `<p class="suave">${esc(t)}</p>`).join('')}
    <p class="suave">Os gastos ficam só neste aparelho. Escolham um iPhone para lançar.</p>
    ${caixa.l.length ? `<div class="acoes"><button data-acao="copiarGastos">${icone('share', 19)}Enviar cópia dos gastos</button></div>` : ''}</div></div>`;
}
let editando = null;
function abrirGasto(x, dia) {
  const hoje = hojeISO(), noDia = dia || (trip.dias.some(d => d.d === hoje) ? hoje : trip.dias[0].d);
  const moedaDe = d => ({ londres: 'GBP', genebra: 'CHF' })[corDoDia(d)] || 'EUR';
  editando = x || null;
  const y = x || { v: '', m: moedaDe(noDia), cat: 'alimentacao', t: '', d: noDia, fora: false };
  const op = (nome, v, txt, on) => `<label><input type="radio" name="${nome}" value="${v}"${on ? ' checked' : ''}><span>${txt}</span></label>`;
  $('#gasto').innerHTML = `<header><h2>${x ? 'Editar gasto' : 'Lançar gasto'}</h2><button data-acao="fecharGasto" aria-label="Fechar">${icone('x')}</button></header>
  <div class="opcoes moedas" role="radiogroup" aria-label="Moeda">${op('gm', 'EUR', '€ euro', y.m === 'EUR')}${op('gm', 'GBP', '£ libra', y.m === 'GBP')}${op('gm', 'CHF', 'CHF franco', y.m === 'CHF')}</div>
  <label class="campo">Valor<input id="gv" class="grande" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${x ? esc(n2(x.v)) : ''}"></label>
  <div class="opcoes cats" role="radiogroup" aria-label="Categoria">${Object.entries(CAT).map(([k, [t, ic]]) => op('gc', k, icone(ic, 20) + t, y.cat === k)).join('')}</div>
  <label class="campo">Descrição, se quiser<input id="gt" maxlength="60" autocomplete="off" value="${esc(y.t)}"></label>
  <label class="campo">Dia<select id="gd">${[...new Set([...trip.dias.map(d => d.d), y.d])].sort().map(d => `<option value="${esc(d)}"${d === y.d ? ' selected' : ''}>${esc(dm(d))}, ${esc(trip.dias.find(q => q.d === d)?.cidade || '')}</option>`).join('')}</select></label>
  <div class="opcoes" role="radiogroup" aria-label="De onde sai">${op('gf', '', `Sai dos ${eu(inicioCaixa())}`, !y.fora)}${op('gf', '1', 'Outro cartão', y.fora)}</div>
  <p class="erro" role="alert"></p><button class="cheio" data-acao="salvarGasto">${icone('check')}Guardar</button>${x ? `<button class="apaga" data-acao="apagarGasto">${icone('trash-2', 19)}Apagar gasto</button>` : ''}`;
  $('#gasto').showModal(); if (!x) $('#gv').focus();
}
// Aceita 12,50, 12.50 e 1.234,50.
const lerValor = t => { let v = t.replace(/[^\d.,]/g, ''); v = v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, '') : v; return v && !isNaN(v) ? Math.round(v * 100) / 100 : NaN; };
async function salvarGasto() {
  const g = $('#gasto'), r = n => g.querySelector(`[name=${n}]:checked`).value, v = lerValor($('#gv').value);
  if (!(v > 0)) { g.querySelector('.erro').textContent = 'Digite o valor, por exemplo 12,50.'; $('#gv').focus(); return; }
  const x = { id: editando?.id || 'g' + Date.now(), d: $('#gd').value, t: $('#gt').value.trim(), cat: r('gc'), v, m: r('gm'), fora: !!r('gf') };
  caixa.l = editando ? caixa.l.map(y => y.id === x.id ? x : y) : [...caixa.l, x];
  await guardarCaixa(); g.close(); redesenharCaixa(); aviso(x.fora ? 'Gasto guardado, fora do saldo.' : `Guardado. Saldo: ${din(projetar().agora)}.`);
}
function redesenharCaixa() {
  const ab = [...document.querySelectorAll('.pagina details')].map(d => d.open), y = scrollY;
  desenhar(); document.querySelectorAll('.pagina details').forEach((d, i) => { d.open = !!ab[i]; }); scrollTo(0, y);
}
async function copiarGastos() {
  const l = [...caixa.l].sort((a, b) => a.d.localeCompare(b.d));
  const text = [`${trip.titulo}: gastos`, ...l.map(x => `${dm(x.d)}  ${din(x.v, x.m)}  ${CAT[x.cat]?.[0]}${x.t ? ', ' + x.t : ''}${x.fora ? ' (outro cartão)' : ''}`), `Saldo: ${din(projetar().agora)} de ${eu(inicioCaixa())}`].join('\n');
  if (navigator.share) return navigator.share({ text }).catch(() => { });
  try { await navigator.clipboard.writeText(text); aviso('Lista copiada.'); } catch { aviso('Não consegui copiar.'); }
}

/* A cor da reserva é a da cidade em que se está na maior parte das datas dela. */
const corDoDia = iso => trip.dias.find(d => d.d === iso)?.cor;
function corDaReserva(r) {
  const ds = [];
  for (const [, v] of r.campos.map(c => [0, c.join(' ')])) for (const m of v.matchAll(/(\d\d)(?: a (\d\d))?\/(\d\d)(?!\/)/g)) for (const x of [m[1], m[2]]) if (x) ds.push(trip.inicio.slice(0, 5) + m[3] + '-' + x);
  const uteis = ds.filter(corDoDia).sort(); if (!uteis.length) return '';
  const fim = uteis.at(-1), dentro = trip.dias.filter(d => d.d >= uteis[0] && (d.d < fim || d.d === uteis[0])).map(d => d.cor);
  return dentro.sort((a, b) => dentro.filter(x => x === b).length - dentro.filter(x => x === a).length)[0];
}
const VOO = /^(\w+), (.+?) (\d{1,2}:\d\d), (.+?) (\d{1,2}:\d\d)(?: \((.+)\))?$/;
const listaCampos = l => l.length ? `<dl>${l.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : '';
function cartaoVoo([dia, v], cod) {
  const [, voo, de, sai, para, chega, outro] = VOO.exec(v);
  return `<div class="voo ${cor(corDoDia(`${trip.inicio.slice(0, 5)}${dia.slice(3)}-${dia.slice(0, 2)}`))}"><div class="cima"><span>${esc(voo)}</span><span>${esc(dia)}</span></div>
  <div class="meio"><p><b>${esc(sai)}</b>${esc(de)}</p>${icone('plane', 30)}<p><b>${esc(chega)}</b>${esc(para)}${outro ? `<small>${esc(outro)}</small>` : ''}</p></div>${cod ? `<div class="pe"><span>Código</span><b>${esc(cod)}</b></div>` : ''}</div>`;
}
function reserva(r) {
  const voos = r.campos.filter(c => VOO.test(c[1])), resto = r.campos.filter(c => !voos.includes(c));
  const fim = `${r.n ? `<p class="suave">${esc(r.n)}</p>` : ''}${acoes(r)}`;
  if (voos.length) {
    const cod = resto.find(c => c[0] === 'Código')?.[1];
    return `<div class="reserva"><h3>${esc(r.t)}</h3>${voos.map(v => cartaoVoo(v, cod)).join('')}${listaCampos(resto.filter(c => c[0] !== 'Código'))}${fim}</div>`;
  }
  const c = corDaReserva(r), ic = icoDe({ ...r, t: r.t + (r.campos.some(x => /^(Noites|Entrada)$/.test(x[0])) ? ' hotel' : '') }, 'ticket');
  return `<div class="bloco ${cor(c)}"><div class="cab">${ic === 'bed-double' && COR[c] ? `<i class="mini">${cena(c)}</i>` : `<i class="ico">${icone(ic, 24)}</i>`}<div><h3>${esc(r.t)}</h3>${selo(r.s)}</div></div>${listaCampos(resto)}${fim}</div>`;
}
function telaReservas() {
  return `<div class="pagina"><h1>Reservas</h1>` + [['c', 'Confirmadas'], ['r', 'A reservar']].map(([s, t]) => {
    const l = trip.reservas.filter(r => r.s === s);
    return l.length ? `<h2>${t}</h2>${l.map(reserva).join('')}` : '';
  }).join('') + '</div>';
}

const quando = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const cartaoArquivo = () => `<div class="bloco"><div class="cab"><i class="ico">${icone('refresh-cw', 24)}</i><h3>Arquivo da viagem</h3></div>
  <dl>${importado ? `<dt>Carregado</dt><dd>${esc(importado.nome)}</dd><dt>Quando</dt><dd>${esc(quando(importado.em))}</dd>` : `<dt>Roteiro de</dt><dd>${esc(trip.versao.split('-').reverse().join('/'))}</dd>`}<dt>Documentos</dt><dd>${docs.filter(d => !d.meu).length} da viagem${docs.some(d => d.meu) ? ` e ${docs.filter(d => d.meu).length} seus` : ''}</dd></dl>
  <p class="suave">Salvar um arquivo novo no app Arquivos não basta. Toque no botão e escolha o arquivo.</p>
  <button class="cheio" data-acao="importar">${icone('upload')}Escolher arquivo novo</button></div>`;
function telaDocs() {
  const linha = d => `<div class="linha"><button class="doc" data-doc="${esc(d.id)}"><i class="ico ${cor(corDoDia(d.data))}">${icone(icoDoc(d))}</i><span>${esc(d.nome)}${d.data ? `<small>${esc(dm(d.data))}${d.detalhe ? ' · ' + esc(d.detalhe) : ''}</small>` : ''}</span></button>${d.meu ? `<button data-apagar="${esc(d.id)}" aria-label="Apagar ${esc(d.nome)}">${icone('trash-2', 20)}</button>` : ''}</div>`;
  const pac = docs.filter(d => !d.meu), meus = docs.filter(d => d.meu);
  return `<div class="pagina"><h1>Documentos</h1><p class="suave">Todos abrem sem internet.</p>${pac.map(linha).join('')}
  <h2>Atualizar a viagem</h2>${cartaoArquivo()}
  <h2>Adicionados neste aparelho</h2>${meus.map(linha).join('') || '<p class="suave">Guarde aqui cartões de embarque, bilhetes de trem e vouchers novos.</p>'}
  <button class="cheio" data-acao="adicionar">${icone('plus')}Adicionar PDF ou imagem</button></div>`;
}

const feitos = l => l.itens.filter(i => marcas[i.id]).length;
function telaListas() {
  const off = navigator.serviceWorker?.controller;
  return `<div class="pagina"><h1>Listas</h1><p class="suave">As marcações ficam só neste aparelho.</p>
  ${trip.listas.map(l => `<section class="bloco"><h2>${esc(l.t)}<span data-conta="${esc(l.t)}">${feitos(l)}/${l.itens.length}</span></h2><progress max="${l.itens.length}" value="${feitos(l)}" aria-label="Itens feitos"></progress>${l.n ? `<p class="suave">${esc(l.n)}</p>` : ''}<div class="lista">${l.itens.map(i => `<label><input type="checkbox" data-marca="${esc(i.id)}"${marcas[i.id] ? ' checked' : ''}><span>${esc(i.t)}${i.n ? `<small>${esc(i.n)}</small>` : ''}</span></label>`).join('')}</div></section>`).join('')}
  ${trip.gerais ? `<h2>Transporte: antes de sair</h2>${trip.gerais.map(n => `<details class="passo solto"><summary>${esc(trip.guias[n].t)}${seta}</summary><div class="dentro">${guia(n)}</div></details>`).join('')}` : ''}
  <h2>Úteis</h2>${trip.uteis.map(u => `<div class="bloco"><div class="cab"><i class="ico">${icone(icoDe(u, 'info'), 24)}</i><h3>${esc(u.t)}</h3></div><p>${esc(u.n)}</p>${u.tel ? `<div class="acoes"><a class="botao forte" href="tel:${esc(u.tel)}">${icone('phone', 19)}Ligar ${esc(u.tel)}</a></div>` : acoes(u)}</div>`).join('')}
  <h2>Este aparelho</h2>${cartaoArquivo()}<div class="bloco"><dl>
    <dt>Sem internet</dt><dd>${off ? 'Pronto' : 'Ainda não: feche e abra com internet'}</dd>
    <dt>Aplicativo</dt><dd data-versao>…</dd></dl>
    <div class="acoes"><button data-acao="limpar">${icone('trash-2', 19)}Apagar tudo</button></div></div></div>`;
}

/* ---------- importar ---------- */
const deB64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
// Diz o que mudou em relação ao que já estava no aparelho.
function comparar(velho, docsVelhos, novo, docsNovos) {
  if (!velho) return { t: 'Tudo pronto', l: [`${novo.dias.length} dias e ${docsNovos.length} documentos guardados`] };
  const antes = new Set(docsVelhos.map(d => d.id)), conf = t => new Set(t.reservas.filter(r => r.s === 'c').map(r => r.t));
  const cv = conf(velho), l = [
    ...docsNovos.filter(d => !antes.has(d.id)).map(d => `Documento novo: ${d.nome}`),
    ...[...conf(novo)].filter(t => !cv.has(t)).map(t => `Reserva confirmada: ${t}`)];
  const total = t => t.custos ? soma([...t.custos.locais, ...t.custos.entre]) : '';
  if (total(velho) !== total(novo)) l.push(`Transporte: ${total(novo)}, antes ${total(velho)}`);
  const txt = d => JSON.stringify(d, (k, v) => k === 'g' ? undefined : v); // g é só a posição do passo a passo
  if (novo.desembolso && !velho.desembolso) l.push('Novo: desembolso da viagem, na aba Custos');
  else if (JSON.stringify(novo.desembolso) !== JSON.stringify(velho.desembolso)) l.push('Previsão de gastos atualizada');
  const dias = novo.dias.filter(d => txt(d) !== txt(velho.dias.find(x => x.d === d.d))).map(d => dm(d.d));
  if (dias.length) l.push(`Dias alterados: ${dias.join(', ')}`);
  if (l.length || JSON.stringify(velho) !== JSON.stringify(novo)) return { t: 'Arquivo da viagem atualizado', l: l.length ? l : ['Pequenos ajustes de texto'] };
  return { t: 'Nada mudou', l: ['O arquivo escolhido é igual ao que já estava aqui. Confira se você escolheu o mais novo.'] };
}
async function importarPacote(f) {
  let p;
  importando = true; aviso('Lendo o arquivo…', true);
  try {
    try { p = JSON.parse(await f.text()); } catch { return aviso(`Não consegui ler “${f.name}”. Escolha o arquivo da viagem, que termina em .json.`, true); }
    if (p?.tipo !== 'guia-viagem' || !Array.isArray(p.trip?.dias) || !Array.isArray(p.docs)) return aviso(`“${f.name}” não tem o roteiro da viagem.`, true);
    const novos = p.docs.map(({ b64, ...d }) => ({ ...d, bytes: deB64(b64) }));
    const res = comparar(trip, docs, p.trip, novos);
    // Uma transação só: se algo falhar, a versão anterior continua intacta.
    await tx(['kv', 'docs'], 'readwrite', (kv, ds) => {
      kv.put(p.trip, 'trip'); kv.put({ nome: f.name, em: Date.now() }, 'importado');
      docs.filter(d => !d.meu).forEach(d => ds.delete(d.id));
      novos.forEach(d => ds.put(d));
    });
    await carregar(); navigator.storage?.persist?.().catch(() => { });
    aviso(''); resultado = res; aba = 'dias'; desenhar(); scrollTo(0, 0);
  } catch (e) { console.error(e); aviso('Não consegui guardar. Libere espaço no iPhone e tente de novo.', true); }
  finally { importando = false; }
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
  $('#leitor').innerHTML = `<header><button data-acao="fechar" aria-label="Fechar">${icone('x')}</button><strong>${esc(d.nome)}</strong><button data-acao="menos" aria-label="Diminuir">${icone('minus')}</button><button data-acao="mais" aria-label="Aumentar">${icone('plus')}</button>${pode ? `<button data-acao="enviar" aria-label="Enviar">${icone('share')}</button>` : ''}</header><div id="paginas"></div>`;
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
    console.error(e); alvo.innerHTML = '<p style="color:#fff;padding:20px">Não consegui abrir este documento aqui. Toque no botão de compartilhar para abri-lo em outro aplicativo.</p>';
  }
}
function fecharDoc() {
  if (!aberto) return;
  rodada++; aberto.tarefa?.destroy(); if (aberto.url) URL.revokeObjectURL(aberto.url);
  aberto = null; $('#leitor').hidden = true; $('#leitor').innerHTML = ''; document.body.style.overflow = '';
  voltarPara?.focus?.({ preventScroll: true });
}
addEventListener('popstate', fecharDoc);
addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest?.('#gasto input')) salvarGasto(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && aberto) history.back(); });

/* ---------- toques ---------- */
let confirmar = null;
const doisToques = (b, chave, texto) => {
  if (confirmar === chave) { confirmar = null; return true; }
  confirmar = chave; const antes = b.innerHTML; b.textContent = texto;
  setTimeout(() => { if (confirmar === chave) confirmar = null; if (b.isConnected) b.innerHTML = antes; }, 4000);
  return false;
};
document.addEventListener('click', async e => {
  if ($('#aviso').textContent && !importando) aviso('');
  const b = e.target.closest('button'); if (!b) return;
  const { ir, aba: a, dia, doc, acao, apagar } = b.dataset;
  if (a) { aba = a; desenhar(); scrollTo(0, 0); }
  else if (ir) {
    const x = document.getElementById(ir); if (x.tagName === 'DETAILS') x.open = true;
    x.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  else if (dia) { diaSel = dia; const x = $('.faixa').scrollLeft; desenhar(); const f = $('.faixa'), alvo = f.scrollLeft; f.scrollLeft = x; f.scrollTo({ left: alvo, behavior: 'smooth' }); $(`[data-dia="${dia}"]`).focus({ preventScroll: true }); }
  else if (doc) abrirDoc(doc).catch(() => aviso('Não consegui abrir o documento.'));
  else if (apagar) { if (doisToques(b, apagar, 'Confirmar')) { await tx(['docs'], 'readwrite', s => s.delete(apagar)); await carregar(); desenhar(); } }
  else if (acao === 'navegador') { usarNoNavegador = true; desenhar(); }
  else if (b.dataset.sub) { subCusto = b.dataset.sub; desenhar(); $(`[data-sub=${subCusto}]`).focus({ preventScroll: true }); }
  else if ('todos' in b.dataset) {
    trip.desembolso.itens.filter(i => i.cat === 'ingressos').forEach(i => { caixa.incl[i.id] = !!b.dataset.todos; });
    await guardarCaixa(); redesenharCaixa(); aviso(b.dataset.todos ? 'Todos os ingressos saem do dinheiro levado.' : 'Ingressos pagos à parte.');
  }
  else if (b.dataset.editar) abrirGasto(caixa.l.find(x => x.id === b.dataset.editar));
  else if (acao === 'lancar') abrirGasto(null, b.dataset.no);
  else if (acao === 'fecharGasto') $('#gasto').close();
  else if (acao === 'salvarGasto') salvarGasto();
  else if (acao === 'apagarGasto') { if (doisToques(b, 'gasto', 'Toque de novo para apagar')) { caixa.l = caixa.l.filter(x => x.id !== editando.id); await guardarCaixa(); $('#gasto').close(); redesenharCaixa(); } }
  else if (acao === 'copiarGastos') copiarGastos();
  else if (acao === 'ok') { resultado = null; desenhar(); }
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
  if (t.id === 'arqPacote' && t.files[0]) importarPacote(t.files[0]).finally(() => { t.value = ''; });
  if (t.id === 'arqDoc' && t.files.length) { adicionarDocs([...t.files]); t.value = ''; }
  if (t.dataset.incl) { caixa.incl[t.dataset.incl] = t.checked; guardarCaixa(); redesenharCaixa(); }
  if (t.id === 'cxInicio') { const v = lerValor(t.value); if (v > 0) { caixa.inicio = v; guardarCaixa(); } redesenharCaixa(); }
  if (t.dataset.marca) {
    marcas[t.dataset.marca] = t.checked; gravar('marcas', marcas).catch(() => aviso('A marcação não foi guardada.'));
    const l = trip.listas.find(x => x.itens.some(i => i.id === t.dataset.marca));
    document.querySelectorAll('[data-conta]').forEach(s => { if (s.dataset.conta === l.t) { s.textContent = `${feitos(l)}/${l.itens.length}`; s.closest('section').querySelector('progress').value = feitos(l); } });
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'gv') $('#gasto .erro').textContent = '';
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
  let reg, ultima = Date.now();
  navigator.serviceWorker.register('sw.js').then(r => { reg = r; return navigator.onLine && r.update(); }).catch(e => console.error(e));
  // No iPhone o aplicativo volta da memória sem recarregar: procura versão nova também nessa hora.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && reg && navigator.onLine && Date.now() - ultima > 60000) { ultima = Date.now(); reg.update().catch(() => { }); }
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const ocupado = aberto || $('#gasto').open || importando || resultado || document.activeElement?.matches('textarea');
    if (tinha && !ocupado) location.reload();
    else if (tinha) aviso('Há uma versão nova. Feche e abra o aplicativo.');
    else if (trip && aba === 'listas') desenhar();
  });
}
carregar().catch(e => { console.error(e); aviso('Não consegui ler os dados deste aparelho.'); }).finally(desenhar);

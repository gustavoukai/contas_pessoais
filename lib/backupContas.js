import { jsPDF } from 'jspdf';
import { supabase } from './supabaseClient';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const BUCKET_BACKUPS = 'backups-contas';

export function nomeArquivoBackup(ano, mes) {
  return `${ano}-${String(mes).padStart(2, '0')}.pdf`;
}

export function tituloBackup(ano, mes) {
  return `Contas a Pagar — ${MESES[mes - 1]}/${ano}`;
}

function formatMoney(value) {
  if (value == null) return '—';
  return Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function textoReferencia(item) {
  if (item.referencia_tipo === 'parcela') return item.referencia || '—';
  if (!item.referencia_tipo) return item.referencia || '—';
  let ano = item.ano;
  let mes = item.mes;
  if (item.referencia_tipo === 'anterior') {
    mes -= 1;
    if (mes < 1) {
      mes = 12;
      ano -= 1;
    }
  }
  return `${MESES[mes - 1].toLowerCase()}/${String(ano).slice(-2)}`;
}

// Gera o PDF (não editável) com todas as contas de um mês.
export function gerarPdfContasDoMes(ano, mes, contas) {
  const doc = new jsPDF({ orientation: 'landscape' });
  const margem = 15;

  // Colunas: título, largura (mm), alinhamento
  const colunas = [
    { titulo: 'Pagamento', largura: 52 },
    { titulo: 'Referência', largura: 28 },
    { titulo: 'Recebedor', largura: 40 },
    { titulo: 'Pagador', largura: 32 },
    { titulo: 'Venc.', largura: 14 },
    { titulo: 'Status', largura: 22 },
    { titulo: 'Data pagto.', largura: 24 },
    { titulo: 'Valor pago', largura: 25, direita: true },
    { titulo: 'Previsto', largura: 25, direita: true },
  ];

  let y = 18;

  function cabecalhoTabela() {
    doc.setFont(undefined, 'bold');
    doc.setFontSize(9);
    let x = margem;
    colunas.forEach((c) => {
      doc.text(c.titulo, c.direita ? x + c.largura - 2 : x, y, c.direita ? { align: 'right' } : undefined);
      x += c.largura;
    });
    y += 2;
    doc.line(margem, y, margem + colunas.reduce((s, c) => s + c.largura, 0), y);
    y += 5;
    doc.setFont(undefined, 'normal');
  }

  doc.setFont(undefined, 'bold');
  doc.setFontSize(14);
  doc.text(`Cópia de segurança — ${tituloBackup(ano, mes)}`, margem, y);
  y += 7;
  doc.setFont(undefined, 'normal');
  doc.setFontSize(9);
  doc.text(`Gerada em ${new Date().toLocaleString('pt-BR')}`, margem, y);
  y += 9;

  cabecalhoTabela();

  contas.forEach((item) => {
    if (y > 192) {
      doc.addPage();
      y = 18;
      cabecalhoTabela();
    }
    const valores = [
      item.pagamento || '—',
      textoReferencia(item),
      item.recebedor || '—',
      item.pagador || '—',
      item.dia_vencimento ? String(item.dia_vencimento).padStart(2, '0') : '—',
      item.status || '—',
      item.data_pagamento || '—',
      formatMoney(item.valor_pago),
      formatMoney(item.valor_previsto),
    ];
    let x = margem;
    doc.setFontSize(9);
    colunas.forEach((c, i) => {
      // Mostra só a primeira linha do texto se ele for maior que a coluna.
      const linha = doc.splitTextToSize(String(valores[i]), c.largura - 3)[0] || '';
      doc.text(linha, c.direita ? x + c.largura - 2 : x, y, c.direita ? { align: 'right' } : undefined);
      x += c.largura;
    });
    y += 6;
  });

  const totalPago = contas.reduce((s, i) => s + (Number(i.valor_pago) || 0), 0);
  const totalPrevisto = contas.reduce((s, i) => s + (Number(i.valor_previsto) || 0), 0);

  if (y > 192) {
    doc.addPage();
    y = 18;
  }
  y += 3;
  doc.setFont(undefined, 'bold');
  doc.setFontSize(10);
  doc.text(`Totais do mês — Valor pago: ${formatMoney(totalPago)}   |   Valor previsto: ${formatMoney(totalPrevisto)}`, margem, y);

  return doc.output('blob');
}

// Atualiza (ou remove, se o mês ficou vazio) o PDF de backup de um mês.
// É só uma cópia extra: se falhar, nunca atrapalha o cadastro principal.
export async function atualizarBackupDoMes(ano, mes) {
  try {
    const { data: contas } = await supabase
      .from('contas_pagar')
      .select('*')
      .eq('ano', ano)
      .eq('mes', mes)
      .order('dia_vencimento', { ascending: true, nullsFirst: true })
      .order('pagamento', { ascending: true });

    const arquivo = nomeArquivoBackup(ano, mes);

    if (!contas || contas.length === 0) {
      await supabase.storage.from(BUCKET_BACKUPS).remove([arquivo]);
      return;
    }

    const blob = gerarPdfContasDoMes(ano, mes, contas);
    await supabase.storage.from(BUCKET_BACKUPS).upload(arquivo, blob, {
      contentType: 'application/pdf',
      upsert: true,
    });
  } catch (e) {
    // ignora
  }
}

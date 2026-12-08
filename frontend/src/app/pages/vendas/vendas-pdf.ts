import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { Venda } from '../../core/models';

/** Filtros da pesquisa, impressos no cabeçalho do PDF */
export interface FiltrosPdf {
  cliente: string;
  produto: string;
  dataInicio: string; // yyyy-MM-dd ou vazio
  dataFim: string;
}

const num2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function dataHora(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** yyyy-MM-dd -> dd/MM/yyyy */
function dataBr(s: string): string {
  const [a, m, d] = s.split('-');
  return a && m && d ? `${d}/${m}/${a}` : s;
}

function casco(v: Venda): string {
  if (!v.descricao_produto?.toUpperCase().includes('CASCO')) return '—';
  return (v.devol_casco ?? 0) === 1 ? 'Devolvido' : 'Pendente';
}

/** Gera o PDF da tela "Vendas — listar todas" com as linhas na ordem exibida. */
export function gerarPdfVendas(vendas: Venda[], filtros: FiltrosPdf, logo: string | null): Blob {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const largura = doc.internal.pageSize.getWidth();
  const margem = 12;
  let x = margem;

  if (logo) {
    try {
      doc.addImage(logo, 'JPEG', margem, 8, 18, 18);
      x = margem + 22;
    } catch {
      // sem logotipo se a imagem não puder ser usada
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text("Ricardo's Bar — Vendas", x, 15);

  const partes: string[] = [];
  if (filtros.cliente.trim()) partes.push(`Cliente: ${filtros.cliente.trim()}`);
  if (filtros.produto.trim()) partes.push(`Produto: ${filtros.produto.trim()}`);
  if (filtros.dataInicio || filtros.dataFim) {
    partes.push(`Período: ${filtros.dataInicio ? dataBr(filtros.dataInicio) : '…'} a ${filtros.dataFim ? dataBr(filtros.dataFim) : '…'}`);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(partes.length ? partes.join('   ·   ') : 'Sem filtros', x, 21);
  doc.text(`Emitido em ${dataHora(new Date().toISOString())}`, largura - margem, 15, { align: 'right' });
  doc.text(`${vendas.length} venda(s)`, largura - margem, 21, { align: 'right' });

  const total = vendas.reduce((s, v) => s + (v.total ?? 0), 0);

  autoTable(doc, {
    startY: 30,
    margin: { left: margem, right: margem },
    head: [['ID', 'Cliente', 'Produto', 'Qtde', 'Valor', 'Total', 'Data', 'Saldo do Cliente', 'Casco']],
    body: vendas.map((v) => [
      String(v.id),
      `${v.id_cliente} — ${v.nome_cliente ?? ''}`,
      `${v.id_produto} — ${v.descricao_produto ?? ''}`,
      num0.format(v.quantidade ?? 0),
      num2.format(v.valor ?? 0),
      num2.format(v.total ?? 0),
      dataHora(v.data_pagamento),
      num2.format(v.saldo_pagar_cliente ?? 0),
      casco(v),
    ]),
    foot: [['', 'Total geral', '', '', '', num2.format(total), '', '', '']],
    showFoot: 'lastPage',
    styles: { fontSize: 8.5, cellPadding: 1.6 },
    headStyles: { fillColor: [33, 37, 41] },
    footStyles: { fillColor: [233, 236, 239], textColor: 20, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 249, 250] },
    columnStyles: {
      0: { halign: 'right', cellWidth: 14 },
      3: { halign: 'right', cellWidth: 14 },
      4: { halign: 'right', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 24 },
      6: { cellWidth: 30 },
      7: { halign: 'right', cellWidth: 28 },
      8: { halign: 'center', cellWidth: 22 },
    },
    didParseCell: (d) => {
      // total negativo (pagamento) em vermelho, como na tela
      if (d.section === 'body' && d.column.index === 5 && (vendas[d.row.index]?.total ?? 0) < 0) {
        d.cell.styles.textColor = [176, 0, 32];
      }
      if (d.section !== 'body') {
        // títulos e rodapé seguem o alinhamento dos valores (números à direita, "Casco" centralizado)
        if ([0, 3, 4, 5, 7].includes(d.column.index)) d.cell.styles.halign = 'right';
        if (d.column.index === 8) d.cell.styles.halign = 'center';
      }
    },
    didDrawPage: () => {
      const pagina = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`Página ${pagina}`, largura - margem, doc.internal.pageSize.getHeight() - 6, { align: 'right' });
      doc.setTextColor(0);
    },
  });

  return doc.output('blob');
}

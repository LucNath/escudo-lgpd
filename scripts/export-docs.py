"""Export the corrected source document without modifying the original PDF."""
from pathlib import Path
import re
from xml.sax.saxutils import escape
from docx import Document
from docx.shared import Cm, Pt
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.enums import TA_JUSTIFY

ROOT = Path(__file__).resolve().parent.parent
source = ROOT / 'docs' / 'trabalho-revisado.md'
font_dir = Path('C:/Windows/Fonts')
pdfmetrics.registerFont(TTFont('ArialLocal', str(font_dir / 'arial.ttf')))
pdfmetrics.registerFont(TTFont('ArialLocal-Bold', str(font_dir / 'arialbd.ttf')))
pdfmetrics.registerFontFamily('ArialLocal', normal='ArialLocal', bold='ArialLocal-Bold')
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='BodyLocal', fontName='ArialLocal', fontSize=10.5, leading=16, spaceAfter=9, alignment=TA_JUSTIFY))
styles.add(ParagraphStyle(name='TitleLocal', fontName='ArialLocal-Bold', fontSize=21, leading=27, spaceAfter=18, textColor=colors.HexColor('#244d3f')))
styles.add(ParagraphStyle(name='HeadingLocal', fontName='ArialLocal-Bold', fontSize=13, leading=18, spaceBefore=18, spaceAfter=10, textColor=colors.HexColor('#244d3f'), keepWithNext=True))
styles.add(ParagraphStyle(name='CellLocal', fontName='ArialLocal', fontSize=9, leading=13))
doc = Document()
section = doc.sections[0]
section.top_margin = section.bottom_margin = Cm(2.4)
section.left_margin = section.right_margin = Cm(2.5)
normal = doc.styles['Normal']; normal.font.name = 'Arial'; normal.font.size = Pt(11)
normal.paragraph_format.space_after = Pt(8)
normal.paragraph_format.line_spacing = 1.3
flow = []


def paragraph(text):
    # Keep long URLs breakable in exported PDF.
    return escape(text).replace('/', '/<wbr/>').replace('_', '_<wbr/>')


lines = source.read_text(encoding='utf-8').splitlines()
i = 0
while i < len(lines):
    line = lines[i].strip(); i += 1
    if not line or line.startswith('<!--'):
        continue
    if line.startswith('|'):
        data = []
        while line.startswith('|'):
            cells = [x.strip() for x in line.strip('|').split('|')]
            if not all(re.fullmatch(r'[-: ]+', c) for c in cells):
                data.append(cells)
            if i >= len(lines) or not lines[i].strip().startswith('|'):
                break
            line = lines[i].strip(); i += 1
        table_doc = doc.add_table(rows=0, cols=len(data[0])); table_doc.style = 'Light Shading Accent 1'
        for cells in data:
            for cell, text in zip(table_doc.add_row().cells, cells): cell.text = text
        first_width = 135 if len(data[0]) == 2 else 180
        widths = [first_width] + [(453 - first_width) / (len(data[0]) - 1)] * (len(data[0]) - 1)
        table = Table([[Paragraph(paragraph(c), styles['CellLocal']) for c in row] for row in data], colWidths=widths, repeatRows=1, hAlign='LEFT')
        table.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#edf2e7')), ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('GRID', (0, 0), (-1, -1), .4, colors.HexColor('#dce4d4')), ('PADDING', (0, 0), (-1, -1), 8)]))
        flow.extend([table, Spacer(1, 12)])
    elif line.startswith('# '):
        text = line[2:]; doc.add_heading(text, 0); flow.append(Paragraph(paragraph(text), styles['TitleLocal']))
    elif line.startswith('## '):
        text = line[3:]; doc.add_heading(text, 1); flow.append(Paragraph(paragraph(text), styles['HeadingLocal']))
    else:
        doc.add_paragraph(line)
        flow.append(Paragraph(paragraph(line), styles['BodyLocal']))

doc.save(ROOT / 'docs' / 'Trabalho_Escudo_LGPD_Revisado.docx')


def footer(canvas, document):
    canvas.setFont('ArialLocal', 8)
    canvas.setFillColor(colors.HexColor('#78817b'))
    canvas.drawString(72, 31, 'Escudo LGPD | Grupo G | Versão revisada')
    canvas.drawRightString(523, 31, str(document.page))


pdf = SimpleDocTemplate(str(ROOT / 'docs' / 'Trabalho_Escudo_LGPD_Revisado.pdf'), title='Escudo LGPD — Ideação revisada', author='Grupo G', pagesize=(595.28, 841.89), rightMargin=71, leftMargin=71, topMargin=60, bottomMargin=55)
pdf.build(flow, onFirstPage=footer, onLaterPages=footer)
print('Documento revisado exportado em DOCX e PDF.')

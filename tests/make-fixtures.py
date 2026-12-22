"""Generate fictional binary fixtures; optional development dependencies only."""
from pathlib import Path
from reportlab.pdfgen import canvas
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
from pptx.util import Inches
from pypdf import PdfReader, PdfWriter
from zipfile import ZipFile, ZIP_DEFLATED
folder=Path(__file__).parent/'fixtures'
folder.mkdir(exist_ok=True)
p=folder/'archive.pdf'; c=canvas.Canvas(str(p)); c.drawString(40,750,'Ordo fixture: calendula ledger 2027.'); c.showPage(); c.drawString(40,750,'Second page: lavender reserve 48 units.'); c.showPage(); c.showPage(); c.save()
w=PdfWriter();w.add_page(PdfReader(p).pages[0]);w.encrypt('fictional-password');w.write(folder/'locked.pdf')
d=Document();d.add_heading('Ecclesiastical register',0);d.add_paragraph('The fictional archive identifier is LX-407.');tab=d.add_table(rows=1,cols=2);tab.rows[0].cells[0].text='Custodian';tab.rows[0].cells[1].text='Orla McLocklan';d.sections[0].header.paragraphs[0].text='Register header Alpha';d.save(folder/'register.docx')
w=Workbook();s=w.active;s.title='Crop Inventory';s['A1']='Calendula';s['B1']=25;s['C1']='=B1*2';s['A2']='Lavender';s['B2']=48;ss=w.create_sheet('Finance');ss['A1']='Reserve';ss['B1']=1234.5;w.save(folder/'inventory.xlsx')
r=Presentation();s=r.slides.add_slide(r.slide_layouts[5]);s.shapes.title.text='First slide: archival plan';s.notes_slide.notes_text_frame.text='Private fictional speaker note';s2=r.slides.add_slide(r.slide_layouts[5]);s2.shapes.title.text='Second slide: catalog restoration';box=s2.shapes.add_textbox(Inches(1), Inches(2), Inches(4), Inches(2));box.text='Milestone: Juniper';r.save(folder/'briefing.pptx')
# Office ZIP attack and XML DTD regression fixtures. No external file is created or read.
with ZipFile(folder/'unsafe.docx','w',ZIP_DEFLATED) as z:z.writestr('../word/document.xml','<x/>')
with ZipFile(folder/'dtd.docx','w',ZIP_DEFLATED) as z:z.writestr('word/document.xml','<!DOCTYPE doc [<!ENTITY ex SYSTEM "file:///forbidden">]><doc>&ex;</doc>')
import xlsxwriter
s=xlsxwriter.Workbook(folder/'shared.xlsx');sh=s.add_worksheet('Shared Cells');sh.write('A1','Shared token Omega');sh.write_formula('B1','=2+3',None,5);s.close()
from PIL import Image, ImageDraw
from reportlab.lib.utils import ImageReader
pic=Image.new('RGB',(480,160),'white');draw=ImageDraw.Draw(pic);draw.text((20,50),'IMAGE-ONLY FIXTURE',fill='black');pdf=canvas.Canvas(str(folder/'image-only.pdf'));pdf.drawImage(ImageReader(pic),30,500,width=480,height=160);pdf.showPage();pdf.save()

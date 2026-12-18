import html
import re
import xml.sax.saxutils

def escape_xml(s):
    return xml.sax.saxutils.escape(s)

def parse_inline(html_text):
    # Parse bold, italic, underline, color spans, and text into w:r runs
    # Pattern to match tags
    runs_xml = []
    # Tokenize html_text
    tokens = re.split(r'(<[^>]+>)', html_text)
    
    is_bold = False
    is_italic = False
    is_underline = False
    color = None
    
    for token in tokens:
        if not token:
            continue
        if token.startswith('<'):
            t_lower = token.lower()
            if t_lower in ('<strong>', '<b>'):
                is_bold = True
            elif t_lower in ('</strong>', '</b>'):
                is_bold = False
            elif t_lower in ('<em>', '<i>'):
                is_italic = True
            elif t_lower in ('</em>', '</i>'):
                is_italic = False
            elif t_lower == '<u>':
                is_underline = True
            elif t_lower == '</u>':
                is_underline = False
            elif t_lower.startswith('<span'):
                m = re.search(r'color:\s*#?([0-9a-fA-F]{6})', token)
                if m:
                    color = m.group(1).upper()
                if 'font-weight:\s*700' in t_lower or 'font-weight:\s*bold' in t_lower:
                    is_bold = True
            elif t_lower == '</span>':
                color = None
            elif t_lower in ('<br>', '<br/>', '<br />'):
                runs_xml.append('<w:r><w:br/></w:r>')
        else:
            txt = html.unescape(token)
            if txt:
                rPr = []
                if is_bold: rPr.append('<w:b/>')
                if is_italic: rPr.append('<w:i/>')
                if is_underline: rPr.append('<w:u w:val="single"/>')
                if color: rPr.append(f'<w:color w:val="{color}"/>')
                
                rPr_str = f'<w:rPr>{"".join(rPr)}</w:rPr>' if rPr else ''
                runs_xml.append(f'<w:r>{rPr_str}<w:t xml:space="preserve">{escape_xml(txt)}</w:t></w:r>')
                
    return "".join(runs_xml)

def html_to_word_xml(body_html):
    xml_parts = []
    
    # Split body_html into blocks: tables, headings, paragraphs, lists
    blocks = re.split(r'(<table\b[\s\S]*?</table>)', body_html, flags=re.I)
    
    for block in blocks:
        if not block.strip():
            continue
        if block.lower().startswith('<table'):
            # Parse table
            xml_parts.append(parse_table_html(block))
        else:
            # Parse paragraphs, headings, lists
            sub_blocks = re.findall(r'(<(?:p|h[1-6]|li|div)\b[\s\S]*?</(?:p|h[1-6]|li|div)>|<hr[^>]*>)', block, re.I)
            if not sub_blocks:
                # Text outside paragraphs
                clean_txt = block.strip()
                if clean_txt:
                    xml_parts.append(f'<w:p>{parse_inline(clean_txt)}</w:p>')
            else:
                for sb in sub_blocks:
                    m_tag = re.match(r'<([a-zA-Z0-9]+)', sb)
                    tag = m_tag.group(1).lower() if m_tag else 'p'
                    inner = re.sub(r'^<[^>]+>', '', sb)
                    inner = re.sub(r'</[^>]+>$', '', inner)
                    
                    pPr = []
                    if tag in ('h1', 'h2'):
                        pPr.append('<w:pStyle w:val="Heading1"/>')
                    elif tag == 'h3':
                        pPr.append('<w:pStyle w:val="Heading2"/>')
                    elif tag == 'h4':
                        pPr.append('<w:pStyle w:val="Heading3"/>')
                    elif tag == 'li':
                        pPr.append('<w:pStyle w:val="ListParagraph"/>')
                        
                    pPr_str = f'<w:pPr>{"".join(pPr)}</w:pPr>' if pPr else ''
                    xml_parts.append(f'<w:p>{pPr_str}{parse_inline(inner)}</w:p>')
                    
    return "".join(xml_parts)

def parse_table_html(tbl_html):
    rows = re.findall(r'<tr\b[\s\S]*?</tr>', tbl_html, re.I)
    tbl_xml = ['<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="120" w:type="dxa"/><w:left w:w="150" w:type="dxa"/><w:bottom w:w="120" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tblCellMar></w:tblPr>']
    
    for r in rows:
        tbl_xml.append('<w:tr>')
        cells = re.findall(r'<(?:td|th)\b[\s\S]*?</(?:td|th)>', r, re.I)
        for c in cells:
            is_th = c.lower().startswith('<th')
            inner = re.sub(r'^<[^>]+>', '', c)
            inner = re.sub(r'</[^>]+>$', '', inner)
            
            # Check colspan
            span_m = re.search(r'colspan="?(\d+)"?', c, re.I)
            colspan = int(span_m.group(1)) if span_m else 1
            
            # Shading
            shd = ''
            if is_th or 'background-color:\s*#?1b3a6b' in c.lower():
                shd = '<w:shd w:val="clear" w:color="auto" w:fill="1B3A6B"/>'
            elif 'background-color:\s*#?f8fafc' in c.lower() or 'background-color:\s*#?f1f5f9' in c.lower():
                shd = '<w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>'
                
            gridSpan = f'<w:gridSpan w:val="{colspan}"/>' if colspan > 1 else ''
            tcPr = f'<w:tcPr>{gridSpan}{shd}</w:tcPr>'
            
            # Parse inner content into paragraphs
            p_xml = []
            inner_paras = re.findall(r'<p\b[\s\S]*?</p>', inner, re.I)
            if inner_paras:
                for ip in inner_paras:
                    ip_inner = re.sub(r'^<[^>]+>', '', ip)
                    ip_inner = re.sub(r'</[^>]+>$', '', ip_inner)
                    p_xml.append(f'<w:p>{parse_inline(ip_inner)}</w:p>')
            else:
                p_xml.append(f'<w:p>{parse_inline(inner)}</w:p>')
                
            tbl_xml.append(f'<w:tc>{tcPr}{"".join(p_xml)}</w:tc>')
            
        tbl_xml.append('</w:tr>')
        
    tbl_xml.append('</w:tbl>')
    return "".join(tbl_xml)

print("Parser defined successfully.")

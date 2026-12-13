"""접속정보 없이 공개 식약처 API/설명 페이지의 원본만 내려받습니다."""
import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
import urllib.parse
import urllib.request
from myprep_repair_rules import compact,digest

API='https://openapi.foodsafetykorea.go.kr/api/sample/COOKRCP01/json/'
REFERENCE='https://www.foodsafetykorea.go.kr/api/openApiInfo.do?menu_grp=MENU_GRP31&menu_no=661&show_cnt=10&start_idx=1&svc_no=COOKRCP01'
PORTAL='https://www.foodsafetykorea.go.kr/portal/sensuousmenu/sensuousmenuView.do?cmmn_cd=main&hrnk_cd=main&menu_grp=MENU_NEW03&menu_no=2992&rcp_menu_no=85'


class TableReader(HTMLParser):
    def __init__(self):super().__init__();self.rows=[];self.row=[];self.cell=None;self.text=[]
    def handle_starttag(self,tag,attrs):
        if tag=='tr':self.row=[]
        if tag in ('td','th'):self.cell=[]
    def handle_data(self,value):
        self.text.append(value)
        if self.cell is not None:self.cell.append(value)
    def handle_endtag(self,tag):
        if tag in ('td','th') and self.cell is not None:self.row.append(' '.join(''.join(self.cell).split()));self.cell=None
        if tag=='tr' and self.row:self.rows.append(self.row)


def fetch(identities,folder):
    folder=Path(folder);folder.mkdir(parents=True,exist_ok=True)
    def get(url):
        with urllib.request.urlopen(url,timeout=40) as response:return response.read().decode('utf-8')
    first=json.loads(get(API+'1/1000')).get('COOKRCP01',{}).get('row',[])
    ix={str(r['RCP_SEQ']):r for r in first};matched={};missing=[]
    for identity in identities:
        sid=identity['source_recipe_id'];name=identity['recipe_name'];row=ix.get(sid);url=API+'1/1000'
        if row is None:
            n=compact(name)
            for term in dict.fromkeys([name.split()[-1],n[-6:],n[-4:],n[-3:],n[:5]]):
                url=API+'1/1000/RCP_NM='+urllib.parse.quote(term)
                options=json.loads(get(url)).get('COOKRCP01',{}).get('row',[])
                row=next((x for x in options if str(x['RCP_SEQ'])==sid),None)
                if row:break
        if row and compact(row['RCP_NM'])==compact(name):matched[sid]={'url':url,'response':row,'sha256':digest(row)}
        else:missing.append(identity)
    (folder/'official_recipes.json').write_text(json.dumps({'fetched_at':datetime.datetime.now().isoformat(),'provider':'MFDS_COOKRCP01','matched':matched,'unavailable':missing},ensure_ascii=False),encoding='utf-8')
    pages={}
    for label,url in [('reference',REFERENCE),('portal217',PORTAL)]:
        text=get(url);parser=TableReader();parser.feed(text)
        pages[label]={'url':url,'sha256':digest(text),'rows':parser.rows,'text':' '.join(parser.text)}
    (folder/'reference_pages.json').write_text(json.dumps(pages,ensure_ascii=False),encoding='utf-8')

"""DB와 독립적인 합성 가격·제철 후보·보관 초안 생성 규칙."""
import datetime as dt
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import math

VERSION = 'MYPREP_PIPELINE_V1'
SOURCE = 'SYNTHETIC_MYPREP_PIPELINE_V1'
START = dt.date(2025, 10, 1)
DAYS = 365
STORAGE_URL = 'https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts'
REHEAT_URL = 'https://ask.fsis.usda.gov/article/How-do-I-reheat-leftovers-safely'
SEASON_URL = 'https://busan.childcare.go.kr/ccef/community/common/DownloadBoardFile.jsp?ATCHMNFLSEQ=1&BBSGB=549&BID=173900'


def stable_fraction(key):
    return int(hashlib.sha256(key.encode('utf-8')).hexdigest()[:12],16) / float(16**12-1)


def profile(item):
    name, category, unit = item['name'],item['category'],item['default_unit']
    # 각 가격은 시장 관측이 아닌 개발용 포장 규격/기준가격 가정입니다.
    rules = {
        '채소류': (300,2500), '과일류': (500,6000), '수산물': (500,10000),
        '버섯류': (150,3000), '곡물·콩류': (500,4500),
        '조미료·양념': (100,2500), '유제품·계란': (200,4000),
        '두부·가공식품': (300,3500), '육류': (500,10000),
        '육류·가공육': (500,10000), '견과·종실류': (200,6000),
        '해조류': (50,3500), '향신료·허브': (20,2500),
        '곡물·종실류': (200,4000), '육수·복합재료': (1000,3500),
        '음료류': (1000,4000), '기타': (500,3000),
    }
    if category not in rules:
        raise ValueError('가격 규칙이 없는 식재료 분류: '+category)
    quantity, price = rules[category]
    rule = 'category:'+category
    # 원물·건조·부위·희소 식재료 등은 별도 규격을 적용합니다.
    if unit == 'mL':
        quantity, price, rule = 500,4500,'liquid_500mL'
    if category=='수산물' and any(x in name for x in ('마른','건','북어','황태')):
        quantity,price,rule=100,6000,'dried_seafood_100g'
    if category in ('육류','육류·가공육') and (name.startswith('소') or name=='쇠고기구이용'):
        quantity,price,rule=300,15000,'beef_300g'
    if category=='버섯류' and any(x in name for x in ('송이','능이','트러플','포르치니','곰보')) and name not in {'새송이버섯','양송이버섯','갈색양송이버섯','미니새송이','백일송이버섯'}:
        quantity,price,rule=50,15000,'specialty_mushroom_50g'
    if category=='해조류' and name in {'미역줄기','매생이','파래','톳','청각'}:
        quantity,price,rule=200,4000,'fresh_seaweed_200g'
    explicit = {
        '물':(2000,1000), '쌀':(1000,4500), '밀가루':(1000,2500),
        '소금':(1000,2000), '설탕':(1000,3000), '고춧가루':(200,8000),
        '참깨':(100,5000), '식용유':(900,5000), '올리브오일':(500,11000),
        '참기름':(300,12000), '들기름':(300,13000),
        '우유':(1000,3000), '달걀':(500,4500), '메추리알':(200,3500),
        '두부':(300,2000), '순두부':(350,1800), '밥':(210,1500),
        '전복':(500,25000), '성게':(100,18000), '가리비':(1000,12000),
        '해만가리비':(1000,10000), '꽃게':(500,18000), '연어':(200,10000),
        '대하':(500,18000), '한우':(300,20000),
    }
    if name in explicit:
        quantity,price=explicit[name]; rule='item_override:'+name
    factor=Decimal(str(0.9+0.2*stable_fraction(name+'|base')))
    base=Decimal(price) if name in explicit else (Decimal(price)*factor).quantize(Decimal('1'))
    return {'name':name,'category':category,'purchase_quantity':quantity,'quantity_unit':unit,
            'purchase_label':'병' if unit=='mL' else '팩',
            'base_price':str(base),'min_price':str((base*Decimal('0.60')).quantize(Decimal('1'))),
            'max_price':str((base*Decimal('1.60')).quantize(Decimal('1'))),
            'max_daily_rate':'0.03','rule_key':rule,'data_kind':'SYNTHETIC',
            'assumption_status':'UNVERIFIED_MODEL',
            'note':'개발용 합성 포장 규격/가격. 실제 시세·개당 중량·밀도·가식부 수율을 보증하지 않음'}


def price_on(p, day):
    # 날짜의 절대 일수를 사용하므로 기간을 늘려도 기존 날짜의 값이 달라지지 않습니다.
    absolute=(day-dt.date(2000,1,1)).days
    phase=stable_fraction(p['name']+'|phase')*math.tau
    seasonal=0.08*math.sin(math.tau*absolute/365.25+phase)
    noise=(stable_fraction(p['name']+'|'+day.isoformat())-0.5)*0.016
    value=Decimal(p['base_price'])*Decimal(str(1+seasonal+noise))
    return value.quantize(Decimal('1'),rounding=ROUND_HALF_UP)


def dates(start=START, days=DAYS):
    if not 1<=days<=3660:
        raise ValueError('days는 1~3660 범위여야 합니다.')
    return [start+dt.timedelta(days=i) for i in range(days)]


def validate_prices(profiles, days):
    n=0; largest=Decimal(0)
    for p in profiles:
        previous=None
        if p['quantity_unit'] not in ('g','mL') or not 1<=p['purchase_quantity']<=20000:
            raise ValueError('잘못된 합성 구매 규격')
        base=Decimal(p['base_price'])
        if not Decimal(0)<Decimal(p['min_price'])<=base<=Decimal(p['max_price']):
            raise ValueError('잘못된 품목별 가격 범위')
        # 100g/100mL당 폭넓은 개발용 상식 범위입니다. 시장 조사값이 아닙니다.
        ranges={'채소류':(50,6000),'과일류':(50,10000),'육류':(200,15000),
                '육류·가공육':(200,15000),'수산물':(200,60000),
                '곡물·콩류':(30,10000),'기타':(1,20000)}
        lower,upper=ranges.get(p['category'],(20,100000))
        per100=base*100/Decimal(p['purchase_quantity'])
        if not Decimal(lower)<=per100<=Decimal(upper):
            raise ValueError('분류별 표준 수량 가격의 모델 범위 초과')
        if not Decimal(0)<Decimal(p['max_daily_rate'])<=Decimal('0.03'):
            raise ValueError('일간 변동률 상한은 3% 이하이어야 합니다.')
        for day in days:
            value=price_on(p,day)
            if not Decimal(p['min_price'])<=value<=Decimal(p['max_price']):
                raise ValueError('모델 가격 범위 초과')
            if previous is not None:
                change=abs(value-previous)/previous
                if (day-last_day).days==1 and change>Decimal(p['max_daily_rate']):
                    raise ValueError('모델 일간 변동률 초과')
                largest=max(largest,change)
            previous=value; last_day=day; n+=1
    return {'checked_rows':n,'max_daily_change':str(largest),
            'model_bounds_valid':True,'market_realism_verified':False,
            'notice':'검증은 합성 모델의 범위·연속일 변동률·단위 일관성 검사이며 실제 시세 검증이 아님'}


# 공공기관 2021년 6월 식단의 제철 목록을 참고한 후보입니다. 전국 공통 검증값이 아닙니다.
JUNE_CANDIDATES=set('참외 블루베리 토마토 감자 옥수수 파프리카 오이 양파 깻잎 상추 근대 가지'.split())


def season_candidates(master, existing_ids):
    return [{'name':x['name'],'month':6,'status':'PUBLIC_REFERENCE_UNREVIEWED',
             'note':'6월 제철 후보·2021 부산육아종합지원센터 식단 참고. 국내 지역/품종/시설재배 차이 검토 필요',
             'source_url':SEASON_URL} for x in master
            if x['name'] in JUNE_CANDIDATES and x['name'] not in existing_ids]


def storage_draft(recipe, raw):
    name=recipe['recipe_name']
    texture='샐러드·생채·겉절이는 냉동 후 식감 저하 가능성이 있어 별도 검토' if any(x in name for x in ('샐러드','생채','겉절이','냉국')) else '재료별 냉동 후 수분 분리·식감 변화를 검토해야 함'
    return {'recipe_id':recipe['recipe_id'],'suitability_status':'needs_review','review_status':'draft_unverified',
            'portion_guide':'완성·안전 조리 확인 후 깨끗한 얕은 용기에 소분하고 신속히 냉각. 원문 조리법이 불완전하므로 완성 과정 검토 필요.',
            'freezing_guide':'냉동 적합성 미검증. 완전 가열 여부와 재료별 품질 검토 후 밀폐·소분하여 냉동하는 안내 초안.',
            'reheating_guide':'재가열 가능한 완전 조리 음식에 한해 해동은 냉장 방식 우선 검토. 재가열 시 여러 지점의 중심온도 약 74°C 확인. 생식 음식에는 적용하지 않음.',
            'texture_note':texture,'reviewed_at':None}


def estimate_recipe(recipe, raw):
    method=raw.get('RCP_WAY2') or ''
    minutes={'끓이기':35,'찌기':30,'굽기':30,'볶기':25,'튀기기':30,'기타':25}.get(method,25)
    text=raw.get('RCP_PARTS_DTLS') or ''
    import re
    servings=re.search(r'(?:\[|^|\n)\s*(\d+)\s*인분',text)
    return {'recipe_id':recipe['recipe_id'],'estimated_time_min':minutes,'estimated_difficulty':2,
            'servings_from_text':int(servings[1]) if servings else None,
            'status':'HEURISTIC_UNVERIFIED','method':method,
            'note':'시간/난이도는 조리방식 기반 개발용 초안. 인분은 원문 명시값만 추출. 기존 recipe 값을 덮어쓰지 않음'}

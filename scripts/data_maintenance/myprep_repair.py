"""원문 근거 V2 정비. 백업 후 단일 DML 트랜잭션, 원본/회원 불변, 재실행 멱등."""
import argparse
import collections
import datetime as dt
from decimal import Decimal
import getpass
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import warnings

import myprep_repair_rules as rules
import myprep_pipeline_data as model

VERSION=rules.VERSION
TARGETS='ingredient ingredient_curation recipe_ingredient recipe_step recipe_data_quality price_item_mapping ingredient_purchase_unit ingredient_season myprep_season_status myprep_season_provenance recipe_storage myprep_storage_metadata myprep_recipe_cost myprep_recipe_estimate myprep_price_profile recipe'.split()
PROTECTED='recipe recipe_raw member community community_attachment community_comment community_like cooking favorite recommendation'.split()
PROTECTED.append('ingredient_season')
WRITABLE=set(TARGETS)-{'recipe'} | {'ingredient_price','myprep_price_provenance','myprep_source_supplement','myprep_repair_state'}
DDL={
 'myprep_source_supplement':'''CREATE TABLE IF NOT EXISTS myprep_source_supplement (
 recipe_id BIGINT NOT NULL PRIMARY KEY, raw_id BIGINT NOT NULL,
 source_url TEXT NOT NULL, source_hash CHAR(64) NOT NULL, response_json JSON NOT NULL,
 evidence_status VARCHAR(50) NOT NULL,
 FOREIGN KEY (recipe_id) REFERENCES recipe(recipe_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 FOREIGN KEY (raw_id) REFERENCES recipe_raw(raw_id) ON DELETE RESTRICT ON UPDATE RESTRICT
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4''',
 'myprep_repair_state':'''CREATE TABLE IF NOT EXISTS myprep_repair_state (
 version VARCHAR(50) NOT NULL PRIMARY KEY, input_hash CHAR(64) NOT NULL,
 completed_at DATETIME NOT NULL, result_json JSON NOT NULL
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4''',
}
LIMIT_CACHE={}


def qi(x):return '`'+x.replace('`','``')+'`'


def read(conn,sql,args=()):
    if sql.lstrip().split()[0].upper() not in {'SELECT','SHOW'}:raise RuntimeError('조회 함수에 변경 명령 전달')
    cur=conn.cursor(dictionary=True)
    try:cur.execute(sql,args); return cur.fetchall()
    finally:cur.close()


def mutate(conn,sql,args=()):
    m=re.match(r'^(INSERT INTO|UPDATE)\s+`?([a-z_]+)`?\b',sql)
    updates={'recipe_ingredient','recipe_step','recipe_data_quality','myprep_season_status','recipe_storage','myprep_storage_metadata','myprep_recipe_cost'}
    if not m or m[2] not in WRITABLE or m[1]=='UPDATE' and m[2] not in updates:raise RuntimeError('허용되지 않은 변경 대상')
    cur=conn.cursor()
    try:cur.execute(sql,args); return cur.rowcount
    finally:cur.close()


def insert(conn,table,row):
    check_lengths(conn,table,row)
    return mutate(conn,'INSERT INTO '+qi(table)+' ('+','.join(map(qi,row))+') VALUES ('+','.join(['%s']*len(row))+')',tuple(row.values()))


def batch(conn,table,rows):
    if not rows:return 0
    if table not in WRITABLE:raise RuntimeError('허용되지 않은 적재 대상')
    for row in rows:check_lengths(conn,table,row)
    fields=list(rows[0]); cur=conn.cursor()
    try:
        sql='INSERT INTO '+qi(table)+' ('+','.join(map(qi,fields))+') VALUES ('+','.join(['%s']*len(fields))+')'
        for start in range(0,len(rows),1000):cur.executemany(sql,[tuple(r[f] for f in fields) for r in rows[start:start+1000]])
    finally:cur.close()
    return len(rows)


def update(conn,table,row,keys):
    check_lengths(conn,table,row)
    fields=[k for k in row if k not in keys]
    return mutate(conn,'UPDATE '+qi(table)+' SET '+','.join(qi(k)+'=%s' for k in fields)+' WHERE '+' AND '.join(qi(k)+'=%s' for k in keys),tuple(row[k] for k in fields)+tuple(row[k] for k in keys))


def check_lengths(conn,table,row):
    if table not in WRITABLE:raise RuntimeError('허용되지 않은 검사 대상')
    key=(id(conn),table)
    if key not in LIMIT_CACHE:
        LIMIT_CACHE[key]={r['COLUMN_NAME']:r['CHARACTER_MAXIMUM_LENGTH'] for r in read(conn,'SELECT COLUMN_NAME,CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=%s',(table,))}
    limits=LIMIT_CACHE[key]
    for name,value in row.items():
        if name not in limits:raise RuntimeError('알 수 없는 적재 컬럼: '+table+'.'+name)
        if isinstance(value,str) and limits[name] is not None and len(value)>limits[name]:
            raise RuntimeError('문자열 길이 초과: '+table+'.'+name+' '+str(len(value))+'>'+str(limits[name]))


def counts(conn):
    return {r['TABLE_NAME']:read(conn,'SELECT COUNT(*) AS n FROM '+qi(r['TABLE_NAME']))[0]['n'] for r in read(conn,'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME')}


def protected(conn):
    answer={}
    for name in PROTECTED:
        rows=read(conn,'SELECT * FROM '+qi(name))
        answer[name]={'count':len(rows),'hash':rules.digest(sorted(rules.digest(r) for r in rows))}
    answer['retail_price_staging']={'count':read(conn,'SELECT COUNT(*) AS n FROM retail_price_staging')[0]['n'],
                                  'ddl':rules.digest(read(conn,'SHOW CREATE TABLE retail_price_staging'))}
    return answer


def literal(value):
    if value is None:return 'NULL'
    if isinstance(value,(int,Decimal)):return str(value)
    # hex 문자 리터럴로 SQL_MODE에 관계없이 원문을 복구합니다.
    return "CONVERT(X'"+str(value).encode('utf-8').hex()+"' USING utf8mb4)"


def backup(conn,folder):
    folder.mkdir(exist_ok=False)
    principal=subprocess.check_output(['whoami'],text=True).strip()
    result=subprocess.run(['icacls',str(folder),'/inheritance:r','/grant:r',principal+':(OI)(CI)F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    if result.returncode:raise RuntimeError('백업 접근 권한 제한 실패')
    payload={'tables':{},'append_only_baselines':{},'created_at':dt.datetime.now().isoformat()}
    restore=[]
    for name in TARGETS:
        rows=read(conn,'SELECT * FROM '+qi(name))
        payload['tables'][name]={'ddl':read(conn,'SHOW CREATE TABLE '+qi(name)),'rows':rows,'hash':rules.digest(sorted(rules.digest(r) for r in rows))}
        for row in rows:
            fields=','.join(map(qi,row)); values=','.join(literal(v) for v in row.values())
            setters=','.join(qi(k)+'=VALUES('+qi(k)+')' for k in row)
            restore.append('INSERT INTO '+qi(name)+' ('+fields+') VALUES ('+values+') ON DUPLICATE KEY UPDATE '+setters+';')
    for name,pk in [('ingredient_price','price_id'),('myprep_price_provenance','price_id')]:
        payload['append_only_baselines'][name]=read(conn,'SELECT COUNT(*) AS n,MAX('+qi(pk)+') AS max_id FROM '+qi(name))[0]
    path=folder/'target_rows.json'
    path.write_text(json.dumps(payload,ensure_ascii=False,default=str),encoding='utf-8')
    (folder/'restore_existing_rows.sql').write_text('-- 기존 행 복구용. 신규 행 제거는 실행 결과 식별자를 별도로 검토해야 합니다.\n'+'\n'.join(restore),encoding='utf-8')
    verified=json.loads(path.read_text(encoding='utf-8'))
    for name,info in verified['tables'].items():
        if rules.digest(sorted(rules.digest(r) for r in info['rows']))!=info['hash']:raise RuntimeError('백업 파일 내용 검증 실패')
    result={'path':str(folder),'tables':{n:len(x['rows']) for n,x in payload['tables'].items()},'json_sha256':rules.digest(path.read_text(encoding='utf-8')),'verified':True}
    (folder/'manifest.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    return payload,result


def load_sources(folder,raws):
    document=json.loads((folder/'official_recipes.json').read_text(encoding='utf-8'))
    entries={}
    by_source={r['source_recipe_id']:r for r in raws}
    for sid,entry in document['matched'].items():
        if sid not in by_source:continue
        original=json.loads(by_source[sid]['raw_json']); row=entry['response']
        if rules.digest(row)!=entry['sha256'] or str(row['RCP_SEQ'])!=sid or rules.compact(row['RCP_NM'])!=rules.compact(original['RCP_NM']):
            raise RuntimeError('공식 원본 식별자/이름/파일 해시 불일치')
        entries[by_source[sid]['raw_id']]=dict(entry)
    reference=json.loads((folder/'reference_pages.json').read_text(encoding='utf-8'))
    for cells in reference['reference']['rows']:
        if len(cells)<54 or cells[0] not in by_source:continue
        original=by_source[cells[0]]; old=json.loads(original['raw_json'])
        if rules.compact(cells[1])!=rules.compact(old['RCP_NM']):continue
        fields={'RCP_SEQ':cells[0],'RCP_NM':cells[1],'RCP_PARTS_DTLS':cells[13]}
        fields.update({f'MANUAL{i:02}':cells[14+(i-1)*2] for i in range(1,21)})
        rid=original['raw_id']; current=entries.get(rid,{}).get('response',{})
        current_steps=[i for i in range(1,21) if current.get(f'MANUAL{i:02}')]
        new_steps=[i for i in range(1,21) if fields.get(f'MANUAL{i:02}')]
        if new_steps and (not current_steps or len(new_steps)>len(current_steps) or min(new_steps)<min(current_steps)):
            entries[rid]={'response':fields,'url':reference['reference']['url'],'sha256':rules.digest(fields)}
    # 해당 포털은 API에서 누락된 재료를 제공하며 제목과 6개 조리 단계가 동일합니다.
    match=re.search(r'재료소개\s*(.*?)\s*제철식품',reference['portal217']['text'],re.S)
    if match:
        for row in raws:
            if row['source_recipe_id']=='691' and json.loads(row['raw_json'])['RCP_NM']=='호박잎다슬기된장국':
                entry=entries.get(row['raw_id'])
                if entry:
                    fields=dict(entry['response'],RCP_PARTS_DTLS=match[1].strip())
                    entries[row['raw_id']]={'response':fields,'url':reference['portal217']['url'],'sha256':rules.digest(fields)}
    return entries


def row_payload(row):
    row=dict(row); row['source_version']=VERSION
    row['payload_hash']=rules.digest({k:v for k,v in row.items() if k!='payload_hash'})
    return row


def repair_ingredients(conn,entries,recipes,report):
    master=read(conn,'SELECT * FROM ingredient ORDER BY ingredient_id')
    names={r['ingredient_name']:r['ingredient_id'] for r in master}
    rows=read(conn,'SELECT * FROM recipe_ingredient ORDER BY recipe_id,line_no')
    before={ (r['recipe_id'],r['line_no']):dict(r) for r in rows }
    old_unresolved={k for k,r in before.items() if r['ingredient_id'] is None and r['review_status'] not in rules.EXCLUDED}
    raw_ids={r['recipe_id']:r['raw_id'] for r in recipes}
    contexts={rid:recipes_by_name['recipe_name']+' '+ ' '.join(v for k,v in entries.get(raw_ids[rid],{}).get('response',{}).items() if k.startswith('MANUAL') and not k.startswith('MANUAL_IMG') and v) for rid,recipes_by_name in {r['recipe_id']:r for r in recipes}.items()}
    additions={}; plans=[]
    extra_rows=[]
    for row in rows:
        updated=dict(row); flags=json.loads(row['flags'])
        if row['candidate_name'] in {'꼬치','꼬치용꼬치'}:
            updated.update(review_status='excluded_tool',quantity=None,base_quantity=None,base_unit=None)
            flags.append('non_food_tool')
        else:
            target=rules.choose_name(row,names,contexts.get(row['recipe_id'],'')) if row['ingredient_id'] is None else next((n for n,i in names.items() if i==row['ingredient_id']),None)
            if target:
                if target not in names:additions[target]=rules.NEW[target]
                updated['_target']=target
                flags=[f for f in flags if f!='ingredient_unresolved']
                if row['ingredient_id'] is None:updated['review_status']='source_name_resolved'
            result=rules.quantity(row['raw_text'])
            if result:
                q,u,bq,bu=result
                updated.update(quantity=q,unit=u,base_quantity=bq,base_unit=bu)
                flags=[f for f in flags if f not in {'quantity_missing','range_or_dimensions','multiple_amounts','non_mass_volume_unit','invalid_quantity'}]
            if row['candidate_name'] in {'오레가노마른것','바질마른것','타임마른것','로즈마리마른것','표고버섯마른것'}:
                flags.append('processed_variant_preserved')
        updated['flags']=json.dumps(sorted(set(flags)),ensure_ascii=False)
        plans.append(updated)
    # 원문의 단독 수량을 앞 행에 연결하되 기존 행은 삭제하지 않습니다.
    index={(r['recipe_id'],r['line_no']):r for r in plans}
    for row in plans:
        if row['recipe_id']==383 and row['line_no']==1 and row['raw_text'].startswith('바지락(모시조개('):
            # 공식 조리 단계에 모시조개·화이트와인·청양고추가 명시되어 원문의 괄호/오타를 해석할 수 있습니다.
            context=contexts[383]
            if not all(word in context for word in ('모시조개','화이트와인','청양고추')):raise RuntimeError('383번 원문 복구 문맥 부족')
            chunks=re.split(r',\s*(?=[가-힣A-Za-z])',row['raw_text'])
            if len(chunks)!=10:raise RuntimeError('383번 재료 구분 형식이 예상과 다릅니다.')
            row.update(_target='모시조개',raw_name='모시조개',candidate_name='모시조개',raw_text='모시조개 200g(30개)',quantity=Decimal('200'),unit='g',base_quantity=Decimal('200'),base_unit='g',flags='["official_method_disambiguation"]',review_status='source_name_resolved')
            if '모시조개' not in names:additions['모시조개']='수산물'
            aliases={'마른홍고추':'마른고추','올리브유':'올리브오일','호이트와인':'화이트와인','쳥양고추':'청양고추'}
            start=max(r['line_no'] for r in plans if r['recipe_id']==383)+1
            for line,chunk in enumerate(chunks[1:],start):
                match=rules.AMOUNT.search(chunk)
                name=rules.compact(chunk[:match.start()] if match else re.split('약간|적당량',chunk)[0])
                target=aliases.get(name,name)
                if target not in names:
                    category=rules.NEW.get(target)
                    if not category:raise RuntimeError('383번 재료 분류 불명확: '+target)
                    additions[target]=category
                result=rules.quantity(chunk); q,u,bq,bu=result if result else (None,None,None,None)
                extra_rows.append({'recipe_id':383,'line_no':line,'ingredient_id':None,'raw_name':name,'raw_text':chunk,'candidate_name':target,'preparation':None,'quantity':q,'unit':u,'base_quantity':bq,'base_unit':bu,'flags':'["official_method_disambiguation"]','review_status':'source_name_resolved'})
        if row['recipe_id']==75 and row['candidate_name']=='레드와인200cc.망고' and row['raw_text'].replace(' ','')=='레드와인200cc.망고50g':
            row.update(_target='레드와인',raw_text='레드와인 200cc',candidate_name='레드와인',raw_name='레드와인',quantity=Decimal('200'),unit='cc',base_quantity=Decimal('200'),base_unit='mL',flags='["explicit_source_split"]')
            if '레드와인' not in names:additions['레드와인']=rules.NEW['레드와인']
            if '망고' not in names:additions['망고']=rules.NEW['망고']
            line=max(r['line_no'] for r in plans if r['recipe_id']==75)+1
            extra_rows.append({'recipe_id':75,'line_no':line,'ingredient_id':None,'raw_name':'망고','raw_text':'망고 50g','candidate_name':'망고','preparation':None,'quantity':Decimal('50'),'unit':'g','base_quantity':Decimal('50'),'base_unit':'g','flags':'["explicit_source_split"]','review_status':'source_name_resolved'})
    for row in plans:
        # 원문의 제목은 재료와 구분하되 행은 그대로 보존합니다.
        if row['candidate_name'] in {'반죽재료','콩나물밥양념','대구살양념'} or row['candidate_name']==rules.compact(next(r['recipe_name'] for r in recipes if r['recipe_id']==row['recipe_id'])):
            if not rules.AMOUNT.search(row['raw_text']):row.update(review_status='source_heading',quantity=None,base_quantity=None,base_unit=None)
        if row['candidate_name']=='미니' and row['recipe_id'] in (213,322):
            next_row=index.get((row['recipe_id'],row['line_no']+1))
            target='미니양배추' if row['recipe_id']==213 else '미니버거빵'
            if next_row and ('양배추' in next_row['candidate_name'] if row['recipe_id']==213 else '버거빵' in next_row['candidate_name']):
                additions[target]=rules.NEW[target];next_row['_target']=target
                row.update(review_status='merged_fragment',quantity=None,base_quantity=None,base_unit=None)
    for rid,target in [(220,'포도씨유'),(222,'표고버섯')]:
        for row in plans:
            if row['recipe_id']==rid and row['candidate_name']=='':
                prev=index.get((rid,row['line_no']-1)); result=rules.quantity(row['raw_text'])
                if prev and result and (prev.get('_target')==target or prev['candidate_name']==target):
                    q,u,bq,bu=result; prev.update(quantity=q,unit=u,base_quantity=bq,base_unit=bu)
                    prev['flags']=json.dumps(['adjacent_quantity_source_recovered'],ensure_ascii=False)
                    row.update(review_status='merged_fragment',quantity=None,base_quantity=None,base_unit=None)
    for name,category in additions.items():
        insert(conn,'ingredient',{'ingredient_name':name,'category':category,'default_unit':'mL' if name=='레드와인' else 'g'})
    names={r['ingredient_name']:r['ingredient_id'] for r in read(conn,'SELECT ingredient_id,ingredient_name FROM ingredient')}
    changed=0
    for row in plans:
        target=row.pop('_target',None)
        if target:row['ingredient_id']=names[target]
        if any(str(row[k])!=str(before[(row['recipe_id'],row['line_no'])][k]) for k in row if k not in {'payload_hash','source_version'}):
            update(conn,'recipe_ingredient',row_payload(row),('recipe_id','line_no')); changed+=1
    for row in extra_rows:
        row['ingredient_id']=names[row['candidate_name']]
        insert(conn,'recipe_ingredient',row_payload(row))
    # 재료 원문 누락은 공식 자료에 정량이 있는 경우에만 복구합니다.
    recovered=[]
    for recipe in recipes:
        rid=recipe['recipe_id']; entry=entries.get(recipe['raw_id']); existing=[r for r in rows if r['recipe_id']==rid]
        if existing or not entry or not entry['response'].get('RCP_PARTS_DTLS'):continue
        # 공식 포털에 정량이 있는 단순 재료 목록만 사용합니다.
        text=entry['response']['RCP_PARTS_DTLS']
        if rid!=217:continue
        for line,part in enumerate(text.split(','),1):
            part=part.strip(); match=rules.AMOUNT.search(part)
            name=rules.compact(part[:match.start()]) if match else rules.compact(part)
            name=name.removeprefix('다진'); target=rules.ALIASES.get(name,name)
            if target not in names:
                category=rules.NEW.get(target)
                if not category:raise RuntimeError('복구 재료 분류 근거 부족: '+target)
                insert(conn,'ingredient',{'ingredient_name':target,'category':category,'default_unit':'g'})
                names[target]=read(conn,'SELECT ingredient_id FROM ingredient WHERE ingredient_name=%s',(target,))[0]['ingredient_id']
                additions[target]=category
            result=rules.quantity(part)
            q,u,bq,bu=result if result else (None,None,None,None)
            row={'recipe_id':rid,'line_no':line,'ingredient_id':names[target],'raw_name':name,'raw_text':part,'candidate_name':target,'preparation':None,'quantity':q,'unit':u,'base_quantity':bq,'base_unit':bu,'flags':'[]','review_status':'official_source_recovered'}
            insert(conn,'recipe_ingredient',row_payload(row))
        recovered.append(rid)
    active=read(conn,'SELECT * FROM recipe_ingredient ORDER BY recipe_id,line_no')
    after={(r['recipe_id'],r['line_no']):r for r in active}
    remaining=[after[k] for k in old_unresolved if after[k]['ingredient_id'] is None and after[k]['review_status'] not in rules.EXCLUDED]
    report['materials']={'original_unresolved':len(old_unresolved),'resolved_or_classified':len(old_unresolved)-len(remaining),'remaining':len(remaining),'rows_updated':changed,'new_ingredients':additions,'recovered_missing_materials':recovered,'unresolved_rows':remaining}
    report['materials']['resolution_types']=dict(collections.Counter(after[k]['review_status'] if after[k]['review_status'] in rules.EXCLUDED else ('ingredient_mapped' if after[k]['ingredient_id'] is not None else 'unresolved') for k in old_unresolved))
    return names


def recover_steps(conn,entries,recipes,report):
    current={(r['recipe_id'],r['step_no']):r for r in read(conn,'SELECT * FROM recipe_step')}
    inserted=updated=0
    for recipe in recipes:
        entry=entries.get(recipe['raw_id'])
        if not entry:continue
        row=entry['response']
        found=read(conn,'SELECT * FROM myprep_source_supplement WHERE recipe_id=%s',(recipe['recipe_id'],))
        payload={'recipe_id':recipe['recipe_id'],'raw_id':recipe['raw_id'],'source_url':entry['url'],'source_hash':entry['sha256'],'response_json':json.dumps(row,ensure_ascii=False),'evidence_status':'OFFICIAL_ID_AND_TITLE_MATCH'}
        if not found:insert(conn,'myprep_source_supplement',payload)
        elif found[0]['source_hash']!=entry['sha256']:raise RuntimeError('기존 보완 원본과 새 원본이 다릅니다.')
        numbers=[n for n in range(1,21) if row.get(f'MANUAL{n:02}')]
        for no in numbers:
            part={'recipe_id':recipe['recipe_id'],'step_no':no,'instruction':row[f'MANUAL{no:02}'],'review_status':'official_source_recovered'}
            part=row_payload(part); old=current.get((recipe['recipe_id'],no))
            if old is None:insert(conn,'recipe_step',part);inserted+=1
            elif old['instruction']!=part['instruction'] or old['review_status']!=part['review_status']:
                update(conn,'recipe_step',part,('recipe_id','step_no'));updated+=1
        quality=read(conn,'SELECT * FROM recipe_data_quality WHERE recipe_id=%s',(recipe['recipe_id'],))[0]
        if numbers:
            quality['step_status']='source_complete' if numbers==list(range(1,max(numbers)+1)) else 'source_gaps_remain'
        if row.get('RCP_PARTS_DTLS') and not quality['raw_ingredients']:
            quality['raw_ingredients']=row['RCP_PARTS_DTLS'];quality['ingredient_status']='official_source_recovered'
        update(conn,'recipe_data_quality',row_payload(quality),('recipe_id',))
    report['steps']={'inserted':inserted,'updated':updated,'official_recipes_matched':len(entries)}


def extend_prices(conn,report):
    profiles={r['ingredient_id'] for r in read(conn,'SELECT ingredient_id FROM myprep_price_profile')}
    new=[r for r in read(conn,'SELECT * FROM ingredient') if r['ingredient_id'] not in profiles]
    dates=[r['price_date'] for r in read(conn,'SELECT DISTINCT price_date FROM myprep_price_provenance WHERE source_version=%s AND data_kind=%s ORDER BY price_date',(model.VERSION,'SYNTHETIC'))]
    if not dates:raise RuntimeError('기존 합성 가격 날짜가 없습니다.')
    added=0
    for row in new:
        p=model.profile({'name':row['ingredient_name'],'category':row['category'],'default_unit':row['default_unit']})
        model.validate_prices([p],dates)
        profile_row={'ingredient_id':row['ingredient_id'],'profile_json':json.dumps(p,ensure_ascii=False,sort_keys=True),'data_kind':'SYNTHETIC','assumption_status':'UNVERIFIED_MODEL','source_version':model.VERSION}
        profile_row['payload_hash']=rules.digest(profile_row)
        insert(conn,'myprep_price_profile',profile_row)
        insert(conn,'ingredient_curation',{'ingredient_id':row['ingredient_id'],'category_status':'proposed_rule','base_unit_status':'proposed_basis_only','source_version':VERSION,'source_note':'정확한 원문 재료명으로 추가. 합성 구매 규격이며 실측 중량/밀도는 아님'})
        insert(conn,'price_item_mapping',{'ingredient_id':row['ingredient_id'],'item_name':row['ingredient_name'],'variety_name':model.SOURCE,'is_primary':1,'mapping_note':model.SOURCE})
        mid=read(conn,'SELECT mapping_id FROM price_item_mapping WHERE ingredient_id=%s AND variety_name=%s',(row['ingredient_id'],model.SOURCE))[0]['mapping_id']
        insert(conn,'ingredient_purchase_unit',{'ingredient_id':row['ingredient_id'],'unit_name':p['purchase_label'],'unit_quantity':p['purchase_quantity'],'quantity_unit':p['quantity_unit'],'is_default':1,'source_note':model.SOURCE})
        price_rows=[{'mapping_id':mid,'price_date':day,'market_name':'SYNTHETIC_MODEL','province_name':'SYNTHETIC','district_name':'SYNTHETIC','grade_name':'MODEL','price_krw':model.price_on(p,day),'source_name':model.SOURCE,'unit_quantity':p['purchase_quantity'],'unit_name':p['quantity_unit'],'discount_yn':'N'} for day in dates]
        added+=batch(conn,'ingredient_price',price_rows)
        stored=read(conn,'SELECT price_id,price_date FROM ingredient_price WHERE mapping_id=%s',(mid,))
        provenance=[]
        for price in stored:
            item={'mapping_id':mid,'price_date':price['price_date'],'price_id':price['price_id'],'ingredient_id':row['ingredient_id'],'data_kind':'SYNTHETIC','profile_hash':rules.digest(p),'source_version':model.VERSION}
            item['payload_hash']=rules.digest(item);provenance.append(item)
        batch(conn,'myprep_price_provenance',provenance)
    report['prices']={'ingredients_extended':len(new),'synthetic_prices_added':added,'existing_prices_modified':0}


def review_season_storage(conn,report):
    all_ingredients=read(conn,'SELECT * FROM ingredient')
    statuses={r['ingredient_id']:r for r in read(conn,'SELECT * FROM myprep_season_status')}
    stats=collections.Counter()
    for item in all_ingredients:
        old=statuses.get(item['ingredient_id']); state=old['status'] if old else 'UNKNOWN_REVIEW_NEEDED'
        if state in {'UNKNOWN_REVIEW_NEEDED','NOT_APPLICABLE_OR_PROCESSED'}:
            name=item['ingredient_name']; category=item['category']
            if category in {'육류','육류·가공육','유제품·계란','두부·가공식품','조미료·양념','음료류','육수·복합재료'} or any(x in name for x in ('통조림','가루','분말','육수','소스','국물','발효','튀밥','건조')):
                state='NOT_APPLICABLE_PROCESSED'
            elif category in {'곡물·콩류','곡물·종실류','견과·종실류'} or name.startswith(('건','마른')):
                state='YEARROUND_STORABLE'
            else:state='UNKNOWN_REVIEW_NEEDED'
        row={'ingredient_id':item['ingredient_id'],'status':state,'note':'기존 월 정보는 보존. 가공품/연중 저장 식품은 월을 새로 만들지 않음. 신선 품목의 확인되지 않은 제철은 미해결','source_version':VERSION}
        row['payload_hash']=rules.digest(row)
        if old:update(conn,'myprep_season_status',row,('ingredient_id',))
        else:insert(conn,'myprep_season_status',row)
        stats[state]+=1
    count=0
    for old in read(conn,'SELECT * FROM recipe_storage'):
        old['review_status']='needs_recipe_review';old['reviewed_at']=None
        old['portion_guide']='일반 안전 기준: 완전 조리된 음식은 얕은 용기에 나누어 신속하게 식히고 2시간 이내 냉장 보관. 생식/알레르기/가공 상태와 실제 조리 공정은 별도 확인 필요.'
        old['freezing_guide']='냉동 적합성은 레시피별 미검증. 재료와 완전 조리 여부를 확인하기 전 보관 기간을 확정하지 않음. 일반 냉동 기준과 식감 품질 기간은 구분.'
        old['reheating_guide']='생식 요리에 일괄 재가열을 적용하지 않음. 완전 조리 후 보관한 음식은 냉장 해동 등 안전한 방법을 사용하고 재가열 시 중심온도 약 74°C를 여러 지점에서 확인하는 일반 기준을 참고.'
        update(conn,'recipe_storage',old,('storage_id',));count+=1
    for old in read(conn,'SELECT * FROM myprep_storage_metadata'):
        old['fridge_days']=None;old['freezer_quality_months']=None
        old['status']='SOURCES_CHECKED_RECIPE_UNVERIFIED'
        old['source_urls']='https://www.foodsafetykorea.go.kr/portal/board/boardDetail.do?bbs_no=bbs160617&menu_grp=MENU_NEW01&menu_no=4846&ntctxt_no=1096183\n'+model.STORAGE_URL+'\n'+model.REHEAT_URL
        update(conn,'myprep_storage_metadata',row_payload(old),('recipe_id',))
    report['season']=dict(stats);report['storage']={'general_sources_reviewed':count,'recipe_specific_safety_verified':0,'shelf_life_fabricated':0}


def recalculate(conn,report):
    costs=read(conn,'SELECT * FROM myprep_recipe_cost WHERE source_version=%s AND data_kind=%s',(model.VERSION,'SYNTHETIC'))
    by_day={}
    for day in sorted({c['price_date'] for c in costs}):
        rows=read(conn,'SELECT ri.*,p.price_date,p.price_krw,p.unit_quantity,p.unit_name FROM recipe_ingredient ri LEFT JOIN myprep_price_provenance v ON v.ingredient_id=ri.ingredient_id AND v.source_version=%s AND v.data_kind=%s AND v.price_date=%s LEFT JOIN ingredient_price p ON p.price_id=v.price_id AND p.source_name=%s WHERE ri.review_status NOT IN (%s,%s,%s)',(model.VERSION,'SYNTHETIC',day,model.SOURCE,*sorted(rules.EXCLUDED)))
        groups=collections.defaultdict(list)
        for row in rows:groups[row['recipe_id']].append(row)
        by_day[day]=groups
    stats=collections.Counter()
    quality={r['recipe_id']:bool(r['raw_ingredients']) for r in read(conn,'SELECT recipe_id,raw_ingredients FROM recipe_data_quality')}
    for cost in costs:
        values=[]; material=by_day[cost['price_date']][cost['recipe_id']]
        for row in material:
            flags=set(json.loads(row['flags']))
            if row['base_quantity'] is not None and row['unit_quantity'] and row['base_unit']==row['unit_name'] and not flags & {'multiple_amounts','range_or_dimensions','unbalanced_parentheses','processed_state_requires_yield','soaked_state_requires_yield'}:
                values.append(rules.rounded_line_cost(row['base_quantity'],row['price_krw'],row['unit_quantity']))
        cost['partial_cost_krw']=rules.rounded_total(values);cost['parsed_lines']=len(material);cost['costed_lines']=len(values)
        cost['ingredient_text_present']=int(quality.get(cost['recipe_id'],False))
        cost['status']='FULL_PARSED_SYNTHETIC_UNVERIFIED' if material and len(values)==len(material) else 'PARTIAL_UNVERIFIED_ESTIMATE'
        # 기존 조회 API의 dataset selector를 유지하고 계산 정책만 새 이력에 명시합니다.
        cost['payload_hash']=rules.digest({k:v for k,v in cost.items() if k!='payload_hash'})
        update(conn,'myprep_recipe_cost',cost,('recipe_id','price_date'))
        stats['full' if material and len(values)==len(material) else ('partial' if values else 'unavailable')]+=1
    report['costs']=dict(stats);report['rounding_policy']='DECIMAL precision 50; line 8 places HALF_UP; sum then 2 places HALF_UP'


def verify(conn,baseline,report):
    if protected(conn)!=baseline:raise RuntimeError('원본/회원/활동 데이터 보존 검사 실패')
    # 보호 대상 ID뿐 아니라 새 FK를 포함한 전체 고아 데이터를 검사합니다.
    fk=read(conn,'SELECT TABLE_NAME,CONSTRAINT_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME,REFERENCED_TABLE_SCHEMA FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,CONSTRAINT_NAME,ORDINAL_POSITION')
    groups=collections.defaultdict(list)
    database=read(conn,'SELECT DATABASE() AS n')[0]['n']
    for row in fk:
        if row['REFERENCED_TABLE_SCHEMA']!=database:raise RuntimeError('다른 DB 참조는 별도 검증 필요')
        groups[(row['TABLE_NAME'],row['CONSTRAINT_NAME'])].append(row)
    for (name,_),group in groups.items():
        join=' AND '.join('c.'+qi(r['COLUMN_NAME'])+'=p.'+qi(r['REFERENCED_COLUMN_NAME']) for r in group)
        present=' AND '.join('c.'+qi(r['COLUMN_NAME'])+' IS NOT NULL' for r in group)
        n=read(conn,'SELECT COUNT(*) AS n FROM '+qi(name)+' c WHERE '+present+' AND NOT EXISTS (SELECT 1 FROM '+qi(group[0]['REFERENCED_TABLE_NAME'])+' p WHERE '+join+')')[0]['n']
        if n:raise RuntimeError('외래키 고아 데이터 발견: '+name)
    report['integrity']={'foreign_keys_checked':len(groups),'orphans':0,'protected_unchanged':True}
    mismatches=[]
    eligible="ri.base_quantity IS NOT NULL AND BINARY ri.base_unit=BINARY p.unit_name AND p.unit_quantity>0 AND NOT JSON_OVERLAPS(ri.flags,JSON_ARRAY('multiple_amounts','range_or_dimensions','unbalanced_parentheses','processed_state_requires_yield','soaked_state_requires_yield'))"
    for day in read(conn,'SELECT DISTINCT price_date FROM myprep_recipe_cost WHERE source_version=%s AND data_kind=%s',(model.VERSION,'SYNTHETIC')):
        when=day['price_date']
        sql='''SELECT c.recipe_id,c.partial_cost_krw,a.recomputed_cost,c.costed_lines,a.n_costed
        FROM myprep_recipe_cost c LEFT JOIN (
          SELECT ri.recipe_id,COUNT(*) AS n_parsed,
          SUM(CASE WHEN '''+eligible+''' THEN 1 ELSE 0 END) AS n_costed,
          CASE WHEN SUM(CASE WHEN '''+eligible+''' THEN 1 ELSE 0 END)>0
          THEN ROUND(SUM(CASE WHEN '''+eligible+''' THEN ROUND(CAST(ri.base_quantity AS DECIMAL(30,12))*p.price_krw/CAST(p.unit_quantity AS DECIMAL(20,8)),8) ELSE 0 END),2)
          ELSE NULL END AS recomputed_cost
          FROM recipe_ingredient ri LEFT JOIN myprep_price_provenance v
            ON v.ingredient_id=ri.ingredient_id AND v.price_date=%s AND v.source_version=%s AND v.data_kind='SYNTHETIC'
          LEFT JOIN ingredient_price p ON p.price_id=v.price_id AND p.source_name=%s
          WHERE ri.review_status NOT IN ('excluded_tool','merged_fragment','source_heading') GROUP BY ri.recipe_id
        ) a ON a.recipe_id=c.recipe_id WHERE c.price_date=%s AND c.source_version=%s AND c.data_kind='SYNTHETIC'
        AND (NOT(c.partial_cost_krw <=> a.recomputed_cost) OR c.costed_lines<>COALESCE(a.n_costed,0) OR c.parsed_lines<>COALESCE(a.n_parsed,0))'''
        mismatches+=read(conn,sql,(when,model.VERSION,model.SOURCE,when,model.VERSION))
    if mismatches:raise RuntimeError('동일 정밀도 SQL 재료비 검산 불일치: '+str(len(mismatches)))
    report['integrity']['exact_cost_mismatches']=0
    grid=read(conn,'SELECT COUNT(*) AS n,COUNT(DISTINCT ingredient_id) AS ingredients,COUNT(DISTINCT price_date) AS dates FROM myprep_price_provenance WHERE source_version=%s AND data_kind=%s',(model.VERSION,'SYNTHETIC'))[0]
    master_count=read(conn,'SELECT COUNT(*) AS n FROM ingredient')[0]['n']
    if grid['ingredients']!=master_count or grid['n']!=master_count*grid['dates']:raise RuntimeError('신규 식재료 가격 연결/중복 격자 검증 실패')
    report['integrity']['synthetic_price_grid']=grid
    report['missing']=read(conn,"SELECT r.recipe_id,r.recipe_name,(SELECT COUNT(*) FROM recipe_ingredient i WHERE i.recipe_id=r.recipe_id AND i.review_status NOT IN ('excluded_tool','merged_fragment','source_heading')) AS ingredients,(SELECT COUNT(*) FROM recipe_step s WHERE s.recipe_id=r.recipe_id) AS steps,q.ingredient_status,q.step_status FROM recipe r JOIN recipe_data_quality q ON q.recipe_id=r.recipe_id WHERE q.ingredient_status='source_missing' OR q.step_status IN ('source_missing','source_partial','source_gaps_remain')")
    report['missing_summary']={'missing_ingredient_recipes':sum(r['ingredients']==0 for r in report['missing']),
                               'missing_step_recipes':sum(r['steps']==0 for r in report['missing']),
                               'source_incomplete_step_recipes':sum(r['step_status']!='source_complete' for r in report['missing'])}
    report['counts_after']=counts(conn)


def run(conn,source_folder,folder):
    report={'version':VERSION,'status':'started','stages':[],'created_tables':[]}
    raws=read(conn,'SELECT * FROM recipe_raw');recipes=read(conn,'SELECT recipe_id,raw_id,recipe_name FROM recipe ORDER BY recipe_id')
    if len(raws)!=428 or len(recipes)!=428:raise RuntimeError('428개 원본 기준 불일치')
    if not (Path(source_folder)/'official_recipes.json').is_file() or not (Path(source_folder)/'reference_pages.json').is_file():
        import myprep_repair_sources
        myprep_repair_sources.fetch([{'raw_id':r['raw_id'],'source_recipe_id':r['source_recipe_id'],'recipe_name':json.loads(r['raw_json'])['RCP_NM']} for r in raws],source_folder)
    entries=load_sources(Path(source_folder),raws)
    input_hash=rules.digest({'sources':{k:v['sha256'] for k,v in entries.items()},'version':VERSION})
    exists=read(conn,"SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='myprep_repair_state'")
    if exists:
        prior=read(conn,'SELECT * FROM myprep_repair_state WHERE version=%s',(VERSION,))
        if prior:
            if prior[0]['input_hash']!=input_hash:raise RuntimeError('이미 적용된 버전의 입력 원본이 바뀌었습니다.')
            result=json.loads(prior[0]['result_json']);result['rerun_no_changes']=True;result['current_counts']=counts(conn);return result
    report['counts_before']=counts(conn);baseline=protected(conn)
    existing_master={r['ingredient_id']:r['ingredient_name'] for r in read(conn,'SELECT ingredient_id,ingredient_name FROM ingredient')}
    targets=sorted(WRITABLE)
    if read(conn,'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE IN ('+','.join(['%s']*len(targets))+')',tuple(targets)):
        raise RuntimeError('적재 대상 트리거의 간접 변경을 먼저 검토해야 합니다.')
    payload,backup_info=backup(conn,Path(folder)/'minimal_backup')
    report['backup']=backup_info
    for name,sql in DDL.items():
        cur=conn.cursor()
        try:cur.execute(sql);report['created_tables'].append(name)
        finally:cur.close()
    # 백업 후 다른 세션이 대상 행을 바꾸었으면 적재하지 않습니다.
    for name,item in payload['tables'].items():
        if rules.digest(sorted(rules.digest(r) for r in read(conn,'SELECT * FROM '+qi(name))))!=item['hash']:raise RuntimeError('백업 후 동시 변경 감지: '+name)
    conn.autocommit=False
    committing=False
    try:
        report['stages'].append('ingredient_materials')
        print('정비: 식재료·재료명/수량',flush=True)
        repair_ingredients(conn,entries,recipes,report)
        print('정비 예정:',{k:v for k,v in report['materials'].items() if k not in {'new_ingredients','unresolved_rows'}},'신규 식재료:',len(report['materials']['new_ingredients']),flush=True)
        report['stages'].append('recipe_sources_steps');recover_steps(conn,entries,recipes,report)
        print('정비: 공식 조리 단계',report['steps'],flush=True)
        report['stages'].append('synthetic_prices');extend_prices(conn,report)
        print('정비: 신규 식재료 합성 가격',report['prices'],flush=True)
        report['stages'].append('season_storage');review_season_storage(conn,report)
        report['stages'].append('recipe_costs');recalculate(conn,report)
        current_master={r['ingredient_id']:r['ingredient_name'] for r in read(conn,'SELECT ingredient_id,ingredient_name FROM ingredient')}
        if any(current_master.get(k)!=v for k,v in existing_master.items()):raise RuntimeError('기존 식재료 ID/이름 보존 실패')
        verify(conn,baseline,report)
        report['status']='completed_with_review_queue'
        report['counts_after']['myprep_repair_state']+=1
        insert(conn,'myprep_repair_state',{'version':VERSION,'input_hash':input_hash,'completed_at':dt.datetime.now(),'result_json':json.dumps(report,ensure_ascii=False,default=str)})
        committing=True
        conn.commit()
    except (Exception,KeyboardInterrupt) as exc:
        try:conn.rollback()
        except Exception:report['rollback_failed']=True
        report.update(status='commit_outcome_unknown' if committing else 'rolled_back',error_type=type(exc).__name__,mysql_errno=getattr(exc,'errno',None))
        if isinstance(exc,RuntimeError):report['reason']=str(exc)
        (Path(folder)/'repair_failure.json').write_text(json.dumps(report,ensure_ascii=False,indent=2,default=str),encoding='utf-8')
        raise
    finally:conn.autocommit=True
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--host',required=True);parser.add_argument('--port',type=int,required=True)
    parser.add_argument('--database',required=True);parser.add_argument('--user',required=True)
    parser.add_argument('--sources',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    import mysql.connector
    if not sys.stdin.isatty():raise SystemExit('대화형 사용자 터미널에서 실행해야 합니다.')
    with warnings.catch_warnings():
        warnings.simplefilter('error',getpass.GetPassWarning)
        secret=getpass.getpass('MySQL 비밀번호 (저장하지 않음): ')
    try:conn=mysql.connector.connect(host=args.host,port=args.port,database=args.database,user=args.user,password=secret,autocommit=True)
    finally:secret=None
    args.output.mkdir(exist_ok=False,parents=True)
    try:
        if read(conn,"SELECT GET_LOCK('myprep_structure_v1',0) AS n")[0]['n']!=1:raise RuntimeError('정비 작업이 실행 중입니다.')
        result=run(conn,args.sources,args.output)
    except Exception as exc:
        result={'status':'stopped','type':type(exc).__name__,'mysql_errno':getattr(exc,'errno',None)}
        if isinstance(exc,RuntimeError):result['reason']=str(exc)
    finally:conn.close()
    (args.output/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2,default=str),encoding='utf-8')
    print('결과:',args.output/'result.json',result['status'])
    return 0 if result['status']=='completed_with_review_queue' else 1


if __name__=='__main__':sys.exit(main())

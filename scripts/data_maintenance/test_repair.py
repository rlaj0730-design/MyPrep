import unittest
import json
from pathlib import Path
import tempfile
from decimal import Decimal
from unittest.mock import patch
import myprep_repair as repair
import myprep_repair_rules as rules


class RepairTests(unittest.TestCase):
    def test_explicit_main_quantity_survives_auxiliary_fraction(self):
        self.assertEqual(rules.quantity('물 300ml(1½컵)')[2:],(Decimal('300.00000000'),'mL'))
        self.assertEqual(rules.quantity('감자(2개=360g)')[2:],(Decimal('360.00000000'),'g'))
        self.assertIsNone(rules.quantity('우유 200'))
        self.assertIsNone(rules.quantity('소금 1~2g'))
        self.assertIsNone(rules.quantity('물녹말(전분 10g, 물 10g)'))

    def test_no_fuzzy_mapping_and_context_required(self):
        self.assertEqual(rules.choose_name({'recipe_id':1,'candidate_name':'송송썬붉은고추'},{'홍고추'}),'홍고추')
        self.assertIsNone(rules.choose_name({'recipe_id':1,'candidate_name':'홍고추비슷함'},{'홍고추'}))
        self.assertIsNone(rules.choose_name({'recipe_id':386,'candidate_name':'ghen'},{'호두'},''))
        self.assertEqual(rules.choose_name({'recipe_id':386,'candidate_name':'ghen'},{'호두'},'호두를 고명으로'),'호두')

    def test_money_is_line_8_sum_2_half_up(self):
        self.assertEqual(rules.rounded_line_cost('1','1','3'),Decimal('.33333333'))
        self.assertEqual(rules.rounded_total([Decimal('1.005')]),Decimal('1.01'))
        self.assertIsNone(rules.rounded_total([]))

    def test_write_boundary_protects_all_original_and_price_updates(self):
        class Never:
            def cursor(self):raise AssertionError('금지 SQL이 DB에 전달되었습니다.')
        for sql in ['UPDATE recipe SET servings=2','UPDATE member SET member_name=1',
                    'INSERT INTO recipe_raw VALUES (1)','INSERT INTO retail_price_staging VALUES (1)',
                    'UPDATE ingredient_price SET price_krw=1','DELETE FROM recipe_ingredient',
                    'DROP TABLE ingredient','TRUNCATE TABLE ingredient','UPDATE ingredient SET ingredient_id=1']:
            with self.subTest(sql=sql),self.assertRaises(RuntimeError):repair.mutate(Never(),sql)

    def test_backup_sql_literal_is_mode_independent(self):
        self.assertEqual(repair.literal(None),'NULL')
        self.assertEqual(repair.literal(Decimal('12.30')),'12.30')
        self.assertTrue(repair.literal("a'\\b").startswith("CONVERT(X'"))
        self.assertEqual(repair.literal(''),"CONVERT(X'' USING utf8mb4)")

    def test_actual_column_length_is_checked_without_logging_content(self):
        repair.LIMIT_CACHE.clear()
        with patch.object(repair,'read',return_value=[{'COLUMN_NAME':'status','CHARACTER_MAXIMUM_LENGTH':40}]):
            repair.check_lengths(None,'myprep_storage_metadata',{'status':'SOURCES_CHECKED_RECIPE_UNVERIFIED'})
            with self.assertRaises(RuntimeError) as found:
                repair.check_lengths(None,'myprep_storage_metadata',{'status':'x'*41})
        self.assertIn('41>40',str(found.exception))
        self.assertNotIn('x'*41,str(found.exception))

    def test_completed_repair_rerun_never_writes_or_backs_up_again(self):
        expected_hash=rules.digest({'sources':{},'version':rules.VERSION})
        def read(conn,sql,args=()):
            if 'FROM recipe_raw' in sql:return [{} for _ in range(428)]
            if 'FROM recipe ORDER' in sql:return [{} for _ in range(428)]
            if 'information_schema.TABLES' in sql:return [{'TABLE_NAME':'myprep_repair_state'}]
            if 'FROM myprep_repair_state' in sql:return [{'input_hash':expected_hash,'result_json':json.dumps({'status':'completed_with_review_queue'})}]
            raise AssertionError(sql)
        with patch.object(repair.Path,'is_file',return_value=True),patch.object(repair,'read',side_effect=read),patch.object(repair,'load_sources',return_value={}), \
             patch.object(repair,'counts',return_value={'ingredient':686}),patch.object(repair,'backup') as backup, \
             patch.object(repair,'mutate') as mutate:
            result=repair.run(None,Path('.'),Path('.'))
        self.assertTrue(result['rerun_no_changes']);backup.assert_not_called();mutate.assert_not_called()

    def test_dml_error_rolls_back_and_never_runs_next_stage(self):
        class Cursor:
            def execute(self,*args):pass
            def close(self):pass
        class Conn:
            autocommit=True
            rolled_back=False
            def cursor(self):return Cursor()
            def rollback(self):self.rolled_back=True
        conn=Conn()
        def read(conn,sql,args=()):
            if 'FROM recipe_raw' in sql:return [{} for _ in range(428)]
            if 'FROM recipe ORDER' in sql:return [{} for _ in range(428)]
            if 'information_schema.TABLES' in sql or 'information_schema.TRIGGERS' in sql:return []
            if 'SELECT ingredient_id,ingredient_name' in sql:return [{'ingredient_id':1,'ingredient_name':'식재료'}]
            raise AssertionError(sql)
        with tempfile.TemporaryDirectory() as folder:
            with patch.object(repair.Path,'is_file',return_value=True),patch.object(repair,'read',side_effect=read),patch.object(repair,'load_sources',return_value={}), \
                 patch.object(repair,'counts',return_value={}),patch.object(repair,'protected',return_value={}), \
                 patch.object(repair,'backup',return_value=({'tables':{}},{'verified':True})), \
                 patch.object(repair,'repair_ingredients',side_effect=RuntimeError('test failure')), \
                 patch.object(repair,'recover_steps') as later:
                with self.assertRaises(RuntimeError):repair.run(conn,Path('.'),Path(folder))
            self.assertTrue(conn.rolled_back);later.assert_not_called()
            self.assertEqual(json.loads((Path(folder)/'repair_failure.json').read_text(encoding='utf-8'))['status'],'rolled_back')


if __name__=='__main__':unittest.main()

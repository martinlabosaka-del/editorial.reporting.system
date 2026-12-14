-- ============================================================
-- 026〜028 適用後の確認（読み取りのみ。データは変更しません）
-- Supabase ダッシュボード > SQL Editor に貼り付けて実行してください。
-- 「判定」列がすべて OK なら問題ありません。
-- ============================================================

WITH checks AS (
  SELECT 1 AS no, '026 評価の点数列がある' AS 確認内容,
         (SELECT COUNT(*) FROM information_schema.columns
           WHERE table_schema='public' AND table_name='leader_evaluation'
             AND column_name IN ('score_technical','score_attitude','evaluated_user','decision','updated_at'))::text AS 結果,
         '5' AS 期待値
  UNION ALL SELECT 2, '027 team_leaders テーブルがある',
         CASE WHEN to_regclass('public.team_leaders') IS NOT NULL THEN 'あり' ELSE 'なし' END, 'あり'
  UNION ALL SELECT 3, '028 edit_history.edit_item 列がある',
         CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
           WHERE table_schema='public' AND table_name='edit_history' AND column_name='edit_item') THEN 'あり' ELSE 'なし' END, 'あり'
  UNION ALL SELECT 4, '編集時間の件数（適用前 47）', (SELECT COUNT(*) FROM edit_history)::text, '47'
  UNION ALL SELECT 5, '見積内訳の件数（適用前 12）', (SELECT COUNT(*) FROM estimate_breakdown)::text, '12'
  UNION ALL SELECT 6, '案件の件数（適用前 9）', (SELECT COUNT(*) FROM projects)::text, '9'
  UNION ALL SELECT 7, '有効な作業項目の数', (SELECT COUNT(*) FROM edit_items WHERE is_active)::text, '14'
  UNION ALL SELECT 8, '有効な作業項目がすべて ITEM-xxx', (SELECT COUNT(*) FROM edit_items WHERE is_active AND edit_item_id NOT LIKE 'ITEM-%')::text, '0'
  UNION ALL SELECT 9, '時間入力側（旧）で有効なものの数', (SELECT COUNT(*) FROM estimate_items WHERE is_active)::text, '0'
)
SELECT no, 確認内容, 結果, 期待値, CASE WHEN 結果 = 期待値 THEN 'OK' ELSE '要確認' END AS 判定
FROM checks
UNION ALL
-- 参考：新しい作業項目と時給（判定なし）
SELECT 100 + display_order, edit_item_id || ' ' || edit_item_name, hourly_rate::text, NULL, NULL
FROM edit_items WHERE is_active
ORDER BY no;

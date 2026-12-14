-- ============================================================
-- 026〜028 適用前の確認（読み取りのみ。データは変更しません）
-- Supabase ダッシュボード > SQL Editor に貼り付けて実行してください。
-- 結果は1つの表で返ります。
-- ============================================================

WITH
counts AS (
  SELECT '件数' AS section, '編集時間 edit_history' AS name, COUNT(*)::text AS value, NULL::text AS extra FROM edit_history
  UNION ALL SELECT '件数', '見積内訳 estimate_breakdown', COUNT(*)::text, NULL FROM estimate_breakdown
  UNION ALL SELECT '件数', '案件 projects', COUNT(*)::text, NULL FROM projects
  UNION ALL SELECT '件数', '上長評価 leader_evaluation', COUNT(*)::text, NULL FROM leader_evaluation
  UNION ALL SELECT '件数', 'チーム teams', COUNT(*)::text, NULL FROM teams
),
edit_items_list AS (
  SELECT '見積項目 edit_items' AS section,
         edit_item_id || ' ' || edit_item_name AS name,
         hourly_rate::text AS value,
         CASE WHEN is_active THEN '有効' ELSE '無効' END || ' / 表示順 ' || display_order AS extra
  FROM edit_items
),
estimate_items_list AS (
  SELECT '時間入力項目 estimate_items',
         estimate_item_id || ' ' || estimate_item_name,
         hourly_rate::text,
         CASE WHEN is_active THEN '有効' ELSE '無効' END || ' / 表示順 ' || display_order
  FROM estimate_items
),
usage AS (
  -- 時間入力項目ごとの利用件数（過去データが「（旧）」表示になる量）
  SELECT '時間入力項目の利用件数', COALESCE(ei.estimate_item_name, '(項目なし)'), COUNT(*)::text, NULL
  FROM edit_history eh LEFT JOIN estimate_items ei ON ei.id = eh.estimate_item
  GROUP BY ei.estimate_item_name
),
already AS (
  -- 026〜028 がすでに適用されていないかの確認
  SELECT '適用状況' AS section, '026 評価の点数列' AS name, CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='leader_evaluation' AND column_name='score_technical') THEN '適用済み' ELSE '未適用' END AS value, NULL::text AS extra
  UNION ALL SELECT '適用状況', '027 team_leaders テーブル', CASE WHEN to_regclass('public.team_leaders') IS NOT NULL THEN '適用済み' ELSE '未適用' END, NULL
  UNION ALL SELECT '適用状況', '028 edit_history.edit_item 列', CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='edit_history' AND column_name='edit_item') THEN '適用済み' ELSE '未適用' END, NULL
  UNION ALL SELECT '適用状況', 'leader_evaluation の project_id 重複', COUNT(*)::text, '0 でないと 026 のユニーク索引が失敗します'
  FROM (SELECT project_id FROM leader_evaluation GROUP BY project_id HAVING COUNT(*) > 1) d
  UNION ALL SELECT '適用状況', 'edit_items に ITEM- で始まるIDが既にある件数', COUNT(*)::text, '028 未適用なら 0 のはず（0 でないと新項目が一部入りません）'
  FROM edit_items WHERE edit_item_id LIKE 'ITEM-%'
)
SELECT * FROM already
UNION ALL SELECT * FROM counts
UNION ALL SELECT * FROM edit_items_list
UNION ALL SELECT * FROM estimate_items_list
UNION ALL SELECT * FROM usage;

-- ========================================
-- 作業項目を1つのリストに統一する
-- ========================================
--
-- 【背景】
-- 同じ「作業項目」なのに、マスタが2つに分かれていた。
--   見積内訳 estimate_breakdown.edit_item_id → edit_items（粗編集・本編集 …）
--   編集時間 edit_history.estimate_item     → estimate_items（編集作業・モーショングラフィックス …）
-- 項目の名前も数も違うため「項目ごとの見積 vs 実績」を突き合わせられなかった。
--
-- 【方針】
-- ・統一後のリストは edit_items に置く。目標時間（見積金額 ÷ 時給）が
--   既に edit_items の時給で計算されているため、こちらを正とする。
-- ・新しい項目（ITEM-001〜014）を追加し、古い項目は is_active = false にする。
--   古い項目は削除しない。過去の見積内訳・編集時間が参照しているため。
-- ・edit_history に edit_item 列（→ edit_items）を追加する。
--   今後の入力はこちらに入る。過去の記録は estimate_item のまま残す
--   （振り分けると過去案件の集計が変わるため、振り分けは行わない）。
-- ・時給は、本番の見積項目（カット編集・グラフィック編集・CG編集・その他）から引き継ぐ。
--   対応する旧項目がないAIの3項目は仮に 5000 円にしているので、
--   管理画面の「作業項目管理」で正しい時給に直すこと。
--
-- 【適用の順番】
-- このマイグレーションを適用してから JS を公開すること。
-- 先に JS を公開すると、edit_item 列が無いため編集時間の登録が失敗する。
-- ========================================


-- ========================================
-- 1. 新しい作業項目を追加
-- ========================================

-- 時給の決め方（目標時間 = 見積金額 ÷ 時給 なので、これまでの目標時間と大きくずれないようにする）
--   1. 本番の見積項目（edit_items）に対応するものがあれば、その時給を引き継ぐ
--        EDIT-001 カット編集 5000 → 構成・粗編集・本編集・テロップ・カラー・音声・素材・修正対応
--        EDIT-002 グラフィック編集 8000 → モーショングラフィックス・エフェクト
--        EDIT-003 CG編集 8000 → 3DCG制作
--        EDIT-004 その他 5000 → その他
--      （本番の ID か名前のどちらかが一致すれば引き継ぐ）
--   2. 対応がなければ default_rate（AIの3項目。仮の値。管理画面「作業項目管理」で変更できる）
--   時間入力側（estimate_items）の時給は原価計算用で、目標時間には使われてこなかったので引き継がない。
WITH old_rates AS (
  SELECT edit_item_id AS old_id, edit_item_name AS name, hourly_rate
  FROM edit_items
  WHERE edit_item_id NOT LIKE 'ITEM-%' AND hourly_rate > 0
),
new_items (edit_item_id, edit_item_name, old_ids, old_names, default_rate, display_order) AS (
  VALUES
    ('ITEM-001', '構成・素材整理',                        ARRAY['EDIT-001'], ARRAY['カット編集'],                                 5000, 1),
    ('ITEM-002', '粗編集（カット編集）',                  ARRAY['EDIT-001'], ARRAY['カット編集', '粗編集'],                       5000, 2),
    ('ITEM-003', '本編集',                                ARRAY['EDIT-001'], ARRAY['カット編集', '本編集'],                       5000, 3),
    ('ITEM-004', 'テロップ・字幕',                        ARRAY['EDIT-001'], ARRAY['カット編集', 'テロップ入れ'],                 5000, 4),
    ('ITEM-005', 'モーショングラフィックス・エフェクト',  ARRAY['EDIT-002'], ARRAY['グラフィック編集', 'エフェクト作業'],         8000, 5),
    ('ITEM-006', 'カラー（色補正・グレーディング）',      ARRAY['EDIT-001'], ARRAY['カット編集', 'カラーコレクション'],           5000, 6),
    ('ITEM-007', '音声編集・MA',                          ARRAY['EDIT-001'], ARRAY['カット編集', '音声編集'],                     5000, 7),
    ('ITEM-008', '素材作成（イラスト・図版）',            ARRAY['EDIT-001'], ARRAY['カット編集'],                                 5000, 8),
    ('ITEM-009', '3DCG制作',                              ARRAY['EDIT-003'], ARRAY['CG編集'],                                     8000, 9),
    ('ITEM-010', '修正対応',                              ARRAY['EDIT-001'], ARRAY['カット編集', '修正対応'],                     5000, 10),
    ('ITEM-011', 'AI動画生成',                            ARRAY[]::TEXT[],   ARRAY[]::TEXT[],                                     5000, 11),
    ('ITEM-012', 'AI画像生成',                            ARRAY[]::TEXT[],   ARRAY[]::TEXT[],                                     5000, 12),
    ('ITEM-013', 'AI支援編集（コード生成など）',          ARRAY[]::TEXT[],   ARRAY[]::TEXT[],                                     5000, 13),
    ('ITEM-014', 'その他',                                ARRAY['EDIT-004'], ARRAY['その他'],                                     5000, 14)
)
INSERT INTO edit_items (edit_item_id, edit_item_name, hourly_rate, display_order, is_active)
SELECT
  n.edit_item_id,
  n.edit_item_name,
  COALESCE(
    (SELECT MAX(o.hourly_rate) FROM old_rates o
      WHERE o.name = ANY(n.old_names)
         OR o.old_id = ANY(n.old_ids)),
    n.default_rate
  ),
  n.display_order,
  true
FROM new_items n
ON CONFLICT (edit_item_id) DO NOTHING;


-- ========================================
-- 2. 古い項目を選べなくする（削除はしない）
-- ========================================

UPDATE edit_items
SET is_active = false,
    display_order = display_order + 1000
WHERE edit_item_id NOT LIKE 'ITEM-%'
  AND is_active = true;

UPDATE estimate_items
SET is_active = false
WHERE is_active = true;

COMMENT ON TABLE edit_items IS
  '作業項目（統一リスト）。見積内訳と編集時間の両方がこれを使う。ITEM-xxx が現行、それ以外は旧項目（無効）。';
COMMENT ON TABLE estimate_items IS
  '【旧】編集時間の作業項目。028 で edit_items に統一したため新規には使わない。過去の edit_history.estimate_item が参照している。';


-- ========================================
-- 3. 編集時間に新しい項目の列を追加
-- ========================================

ALTER TABLE edit_history
  ADD COLUMN IF NOT EXISTS edit_item UUID REFERENCES edit_items(id);

-- 今後の記録は estimate_item を持たないので NOT NULL を外す
ALTER TABLE edit_history
  ALTER COLUMN estimate_item DROP NOT NULL;

-- どちらか一方は必ず入っていること
ALTER TABLE edit_history
  DROP CONSTRAINT IF EXISTS edit_history_item_required;
ALTER TABLE edit_history
  ADD CONSTRAINT edit_history_item_required
  CHECK (edit_item IS NOT NULL OR estimate_item IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_edit_history_edit_item ON edit_history(edit_item);

COMMENT ON COLUMN edit_history.edit_item IS
  '作業項目（edit_items）。028 以降の記録はこちらに入る。';
COMMENT ON COLUMN edit_history.estimate_item IS
  '【旧】作業項目（estimate_items）。028 より前の記録だけが持つ。';


-- ========================================
-- 4. 管理者が作業項目を編集できるようにする
-- ========================================
-- 既存のポリシーではリーダー・役員しか変更できない。
-- 管理画面（is_admin のユーザー）から時給を直せるよう、管理者にも許可する。

DROP POLICY IF EXISTS "Admins can manage edit items" ON edit_items;

CREATE POLICY "Admins can manage edit items"
  ON edit_items FOR ALL TO authenticated
  USING (public.app_current_user_is_admin())
  WITH CHECK (public.app_current_user_is_admin());


-- ========================================
-- 適用後の確認用クエリ（手動で実行してください）
-- ========================================

-- (1) 現行の作業項目と時給（仮の時給のものは管理画面で直す）
--
-- SELECT edit_item_id, edit_item_name, hourly_rate, display_order
-- FROM edit_items
-- WHERE is_active
-- ORDER BY display_order;

-- (2) 過去の記録が残っていることの確認（件数が適用前と同じであること）
--
-- SELECT
--   COUNT(*) FILTER (WHERE estimate_item IS NOT NULL) AS 旧項目の記録,
--   COUNT(*) FILTER (WHERE edit_item IS NOT NULL)     AS 新項目の記録
-- FROM edit_history;

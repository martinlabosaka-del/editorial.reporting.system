-- ========================================
-- 上長評価を集計できる形で保存する
-- ========================================
--
-- 【背景】
-- 承認画面には評価の入力欄が5つ（必要な要素の技術面・対応面、
-- 教育内容の技術面・対応面、その他）あるが、保存時に1つの文章に
-- つなげて projects.leader_comment に入れていた。
-- そのため「編集レベル」や「成長」を時系列で追うことができなかった。
--
-- 【方針】
-- これまで使われていなかった leader_evaluation テーブルを評価の保存先にする。
--  ・5つの文章欄と同じ列が最初から用意されている
--  ・RLS でリーダー・役員しか読めないため、点数を置く場所として適している
--    （projects はスタッフも読めるので、点数を置くと本人や他人に見えてしまう）
-- ここに 1〜5 の点数（技術面・対応面）を追加し、1案件1行で保存する。
--
-- projects.leader_comment には今まで通り連結した文章も書き込む。
-- スタッフの「上長からのフィードバック」画面がこれを表示しているため。
--
-- 【既存データ】
-- 過去に承認された案件の評価は文章（projects.leader_comment）にしか無いため、
-- 点数は空のまま。過去分を点数化する場合は手で入力する。
-- ========================================

-- 点数（1〜5）。差戻し時は未入力でもよいので NULL を許す
ALTER TABLE leader_evaluation
  ADD COLUMN IF NOT EXISTS score_technical SMALLINT
    CHECK (score_technical BETWEEN 1 AND 5);

ALTER TABLE leader_evaluation
  ADD COLUMN IF NOT EXISTS score_attitude SMALLINT
    CHECK (score_attitude BETWEEN 1 AND 5);

-- 評価された人。案件のメイン編集者を評価時点で固定して残す
-- （あとでメイン編集者を変えても、過去の評価が別人の実績に移らないように）
ALTER TABLE leader_evaluation
  ADD COLUMN IF NOT EXISTS evaluated_user UUID REFERENCES users(id);

-- 評価の結果（承認 / 差戻し）
ALTER TABLE leader_evaluation
  ADD COLUMN IF NOT EXISTS decision TEXT
    CHECK (decision IN ('approved', 'rejected'));

ALTER TABLE leader_evaluation
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- 1案件1行（差戻し → 再申請 → 承認 のときは同じ行を上書きする）。
-- テーブルはこれまで未使用のため重複は無い想定。
-- 万一重複があるとここで失敗するので、その場合は中身を確認してから整理すること。
CREATE UNIQUE INDEX IF NOT EXISTS uq_leader_evaluation_project_id
  ON leader_evaluation(project_id);

CREATE INDEX IF NOT EXISTS idx_leader_evaluation_evaluated_user
  ON leader_evaluation(evaluated_user);

COMMENT ON COLUMN leader_evaluation.score_technical IS
  '技術面の評価（1〜5）。承認時は必須、差戻し時は任意。';
COMMENT ON COLUMN leader_evaluation.score_attitude IS
  '対応面の評価（1〜5）。承認時は必須、差戻し時は任意。';
COMMENT ON COLUMN leader_evaluation.evaluated_user IS
  '評価対象者（評価時点のメイン編集者）。';
COMMENT ON COLUMN leader_evaluation.decision IS
  '最後の評価結果。approved = 承認、rejected = 差戻し。';
COMMENT ON COLUMN leader_evaluation.created_by IS
  '評価した上長（最後に評価した人）。';


-- ========================================
-- 適用後の確認用クエリ（手動で実行してください）
-- ========================================

-- (1) 列が追加されたことを確認
--
-- SELECT column_name, data_type, is_nullable
-- FROM information_schema.columns
-- WHERE table_schema = 'public' AND table_name = 'leader_evaluation'
-- ORDER BY ordinal_position;

-- (2) 評価の一覧（承認後に1行ずつ増えていく）
--
-- SELECT p.project_id, p.project_name, u.name AS 評価対象者,
--        e.score_technical AS 技術面, e.score_attitude AS 対応面,
--        e.decision, e.updated_at
-- FROM leader_evaluation e
-- JOIN projects p ON p.id = e.project_id
-- LEFT JOIN users u ON u.id = e.evaluated_user
-- ORDER BY e.updated_at DESC;
